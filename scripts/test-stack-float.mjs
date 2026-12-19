// Tests for shared/stack-float.mjs: what the stack floating over the table shows (one check per thing that can happen to the stack).
import { floatPlan, MAX_SHOWN } from '../shared/stack-float.mjs';

let checks = 0;
const same = (label, actual, expected) => {
  checks++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) { console.log(`FAILED CHECK: ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); process.exit(1); }
};
const card = (id, n, owner) => ({ id, kind: 'card', card: { uid: `stack-${id}`, n }, ...(owner ? { owner } : {}) });
const note = (id, text) => ({ id, kind: 'text', text });
const stack = (...items) => ({ items });
const shape = (plan) => plan.items.map((item) => [item.id, item.depth, item.number]);

same('an empty stack floats nothing', floatPlan(null, stack()).items, []);
same('one card: in front, number 1', shape(floatPlan(null, stack(card('s1', 'Shock')))), [['s1', 0, 1]]);
same('the top of the stack is in front and resolves first', shape(floatPlan(null, stack(card('s2', 'Bolt'), card('s1', 'Shock')))), [['s2', 0, 1], ['s1', 1, 2]]);
same('a note stands in the pile without a number, and the cards keep theirs', shape(floatPlan(null, stack(note('s3', 'hi'), card('s2', 'Bolt'), card('s1', 'Shock')))), [['s3', 0, null], ['s2', 1, 1], ['s1', 2, 2]]);
same('cards are counted for the heading, notes are not', floatPlan(null, stack(note('s3', 'hi'), card('s1', 'Shock'))).cards, 1);
same('an empty note says ...', floatPlan(null, stack(note('s1', ''))).items[0].text, '...');
same('the owner comes along (the live table colours it)', floatPlan(null, stack(card('s1', 'Shock', 'bob'))).items[0].owner, 'bob');
same('the solo table has no owner', floatPlan(null, stack(card('s1', 'Shock'))).items[0].owner, null);
const many = stack(...Array.from({ length: MAX_SHOWN + 2 }, (_, i) => card(`s${20 - i}`, 'X')));
same(`more than ${MAX_SHOWN}: the rest wait behind, counted`, floatPlan(null, many).more, 2);
same('Settings off: nothing floats', floatPlan(null, stack(card('s1', 'Shock')), { on: false }).items, []);

const two = stack(card('s2', 'Bolt'), card('s1', 'Shock'));
same('Resolve top: the top card lifts away', floatPlan(two, stack(card('s1', 'Shock'))).resolved, 's2');
same('Resolve top also takes the notes above the card: still a resolve', floatPlan(stack(note('s3', 'hi'), card('s2', 'Bolt'), card('s1', 'Shock')), stack(card('s1', 'Shock'))).resolved, 's2');
same('a card taken off from below drops', floatPlan(two, stack(card('s2', 'Bolt'))).resolved, null);
same('a card taken off from under a note drops', floatPlan(stack(note('s3', 'hi'), card('s2', 'Bolt')), stack(note('s3', 'hi'))).resolved, null);
same('a clear drops everything', floatPlan(two, stack()).resolved, null);
same('a new card on top is not a resolve', floatPlan(two, stack(card('s3', 'Fry'), card('s2', 'Bolt'), card('s1', 'Shock'))).resolved, null);
same('the first look is not a resolve', floatPlan(null, stack(card('s1', 'Shock'))).resolved, null);
same('a reorder is not a resolve', floatPlan(two, stack(card('s1', 'Shock'), card('s2', 'Bolt'))).resolved, null);

console.log(`All ${checks} floating stack checks passed.`);
