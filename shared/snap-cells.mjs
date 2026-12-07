// Snapping a carried card to the other cards on the battlefield (Kevin, 2026-12-03: "cards snapping to the same X or Y as other cards while moving one, like the alignment guides
// in a document editor. Off by default, a switch in Settings."; built 2026-12-06, log entry 441). Plain logic with no browser code (scripts/test-snap-cells.mjs).
// A card's place is the top-left cell of its block (shared/board-grid.mjs). On the board a card's left edge is on its column line and its bottom edge on the bottom line of its block,
// tapped or not, so "the same X" is the same column (left edges line up) and "the same Y" the same row (bottom edges line up).
// snapCell(cell, others, within) -> { col, row, x, y }: the place moved to the nearest other card's column and row when they are at most `within` cells away (each on its own), and
// x / y the cards it lined up with on each axis ([] when that axis did not snap). others: [{ col, row }] of the cards not being carried.
// Kevin, 2026-12-06, after the first version (2 cells, the picture all the way onto the line): "reduce the strength of the "magnetism" and reduce the snapping range by half".
// SNAP_CELLS is the range; SNAP_PULL how far the carried picture is pulled toward the snapped place (1 = all the way). The card still lands on the line when let go.
export const SNAP_CELLS = 1;
export const SNAP_PULL = 0.5;

export function snapCell(cell, others, within = SNAP_CELLS) {
  if (!cell || !Number.isFinite(cell.col) || !Number.isFinite(cell.row)) return cell ? { ...cell, x: [], y: [] } : null;
  const list = (Array.isArray(others) ? others : []).filter((o) => o && Number.isFinite(o.col) && Number.isFinite(o.row));
  const nearest = (key) => {
    let best = null;
    for (const o of list) {
      const gap = Math.abs(o[key] - cell[key]);
      if (gap <= within && (best === null || gap < Math.abs(best - cell[key]))) best = o[key];
    }
    return best;
  };
  const col = nearest('col');
  const row = nearest('row');
  const finalCol = col ?? cell.col;
  const finalRow = row ?? cell.row;
  return {
    col: finalCol,
    row: finalRow,
    x: col === null ? [] : list.filter((o) => o.col === finalCol),
    y: row === null ? [] : list.filter((o) => o.row === finalRow),
  };
}
