// Quick chat on the live table (Kevin, 2026-12-08): the chat wheel (2026-12-17), opened by holding its key (B by default) or from the speech button by your life, and the
// bubble shown next to a player for a few seconds when they say one. The presets, and which says show: shared/quick-chat.mjs. The page writes and reads them (pages/table/table.js).
import { WHEEL_PAGES, BUBBLE_MS, wheelSlice, flipPage, wheelCentre } from '../../shared/quick-chat.mjs';
import { effectsMoving } from './vfx.js';

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
const clamp = (value, low, high) => Math.max(low, Math.min(value, high));

// The chat wheel (Kevin, 2026-12-17: "players can hold b and wherever the user's cursor is, a wheel ... pops out from the center of the pointer. users can swipe their cursor
// to one of the sections and it does the quick chat. should be well animated and bubbly"; two pages of ten). It replaced the preset window of 2026-12-08.
// Held (the key, B by default): it opens at the pointer, the pointer's direction lights a slice, and letting go of the key sends it (in the middle: nothing). A quick tap of
// the key, or the speech button, leaves it open: a click on a slice sends it. The mouse wheel, a click on the middle, or Page Up / Page Down flip between Talk and Game;
// the arrow keys go round and Enter sends; Escape, a right click or a click outside closes it. Where the pointer points, the pages and the window edges: shared/quick-chat.mjs.
const WHEEL_SIZE = 360; // the drawing, in pixels: room for the slices and the lit one's step outward
const OUTER = 166; // the slices' outer and inner radius, and the middle button's
const INNER = 60;
const HUB = 50;
const GAP = 7; // half the space between two slices, plus the half of the stroke that rounds their corners
const ROUND = 10; // that stroke: the corners' roundness
const LABEL_AT = (OUTER + INNER) / 2;
const TAP_MS = 300; // a key let go sooner than this, with no slice lit, leaves the wheel open for a click
const FLIP_MS = 220; // one page flip per this long, for a mouse wheel that sends many steps at once
const SVG = 'http://www.w3.org/2000/svg';

let wheelOpen = null; // the open wheel's close(), or null

