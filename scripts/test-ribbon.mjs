// Checks shared/ribbon.mjs (the shape every arrow is drawn with) along a square-cornered route like the stack window's, and shared/arrow-geometry.mjs routePoints (log entry 441).
import { ribbonOf } from '../shared/ribbon.mjs';
import { routePoints, arrowPath } from '../shared/arrow-geometry.mjs';

let failed = 0; let count = 0;
const same = (name, got, want) => { count += 1; if (JSON.stringify(got) !== JSON.stringify(want)) { failed += 1; console.error(`FAILED CHECK: ${name}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`); } };
const pairs = (d) => { const n = d.match(/-?\d+(\.\d+)?/g).map(Number); return Array.from({ length: n.length / 2 }, (_, i) => ({ x: n[2 * i], y: n[2 * i + 1] })); };

const path = arrowPath({ left: 0, top: 0, right: 100, bottom: 40 }, { kind: 'card', rect: { left: 400, top: 200, right: 460, bottom: 280 } });
const route = routePoints(path.points);
same('the route starts and ends where the arrow does', [route[0], route.at(-1)], [path.points[0], path.points.at(-1)]);
same('a rounded corner is cut into steps (more points than corners)', route.length > path.points.length, true);
const ribbon = ribbonOf(route, { size: 0.6 });
same('the ribbon along it is one closed shape, its tip at the end of the route', [ribbon.body.match(/M /g).length, pairs(ribbon.body).some((q) => q.x === path.end.x && q.y === path.end.y)], [1, true]);
same('it has chevrons, and they move with the phase', [ribbon.marks.length > 0, ribbon.marks !== ribbonOf(route, { size: 0.6, phase: 9 }).marks], [true, true]);
same('size makes it smaller', ribbonOf(route, { size: 0.6 }).origin.r < ribbonOf(route, { size: 1 }).origin.r, true);
same('plates: several pieces, no chevrons', [ribbonOf(route, { kind: 'plates' }).body.match(/M /g).length > 3, ribbonOf(route, { kind: 'plates' }).marks], [true, '']);
{ // a route that turns 10 pixels before its end: the head is no longer than that last run, so its wings are behind the tip by at most about 10 pixels
  const hook = ribbonOf([{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 200 }, { x: 290, y: 200 }]);
  const tipX = 290; const wings = pairs(hook.body).filter((q) => Math.abs(q.y - 200) > 2 && q.y > 150 && q.x < 300);
  same('a head on a short last run is short, and points along it', wings.every((q) => q.x <= tipX + 12), true);
}
{ // the short arrow between two cards of the stack window (2026-12-06 screenshot: its head sat on the bend, one wing sticking up past it)
  const p = arrowPath({ left: 1029, right: 1175, top: 430, bottom: 632 }, { kind: 'item', rect: { left: 1029, right: 1175, top: 212, bottom: 415 } });
  const lane = p.points[1].x; // the bend starts 7 pixels before the lane (CORNER)
  const points = pairs(ribbonOf(routePoints(p.points), { size: 0.6 }).body);
  const tip = points.findIndex((q) => q.x === p.end.x && q.y === p.end.y);
  same('...its head (the tip and both wings) is all on the straight piece before the bend', [points[tip - 1], points[tip], points[tip + 1]].every((q) => q.x < lane - 7), true);
}
same('fewer than two points, or all in one place: nothing', [ribbonOf([]), ribbonOf([{ x: 1, y: 1 }, { x: 1, y: 1 }]), routePoints(null)], [null, null, []]);

if (failed) { console.error(`${failed} of ${count} ribbon checks FAILED.`); process.exit(1); }
console.log(`All ${count} ribbon checks passed.`);
