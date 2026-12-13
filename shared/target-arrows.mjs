// Target arrows on the table (List 9; Kevin, 2026-12-05, log entry 428: "Players can right click a card and "Choose Target", an arrow would come out of it and follow your cursor.
// The health pills on the table would glow but cards can also be targets too. "Block Target" would exist too and arrow color would correspond to their player color, option to clear
// your arrows when they're out or next turn clears them."). Each player keeps their own arrows in their public branch, public/{uid}/ar = { a0: { f, t, k }, ... }:
//   f  the card the arrow comes from, one of its maker's own cards ('c12');
//   t  what it points at: a player ('uid') or a card of a player ('uid:c5');
//   k  't' for Choose Target, 'b' for Block Target.
// Plain logic with no browser code (scripts/test-target-arrows.mjs); src/target-arrows.js draws them, the table page stores them.
import { ribbonOf, alongPoints, RIBBON } from './ribbon.mjs';

export const MAX_ARROWS = 12;
export const ARROW_KINDS = { t: 'Target', b: 'Block' };
const CARD = /^c[1-9][0-9]{0,5}$/;
const TARGET = /^[A-Za-z0-9]{1,128}(:c[1-9][0-9]{0,5})?$/;
const SLOT = /^a([0-9]|1[01])$/;

export const targetKey = (target) => (target?.card ? `${target.owner}:${target.card}` : String(target?.owner ?? ''));
export function readTarget(text) {
  if (typeof text !== 'string' || !TARGET.test(text)) return null;
  const [owner, card = null] = text.split(':');
  return card ? { owner, card } : { owner };
}
// The arrows stored for a player, cleaned: a list of { slot, f, t, k } in slot order; anything that is not exactly an arrow is dropped (another browser wrote it).
export function readArrows(stored) {
  if (!stored || typeof stored !== 'object') return [];
  return Object.entries(stored)
    .filter(([slot, arrow]) => SLOT.test(slot) && arrow && typeof arrow === 'object' && CARD.test(arrow.f) && readTarget(arrow.t) && Object.hasOwn(ARROW_KINDS, arrow.k) && Object.keys(arrow).length === 3)
    .map(([slot, arrow]) => ({ slot, f: arrow.f, t: arrow.t, k: arrow.k }))
    .sort((a, b) => Number(a.slot.slice(1)) - Number(b.slot.slice(1)));
}
// The arrow to add, me being its maker: { slot, value } for public/{me}/ar/{slot}, or { error } with a few words. The same arrow twice is refused, a card can't aim at itself,
// and with every slot used a new one is refused rather than an old one dropped (only the player clears them, or the next turn).
export function addArrow(arrows, { from, target, kind, me }) {
  if (!CARD.test(String(from))) return { error: 'Pick one of your cards.' };
  const t = targetKey(target);
  if (!readTarget(t)) return { error: 'That is not something to aim at.' };
  if (!Object.hasOwn(ARROW_KINDS, kind)) return { error: 'An arrow is Target or Block.' };
  if (target.card === from && target.owner === me) return { error: 'A card can’t aim at itself.' };
  if (arrows.some((arrow) => arrow.f === from && arrow.t === t && arrow.k === kind)) return { error: 'That arrow is already there.' };
  const used = new Set(arrows.map((arrow) => arrow.slot));
  const free = Array.from({ length: MAX_ARROWS }, (_, n) => `a${n}`).find((slot) => !used.has(slot));
  if (!free) return { error: `${MAX_ARROWS} arrows at most. Clear some first.` };
  return { slot: free, value: { f: from, t, k: kind } };
}
// The arrows to remove when their cards are gone: an arrow whose card left my battlefield (the maker's own page checks; a target that left is just not drawn).
export const arrowsFrom = (arrows, uid) => arrows.filter((arrow) => arrow.f === uid).map((arrow) => arrow.slot);

// The path of an arrow on screen from the middle of one box to the middle (or the edge) of another: a gentle curve bowing to one side, so two arrows between the same
// two things don't sit on each other. Returns { d, end, angle } (d the text of an SVG path, angle the direction at the end, in degrees), or null.
const mid = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
const isBox = (r) => r && [r.left, r.top, r.width, r.height].every(Number.isFinite) && r.width >= 0 && r.height >= 0;
export function curvePath(fromBox, to, bend = 0.18) {
  const curve = curveOf(fromBox, to, bend);
  if (!curve) return null;
  const { a, c: control, b } = curve;
  const r = (n) => Math.round(n * 10) / 10;
  const angle = Math.atan2(b.y - control.y, b.x - control.x) * 180 / Math.PI;
  return { d: `M ${r(a.x)} ${r(a.y)} Q ${r(control.x)} ${r(control.y)} ${r(b.x)} ${r(b.y)}`, end: { x: r(b.x), y: r(b.y) }, angle: Math.round(angle * 10) / 10 };
}

