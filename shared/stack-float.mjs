// What the stack floating over the table shows, and how its cards are moved (src/stack-float.js draws it; Kevin, 2026-12-18). Plain logic with no browser code
// (scripts/test-stack-float.mjs). A stack is shared/stack.mjs's { items } (index 0 is the top, the one that resolves first; the live table's items also carry owner,
// shared/stack-sync.mjs). Sizes are in pixels of the page, or in card heights where it says so.
export const MAX_SHOWN = 6; // the pile's default: cards and notes standing in it; older ones wait unseen behind ("2 more")
export const STEP = 0.24; // how far up each older card stands, in card heights: its name bar and some of its art show
export const MIN_STEP = 0.11; // the least step, when many items share the room: the name bar still shows
export const MAX_FIT = 10; // never more than this in the pile at once, however small the step; the wheel rolls the rest into view (Kevin, 2026-12-19: "cap it to 10 items shown")
export const TILT = 1; // degrees each older card leans back on the drum, about 9 at the back (Kevin: "you dont need to make the cards look as rotated", then 2026-12-19: "make it more flat"; it was 2.2)
export const SHRINK = 0.005; // how much smaller each older card is, as if further round the drum (it was 0.012)
export const PEEKS = 3; // at most this many waiting items an arrow touches peek out over the back card
export const WHEEL_NOTCH = 40; // px of wheel that turn the drum one card (a mouse notch is about 100; a trackpad sends many small ones)
export const REVEAL = 0.55; // how much of a card the pointer is on shows (in card heights): the cards around it make room
export const OFF_PILE = 1.1; // a card carried this many card widths to the side is let go off the stack
export const MARGIN = 12; // px kept between the pile and the board's edges (above its back card, right of its cards)

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const finite = (value) => typeof value === 'number' && Number.isFinite(value);

// prev: the stack as last shown (or null), next: the stack now. on: the Settings switch. shown: how many stand in the pile (fitPile).
// Returns { items: [{ id, kind, card | text, owner, depth, number }], shown, cards, more, resolved }:
//   depth 0 is in front (the top of the stack), each older item one more; number is 1 for the top card, 2 for the next card... (a note has none: it does not resolve);
//   resolved is the id of the top card when the stack is now exactly what was under it (Resolve top, shared/stack.mjs resolveTop, which also takes the notes above it), else null
//   (a card taken off by hand from under a note, a clear: they drop). Taking the top card off by hand looks the same as resolving it, and lifts away too.
export function floatPlan(prev, next, { on = true, shown = MAX_SHOWN } = {}) {
  const list = on && Array.isArray(next?.items) ? next.items : [];
  let number = 0;
  const items = list.map((item, depth) => ({
    id: item.id,
    kind: item.kind === 'card' ? 'card' : 'text',
    ...(item.kind === 'card' ? { card: item.card } : { text: String(item.text ?? '') }),
    owner: item.owner ?? null,
    depth,
    number: item.kind === 'card' ? ++number : null,
  }));
  const before = Array.isArray(prev?.items) ? prev.items : [];
  const top = before.find((item) => item.kind === 'card') ?? null;
  const under = top ? before.slice(before.indexOf(top) + 1).map((item) => item.id) : [];
  const resolved = on && top && under.length === list.length && under.every((id, index) => list[index].id === id) ? top.id : null;
  return { items, shown, cards: number, more: Math.max(0, items.length - shown), resolved };
}

// How n items fit the room above the front card (room px, a card `height` px tall): the step between them (card heights) and how many stand in the pile.
// The step shrinks from STEP to MIN_STEP so more fit; past that the rest wait behind. `extra`: waiting items that peek out over the back card (peeking), up to PEEKS,
// each one more step the room must hold.
export function fitPile(n, room, height, extra = 0) {
  if (!(height > 0) || !(n > 1)) return { step: STEP, shown: n > 0 ? 1 : 0 };
  const free = Math.max(0, finite(room) ? room : 0);
  const most = Math.min(n, MAX_FIT); // (past the cap the pile is as tall as at the cap: the rest wait unseen)
  const more = peekSteps(extra);
  const step = clamp(free / ((most - 1 + more) * height), MIN_STEP, STEP);
  return { step, shown: clamp(Math.floor(free / (step * height) + 1e-6) + 1 - more, 1, most) };
}
const peekSteps = (extra) => clamp(Math.floor(finite(extra) ? extra : 0), 0, PEEKS);

