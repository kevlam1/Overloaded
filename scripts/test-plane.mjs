// The Shared view's plane (shared/plane.mjs). One check per behavior.
import { setTapped } from '../shared/zones.mjs';
import { setBoardSize } from '../shared/board-grid.mjs';
import { homeOf, facingOf, cornerOf, pilesOf, pilesNear, underPiles, emptyHomes, readPlaneEntry, planeCell, homeCell, entryFor, runOnPlane, PLANE_COLS, PLANE_ROWS, COMMONS, MAX_X, MAX_Y } from '../shared/plane.mjs';

let checks = 0;
const same = (label, got, want) => { checks += 1; if (JSON.stringify(got) !== JSON.stringify(want)) { console.log('FAILED CHECK:', label, JSON.stringify(got), 'expected', JSON.stringify(want)); process.exit(1); } };
const inside = (h) => h.x >= 0 && h.y >= 0 && h.x + h.w <= PLANE_COLS && h.y + h.h <= PLANE_ROWS && (h.y + h.h <= COMMONS.top || h.y >= COMMONS.bottom);
const apart = (a, b) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;

for (const seats of [['1', '2'], ['1', '2', '3'], ['1', '2', '3', '4'], ['2', '4']]) {
  const homes = seats.map((seat) => homeOf(seat, seats));
  same(`${seats.length} seats (${seats}): every home is on the plane, off the commons, and none overlap`, homes.every(inside) && homes.every((a, i) => homes.every((b, j) => i === j || apart(a, b))), true);
}
same('with two players, one home is at the bottom and one at the top, both centred', [homeOf('1', ['1', '2']), homeOf('2', ['1', '2'])].map((h) => [h.x, h.y]), [[82, 82], [82, 2]]);
same('a seat that is not at the table has no home', homeOf('3', ['1', '2']), null);
same('a card with an entry shows there; one without shows at its cell in its owner\'s home', [planeCell({ col: 3, row: 4 }, { x: 150, y: 60 }, homeOf('1', ['1', '2'])), planeCell({ col: 3, row: 4 }, null, homeOf('1', ['1', '2']))], [{ col: 150, row: 60 }, { col: 85, row: 86 }]);
same('an entry of another match, or out of the plane, is no entry', [readPlaneEntry({ x: 1, y: 1, z: 0, m: 2 }, 3), readPlaneEntry({ x: MAX_X + 1, y: 0, z: 0, m: 3 }, 3), readPlaneEntry({ x: 5, y: 6, z: 2, m: 3 }, 3)], [null, null, { x: 5, y: 6, z: 2 }]);
same('an entry is kept on the plane', entryFor({ col: 999, row: -4 }, 3, 'u1', 2), { x: MAX_X, y: 0, z: 3, by: 'u1', m: 2 });
same('with 3 or 4 players there are 12 cells between the left and right homes', homeOf('1', ['1', '2', '3']).x - (homeOf('2', ['1', '2', '3']).x + homeOf('2', ['1', '2', '3']).w), 12);
same('seats 1 and 2 sit side by side along the bottom (1 on the right, so turns go clockwise), 3 and 4 along the top, 3 across from 1', ['1', '2', '3', '4'].map((seat) => { const h = homeOf(seat, ['1', '2', '3', '4']); return [h.x < PLANE_COLS / 2 - 56 ? 'left' : 'right', h.y < PLANE_ROWS / 2 ? 'top' : 'bottom']; }), [['right', 'bottom'], ['left', 'bottom'], ['left', 'top'], ['right', 'top']]);
same('the homes along the top face it (half a turn), the others face the bottom', ['1', '2', '3', '4'].map((seat) => facingOf(seat, ['1', '2', '3', '4'])), [0, 0, 2, 2]);
const all = ['1', '2', '3', '4'];
same('in Grid view seat 1 sees 3 4 on top and 2 1 at the bottom', all.map((seat) => cornerOf(seat, all, '1')), ['br', 'bl', 'tl', 'tr']);
same('...and seat 3 sees the table turned: 4 3 at the bottom, 1 2 on top', all.map((seat) => cornerOf(seat, all, '3')), ['tl', 'tr', 'br', 'bl']);
const inPlane = (b) => b.x >= 0 && b.y >= 0 && b.x + b.w <= PLANE_COLS && b.y + b.h <= PLANE_ROWS;
same('each seat has a pile column at its outer edge, on the table and off every area', all.every((seat) => { const p = pilesOf(seat, all); return inPlane(p) && all.every((other) => apart(p, homeOf(other, all))); }), true);
same('...on the left of a left area and the right of a right one', [pilesOf('2', all).x < homeOf('2', all).x, pilesOf('1', all).x > homeOf('1', all).x], [true, true]);
same('in a two-player game each player sees their piles on their own right (2026-12-03 feedback)', ['1', '2'].map((seat) => (pilesOf(seat, ['1', '2']).x > homeOf(seat, ['1', '2']).x) !== (facingOf(seat, ['1', '2']) === 2)), [true, true]);
same('...and pilesNear says which side of the column is nearer the battlefield', ['1', '2'].map((seat) => pilesNear(seat, ['1', '2'])), ['left', 'left']);
const three = ['1', '2', '4'];
same('with seats 1, 2 and 4 the free corner is the one of seat 3 (top left), an empty home, apart from the three; none with two or four', [emptyHomes(three).length, emptyHomes(three).every((e) => inside(e) && three.every((seat) => apart(e, homeOf(seat, three)))), emptyHomes(three)[0]?.x < homeOf('4', three).x, emptyHomes(['1', '2']).length, emptyHomes(all).length], [1, true, true, 0, 0]);
same('seats 1, 3 and 4 (seat 2 empty): seat 3 sits across from 1 and the empty corner is beside 1 (2026-12-03 feedback)', [[homeOf('3', ['1', '3', '4']).x, homeOf('3', ['1', '3', '4']).y] , [emptyHomes(['1', '3', '4'])[0].x, emptyHomes(['1', '3', '4'])[0].y]], [[homeOf('3', all).x, homeOf('3', all).y], [homeOf('2', all).x, homeOf('2', all).y]]);
void MAX_Y;
// (2026-12-02) tapping a card out of a pile in the Shared view: worked out at the plane cells, the stored cells kept
setBoardSize({ cols: PLANE_COLS, rows: PLANE_ROWS, loose: true }); // (as the table page does in the Shared view)
const land = (uid) => ({ uid, i: 'x', n: 'Forest', t: 'Basic Land — Forest', px: 2, py: 30, tapped: false });
const pile = { zones: { battlefield: [land('a'), land('b'), land('c')], hand: [], library: [], graveyard: [], exile: [], command: [], sideboard: [] } };
const onPlane = new Map(['a', 'b', 'c'].map((uid) => [uid, { col: 150, row: 60 }])); // (all three moved together onto the commons, away from their stored cells)
const tapped = runOnPlane(pile, onPlane, (g) => setTapped(g, 'c', true));
same('a land tapped out of a pile on the plane steps to the side there (one plane move, same row, a card or more along)', [tapped.moves.length, tapped.moves[0]?.uid, tapped.moves[0]?.cell.row === 60, Math.abs((tapped.moves[0]?.cell.col ?? 150) - 150) >= 7], [1, 'c', true, true]);
same('...and every stored cell stays as it was', tapped.game.zones.battlefield.map((c) => [c.px, c.py, Boolean(c.tapped)]), [[2, 30, false], [2, 30, false], [2, 30, true]]);
same('a change that changes nothing gives no moves', runOnPlane(pile, onPlane, (g) => g), null);

