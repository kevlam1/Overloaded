// Tests for shared/combat.mjs: reading and storing attacks, declaring and taking them back, cards that leave, the lanes every page draws, and the power at each target.
// Run: node scripts/test-combat.mjs
import { readAttacks, packAttacks, declareAttack, stillAttacking, combatLanes, powerAt, attackWords, attackBadge, MAX_ATTACKERS, attackArrowPath, ATTACK_ARROW, wayIn, hasVigilance, attackTaps, untapOnStop, tapWords } from '../shared/combat.mjs';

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
const powerOf = (owner, card) => power[card];
const totals = powerAt(lanes, powerOf);
same('Bob is attacked by 9 power, his planeswalker by 3, Carol by a creature with none', [...totals].map(([text, t]) => [text, t.power]), [['bob', 9], ['bob:c7', 3], ['carol', 0]]);
same('the words', [attackWords({ power: 9, open: 2 }), attackWords({ power: 0, open: 1 })], ['Attacked by 9 power', 'Attacked']);
same('a negative power counts 0', powerAt([{ owner: 'alice', text: 'bob', cards: ['c1'] }], () => -2).get('bob').power, 0);
// blocked attackers deal no damage to the player: only the ones nobody blocks are counted
const blocked = powerAt(lanes, powerOf, new Set(['alice:c5']));
same('Bob blocks the 7-power attacker: 2 power is coming at him, 1 attacker open and 1 blocked', blocked.get('bob'), { power: 2, open: 1, blocked: 1 });
same('...and the words count only the open one', attackWords(blocked.get('bob')), 'Attacked by 2 power');
const allBlocked = powerAt(lanes, powerOf, new Set(['alice:c3', 'alice:c5']));
same('every attacker at Bob blocked: "Attacked, all blocked"', attackWords(allBlocked.get('bob')), 'Attacked, all blocked');
// the badge on the target (design F, 2026-12-19): a minus and the power nobody blocks, "Blocked" when all are, nothing when the open ones have no power
same('the badge: -9, Blocked, or nothing', [attackBadge({ power: 9, open: 2 }), attackBadge(allBlocked.get('bob')), attackBadge({ power: 0, open: 1 })], [`${String.fromCharCode(0x2212)}9`, 'Blocked', '']);
same('a block on another player’s card of the same number does not count', powerAt(lanes, powerOf, new Set(['carol:c3'])).get('bob').power, 9);

// One arrow per attacking card (Kevin, 2026-12-08): the head points at the target's middle, the tail is a sharp point, the size follows the card's size on screen, and several fan out
{const pill = { left: 60, top: 150, width: 190, height: 40 };
const card = (x, y, w = 120) => ({ left: x, top: y, width: w, height: w * 1.4 });
const arrow = attackArrowPath(card(1000, 380), pill);
const deg = (v) => Math.atan2(v.y, v.x) * 180 / Math.PI;
const last = arrow.route.at(-1); const before = arrow.route.at(-2);
const headWay = deg({ x: last.x - before.x, y: last.y - before.y }); const toMiddle = deg({ x: arrow.aim.x - last.x, y: arrow.aim.y - last.y });
same("the head points at the target's middle (within 2 degrees)", Math.abs(headWay - toMiddle) < 2, true);
same("the tip is just outside the target's box", arrow.tip.y >= pill.top + pill.height && arrow.tip.y <= pill.top + pill.height + ATTACK_ARROW.gap + 0.01 || arrow.tip.x >= pill.left + pill.width, true);
const firstBody = arrow.body.match(/^M ([\d.-]+) ([\d.-]+)/).slice(1).map(Number);
same("the tail starts narrow, not sharp: about 4 px wide on a full-size card (Kevin, 2026-12-19)", Math.abs(Math.hypot(firstBody[0] - arrow.origin.x, firstBody[1] - arrow.origin.y) - ATTACK_ARROW.tail / 2) < 0.3, true);
same("the head is a solid piece of its own, and the body stops at its base", [typeof arrow.head, typeof arrow.shaft, Number.isFinite(arrow.base?.x)], ['string', 'string', true]);
same("the chevrons are open lines (stroked), none closed", [arrow.marks.length > 0, arrow.marks.includes('Z')], [true, false]);
same("a card zoomed far out (30 px) gets a thin arrow, a card at full size a full one", [attackArrowPath(card(1000, 380, 30), pill).scale, attackArrowPath(card(1000, 380, 120), pill).scale], [0.35, 1]);
const fanned = [0, 1].map((index) => attackArrowPath(card(1000, 380), pill, { index, count: 2 }).tip);
same("two attackers at one target: two arrows that end apart", Math.hypot(fanned[0].x - fanned[1].x, fanned[0].y - fanned[1].y) > 10, true);
same("no box: no arrow", attackArrowPath(null, pill), null);}

