// Checks shared/dice.mjs. Run: node scripts/test-dice.mjs
import { rollDice, rollText, readSides, secureRandom, newRolls, MAX_DICE } from '../shared/dice.mjs';

let failed = 0;
const check = (label, pass) => { if (!pass) { failed++; console.log(`FAIL  ${label}`); } };

const counts = new Array(6).fill(0);
for (let i = 0; i < 60000; i++) counts[rollDice({ sides: 6 }).results[0] - 1]++;
check('a D6 gives 1 to 6, each about equally often', counts.every((c) => c > 9400 && c < 10600));
check('a fair random number stays in range', Array.from({ length: 1000 }, () => secureRandom(100)).every((n) => n >= 0 && n < 100));
check('the sentence for one die, with "an" before 8', rollText(rollDice({ sides: 20 }, () => 16)) === 'rolled a 17 on a D20' && rollText({ coin: false, sides: 20, results: [8] }) === 'rolled an 8 on a D20');
check('the sentence for several dice and for coins', rollText({ coin: false, sides: 6, results: [3, 5] }) === 'rolled 3 and 5 on 2 D6 (total 8)' && rollText(rollDice({ coin: true, count: 2 }, () => 0)) === 'flipped 2 coins: heads, heads');
check('custom sides 2 to 100 only, and at most 10 dice', readSides('37') === 37 && readSides('1') === null && readSides('101') === null && readSides('4.5') === null && rollDice({ sides: 6, count: MAX_DICE + 1 }) === null);
const seen = new Map();
const branch = (log) => ({ match: 1, log });
check('a player seen first is only remembered', newRolls(seen, { bob: branch({ 0: { k: 1, t: 'rolled a 3 on a D6', n: 1, at: 1 } }) }, { match: 1 }).length === 0);
const found = newRolls(seen, { bob: branch({ 0: { k: 1, t: 'rolled a 3 on a D6' }, 1: { k: 2, t: 'drew a card' }, 2: { k: 3, t: 'flipped tails' } }), me: branch({ 0: { k: 9, t: 'rolled a 1 on a D4' } }) }, { me: 'me', match: 1 });
check('only new rolls of other players come back', found.length === 1 && found[0].uid === 'bob' && found[0].text === 'flipped tails');

if (failed) { console.log(`${failed} dice checks FAILED.`); process.exit(1); }
console.log('All dice checks passed.');
