// The tutorial's lesson cards against the real card list: shared/tutorial/card-data.mjs must be exactly what
// scripts/make-tutorial-cards.mjs writes from frontend/public/data/cards.json (picture, type line, cost, keywords, power and toughness,
// mana), and every lesson card must get its fields from it. Skipped when the card list isn't built (it isn't in git: run `npm run cards`).
// Run: node scripts/test-tutorial-cards.mjs
import { existsSync, readFileSync } from 'node:fs';
import { CARDS, LESSON_CARD_NAMES } from '../shared/tutorial/lessons/index.mjs';
import { CARD_DATA } from '../shared/tutorial/card-data.mjs';
import { cardDataText, LIST, OUT, localPrints, CROSSOVER, readTokenFile } from './make-tutorial-cards.mjs';
import { shardOf, rulesOf } from '../shared/card-rules.mjs';

let checks = 0;
const failures = [];
const check = (label, pass) => { checks++; if (!pass) failures.push(label); };

// without the card list: the lesson cards still each have their list fields (the generated file is in git)
for (const name of LESSON_CARD_NAMES) check(`${name} has its card-list fields (run node scripts/make-tutorial-cards.mjs)`, Boolean(CARD_DATA[name]?.i) && CARDS[name].i === CARD_DATA[name].i && typeof CARDS[name].t === 'string');
check('the generated file has no card that no lesson uses', Object.keys(CARD_DATA).every((name) => LESSON_CARD_NAMES.includes(name)));

if (existsSync(LIST)) {
  const list = JSON.parse(readFileSync(LIST, 'utf8'));
  const prints = localPrints();
  check(`${OUT} is what the card list gives (run node scripts/make-tutorial-cards.mjs)`, readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') === cardDataText(list, undefined, prints, readTokenFile()));
  if (prints) { // (Kevin, 2026-12-12: no crossover art in lessons; Shock from M21)
    const setOf = (name) => prints.rowsOf(name).find((row) => row.id === CARD_DATA[name].i)?.set;
    const crossover = Object.keys(CARD_DATA).filter((name) => CROSSOVER.test(prints.setName(setOf(name) ?? '')));
    check('no lesson card shows a crossover set\'s picture', crossover.length === 0, crossover.join(', '));
    check('Shock is Core Set 2021\'s, Giant Growth and the Forest Foundations\'', setOf('Shock') === 'm21' && setOf('Giant Growth') === 'fdn' && setOf('Forest') === 'fdn', [setOf('Shock'), setOf('Giant Growth'), setOf('Forest')].join());
  }
  // the picture is a paper printing (prints.json lists only those): Raging Goblin's was Arena's until 2026-12-11 (log entry 538)
  const PRINTS = '.vercel/cache/overloaded/prints.json';
  if (existsSync(PRINTS)) {
    const prints = JSON.parse(readFileSync(PRINTS, 'utf8')).cards;
    for (const name of LESSON_CARD_NAMES.filter((each) => !CARDS[each].token)) check(`${name}'s picture is a paper printing`, (prints[name] ?? []).some((row) => row[2] === CARDS[name].i));
    // (a token, such as Treasure, isn't in that file: its picture is one of its printings in the token list)
    const tokens = readTokenFile();
    for (const name of LESSON_CARD_NAMES.filter((each) => CARDS[each].token)) check(`${name}'s picture is one of its printings in the token list`, (tokens?.tokens ?? []).some((token) => token.name === name && token.printings.some((row) => row.id === CARDS[name].i)));
  }
} else console.log('(the card list is not built here: the comparison with it is skipped. Run `npm run cards`.)');

// ward and protection are typed in the lesson files (the card list has the keyword, not its cost or colors): each must say what the card's own rules
// text says, read from the card rules files (built with the card list, not in git)
const RULES = (name) => `frontend/public/data/rules/${shardOf(name)}.json`;
const COLOR_WORDS = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' };
for (const name of LESSON_CARD_NAMES.filter((each) => CARDS[each].ward || CARDS[each].protection)) {
  if (!existsSync(RULES(name))) { console.log(`(the card rules files are not built here: ${name}'s text is not checked)`); continue; }
  const text = rulesOf(JSON.parse(readFileSync(RULES(name), 'utf8')), name)?.f?.[0]?.x ?? '';
  if (CARDS[name].ward) check(`${name}: ward: ${CARDS[name].ward} matches its text`, text.includes(`Ward {${CARDS[name].ward}}`), text);
  if (CARDS[name].protection) check(`${name}: protection matches its text`, new RegExp(`protection from ${CARDS[name].protection.map((color) => COLOR_WORDS[color]).join(' and from ')}(?! and)`, 'i').test(text), text);
}

if (failures.length) { console.error(`FAILED: ${failures.length} tutorial card checks:\n${failures.join('\n')}`); process.exit(1); }
console.log(`All ${checks} tutorial card checks passed (${LESSON_CARD_NAMES.length} cards).`);
