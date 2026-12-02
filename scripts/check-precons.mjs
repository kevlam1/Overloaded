// Checks frontend/public/precons/commander.json (scripts/fetch-precons.mjs) against the REAL card list and printing files: every
// precon reads with no errors, every line is a known card, every printing is found, and each is a 100-card Commander deck.
// Skipped when no card list is built here (`npm run cards`). Run from the repo root: node scripts/check-precons.mjs
import { existsSync, readFileSync } from 'node:fs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, printingSetsNeeded, mainDeckCount, buildSavedDeck } from '../shared/deck-preview.mjs';
import { readPrecons } from '../shared/precons.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('Precon checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }
const index = buildCardIndex(JSON.parse(readFileSync('frontend/public/data/cards.json', 'utf8')));
const precons = readPrecons(JSON.parse(readFileSync('frontend/public/precons/commander.json', 'utf8')));
const setFiles = new Map();
const setFile = (set) => {
  if (!setFiles.has(set)) { const path = `frontend/public/data/printings/set-${set}.json`; setFiles.set(set, existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null); }
  return setFiles.get(set);
};

let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) { failures.push(label); if (failures.length <= 20) console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); } };

check('the file reads, with every Commander precon (at least 200)', precons !== null && precons.length >= 200, String(precons?.length));
check('every id is different', new Set(precons.map((p) => p.id)).size === precons.length);
for (const precon of precons) {
  const label = `${precon.name} (${precon.set})`;
  const parsed = parseDeckText(precon.text);
  const matched = matchDeck(index, parsed.entries);
  const files = new Map(printingSetsNeeded(matched.results).map((set) => [set, setFile(set)]));
  const preview = makePreview(parsed, matched, {}, files);
  const unmatched = preview.lines.filter((line) => line.status !== 'matched');
  const badPrinting = preview.lines.filter((line) => line.printingProblems.length);
  check(`${label}: reads with no errors`, parsed.errors.length === 0 && parsed.warnings.length === 0, JSON.stringify([parsed.errors, parsed.warnings]).slice(0, 200));
  check(`${label}: every card is known`, unmatched.length === 0, unmatched.map((line) => line.typed).join('; '));
  check(`${label}: every printing is found`, badPrinting.length === 0, badPrinting.map((line) => `${line.typed} ${JSON.stringify(line.printingProblems)}`).join('; ').slice(0, 300));
  const built = buildSavedDeck(preview, { name: precon.name, text: precon.text, commanderIds: preview.commander.ids });
  check(`${label}: saves as a 100-card deck with its commander`, built.ok && mainDeckCount(built.deck) === 100 && built.deck.commander.length === precon.commanders.length && precon.size === 100, built.ok ? `${mainDeckCount(built.deck)} cards, ${built.deck.commander.length} commanders` : built.error);
}
if (failures.length) { console.log(`\n${failures.length} of ${checks} precon checks FAILED.`); process.exit(1); }
console.log(`All ${checks} precon checks passed.`);
