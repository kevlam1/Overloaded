// The stack floating over the table (part 4 of moving the tutorial's features to the tables, Kevin 2026-12-17: "Alongside, as a setting"; 2026-12-18: "ensure high quality and
// bounciness"). The stack window (src/stack-window.js) stays where the stack is changed; this only shows it, big, over the right side of the board: the newest card in front
// and each older one a step up behind it, so every name shows, with a number in the colour of the player who put it there (1 resolves first) and "The stack" under them.
// It never takes the pointer, and it fades while the pointer is over it, so the cards under it can still be seen and clicked.
// Motion (none under reduced motion or with Effects off, src/vfx.js effectsMoving): a new card springs up from below with a tilt and an overshoot; the cards behind it hop up a
// step with a bounce; its number pops; the top card resolving swells, brightens and lifts away with a ring in its player's colour; a card taken off by hand drops and fades.
// Notes of the stack window float too, as small dashed tiles without a number (they do not resolve). Settings > Look & sound: "Stack over the table", on by default.
import { imageUrl, cardBackUrl } from '../../shared/card-image.mjs';
import { frameLook } from '../../shared/card-frame.mjs';
import { cardFrame } from './card-frame.js';
import { effectsMoving } from './vfx.js';
import { makeSafeStore } from './safe-store.js';
import { floatPlan } from '../../shared/stack-float.mjs';

export const STACK_FLOAT_KEY = 'overloaded.stackFloat'; // 'off' turns it off; on by default
const store = makeSafeStore();
export const stackFloatOn = () => store.get(STACK_FLOAT_KEY) !== 'off';
const STEP = 0.24; // how far up each older card sits, as a part of a card's height: its name bar shows
const SIDE = 34; // px from the right edge of the board (the numbers sit to the left of the cards)
const LEAVE_MS = 700; // the longest leaving animation, then the card is gone
const listeners = new Set(); // (the Settings switch tells every floating stack on the page)

const make = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };
const MOTIONS = ['arriving', 'hopping', 'popping'];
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
    picture.alt = ''; picture.width = 244; picture.height = 340; picture.decoding = 'async';
    picture.addEventListener('error', () => { picture.style.visibility = 'hidden'; });
    picture.src = address;
    body.append(picture);
  }
  return body;
}

function noteTile(text) {
  const body = make('div', 'sf-body sf-note-body');
  body.append(make('span', 'sf-note-kind', 'Note'), make('p', 'sf-note-words', text));
  return body;
}

