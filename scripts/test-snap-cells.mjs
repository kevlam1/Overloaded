// Checks shared/snap-cells.mjs: a carried card snapping to the edges of other cards (log entry 441; the range halved to 1 cell, Kevin 2026-12-06; every edge, entry 443).
import { snapCell, edgesOf, SNAP_CELLS, SNAP_PULL, PICTURE_CELLS } from '../shared/snap-cells.mjs';

let failed = 0; let count = 0;
const same = (name, got, want) => { count += 1; if (JSON.stringify(got) !== JSON.stringify(want)) { failed += 1; console.error(`FAILED CHECK: ${name}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`); } };
const place = (s) => s && { col: s.col, row: s.row };
const top = 10 - PICTURE_CELLS; // (an untapped card's top edge is this far under its row line)

same('the range is 1 cell and the picture is pulled half the way (Kevin, 2026-12-06: "reduce the strength ... and reduce the snapping range by half")', [SNAP_CELLS, SNAP_PULL], [1, 0.5]);
same("a card's edges: 7 wide, the picture's shape tall, on its block's bottom line; tapped, on its side on the same corner", [edgesOf({ col: 0, row: 0 }), edgesOf({ col: 0, row: 0, tapped: true })], [{ l: 0, r: 7, t: top, b: 10 }, { l: 0, r: PICTURE_CELLS, t: 3, b: 10 }]);
const one = [{ col: 10, row: 20 }];
same('left edge to left edge', place(snapCell({ col: 11, row: 40 }, one)), { col: 10, row: 40 });
same("right edge to another card's left edge (side by side, coming from the left)", [place(snapCell({ col: 2, row: 40 }, one)), snapCell({ col: 2, row: 40 }, one).x.line], [{ col: 3, row: 40 }, 10]);
same("left edge to another card's right edge (side by side, coming from the right)", [place(snapCell({ col: 18, row: 40 }, one)), snapCell({ col: 18, row: 40 }, one).x.line], [{ col: 17, row: 40 }, 17]);
same('top and bottom edges to the same edges (one row)', place(snapCell({ col: 50, row: 21 }, one)), { col: 50, row: 20 });
same("top edge to another card's bottom edge (under it, coming from below)", [place(snapCell({ col: 50, row: 16 }, [{ col: 10, row: 5 }])), snapCell({ col: 50, row: 16 }, [{ col: 10, row: 5 }]).y.line], [{ col: 50, row: 15 }, 15]);
same("bottom edge to another card's top edge (over it, coming from above)", place(snapCell({ col: 50, row: 9 }, one)), { col: 50, row: 10 });
same("a tapped card's right edge to an untapped card's right edge (a quarter cell off the line)", place(snapCell({ col: 8, row: 40, tapped: true }, one)), { col: 7, row: 40 });
same('two cells from every edge, nothing moves', snapCell({ col: 12, row: 33 }, [{ col: 10, row: 20 }, { col: 40, row: 5 }]), { col: 12, row: 33, x: null, y: null });
same('the nearest edge wins', place(snapCell({ col: 11, row: 60 }, [{ col: 9, row: 0 }, { col: 12, row: 45 }])).col, 12);
same('a snap that would push the card off the board is not taken', place(snapCell({ col: 99, row: 40 }, [{ col: 100, row: 0 }], { maxCol: 99 })), { col: 99, row: 40 });
const guide = snapCell({ col: 11, row: 33 }, [{ col: 10, row: 0 }, { col: 10, row: 44 }, { col: 30, row: 2 }]).x;
same('the guide names the cards on the line and reaches from the highest of them to the lowest', [guide.cards, guide.from, guide.to], [[{ col: 10, row: 0, tapped: false }, { col: 10, row: 44, tapped: false }], top, 54]);
// onto a card (Kevin, 2026-12-06, entry 444): near a card's place both ways, it takes that card's place, even when another card's edge is as near on one axis
same('right on top of a card, it takes that card\'s place (not the edge of a card beside it)', place(snapCell({ col: 11, row: 21 }, [{ col: 12, row: 60 }, { col: 10, row: 20 }])), { col: 10, row: 20 });
same('no other cards, no snap and no guides', snapCell({ col: 3, row: 4 }, []), { col: 3, row: 4, x: null, y: null });
same('no place, nothing', snapCell(null, one), null);

if (failed) { console.error(`${failed} of ${count} snap checks FAILED.`); process.exit(1); }
console.log(`All ${count} snap checks passed.`);
