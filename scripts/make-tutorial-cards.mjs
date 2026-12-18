// Writes shared/tutorial/card-data.mjs: the card-list fields (i, t, m, k, pt, ci, mn) of every card the tutorial's lessons name, taken from the
// built card list (frontend/public/data/cards.json; run `npm run cards` first). The lesson files hold only what the tutorial adds (spell,
// grant), so the pictures and stats are never typed by hand a second time (Kevin, 2026-12-11, log entry 538: a hand-copied id kept
// Raging Goblin's Arena picture). The tutorial page loads this small file, not the whole list.
// Run from the repo root: node scripts/make-tutorial-cards.mjs [--check]   (--check writes nothing and fails when the file is out of date)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { LESSON_CARD_NAMES } from '../shared/tutorial/lessons/index.mjs';
import { shardOf, printingsOf } from '../shared/card-prints.mjs';
import { readTokens } from '../shared/card-tokens.mjs';

export const LIST = 'frontend/public/data/cards.json';
export const TOKEN_LIST = 'frontend/public/data/tokens.json'; // (a lesson card that isn't a card, such as Treasure, comes from the token list, 2026-12-16)
export const OUT = 'shared/tutorial/card-data.mjs';
const FIELDS = ['i', 't', 'm', 'k', 'pt', 'ci', 'mn', 'lo']; // (lo: a planeswalker's printed loyalty, 306.5b; ci: the color identity the Details window shows, 2026-12-17)

// Which printing's picture a lesson card shows (Kevin, 2026-12-12: "consider using art from foundations or a more normal set. like for shock i dont want the marvel universes
// beyond art but perhaps m21 or either strixhaven sets"): the first of these sets that has the card (its regular numbered printing, not a foil-only one), else the card
// list's own pick unless it is from a crossover set, else the newest printing that isn't. The printings come from the card list build's /data/prints files.
export const PREFERRED_SETS = ['fdn', 'm21', 'stx', 'sta', 'j25', 'm20', 'm19', 'dom', 'm25', 'a25', '10e', 'm10', 'm11', 'm12', 'm13', 'm14', 'm15', 'ori'];
export const CROSSOVER = /Marvel|Spider-Man|Star Trek|Final Fantasy|Lord of the Rings|Middle-earth|Warhammer|Doctor Who|Fallout|Assassin|Avatar|Transformers|Jurassic|Secret Lair|Stranger Things|Walking Dead|Godzilla|Street Fighter|Fortnite|Hatsune|Universes Beyond/i;
export const PRINTS_DIR = 'frontend/public/data/prints';
// { rowsOf(name), setName(code) } from the local printings files, or null when they aren't built
export function localPrints(dir = PRINTS_DIR) {
  if (!existsSync(`${dir}/sets.json`)) return null;
  const sets = JSON.parse(readFileSync(`${dir}/sets.json`, 'utf8'));
  return {
    rowsOf: (name) => { const file = `${dir}/${shardOf(name)}.json`; return existsSync(file) ? printingsOf(JSON.parse(readFileSync(file, 'utf8')), name) : []; },
    setName: (code) => (Array.isArray(sets[code]) ? sets[code][0] : ''),
  };
}
export function pictureFor(name, listId, prints) {
  if (!prints) return listId;
  const rows = prints.rowsOf(name).filter((row) => !row.foilOnly && /^\d+$/.test(row.number));
  for (const set of PREFERRED_SETS) {
    const inSet = rows.filter((row) => row.set === set).sort((a, b) => Number(a.number) - Number(b.number));
    if (inSet.length) return inSet[0].id;
  }
  const plain = rows.filter((row) => !CROSSOVER.test(prints.setName(row.set)));
  if (plain.some((row) => row.id === listId) || !plain.length) return listId;
  return plain[0].id;
}

