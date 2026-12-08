// Tests for shared/turn-handoff.mjs: when the turn handoff sweep shows, and what it says.
import { handoffStep } from '../shared/turn-handoff.mjs';

let checks = 0;
const same = (label, actual, expected) => {
  checks++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) { console.log(`FAILED CHECK: ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); process.exit(1); }
};
const me = 'u-me';
const turn = (n, uid = 'u-bob', name = 'Bob', match = 1) => ({ match, turn: n, uid, name });

const first = handoffStep(null, turn(3), me);
same('the first turn a page sees is only remembered (a load or a refresh)', first, { seen: { match: 1, turn: 3 }, show: null });
same('the same turn drawn again: nothing', handoffStep(first.seen, turn(3), me).show, null);
same('the turn passes to me: "Your turn", with the turn number', handoffStep(first.seen, turn(4, me, 'Me'), me), { seen: { match: 1, turn: 4 }, show: { mine: true, uid: me, title: 'Your turn', line: 'Turn 4' } });
same("the turn passes to Bob: Bob's turn", handoffStep({ match: 1, turn: 4 }, turn(5), me).show, { mine: false, uid: 'u-bob', title: "Bob's turn", line: 'Turn 5' });
same('two passes seen at once: one sweep, for the turn now', handoffStep({ match: 1, turn: 4 }, turn(6, 'u-cy', 'Cy'), me).show?.title, "Cy's turn");
same('a take-back (the turn number goes down): nothing, and the lower turn is remembered', handoffStep({ match: 1, turn: 6 }, turn(5), me), { seen: { match: 1, turn: 5 }, show: null });
same('a new match: nothing (the who-goes-first reveal shows it)', handoffStep({ match: 1, turn: 9 }, turn(1, 'u-bob', 'Bob', 2), me), { seen: { match: 2, turn: 1 }, show: null });
same('nobody in the seat (they left): nothing', handoffStep({ match: 1, turn: 2 }, { match: 1, turn: 3, uid: null, name: null }, me).show, null);
same('a player with no name: nothing', handoffStep({ match: 1, turn: 2 }, turn(3, 'u-x', '  '), me).show, null);
same('no turn number: nothing, and what was seen is kept', handoffStep({ match: 1, turn: 2 }, { match: 1 }, me), { seen: { match: 1, turn: 2 }, show: null });
same('the solo table (no match, my turn every turn)', handoffStep({ match: null, turn: 1 }, { match: null, turn: 2, uid: me, name: '' }, me).show, { mine: true, uid: me, title: 'Your turn', line: 'Turn 2' });

console.log(`All ${checks} turn handoff checks passed.`);