// The ribbon drawn for an arrow (Kevin, 2026-12-06: "much better than thin weak arrows, but something more curved, thicker almost ribbon like and animated"): the same curve,
// bent a little more, drawn by shared/ribbon.mjs. Choose Target is one solid ribbon with chevrons; Block Target is the ribbon cut into plates (it was dashed before).
// phase is how far the marks have moved, in pixels (0 = still). Returns { line, body, marks, origin } (line the centre curve), or null.
export { RIBBON };
// size scales the ribbon (a combat lane is a wide one, src/combat-lanes.js).
// Since 2026-12-09 (Kevin: "make targeting arrow different" from the attack arrow, log entry 483) Choose Target is no ribbon: a line of dots flowing toward a crosshair ring on
// the target (DOTS; the ring turns slowly with the phase); Block Target keeps its plates. kind 'solid' still gives the old ribbon with chevrons.
// Block Target's plates, slimmer than the old ribbon (Kevin, 2026-12-08: "the arrows seem far too thick"); 2026-12-09, log entry 483.
export const BLOCK = { tail: 4, neck: 12, headLength: 26, headWidth: 30, plate: 13, plateGap: 5 };
export const DOTS = { dot: 3, gap: 12, start: 9, ring: 14, ringWidth: 3, tickIn: 7, tickOut: 5, tickWidth: 2.6, centre: 2, turn: 1.2 };
// The size an arrow is drawn at for the card it comes from (the same as an attack arrow, shared/combat.mjs): a card 120 pixels wide is 1, zooming out thins the arrow with the card.
export const cardScale = (box) => (isBox(box) ? Math.min(1.1, Math.max(0.35, box.width / 120)) : 1);
// hit: the stretch of the line a right click can land on, { skip, length } in pixels along it: outside the card it comes from and outside endBox (the target card's box when
// it points at a card's middle), so a press on either card's middle still picks up the card (2026-12-09: the whole line was the hit, and covered both middles).
// tidy (the tutorial, Kevin 2026-12-12: "targeting arrow needs to be fixed still", on a dotted arc from the middle of a floating spell's art across the whole table to a crosshair
// on the word "Opponent"): the line starts at the card's edge and bows at most TIDY_BOW pixels however far it goes. At a player the ring sits on the middle of their pill
// (Kevin, 2026-12-13: "i'd rather it center on the center of the pill with the pill being highlighted"; for a day it sat just outside the pill).
// Off by default: the tables draw as before.
export const TIDY_BOW = 48;
export function ribbonPath(fromBox, to, { kind = 't', phase = 0, bend = 0.22, size = 1, endBox = null, tidy = false } = {}) {
  const curve = curveOf(fromBox, to, bend, tidy);
  if (!curve) return null;
  const { a, c, b } = curve;
  const points = Array.from({ length: 49 }, (_, i) => { const t = i / 48; const v = 1 - t; return { x: v * v * a.x + 2 * v * t * c.x + t * t * b.x, y: v * v * a.y + 2 * v * t * c.y + t * t * b.y }; });
  const line = `M ${r1(a.x)} ${r1(a.y)} Q ${r1(c.x)} ${r1(c.y)} ${r1(b.x)} ${r1(b.y)}`;
  const hit = hitOf(points, fromBox, isBox(endBox) ? endBox : null);
  if (kind === 't') { const dots = dotsOf(points, isBox(to) ? mid(to) : b, { phase, size, line }); return dots && { ...dots, hit }; }
  const ribbon = ribbonOf(points, { kind: kind === 'b' ? 'plates' : 'solid', phase, size, dims: kind === 'b' ? BLOCK : null });
  return ribbon && { line, hit, ...ribbon };
}

function hitOf(points, fromBox, endBox) {
  const route = alongPoints(points);
  if (!route) return { skip: 0, length: 0 };
  const inside = (p, r) => r && p.x > r.left - 2 && p.x < r.left + r.width + 2 && p.y > r.top - 2 && p.y < r.top + r.height + 2;
  let skip = 0; while (skip < route.total && inside(route.at(skip).p, fromBox)) skip += 2;
  let till = route.total; while (till > skip && inside(route.at(till).p, endBox)) till -= 2;
  return { skip: r1(skip), length: r1(Math.max(0, till - skip)) };
}