// Opens the wheel, or closes it when it is open (the key and the button both toggle it). at: the pointer ({ x, y } in the window, or null: the anchor's middle, else the
// window's); held: the key's event.code while it is held down (null for a click); isChatKey(event): is this keydown the chat key (it closes an open wheel); color: the
// player's color; onPick(id) runs once with the preset sent.
export function openChatWheel({ at = null, anchor = null, held = null, isChatKey = null, color = null, onPick }) {
  if (wheelOpen) { wheelOpen(); return; }
  let page = lastPage;
  let lit = null; // the lit slice, or null
  let moved = false; // (nothing is lit until the pointer moves: the pointer starts in the middle, or off it when the wheel was moved in from an edge)
  let mode = held ? 'held' : 'click';
  let flippedAt = 0;
  let needleTurn = 0; // (the needle turns the short way round: its turn is counted on, not reset)
  const openedAt = performance.now();
  const before = document.activeElement;
  const still = !effectsMoving();
  const opener = at ?? (anchor ? (() => { const r = anchor.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })() : null);
  const centre = wheelCentre(opener, WHEEL_SIZE / 2, window.innerWidth, window.innerHeight);

  const wheel = make('div', `chat-wheel${still ? ' still' : ''}`);
  wheel.setAttribute('role', 'menu');
  wheel.setAttribute('aria-label', 'Quick chat');
  wheel.tabIndex = -1;
  wheel.style.left = `${centre.x - WHEEL_SIZE / 2}px`;
  wheel.style.top = `${centre.y - WHEEL_SIZE / 2}px`;
  if (color) wheel.style.setProperty('--wheel-color', color);
  const svg = document.createElementNS(SVG, 'svg');
  for (const [name, value] of [['width', WHEEL_SIZE], ['height', WHEEL_SIZE], ['viewBox', `0 0 ${WHEEL_SIZE} ${WHEEL_SIZE}`], ['fill', 'none'], ['aria-hidden', 'true']]) svg.setAttribute(name, String(value));
  const labels = make('div', 'wheel-labels');
  const hub = make('button', 'wheel-hub');
  hub.type = 'button';
  hub.tabIndex = -1;
  const hubTitle = make('span', 'wheel-hub-title');
  const dots = make('span', 'wheel-dots');
  for (let n = 0; n < WHEEL_PAGES.length; n++) dots.append(make('i'));
  const needle = make('span', 'wheel-needle');
  hub.append(hubTitle, dots);
  wheel.append(svg, labels, needle, hub);

  const slices = []; // per slice: { group, label, dx, dy } (dx, dy: its step outward when lit)
  const count = () => WHEEL_PAGES[page].presets.length;
  function draw() {
    svg.replaceChildren();
    labels.replaceChildren();
    slices.length = 0;
    const presets = WHEEL_PAGES[page].presets;
    const step = (2 * Math.PI) / presets.length;
    presets.forEach((preset, n) => {
      const mid = n * step; // (0 at the top, clockwise)
      const group = document.createElementNS(SVG, 'g');
      group.setAttribute('class', 'wheel-slice');
      group.style.setProperty('--i', String(n));
      const path = document.createElementNS(SVG, 'path');
      path.setAttribute('d', slicePath(mid - step / 2, mid + step / 2));
      path.setAttribute('fill', '#1d2029');
      path.setAttribute('stroke', '#1d2029');
      path.setAttribute('stroke-width', String(ROUND));
      path.setAttribute('stroke-linejoin', 'round');
      group.append(path);
      svg.append(group);
      const label = make('span', 'wheel-label', preset.text);
      label.id = `wheel-${preset.id}`;
      label.setAttribute('role', 'menuitem');
      label.dataset.chat = preset.id;
      label.style.setProperty('--i', String(n));
      label.style.left = `${WHEEL_SIZE / 2 + Math.sin(mid) * LABEL_AT}px`;
      label.style.top = `${WHEEL_SIZE / 2 - Math.cos(mid) * LABEL_AT}px`;
      labels.append(label);
      slices.push({ group, label, dx: Math.sin(mid) * 9, dy: -Math.cos(mid) * 9 });
    });
    hubTitle.textContent = WHEEL_PAGES[page].title;
    [...dots.children].forEach((dot, n) => dot.classList.toggle('on', n === page));
    const other = WHEEL_PAGES[flipPage(page, 1, WHEEL_PAGES.length)].title;
    hub.setAttribute('aria-label', `Show ${other}`);
    hub.title = `Scroll or click: ${other}`;
    wheel.dataset.page = WHEEL_PAGES[page].id;
    light(null);
  }
  function light(n) {
    lit = n;
    slices.forEach((slice, each) => {
      const on = each === n;
      slice.group.classList.toggle('on', on);
      slice.label.classList.toggle('on', on);
      slice.group.style.setProperty('--dx', `${on ? slice.dx : 0}px`);
      slice.group.style.setProperty('--dy', `${on ? slice.dy : 0}px`);
      slice.label.style.setProperty('--dx', `${on ? slice.dx : 0}px`);
      slice.label.style.setProperty('--dy', `${on ? slice.dy : 0}px`);
    });
    wheel.classList.toggle('aiming', n !== null);
    if (n === null) wheel.removeAttribute('aria-activedescendant');
    else {
      wheel.setAttribute('aria-activedescendant', slices[n].label.id);
      needleTurn += ((((n / count() - needleTurn) % 1) + 1.5) % 1) - 0.5;
      needle.style.setProperty('--turn', `${needleTurn}turn`);
    }
  }
  function flip(stepBy) {
    page = flipPage(page, stepBy, WHEEL_PAGES.length);
    lastPage = page;
    draw();
    if (!still) { wheel.classList.remove('flipped'); void wheel.offsetWidth; wheel.classList.add('flipped'); } // (restarts the pages' pop)
  }
  function aim(x, y) {
    moved = true;
    light(wheelSlice(x - centre.x, y - centre.y, count()));
  }
  const inside = (x, y) => Math.hypot(x - centre.x, y - centre.y) <= OUTER + 6;
  const onHub = (x, y) => Math.hypot(x - centre.x, y - centre.y) <= HUB;

  function send(n) {
    const preset = WHEEL_PAGES[page].presets[n];
    if (!preset) { close(); return; }
    close(slices[n]);
    onPick(preset.id);
  }
  const onMove = (event) => aim(event.clientX, event.clientY);
  const onDown = (event) => {
    const { clientX: x, clientY: y } = event;
    if (event.button === 2) { stop(event); document.addEventListener('contextmenu', stop, { capture: true, once: true }); close(); return; } // (a right click closes it, and its menu event that follows opens nothing: the wheel's own listeners are gone by then)
    if (onHub(x, y)) { stop(event); flip(1); return; }
    if (inside(x, y) || mode === 'held') { stop(event); aim(x, y); if (lit !== null) send(lit); return; }
    close(); // (a click outside an open wheel closes it, and still does what it does there)
  };
  const onScroll = (event) => {
    stop(event);
    const now = performance.now();
    if (now - flippedAt < FLIP_MS || !(event.deltaY || event.deltaX)) return;
    flippedAt = now;
    flip(Math.sign(event.deltaY || event.deltaX));
  };
  const onKey = (event) => {
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return;
    stop(event); // (while it is open no key reaches the table: an arrow would move a card, E tap one)
    if (event.repeat) return;
    if (mode === 'click' && (event.code === held || isChatKey?.(event))) { close(); return; } // (the key again closes it)
    if (event.key === 'Escape') { close(); return; }
    if (event.key === 'PageUp' || event.key === 'PageDown') { flip(event.key === 'PageDown' ? 1 : -1); return; }
    if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(event.key)) {
      const by = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
      moved = true;
      light(lit === null ? (by > 0 ? 0 : count() - 1) : flipPage(lit, by, count()));
      return;
    }
    if ((event.key === 'Enter' || event.key === ' ') && lit !== null) send(lit);
  };
  const onKeyUp = (event) => {
    if (mode !== 'held' || event.code !== held) return;
    stop(event);
    if (lit !== null && moved) { send(lit); return; }
    if (performance.now() - openedAt < TAP_MS) { mode = 'click'; wheel.classList.add('clicking'); return; } // (a tap: it stays open for a click)
    close();
  };
  const onMenu = (event) => event.preventDefault();
  const onBlur = () => close();
  const listen = [['pointermove', onMove, { capture: true, passive: true }], ['pointerdown', onDown, true], ['wheel', onScroll, { capture: true, passive: false }], ['keydown', onKey, true], ['keyup', onKeyUp, true], ['contextmenu', onMenu, true]];

  function close(sent = null) {
    if (wheelOpen !== close) return;
    wheelOpen = null;
    for (const [type, handler, options] of listen) document.removeEventListener(type, handler, options);
    window.removeEventListener('blur', onBlur);
    anchor?.setAttribute('aria-expanded', 'false');
    if (before instanceof HTMLElement && document.contains(before)) before.focus({ preventScroll: true });
    if (still) { wheel.remove(); return; }
    if (sent) { sent.group.classList.add('sent'); sent.label.classList.add('sent'); burst(wheel, sent); }
    wheel.classList.add(sent ? 'sending' : 'closing');
    setTimeout(() => wheel.remove(), sent ? 420 : 200);
  }

  draw();
  if (mode === 'click') wheel.classList.add('clicking');
  document.body.append(wheel);
  for (const [type, handler, options] of listen) document.addEventListener(type, handler, options);
  window.addEventListener('blur', onBlur);
  anchor?.setAttribute('aria-expanded', 'true');
  wheel.focus({ preventScroll: true });
  wheelOpen = close;
}
let lastPage = 0; // the page the wheel opens on: the one last used

