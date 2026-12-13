// Target arrows on the table (List 9, log entry 428; the logic and the stored shape are in shared/target-arrows.mjs). One SVG layer over the page, drawn again every animation frame
// while there is an arrow or one is being aimed, so an arrow follows its cards when they move, the camera pans or a panel scrolls. Each arrow is its maker's colour; a Block arrow is
// dashed. While aiming, the life pills and the Players rows glow (body.target-aiming) and the thing under the pointer is outlined; a click on a card or a player ends it, Escape or a
// right click cancels. A right click on one of your own arrows offers Remove.
// mountTargetArrows({ arrows, cardEl, playerEl, colorOf, targetAt, onAim, onRemove, me }):
//   arrows()            [{ owner, slot, f, t, k }] for every player, as stored;
//   cardEl(owner, uid)  the element of a card on the table, or null;
//   playerEl(owner)     the element that stands for a player (their life pill on the table, else their Players row), or null;
//   colorOf(owner)      a CSS colour;
//   targetAt(element)   { owner, card? } for the thing under the pointer, or null;
//   onAim({ from, target, kind })  an arrow was aimed; onRemove(slot)  one of mine is to go; me()  my uid.
// Since 2026-12-06 each arrow is a ribbon (shared ribbonPath): thin at the card, wide before a large head, with chevrons (Choose Target) or plates (Block Target) that flow
// toward the target at FLOW pixels a second; still when the system asks for reduced motion. Since 2026-12-09 (log entry 483) Choose Target is a dotted line ending in a
// crosshair ring that turns slowly, and both kinds are sized from the card they come from (cardScale), so zooming out thins them. .target-arrow-line stays as the invisible centre curve (the live checks read it).
import { ribbonPath, readTarget, cardScale } from '../../shared/target-arrows.mjs';
import { mountArrowMask, around, hitDash } from './arrow-mask.js';

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => { const element = document.createElementNS(NS, tag); for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, String(value)); return element; };
const FLOW = 38;
const still = window.matchMedia('(prefers-reduced-motion: reduce)');

