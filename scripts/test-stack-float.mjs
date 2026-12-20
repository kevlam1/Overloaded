// Tests for shared/stack-float.mjs: what the stack floating over the table shows (one check per thing that can happen to the stack), how its cards fit and move, where it
// stands and the priority dots under it.
import { floatPlan, MAX_SHOWN, fitPile, pileFit, MARGIN, STEP, MIN_STEP, MAX_FIT, TILT, SHRINK, drumPose, wheelTurn, peeking, PEEKS, thumbShift, REVEAL, dropDepth, makeRoom, offPile, placeIn, placeFraction, readPlaces, priorityDots } from '../shared/stack-float.mjs';

let checks = 0;
const same = (label, actual, expected) => {
  checks++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) { console.log(`FAILED CHECK: ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); process.exit(1); }
};
const card = (id, n, owner) => ({ id, kind: 'card', card: { uid: `stack-${id}`, n }, ...(owner ? { owner } : {}) });
const note = (id, text) => ({ id, kind: 'text', text });
const stack = (...items) => ({ items });
const shape = (plan) => plan.items.map((item) => [item.id, item.depth, item.number]);

// what floats
same('an empty stack floats nothing', floatPlan(null, stack()).items, []);
same('one card: in front, number 1', shape(floatPlan(null, stack(card('s1', 'Shock')))), [['s1', 0, 1]]);
same('the top of the stack is in front and resolves first', shape(floatPlan(null, stack(card('s2', 'Bolt'), card('s1', 'Shock')))), [['s2', 0, 1], ['s1', 1, 2]]);
same('a note stands in the pile without a number, and the cards keep theirs', shape(floatPlan(null, stack(note('s3', 'hi'), card('s2', 'Bolt'), card('s1', 'Shock')))), [['s3', 0, null], ['s2', 1, 1], ['s1', 2, 2]]);
same('cards are counted for the heading, notes are not', floatPlan(null, stack(note('s3', 'hi'), card('s1', 'Shock'))).cards, 1);
same('a note keeps its own words (an empty one is being written)', floatPlan(null, stack(note('s1', ''))).items[0].text, '');
same('the owner comes along (the live table colours it)', floatPlan(null, stack(card('s1', 'Shock', 'bob'))).items[0].owner, 'bob');
same('the solo table has no owner', floatPlan(null, stack(card('s1', 'Shock'))).items[0].owner, null);
const many = stack(...Array.from({ length: MAX_SHOWN + 2 }, (_, i) => card(`s${20 - i}`, 'X')));
same(`more than fit: the rest wait behind, counted`, floatPlan(null, many).more, 2);
same('a smaller pile counts more waiting', floatPlan(null, many, { shown: 3 }).more, MAX_SHOWN - 1);
same('Settings off: nothing floats', floatPlan(null, stack(card('s1', 'Shock')), { on: false }).items, []);

// how it went
const two = stack(card('s2', 'Bolt'), card('s1', 'Shock'));
same('Resolve top: the top card lifts away', floatPlan(two, stack(card('s1', 'Shock'))).resolved, 's2');
same('Resolve top also takes the notes above the card: still a resolve', floatPlan(stack(note('s3', 'hi'), card('s2', 'Bolt'), card('s1', 'Shock')), stack(card('s1', 'Shock'))).resolved, 's2');
same('a card taken off from below drops', floatPlan(two, stack(card('s2', 'Bolt'))).resolved, null);
same('a card taken off from under a note drops', floatPlan(stack(note('s3', 'hi'), card('s2', 'Bolt')), stack(note('s3', 'hi'))).resolved, null);
same('a clear drops everything', floatPlan(two, stack()).resolved, null);
same('a new card on top is not a resolve', floatPlan(two, stack(card('s3', 'Fry'), card('s2', 'Bolt'), card('s1', 'Shock'))).resolved, null);
same('the first look is not a resolve', floatPlan(null, stack(card('s1', 'Shock'))).resolved, null);
same('a reorder is not a resolve', floatPlan(two, stack(card('s1', 'Shock'), card('s2', 'Bolt'))).resolved, null);

// fitting the room above the front card (a card 170 px tall)
same('a few cards keep the full step', fitPile(3, 240, 170), { step: STEP, shown: 3 });
same('more cards share the room with a smaller step, all standing', fitPile(9, 240, 170).shown, 9);
same('the step never goes under the name bar', fitPile(30, 120, 170).step, MIN_STEP);
same('past that, the rest wait behind', fitPile(30, 120, 170).shown, 7);
same('never more than ten stand, however much room (Kevin, 2026-12-19: "cap it to 10 items shown")', [MAX_FIT, fitPile(30, 2000, 170).shown], [10, 10]);
same('no room above: only the front card stands', fitPile(4, 0, 170).shown, 1);
same('one card stands alone', fitPile(1, 240, 170), { step: STEP, shown: 1 });

// thumbing through: the pointer on a card behind
same('the front card shows whole already', thumbShift(0, STEP, 2), { up: 0, down: 0 });
same('a card behind rises so most of it shows', thumbShift(2, STEP, 2).up, REVEAL - STEP);
same('without room above, the cards in front sink instead', thumbShift(2, STEP, 0), { up: 0, down: Math.min(0.3, REVEAL - STEP) });

// the drum (Kevin, 2026-12-19: the drum sketch, with the cards "not as rotated")
same('the front card faces you, whole', drumPose(0, 10), { tilt: 0, scale: 1 });
same('each older card leans back a little more and is a little smaller, the back one about 9 degrees (flatter, Kevin 2026-12-19)', [drumPose(1, 10), drumPose(9, 10)], [{ tilt: TILT, scale: 1 - SHRINK }, { tilt: 9, scale: 0.955 }]);
same('a card waiting unseen stands one place over the back card, to roll in from there', [drumPose(10, 10), drumPose(13, 10)], [{ tilt: 10, scale: 0.95 }, { tilt: 10, scale: 0.95 }]);
same('a card rolled out at the front leans toward you and comes closer', drumPose(-1, 10), { tilt: -11, scale: 1.036 });
same('no place, no lean', drumPose(Number.NaN, 10), { tilt: 0, scale: 1 });
same('a mouse notch up rolls the drum one card deeper (Kevin, 2026-12-19: "reverse scrolling on the stack")', wheelTurn(0, -100), { sum: 0, turn: 1 });
same('a notch down rolls it back toward the top of the stack', wheelTurn(0, 100), { sum: 0, turn: -1 });
same('small trackpad moves add up to a turn', [wheelTurn(0, -15), wheelTurn(-15, -15), wheelTurn(-30, -15)], [{ sum: -15, turn: 0 }, { sum: -30, turn: 0 }, { sum: 0, turn: 1 }]);
same('turning the other way starts the count again', wheelTurn(-30, 15), { sum: 15, turn: 0 });
// a waiting card an arrow touches peeks out over the back card (Kevin, 2026-12-19: an arrow from card 1 to card 11 pointed at the stack's bar)
same('a waiting card an arrow ends at peeks out', peeking(['k', 'l', 'm'], [{ id: 'a1', from: 'a', to: { item: 'l' } }]), ['l']);
same('so does one an arrow starts at, nearest first', peeking(['k', 'l', 'm'], [{ id: 'a1', from: 'm', to: { card: 'c3' } }, { id: 'a2', from: 'a', to: { item: 'k' } }]), ['k', 'm']);
same('an arrow to a card of the table or a standing card makes nothing peek', peeking(['k', 'l'], [{ id: 'a1', from: 'a', to: { card: 'c3' } }, { id: 'a2', from: 'a', to: { item: 'b' } }]), []);
same(`at most ${PEEKS} peek`, peeking(['k', 'l', 'm', 'n'], ['k', 'l', 'm', 'n'].map((id, n) => ({ id: `a${n}`, from: 'a', to: { item: id } }))), ['k', 'l', 'm']);
same('nothing waiting or no arrows, nothing peeks', [peeking([], [{ from: 'a', to: { item: 'k' } }]), peeking(['k'], undefined), peeking(null, [])], [[], [], []]);

// carrying a card in the pile (steps of 40 px, 4 cards)
same('carried up two steps, it goes two places back', dropDepth(0, -80, 40, 4), 2);
same('carried down to the front', dropDepth(3, 120, 40, 4), 0);
same('never past the back of the pile', dropDepth(1, -400, 40, 4), 3);
same('a small wobble keeps its place', dropDepth(1, 12, 40, 4), 1);
same('carried back: the ones it passes step forward', [0, 1, 2, 3].map((d) => makeRoom(d, 0, 2)), [0, -1, -1, 0]);
same('carried forward: the ones it passes step back', [0, 1, 2, 3].map((d) => makeRoom(d, 3, 1)), [0, 1, 1, 0]);
same('carried far to the side, it is off the pile', [offPile(100, 120), offPile(-140, 120)], [false, true]);

// where it stands (a board 1000 by 600 at 0, 40; a card 120 by 167, the bar 80)
const area = { left: 0, top: 40, width: 1000, height: 600 };
const size = { w: 120, h: 167, bar: 80 };
same('by default in the middle of the right side', placeIn(area, size), { left: 846, top: 257 });
same('a place the player chose', placeIn(area, size, { fx: 0, fy: 0 }), { left: 34, top: 52 });
same('a place is kept inside the board', placeIn(area, size, { fx: 1, fy: 1 }), { left: 868, top: 393 });
same('a moved place is kept as parts of the room, and read back the same', placeIn(area, size, placeFraction(area, size, { left: 451, top: 222 })), { left: 451, top: 222 });
same('a place dragged past the edge is kept at the edge', placeFraction(area, size, { left: -50, top: 9999 }), { fx: 0, fy: 1 });
// the same height wherever it stands (Kevin, 2026-12-19: "i dont like how the height adjusts too much based on the vertical position"): the fit is the board's, and the place keeps all of it on the board
same('a few cards keep the full step, wherever the pile is', pileFit(3, 600, 167, 80), { step: STEP, shown: 3, up: 80 });
same('ten cards share the board\'s room with a smaller step, all standing', [pileFit(10, 600, 167, 80).shown, pileFit(10, 600, 167, 80).up], [10, 341]);
same('past ten, the pile is as tall as with ten, and the rest wait', pileFit(14, 600, 167, 80), pileFit(10, 600, 167, 80));
// a waiting card an arrow touches peeks out over the back card: the steps make room for it, so it stays on the board and the pile is no taller
const peeked = pileFit(12, 600, 167, 80, 1);
same('with one card peeking out, ten still stand, the steps are smaller, and the pile with the peek is as tall as ten without', [peeked.shown, peeked.step < pileFit(12, 600, 167, 80).step, peeked.up], [10, true, 341]);
same(`room for at most ${PEEKS} peeks`, pileFit(14, 600, 167, 80, 9).step, pileFit(14, 600, 167, 80, PEEKS).step);
const three = { ...size, up: pileFit(3, 600, 167, 80).up };
same('moved up to the top, the pile stops with its back card on the board', placeIn(area, three, { fx: 0, fy: 0 }).top - three.up, area.top + MARGIN);
same('a pile as tall as the board stays at that height, up or down', [placeIn(area, { ...size, up: 341 }, { fx: 0, fy: 0 }).top, placeIn(area, { ...size, up: 341 }, { fx: 1, fy: 1 }).top], [393, 393]);
same('a moved place of a taller pile reads back the same', placeIn(area, three, placeFraction(area, three, { left: 451, top: 222 })), { left: 451, top: 222 });
same('kept places are read strictly', readPlaces(JSON.stringify({ solo: { fx: 0.5, fy: 0.25 }, grid: { fx: 2, fy: 0 }, 'x y': { fx: 0, fy: 0 }, shared: 'no' })), { solo: { fx: 0.5, fy: 0.25 } });
same('damaged text keeps nothing', readPlaces('{oops'), {});

// the priority dots
const round = { rows: [{ uid: 'b', state: 'passed' }, { uid: 'c', state: 'holding' }, { uid: 'me', state: 'waiting' }] };
same('one dot for each player asked, with its words', priorityDots(round, { b: 'Bob', c: 'Cy' }, 'me'), [
  { uid: 'b', state: 'passed', label: 'Bob passed' }, { uid: 'c', state: 'holding', label: 'Cy is responding' }, { uid: 'me', state: 'waiting', label: 'Waiting for you' }]);
same('no round, no dots', priorityDots(null), []);

console.log(`All ${checks} floating stack checks passed.`);
