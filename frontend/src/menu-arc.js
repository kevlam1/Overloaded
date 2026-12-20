// The arc menu of a card in a lesson or a puzzle (Kevin, 2026-12-19: design E2 of the card menu canvas, "lets update how ... this menu more modern"; then "reduce the
// height and reduce the distance of the arc to the side of the card, have a menu closing animation too"). Each line is a pill with an icon in its own colour, its icon
// on a dotted arc beside the card (places: shared/menu-arc.mjs). Opening: the dotted arc draws itself from its top end, then the lines slide down it into place, the
// lowest first so none passes another, each overshooting a little. Closing: the top line slides back up first, then the next, and the arc pulls back to its top end.
// src/card-menu.js builds the lines and keeps everything else a menu does (keys, picking, closing); this file draws the arc. Under prefers-reduced-motion, or with
// Effects off in Settings, the menu simply appears and fades. Every svg has its width, height and fill set on the element.
import { ARC, arcFits, arcLayout } from '../../shared/menu-arc.mjs';
import { EFFECTS_KEY, readEffects } from '../../shared/effects.mjs';
import { manaIcon } from './mana-icon.js';
import { makeSafeStore } from './safe-store.js';
import { fadeOut } from './fade.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const store = makeSafeStore();
const reduced = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
const moving = () => !reduced() && readEffects(store.get(EFFECTS_KEY)).on && typeof Element.prototype.animate === 'function';

// The times (ms). Opening is about 0.6 s for three lines; closing about 0.3 s.
const DRAW_MS = 240; // the dotted arc drawing itself
const FIRST_MS = 130; // the first (lowest) line leaves the top end
const NEXT_MS = 50; // each line after it
const SLIDE_MS = 400; // a line's slide down the arc
const SLIDE_EASE = 'cubic-bezier(.3,1.25,.5,1)'; // (overshoots a little and settles)
const BACK_MS = 200; // a line's slide back up when the menu closes
const BACK_NEXT_MS = 35;
const BACK_EASE = 'cubic-bezier(.5,0,.8,.4)';

// Whether these menu lines go on an arc: a few plain lines or lists, none with its own number box.
export const arcSuits = (items) => arcFits(items.length, document.documentElement.clientHeight) && items.every((item) => !item.number);

// The icons: simple drawings of our own (24 x 24, a line drawing unless `filled`), and the Mana tap symbol the tables use for Tap.
const GLYPHS = {
  attack: { d: ['M19 4.5 9.5 14', 'M5 4.5 14.5 14', 'M7.5 12l4 4', 'M16.5 12l-4 4', 'M9.5 14 5.5 18', 'M14.5 14l4 4'] },
  block: { d: ['M12 3.5 19 6v5.5c0 4.2-2.9 7.4-7 9-4.1-1.6-7-4.8-7-9V6z'] },
  equip: { d: ['M10 14l4-4', 'M8.6 11.4 6.8 13.2a3.4 3.4 0 0 0 4.8 4.8l1.8-1.8', 'M15.4 12.6l1.8-1.8a3.4 3.4 0 0 0-4.8-4.8l-1.8 1.8'] },
  details: { d: ['M12 3.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 1 0 0-17', 'M12 11v5', 'M12 7.8v.4'] },
  cast: { filled: true, d: ['M12 5.5c.6 3.9 2.6 5.9 6.5 6.5-3.9.6-5.9 2.6-6.5 6.5-.6-3.9-2.6-5.9-6.5-6.5 3.9-.6 5.9-2.6 6.5-6.5z'] },
  land: { filled: true, d: ['M3 18.5 9 9.5l3.6 5.2 2.4-3.2 6 7z'] },
  move: { d: ['M5 12h13', 'M13.5 7.5 18 12l-4.5 4.5'] },
  counter: { d: ['M12 3.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 1 0 0-17', 'M12 8.5v7', 'M8.5 12h7'] },
  copy: { d: ['M9 9h10v10H9z', 'M15 9V5H5v10h4'] },
  discard: { d: ['M5 7h14', 'M10 7V5h4v2', 'M7 7l1 12h8l1-12'] },
  sacrifice: { filled: true, d: ['M12 3.5c.4 3 4.5 4.9 4.5 9.5a4.5 4.5 0 0 1-9 0c0-2.2 1.2-3.6 2.4-4.6-.1 1.7.6 2.8 1.6 3.1-.2-2.8-.3-5.2.5-8z'] },
  ability: { filled: true, d: ['M13.5 3 5.5 13.5h6L10.5 21l8-10.5h-6z'] },
};
function glyph(name) {
  const box = document.createElement('span');
  box.className = 'arc-glyph';
  box.setAttribute('aria-hidden', 'true');
  if (name === 'tap') { const icon = manaIcon('tap'); if (icon) box.append(icon); return box; }
  const spec = GLYPHS[name] ?? GLYPHS.move;
  const svg = document.createElementNS(SVG_NS, 'svg');
  for (const [key, value] of [['width', '15'], ['height', '15'], ['viewBox', '0 0 24 24'], ['fill', spec.filled ? 'currentColor' : 'none'], ['aria-hidden', 'true']]) svg.setAttribute(key, value);
  for (const d of spec.d) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', spec.filled ? 'currentColor' : 'none');
    if (!spec.filled) { path.setAttribute('stroke', 'currentColor'); path.setAttribute('stroke-width', '2.2'); path.setAttribute('stroke-linecap', 'round'); path.setAttribute('stroke-linejoin', 'round'); }
    svg.append(path);
  }
  box.append(svg);
  return box;
}

