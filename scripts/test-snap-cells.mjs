// Checks shared/snap-cells.mjs: a carried card snapping to the column or row of other cards (log entry 441; the range halved to 1 cell, Kevin 2026-12-06).
import { snapCell, SNAP_CELLS, SNAP_PULL } from '../shared/snap-cells.mjs';

let failed = 0; let count = 0;
const same = (name, got, want) => { count += 1; if (JSON.stringify(got) !== JSON.stringify(want)) { failed += 1; console.error(`FAILED CHECK: ${name}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`); } };
const place = (s) => s && { col: s.col, row: s.row };

const others = [{ col: 10, row: 20 }, { col: 40, row: 5 }];
same('the range is 1 cell and the picture is pulled half the way (Kevin, 2026-12-06: "reduce the strength ... and reduce the snapping range by half")', [SNAP_CELLS, SNAP_PULL], [1, 0.5]);
same("one cell from a card's column, it takes that column", place(snapCell({ col: 11, row: 33 }, others)), { col: 10, row: 33 });
same("one cell from a card's row, it takes that row", place(snapCell({ col: 60, row: 6 }, others)), { col: 60, row: 5 });
same('near both, it lines up both ways', place(snapCell({ col: 41, row: 19 }, others)), { col: 40, row: 20 });
same('two cells away, nothing moves', place(snapCell({ col: 12, row: 30 }, others)), { col: 12, row: 30 });
same('the nearest of two columns wins', place(snapCell({ col: 11, row: 40 }, [{ col: 9, row: 0 }, { col: 12, row: 45 }])).col, 12);
same('it says which cards it lined up with', snapCell({ col: 11, row: 33 }, [{ col: 10, row: 0 }, { col: 10, row: 44 }, { col: 30, row: 2 }]).x, [{ col: 10, row: 0 }, { col: 10, row: 44 }]);
same('no other cards, no snap and no guides', snapCell({ col: 3, row: 4 }, []), { col: 3, row: 4, x: [], y: [] });
same('no place, nothing', snapCell(null, others), null);

if (failed) { console.error(`${failed} of ${count} snap checks FAILED.`); process.exit(1); }
console.log(`All ${count} snap checks passed.`);
