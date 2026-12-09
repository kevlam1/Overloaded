// The Monarch token (Kevin, 2026-12-08): "Monarch token if used will set that relevant player's status to monarch if the monarch token is spawned in. The moment it lives on
// a player's playmat/board, all other players lose monarch and the new player receives it. This takes care of someone who has monarch status already but isnt using the
// token. ensure only 1 monarch token is used". Plain JavaScript with no browser code, so Node tests can load it (scripts/test-monarch.mjs).
// Who holds it: in Seats and Grid, the player whose battlefield it is on; in the Shared view, the player whose home the token covers most (anyone can move any card there;
// Kevin, 2026-12-08: it was the home under the token's middle, else its maker, and a token on a home's edge went to its maker), and when it covers no home nobody's mark changes. Each page then sets or clears only ITS OWN Monarch mark (pc.monarch, already allowed by the database rules), and only
// when the holder changes, so a player who marks themselves by hand while nobody has the token keeps it, as the request says.
import { CARD_COLS, CARD_ROWS } from './board-grid.mjs';

export const MONARCH_NAME = 'The Monarch';
export const isMonarchToken = (card) => Boolean(card?.tok) && typeof card.n === 'string' && card.n.trim().toLowerCase() === MONARCH_NAME.toLowerCase();

// Every Monarch token on the table: [{ owner, uid }] from { ownerUid: battlefield cards }, in the order given. There should be one; two can exist for a moment when two
// players make one at once, and then the first counts.
export function monarchTokens(battlefields) {
  const found = [];
  for (const [owner, cards] of Object.entries(battlefields && typeof battlefields === 'object' ? battlefields : {})) for (const card of Array.isArray(cards) ? cards : []) if (isMonarchToken(card)) found.push({ owner, uid: card.uid });
  return found;
}

// The uid of the player who holds the Monarch, or null when there is no token or (Shared view) it covers no home. token: { owner, cell? } where cell is its place on the Shared view's plane ({ col, row });
// homes: { uid: { x, y, w, h } } on the Shared view, or null in Seats and Grid.
export function monarchHolder(token, homes = null) {
  if (!token?.owner) return null;
  if (!homes || !Number.isFinite(token.cell?.col) || !Number.isFinite(token.cell?.row)) return token.owner;
  const along = (start, size, from, length) => Math.max(0, Math.min(start + size, from + length) - Math.max(start, from)); // (how much two spans share)
  let best = null; let most = 0;
  for (const [uid, home] of Object.entries(homes)) {
    if (!home) continue;
    const covered = along(token.cell.col, CARD_COLS, home.x, home.w) * along(token.cell.row, CARD_ROWS, home.y, home.h);
    if (covered > most) { best = uid; most = covered; }
  }
  return best;
}

// What my page does with my own Monarch mark when it sees the holder: true (set it), false (clear it) or null (leave it alone).
// Only a change of holder acts: a new holder takes it and every other page clears theirs. When the token is gone (null) nobody's mark changes.
// `before` is the holder this page saw last (undefined before the first look, which acts like a change, so a refresh agrees with the table).
export function monarchMarkChange(before, holder, myUid) {
  if (holder === null || holder === undefined || holder === before) return null;
  return holder === myUid;
}