// Puts a menu line on the arc: its icon in front of its words, its colour, and the two holders that turn it along the arc (the outer one turns round the circle's
// middle, the inner one turns back the other way, so the pill stays upright). Returns the outer holder, which goes into the menu in place of the line.
export function arcLine(button, item) {
  button.prepend(glyph(item.glyph));
  if (item.tone) button.style.setProperty('--tone', item.tone);
  const pivot = document.createElement('div');
  pivot.className = 'arc-pivot';
  const arm = document.createElement('div');
  arm.className = 'arc-arm';
  arm.append(button);
  pivot.append(arm);
  return pivot;
}

let maskCount = 0;
const rad = (angle) => `rotate(${angle.toFixed(4)}rad)`;

// Places the lines around `card` (an element) and plays the opening. Called once the menu is in the page, so the lines can be measured.
export function placeArc(menu, card) {
  const pivots = [...menu.querySelectorAll(':scope > .arc-pivot')];
  const box = card.getBoundingClientRect();
  const room = { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight };
  const layout = arcLayout({ card: box, widths: pivots.map((pivot) => pivot.querySelector('[role="menuitem"]').offsetWidth), room, arc: ARC });
  if (!layout) return null;
  menu.dataset.side = layout.side;
  menu.style.left = `${layout.cx}px`;
  menu.style.top = `${layout.cy}px`;

  // the dotted arc, shown through a mask that grows along it from its top end
  const id = `card-menu-arc-${++maskCount}`;
  const svg = document.createElementNS(SVG_NS, 'svg');
  for (const [key, value] of [['class', 'arc-line'], ['width', '1'], ['height', '1'], ['fill', 'none'], ['aria-hidden', 'true']]) svg.setAttribute(key, value);
  const reach = layout.radius + 20;
  const mask = document.createElementNS(SVG_NS, 'mask');
  for (const [key, value] of [['id', id], ['maskUnits', 'userSpaceOnUse'], ['x', String(-reach)], ['y', String(-reach)], ['width', String(2 * reach)], ['height', String(2 * reach)]]) mask.setAttribute(key, value);
  const reveal = document.createElementNS(SVG_NS, 'path');
  for (const [key, value] of [['d', layout.path], ['pathLength', '1'], ['stroke', '#ffffff'], ['stroke-width', '10'], ['stroke-dasharray', '1 1'], ['fill', 'none']]) reveal.setAttribute(key, value);
  mask.append(reveal);
  const dots = document.createElementNS(SVG_NS, 'path');
  for (const [key, value] of [['d', layout.path], ['stroke', 'currentColor'], ['stroke-width', '1.6'], ['stroke-dasharray', '3 6'], ['stroke-linecap', 'round'], ['fill', 'none'], ['mask', `url(#${id})`]]) dots.setAttribute(key, value);
  svg.append(mask, dots);
  menu.prepend(svg);

  pivots.forEach((pivot, index) => {
    const { angle } = layout.lines[index];
    pivot.style.transform = rad(angle);
    pivot.firstElementChild.style.left = `${layout.radius}px`;
    pivot.firstElementChild.style.transform = rad(-angle);
  });
  menu.arc = { layout, pivots, reveal };
  if (!moving()) return layout;

  reveal.animate([{ strokeDashoffset: '1px' }, { strokeDashoffset: '0px' }], { duration: DRAW_MS, easing: 'cubic-bezier(.35,.1,.25,1)', fill: 'backwards' });
  pivots.forEach((pivot, index) => {
    const { angle } = layout.lines[index];
    const delay = FIRST_MS + (pivots.length - 1 - index) * NEXT_MS; // the lowest line first, so none passes another
    const timing = { duration: SLIDE_MS, delay, easing: SLIDE_EASE, fill: 'backwards' };
    pivot.animate([{ transform: rad(layout.start) }, { transform: rad(angle) }], timing);
    pivot.firstElementChild.animate([{ transform: rad(-layout.start) }, { transform: rad(-angle) }], timing);
    pivot.querySelector('[role="menuitem"]').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, delay, fill: 'backwards' });
  });
  return layout;
}

