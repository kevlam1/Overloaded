// An Equipment or Aura under the card it is on, in a lesson or a puzzle (Kevin, 2026-12-19: "the equipment should move to under the card like outside of
// lessons/puzzles"): which cards sit under another, their places 1 cell out per card on the side picked in Settings, and the order they are drawn in.
// node scripts/test-tutorial-tucked.mjs
import { tuckedOn, tuckCells, drawOrder, tuckKey } from '../shared/tutorial/tucked.mjs';
import { lessonById } from '../shared/tutorial/lessons/index.mjs';
import { start, act } from '../shared/tutorial/runner.mjs';

let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) { failures.push(label); console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const bears = { uid: 'bears', n: 'Grizzly Bears' };
const elves = { uid: 'elves', n: 'Llanowar Elves' };
const collar = { uid: 'collar', n: 'Basilisk Collar', grant: { cost: '{2}' }, att: 'bears' };
const strength = { uid: 'strength', n: 'Unholy Strength', aura: { p: 2 }, att: 'bears' };
const cells = new Map([['bears', { col: 20, row: 30 }], ['elves', { col: 32, row: 30 }]]);

// which cards sit under another
check('an Equipment on a creature of the same side sits under it', tuckedOn(collar, [bears, collar]) === 'bears');
check('an Aura on a creature of the same side sits under it', tuckedOn(strength, [bears, strength]) === 'bears');
check('one on a card of another side does not (Pacifism on your creature)', tuckedOn({ ...strength, att: 'isamaru' }, [strength]) === null);
check('an unattached Equipment does not', tuckedOn({ ...collar, att: undefined }, [bears, collar]) === null);
check('a card that is neither Equipment nor Aura does not', tuckedOn({ uid: 'x', att: 'bears' }, [bears]) === null);

// where: 1 cell out for each card, on the side from Settings
check('Top: 1 cell above the creature', same(tuckCells([bears, collar], cells).get('collar'), { col: 20, row: 29 }));
check('a second one: 2 cells above, the first nearest', same([...tuckCells([bears, strength, collar], cells)], [['strength', { col: 20, row: 29 }], ['collar', { col: 20, row: 28 }]]));
check('Bottom: 1 cell below', same(tuckCells([bears, collar], cells, { side: 'bottom' }).get('collar'), { col: 20, row: 31 }));
check('Left: 1 cell to the left', same(tuckCells([bears, collar], cells, { side: 'left' }).get('collar'), { col: 19, row: 30 }));
check('Right: 1 cell to the right', same(tuckCells([bears, collar], cells, { side: 'right' }).get('collar'), { col: 21, row: 30 }));
check('a side it does not know: Top', same(tuckCells([bears, collar], cells, { side: 'up' }).get('collar'), { col: 20, row: 29 }));
check('across the table (facing 2): the top of the card as its owner reads it, below on your screen', same(tuckCells([bears, collar], cells, { facing: 2 }).get('collar'), { col: 20, row: 31 }));
check('the creature and the others keep their own places (only the tucked cards are given one)', same([...tuckCells([bears, collar, elves], cells).keys()], ['collar']));

// the order: under first, so drawn behind
check('drawn just before its creature, the farthest first', same(drawOrder([elves, bears, strength, collar]).map((card) => card.uid), ['elves', 'collar', 'strength', 'bears']));
check('nothing attached: the order stays', same(drawOrder([bears, elves]).map((card) => card.uid), ['bears', 'elves']));

// what sits under what, to tell when the cards glide
check('equipping changes it', tuckKey([bears, { ...collar, att: undefined }]) !== tuckKey([bears, collar]));
check('tapping a card does not', tuckKey([bears, collar]) === tuckKey([{ ...bears, tapped: true }, collar]));

// the real lessons
const ping = lessonById('trick-deathtouch-ping');
let state = start(ping);
check('A deathtouch ping: the Collar starts in its own place', tuckedOn(state.you.battlefield.find((card) => card.uid === 'collar'), state.you.battlefield) === null);
for (const action of ping.solution.slice(0, 3)) state = act(state, action, ping);
check('A deathtouch ping: once equipped it sits under the Pyromancer', tuckedOn(state.you.battlefield.find((card) => card.uid === 'collar'), state.you.battlefield) === 'pyromancer');
const leaves = lessonById('trick-aura-leaves');
state = start(leaves);
check('Unholy Strength and a Collar: both under the Bears, the Collar farthest out', same(drawOrder(state.you.battlefield).map((card) => card.uid), ['collar', 'strength', 'bears']));
for (const action of leaves.solution) state = act(state, action, leaves);
check('Unholy Strength and a Collar: the Bears died, so the Collar is in its own place again', tuckedOn(state.you.battlefield.find((card) => card.uid === 'collar'), state.you.battlefield) === null);
const legend = lessonById('trick-legend-rule');
state = start(legend);
check('A second Isamaru: their Pacifism on your Isamaru stays on their side', tuckedOn(state.opp.battlefield.find((card) => card.uid === 'pacifism'), state.opp.battlefield) === null);

if (failures.length) { console.log(`${failures.length} of ${checks} tucked-card checks FAILED.`); process.exit(1); }
console.log(`All ${checks} tucked-card checks passed.`);