// How n items stand on a board `boardHeight` px tall (a card `height` px tall, the bar `bar` px under it): the fit for the whole board, wherever the pile is, plus `up`, the px
// the older cards stand above the front card. Kevin, 2026-12-19: "make the new stack ui height consistent. i dont like how the height adjusts too much based on the vertical
// position": the room was what was free above the pile where it stood, so it shrank near the top; now it is the room with the front card at its lowest, and placeIn keeps the
// whole pile on the board instead (it stops at the top rather than squeezing).
export function pileFit(n, boardHeight, height, bar = 0, extra = 0) {
  const fit = fitPile(n, (finite(boardHeight) ? boardHeight : 0) - height - bar - MARGIN, height, extra);
  return { ...fit, up: n > 1 ? Math.round((fit.shown - 1 + (n > fit.shown ? peekSteps(extra) : 0)) * fit.step * height) : 0 }; // (a card peeking out stays on the board)
}

// The pointer on the card `k` places back from the front (steps of `step` card heights; `roomUp` card heights free above the pile): that card and the ones behind it rise
// `up` and the ones in front of it sink `down` (card heights), so about REVEAL of it shows. The front card shows whole already.
export function thumbShift(k, step, roomUp) {
  if (!(k > 0)) return { up: 0, down: 0 };
  const want = Math.max(0, REVEAL - step);
  const up = Math.min(want, Math.max(0, finite(roomUp) ? roomUp : 0));
  return { up, down: Math.min(0.3, want - up) };
}

// Where a card carried in the pile lands: it started `from` places back and the pointer moved dy px (up is negative: older cards stand higher); one step is `stepPx`;
// `n` stand in the pile.
export function dropDepth(from, dy, stepPx, n) {
  if (!(stepPx > 0) || !(n > 0)) return from;
  return clamp(from + Math.round(-dy / stepPx), 0, n - 1);
}

// While a card is carried from place `from` to place `to`, each other card at `depth` steps aside: -1 (one step forward), +1 (one step back) or 0.
export function makeRoom(depth, from, to) {
  if (depth === from) return 0;
  if (to > from && depth > from && depth <= to) return -1;
  if (to < from && depth >= to && depth < from) return 1;
  return 0;
}

// The pile stands on a drum that faces you (Kevin, 2026-12-19, choosing the drum of two sketches): the card `slot` places back from the front leans back `tilt` degrees and
// is `scale` of its size, as if further round. Slot -1 or less: rolled down and out at the front (it leans toward you); `shown` or more: waiting over the top, one place past
// the back card, so the wheel rolls it in from there. The steps between the cards stay pileFit's, so their strips, arrows and drops are where they were.
export function drumPose(slot, shown) {
  if (!finite(slot)) return { tilt: 0, scale: 1 };
  if (slot < 0) return { tilt: -11, scale: 1.036 }; // (rolled out: the same roll toward you as before the drum went flatter)
  const k = Math.min(slot, Math.max(0, finite(shown) ? shown : 0));
  return { tilt: Math.round(k * TILT * 100) / 100, scale: Math.round((1 - k * SHRINK) * 1000) / 1000 };
}

// The wheel over the pile: `sum` px gathered so far and the event's `dy` (down is positive; a page of lines or a page is turned into px by the caller). Returns { sum, turn }:
// turn 1 rolls the drum one card deeper (the front card rolls down and out, an older one comes forward), -1 one card back toward the top of the stack, 0 not yet.
// The wheel UP rolls deeper, since the older cards stand higher up the pile (Kevin, 2026-12-19: "reverse scrolling on the stack"; down was deeper in log entry 597).
// Turning the other way starts the count again.
export function wheelTurn(sum, dy, notch = WHEEL_NOTCH) {
  const kept = finite(sum) ? sum : 0;
  if (!finite(dy) || dy === 0) return { sum: kept, turn: 0 };
  const gathered = (Math.sign(kept) === Math.sign(dy) ? kept : 0) + dy;
  if (Math.abs(gathered) < notch) return { sum: gathered, turn: 0 };
  return { sum: 0, turn: gathered < 0 ? 1 : -1 };
}

