// Checks shared/target-arrows.mjs: the arrows a player keeps, adding one, and the curve drawn (log entry 428).
import { MAX_ARROWS, readArrows, addArrow, readTarget, targetKey, arrowsFrom, curvePath } from '../shared/target-arrows.mjs';

let failed = 0; let count = 0;
const same = (name, got, want) => { count += 1; if (JSON.stringify(got) !== JSON.stringify(want)) { failed += 1; console.error(`FAILED CHECK: ${name}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`); } };

same('a player and a card of a player as targets', [readTarget('bob'), readTarget('bob:c5'), targetKey({ owner: 'bob' }), targetKey({ owner: 'bob', card: 'c5' })], [{ owner: 'bob' }, { owner: 'bob', card: 'c5' }, 'bob', 'bob:c5']);
same('not targets', [readTarget(''), readTarget('bob:x5'), readTarget('a b'), readTarget(5)], [null, null, null, null]);
same('stored arrows read back in slot order, anything else dropped', readArrows({ a10: { f: 'c2', t: 'bob', k: 't' }, a1: { f: 'c1', t: 'bob:c3', k: 'b' }, a2: { f: 'c1', t: 'bob', k: 'x' }, b1: { f: 'c1', t: 'bob', k: 't' }, a3: { f: 'c1', t: 'bob', k: 't', extra: 1 } }),
  [{ slot: 'a1', f: 'c1', t: 'bob:c3', k: 'b' }, { slot: 'a10', f: 'c2', t: 'bob', k: 't' }]);
same('nothing stored is no arrows', [readArrows(null), readArrows('x')], [[], []]);
same('the first arrow takes slot a0', addArrow([], { from: 'c4', target: { owner: 'bob' }, kind: 't', me: 'al' }), { slot: 'a0', value: { f: 'c4', t: 'bob', k: 't' } });
same('the next takes the first free slot', addArrow([{ slot: 'a0', f: 'c4', t: 'bob', k: 't' }], { from: 'c4', target: { owner: 'bob', card: 'c9' }, kind: 'b', me: 'al' }).slot, 'a1');
same('the same arrow twice is refused', addArrow([{ slot: 'a0', f: 'c4', t: 'bob', k: 't' }], { from: 'c4', target: { owner: 'bob' }, kind: 't', me: 'al' }).error, 'That arrow is already there.');
same('a card cannot aim at itself, but at a card of the same number of another player', [addArrow([], { from: 'c4', target: { owner: 'al', card: 'c4' }, kind: 't', me: 'al' }).error, addArrow([], { from: 'c4', target: { owner: 'bob', card: 'c4' }, kind: 't', me: 'al' }).slot], ['A card can’t aim at itself.', 'a0']);
const full = Array.from({ length: MAX_ARROWS }, (_, n) => ({ slot: `a${n}`, f: 'c1', t: `p${n}`, k: 't' }));
same('with every slot used a new arrow is refused', addArrow(full, { from: 'c1', target: { owner: 'bob' }, kind: 't', me: 'al' }).error, '12 arrows at most. Clear some first.');
same('the arrows from a card that left', arrowsFrom([{ slot: 'a0', f: 'c1' }, { slot: 'a1', f: 'c2' }, { slot: 'a2', f: 'c1' }], 'c1'), ['a0', 'a2']);
const path = curvePath({ left: 0, top: 0, width: 20, height: 20 }, { left: 200, top: 0, width: 20, height: 20 });
same('a curve from the middle of one box to the near edge of the other', [path.d.startsWith('M 10 10 Q '), path.end], [true, { x: 196, y: 10 }]);
same('to the pointer it ends at the pointer', curvePath({ left: 0, top: 0, width: 20, height: 20 }, { x: 110, y: 10 }).end, { x: 110, y: 10 });
same('no box, no path; the same place, no path', [curvePath(null, { x: 1, y: 1 }), curvePath({ left: 0, top: 0, width: 20, height: 20 }, { x: 10, y: 10 })], [null, null]);

if (failed) { console.error(`${failed} of ${count} target arrow checks FAILED.`); process.exit(1); }
console.log(`All ${count} target arrow checks passed.`);
