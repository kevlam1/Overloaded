// The Shared view's plane (Kevin, 2026-11-25): every player's battlefield on ONE grid of square cells, where anyone may move any card.
// The plane is 236 by 130 cells. Each player has a home of 112 by 50 (the solo board's size): with 2 players one at the bottom and one at the top, centred; with 3 or 4,
// the four corners (seat order: bottom right, bottom left, top left, top right, so turns go clockwise and seats 1 and 2 share a side, Kevin 2026-11-28), with a gap of 12 cells between the left and right homes (2026-11-26 feedback; it was 224
// with none). The band between them, rows 50 to 80, is the commons: no one's. The homes along the top face the top edge: their cards are drawn turned (facingOf), and a
// player sitting there sees the plane turned so their home is at the bottom.
// A card's place on the plane is its plane entry (tables/{code}/plane/{seat}/{uid}: { x, y, z, by, m }) when it has one for this match, else its owner's home plus its own
// cell there (px/py, the same cell the other views use). Plain data, no browser code.
import { CARD_COLS, CARD_ROWS } from './board-grid.mjs';

export const SIDE_GAP = 12;
export const MARGIN = 2; // (Kevin, 2026-12-02) the table reaches 2 cells past the outermost piles and homes on every side
export const PILE_COLS = 16; // (Kevin, 2026-11-28) a column of piles at each outer edge: the two command zones side by side, then exile, library and graveyard
export const PILE_ROWS = 50;
export const EDGE = PILE_COLS + 2; // the pile column and 2 cells between it and the area
export const PLANE_COLS = 2 * MARGIN + 2 * EDGE + 224 + SIDE_GAP;
export const PLANE_ROWS = 2 * MARGIN + 130;
export const HOME_COLS = 112;
export const HOME_ROWS = 50;
const TOP = MARGIN; // the row of the homes along the top
const BOTTOM = MARGIN + 80; // the row of the homes along the bottom
export const COMMONS = { top: MARGIN + 50, bottom: BOTTOM };
export const MAX_X = PLANE_COLS - CARD_COLS;
export const MAX_Y = PLANE_ROWS - CARD_ROWS;
const LEFT = MARGIN + EDGE;
const RIGHT = LEFT + HOME_COLS + SIDE_GAP;
// bottom right, bottom left, top left, top right: turns go clockwise round the table, 1 and 2 side by side, 3 across from 1 (Kevin, 2026-11-28)
const CORNERS = [[RIGHT, BOTTOM], [LEFT, BOTTOM], [LEFT, TOP], [RIGHT, TOP]];

const whole = (n, low, high) => Number.isInteger(n) && n >= low && n <= high;

// The home of a seat, given every seat at the table ('1' to '4'): { x, y, w, h }, or null for a seat that is not there.
export function homeOf(seat, seats) {
  const order = [...new Set((seats ?? []).map(String))].sort();
  const index = order.indexOf(String(seat));
  if (index === -1) return null;
  // (2026-12-03 feedback) with three or four players each seat has its own corner by its NUMBER, so an empty seat leaves its corner free: seats 1, 3 and 4
  // put seat 3 across from 1, not beside it, as the lobby shows them.
  const [x, y] = order.length <= 2 ? [(PLANE_COLS - HOME_COLS) / 2, index === 0 ? BOTTOM : TOP] : CORNERS[Number(seat) - 1];
  return { x, y, w: HOME_COLS, h: HOME_ROWS };
}

// The corners no seat takes, as homes ({ x, y, w, h }): with three players the fourth corner is drawn as an empty, grayed home (Kevin, 2026-11-28); none with two or four.
export function emptyHomes(seats) {
  const count = [...new Set((seats ?? []).map(String))].length;
  const taken = new Set((seats ?? []).map(String));
  return count === 3 ? CORNERS.filter((corner, i) => !taken.has(String(i + 1))).map(([x, y]) => ({ x, y, w: HOME_COLS, h: HOME_ROWS })) : [];
}