// The waiting items (unseen past the back card; `waiting` nearest first) that an arrow of the stack starts or ends at, at most `most`, nearest first. Each peeks out over the
// back card, one step further up for each one before it, so its arrow meets it there (Kevin, 2026-12-19: an arrow from card 1 to card 11 pointed at the stack's bar).
export function peeking(waiting, arrows = [], most = PEEKS) {
  if (!Array.isArray(waiting) || !Array.isArray(arrows)) return [];
  const touched = new Set();
  for (const arrow of arrows) { touched.add(arrow?.from); if (arrow?.to?.item !== undefined) touched.add(arrow.to.item); }
  return waiting.filter((id) => touched.has(id)).slice(0, Math.max(0, most));
}

// Carried this far to the side (dx px, a card `width` px wide), a card is off the pile: letting go takes it off the stack.
export const offPile = (dx, width) => width > 0 && Math.abs(dx) > width * OFF_PILE;

// The room the front card can stand in, inside the board's box `area` ({ left, top, width, height }): a card `w` by `h`, the bar under it `bar` px, `side` px on the
// left for the numbers, `margin` px from the other edges, and `up` px for the older cards standing above it (pileFit), so the whole pile stays on the board.
function bounds(area, { w, h, bar = 0, side = 34, margin = MARGIN, up = 0 }) {
  const minX = area.left + side;
  const minY = area.top + margin + Math.max(0, finite(up) ? up : 0);
  return { minX, minY, maxX: Math.max(minX, area.left + area.width - w - margin), maxY: Math.max(minY, area.top + area.height - h - bar) };
}

// Where the front card stands ({ left, top }, px): the player's place (saved { fx, fy }, 0 to 1 across the room) or, without one, the middle of the right side (2026-12-18: lower, it covered the piles in Sidebar view).
export function placeIn(area, size, saved = null) {
  const b = bounds(area, size);
  if (saved && finite(saved.fx) && finite(saved.fy)) return { left: Math.round(b.minX + clamp(saved.fx, 0, 1) * (b.maxX - b.minX)), top: Math.round(b.minY + clamp(saved.fy, 0, 1) * (b.maxY - b.minY)) };
  return { left: Math.round(clamp(area.left + area.width - size.w - (size.side ?? 34), b.minX, b.maxX)), top: Math.round(clamp(area.top + area.height * 0.5 - size.h / 2, b.minY, b.maxY)) };
}

// A place the pile was moved to ({ left, top }, px) as it is kept: { fx, fy }, each 0 to 1 across the room, so it follows the board when the window is resized.
export function placeFraction(area, size, { left, top }) {
  const b = bounds(area, size);
  const part = (value, low, high) => (high > low ? clamp((value - low) / (high - low), 0, 1) : 0);
  return { fx: Math.round(part(left, b.minX, b.maxX) * 1000) / 1000, fy: Math.round(part(top, b.minY, b.maxY) * 1000) / 1000 };
}

// The places kept in the browser (overloaded.stackFloatPlace): one JSON text, { [view]: { fx, fy } } (view: solo, grid, shared, sidebar). Read strictly: anything else is dropped.
export function readPlaces(text) {
  let all = null;
  try { all = typeof text === 'string' && text ? JSON.parse(text) : null; } catch { all = null; }
  if (!all || typeof all !== 'object' || Array.isArray(all)) return {};
  const out = {};
  for (const [view, place] of Object.entries(all)) {
    if (/^[a-z]{1,12}$/.test(view) && place && finite(place.fx) && finite(place.fy) && place.fx >= 0 && place.fx <= 1 && place.fy >= 0 && place.fy <= 1) out[view] = { fx: place.fx, fy: place.fy };
  }
  return out;
}

// The dots under the pile on the live table, one for each player asked about the top card (shared/priority.mjs priorityRound): { uid, state, label }.
// names: uid -> name; me: my uid (my own dot says "You").
export function priorityDots(round, names = {}, me = null) {
  if (!round || !Array.isArray(round.rows)) return [];
  return round.rows.map((row) => {
    const mine = row.uid === me;
    const who = mine ? 'You' : names[row.uid] ?? 'A player';
    const label = row.state === 'passed' ? `${who} passed` : row.state === 'holding' ? `${who} ${mine ? 'are' : 'is'} responding` : `Waiting for ${mine ? 'you' : who}`;
    return { uid: row.uid, state: row.state, label };
  });
}