// Closes an arc menu: the lines slide back up the arc, the top one first, and the arc pulls back to its top end; then the menu is gone. As fadeOut (src/fade.js), it
// stops taking the pointer and keys at once and loses its ids and roles, so a menu opened meanwhile is the only one that answers. Without motion it simply fades.
export function arcOut(menu) {
  const parts = menu.arc;
  if (!parts || !moving() || window.__overloadedNoFade) { fadeOut(menu); return; }
  menu.inert = true;
  menu.style.pointerEvents = 'none';
  menu.removeAttribute('id');
  for (const node of [menu, ...menu.querySelectorAll('[role]')]) node.removeAttribute('role');
  const { layout, pivots, reveal } = parts;
  // an opening still under way stops where it is, and the closing starts from there
  for (const element of [reveal, ...pivots, ...pivots.map((pivot) => pivot.firstElementChild), ...menu.querySelectorAll('.card-menu-item')]) {
    for (const animation of element.getAnimations()) { try { animation.commitStyles(); } catch { /* (an element no longer drawn) */ } animation.cancel(); }
  }
  const done = [];
  pivots.forEach((pivot, index) => {
    const arm = pivot.firstElementChild;
    const line = arm.firstElementChild;
    const timing = { duration: BACK_MS, delay: index * BACK_NEXT_MS, easing: BACK_EASE, fill: 'forwards' };
    done.push(pivot.animate([{ transform: pivot.style.transform }, { transform: rad(layout.start) }], timing).finished);
    arm.animate([{ transform: arm.style.transform }, { transform: rad(-layout.start) }], timing);
    line.animate([{ opacity: Number(line.style.opacity || 1) }, { opacity: Number(line.style.opacity || 1), offset: 0.4 }, { opacity: 0 }], timing);
  });
  done.push(reveal.animate([{ strokeDashoffset: reveal.style.strokeDashoffset || '0px' }, { strokeDashoffset: '1px' }], { duration: BACK_MS, delay: (pivots.length - 1) * BACK_NEXT_MS + 80, easing: 'ease-in', fill: 'forwards' }).finished);
  const remove = () => menu.remove();
  Promise.all(done).then(remove, remove);
  setTimeout(remove, 1200); // (whatever happens to the animations)
}