// A token's fields, for a name the card list doesn't have: of the tokens with that name, the one with the most printings (the plain one, as the
// table's token menu picks), its picture from a preferred set, else the newest printing outside the crossover sets. A token set's code is its set's with a "t"
// in front (tfdn: Foundations' tokens; ttrk, Star Trek's, was the first pick before this), so both are read through the set. { i, t, k, pt?, token: true }, or null.
export function tokenFields(tokens, name, prints = null) {
  const token = (tokens?.tokens ?? []).filter((each) => !each.emblem && each.name === name).sort((a, b) => b.printings.length - a.printings.length || a.index - b.index)[0];
  if (!token) return null;
  const preferred = PREFERRED_SETS.map((set) => token.printings.find((row) => row.set === set || row.set === `t${set}`)).find(Boolean);
  const setName = (code) => prints?.setName(code) || prints?.setName(code.replace(/^t/, '')) || '';
  const plain = token.printings.find((row) => !CROSSOVER.test(setName(row.set)));
  return { i: (preferred ?? plain ?? token.printings[0]).id, t: token.type, k: [], ...(token.pt ? { pt: token.pt } : {}), ...(token.colors ? { ci: token.colors } : {}), token: true }; // (a token's color identity is its colors: no mana cost)
}
export const readTokenFile = (path = TOKEN_LIST) => (existsSync(path) ? readTokens(JSON.parse(readFileSync(path, 'utf8'))) : null);

// The file's text for a card list (an array of entries): the lesson cards in name order, each with the fields above in that order; a name the list
// doesn't have is looked up among the tokens.
export function cardDataText(list, names = LESSON_CARD_NAMES, prints = null, tokens = null) {
  const byName = new Map();
  for (const card of list) if (!byName.has(card.n)) byName.set(card.n, card);
  const fromTokens = new Map(names.filter((name) => !byName.has(name)).map((name) => [name, tokenFields(tokens, name, prints)]).filter(([, fields]) => fields));
  const missing = names.filter((name) => !byName.has(name) && !fromTokens.has(name));
  if (missing.length) throw new Error(`Not in the card list: ${missing.join(', ')}`);
  const lines = [...names].sort().map((name) => {
    if (fromTokens.has(name)) return `  ${JSON.stringify(name)}: ${JSON.stringify(fromTokens.get(name))},`;
    const card = byName.get(name);
    const fields = Object.fromEntries(FIELDS.filter((field) => card[field] !== undefined).map((field) => [field, card[field]]));
    fields.i = pictureFor(name, card.i, prints);
    return `  ${JSON.stringify(name)}: ${JSON.stringify(fields)},`;
  });
  return [
    '// Generated by scripts/make-tutorial-cards.mjs from the card list. Do not edit by hand: run `node scripts/make-tutorial-cards.mjs`.',
    '// The card-list fields of every lesson card; the lesson files add only what the tutorial needs (shared/tutorial/lessons/index.mjs merges them).',
    'export const CARD_DATA = {',
    ...lines,
    '};',
    '',
  ].join('\n');
}

if (process.argv[1]?.endsWith('make-tutorial-cards.mjs')) { // (run as a script, not imported by the test)
  if (!existsSync(LIST)) { console.error(`No card list at ${LIST}. Run \`npm run cards\` first.`); process.exit(1); }
  const prints = localPrints();
  if (!prints) console.warn(`No printings at ${PRINTS_DIR}: the card list's own pictures are used (run \`npm run cards\`).`);
  const text = cardDataText(JSON.parse(readFileSync(LIST, 'utf8')), LESSON_CARD_NAMES, prints, readTokenFile());
  const now = existsSync(OUT) ? readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') : '';
  if (process.argv.includes('--check')) {
    if (now !== text) { console.error(`${OUT} is out of date with the card list: run node scripts/make-tutorial-cards.mjs`); process.exit(1); }
    console.log(`${OUT} matches the card list (${LESSON_CARD_NAMES.length} cards).`);
  } else {
    writeFileSync(OUT, text);
    console.log(`Wrote ${OUT}: ${LESSON_CARD_NAMES.length} cards${now === text ? ' (unchanged)' : ''}.`);
  }
}
