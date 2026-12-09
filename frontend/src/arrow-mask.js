// Arrows stay off the page's own controls (Kevin, 2026-12-09: "change all arrows to not overlap ui especially my hand"; log entry 484). Every arrow layer (target arrows,
// combat lanes, the stack window's arrows) sits under the windows and popups by its z-index (below 30), and the parts of the layout that share one stacking level with the
// table (the hand, the bars, the panels, the docks, the mana box, the zoom buttons) are cut out of it with an SVG mask, measured again every frame. A place an arrow ends
// at inside them (a player's row in the Players panel) is kept, so its head or ring still shows. A mask hides but still lets the pointer through to the arrow, so an arrow's
// right-click strip is dashed to skip the same places (hitDash): a press there reaches the card or button under it.
const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => { const element = document.createElementNS(NS, tag); for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, String(value)); return element; };

export const COVERS = ['#hand > .card', '.hand-lift-layer .card', '.hand-bar', '.hand-pill', '.opp-hand', '.game-bar', '.topbar', '.turn-piece.floating', '#life-area', '.hud-menu', '.actions-panel',
  '.mana-pool', '.plane-controls', '.side-panels', '.tool-dock', '.history-panel', '.players-panel', '.stack-window', '.rail-toggle', '#spotlight', '.seat-tools', '.emblem-row', '.seat-status'];
const SELECTOR = COVERS.join(', ');
// my hand hides an arrow even where a box is kept (a kept box is a target's place inside a panel; the hand is never seen through)
export const ALWAYS = ['#hand > .card', '.hand-lift-layer .card'];
const ALWAYS_SELECTOR = ALWAYS.join(', ');

// The boxes of the controls that show now, measured once a frame for every layer (the frame's time is the key).
let measured = { at: null, rects: [], key: '' };
export function coverRects(now) {
  if (measured.at === now && now !== undefined) return measured;
  const rects = [];
  for (const element of document.querySelectorAll(SELECTOR)) {
    if (element.closest('.target-arrows, .combat-lanes, .stack-arrows')) continue;
    if (element.checkVisibility && !element.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    const r = element.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    rects.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, always: element.matches(ALWAYS_SELECTOR) });
  }
  measured = { at: now, rects, key: rects.map((r) => `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}`).join(';') };
  return measured;
}
const boxPath = (rects) => rects.map((r) => `M ${Math.round(r.left)} ${Math.round(r.top)} H ${Math.round(r.right)} V ${Math.round(r.bottom)} H ${Math.round(r.left)} Z`).join(' ');

let count = 0;
// Makes the mask on an arrow layer (an <svg>): arrows go into the returned group. update(now, keep) cuts out the controls, keeps the boxes in keep ({ left, top, right, bottom },
// already grown by however much should show round them), and returns { rects: the cut boxes, keep, key } (for hitDash).
export function mountArrowMask(layer) {
  count += 1;
  const id = `arrow-mask-${count}`;
  const defs = svgEl('defs');
  const mask = svgEl('mask', { id, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: '100%', height: '100%' });
  const all = svgEl('rect', { x: 0, y: 0, width: '100%', height: '100%', fill: '#ffffff' });
  const cut = svgEl('path', { d: '', fill: '#000000' });
  const keep = svgEl('path', { d: '', fill: '#ffffff' });
  const hand = svgEl('path', { d: '', fill: '#000000' });
  mask.append(all, cut, keep, hand);
  defs.append(mask);
  const group = svgEl('g', { class: 'arrow-masked', mask: `url(#${id})` });
  layer.append(defs, group);
  let drawn = { cut: '', keep: '', hand: '' };
  return {
    group,
    update(now, keepRects = []) {
      const covers = coverRects(now);
      const cutD = boxPath(covers.rects);
      const keepD = boxPath(keepRects);
      const handD = boxPath(covers.rects.filter((r) => r.always));
      if (cutD !== drawn.cut) cut.setAttribute('d', cutD);
      if (keepD !== drawn.keep) keep.setAttribute('d', keepD);
      if (handD !== drawn.hand) hand.setAttribute('d', handD);
      drawn = { cut: cutD, keep: keepD, hand: handD };
      return { rects: covers.rects, keep: keepRects, key: `${covers.key}|${keepD}` };
    },
  };
}
// A box round an element, grown by pad pixels: for keep.
export const around = (element, pad = 0) => { if (!element?.isConnected) return null; const r = element.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? { left: r.left - pad, top: r.top - pad, right: r.right + pad, bottom: r.bottom + pad } : null; };

// The stroke-dasharray for an arrow's right-click strip (a <path> whose d is set): only from `from` to `till` pixels along it, and never over a cut box. Worked out again only when
// the path or the boxes change.
export function hitDash(pathEl, { from = 0, till = Infinity } = {}, covers = { rects: [], keep: [], key: '' }) {
  const d = pathEl.getAttribute('d') ?? '';
  const key = `${d}|${from}|${till}|${covers.key}`;
  if (pathEl.__dashKey === key) return pathEl.__dash;
  let total = 0;
  try { total = pathEl.getTotalLength(); } catch { total = 0; }
  const end = Math.min(total, till);
  const within = (p, r) => p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;
  const inside = (p) => covers.rects.some((r) => within(p, r) && (r.always || !(covers.keep ?? []).some((k) => within(p, k)))); // (hidden where a control covers it, unless kept; under my hand always)
  const parts = [0]; // dash 0, then gap, dash, gap, ... (every dash is a stretch the pointer may land on)
  let at = 0; let on = false; let mark = 0;
  const STEP = 3;
  for (let s = Math.max(0, from); s <= end; s += STEP) {
    const open = !inside(pathEl.getPointAtLength(s));
    if (open && !on) { parts.push(s - mark); mark = s; on = true; }
    else if (!open && on) { parts.push(s - mark); mark = s; on = false; }
    at = s;
  }
  if (on) { parts.push(Math.max(0, at - mark)); mark = at; }
  parts.push(100000); // (the list is always odd here, dash 0 then gap and dash pairs, so this closing gap makes it even and nothing repeats)
  const dash = parts.map((n) => Math.round(n * 10) / 10).join(' ');
  pathEl.__dashKey = key;
  pathEl.__dash = dash;
  return dash;
}