function stop(event) { event.preventDefault(); event.stopPropagation(); }

// One slice as a path: a ring piece from angle a0 to a1 (radians, 0 at the top, clockwise), its sides kept GAP pixels in from the lines between slices, so each gap is even
// along its length; the stroke drawn over it (ROUND wide) rounds its corners and adds back half of that.
function slicePath(a0, a1) {
  const c = WHEEL_SIZE / 2;
  const inset = ROUND / 2;
  const outer = OUTER - inset;
  const inner = INNER + inset;
  const at = (radius, angle) => `${(c + Math.sin(angle) * radius).toFixed(2)} ${(c - Math.cos(angle) * radius).toFixed(2)}`;
  const o0 = a0 + Math.asin(GAP / outer), o1 = a1 - Math.asin(GAP / outer);
  const i0 = a0 + Math.asin(GAP / inner), i1 = a1 - Math.asin(GAP / inner);
  return `M ${at(outer, o0)} A ${outer} ${outer} 0 0 1 ${at(outer, o1)} L ${at(inner, i1)} A ${inner} ${inner} 0 0 0 ${at(inner, i0)} Z`;
}

// A few bubbles that float out of the slice sent, in the player's color (the wheel goes with them).
function burst(wheel, slice) {
  const box = slice.label.getBoundingClientRect();
  const layer = make('div', 'wheel-burst');
  layer.style.left = `${box.left + box.width / 2}px`;
  layer.style.top = `${box.top + box.height / 2}px`;
  const color = wheel.style.getPropertyValue('--wheel-color');
  if (color) layer.style.setProperty('--wheel-color', color);
  const out = Math.atan2(slice.dx, -slice.dy);
  for (let n = 0; n < 7; n++) {
    const angle = out + (n - 3) * 0.42;
    const far = 34 + (n % 3) * 14;
    const dot = make('i');
    dot.style.setProperty('--x', `${(Math.sin(angle) * far).toFixed(1)}px`);
    dot.style.setProperty('--y', `${(-Math.cos(angle) * far).toFixed(1)}px`);
    dot.style.setProperty('--s', String(0.6 + (n % 3) * 0.25));
    dot.style.animationDelay = `${n * 18}ms`;
    layer.append(dot);
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 700);
}

