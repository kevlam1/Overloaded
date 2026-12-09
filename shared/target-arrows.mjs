// Target arrows on the table (List 9; Kevin, 2026-12-05, log entry 428: "Players can right click a card and "Choose Target", an arrow would come out of it and follow your cursor.
// The health pills on the table would glow but cards can also be targets too. "Block Target" would exist too and arrow color would correspond to their player color, option to clear
// your arrows when they're out or next turn clears them."). Each player keeps their own arrows in their public branch, public/{uid}/ar = { a0: { f, t, k }, ... }:
//   f  the card the arrow comes from, one of its maker's own cards ('c12');
//   t  what it points at: a player ('uid') or a card of a player ('uid:c5');
//   k  't' for Choose Target, 'b' for Block Target.
// Plain logic with no browser code (scripts/test-target-arrows.mjs); src/target-arrows.js draws them, the table page stores them.
import { ribbonOf, RIBBON } from './ribbon.mjs';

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
export function ribbonPath(fromBox, to, { kind = 't', phase = 0, bend = 0.22, size = 1 } = {}) {
  const curve = curveOf(fromBox, to, bend);
  if (!curve) return null;
  const { a, c, b } = curve;
  const points = Array.from({ length: 49 }, (_, i) => { const t = i / 48; const v = 1 - t; return { x: v * v * a.x + 2 * v * t * c.x + t * t * b.x, y: v * v * a.y + 2 * v * t * c.y + t * t * b.y }; });
  const ribbon = ribbonOf(points, { kind: kind === 'b' ? 'plates' : 'solid', phase, size });
  return ribbon && { line: curvePath(fromBox, to, bend).d, ...ribbon };
}

function curveOf(fromBox, to, bend) {
  if (!isBox(fromBox)) return null;
  const a = mid(fromBox);
  let b = null;
  if (to && Number.isFinite(to.x) && Number.isFinite(to.y)) b = { x: to.x, y: to.y };
  else if (isBox(to)) {
    const c = mid(to); // stop at the target's edge, along the line to its middle
    const dx = c.x - a.x; const dy = c.y - a.y;
    const sx = dx === 0 ? Infinity : (to.width / 2 + 4) / Math.abs(dx); const sy = dy === 0 ? Infinity : (to.height / 2 + 4) / Math.abs(dy);
    const s = Math.min(sx, sy, 1);
    b = { x: c.x - dx * s, y: c.y - dy * s };
  }
  if (!b) return null;
  const dx = b.x - a.x; const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length < 1) return null;
  const c = { x: a.x + dx / 2 - (dy / length) * length * bend, y: a.y + dy / 2 + (dx / length) * length * bend };
  return { a, c, b };
}
