// Builds frontend/public/precons/commander.json, every Commander preconstructed deck as pasted-list text with exact printings
// (Kevin, 2026-12-01). The data comes from MTGJSON (https://mtgjson.com, MIT license, credited in frontend/public/precons/credits.md).
// Run it by hand when new precons come out, then commit the file: node scripts/fetch-precons.mjs
// It downloads MTGJSON's deck list and each Commander deck's file once (about 150 KB compressed each, one request a second),
// keeps them in data/cache/mtgjson/ (git-ignored) and never downloads a deck it already has. Stops on any failed request.
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';

const BASE = 'https://mtgjson.com/api/v5';
const CACHE = 'data/cache/mtgjson';
const OUT_DIR = 'frontend/public/precons';
const HEADERS = { 'User-Agent': 'overloaded-precons/1.0', Accept: 'application/json' };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function get(url) {
  const response = await fetch(url, { headers: HEADERS });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

mkdirSync(join(CACHE, 'decks'), { recursive: true });
const listFile = join(CACHE, 'DeckList.json');
const fresh = process.argv.includes('--fresh-list') || !existsSync(listFile);
if (fresh) writeFileSync(listFile, await get(`${BASE}/DeckList.json`));
const list = JSON.parse(readFileSync(listFile, 'utf8'));
const wanted = list.data.filter((deck) => deck.type === 'Commander Deck');
console.log(`Deck list of ${list.meta.date}: ${wanted.length} Commander decks.`);

let downloaded = 0;
for (const deck of wanted) {
  const file = join(CACHE, 'decks', `${deck.fileName}.json.gz`);
  if (existsSync(file)) continue;
  writeFileSync(file, await get(`${BASE}/decks/${encodeURIComponent(deck.fileName)}.json.gz`));
  downloaded++;
  await sleep(1000);
}
console.log(`Downloaded ${downloaded} deck files, ${wanted.length - downloaded} were cached.`);

// One line of a pasted list: "1 Name (SET) number", with *F* for a foil card (the importer reads both).
// A meld card or a reversible printing (one card on both sides) is named "A // B" by MTGJSON; the card list knows it by its front name.
const nameOf = (card) => (card.layout === 'meld' || card.layout === 'reversible_card' ? card.faceName ?? card.name.split(' // ')[0] : card.name);
const line = (card) => `${card.count} ${nameOf(card)} (${card.setCode}) ${card.number}${card.isFoil ? ' *F*' : ''}`;
const decks = wanted.map((entry) => {
  const deck = JSON.parse(gunzipSync(readFileSync(join(CACHE, 'decks', `${entry.fileName}.json.gz`)))).data;
  const commanders = deck.commander ?? [];
  if (!commanders.length) throw new Error(`${entry.fileName} has no commander`);
  // (a COMMANDER: heading marks only the next card, so a partner gets its own heading)
  const parts = [commanders.map((card) => `COMMANDER:\n${line(card)}`).join('\n'), `DECK:\n${deck.mainBoard.map(line).join('\n')}`];
  if (deck.sideBoard?.length) parts.push(`SIDEBOARD:\n${deck.sideBoard.map(line).join('\n')}`);
  return { id: entry.fileName, name: deck.name, set: deck.code, date: deck.releaseDate, commanders: commanders.map((card) => ({ n: nameOf(card), p: card.identifiers.scryfallId })), size: [...commanders, ...deck.mainBoard].reduce((sum, card) => sum + card.count, 0), text: parts.join('\n\n') };
}).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.name.localeCompare(b.name)));

mkdirSync(OUT_DIR, { recursive: true });
const out = join(OUT_DIR, 'commander.json');
writeFileSync(out, `${JSON.stringify({ source: 'MTGJSON', listDate: list.meta.date, decks })}\n`);
console.log(`Wrote ${out}: ${decks.length} decks, ${readFileSync(out).length} bytes.`);
