// Attaching Auras, Equipment and Fortifications to a card on the battlefield (Kevin, 2026-12-02). Nothing new is stored: a card is attached when it is an
// Aura, Equipment or Fortification that sits in the same column as another card, 2, 4, 6 or 8 rows above it (below it near the top edge), and comes before
// it in the battlefield list (so it is drawn behind it, peeking out). Places and the order are already stored, so this works on the live table with no rules
// change. Plain JavaScript with no browser or network code, so Node tests can load it (scripts/test-attach.mjs).
import { MAX_COL, MAX_ROW } from './board-grid.mjs';

export const ATTACH_STEP = 2; // rows between a card and each card attached to it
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

const clampRow = (row) => Math.max(0, Math.min(MAX_ROW, row));
const clampCol = (col) => Math.max(0, Math.min(MAX_COL, col));
// the cell of the n-th card attached to host (0 is the first): above it, or below it when there is no room above
function slotCell(host, n) {
  const up = host.py - ATTACH_STEP * (n + 1);
  return { col: host.px, row: up >= 0 ? up : clampRow(host.py + ATTACH_STEP * (n + 1)) };
}

// The cards attached to the card hostUid, nearest first. isAttachable(card) says whether a card is an Aura, Equipment or Fortification.
export function attachmentsOf(list, hostUid, isAttachable) {
  const at = list.findIndex((c) => c.uid === hostUid);
  if (at < 0) return [];
  const host = list[at];
  const found = [];
  for (let n = 0; n < MAX_ATTACHED; n++) {
    const cell = slotCell(host, n);
    const card = list.slice(0, at).find((c) => c.px === cell.col && c.py === cell.row && c.uid !== hostUid && isAttachable(c) && !found.includes(c));
    if (!card) break;
    found.push(card);
  }
  return found;
}

// Attaches the battlefield card uid to the card hostUid: it goes to the next free place behind it. Returns a new game (the old one is unchanged).
export function attachCard(game, uid, hostUid, isAttachable) {
  const list = game.zones.battlefield;
  const card = list.find((c) => c.uid === uid);
  if (!card || uid === hostUid || !list.some((c) => c.uid === hostUid)) return game;
  const rest = list.filter((c) => c.uid !== uid);
  const host = rest.find((c) => c.uid === hostUid);
  const riders = attachmentsOf(rest, hostUid, isAttachable);
  const n = riders.length;
  if (n >= MAX_ATTACHED) return game;
  const cell = slotCell(host, n);
  const moved = { ...card, px: cell.col, py: cell.row };
  const at = Math.min(rest.indexOf(host), ...riders.map((r) => rest.indexOf(r))); // (behind the ones already on it: the farthest is drawn first)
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
    const moved = riders.map((r) => ({ ...list.find((c) => c.uid === r.uid), px: clampCol(r.px + dx), py: clampRow(r.py + dy) }));
    const rest = list.filter((c) => !ids.has(c.uid));
    const at = rest.findIndex((c) => c.uid === host.uid);
    list = [...rest.slice(0, at), ...moved.reverse(), ...rest.slice(at)];
    changed = true;
  }
  return changed ? { ...after, zones: { ...after.zones, battlefield: list } } : after;
}
