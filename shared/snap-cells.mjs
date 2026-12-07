// Snapping a carried card to the other cards on the battlefield (Kevin, 2026-12-03: "cards snapping to the same X or Y as other cards while moving one, like the alignment guides
// in a document editor. Off by default, a switch in Settings."; built 2026-12-06, log entry 441). Plain logic with no browser code (scripts/test-snap-cells.mjs).
// Kevin, 2026-12-06, after the first version (2 cells, the picture all the way onto the line): "reduce the strength of the "magnetism" and reduce the snapping range by half".
// SNAP_CELLS is the range; SNAP_PULL how far the carried picture is pulled toward the snapped place (1 = all the way). The card still lands on the line when let go.
// Kevin, 2026-12-06 (entry 443): "the snapping only appears when you drag a card from a specific side ... it should account for the other edges of the cards too instead of left & bottom".
// So every edge counts: the left or right edge of the carried card lines up with the left or right edge of another card, and its top or bottom edge with another card's top or bottom.
import { CARD_COLS, CARD_ROWS } from './board-grid.mjs';

export const SNAP_CELLS = 1;
export const SNAP_PULL = 0.5;
// A card's picture keeps the picture's own shape (488 by 680), so it is 7 cells wide and 9.75 tall, on the bottom line of its 7 by 10 block (style.css, --card-ph).
// A tapped card lies on the same bottom-left corner: 9.75 cells wide and 7 tall.
export const PICTURE_CELLS = (CARD_COLS * 680) / 488;
const NEAR = 0.3; // edges this close (in cells) count as lined up: a tapped card's edges are a quarter cell off the grid lines of an untapped card's

// The edges of a card on the board, in cells: { l, r, t, b }. place: { col, row, tapped } (col and row: the top-left cell of its block, shared/board-grid.mjs).
export function edgesOf({ col, row, tapped = false }) {
  return tapped
    ? { l: col, r: col + PICTURE_CELLS, t: row + CARD_ROWS - CARD_COLS, b: row + CARD_ROWS }
    : { l: col, r: col + CARD_COLS, t: row + CARD_ROWS - PICTURE_CELLS, b: row + CARD_ROWS };
}

// snapCell(cell, others, { within, maxCol, maxRow }) -> { col, row, x, y }: the place moved by whole cells so that one of its edges lines up with an edge of another card, on each axis on its own,
// when that takes at most `within` cells (the nearest wins). x and y are null when that axis did not snap, else { line, from, to, cards }: the line the edges are on (in cells, a column line for x
// and a row line for y), how far the guide reaches along it (the carried card and every card with an edge on the line), and those cards. cell and others: { col, row, tapped }.
// maxCol and maxRow keep the place on the board (a snap that would push it off is not taken).
export function snapCell(cell, others, { within = SNAP_CELLS, maxCol = Infinity, maxRow = Infinity } = {}) {
  if (!cell || !Number.isFinite(cell.col) || !Number.isFinite(cell.row)) return cell ? { ...cell, x: null, y: null } : null;
  const list = (Array.isArray(others) ? others : []).filter((o) => o && Number.isFinite(o.col) && Number.isFinite(o.row)).map((o) => ({ ...o, e: edgesOf(o) }));
  const own = edgesOf(cell);
  const axis = (sides, key, max) => {
    let best = null;
    for (const o of list) {
      for (const theirs of sides) {
        for (const mine of sides) {
          const exact = o.e[theirs] - own[mine];
          const step = Math.round(exact);
          const to = cell[key] + step;
          if (Math.abs(step) > within || Math.abs(exact - step) > NEAR || to < 0 || to > max) continue;
          if (!best || Math.abs(exact) < Math.abs(best.exact)) best = { exact, step, line: o.e[theirs] };
        }
      }
    }
    return best;
  };
  // Right on top of another card (Kevin, 2026-12-06, entry 444: "lets have it be more smooth if i try to place a card above another one directly", meaning onto it): within range of a card's own
  // place on both axes (the same turn, tapped or not), the card takes exactly that place, so both axes go to the one card and never to the edges of two different cards; the nearest card wins.
  let onto = null;
  for (const o of list) {
    const dc = o.col - cell.col; const dr = o.row - cell.row;
    if (Boolean(o.tapped) !== Boolean(cell.tapped) || Math.abs(dc) > within || Math.abs(dr) > within || o.col > maxCol || o.row > maxRow || o.col < 0 || o.row < 0) continue;
    if (!onto || Math.hypot(dc, dr) < Math.hypot(onto.dc, onto.dr)) onto = { o, dc, dr };
  }
  const sx = onto ? { exact: onto.dc, step: onto.dc, line: onto.o.e.l } : axis(['l', 'r'], 'col', maxCol);
  const sy = onto ? { exact: onto.dr, step: onto.dr, line: onto.o.e.b } : axis(['t', 'b'], 'row', maxRow);
  const placed = { ...cell, col: cell.col + (sx?.step ?? 0), row: cell.row + (sy?.step ?? 0) };
  const at = edgesOf(placed);
  const guide = (found, sides, across) => {
    if (!found) return null;
    const cards = list.filter((o) => sides.some((s) => Math.abs(o.e[s] - found.line) <= NEAR));
    const boxes = [at, ...cards.map((o) => o.e)];
    return { line: found.line, from: Math.min(...boxes.map((b) => b[across[0]])), to: Math.max(...boxes.map((b) => b[across[1]])), cards: cards.map(({ col, row, tapped }) => ({ col, row, tapped: Boolean(tapped) })) };
  };
  return { col: placed.col, row: placed.row, x: guide(sx, ['l', 'r'], ['t', 'b']), y: guide(sy, ['t', 'b'], ['l', 'r']) };
}