// (2026-12-03 feedback) a home along the top faces the other way: its cells are turned half a turn inside it, homeCell undoes planeCell, and a tap is worked out turned
const top = homeOf('2', ['1', '2']);
same('in a home along the top the first cell is the far corner, and the lands row is at the top of it', [planeCell({ col: 0, row: 0 }, null, top), planeCell({ col: 0, row: 40 }, null, top)], [{ col: top.x + 105, row: top.y + 40 }, { col: top.x + 105, row: top.y }]);
same('homeCell undoes planeCell, in a home along the top and the bottom', [homeCell(planeCell({ col: 12, row: 7 }, null, top), top), homeCell(planeCell({ col: 12, row: 7 }, null, homeOf('1', ['1', '2'])), homeOf('1', ['1', '2']))], [{ col: 12, row: 7 }, { col: 12, row: 7 }]);
const turnedTap = runOnPlane(pile, onPlane, (g) => setTapped(g, 'c', true), { turned: true });
same('a card tapped out of a pile of a home along the top steps to the LEFT on the plane (the right of its player, as they see the table)', [turnedTap.moves.length, turnedTap.moves[0]?.cell.row, (turnedTap.moves[0]?.cell.col ?? 150) <= 150 - 7], [1, 60, true]);
// A card dropped on another player's pile column must not go under it (List 9, 2026-12-04).
{
  const seats3 = ['1', '2', '3'];
  const box = pilesOf('1', seats3);
  same('a card right on a pile column is under the piles', underPiles({ col: box.x + 2, row: box.y + 5 }, seats3), true);
  same('a card overlapping a pile column by one cell is under the piles', underPiles({ col: box.x - 7 + 1, row: box.y }, seats3), true);
  same('a card just beside a pile column is not', underPiles({ col: box.x + box.w, row: box.y }, seats3) || underPiles({ col: box.x - 7, row: box.y }, seats3), false);
  same('a card in the middle of a home is not', underPiles({ col: homeOf('2', seats3).x + 50, row: homeOf('2', seats3).y + 20 }, seats3), false);
  same('the column of every seat counts', underPiles({ col: pilesOf('3', seats3).x, row: pilesOf('3', seats3).y }, seats3), true);
  same('no cell is not under the piles', underPiles(null, seats3), false);
}
console.log(`All ${checks} plane checks passed.`);