// The ways in for several arrows at one target (2026-12-09, log entry 483: two cards a few degrees apart got arrows ending 1 pixel apart on the live table)
{const at = (degrees, r = 300) => ({ x: Math.cos(degrees * Math.PI / 180) * r, y: Math.sin(degrees * Math.PI / 180) * r });
const inDeg = (list) => list.map((a) => Math.round(a * 180 / Math.PI));
const gapOf = (list) => { const d = inDeg(list); return Math.abs(((d[0] - d[1] + 540) % 360) - 180); };
same('two cards 6 degrees apart: their arrows come in at least 16 degrees apart', gapOf(wayIn([at(40), at(46)], { x: 0, y: 0 })) >= ATTACK_ARROW.fan, true);
same('...in the order the cards lie, about their middle', inDeg(wayIn([at(46), at(40)], { x: 0, y: 0 })), [51, 35]);
same('cards far apart keep their own ways in', inDeg(wayIn([at(0), at(90)], { x: 0, y: 0 })), [0, 90]);
same('the same works across the left side (180 degrees)', gapOf(wayIn([at(178), at(-178)], { x: 0, y: 0 })) >= ATTACK_ARROW.fan, true);
same('one arrow alone is turned a little; a card on the middle gets none', [inDeg(wayIn([at(30)], { x: 0, y: 0 })), wayIn([{ x: 0, y: 0 }, at(30)], { x: 0, y: 0 })[0]], [[30 + ATTACK_ARROW.single], null]);
const pill = { left: -95, top: -20, width: 190, height: 40 };
const tips = wayIn([at(40), at(46)].map((p) => ({ x: p.x, y: p.y })), { x: 0, y: 0 }).map((angle, n) => attackArrowPath({ left: at([40, 46][n]).x - 60, top: at([40, 46][n]).y - 84, width: 120, height: 168 }, pill, { angle }).tip);
same('...and their arrows end apart on the target', Math.hypot(tips[0].x - tips[1].x, tips[0].y - tips[1].y) > 10, true);
// a small target (a life pill zoomed out, 46 by 10): the fan widens until the tips are 12 pixels apart, never past 75 degrees between neighbors
const small = { left: -23, top: -5, width: 46, height: 10 };
const tipsOn = (angles) => angles.map((angle, n) => attackArrowPath({ left: at([80, 86][n]).x - 20, top: at([80, 86][n]).y - 28, width: 40, height: 56 }, small, { angle }).tip);
const near = tipsOn(wayIn([at(80), at(86)], { x: 0, y: 0 }));
const wide = tipsOn(wayIn([at(80), at(86)], { x: 0, y: 0 }, { box: small, apart: 12 }));
same('a small target: 16 degrees alone leaves the tips close; widened, they are at least 12 pixels apart', [Math.hypot(near[0].x - near[1].x, near[0].y - near[1].y) < 6, Math.hypot(wide[0].x - wide[1].x, wide[0].y - wide[1].y) >= 12], [true, true]);
same('...and the fan stops widening at 75 degrees between neighbors', gapOf(wayIn([at(80), at(86)], { x: 0, y: 0 }, { box: { width: 1, height: 1 }, apart: 1000 })) <= ATTACK_ARROW.widest, true);}

// Attacking taps the attackers (Kevin, 2026-12-09, log entry 484)
{const bears = { uid: 'c1', n: 'Grizzly Bears', k: [] };
const angel = { uid: 'c2', n: 'Serra Angel', k: ['Flying', 'Vigilance'] };
same('printed vigilance, a vigilance counter, or vigilance until end of turn (this turn only)', [hasVigilance(angel, 3), hasVigilance({ ...bears, ct: { vigilance: 1 } }, 3), hasVigilance({ ...bears, eo: { n: 3, k: ['vigilance'] } }, 3), hasVigilance({ ...bears, eo: { n: 2, k: ['vigilance'] } }, 3)], [true, true, true, false]);
same('no vigilance: a plain card, or a face-down one (its face is hidden)', [hasVigilance(bears, 3), hasVigilance({ ...angel, faceDown: true }, 3)], [false, false]);
same('an attack taps the cards without vigilance; one already tapped stays as it is', attackTaps([bears, angel, { uid: 'c3', k: [], tapped: true }], 3), { tap: ['c1'], vigilant: ['c2'], already: ['c3'] });
same('taking the attack back untaps only the cards the attack tapped', untapOnStop([{ ...bears, tapped: true }, { uid: 'c3', tapped: true }, { uid: 'c4', tapped: false }], new Set(['c1', 'c4'])), ['c1']);
same('the words: one card, then several', [tapWords({ tap: ['c1'] }, true), tapWords({ vigilant: ['c2'] }, true), tapWords({ already: ['c3'] }, true), tapWords({ tap: ['c1', 'c5'], vigilant: ['c2'] })], [' Tapped.', ' Vigilance: stays untapped.', ' It was already tapped.', ' 2 tapped, 1 with vigilance.']);}

console.log(`All ${checks} combat checks passed.`);