// The dotted line and the crosshair ring (centred on the target's middle, or the pointer). body: the dots and the ring in one path (each circle a closed shape, the ring's
// hole drawn the other way round so it stays empty); marks: the white dot in the ring's middle.
const r1 = (n) => Math.round(n * 10) / 10;
const circle = (p, r, sweep = 0) => `M ${r1(p.x - r)} ${r1(p.y)} a ${r1(r)} ${r1(r)} 0 1 ${sweep} ${r1(2 * r)} 0 a ${r1(r)} ${r1(r)} 0 1 ${sweep} ${r1(-2 * r)} 0 Z`;
function dotsOf(points, centre, { phase, size, line }) {
  const route = alongPoints(points);
  if (!route || route.total < 1) return null;
  const k = size;
  const rk = 0.4 + 0.6 * k; // (the ring shrinks less than the line: zoomed far out it stays big enough to read)
  const [dot, gap, start] = [DOTS.dot, DOTS.gap, DOTS.start].map((n) => n * rk); // (the dots too: zoomed far out, smaller ones were too faint to see)
  const [ring, ringWidth] = [DOTS.ring, DOTS.ringWidth].map((n) => n * rk);
  const shapes = [];
  // dots from just past the card's middle to just outside the ring, moving toward the target with the phase
  for (let s = start + (phase % gap); s <= route.total; s += gap) {
    const { p } = route.at(s);
    if (Math.hypot(p.x - centre.x, p.y - centre.y) < ring + ringWidth + dot) continue;
    shapes.push(circle(p, dot));
  }
  shapes.push(circle(centre, ring + ringWidth / 2), circle(centre, ring - ringWidth / 2, 1));
  const turn = (phase * DOTS.turn * Math.PI) / 180;
  for (let q = 0; q < 4; q += 1) {
    const angle = turn + (q * Math.PI) / 2;
    const u = { x: Math.cos(angle), y: Math.sin(angle) }; const n = { x: -u.y, y: u.x };
    const w = (DOTS.tickWidth * rk) / 2;
    const corner = (r, side) => ({ x: centre.x + u.x * r + n.x * w * side, y: centre.y + u.y * r + n.y * w * side });
    const inner = ring - DOTS.tickIn * rk; const outer = ring + DOTS.tickOut * rk;
    shapes.push(`M ${[corner(inner, 1), corner(outer, 1), corner(outer, -1), corner(inner, -1)].map((p) => `${r1(p.x)} ${r1(p.y)}`).join(' L ')} Z`);
  }
  const from = route.at(0).p;
  return { line, body: shapes.join(' '), marks: circle(centre, DOTS.centre * rk), origin: { x: r1(from.x), y: r1(from.y), r: r1(5 * k) }, centre: { x: r1(centre.x), y: r1(centre.y) } };
}

// the point where the line from a box's middle toward p leaves the box, plus gap
function edgeToward(box, p, gap = 0) {
  const c = mid(box);
  const dx = p.x - c.x; const dy = p.y - c.y;
  const sx = dx === 0 ? Infinity : (box.width / 2 + gap) / Math.abs(dx); const sy = dy === 0 ? Infinity : (box.height / 2 + gap) / Math.abs(dy);
  const s = Math.min(sx, sy, 1);
  return { x: c.x + dx * s, y: c.y + dy * s };
}
function curveOf(fromBox, to, bend, tidy = false) {
  if (!isBox(fromBox)) return null;
  let a = mid(fromBox);
  let b = null;
  // (a box first: a page's DOMRect also has x and y, its top-left corner, and was taken for a point, so the line ran to the corner of a player's pill; Kevin, 2026-12-13)
  if (isBox(to)) b = tidy ? mid(to) : edgeToward(to, a, 4);
  else if (to && Number.isFinite(to.x) && Number.isFinite(to.y)) b = { x: to.x, y: to.y }; // stop at the target's edge, along the line to its middle (tidy: on to the ring in its middle, Kevin 2026-12-13: "why didnt you move the targeting line with it?")
  if (!b) return null;
  if (tidy) a = edgeToward(fromBox, b);
  const dx = b.x - a.x; const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length < 1) return null;
  if (tidy) bend = Math.min(bend, TIDY_BOW / length);
  const c = { x: a.x + dx / 2 - (dy / length) * length * bend, y: a.y + dy / 2 + (dx / length) * length * bend };
  return { a, c, b };
}