// A stored plane entry, read strictly for this match: { x, y, z } or null.
export function readPlaneEntry(raw, match) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (!whole(raw.x, 0, MAX_X) || !whole(raw.y, 0, MAX_Y) || !whole(raw.z, 0, 1000000) || raw.m !== match) return null;
  return { x: raw.x, y: raw.y, z: raw.z };
}

// Where a card shows on the plane, as { col, row }: its entry, else its cell in its owner's home (kept inside the home), else the home's top left.
// A home along the top faces the other way, so its cells are turned half a turn inside it (2026-12-03 feedback): its player, whose view is turned, sees their lands at the bottom left
// and new cards from the top left, as on their own board in the other views.
export function planeCell(cell, entry, home) {
  if (entry) return { col: entry.x, row: entry.y };
  if (!home) return null;
  const col = Number.isInteger(cell?.col) ? Math.min(Math.max(cell.col, 0), HOME_COLS - CARD_COLS) : 0;
  const row = Number.isInteger(cell?.row) ? Math.min(Math.max(cell.row, 0), HOME_ROWS - CARD_ROWS) : 0;
  if (home.y === TOP) return { col: home.x + HOME_COLS - CARD_COLS - col, row: home.y + HOME_ROWS - CARD_ROWS - row };
  return { col: home.x + col, row: home.y + row };
}

// The other way: the cell in a home (kept inside it) that a plane cell is, so that planeCell(homeCell(c, home), null, home) is c for a cell inside the home.
export function homeCell(cell, home) {
  const col = Math.min(Math.max(cell.col - home.x, 0), HOME_COLS - CARD_COLS);
  const row = Math.min(Math.max(cell.row - home.y, 0), HOME_ROWS - CARD_ROWS);
  return home.y === TOP ? { col: HOME_COLS - CARD_COLS - col, row: HOME_ROWS - CARD_ROWS - row } : { col, row };
}

// The entry to store for a card moved to `cell` on the plane (kept on the plane), or null for a cell that is no cell.
export function entryFor(cell, z, by, match) {
  if (!Number.isInteger(cell?.col) || !Number.isInteger(cell?.row)) return null;
  return { x: Math.min(Math.max(cell.col, 0), MAX_X), y: Math.min(Math.max(cell.row, 0), MAX_Y), z: whole(z, 0, 1000000) ? z : 0, by, m: match };
}

// Which way a seat's home faces, in quarter turns: 2 (half a turn) for a home along the top edge, else 0. Its cards are drawn turned by it, and its player's view of the
// plane is turned by it, so their own home is at the bottom and their cards upright (2026-11-26 feedback: everyone sees the table from their own seat).
export function facingOf(seat, seats) {
  const home = homeOf(seat, seats);
  return home && home.y === TOP ? 2 : 0;
}

// The corner of a seat's area as one player sees the table, for the 2 by 2 of the Grid view with four players (Kevin, 2026-11-28: the same seating as the Shared view):
// 'bl', 'br', 'tr' or 'tl'. The viewer's own side is at the bottom: seats 3 and 4 see the table turned half a turn.
export function cornerOf(seat, seats, viewerSeat) {
  const home = homeOf(seat, seats);
  if (!home) return null;
  let left = home.x < PLANE_COLS / 2 - HOME_COLS / 2; let bottom = home.y !== TOP;
  if (facingOf(viewerSeat, seats) === 2) { left = !left; bottom = !bottom; }
  return `${bottom ? 'b' : 't'}${left ? 'l' : 'r'}`;
}

