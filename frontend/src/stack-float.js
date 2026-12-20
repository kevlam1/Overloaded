// The stack floating over the table (Kevin, 2026-12-17: "Alongside, as a setting"; 2026-12-18: "ensure high quality and bounciness", then "try your utmost best attempt at
// making this floating stack the best in every possible aspect", so that the stack window could go). The stack, big, over the board, and everything the stack window does.
//
// The pile: the top of the stack in front and each older item a step up behind it so its name shows, a number in the colour of the player who put it there (1 resolves first),
// notes as dashed tiles without a number. The bar under it: "The stack" and the count (a click folds the pile into the bar, a drag moves the pile: the place is kept for each
// view), Resolve, and the more button (Add note, Undo, Clear, Fold, Put it back); on the live table a dot for each player asked about the top card (priority).
// The cards: the pointer on a card behind makes the others step aside so most of it shows (thumbing through the pile); Alt shows its big picture (src/card-hover.js); a
// right-click opens its menu; a drag up or down puts it in another place, a drag far to the side takes it off the stack; Shift and a drag aims an arrow from it; a note is
// written in place (double-click, or Enter); the keyboard reaches every item (Tab, Up and Down, Alt+Up and Alt+Down move, Delete, the Menu key). At most 10 stand; the pile
// is a drum that faces you (Kevin, 2026-12-19), each older card leaning back a little more, and the wheel over it rolls the drum: down rolls the front card down and out and
// brings an older one forward, up rolls back (shared/stack-float.mjs drumPose, wheelTurn).
// Only the cards and the bar take the pointer, and while a card of the table is dragged or a target aimed the pile fades and lets the pointer through (overlays.css).
// Motion (none under reduced motion or with Effects off, src/vfx.js effectsMoving): a card put on the stack flies there from where it is (the hand, a battlefield, another
// player's hand) along an arc and lands with a squash, or springs up from below when there is no such place; the cards behind it hop back a step; its number pops; the top card
// resolving swells and lifts away with a ring in its player's colour; one taken off by hand drops; the pile breathes; thumbing, carrying, moving and folding spring.
// The stack itself is kept by the stack window (src/stack-window.js): every change goes through its `controls` (connect), and every stack it shows comes here (show).
// Settings > Look & sound: "Stack over the table", on by default.
import { imageUrl, cardBackUrl } from '../../shared/card-image.mjs';
import { frameLook } from '../../shared/card-frame.mjs';
import { MAX_TEXT } from '../../shared/stack.mjs';
import { isMacPlatform, platformText } from '../../shared/platform-keys.mjs';
import { floatPlan, pileFit, thumbShift, dropDepth, makeRoom, offPile, placeIn, placeFraction, readPlaces, drumPose, wheelTurn, peeking, STEP } from '../../shared/stack-float.mjs';
import { cardFrame } from './card-frame.js';
import { effectsMoving } from './vfx.js';
import { makeSafeStore } from './safe-store.js';
import { openCardMenu } from './card-menu.js';

export const STACK_FLOAT_KEY = 'overloaded.stackFloat'; // 'off' turns it off; on by default
const PLACE_KEY = 'overloaded.stackFloatPlace'; // where the player moved it, for each view (shared/stack-float.mjs readPlaces)
const FOLD_KEY = 'overloaded.stackFloatFolded'; // '1': folded into its bar
const store = makeSafeStore();
export const stackFloatOn = () => store.get(STACK_FLOAT_KEY) !== 'off';
const SIDE = 34; // px on the left of the cards for their numbers
const BAR_ROOM = 104; // px kept under the front card for the bar (its gap, its rows, and the priority dots of the live table)
const LEAVE_MS = 700; // the longest leaving motion, then the card is gone
const EMPTIED_MS = 6000; // the bar stays this long after the stack empties, so Undo (in its more menu) can bring it back
const FLY_MS = 680;
const DRAG_START = 6; // px the pointer moves before a press on a card carries it
const UNTUCK_MS = 900; // after the pointer leaves, a pile scrolled deeper comes back to the front
const listeners = new Set(); // (the Settings switch tells every floating stack on the page)
const MORE = String.fromCharCode(0x22ef);
const TICK = String.fromCharCode(0x2713);
const ELLIPSIS = String.fromCharCode(0x2026);

const make = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };
const MOTIONS = ['arriving', 'hopping', 'popping', 'nudge'];
// (plays one motion from its start; the class goes when it ends, so a later change never replays an earlier motion)
const restart = (element, className) => {
  element.classList.remove(...MOTIONS);
  void element.offsetWidth;
  element.classList.add(className);
  const end = (event) => { if (event.target !== element) return; element.classList.remove(className); element.removeEventListener('animationend', end); };
  element.addEventListener('animationend', end);
};

function cardPicture(card) {
  const side = card.faceDown === true ? 'sleeve' : card.turned === true ? 'back' : 'front';
  const body = make('div', 'sf-body');
  body.append(cardFrame(frameLook(card, side === 'sleeve' ? 'front' : side))); // (under the picture: a picture that is slow or can't load still leaves a readable card)
  const address = side === 'sleeve' ? cardBackUrl('normal') : imageUrl(card.p ?? card.i, 'normal', side) ?? imageUrl(card.i, 'normal', side);
  if (address) {
    const picture = make('img', 'sf-picture');
    picture.alt = ''; picture.width = 244; picture.height = 340; picture.decoding = 'async'; picture.draggable = false;
    picture.addEventListener('error', () => { picture.style.visibility = 'hidden'; });
    picture.src = address;
    body.append(picture);
  }
  return body;
}

