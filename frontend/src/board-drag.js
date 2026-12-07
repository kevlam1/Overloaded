// Drag and drop on the battlefield grid (Kevin, 2026-11-06, docs/layout.md "Phase B"). You can lift one of your cards from the battlefield or from your hand and drop it on a cell of
// your own battlefield; the cell under the pointer is outlined while you drag, and the page decides what the drop does (onDrop). Mouse and pen only: a phone has no hover and its
// touch version is on hold. A drag starts only after the pointer has moved a few pixels, so an ordinary click still selects a card, and a press on a counter or a badge is theirs.
// Escape, a menu, the window losing focus or letting go outside the board cancels it. This module changes nothing in the game: it reports { uid, from, col, row }.
import { STACK_HOLD_MS, STACK_VISIBLE } from '../../shared/stacks.mjs';
import { makeFoilLayer } from './foil-layer.js';
import { anchorAtPoint, cellAtPoint, shiftedAnchor, BOARD_COLS, BOARD_ROWS, CARD_COLS, CARD_ROWS, MAX_COL, MAX_ROW } from '../../shared/board-grid.mjs';
import { snapCell, SNAP_PULL } from '../../shared/snap-cells.mjs';

export const DRAG_DISTANCE_PX = 6;

// board: () => the battlefield element of the player. onDrop({ uid, from: 'battlefield' | 'hand', col, row }). isEnabled: () => whether dragging is allowed right now.
// hand (optional): () => the element of your hand; a card from the battlefield let go over it is reported to onDropHand({ uid, from }) (back into the hand), and the hand is marked while one is over it.
// A card of the hand dragged within the hand rearranges it: while it is over the hand onHandOver({ uid, x }) is called with the pointer's x (and with null when it leaves or the drag ends), and on
// letting go onReorderHand({ uid, x }) says where it was let go.
// The picture of a card carried out of the HAND (or taken from a pile or the command zone) does not stick to the pointer: it follows it with a little lag (every instant it closes a share of the distance, so it eases and never jerks) and
// leans with the lag, so it swings as it is moved. It starts from where the card was, at the card's own turn. Under prefers-reduced-motion it is exactly under the pointer. (A card of the
// battlefield is exactly under the pointer: its place is read off the pointer.)
const FOLLOW_RATE = 30; // per second
const LEAN_RATE = 14; // per second
const LEAN_PER_PIXEL = 0.35; // degrees of lean for each pixel the picture is behind the pointer
const MAX_LEAN = 18; // degrees
const AXIS_LOCK_PX = 8; // holding Shift while carrying: once the pointer is this far from where the drag began, the card is held to a line (Kevin, 2026-11-14, like the Shift of an image editor)
const AXIS_STICK_PX = 12; // ...and it changes from the row to the column (or back) only when the pointer is this much further along the other one, so near the diagonal it does not flip back and forth