// Where a seat's piles lie on the plane (Kevin, 2026-11-28): a column of PILE_COLS by PILE_ROWS beside its area, at the outer edge of the table (the left edge for an area on
// the left, the right edge for one on the right; with two players, to the right of the area). { x, y, w, h } in cells, or null for a seat that is not there.
export function pilesOf(seat, seats) {
  const home = homeOf(seat, seats);
  if (!home) return null;
  const onLeft = home.x + HOME_COLS / 2 < PLANE_COLS / 2;
  const twoPlayers = [...new Set((seats ?? []).map(String))].length <= 2;
  // (2026-12-03 feedback) with two players each column is on its player's own right: the plane's right for the player at the bottom, its left for the one across, who sees the table turned
  const left = twoPlayers ? facingOf(seat, seats) === 2 : onLeft;
  const x = left ? home.x - EDGE : home.x + HOME_COLS + 2;
  return { x, y: home.y, w: PILE_COLS, h: PILE_ROWS };
}

// Whether a card put at `cell` on the plane would lie partly under any seat's pile column (List 9, 2026-12-04: another player's card dropped on a
// graveyard went under it, and nobody could pick it up again, since the piles are drawn on top). seats: the seats at the table.
export function underPiles(cell, seats) {
  if (!Number.isInteger(cell?.col) || !Number.isInteger(cell?.row)) return false;
  return [...new Set((seats ?? []).map(String))].some((seat) => {
    const box = pilesOf(seat, seats);
    return Boolean(box) && cell.col < box.x + box.w && cell.col + CARD_COLS > box.x && cell.row < box.y + box.h && cell.row + CARD_ROWS > box.y;
  });
}

// The side of a seat's pile column that is toward its own area, as the column is drawn (turned half a turn for a home along the top): 'left' or 'right' (2026-12-03 feedback: the
// command slot nearest the area, with exile, library and graveyard lined up under it). null for a seat that is not there.
export function pilesNear(seat, seats) {
  const home = homeOf(seat, seats);
  const piles = pilesOf(seat, seats);
  if (!home || !piles) return null;
  const areaOnLeft = piles.x > home.x; // (on the plane)
  return areaOnLeft !== (facingOf(seat, seats) === 2) ? 'left' : 'right';
}


// Runs a change of a player's battlefield (a tap, an untap, Untap all) in plane cells instead of stored cells (2026-12-02): in the Shared view a card shows at its plane cell, so a
// tapped card stepping out of its pile (shared/zones.mjs) must be worked out there. cells maps uid -> the plane cell it shows at. Gives the changed game, with every stored
// cell as it was, and the plane moves to write ({ uid, cell }), or null when nothing changed. turned: the owner's home faces the other way (facingOf 2): the change is worked out on the
// plane turned half a turn, so "steps out to the right" is the owner's right as they see the table (2026-12-03 feedback).
const halfTurn = (cell) => ({ col: MAX_X - cell.col, row: MAX_Y - cell.row });
export function runOnPlane(game, cells, run, { turned = false } = {}) {
  if (turned) {
    const flipped = new Map([...cells].map(([uid, cell]) => [uid, halfTurn(cell)]));
    const done = runOnPlane(game, flipped, run);
    return done && { ...done, moves: done.moves.map(({ uid, cell }) => ({ uid, cell: halfTurn(cell) })) };
  }
  const stored = new Map(game.zones.battlefield.map((card) => [card.uid, card]));
  const onIt = game.zones.battlefield.map((card) => { const at = cells.get(card.uid); return at ? { ...card, px: at.col, py: at.row } : card; });
  const start = { ...game, zones: { ...game.zones, battlefield: onIt } };
  const out = run(start);
  if (out === start) return null;
  const moves = [];
  const battlefield = out.zones.battlefield.map((card) => {
    const was = cells.get(card.uid);
    if (was && (card.px !== was.col || card.py !== was.row)) moves.push({ uid: card.uid, cell: { col: card.px, row: card.py } });
    const old = stored.get(card.uid);
    return old ? { ...card, px: old.px, py: old.py } : card;
  });
  return { game: { ...out, zones: { ...out.zones, battlefield } }, moves };
}