function noteTile(text) {
  const body = make('div', 'sf-body sf-note-body');
  body.append(make('span', 'sf-note-kind', 'Note'), make('p', 'sf-note-words', text || ELLIPSIS));
  return body;
}

// area(): the element the stack floats over (the board). colorOf(owner): a player's colour as a CSS value (owner is null on the solo table). sourceOf(item): the element a card
// put on the stack flies from (the real card it copies, or another player's hand), or null. view(): the name of the view the place is kept for ('solo', 'grid', 'shared'...).
export function mountStackFloat({ area, colorOf = () => null, sourceOf = () => null, view = () => 'solo' }) {
  const mac = isMacPlatform(globalThis.navigator);
  const layer = make('div', 'stack-float');
  layer.setAttribute('role', 'region');
  layer.setAttribute('aria-label', 'The stack over the table');
  layer.hidden = true;
  const pile = make('div', 'sf-pile');
  pile.setAttribute('role', 'list');
  pile.setAttribute('aria-label', 'The stack, 1 resolves first');
  const bar = make('div', 'sf-bar');
  const title = make('button', 'sf-title');
  title.type = 'button';
  const count = make('span', 'sf-count', '0');
  const topName = make('span', 'sf-top');
  title.append(make('b', '', 'The stack'), count, topName);
  const dots = make('div', 'sf-dots');
  dots.setAttribute('role', 'status');
  dots.hidden = true;
  const moreHint = make('p', 'sf-more-hint');
  moreHint.hidden = true;
  const resolve = make('button', 'sf-resolve');
  resolve.type = 'button';
  resolve.append(make('span', 'sf-resolve-num', '1'), make('span', 'sf-resolve-word', 'Resolve'));
  const more = make('button', 'sf-more', MORE);
  more.type = 'button';
  more.title = 'More';
  more.setAttribute('aria-label', 'More: add a note, undo, clear');
  const buttons = make('div', 'sf-buttons');
  buttons.append(resolve, more);
  bar.append(title, dots, moreHint, buttons);
  layer.append(pile, bar);
  document.body.append(layer);

  let controls = null; // the stack window's (connect)
  let last = null; // the stack as last shown
  const nodes = new Map(); // item id -> { element, body, num, strip, words, kind, item, depth, slot, number }
  let order = []; // the ids standing in the pile, the top of the stack first
  let geometry = { w: 120, h: 167, spot: null, step: STEP, shown: 1, up: 0, roomUp: 0 };
  let offset = 0; // how many items at the front are tucked away, to look deeper with the wheel
  let wheelSum = 0; // (px of wheel gathered toward the next turn of the drum)
  let hoverId = null;
  let drag = null; // a card being carried: { entry, from, to, x, y, active, off, pointerId }
  let editing = null; // a note being written: { id, at, before }
  let folded = store.get(FOLD_KEY) === '1';
  let places = readPlaces(store.get(PLACE_KEY));
  let settling = false; // (a carried card was let go in its new place: the others already stepped aside, so they don't hop again)
  let untuck = 0;
  let emptiedTimer = 0;
  // The stack just emptied (Clear, or the last card resolved or taken off): the bar stays a while, saying so, with Undo in its more menu; then it goes (not while the pointer is on it).
  const stillEmptied = () => layer.classList.contains('emptied');
  function hideWhenDone() {
    if (order.length || pile.querySelector('.sf-card') || stillEmptied()) return;
    layer.hidden = true;
    controls?.refresh();
  }
  function startEmptied() {
    clearTimeout(emptiedTimer);
    layer.classList.add('emptied');
    const later = () => {
      if (bar.matches(':hover') || bar.contains(document.activeElement)) { emptiedTimer = setTimeout(later, 1000); return; }
      layer.classList.remove('emptied');
      emptiedTimer = setTimeout(hideWhenDone, 260); // (after the bar fades)
    };
    emptiedTimer = setTimeout(later, EMPTIED_MS);
  }
  function stopEmptied() { clearTimeout(emptiedTimer); layer.classList.remove('emptied'); }

  // ---- where it stands and how many fit ----
  // ids and arrows: the stack about to show (its items, top first), so a waiting card an arrow touches gets room to peek out over the back card (shared/stack-float.mjs
  // peeking). Rolling the drum with the wheel does not measure again, so the pile keeps its size while it turns.
  function measure(n, ids = order, arrows = last?.arrows) {
    const box = area()?.getBoundingClientRect();
    if (!box || !box.width || !box.height) return null;
    const w = Math.round(Math.max(96, Math.min(150, box.width * 0.115, box.height * 0.3)));
    const h = Math.round(w * 340 / 244);
    let fit = pileFit(n, box.height, h, BAR_ROOM); // (the same steps wherever it stands: the room is the board's, not what is free above it, Kevin 2026-12-19)
    const extra = peeking(ids.slice(offset + fit.shown), arrows).length;
    if (extra) fit = pileFit(n, box.height, h, BAR_ROOM, extra);
    const spot = placeIn(box, { w, h, bar: BAR_ROOM, side: SIDE, up: fit.up }, places[view()] ?? null);
    return { box, w, h, spot, step: fit.step, shown: Math.max(1, fit.shown), up: fit.up, roomUp: Math.max(0, spot.top - box.top - 6 - fit.up) / h };
  }
  function position(g) {
    if (!g.spot) return; // (the board is not laid out yet: placed on the next look)
    layer.style.setProperty('--w', `${g.w}px`);
    layer.style.setProperty('--step', String(Math.round(g.step * 1000) / 1000));
    layer.style.left = `${g.spot.left}px`;
    layer.style.top = `${g.spot.top}px`;
  }
  function relayout() {
    const g = layer.hidden ? null : measure(order.length);
    if (!g) return;
    const reslot = g.shown !== geometry.shown;
    geometry = g;
    position(g);
    if (reslot) arrangeSlots();
    controls?.refresh();
  }
  // Each item's place in the pile (its slot: 0 in front), which ones stand, which wait unseen, and which can be reached with Tab.
  function arrangeSlots() {
    offset = Math.max(0, Math.min(offset, order.length - geometry.shown));
    const peeks = peeking(order.slice(offset + geometry.shown), last?.arrows); // (waiting items an arrow touches: they peek out over the back card, where the arrow meets them)
    order.forEach((id, depth) => {
      const entry = nodes.get(id);
      if (!entry) return;
      const slot = depth - offset;
      entry.slot = slot;
      const peek = slot >= geometry.shown ? peeks.indexOf(id) : -1;
      entry.element.style.setProperty('--i', String(slot < 0 ? -2 : slot >= geometry.shown ? geometry.shown + Math.max(0, peek) : slot)); // (rolled out at the front: two steps down, so it clears the card coming forward)
      entry.element.classList.toggle('peek', peek >= 0);
      entry.element.classList.toggle('front', slot === 0); // (only the front card glows: ten glows on top of each other looked burnt, Kevin 2026-12-19)
      const pose = drumPose(slot, geometry.shown);
      entry.element.style.setProperty('--tilt', `${pose.tilt}deg`);
      entry.element.style.setProperty('--sc', String(pose.scale));
      entry.element.classList.toggle('deep', slot >= geometry.shown);
      entry.element.classList.toggle('tucked', slot < 0);
      entry.element.tabIndex = !folded && slot >= 0 && slot < geometry.shown ? 0 : -1;
    });
    const waiting = order.length - geometry.shown;
    moreHint.hidden = waiting <= 0 || folded;
    moreHint.textContent = `${waiting} more ${String.fromCharCode(0xb7)} scroll`;
    if (hoverId) { const id = hoverId; hoverId = null; setHover(id); }
  }

  // ---- thumbing through: the pointer on a card behind makes the others step aside ----
  function setHover(id) {
    if (drag?.active || folded || editing) id = null;
    if (hoverId === id) return;
    hoverId = id;
    const entry = id ? nodes.get(id) : null;
    const k = entry ? entry.slot : 0;
    const { up, down } = thumbShift(k, geometry.step, geometry.roomUp);
    for (const each of nodes.values()) {
      each.element.style.setProperty('--rise', String(!entry || k <= 0 ? 0 : Math.round((each.slot >= k ? up : -down) * 1000) / 1000));
      each.element.classList.toggle('hovered', each === entry);
      // (how much of the card pointed at shows, its step and the room the others make: its strip, where its arrows meet it, is that part)
      if (each === entry && k > 0) each.element.style.setProperty('--seen', String(Math.round((geometry.step + up + down) * 1000) / 1000));
      else each.element.style.removeProperty('--seen');
    }
  }
  pile.addEventListener('pointerover', (event) => {
    if (event.pointerType === 'touch') return;
    clearTimeout(untuck);
    const card = event.target.closest?.('.sf-card');
    setHover(card && !card.classList.contains('leaving') ? card.dataset.id : null);
  });
  pile.addEventListener('pointerleave', () => {
    setHover(null);
    clearTimeout(untuck);
    if (offset > 0) untuck = setTimeout(() => { if (!drag && !editing) { offset = 0; arrangeSlots(); controls?.refresh(); } }, UNTUCK_MS);
  });
  // more items than fit: the wheel over the pile rolls the drum, up one card deeper (the front card rolls down and out; the older cards stand higher up), down back toward the
  // top of the stack (shared/stack-float.mjs wheelTurn; Kevin, 2026-12-19: "reverse scrolling on the stack")
  pile.addEventListener('wheel', (event) => {
    const waiting = order.length - geometry.shown;
    if (waiting <= 0 || folded) return;
    event.preventDefault();
    const dy = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaMode === 2 ? event.deltaY * 400 : event.deltaY; // (lines or pages, as some browsers send: in px)
    const { sum, turn } = wheelTurn(wheelSum, dy);
    wheelSum = sum;
    const next = Math.max(0, Math.min(waiting, offset + turn));
    if (next === offset) return;
    offset = next;
    arrangeSlots();
  }, { passive: false });

  // ---- carrying a card: up or down to another place, far to the side to take it off ----
  function stopCarrying() {
    document.removeEventListener('pointermove', onCarry, true);
    document.removeEventListener('pointerup', endCarry, true);
    document.removeEventListener('pointercancel', cancelCarry, true);
  }
  function settle(entry) {
    for (const each of nodes.values()) each.element.style.setProperty('--di', '0');
    entry.element.classList.remove('dragging', 'off');
    entry.element.style.transform = '';
    layer.classList.remove('carrying');
  }
  function onCarry(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    if ((event.buttons & 1) === 0) { cancelCarry(); return; } // (the button was let go where the page did not hear it)
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.active) {
      if (Math.hypot(dx, dy) < DRAG_START) return;
      setHover(null);
      drag.active = true;
      drag.entry.element.classList.add('dragging');
      layer.classList.add('carrying');
    }
    event.preventDefault();
    drag.entry.element.style.transform = `translate(${Math.round(dx)}px, ${Math.round(dy)}px) translateY(50%) rotate(${Math.max(-9, Math.min(9, dx * 0.05)).toFixed(1)}deg) scale(1.06) translateY(-50%)`; // (turned about its middle: a card's origin is its top edge, where it leans back on the drum)
    const off = offPile(dx, geometry.w);
    const to = off ? drag.from : dropDepth(drag.from, dy, geometry.step * geometry.h, Math.min(order.length - offset, geometry.shown));
    if (to === drag.to && off === drag.off) return;
    drag.to = to; drag.off = off;
    drag.entry.element.classList.toggle('off', off);
    for (const each of nodes.values()) if (each !== drag.entry) each.element.style.setProperty('--di', String(makeRoom(each.slot, drag.from, to)));
  }
  function endCarry(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    stopCarrying();
    const done = drag;
    drag = null;
    if (!done.active) { done.entry.element.focus({ preventScroll: true }); return; } // (a click: the card takes the keyboard)
    const id = done.entry.item.id;
    if (done.off) { // let go off the pile: it drops from where it was let go (overlays.css .leaving.dropped)
      for (const each of nodes.values()) each.element.style.setProperty('--di', '0');
      done.entry.element.classList.remove('dragging');
      layer.classList.remove('carrying');
      controls?.remove(id);
      if (nodes.get(id) === done.entry) settle(done.entry); // (it could not be taken off: it goes home)
      return;
    }
    settle(done.entry);
    if (done.to !== done.from) { settling = true; controls?.move(id, done.to + offset); settling = false; }
  }
  function cancelCarry() {
    if (!drag) return;
    stopCarrying();
    const done = drag;
    drag = null;
    if (done.active) settle(done.entry);
  }
  document.addEventListener('keydown', (event) => { if (drag?.active && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancelCarry(); } }, true);
  document.addEventListener('contextmenu', () => { if (drag?.active) cancelCarry(); }, true); // (a right click while a card is carried puts it back)
  window.addEventListener('blur', cancelCarry);

  // Shift and a drag from a card: an arrow from it to the card it is let go on (the stack window draws and keeps it)
  function aimFrom(entry, event) {
    const aim = controls?.aim(entry.item.id, event.clientX, event.clientY);
    if (!aim) return;
    const stop = () => { document.removeEventListener('pointerup', up, true); document.removeEventListener('pointercancel', up, true); document.removeEventListener('pointermove', lost, true); };
    const up = (done) => { stop(); if (done.type === 'pointerup') aim.finish(done); else aim.cancel(); };
    const lost = (move) => { if ((move.buttons & 1) === 0) { stop(); aim.cancel(); } };
    document.addEventListener('pointerup', up, true);
    document.addEventListener('pointercancel', up, true);
    document.addEventListener('pointermove', lost, true);
  }

  pile.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || event.pointerType === 'touch' || !controls) return;
    const card = event.target.closest?.('.sf-card');
    if (!card || card.classList.contains('leaving') || card.classList.contains('editing')) return;
    const entry = nodes.get(card.dataset.id);
    if (!entry) return;
    if (event.shiftKey) { if (entry.kind === 'card') { event.preventDefault(); aimFrom(entry, event); } return; }
    drag = { entry, from: entry.slot, to: entry.slot, x: event.clientX, y: event.clientY, active: false, off: false, pointerId: event.pointerId };
    document.addEventListener('pointermove', onCarry, true);
    document.addEventListener('pointerup', endCarry, true);
    document.addEventListener('pointercancel', cancelCarry, true);
  });

  // ---- each item's menu (a right click, the Menu key, Enter on a card) ----
  const indexOf = (id) => controls?.current().items.findIndex((each) => each.id === id) ?? -1;
  function openMenu(entry, x, y) {
    if (!controls) return;
    const list = controls.current().items;
    const at = indexOf(entry.item.id);
    if (at < 0) return;
    const lastAt = list.length - 1;
    const lines = [];
    if (list.find((each) => each.kind === 'card')?.id === entry.item.id) lines.push({ id: 'resolve', label: 'Resolve' });
    if (at > 0) lines.push({ id: 'forward', label: 'Move forward' });
    if (at < lastAt) lines.push({ id: 'back', label: 'Move back' });
    if (at > 1) lines.push({ id: 'front', label: 'Move to the front' });
    if (at < lastAt - 1) lines.push({ id: 'rear', label: 'Move to the back' });
    if (entry.kind === 'text') lines.push({ id: 'edit', label: 'Edit note' });
    else lines.push({ id: 'note', label: 'Add a note' }); // (in front of the card: it goes with the card when the card resolves, shared/stack.mjs resolveTop)
    if (entry.kind === 'card') {
      lines.push({ id: 'aim', label: 'Aim arrow...' });
      if (controls.hasArrows(entry.item.id)) lines.push({ id: 'unaim', label: 'Remove arrows' });
    }
    lines.push({ id: 'remove', label: 'Remove' });
    openCardMenu({ title: entry.kind === 'card' ? entry.item.card.n : 'Note', items: lines, x, y, returnFocus: entry.element, onPick: (choice) => pick(entry, choice) });
  }
  function pick(entry, choice) {
    const id = entry.item.id;
    const at = indexOf(id);
    if (at < 0 || !controls) return;
    if (choice === 'resolve') controls.resolve();
    else if (choice === 'forward') controls.move(id, at - 1);
    else if (choice === 'back') controls.move(id, at + 1);
    else if (choice === 'front') controls.move(id, 0);
    else if (choice === 'rear') controls.move(id, controls.current().items.length - 1);
    else if (choice === 'edit') afterMenu(() => editNote(entry));
    else if (choice === 'note') afterMenu(() => newNote(at));
    else if (choice === 'aim') controls.aimByClick(id);
    else if (choice === 'unaim') controls.removeArrows(id);
    else if (choice === 'remove') controls.remove(id);
  }
  const menuAt = (entry) => { const r = entry.element.getBoundingClientRect(); openMenu(entry, r.left + r.width / 2, r.top + Math.min(r.height / 2, 28)); };
  pile.addEventListener('contextmenu', (event) => {
    const card = event.target.closest?.('.sf-card');
    if (!card || card.classList.contains('leaving') || card.classList.contains('editing')) return;
    const entry = nodes.get(card.dataset.id);
    if (!entry || !controls) return;
    event.preventDefault();
    if (event.clientX === 0 && event.clientY === 0) menuAt(entry); // (the Menu key, or Shift+F10)
    else openMenu(entry, event.clientX, event.clientY);
  });

  // ---- the keyboard: Up and Down go along the pile (up is further back), Alt with them moves the item, Delete takes it off, Enter writes a note or opens a card's menu ----
  function focusItem(id) {
    const depth = order.indexOf(id);
    if (depth < 0) return;
    if (depth - offset >= geometry.shown) { offset = depth - geometry.shown + 1; arrangeSlots(); } else if (depth < offset) { offset = depth; arrangeSlots(); }
    nodes.get(id)?.element.focus({ preventScroll: true });
  }
  pile.addEventListener('keydown', (event) => {
    const card = event.target.closest?.('.sf-card');
    if (!card || event.target !== card || !controls) return; // (a key typed in a note is the note's)
    const entry = nodes.get(card.dataset.id);
    if (!entry) return;
    const id = entry.item.id;
    const at = order.indexOf(id);
    const up = event.key === 'ArrowUp';
    if (['ArrowUp', 'ArrowDown', 'Delete', 'Backspace', 'Enter'].includes(event.key)) event.stopPropagation(); // (the page's own keys never act on it too: Delete would also delete a picked card of the table)
    if (event.altKey && (up || event.key === 'ArrowDown')) {
      event.preventDefault();
      const to = at + (up ? 1 : -1);
      if (to >= 0 && to < order.length) { controls.move(id, to); focusItem(id); }
    } else if (up || event.key === 'ArrowDown') {
      event.preventDefault();
      const next = order[at + (up ? 1 : -1)];
      if (next) focusItem(next);
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      const next = order[at + 1] ?? order[at - 1] ?? null;
      controls.remove(id);
      if (next && nodes.has(next)) focusItem(next); else title.focus({ preventScroll: true });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (entry.kind === 'text') editNote(entry); else menuAt(entry);
    }
  });

  // ---- notes: written in place ----
  const afterMenu = (run) => setTimeout(run, 0); // (a menu gives the focus back to where it was opened from after its choice: a note opened from it waits for that, or it would lose the keys at once)
  function newNote(index) {
    if (folded) setFolded(false);
    const id = controls?.addNote(index, '');
    const entry = id ? nodes.get(id) : null;
    if (entry) editNote(entry, true);
  }
  function editNote(entry, fresh = false) {
    if (editing || entry.kind !== 'text' || !entry.words || !controls) return;
    const field = document.createElement('textarea');
    field.className = 'sf-note-field';
    field.value = entry.item.text ?? '';
    field.maxLength = MAX_TEXT;
    field.rows = 4;
    field.placeholder = 'Note';
    field.setAttribute('aria-label', 'Note');
    const id = entry.item.id;
    editing = { id, at: Math.max(0, order.indexOf(id)), before: fresh ? '' : field.value };
    setHover(null);
    entry.words.replaceWith(field);
    entry.element.classList.add('editing');
    field.focus({ preventScroll: true });
    field.select();
    let cancelled = false;
    let byKey = false; // (left with Enter or Escape: the keyboard stays on the note; left with a click elsewhere, it goes where the click went)
    field.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancelled = true; byKey = true; field.blur(); }
      else if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); byKey = true; field.blur(); }
    });
    field.addEventListener('blur', () => {
      const done = editing;
      editing = null;
      field.replaceWith(entry.words);
      entry.element.classList.remove('editing');
      const text = cancelled ? done.before : field.value;
      entry.words.textContent = text.trim() ? text : ELLIPSIS;
      // (kept when it is left, as the window's notes are: one step for Undo, not one per letter; left empty it goes; Escape leaves an old note as it was)
      if (cancelled && done.before) show(last);
      else if (!controls.setNote(done.id, text) && text.trim()) controls.addNote(Math.min(done.at, controls.current().items.length), text); // (another player's change took it away meanwhile)
      if (byKey && nodes.has(done.id)) nodes.get(done.id).element.focus({ preventScroll: true });
    }, { once: true });
  }
  pile.addEventListener('dblclick', (event) => {
    const card = event.target.closest?.('.sf-card.sf-note');
    const entry = card && !card.classList.contains('leaving') ? nodes.get(card.dataset.id) : null;
    if (entry) editNote(entry);
  });

  // ---- the bar: the title folds (a click) and moves the pile (a drag); Resolve; more ----
  function setFolded(next) {
    folded = Boolean(next);
    store.set(FOLD_KEY, folded ? '1' : '0');
    layer.classList.toggle('folded', folded);
    title.setAttribute('aria-expanded', String(!folded));
    title.title = folded ? 'Click to unfold, drag to move' : 'Click to fold, drag to move';
    hoverId = null;
    for (const each of nodes.values()) { each.element.style.setProperty('--rise', '0'); each.element.classList.remove('hovered'); }
    arrangeSlots();
    controls?.refresh();
  }
  let moved = false;
  title.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || event.pointerType === 'touch') return;
    const start = { x: event.clientX, y: event.clientY, left: parseFloat(layer.style.left) || 0, top: parseFloat(layer.style.top) || 0 };
    moved = false;
    const onMove = (move) => {
      if ((move.buttons & 1) === 0) { stop(); return; }
      const dx = move.clientX - start.x;
      const dy = move.clientY - start.y;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      if (!moved) { moved = true; layer.classList.add('moving'); setHover(null); }
      const box = area()?.getBoundingClientRect();
      if (!box) return;
      places = { ...places, [view()]: placeFraction(box, { w: geometry.w, h: geometry.h, bar: BAR_ROOM, side: SIDE, up: geometry.up }, { left: start.left + dx, top: start.top + dy }) };
      relayout();
    };
    const stop = () => {
      document.removeEventListener('pointermove', onMove, true);
      document.removeEventListener('pointerup', stop, true);
      document.removeEventListener('pointercancel', stop, true);
      if (moved) { layer.classList.remove('moving'); store.set(PLACE_KEY, JSON.stringify(places)); }
    };
    document.addEventListener('pointermove', onMove, true);
    document.addEventListener('pointerup', stop, true);
    document.addEventListener('pointercancel', stop, true);
  });
  title.addEventListener('click', () => { if (moved) { moved = false; return; } setFolded(!folded); });
  resolve.addEventListener('click', () => { controls?.resolve(); });
  more.addEventListener('click', () => {
    if (!controls) return;
    const lines = [{ id: 'note', label: 'Add note' }];
    if (controls.canUndo()) lines.push({ id: 'undo', label: 'Undo' });
    if (controls.current().items.length) lines.push({ id: 'clear', label: 'Clear' });
    lines.push({ id: 'fold', label: folded ? 'Unfold' : 'Fold' });
    if (places[view()]) lines.push({ id: 'home', label: 'Put it back' });
    const r = more.getBoundingClientRect();
    openCardMenu({ title: 'The stack', items: lines, x: r.left + r.width / 2, y: r.bottom, returnFocus: more, onPick: (choice) => {
      if (choice === 'note') afterMenu(() => newNote(0));
      else if (choice === 'undo') controls.undo();
      else if (choice === 'clear') controls.clear();
      else if (choice === 'fold') setFolded(!folded);
      else if (choice === 'home') { places = Object.fromEntries(Object.entries(places).filter(([name]) => name !== view())); store.set(PLACE_KEY, JSON.stringify(places)); relayout(); }
    } });
  });

  // ---- motion: a card flies in from where it was; cards leave by resolving or dropping ----
  function fly(entry) {
    const source = entry.kind === 'card' ? sourceOf(entry.item) : null;
    const from = source?.isConnected ? source.getBoundingClientRect() : null;
    if (!from || from.width < 4 || from.bottom < 0 || from.top > innerHeight || from.right < 0 || from.left > innerWidth) { restart(entry.body, 'arriving'); return; }
    const to = layer.getBoundingClientRect();
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.width * 340 / 244 / 2);
    const scale = Math.max(0.3, Math.min(2.5, from.width / to.width));
    const lift = Math.min(150, 40 + Math.hypot(dx, dy) * 0.2);
    const frames = [];
    for (const t of [0, 0.12, 0.24, 0.36, 0.48, 0.6, 0.7]) { // (along an arc, fast out of the hand and slowing as it arrives)
      const p = 1 - (1 - t / 0.7) ** 2;
      frames.push({ offset: t, opacity: t === 0 ? 0.6 : 1, transform: `translate(${(dx * (1 - p)).toFixed(1)}px, ${(dy * (1 - p) - lift * 4 * p * (1 - p)).toFixed(1)}px) scale(${(scale + (1 - scale) * p).toFixed(3)}) rotate(${(-10 * (1 - p) + 2 * p).toFixed(2)}deg)` });
    }
    frames.push({ offset: 0.82, opacity: 1, transform: 'translate(0, 4%) scale(1.09, 0.88)' }); // (it lands: a squash)
    frames.push({ offset: 0.92, opacity: 1, transform: 'translate(0, -2%) scale(0.97, 1.05)' });
    frames.push({ offset: 1, opacity: 1, transform: 'none' });
    const flight = entry.body.animate(frames, { duration: FLY_MS, easing: 'linear' });
    flight.id = 'sf-fly';
  }
  function leave(entry, how, delay) {
    const { element } = entry;
    const done = () => { element.remove(); hideWhenDone(); };
    if (!effectsMoving()) { done(); return; }
    element.classList.add('leaving', how);
    element.tabIndex = -1;
    element.style.setProperty('--delay', `${delay}ms`);
    setTimeout(done, LEAVE_MS + delay);
  }
  function build(item) {
    const element = make('div', `sf-card${item.kind === 'text' ? ' sf-note' : ''}`);
    element.dataset.id = item.id;
    element.dataset.kind = item.kind;
    element.setAttribute('role', 'listitem');
    const body = item.kind === 'card' ? cardPicture(item.card) : noteTile(item.text);
    const num = make('span', 'sf-num');
    const strip = make('span', 'sf-strip'); // (the part of a card that shows behind a newer one: its arrows leave from here)
    element.append(body, num, strip);
    if (item.kind === 'card') element.dataset.name = item.card.n;
    return { element, body, num, strip, words: body.querySelector('.sf-note-words'), kind: item.kind, item, depth: item.depth, slot: item.depth, number: null };
  }
  const describe = (item) => platformText(`${item.kind === 'card' ? `${item.card.n}, ${item.number}${item.number === 1 ? ', resolves first' : ''}` : `Note: ${item.text || 'empty'}`}. Alt+arrows move, Delete removes.`, mac);

  function show(stack) {
    const on = stackFloatOn();
    const n = on && Array.isArray(stack?.items) ? stack.items.length : 0;
    const g = measure(n, on && Array.isArray(stack?.items) ? stack.items.map((item) => item.id) : [], stack?.arrows) ?? { ...geometry, shown: Math.max(1, Math.min(n, geometry.shown)) };
    const plan = floatPlan(last, stack, { on, shown: g.shown });
    const firstLook = last === null;
    last = stack;
    geometry = g;
    const moving = effectsMoving();
    const motion = moving && !firstLook;
    layer.classList.toggle('still', !moving);
    const wasShowing = !layer.hidden && order.length > 0;

    // the ones that went: the top card resolving lifts away, the rest drop one after another (turned off in Settings: all go at once)
    let dropped = 0;
    for (const [id, entry] of [...nodes]) {
      if (plan.items.some((item) => item.id === id) || editing?.id === id) continue; // (a note being written stays until it is left)
      nodes.delete(id);
      if (!on || !motion) { entry.element.remove(); continue; }
      leave(entry, plan.resolved === id ? 'resolved' : 'dropped', plan.resolved === id ? 0 : 70 * dropped++);
    }
    const arrived = [];
    for (const item of plan.items) {
      let entry = nodes.get(item.id);
      const fresh = !entry;
      if (fresh) {
        entry = build(item);
        nodes.set(item.id, entry);
        arrived.push(entry);
      } else if (item.kind === 'text' && editing?.id !== item.id) {
        const words = item.text || ELLIPSIS;
        if (entry.words.textContent !== words) entry.words.textContent = words;
      }
      entry.item = item;
      entry.element.style.setProperty('--seat-color', colorOf(item.owner) || 'var(--gold, #e0b34a)');
      const slot = item.depth - offset;
      if (!fresh && motion && !settling && entry.depth !== item.depth && slot >= 0 && slot < g.shown) restart(entry.body, 'hopping'); // (pushed back a step, or forward when the one in front went)
      entry.depth = item.depth;
      entry.num.hidden = item.number === null;
      if (item.number !== null && entry.number !== item.number) {
        entry.num.textContent = String(item.number);
        if (motion && !fresh) restart(entry.num, 'popping');
      }
      entry.number = item.number;
      entry.element.setAttribute('aria-label', describe(item));
    }
    order = plan.items.map((item) => item.id);
    if ((arrived.length || plan.resolved) && order.length) offset = 0; // (something new, or the top card resolved: back to the front, card 1)
    // (the oldest first in the page, the top of the stack last: it is drawn in front; a card that is leaving keeps its place)
    const now = [...pile.children].filter((element) => !element.classList.contains('leaving') && nodes.has(element.dataset.id)).map((element) => element.dataset.id);
    const wanted = [...order].reverse();
    if (now.join(' ') !== wanted.join(' ')) {
      const focused = document.activeElement?.closest?.('.stack-float .sf-card')?.dataset.id ?? null;
      for (const id of wanted) pile.append(nodes.get(id).element);
      if (focused && nodes.has(focused) && document.activeElement !== nodes.get(focused).element) nodes.get(focused).element.focus({ preventScroll: true });
    }

    if (order.length) { stopEmptied(); layer.hidden = false; }
    else if (on && wasShowing && controls?.canUndo()) startEmptied();
    else if (!on) stopEmptied();
    if (!order.length) hideWhenDone();
    layer.classList.toggle('empty', order.length === 0);
    layer.classList.toggle('folded', folded);
    title.setAttribute('aria-expanded', String(!folded));
    title.title = folded ? 'Click to unfold, drag to move' : 'Click to fold, drag to move';
    const top = plan.items.find((item) => item.kind === 'card') ?? null;
    count.textContent = String(plan.cards);
    topName.textContent = top ? top.card.n : order.length ? 'Notes only' : 'Empty';
    resolve.disabled = !top;
    resolve.style.setProperty('--top-color', top ? colorOf(top.owner) || 'var(--gold, #e0b34a)' : 'var(--gold, #e0b34a)');
    if (!resolve.classList.contains('ready')) resolve.title = top ? `Resolve ${top.card.n} (1 resolves first)` : 'Nothing to resolve';
    position(g);
    arrangeSlots();
    if (motion && order.length && !wasShowing) restart(bar, 'arriving');
    else if (motion && folded && arrived.length) restart(bar, 'nudge'); // (folded: the bar says a card came, and shows its name)
    if (motion && !folded) for (const entry of arrived) fly(entry);
    const target = area();
    if (target !== watched) { if (watched) watching.unobserve(watched); watched = target; if (target) watching.observe(target); }
    controls?.refresh();
  }

  // The element an arrow of the stack starts or ends at for an item, or null (the stack window uses its own list then): the front card whole, an older card the strip of it
  // that shows (also while the pointer is on it: the strip grows with what shows, so the arrow meets the middle of what is seen, not the middle of the card behind the next one;
  // Kevin, 2026-12-19), the strip of one waiting unseen that peeks out over the back card for its arrow (Kevin, 2026-12-19: an arrow from card 1 to card 11 pointed at the bar),
  // and the bar's title for one rolled out at the front or while the pile is folded.
  function anchorOf(id) {
    if (layer.hidden || !stackFloatOn()) return null;
    const entry = nodes.get(id);
    if (!entry || entry.element.classList.contains('leaving')) return null;
    if (!folded && entry.slot >= geometry.shown && entry.element.classList.contains('peek')) return entry.strip;
    if (folded || entry.slot < 0 || entry.slot >= geometry.shown) return title;
    return entry.slot === 0 || drag?.entry === entry ? entry.element : entry.strip;
  }

  // Priority on the live table (shared/priority.mjs): dots: [{ uid, state: 'waiting' | 'passed' | 'holding', label, color }] for the players asked about the top card; line:
  // the words for all of them; ready: everyone passed (on the caster's page), so Resolve glows.
  function priority({ dots: list = [], line = '', ready = false } = {}) {
    const kept = new Map([...dots.children].map((element) => [element.dataset.uid, element]));
    for (const dot of list) {
      let element = kept.get(dot.uid);
      kept.delete(dot.uid);
      if (!element) { element = make('span', 'sf-dot'); element.dataset.uid = dot.uid; }
      dots.append(element); // (in turn order)
      element.style.setProperty('--dot', dot.color || 'var(--gold, #e0b34a)');
      element.title = dot.label;
      if (element.dataset.state !== dot.state) {
        const had = element.dataset.state !== undefined;
        element.dataset.state = dot.state;
        element.textContent = dot.state === 'passed' ? TICK : dot.state === 'holding' ? ELLIPSIS : '';
        if (had && effectsMoving()) restart(element, 'popping');
      }
    }
    for (const element of kept.values()) element.remove();
    dots.hidden = list.length === 0;
    dots.setAttribute('aria-label', line);
    dots.title = line;
    resolve.classList.toggle('ready', ready);
    if (ready) resolve.title = 'Everyone passed: resolve the top card';
  }

  window.addEventListener('resize', relayout);
  const watching = new ResizeObserver(() => relayout());
  let watched = null;
  listeners.add(() => { if (last) show(last); });
  return {
    show,
    relayout,
    element: layer,
    connect(next) { controls = next; },
    anchorOf,
    showing: () => !layer.hidden && stackFloatOn() && order.length > 0,
    priority,
    fold: (on) => setFolded(on),
  };
}

// The switch in Settings > Look & sound (settings-tidy.js names it: "Stack over the table").
export function mountStackFloatSetting(host) {
  if (!host) return;
  const label = make('label', 'stack-float-setting');
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = 'stack-float-on';
  box.checked = stackFloatOn();
  box.addEventListener('change', () => { store.set(STACK_FLOAT_KEY, box.checked ? 'on' : 'off'); for (const tell of listeners) tell(); });
  label.append(box, ' Stack over the table');
  host.append(label);
}