// area(): the element the stack floats over (the board); colorOf(owner): a player's colour as a CSS value (owner is null on the solo table).
export function mountStackFloat({ area, colorOf = () => null }) {
  const layer = make('div', 'stack-float');
  layer.setAttribute('aria-hidden', 'true'); // (the stack window says the same to a screen reader)
  layer.hidden = true;
  const pile = make('div', 'sf-pile');
  const head = make('div', 'sf-head');
  const headWord = make('b', '', 'The stack');
  const headHint = make('span', 'sf-hint', '1 resolves first');
  head.append(headWord, headHint);
  layer.append(pile, head);
  document.body.append(layer);

  let last = null; // the stack as last shown
  const nodes = new Map(); // item id -> { element, body, num }
  let near = false;

  function place() {
    const box = area()?.getBoundingClientRect();
    if (!box || !box.width || layer.hidden) return;
    const width = Math.round(Math.max(96, Math.min(150, box.width * 0.115, box.height * 0.3)));
    const height = Math.round(width * 340 / 244);
    const shown = Number(layer.style.getPropertyValue('--shown') || 1);
    const rise = (shown - 1) * STEP * height; // (the older cards stand up above the front one)
    const top = Math.max(box.top + 12 + rise, Math.min(box.top + box.height * 0.56 - height / 2, box.bottom - height - 46)); // (the front card stays put as cards come and go: the older ones rise above it, unless the board runs out of room)
    layer.style.setProperty('--w', `${width}px`);
    layer.style.left = `${Math.round(box.right - width - SIDE)}px`;
    layer.style.top = `${Math.round(top)}px`;
  }

  function setNear(on) {
    if (near === on) return;
    near = on;
    layer.classList.toggle('near', on);
  }
  // (the pointer over the floating cards fades them: pointer-events stay off, so this is measured, not hovered)
  document.addEventListener('pointermove', (event) => {
    if (layer.hidden) return setNear(false);
    const cards = [...pile.querySelectorAll('.sf-card:not(.leaving, .deep)')].map((node) => node.getBoundingClientRect());
    setNear(cards.some((r) => event.clientX >= r.left - 6 && event.clientX <= r.right + 6 && event.clientY >= r.top - 6 && event.clientY <= r.bottom + 6));
  }, { passive: true });
  window.addEventListener('resize', place);
  const watching = new ResizeObserver(() => place());
  let watched = null;

  function leave(entry, how, delay) {
    const { element } = entry;
    const done = () => { element.remove(); if (!nodes.size && !pile.querySelector('.sf-card')) layer.hidden = true; };
    if (!effectsMoving()) { done(); return; }
    element.classList.add('leaving', how);
    element.style.setProperty('--delay', `${delay}ms`);
    setTimeout(done, LEAVE_MS + delay);
  }

  function show(stack) {
    const plan = floatPlan(last, stack, { on: stackFloatOn() });
    last = stack;
    const moving = effectsMoving();
    layer.classList.toggle('still', !moving);
    const headWas = !layer.hidden && !head.hidden;

    // the ones that went: the top card resolving lifts away, the rest drop one after another (turned off in Settings: all go at once)
    let dropped = 0;
    for (const [id, entry] of [...nodes]) {
      if (plan.items.some((item) => item.id === id)) continue;
      nodes.delete(id);
      if (!stackFloatOn()) { entry.element.remove(); continue; }
      leave(entry, plan.resolved === id ? 'resolved' : 'dropped', plan.resolved === id ? 0 : 70 * dropped++);
    }
    if (plan.items.length) layer.hidden = false;
    else if (!pile.querySelector('.sf-card')) layer.hidden = true;

    for (const item of plan.items) {
      let entry = nodes.get(item.id);
      const fresh = !entry;
      if (fresh) {
        const element = make('div', `sf-card${item.kind === 'text' ? ' sf-note' : ''}`);
        element.dataset.id = item.id;
        const body = item.kind === 'card' ? cardPicture(item.card) : noteTile(item.text);
        const num = make('span', 'sf-num');
        element.append(body, num);
        if (item.kind === 'card') element.dataset.name = item.card.n;
        entry = { element, body, num, depth: item.depth, number: null };
        nodes.set(item.id, entry);
        if (moving) restart(body, 'arriving');
      } else if (item.kind === 'text') {
        const words = entry.body.querySelector('.sf-note-words');
        if (words && words.textContent !== item.text) words.textContent = item.text;
      }
      const { element, body, num } = entry;
      element.style.setProperty('--seat-color', colorOf(item.owner) || 'var(--gold, #e0b34a)');
      element.style.setProperty('--i', String(Math.min(item.depth, plan.shown)));
      element.classList.toggle('deep', item.depth >= plan.shown);
      if (!fresh && moving && entry.depth !== item.depth && item.depth < plan.shown) restart(body, 'hopping'); // (pushed back a step, or forward when the one in front went)
      entry.depth = item.depth;
      num.hidden = item.number === null;
      if (item.number !== null && entry.number !== item.number) {
        num.textContent = String(item.number);
        if (moving) restart(num, 'popping');
      }
      entry.number = item.number;
    }
    // (the oldest first in the page, the top of the stack last: it is drawn in front)
    for (const item of [...plan.items].reverse()) pile.append(nodes.get(item.id).element);

    layer.style.setProperty('--shown', String(Math.max(1, Math.min(plan.items.length, plan.shown))));
    head.hidden = plan.cards === 0;
    headHint.textContent = plan.more > 0 ? `1 resolves first · ${plan.more} more` : '1 resolves first';
    if (!head.hidden && !headWas && moving) restart(head, 'arriving');
    const target = area();
    if (target !== watched) { if (watched) watching.unobserve(watched); watched = target; if (target) watching.observe(target); }
    place();
  }

  listeners.add(() => { if (last) show(last); });
  return { show, relayout: place, element: layer };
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
