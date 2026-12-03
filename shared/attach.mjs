// Attaching Auras, Equipment and Fortifications to a card on the battlefield (Kevin, 2026-12-02). Nothing new is stored: a card is attached when it is an
// Aura, Equipment or Fortification that sits 1, 2, 3 or 4 cells to one side of another card (top by default; each player picks Top, Left, Right or Bottom in
// Settings), in line with it, and comes before it in the order cards are drawn (so it is drawn behind it, peeking out). Places and the order are already
// stored, so this works on the live table and in the Shared view with no rules change. Plain JavaScript with no browser or network code, so Node tests can
// load it (scripts/test-attach.mjs).
import { MAX_COL, MAX_ROW } from './board-grid.mjs';

export const ATTACH_STEP = 1; // cells between a card and each card attached to it (2 until Kevin asked for less, 2026-12-02)
export const ATTACH_SIDES = ['top', 'left', 'right', 'bottom'];
const MAX_ATTACHED = 4;

// 'aura', 'equipment', 'fortification' or null, from a type line.
export function attachKind(typeLine) {
  const text = String(typeLine ?? '');
  if (/\bEquipment\b/.test(text)) return 'equipment';
  if (/\bAura\b/.test(text)) return 'aura';
  if (/\bFortification\b/.test(text)) return 'fortification';
  return null;
}

// Can a card of this kind go on a card of that type line? Casual play: an Aura goes on anything.
export function canHost(kind, hostType) {
  const text = String(hostType ?? '');
  if (kind === 'equipment') return /\bCreature\b/.test(text);
  if (kind === 'fortification') return /\bLand\b/.test(text);
  return kind === 'aura';
}

// Can a card hold an attached card at all? Any permanent can (an artifact or land may become a creature; Kevin, 2026-12-02), but an instant or a sorcery cannot:
// a card dropped under one where an attached card would sit is not attached to it. A card with no type line known counts as a permanent.
export const canBeHost = (card) => !/\b(Instant|Sorcery)\b/.test(String(card?.t ?? ''));

const limits = (max) => ({ col: max?.col ?? MAX_COL, row: max?.row ?? MAX_ROW });
const clamp = (value, top) => Math.max(0, Math.min(top, value));
// the cell of the n-th card attached to host on a side (0 is the nearest); when that side has no room it goes to the other side
function slotCell(host, n, side, max) {
  const step = ATTACH_STEP * (n + 1);
  const { col, row } = limits(max);
  if (side === 'left' || side === 'right') {
    const out = side === 'left' ? host.px - step : host.px + step;
    const back = side === 'left' ? host.px + step : host.px - step;
    return { col: clamp(out >= 0 && out <= col ? out : back, col), row: host.py };
  }
  const out = side === 'bottom' ? host.py + step : host.py - step;
  const back = side === 'bottom' ? host.py - step : host.py + step;
  return { col: host.px, row: clamp(out >= 0 && out <= row ? out : back, row) };
}

// the cards attached to the host on one side, nearest first
function chain(list, at, side, isAttachable, max, taken = []) {
  const host = list[at];
  const found = [];
  if (!canBeHost(host)) return found;
  for (let n = 0; n < MAX_ATTACHED; n++) {
    const cell = slotCell(host, n, side, max);
    const card = list.slice(0, at).find((c) => c.px === cell.col && c.py === cell.row && c.uid !== host.uid && isAttachable(c) && !found.includes(c) && !taken.includes(c));
    if (!card) break;
    found.push(card);
  }
  return found;
}

// The cards attached to the card hostUid, on any side. list: the cards in the order they are drawn, each with px and py. isAttachable(card) says whether a card
// is an Aura, Equipment or Fortification. max: { col, row }, the last cell a card can start on (the battlefield's when left out).
export function attachmentsOf(list, hostUid, isAttachable, max) {
  const at = list.findIndex((c) => c.uid === hostUid);
  if (at < 0) return [];
  const found = [];
  for (const side of ATTACH_SIDES) found.push(...chain(list, at, side, isAttachable, max, found));
  return found;
}

// Where the card uid goes to be attached to hostUid on a side: { cell, riders } (riders: the cards already attached on that side, nearest first), or null.
export function attachPlace(list, uid, hostUid, isAttachable, { side = 'top', max } = {}) {
  const rest = list.filter((c) => c.uid !== uid);
  const at = rest.findIndex((c) => c.uid === hostUid);
  if (at < 0 || uid === hostUid) return null;
  const riders = chain(rest, at, ATTACH_SIDES.includes(side) ? side : 'top', isAttachable, max);
  if (riders.length >= MAX_ATTACHED) return null;
  return { cell: slotCell(rest[at], riders.length, ATTACH_SIDES.includes(side) ? side : 'top', max), riders };
}

// Attaches the battlefield card uid to the card hostUid: it goes to the next free place on that side, behind the ones already there. Returns a new game.
export function attachCard(game, uid, hostUid, isAttachable, options = {}) {
  const list = game.zones.battlefield;
  const card = list.find((c) => c.uid === uid);
  const place = card ? attachPlace(list, uid, hostUid, isAttachable, options) : null;
  if (!place) return game;
  const rest = list.filter((c) => c.uid !== uid);
  const moved = { ...card, px: place.cell.col, py: place.cell.row };
  const at = Math.min(rest.findIndex((c) => c.uid === hostUid), ...place.riders.map((r) => rest.indexOf(r))); // (behind the ones already on it: the farthest is drawn first)
  return { ...game, zones: { ...game.zones, battlefield: [...rest.slice(0, at), moved, ...rest.slice(at)] } };
}

// After a move (before -> after), the cards attached to a card that moved follow it by the same number of cells and stay just behind it. A card attached in
// `before` that itself moved is no longer attached and is left where it went.
export function carryAttachments(before, after, isAttachable) {
  const old = before?.zones?.battlefield ?? [];
  let list = after?.zones?.battlefield ?? [];
  let changed = false;
  for (const host of old) {
    const now = list.find((c) => c.uid === host.uid);
    if (!now) continue;
    const riders = attachmentsOf(old, host.uid, isAttachable).filter((rider) => { const same = list.find((c) => c.uid === rider.uid); return same && same.px === rider.px && same.py === rider.py; });
    if (!riders.length) continue;
    const dx = now.px - host.px;
    const dy = now.py - host.py;
    const behind = list.indexOf(now) > Math.max(...riders.map((r) => list.findIndex((c) => c.uid === r.uid)));
    if (!dx && !dy && behind) continue;
    const ids = new Set(riders.map((r) => r.uid));
    const moved = riders.map((r) => ({ ...list.find((c) => c.uid === r.uid), px: clamp(r.px + dx, MAX_COL), py: clamp(r.py + dy, MAX_ROW) }));
    const rest = list.filter((c) => !ids.has(c.uid));
    const at = rest.findIndex((c) => c.uid === host.uid);
    list = [...rest.slice(0, at), ...moved.reverse(), ...rest.slice(at)];
    changed = true;
  }
  return changed ? { ...after, zones: { ...after.zones, battlefield: list } } : after;
}
