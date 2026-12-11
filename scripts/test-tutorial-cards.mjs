// The tutorial's pinned cards (shared/tutorial/lessons/*.mjs CARDS) against the real card list: id, type line, cost, keywords, power and
// toughness, and mana must match what frontend/public/data/cards.json says. Skipped when the card list isn't built (it isn't in git: run
// `npm run cards`). Run: node scripts/test-tutorial-cards.mjs
import { existsSync, readFileSync } from 'node:fs';
import { CARDS } from '../shared/tutorial/lessons/index.mjs';

const LIST = 'frontend/public/data/cards.json';
if (!existsSync(LIST)) { console.log('Tutorial card checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }
const byName = new Map();
for (const card of JSON.parse(readFileSync(LIST, 'utf8'))) if (!byName.has(card.n)) byName.set(card.n, card);

let checks = 0;
const failures = [];
for (const [name, pinned] of Object.entries(CARDS)) {
  if (pinned.token) continue; // (tokens aren't in the card list)
  checks++;
  const real = byName.get(name);
  if (!real) { failures.push(`${name}: not in the card list`); continue; }
  for (const field of ['i', 't', 'm', 'k', 'pt', 'mn']) {
    checks++;
    if (JSON.stringify(pinned[field] ?? null) !== JSON.stringify(real[field] ?? null)) failures.push(`${name}.${field}: pinned ${JSON.stringify(pinned[field])}, list ${JSON.stringify(real[field])}`);
  }
}
if (failures.length) { console.error(`FAILED: ${failures.length} tutorial cards differ from the card list:\n${failures.join('\n')}`); process.exit(1); }
console.log(`All ${checks} tutorial card checks passed (${Object.keys(CARDS).length} cards).`);
