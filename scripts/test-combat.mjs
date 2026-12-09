// Tests for shared/combat.mjs: reading and storing attacks, declaring and taking them back, cards that leave, the lanes every page draws, and the power at each target.
// Run: node scripts/test-combat.mjs
import { readAttacks, packAttacks, declareAttack, stillAttacking, combatLanes, powerAt, attackWords, MAX_ATTACKERS } from '../shared/combat.mjs';

let checks = 0;
const same = (label, actual, expected) => {
  checks++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) { console.log(`FAILED CHECK: ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); process.exit(1); }
};
const list = (attacks) => [...attacks];

// reading what is stored
same('this turn’s attacks, in card-number order', list(readAttacks({ n: 4, a: { c12: 'bob', c3: 'bob:c7' } }, 4)), [['c3', 'bob:c7'], ['c12', 'bob']]);
same('another turn’s: none (they clear when the turn passes)', list(readAttacks({ n: 3, a: { c3: 'bob' } }, 4)), []);
same('a damaged entry is left out, the rest kept', list(readAttacks({ n: 4, a: { c3: 'bob', x1: 'bob', c4: 'bob:x', c5: '' } }, 4)), [['c3', 'bob']]);
same('nothing stored', list(readAttacks(null, 4)), []);
same('at most 250', readAttacks({ n: 1, a: Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`c${i + 1}`, 'bob'])) }, 1).size, MAX_ATTACKERS);

// storing
same('stored with the turn', packAttacks(new Map([['c3', 'bob']]), 4), { n: 4, a: { c3: 'bob' } });
same('none: deleted', packAttacks(new Map(), 4), null);

// declaring
let made = declareAttack(new Map(), ['c3', 'c5'], { owner: 'bob' });
same('two creatures attack Bob', [list(made.attacks), made.stopped], [[['c3', 'bob'], ['c5', 'bob']], false]);
made = declareAttack(made.attacks, ['c3', 'c5'], { owner: 'bob' });
same('pressed again for the same target: they stop', [list(made.attacks), made.stopped], [[], true]);
made = declareAttack(new Map([['c3', 'bob']]), ['c3', 'c5'], { owner: 'bob' });
same('one already attacking, one not: both attack (it is not taken back)', [list(made.attacks), made.stopped], [[['c3', 'bob'], ['c5', 'bob']], false]);
made = declareAttack(new Map([['c3', 'bob']]), ['c3'], { owner: 'carol' });
same('another target moves the attack', list(made.attacks), [['c3', 'carol']]);
made = declareAttack(new Map(), ['c3'], { owner: 'bob', card: 'c7' });
same('a planeswalker or battle: the card is the target', list(made.attacks), [['c3', 'bob:c7']]);
same('nothing picked: no change', list(declareAttack(new Map([['c3', 'bob']]), [], { owner: 'bob' }).attacks), [['c3', 'bob']]);
same('a target that is not one: no change', list(declareAttack(new Map(), ['c3'], { owner: 'b-o-b' }).attacks), []);
const before = new Map([['c3', 'bob']]);
declareAttack(before, ['c5'], { owner: 'bob' });
same('the old Map is not changed', list(before), [['c3', 'bob']]);

// cards that left
same('a card that left the battlefield stops attacking', list(stillAttacking(new Map([['c3', 'bob'], ['c5', 'bob']]), new Set(['c5']))), [['c5', 'bob']]);
const kept = new Map([['c3', 'bob']]);
same('...the same Map when every one is still there', stillAttacking(kept, new Set(['c3'])) === kept, true);

// the lanes
const branches = {
  alice: { atk: { n: 4, a: { c3: 'bob', c5: 'bob', c6: 'bob:c7', c8: 'carol' } } },
  bob: { atk: { n: 3, a: { c1: 'alice' } } }, // (last turn's: not drawn)
  carol: { atk: { n: 4, a: { c2: 'carol', c4: 'dave' } } }, // (herself, and a player who is out)
};
const lanes = combatLanes(branches, 4, ['alice', 'bob', 'carol']);
same('one lane per attacker and target', lanes.map((lane) => `${lane.owner}>${lane.text}:${lane.cards.join('+')}`), ['alice>bob:c3+c5', 'alice>bob:c7:c6', 'alice>carol:c8']);
same('a lane says whose target it is', lanes[1].target, { owner: 'bob', card: 'c7' });
same('no attacks: no lanes', combatLanes({}, 4, ['alice', 'bob']), []);

// the power at each target
const power = { c3: 2, c5: 7, c6: 3, c8: null };
const totals = powerAt(lanes, (owner, card) => power[card]);
same('Bob is attacked by 9 power, his planeswalker by 3, Carol by a creature with none', [...totals], [['bob', 9], ['bob:c7', 3], ['carol', 0]]);
same('the words', [attackWords(9), attackWords(0)], ['Attacked by 9 power', 'Attacked']);
same('a negative power counts 0', [...powerAt([{ owner: 'alice', text: 'bob', cards: ['c1'] }], () => -2)], [['bob', 0]]);

console.log(`All ${checks} combat checks passed.`);
