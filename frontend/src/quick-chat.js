// Quick chat on the live table (Kevin, 2026-12-08): the chat wheel (2026-12-17), opened by holding its key (B by default) or from the speech button by your life, and the
// bubble shown next to a player for a few seconds when they say one. The presets, and which says show: shared/quick-chat.mjs. The page writes and reads them (pages/table/table.js).
import { WHEEL_PAGES, BUBBLE_MS, wheelSlice, flipPage, wheelCentre } from '../../shared/quick-chat.mjs';
import { effectsMoving } from './vfx.js';
import { makeSafeStore } from './safe-store.js';

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
const clamp = (value, low, high) => Math.max(low, Math.min(value, high));

// The chat wheel (Kevin, 2026-12-17: "players can hold b and wherever the user's cursor is, a wheel ... pops out from the center of the pointer. users can swipe their cursor
// to one of the sections and it does the quick chat. should be well animated and bubbly"; three pages of eight since the same day). It replaced the preset window of 2026-12-08.
// Held (the key, B by default): it opens at the pointer, the pointer's direction lights a slice, and letting go of the key sends it (in the middle: nothing). A quick tap of
// the key, or the speech button, leaves it open: a click on a slice sends it. The mouse wheel, a click on the middle, or Page Up / Page Down flip through Chat #1, Chat #2 and Game;
// the arrow keys go round and Enter sends; Escape, a right click or a click outside closes it. Where the pointer points, the pages and the window edges: shared/quick-chat.mjs.
// Two sizes (Kevin, 2026-12-17: "make it 50% smaller but allow the option to make it 100% in settings which is what we have today"; he chose half the area, so the
// words still fit): small by default, large with Settings' "Large chat wheel". Per size: the drawing's width (room for the lit slice's step outward), the slices' outer and
// inner radius, the middle button's, the pixels around the middle where no slice is picked, the gap between slices, the corners' roundness, and the words' size and width.
// Eight slices of a tight ring (2026-12-17: "too much space in each section, needs better fitting of text too"); scripts/check-chat-wheel-ui.mjs checks that every word lies
// inside its slice, at both sizes, on every page.
const SIZES = {
  small: { box: 256, outer: 118, inner: 60, hub: 44, dead: 30, gap: 5, round: 8, font: 11, width: 66 },
  large: { box: 360, outer: 166, inner: 86, hub: 62, dead: 40, gap: 7, round: 10, font: 15, width: 90 },
};
const store = makeSafeStore();
export const WHEEL_LARGE_KEY = 'overloaded.chatWheelLarge'; // 'on': the large wheel
const wheelSize = () => SIZES[store.get(WHEEL_LARGE_KEY) === 'on' ? 'large' : 'small'];
const TAP_MS = 300; // a key let go sooner than this, with no slice lit, leaves the wheel open for a click
const FLIP_MS = 220; // one page flip per this long, for a mouse wheel that sends many steps at once
const SVG = 'http://www.w3.org/2000/svg';
const LIT_GROW = 0.05; // how much the lit slice, and its words with it, grow (styles/overlays.css: scale(1.05) on both)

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
  const size = wheelSize();
  const centre = wheelCentre(opener, size.box / 2, window.innerWidth, window.innerHeight);

  const wheel = make('div', `chat-wheel${still ? ' still' : ''}`);
  wheel.setAttribute('role', 'menu');
  wheel.setAttribute('aria-label', 'Quick chat');
  wheel.tabIndex = -1;
  wheel.style.left = `${centre.x - size.box / 2}px`;
  wheel.style.top = `${centre.y - size.box / 2}px`;
  for (const [name, value] of [['--wheel-box', size.box], ['--wheel-ring', size.outer], ['--wheel-hub', size.hub], ['--wheel-font', size.font], ['--wheel-label', size.width]]) wheel.style.setProperty(name, `${value}px`);
  wheel.dataset.size = size === SIZES.large ? 'large' : 'small';
  if (color) wheel.style.setProperty('--wheel-color', color);
  const svg = document.createElementNS(SVG, 'svg');
  for (const [name, value] of [['width', size.box], ['height', size.box], ['viewBox', `0 0 ${size.box} ${size.box}`], ['fill', 'none'], ['aria-hidden', 'true']]) svg.setAttribute(name, String(value));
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
      path.setAttribute('d', slicePath(size, mid - step / 2, mid + step / 2));
      path.setAttribute('fill', '#1d2029');
      path.setAttribute('stroke', '#1d2029');
      path.setAttribute('stroke-width', String(size.round));
      path.setAttribute('stroke-linejoin', 'round');
      group.append(path);
      svg.append(group);
      const label = make('span', 'wheel-label', preset.text);
      label.id = `wheel-${preset.id}`;
      label.setAttribute('role', 'menuitem');
      label.dataset.chat = preset.id;
      label.style.setProperty('--i', String(n));
      const at = (size.outer + size.inner) / 2;
      label.style.left = `${size.box / 2 + Math.sin(mid) * at}px`;
      label.style.top = `${size.box / 2 - Math.cos(mid) * at}px`;
      labels.append(label);
      const out = size === SIZES.large ? 9 : 6; // (the lit slice's step outward)
      // the words move and grow exactly as their slice does (2026-12-18, Kevin: text spilled out of a lit slice): the slice steps out and grows by LIT_GROW from the
      // wheel's middle, which carries the words' middle out by LIT_GROW of its distance too; then the words grow by the same LIT_GROW about their own middle
      slices.push({ group, label, dx: Math.sin(mid) * out, dy: -Math.cos(mid) * out, lx: Math.sin(mid) * (out + LIT_GROW * at), ly: -Math.cos(mid) * (out + LIT_GROW * at) });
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
      slice.label.style.setProperty('--dx', `${on ? slice.lx : 0}px`);
      slice.label.style.setProperty('--dy', `${on ? slice.ly : 0}px`);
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
    light(wheelSlice(x - centre.x, y - centre.y, count(), size.dead));
  }
  const inside = (x, y) => Math.hypot(x - centre.x, y - centre.y) <= size.outer + 6;
  const onHub = (x, y) => Math.hypot(x - centre.x, y - centre.y) <= size.hub;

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
    if (sent) { sent.group.classList.add('sent'); sent.label.classList.add('sent'); } // (no bubbles: Kevin, 2026-12-17, "we dont need any actual bubbles")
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