// tidy: see shared/target-arrows.mjs ribbonPath (the tutorial passes it; the tables don't).
export function mountTargetArrows({ arrows, cardEl, playerEl, colorOf, targetAt, onAim, onRemove, onMenu = null, me, tidy = false }) {
  const layer = svgEl('svg', { class: 'target-arrows', width: window.innerWidth, height: window.innerHeight, fill: 'none', 'aria-hidden': 'true' });
  document.body.append(layer);
  const mask = mountArrowMask(layer); // (log entry 484: the arrows go under the hand, the bars and the panels; src/arrow-mask.js)
  const content = mask.group;
  window.addEventListener('resize', () => { layer.setAttribute('width', String(window.innerWidth)); layer.setAttribute('height', String(window.innerHeight)); });
  const drawn = new Map(); // owner/slot -> { g, line, head, hit }
  let draft = null; // { from, kind, x, y, line, head, onEnd }
  let marked = null;
  let frameId = 0;
  let lit = new Set(); // (tidy: the players an arrow points at, their pill lit in the arrow's colour)

  // a card being dragged is hidden and a copy of it follows the pointer: the arrow's end that is on that card follows the copy (Kevin, 2026-12-06: "moving a card with an arrow should
  // have whatever relevant end or start of the arrow to move with it"). Your own card's copy is .drag-ghost (src/board-drag.js), another player's .plane-ghost (src/plane-drag.js).
  const carriedCopy = (element) => (element?.classList.contains('dragging') ? document.querySelector('.drag-ghost') : element?.classList.contains('plane-lifted') ? document.querySelector('.plane-ghost') : null);
  const boxOf = (element) => { const shown = carriedCopy(element) ?? element; if (!shown?.isConnected) return null; const r = shown.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? r : null; };
  // an arrow at a card points at the middle of the card (Kevin, 2026-12-06: "should point to the center of target card"); at a player it stops at the edge of their pill or row
  const endOf = (t) => { const target = readTarget(t); if (!target) return null; if (!target.card) return boxOf(playerEl(target.owner)); const box = boxOf(cardEl(target.owner, target.card)); return box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null; };
  function place(parts, path, covers) {
    parts.g.classList.toggle('arrow-gone', !path);
    if (!path) return;
    parts.line.setAttribute('d', path.line);
    parts.hit?.setAttribute('d', path.line);
    if (parts.hit) parts.hit.setAttribute('stroke-dasharray', hitDash(parts.hit, { from: path.hit.skip, till: path.hit.skip + path.hit.length }, covers)); // (only between the two cards, and never over the hand or a panel: a press there reaches what is under it)
    parts.body.setAttribute('d', path.body);
    parts.marks.setAttribute('d', path.marks);
    parts.origin.setAttribute('cx', String(path.origin.x)); parts.origin.setAttribute('cy', String(path.origin.y)); parts.origin.setAttribute('r', String(path.origin.r));
  }
  function frame(now) {
    frameId = 0;
    const phase = still.matches ? 0 : (now / 1000) * FLOW;
    const list = arrows();
    // what shows through the cut-out controls: a player an arrow points at (their row in the Players panel), and while aiming the thing under the pointer and the ring at it
    const keep = list.map((arrow) => { const target = readTarget(arrow.t); return target && !target.card ? around(playerEl(target.owner), 24) : null; }).filter(Boolean);
    if (draft) keep.push({ left: draft.x - 26, top: draft.y - 26, right: draft.x + 26, bottom: draft.y + 26 }, ...[around(marked, 24)].filter(Boolean));
    const covers = mask.update(now, keep);
    if (tidy) {
      const next = new Map(list.map((arrow) => { const target = readTarget(arrow.t); return target && !target.card ? [playerEl(target.owner), colorOf(arrow.owner)] : null; }).filter((pair) => pair?.[0]));
      for (const element of lit) if (!next.has(element)) element.classList.remove('arrow-targeted');
      for (const [element, color] of next) { element.classList.add('arrow-targeted'); element.style.setProperty('--target-color', color); }
      lit = new Set(next.keys());
    }
    for (const arrow of list) {
      const parts = drawn.get(`${arrow.owner}/${arrow.slot}`);
      if (parts) { const from = boxOf(cardEl(arrow.owner, arrow.f)); const target = readTarget(arrow.t); place(parts, ribbonPath(from, endOf(arrow.t), { kind: arrow.k, phase, size: cardScale(from), endBox: target?.card ? boxOf(cardEl(target.owner, target.card)) : null, tidy }), covers); }
    }
    if (draft) { const from = boxOf(cardEl(me(), draft.from)); place(draft, ribbonPath(from, { x: draft.x, y: draft.y }, { kind: draft.kind, phase, size: cardScale(from), tidy }), covers); }
    if (list.length || draft) frameId = requestAnimationFrame(frame);
  }
  const schedule = () => { if (!frameId) frameId = requestAnimationFrame(frame); };
  function parts(color, kind, removable) {
    const g = svgEl('g', { class: `target-arrow${kind === 'b' ? ' target-block' : ''}` });
    g.style.color = color;
    const line = svgEl('path', { class: 'target-arrow-line', fill: 'none', stroke: 'none' });
    const origin = svgEl('circle', { class: 'target-arrow-origin', fill: 'currentColor' });
    const body = svgEl('path', { class: 'target-arrow-body', fill: 'currentColor' });
    const marks = svgEl('path', { class: 'target-arrow-marks', fill: '#ffffff' });
    const hit = removable ? svgEl('path', { class: 'target-arrow-hit', fill: 'none' }) : null;
    g.append(line, origin, body, marks, ...(hit ? [hit] : []));
    return { g, line, origin, body, marks, hit };
  }
  // a short flash on the target of a new arrow, in its maker's colour (2026-12-06, log entry 441); none in the first 2 seconds, so the arrows already stored when the page
  // opens (they come in after the first, empty drawing) do not all flash
  const quietUntil = performance.now() + 2000;
  function flash(arrow) {
    const target = readTarget(arrow.t);
    const element = target && (target.card ? cardEl(target.owner, target.card) : playerEl(target.owner));
    if (!element) return;
    element.style.setProperty('--landed-color', colorOf(arrow.owner));
    element.classList.remove('target-landed');
    void element.offsetWidth; // (restarts the flash when two arrows land on it one after the other)
    element.classList.add('target-landed');
    setTimeout(() => { element.classList.remove('target-landed'); element.style.removeProperty('--landed-color'); }, 700);
  }
  // Draws the arrows as they are stored now (called by the page when anyone's arrows change).
  function sync() {
    const list = arrows();
    const wanted = new Map(list.map((arrow) => [`${arrow.owner}/${arrow.slot}`, arrow]));
    for (const [key, entry] of drawn) if (!wanted.has(key) || entry.sig !== `${wanted.get(key).f}|${wanted.get(key).t}|${wanted.get(key).k}|${colorOf(wanted.get(key).owner)}`) { entry.g.remove(); drawn.delete(key); }
    for (const [key, arrow] of wanted) {
      if (drawn.has(key)) continue;
      if (performance.now() > quietUntil) flash(arrow);
      const mine = arrow.owner === me();
      const entry = { ...parts(colorOf(arrow.owner), arrow.k, mine), sig: `${arrow.f}|${arrow.t}|${arrow.k}|${colorOf(arrow.owner)}` };
      entry.g.dataset.owner = arrow.owner; entry.g.dataset.slot = arrow.slot; entry.g.dataset.kind = arrow.k;
      if (entry.hit) entry.hit.addEventListener('contextmenu', (event) => { event.preventDefault(); event.stopPropagation(); onMenu?.(arrow.slot, event); });
      content.insertBefore(entry.g, draft?.g ?? null);
      drawn.set(key, entry);
    }
    schedule();
  }

  const mark = (element) => { if (marked === element) return; marked?.classList.remove('target-hover'); marked = element; marked?.classList.add('target-hover'); };
  function under(x, y) {
    for (const element of document.elementsFromPoint(x, y)) {
      if (element.closest?.('.target-arrows')) continue;
      const found = targetAt(element);
      if (found) return found;
    }
    return null;
  }
  function stop() {
    if (!draft) return;
    const ended = draft;
    draft = null;
    ended.g.remove();
    mark(null);
    document.body.classList.remove('target-aiming');
    for (const [type, handler] of ended.handlers) window.removeEventListener(type, handler, true);
  }
  // Starts aiming from one of my cards (kind 't' or 'b'), from the pointer at (x, y).
  function start(from, kind, x, y) {
    stop();
    const built = parts(colorOf(me()), kind, false);
    built.g.classList.add('target-draft');
    content.append(built.g);
    const mine = { ...built, from, kind, x, y, handlers: [] };
    draft = mine;
    document.body.classList.add('target-aiming');
    const move = (event) => { if (draft !== mine) return; mine.x = event.clientX; mine.y = event.clientY; mark(under(event.clientX, event.clientY)?.element ?? null); schedule(); };
    const down = (event) => {
      if (draft !== mine) return;
      event.preventDefault(); event.stopImmediatePropagation();
      if (event.button !== 0) { stop(); return; } // (a right click cancels)
      const found = under(event.clientX, event.clientY);
      stop();
      // the mouseup and click of this press must not also act on the table (a tap, a pick): eaten once, for a moment
      const eat = (later) => { later.preventDefault(); later.stopImmediatePropagation(); };
      for (const type of ['pointerup', 'mouseup', 'click', 'dblclick', 'contextmenu']) window.addEventListener(type, eat, { capture: true, once: true });
      const uneat = () => { for (const type of ['pointerup', 'mouseup', 'click', 'dblclick', 'contextmenu']) window.removeEventListener(type, eat, true); };
      setTimeout(uneat, 500);
      // ...and no longer once a new press starts: when the aim redraws what was pressed (a spell on the stack, Counterspell), that press's click never comes, and a click on
      // Resolve right after was eaten in its place (Kevin's tutorial, 2026-12-12). (Added during this press: it does not hear this one.)
      window.addEventListener('pointerdown', uneat, { capture: true, once: true });
      if (found) onAim({ from, kind, target: found.target });
    };
    const swallow = (event) => { if (draft === mine) { event.preventDefault(); event.stopImmediatePropagation(); } };
    const key = (event) => { if (draft === mine && event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); stop(); } };
    mine.handlers = [['pointermove', move], ['pointerdown', down], ['mousedown', swallow], ['contextmenu', swallow], ['keydown', key]];
    for (const [type, handler] of mine.handlers) window.addEventListener(type, handler, true); // (on the window: it hears a press before the card drag and the camera, which listen on the document)
    schedule();
  }
  return { sync, start, stop, aiming: () => Boolean(draft) };
}