// A bubble next to `anchor` (a player's row or life; null puts it at the top of the window) with the player's name and the words, for BUBBLE_MS.
// A new one from the same player replaces theirs. It fades in and out only when the Effects switch is on and motion is not reduced.
const bubbles = new Map(); // uid -> the bubble shown
// Says another player's chat to a screen reader only (2026-12-08): the bubble is hidden from it, and the dice banner used before showed every chat a second time at the top.
let spoken = null;
export function speakChat(text) {
  if (!spoken) { spoken = make('p', 'sr-only chat-spoken'); spoken.setAttribute('aria-live', 'polite'); document.body.append(spoken); }
  // (a screen reader reads a live line only when its words change: the same chat twice in a row is emptied first, then written on the next frame)
  if (spoken.textContent !== text) { spoken.textContent = text; return; }
  spoken.textContent = '';
  requestAnimationFrame(() => { spoken.textContent = text; });
}

export function chatBubble(uid, anchor, { who, text, color = null }) {
  bubbles.get(uid)?.remove();
  const bubble = make('div', 'chat-bubble');
  bubble.setAttribute('aria-hidden', 'true'); // (the page says it for a screen reader)
  bubble.dataset.uid = uid;
  if (color) bubble.style.setProperty('--chat-color', color);
  bubble.append(make('span', 'chat-who', who), make('span', 'chat-text', text));
  const moving = effectsMoving();
  if (!moving) bubble.classList.add('still');
  document.body.append(bubble);
  const size = bubble.getBoundingClientRect();
  const box = anchor && anchor.getBoundingClientRect().width > 0 ? anchor.getBoundingClientRect() : null;
  if (!box) {
    bubble.style.left = `${(window.innerWidth - size.width) / 2}px`;
    bubble.style.top = '64px';
  } else {
    // beside it, on the side with room (the Players list is on the right, so usually its left), level with its middle
    const left = box.left - size.width - 10 >= 8 ? box.left - size.width - 10 : box.right + 10;
    bubble.classList.add(left < box.left ? 'from-right' : 'from-left');
    bubble.style.left = `${clamp(left, 8, window.innerWidth - size.width - 8)}px`;
    bubble.style.top = `${clamp(box.top + box.height / 2 - size.height / 2, 8, window.innerHeight - size.height - 8)}px`;
  }
  bubbles.set(uid, bubble);
  setTimeout(() => {
    if (bubbles.get(uid) === bubble) bubbles.delete(uid);
    if (!moving) { bubble.remove(); return; }
    bubble.classList.add('leaving');
    setTimeout(() => bubble.remove(), 260);
  }, BUBBLE_MS);
  return bubble;
}
