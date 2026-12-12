// The tutorial's lesson cards against the real card list: shared/tutorial/card-data.mjs must be exactly what
// scripts/make-tutorial-cards.mjs writes from frontend/public/data/cards.json (picture, type line, cost, keywords, power and toughness,
// mana), and every lesson card must get its fields from it. Skipped when the card list isn't built (it isn't in git: run `npm run cards`).
// Run: node scripts/test-tutorial-cards.mjs
import { existsSync, readFileSync } from 'node:fs';
import { CARDS, LESSON_CARD_NAMES } from '../shared/tutorial/lessons/index.mjs';
import { CARD_DATA } from '../shared/tutorial/card-data.mjs';
import { cardDataText, LIST, OUT } from './make-tutorial-cards.mjs';

let checks = 0;
const failures = [];
const check = (label, pass) => { checks++; if (!pass) failures.push(label); };

// without the card list: the lesson cards still each have their list fields (the generated file is in git)
for (const name of LESSON_CARD_NAMES) check(`${name} has its card-list fields (run node scripts/make-tutorial-cards.mjs)`, Boolean(CARD_DATA[name]?.i) && CARDS[name].i === CARD_DATA[name].i && typeof CARDS[name].t === 'string');
check('the generated file has no card that no lesson uses', Object.keys(CARD_DATA).every((name) => LESSON_CARD_NAMES.includes(name)));

if (existsSync(LIST)) {
  const list = JSON.parse(readFileSync(LIST, 'utf8'));
  check(`${OUT} is what the card list gives (run node scripts/make-tutorial-cards.mjs)`, readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') === cardDataText(list));
  // the picture is a paper printing (prints.json lists only those): Raging Goblin's was Arena's until 2026-12-11 (log entry 538)
  const PRINTS = '.vercel/cache/overloaded/prints.json';
  if (existsSync(PRINTS)) {
    const prints = JSON.parse(readFileSync(PRINTS, 'utf8')).cards;
    for (const name of LESSON_CARD_NAMES) check(`${name}'s picture is a paper printing`, (prints[name] ?? []).some((row) => row[2] === CARDS[name].i));
  }
} else console.log('(the card list is not built here: the comparison with it is skipped. Run `npm run cards`.)');

if (failures.length) { console.error(`FAILED: ${failures.length} tutorial card checks:\n${failures.join('\n')}`); process.exit(1); }
console.log(`All ${checks} tutorial card checks passed (${LESSON_CARD_NAMES.length} cards).`);