// Piles and the command zone (Kevin, 2026-11-12): a card can be taken from the top of the library, the graveyard or the exile, or from the command zone, and a card can be dropped on any of them. The page says
// what is a pile: zoneSource(target) gives { button, uid, from, picture? } for the element pressed (the top card of a pile, or a card of the command zone; picture: an address for the picture carried, for a
// library, whose top card is not shown), pileAt(x, y) gives { zone, element } for the pile under a point, and onDropPile({ uid, from, to }) is called when a card is let go over one.
export function mountBoardDrag({ doc = document, board, onDrop, onCarry = () => {}, hand = () => null, onDropHand = () => {}, onHandOver = () => {}, onReorderHand = () => {}, handZone = () => null, handHit = null, zoneSource = () => null, pileAt = () => null, onDropPile = () => {}, groupOf = () => null, isEnabled = () => true, boardFirst = false, flatten = null, flatRect = null, followersOf = () => [], snapOn = () => false }) { // flatten(x, y) and flatRect(): the Shared view's camera, when the table is turned (src/plane-camera.js); none means the screen as it is
  // groupOf(uid) (optional): the uids of the cards picked up together (by a rectangle) when the card pressed is one of them, or null. Pressing one of them carries all of them, each keeping its place relative to
  // the others, and onDrop is called with { group } (Kevin, 2026-11-14). A group is carried over the board or into the hand (all its cards go there), not onto a pile.
  let press = null; // the card the pointer went down on, before it has moved far enough to be a drag
  let hold = null; // { ring, timer, ready }: a pile of cards is being held down; when the circle is full it is ready to be moved as a whole
  let drag = null; // { button, uid, from, ghost, highlight, cell }

  // Snapping to other cards (Settings, off by default; Kevin, 2026-12-03; log entry 441): a carried card (not a picked group) lines up an edge with an edge of a card it is near,
  // and a glowing guide line is drawn on the board from those cards to it, like the alignment guides of a document editor. The guides are elements of the board's own grid, so they
  // turn and zoom with the Shared view's table.
  // one guide per axis, changed in place while the card moves (made new on every move, its fade-in would restart and flicker, as the floating bar's hints once did)
  const guides = { x: null, y: null };
  const dropGuide = (axis) => { guides[axis]?.remove(); guides[axis] = null; };
  const clearGuides = () => { dropGuide('x'); dropGuide('y'); };
  // Every edge counts (Kevin, 2026-12-06, entry 443: not only the left and bottom ones), so a guide is drawn on the line the edges share: a grid line, or a quarter cell off one where a
  // tapped card's edge is (shared/snap-cells.mjs). It is put in the cell before the line and moved onto it, in the board's own pixels (the Shared view's zoom and turn apply on top).
  function drawGuides(boardElement, snapped) {
    if (!boardElement) { clearGuides(); return; }
    const size = { x: boardElement.offsetWidth / BOARD_COLS, y: boardElement.offsetHeight / BOARD_ROWS };
    const count = { x: BOARD_COLS, y: BOARD_ROWS };
    const span = (from, to, n) => `${Math.max(1, Math.min(n, Math.floor(from) + 1))} / ${Math.max(2, Math.min(n + 1, Math.ceil(to) + 1))}`;
    for (const axis of ['x', 'y']) {
      const found = snapped[axis];
      if (!found) { dropGuide(axis); continue; }
      let g = guides[axis];
      if (!g || g.parentElement !== boardElement) { g?.remove(); g = doc.createElement('div'); g.className = 'snap-guide'; g.dataset.axis = axis; g.setAttribute('aria-hidden', 'true'); boardElement.append(g); guides[axis] = g; }
      const at = Math.max(0, Math.min(count[axis] - 1, Math.floor(found.line)));
      const shift = (found.line - at) * size[axis] - 1; // (the line is 2 pixels thick: its middle on the edge)
      const other = axis === 'x' ? 'y' : 'x';
      const along = `${at + 1} / span 1`; const across = span(found.from, found.to, count[other]);
      g.style.gridColumn = axis === 'x' ? along : across; g.style.gridRow = axis === 'x' ? across : along;
      g.style.translate = axis === 'x' ? `${shift}px 0` : `0 ${shift}px`;
    }
  }
  // the places of the cards on the board that are not being carried (only the player's own cards: other players' layers in the Shared view are not direct children)
  const otherCells = (boardElement) => [...boardElement.querySelectorAll(':scope > .card[data-col][data-row]')]
    .filter((c) => !drag.carried.includes(c) && !(drag.followers ?? []).includes(c))
    .map((c) => ({ col: Number(c.dataset.col), row: Number(c.dataset.row), tapped: c.classList.contains('tapped') }));

  const sourceOf = (target) => {
    const button = target?.closest?.('.card');
    if (!button || button.disabled) return null;
    const boardElement = board();
    if (boardElement && button.parentElement === boardElement) return { button, uid: button.dataset.uid, from: 'battlefield' };
    if (button.parentElement?.id === 'hand') return { button, uid: button.dataset.uid, from: 'hand' };
    return null; // another player's cards are not dragged
  };
  // what was pressed: a card of the battlefield or the hand, or (the page says) the top of a pile or a card of the command zone
  const pressedSource = (target) => sourceOf(target) ?? zoneSource(target);

  // A pile of more than one card (Kevin, 2026-11-12: this replaces the triangle in its corner): hold it down without moving and a circle fills over it; when the circle is full the whole pile is ready, and
  // moving then carries all of it. Move before that and one card comes off the top, as before. (Shift and drag still carries the whole pile at once.)
  const SVG = 'http://www.w3.org/2000/svg';
  const endHold = () => {
    if (!hold) return;
    clearTimeout(hold.timer);
    hold.ring.remove();
    hold = null;
  };
  const startHold = () => {
    endHold();
    const boardElement = board();
    if (!boardElement || !press) return;
    const card = press.button.getBoundingClientRect();
    const box = boardElement.getBoundingClientRect();
    const ring = doc.createElementNS(SVG, 'svg');
    ring.setAttribute('class', 'stack-hold-ring holding');
    ring.setAttribute('width', '44');
    ring.setAttribute('height', '44');
    ring.setAttribute('viewBox', '0 0 44 44');
    ring.setAttribute('fill', 'none');
    ring.setAttribute('aria-hidden', 'true');
    // (on the window, not the board, 2026-12-02: the Shared view's board is zoomed and turned, which put the ring somewhere else)
    ring.style.position = 'fixed';
    ring.style.zIndex = '90';
    ring.style.left = `${card.left + card.width / 2 - 22}px`;
    ring.style.top = `${card.top + card.height / 2 - 22}px`;
    void box;
    ring.style.setProperty('--hold', `${STACK_HOLD_MS}ms`);
    for (const name of ['track', 'fill']) {
      const circle = doc.createElementNS(SVG, 'circle');
      circle.setAttribute('class', name);
      circle.setAttribute('cx', '22');
      circle.setAttribute('cy', '22');
      circle.setAttribute('r', '18');
      circle.setAttribute('fill', 'none');
      ring.append(circle);
    }
    doc.body.append(ring);
    const mine = press;
    hold = { ring, ready: false, timer: setTimeout(() => { if (hold && press === mine) { press.whole = true; hold.ready = true; ring.setAttribute('class', 'stack-hold-ring ready'); } }, STACK_HOLD_MS) };
  };

  const clean = () => {
    endHold();
    if (drag) {
      onHandOver(null); // (the hand closes its place, whichever card was carried)
      if (drag.smooth?.frame) cancelAnimationFrame(drag.smooth.frame);
      cancelAnimationFrame(drag.watch);
      drag.ghost.remove();
      drag.groupBox?.remove();
      hand()?.classList.remove('drop-hand');
      drag.pileElement?.classList.remove('drop-target');
      drag.highlight.remove();
      clearGuides();
      for (const c of drag.carried) c.classList.remove('dragging');
      for (const c of drag.followers ?? []) { c.style.translate = ''; c.classList.remove('following'); }
      doc.body.classList.remove('dragging-card');
      if (drag.from === 'battlefield') onCarry(null);
    }
    drag = null;
    press = null;
  };

  // The picture carried with a whole pile: besides the card pressed, one layer for every other copy of the pile that is drawn (up to STACK_VISIBLE), each at the place it has on the board relative to the card
  // pressed (read from the cards themselves, so the style of the pile, diagonal or horizontal, tapped or not, is the one that shows), behind it for the copies under it and in front for the copies over it.
  // A tapped pile is carried on its side: the offsets are turned back to the picture's own direction first.
  const addStackCopies = (ghost, pressed, carried, tapped, picture) => {
    const shift = (card) => { const t = (getComputedStyle(card).translate || '0px 0px').split(' ').map(parseFloat); return { x: Number.isFinite(t[0]) ? t[0] : 0, y: Number.isFinite(t[1]) ? t[1] : 0 }; };
    const base = shift(pressed);
    const depthOf = (card) => Number(card.dataset.stackDepth);
    const copies = carried.filter((c) => c !== pressed && Number.isInteger(depthOf(c)) && depthOf(c) < STACK_VISIBLE).sort((a, b) => depthOf(b) - depthOf(a));
    if (copies.length === 0) return;
    ghost.classList.add('stack');
    for (const card of copies) {
      const at = shift(card);
      let dx = at.x - base.x;
      let dy = at.y - base.y;
      if (tapped) [dx, dy] = [dy, -dx]; // (the picture is turned a quarter turn: its own direction is the board's turned back)
      const layer = doc.createElement('div');
      layer.className = 'drag-ghost-copy';
      layer.style.translate = `${dx}px ${dy}px`;
      layer.style.zIndex = depthOf(card) < depthOf(pressed) ? '1' : '-1';
      const art = card.querySelector('.face img');
      if (art && !card.classList.contains('noimage')) { const copy = art.cloneNode(); copy.removeAttribute('loading'); layer.append(copy); }
      ghost.append(layer);
    }
  };

  const startDrag = (event) => {
    const boardElement = board();
    endHold(); // (press.whole says whether the hold was long enough)
    if (!boardElement || !press.uid) { press = null; return; }
    // a pile is carried from its top card (the picture of the stack, not the whole button with its name under it)
    const rect = (press.zone ? press.button.querySelector('.stack-face') ?? press.button : press.button).getBoundingClientRect();
    const ghost = doc.createElement('div');
    ghost.className = 'drag-ghost';
    const picture = press.button.querySelector('img');
    if (press.picture) { const back = doc.createElement('img'); back.alt = ''; back.draggable = false; back.referrerPolicy = 'no-referrer'; back.src = press.picture; ghost.append(back); } // (the top of a library: a card back)
    else if (picture && !press.button.classList.contains('noimage')) { const copy = picture.cloneNode(); copy.removeAttribute('loading'); ghost.append(copy); } else ghost.textContent = press.button.getAttribute('aria-label') ?? '';
    // a card carried from the hand takes its mana cost with it, above the picture, as it is above the card in the hand (Kevin, 2026-11-13)
    if (press.button.dataset.foil && !press.picture) ghost.append(makeFoilLayer(press.button.dataset.foil)); // a foil card stays foil while it is carried
    const costHolder = press.from === 'hand' ? press.button.querySelector(':scope > .hand-cost') : null;
    if (costHolder) { ghost.append(costHolder.cloneNode(true)); ghost.classList.add('has-cost'); }
    // the picture is the card at its own size on screen (a tapped card is turned back to portrait and then turned on its side again)
    const tapped = press.button.classList.contains('tapped');
    // the card at its own size: a card of the hand is turned and may be lifted under the pointer, which makes its box on screen bigger, so its own layout size is used
    const own = press.from === 'hand' && press.button.offsetWidth > 0;
    // A tapped card is a landscape box on the board (rect). Its picture is drawn as a portrait card (the short side across, the long side down) and the style sheet turns it on its side, so it ends up as big
    // as the tapped card; what is held is the landscape box.
    const height = tapped ? rect.width : own ? press.button.offsetHeight : rect.height;
    const width = tapped ? rect.height : own ? press.button.offsetWidth : rect.width;
    const holdW = tapped ? rect.width : width; // the size of what is held (the box on screen)
    const holdH = tapped ? rect.height : height;
    if (tapped) ghost.classList.add('tapped');
    ghost.style.width = `${width}px`;
    ghost.style.height = `${height}px`;
    doc.body.append(ghost);
    const highlight = doc.createElement('div');
    highlight.className = 'cell-highlight';
    highlight.hidden = true;
    boardElement.append(highlight);
    // the cards being carried are not shown where they were: the one pressed, and for a whole pile every card of it (the same cell, tapped or not like it)
    const carried = press.zone ? [] : [press.button]; // (the pile stays where it is: only a copy of its top card is carried)
    if (press.whole) carried.push(...[...boardElement.querySelectorAll(':scope > .card')].filter((c) => c !== press.button && c.dataset.col === press.button.dataset.col && c.dataset.row === press.button.dataset.row && c.classList.contains('tapped') === press.button.classList.contains('tapped') && c.dataset.stackSize !== undefined));
    // a group: every card of it is carried (and the rest of each pile it picked from), and the others are drawn beside the one pressed, each where it is on the board relative to it
    let groupBox = null;
    if (press.group && press.from === 'hand') { // picked cards of the hand: the others are layers behind the picture of the one pressed (inside it, so the whole pile leans and follows the pointer together), and every one of them is hidden in the hand while they are carried
      const members = new Set(press.group);
      const others = [...press.button.parentElement.querySelectorAll(':scope > .card')].filter((c) => c !== press.button && members.has(c.dataset.uid));
      if (others.length) ghost.classList.add('stack');
      others.forEach((c, k) => {
        carried.push(c);
        const layer = doc.createElement('div');
        layer.className = 'drag-ghost-copy';
        layer.style.translate = `${-(k + 1) * 9}px ${-(k + 1) * 7}px`;
        layer.style.zIndex = '-1';
        const art = c.querySelector('.face img');
        if (art && !c.classList.contains('noimage')) { const copy = art.cloneNode(); copy.removeAttribute('loading'); layer.append(copy); }
        ghost.append(layer);
      });
      if (others.length) ghost.dataset.count = String(others.length + 1); // (the picture says how many cards it carries)
    } else if (press.group) {
      const members = new Set(press.group);
      const mates = (card) => [...boardElement.querySelectorAll(':scope > .card')].filter((c) => c !== card && c.dataset.col === card.dataset.col && c.dataset.row === card.dataset.row && c.classList.contains('tapped') === card.classList.contains('tapped') && c.dataset.stackSize !== undefined && c.dataset.stackSize === card.dataset.stackSize); // (the rest of its pile)
      const picked = [...boardElement.querySelectorAll(':scope > .card')].filter((c) => members.has(c.dataset.uid));
      for (const c of picked) { if (!carried.includes(c)) carried.push(c); for (const m of mates(c)) if (!carried.includes(m)) carried.push(m); }
      groupBox = doc.createElement('div');
      groupBox.className = 'drag-group';
      for (const c of carried) {
        if (c === press.button) continue;
        const r = c.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue; // (a card of a pile that is not drawn)
        const part = doc.createElement('div');
        part.className = 'drag-group-part';
        part.style.left = `${r.left - rect.left}px`; part.style.top = `${r.top - rect.top}px`; part.style.width = `${r.width}px`; part.style.height = `${r.height}px`;
        const art = c.querySelector('.face img');
        if (art && !c.classList.contains('noimage')) {
          const copy = art.cloneNode(); copy.removeAttribute('loading');
          if (c.classList.contains('tapped')) { copy.style.width = `${r.height}px`; copy.style.height = `${r.width}px`; copy.classList.add('on-its-side'); } // (the picture is a portrait card turned on its side in its landscape box)
          part.append(copy);
        } else part.textContent = c.getAttribute('aria-label') ?? '';
        groupBox.append(part);
      }
      doc.body.append(groupBox);
    }
    for (const c of carried) c.classList.add('dragging');
    if (press.whole) addStackCopies(ghost, press.button, carried, tapped, picture); // the picture carried is the pile: the copies under the top card, as they are drawn on the board
    doc.body.classList.add('dragging-card');
    const grab = { x: Math.min(1, Math.max(0, (press.x - rect.left) / (rect.width || 1))), y: Math.min(1, Math.max(0, (press.y - rect.top) / (rect.height || 1))) }; // where on the card it was taken, as fractions
    if (press.whole) ghost.dataset.count = press.button.dataset.stackSize; // the picture says how many cards it carries
    drag = { carried, button: press.button, uid: press.uid, from: press.from, whole: press.whole, tapped, ghost, highlight, cell: null, overHand: false, pile: null, pileElement: null, width, height, holdW, holdH, grab, startX: press.x, startY: press.y, start: press.start, group: press.group, groupBox, axis: null, last: { x: press.x, y: press.y } };
    // Zooming the Shared view's table while a card is carried (Kevin, 2026-12-06, entry 443: the card stayed large and did not land where it was let go): where the drag began is kept as a
    // share of the board, not a point on the screen, so the cells are counted on the board as it is now; the board's scale now is kept to size the picture as the table is zoomed; and the
    // board is watched every frame, so a zoom (or a glide) with the pointer still moves the card at once.
    const view = boardView();
    if (view) {
      const s = flatten ? flatten(press.x, press.y) : { x: press.x, y: press.y };
      drag.anchor = { x: (s.x - view.rect.left) / view.rect.width, y: (s.y - view.rect.top) / view.rect.height };
      drag.scale0 = view.scale; drag.key = view.key;
    }
    drag.watch = requestAnimationFrame(watchView);
    // the picture of a card taken from the hand OR from a pile or the command zone eases after the pointer and leans (Kevin, 2026-11-13: the same for all of them); a card of the battlefield stays under the pointer
    if ((press.from === 'hand' || press.zone) && !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      // from where the card is (the middle of its box on screen is where its middle is, whatever its turn), at its own turn
      const turn = press.from === 'hand' ? parseFloat(press.button.style.getPropertyValue('--ha')) || 0 : 0;
      const x = rect.left + rect.width / 2 - width / 2;
      const y = rect.top + rect.height / 2 - height / 2;
      drag.smooth = { x, y, a: turn, tx: x, ty: y, frame: 0, last: performance.now() };
      ghost.style.transform = `translate(${x}px, ${y}px) rotate(${turn}deg)`;
      drag.smooth.frame = requestAnimationFrame(followPointer);
    }
    // what is attached to a battlefield card moves with it while it is carried (Kevin, 2026-12-02); the page moves it for real on the drop
    if (press.from === 'battlefield' && !press.group && !press.whole) {
      const boardElement = board();
      drag.followers = (followersOf(press.uid) ?? []).map((uid) => boardElement?.querySelector(`:scope > .card[data-uid="${uid}"]`)).filter(Boolean);
      for (const c of drag.followers) c.classList.add('following');
    }
    press = null;
  };

  // the board as it is now: its box (on a turned table, the box of the table as it is not turned), its scale (on-screen size over its own size), and its box on screen, to notice a zoom
  const boardView = () => {
    const boardElement = board();
    const rect = boardElement ? (flatRect?.() ?? boardElement.getBoundingClientRect()) : null;
    if (!rect || !(rect.width > 0) || !(rect.height > 0) || !boardElement.offsetWidth) return null;
    const screen = boardElement.getBoundingClientRect();
    return { rect, scale: rect.width / boardElement.offsetWidth, key: `${screen.left},${screen.top},${screen.width},${screen.height}` };
  };
  function watchView(now = performance.now()) {
    if (!drag) return;
    const view = boardView();
    if (view && view.key !== drag.key) update({ clientX: drag.last.x, clientY: drag.last.y, shiftKey: drag.shift });
    easePull(now);
    drag.watch = requestAnimationFrame(watchView);
  }
  // the picture carried grows and shrinks with the table (drag.zoom: its scale now over its scale when the card was taken), about its middle, after its move and turn
  const sized = () => (drag?.zoom && drag.zoom !== 1 ? ` scale(${drag.zoom})` : '');
  // The snap's pull (Kevin, 2026-12-06, entry 444: "lets have it be more smooth"): the place snaps in whole cells, so the pull changed by half a cell at once whenever the snap started, stopped or
  // moved on, and the picture jumped. Now the pull glides to its new amount, a share every frame (PULL_RATE), in screen pixels for the picture (sx, sy) and in the board's own pixels for what is attached
  // to the card (bx, by). Under reduced motion it is the new amount at once.
  const NO_PULL = { sx: 0, sy: 0, bx: 0, by: 0 };
  const PULL_RATE = 22; // per second
  const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function easePull(now) {
    const to = drag.pullTo ?? NO_PULL; const from = drag.pullNow ?? NO_PULL;
    const dt = Math.min(0.05, Math.max(0, (now - (drag.pullAt ?? now)) / 1000));
    drag.pullAt = now;
    const keys = Object.keys(NO_PULL);
    if (keys.every((k) => from[k] === to[k])) return;
    const share = reduced() ? 1 : 1 - Math.exp(-PULL_RATE * dt);
    const next = {};
    for (const k of keys) next[k] = Math.abs(to[k] - from[k]) < 0.3 ? to[k] : from[k] + (to[k] - from[k]) * share;
    drag.pullNow = next;
    paint();
  }
  // the carried picture where the pointer holds it plus the pull, and what is attached to the card where the pointer moved it plus the pull
  function paint() {
    if (!drag) return;
    if (reduced()) drag.pullNow = drag.pullTo ?? NO_PULL;
    const p = drag.pullNow ?? NO_PULL;
    if (!drag.smooth && drag.base) { drag.pos = { x: Math.round(drag.base.x + p.sx), y: Math.round(drag.base.y + p.sy) }; drag.ghost.style.transform = `translate(${drag.pos.x}px, ${drag.pos.y}px)${drag.tapped ? ' rotate(90deg)' : ''}${sized()}`; } // (a tapped card is turned on its side about its middle, after the move)
    if (drag.followBase) for (const c of drag.followers ?? []) c.style.translate = `${drag.followBase.x + p.bx}px ${drag.followBase.y + p.by}px`;
  }

  // one step of the picture of a carried card of the hand toward the pointer
  function followPointer(now) {
    const s = drag?.smooth;
    if (!s) return;
    const dt = Math.min(0.05, Math.max(0, (now - s.last) / 1000));
    s.last = now;
    const lag = s.tx - s.x;
    s.x += lag * (1 - Math.exp(-FOLLOW_RATE * dt));
    s.y += (s.ty - s.y) * (1 - Math.exp(-FOLLOW_RATE * dt));
    const lean = Math.max(-MAX_LEAN, Math.min(MAX_LEAN, lag * LEAN_PER_PIXEL));
    s.a += (lean - s.a) * (1 - Math.exp(-LEAN_RATE * dt));
    drag.ghost.style.transform = `translate(${s.x}px, ${s.y}px) rotate(${s.a}deg)${sized()}`;
    s.frame = requestAnimationFrame(followPointer);
  }

  // Shift held while a card or a pile is carried keeps it on one line, and both lines are open in the same drag: along the row (the same height as where the drag began) while the pointer has moved further across,
  // down the column (the same place across) while it has moved further up or down, switching when the pointer goes the other way (with AXIS_STICK_PX of give). Shift held when the drag is started counts
  // too (a pile is then carried whole and held to a line). The place the pointer really is is kept in drag.last, so pressing or letting go of Shift moves the card at once, with no mouse movement.
  const pointOf = (event) => {
    const x = event.clientX; const y = event.clientY;
    if (!event.shiftKey) { drag.axis = null; return { x, y }; }
    const ax = Math.abs(x - drag.startX); const ay = Math.abs(y - drag.startY);
    if (Math.max(ax, ay) < AXIS_LOCK_PX) return { x, y };
    drag.axis = drag.axis === 'x' ? (ax >= ay - AXIS_STICK_PX ? 'x' : 'y') : drag.axis === 'y' ? (ay >= ax - AXIS_STICK_PX ? 'y' : 'x') : (ax >= ay ? 'x' : 'y');
    return drag.axis === 'x' ? { x, y: drag.startY } : { x: drag.startX, y };
  };
  const update = (event) => {
    drag.last = { x: event.clientX, y: event.clientY };
    drag.shift = Boolean(event.shiftKey);
    const view = boardView();
    if (view) { drag.key = view.key; drag.zoom = drag.scale0 ? view.scale / drag.scale0 : 1; }
    const k = drag.zoom ?? 1;
    const { x, y } = pointOf(event);
    // the top left of the picture: the middle of what is held is where the pointer holds it (for a tapped card the box held is on its side, the picture is turned about its middle)
    // (the picture is scaled about its middle, so the top left is of its unscaled box; the spot where it was taken is k times as far from the middle)
    const left = x - drag.holdW * k * (drag.grab.x - 0.5) - drag.width / 2;
    const top = y - drag.holdH * k * (drag.grab.y - 0.5) - drag.height / 2;
    if (drag.groupBox) drag.groupBox.style.transform = `translate(${Math.round(left + drag.width / 2 - drag.holdW / 2)}px, ${Math.round(top + drag.height / 2 - drag.holdH / 2)}px)${sized()}`; // (the box of the card pressed: for a card on its side it is not the box of the picture)
    if (drag.smooth) { drag.smooth.tx = left; drag.smooth.ty = top; } // (the picture follows these)
    else drag.base = { x: left, y: top }; // the card is held where it was taken (paint() draws it there, plus the snap's pull)
    const boardElement = board();
    const rect = boardElement ? (flatRect?.() ?? boardElement.getBoundingClientRect()) : null;
    // a card from the battlefield moves by as many cells as the pointer has moved; a card from the hand is put with the pointer in the middle of it. Outside the board there is no place.
    // (on a turned table the points are first taken back to the table as it is not turned: the cells are counted there)
    const f = flatten ? flatten(x, y) : { x, y };
    // where the drag began, on the board as it is now (the table may have been zoomed or moved since)
    const fs = drag.anchor && rect ? { x: rect.left + drag.anchor.x * rect.width, y: rect.top + drag.anchor.y * rect.height } : flatten ? flatten(drag.startX, drag.startY) : { x: drag.startX, y: drag.startY };
    if (drag.followers?.length) { // (in the board's own pixels: the Shared view's table is zoomed and may be turned)
      const scale = rect && boardElement.offsetWidth ? rect.width / boardElement.offsetWidth : 1;
      drag.followBase = { x: (f.x - fs.x) / scale, y: (f.y - fs.y) / scale };
    }
    drag.pullTo = NO_PULL; // (until a snap below says otherwise)
    paint();
    const cell = !rect || !cellAtPoint(rect, f.x, f.y) ? null : drag.start ? shiftedAnchor(rect, drag.start, f.x - fs.x, f.y - fs.y) : anchorAtPoint(rect, f.x, f.y);
    // a card from the battlefield can go back into the hand: over the hand there is no place on the board, and the hand is marked
    const handElement = hand();
    const handRect = handZone() ?? (handElement ? handElement.getBoundingClientRect() : null); // handZone: where the cards of the hand are (the hand floats over the battlefield, so its whole box is not the hand)
    const inZone = Boolean(handRect) && x >= handRect.left && x < handRect.right && y >= handRect.top && y < handRect.bottom;
    // a card of the hand being rearranged uses the whole zone (the gap it opens would flicker if only the cards counted); a card carried from the battlefield only returns to the hand when the pointer is over a card of it, so
    // the rest of the bottom of the board stays the battlefield
    // boardFirst (the table page): where the battlefield is under the pointer it wins, unless the pointer is on the resting cards of the hand; so a card from the hand can be put on the bottom rows of the
    // battlefield even though the box of the raised hand reaches over them (Kevin, 2026-11-20)
    const over = drag.from !== 'hand' && handHit ? handHit(x, y) : inZone && !(boardFirst && cell && !(handHit && handHit(x, y)));
    // over a pile (the library, the graveyard, the exile or the command zone) the card goes onto it: the hand and the board are not under the pointer then
    const pileHere = pileAt(x, y);
    const pile = pileHere && (pileHere.zone !== drag.from || pileHere.zone === 'command') ? pileHere : null; // (a commander may be moved from one slot of the command zone to the other; a picked group of the battlefield goes onto a pile too, every card of it: List 9, 2026-12-05)
    if ((pile?.element ?? null) !== drag.pileElement) { drag.pileElement?.classList.remove('drop-target'); pile?.element.classList.add('drop-target'); drag.pileElement = pile?.element ?? null; }
    drag.pile = pile ? pile.zone : null;
    drag.slot = pile?.slot ?? null;
    drag.overHand = !pile && over; // (a whole pile and a group can be dropped on the hand too, Kevin 2026-11-14)
    handElement?.classList.toggle('drop-hand', drag.overHand && drag.from !== 'hand');
    // the place the card is over is decided from the middle of the picture carried, not from the pointer: you take a card of an overlapping hand by the part that shows, which may be far from its middle, and the
    // picture starts exactly over its own place, so nothing moves until it has been carried a little
    // a card from outside the hand (the battlefield, a pile) opens a place in it while it is over it, as a card of the hand does
    if (drag.from === 'hand') onHandOver({ uid: drag.uid, x: x - drag.holdW * k * (drag.grab.x - 0.5), over: drag.overHand });
    else onHandOver({ uid: drag.uid, x: x - drag.holdW * k * (drag.grab.x - 0.5), over: drag.overHand, external: true }); // the hand shows where the card would go back (over), or closes up when the card is away from it
    // a tapped card is a landscape card, 11 cells wide, so it may not start in the last 3 columns of the board
    if (cell && drag.tapped) cell.col = Math.min(cell.col, BOARD_COLS - CARD_ROWS);
    drag.cell = drag.overHand || drag.pile ? null : cell;
    let snapFrom = null;
    if (drag.cell && !drag.group && snapOn()) {
      snapFrom = { col: drag.cell.col, row: drag.cell.row };
      const snapped = snapCell({ ...drag.cell, tapped: drag.tapped }, otherCells(boardElement), { maxCol: drag.tapped ? BOARD_COLS - CARD_ROWS : MAX_COL, maxRow: MAX_ROW });
      drag.cell = { ...drag.cell, col: snapped.col, row: snapped.row };
      cell.col = drag.cell.col; cell.row = drag.cell.row; // (the outline below is drawn from cell)
      drawGuides(boardElement, snapped);
    } else clearGuides();
    // onCarry: where a battlefield card is being carried (the Shared view shows it to the other players; a card from the hand is never reported: it is hidden until it is played)
    if (drag.from === 'battlefield') onCarry({ uid: drag.uid, cell: drag.cell, group: drag.group ?? null });
    if (!drag.cell) { drag.highlight.hidden = true; return; }
    drag.highlight.dataset.col = String(cell.col);
    // the outline of a tapped card is its landscape shape on the bottom line of its block (3 rows lower than the block starts), not the shape of an untapped card
    drag.highlight.dataset.row = String(drag.tapped ? cell.row + (CARD_ROWS - CARD_COLS) : cell.row);
    if (drag.tapped) drag.highlight.dataset.tapped = '1'; else delete drag.highlight.dataset.tapped;
    drag.highlight.style.gridColumnStart = String(Number(drag.highlight.dataset.col) + 1); // (also on the element: the grid of the table page can be wider than the style sheet's rules per column)
    drag.highlight.style.gridRowStart = String(Number(drag.highlight.dataset.row) + 1);
    drag.highlight.hidden = false; // anywhere on the board is fine: cards may overlap, nothing is refused
    // a snapped card's picture is pulled toward the snapped place (SNAP_PULL of the way, Kevin 2026-12-06: a lighter pull): the outline is measured where the pointer would put it
    // and where it snapped, and the picture (and what is attached to the card) moves by that share of the difference, on screen, so it is right on a zoomed or turned table as well
    if (snapFrom && (snapFrom.col !== cell.col || snapFrom.row !== cell.row)) {
      const h = drag.highlight;
      const middle = () => { const b = h.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; };
      const snappedAt = middle();
      const rowOf = (row) => String((drag.tapped ? row + (CARD_ROWS - CARD_COLS) : row) + 1);
      h.style.gridColumnStart = String(snapFrom.col + 1); h.style.gridRowStart = rowOf(snapFrom.row);
      const pointerAt = middle();
      h.style.gridColumnStart = String(cell.col + 1); h.style.gridRowStart = rowOf(cell.row);
      const dx = (snappedAt.x - pointerAt.x) * SNAP_PULL; const dy = (snappedAt.y - pointerAt.y) * SNAP_PULL;
      if (drag.smooth) { drag.smooth.tx += dx; drag.smooth.ty += dy; } // (that picture already eases after its target)
      const cellX = boardElement.offsetWidth / BOARD_COLS; const cellY = boardElement.offsetHeight / BOARD_ROWS;
      drag.pullTo = { sx: drag.smooth ? 0 : dx, sy: drag.smooth ? 0 : dy, bx: (cell.col - snapFrom.col) * cellX * SNAP_PULL, by: (cell.row - snapFrom.row) * cellY * SNAP_PULL };
    }
    paint();
  };

  const swallowClick = () => {
    const stop = (event) => { event.stopPropagation(); event.preventDefault(); };
    doc.addEventListener('click', stop, true);
    setTimeout(() => doc.removeEventListener('click', stop, true), 0);
  };

  const onDown = (event) => {
    if (!isEnabled() || event.button !== 0 || event.pointerType === 'touch') return;
    if (event.altKey || event.ctrlKey || event.metaKey) return; // a modified click is something else (a menu key)
    if (event.target.closest?.('[data-mark], [data-badge]')) return;
    const source = pressedSource(event.target);
    if (source?.from === 'hand' && event.shiftKey) return; // (Shift and a press on a card of the hand starts the picking rectangle instead, 2026-11-26 feedback: the page draws it)
    // A pile of more than one card: Shift held when the drag starts, or holding it down until the circle is full (startHold), carries the WHOLE pile; a plain drag takes one card off the top. (Shift also holds a
    // carried card to a row or a column: pointOf.)
    const stacked = source?.from === 'battlefield' && Number(source.button.dataset.stackSize) > 1;
    const group = source?.from === 'battlefield' || source?.from === 'hand' ? groupOf(source.uid) : null; // (the cards picked with a rectangle on the battlefield, or with Shift and a click in the hand)
    const whole = stacked && event.shiftKey && !group;
    const own = source?.from === 'battlefield' ? { col: Number(source.button.dataset.col), row: Number(source.button.dataset.row) } : null;
    press = source ? { ...source, group: Array.isArray(group) && group.length > 1 ? group : null, zone: source.from !== 'battlefield' && source.from !== 'hand', whole, x: event.clientX, y: event.clientY, start: own && Number.isInteger(own.col) && Number.isInteger(own.row) ? own : null } : null;
    if (press && stacked && !event.shiftKey && !press.group) startHold(); // a pile held down is ready to be moved as a whole
  };
  const onMove = (event) => {
    if (press?.outside && !drag) { const r = press.outside.getBoundingClientRect(); if (event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom) return; } // (a card of a pile window starts its drag only once it leaves the window: inside it, it is rearranged)
    if (press && !drag && Math.hypot(event.clientX - press.x, event.clientY - press.y) > DRAG_DISTANCE_PX) startDrag(event);
    if (drag) update(event);
  };
  const onUp = (event) => {
    if (!drag) { endHold(); press = null; return; }
    update(event);
    const { uid, from, cell, overHand, whole, pile, group } = drag;
    const carriedUids = drag.carried.map((c) => c.dataset.uid).filter(Boolean); // (every card of a pile or a group that is carried: they all go where it is dropped)
    const pileElement = drag.pileElement;
    const slot = drag.slot;
    const flying = pile && drag.ghost ? drag.ghost.cloneNode(true) : null; // a copy of the picture carried, left where it was let go, for the page to fly into the pile
    if (flying) { flying.classList.replace('drag-ghost', 'fly-ghost'); flying.style.pointerEvents = 'none'; doc.body.appendChild(flying); }
    const x = pointOf(event).x - drag.holdW * (drag.zoom ?? 1) * (drag.grab.x - 0.5); // (the middle of the picture, as while it was carried)
    const picture = drag.smooth ? { x: drag.smooth.x, y: drag.smooth.y, angle: drag.smooth.a } : drag.pos ? { x: drag.pos.x, y: drag.pos.y, angle: 0 } : null; // where the picture is as it is let go: the card starts there
    clean();
    swallowClick();
    if (pile) onDropPile({ uid, from, to: pile, slot, element: pileElement, flying, whole, uids: group || (whole && from === 'battlefield') ? carriedUids : null }); // (a picked group of the hand or the battlefield, or a whole battlefield pile: every card carried goes into the pile; a battlefield group sent only the card held, List 9, 2026-12-05)
    else if (overHand && from === 'hand') { if (!group) onReorderHand({ uid, x, picture }); } // (a picked group let go over the hand stays as it is)
    else if (overHand) onDropHand({ uid, from, x, picture, uids: whole || group ? carriedUids : null });
    else if (cell) onDrop({ uid, from, col: cell.col, row: cell.row, whole, group });
  };
  const cancel = () => { if (drag) swallowClick(); clean(); };
  const onKey = (event) => {
    if (event.key === 'Escape' && drag) cancel();
    else if (event.key === 'Shift' && drag) update({ clientX: drag.last.x, clientY: drag.last.y, shiftKey: event.type === 'keydown' }); // (Shift pressed or let go with the pointer still: the card moves at once)
  };
  const noNativeDrag = (event) => { if (event.target.closest?.('.card, .pile-stack')) event.preventDefault(); }; // the browser's own picture dragging would start instead of ours

  doc.addEventListener('pointerdown', onDown, true);
  doc.addEventListener('pointermove', onMove, true);
  doc.addEventListener('pointerup', onUp, true);
  doc.addEventListener('pointercancel', cancel, true);
  doc.addEventListener('contextmenu', cancel, true);
  doc.addEventListener('keydown', onKey, true);
  doc.addEventListener('keyup', onKey, true);
  doc.addEventListener('dragstart', noNativeDrag, true);
  doc.defaultView.addEventListener('blur', cancel);

  return {
    isDragging: () => drag !== null,
    stop() {
      clean();
      doc.removeEventListener('pointerdown', onDown, true);
      doc.removeEventListener('pointermove', onMove, true);
      doc.removeEventListener('pointerup', onUp, true);
      doc.removeEventListener('pointercancel', cancel, true);
      doc.removeEventListener('contextmenu', cancel, true);
      doc.removeEventListener('keydown', onKey, true);
      doc.removeEventListener('keyup', onKey, true);
      doc.removeEventListener('dragstart', noNativeDrag, true);
      doc.defaultView.removeEventListener('blur', cancel);
    },
  };
}