// One slice as a path: a ring piece from angle a0 to a1 (radians, 0 at the top, clockwise), its sides kept `gap` pixels in from the lines between slices, so each gap is even
// along its length; the stroke drawn over it (`round` wide) rounds its corners and adds back half of that.
function slicePath({ box, outer: ringOut, inner: ringIn, gap, round }, a0, a1) {
  const c = box / 2;
  const outer = ringOut - round / 2;
  const inner = ringIn + round / 2;
  const at = (radius, angle) => `${(c + Math.sin(angle) * radius).toFixed(2)} ${(c - Math.cos(angle) * radius).toFixed(2)}`;
  const o0 = a0 + Math.asin(gap / outer), o1 = a1 - Math.asin(gap / outer);
  const i0 = a0 + Math.asin(gap / inner), i1 = a1 - Math.asin(gap / inner);
  return `M ${at(outer, o0)} A ${outer} ${outer} 0 0 1 ${at(outer, o1)} L ${at(inner, i1)} A ${inner} ${inner} 0 0 0 ${at(inner, i0)} Z`;
}

// Settings' switch for the large wheel (today's size before 2026-12-17), off by default; the next wheel opened uses it.
export function mountChatWheelSetting(host) {
  if (!host) return;
  const label = make('label', 'chat-wheel-setting');
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = 'chat-wheel-large';
  box.checked = store.get(WHEEL_LARGE_KEY) === 'on';
  box.addEventListener('change', () => store.set(WHEEL_LARGE_KEY, box.checked ? 'on' : 'off'));
  label.append(box, ' Large chat wheel');
  host.append(label);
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
