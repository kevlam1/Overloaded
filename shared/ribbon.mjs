// The ribbon shape every arrow on the table is drawn with (Kevin, 2026-12-06: "much better than thin weak arrows, but something more curved, thicker almost ribbon like and
// animated"; log entries 440 and 441). Plain geometry with no browser code, so Node can test it (scripts/test-ribbon.mjs). The arrow's route is a list of points close together
// (a curve or a path with rounded corners, cut into short steps); the ribbon follows it: thin at the start, wide before a large head, with marks that flow toward the end.
//   kind 'solid'   one closed shape with chevrons on it (Choose Target, the stack's arrows);
//   kind 'plates'  the ribbon cut into plates, the head on its own (Block Target).
// phase is how far the marks have moved, in pixels (0 = still). size scales every number of the size (a short route scales it down further, to 55% at most).
// dims overrides any of RIBBON's numbers (an attack arrow is thin with a large head, shared/combat.mjs); taper is how far from the start the body reaches its full width
// (default: all the way to the head; a short taper with tail 0 gives a sharp point at the start). taperShare is the same as a share of the body's length (0.45: the
// first 45%), and ease 'out' widens it fast at first and gently at the end. sweep (in dims) is how far the wings sweep back behind the head's base, as a share of its length.
// marks 'open' draws the chevrons as open lines to be stroked, only where the body is wide enough to hold one (the attack arrow, 2026-12-19).
// Returns { body, marks, origin: { x, y, r } } (body and marks SVG path text), or null. A solid ribbon also gives shaft (the body without the head, running half a pixel
// under it), head (the head alone, meeting the shaft on a straight cut across its base) and base (the middle of that cut), to paint the two differently.
export const RIBBON = { tail: 6, neck: 22, headLength: 34, headWidth: 48, chevronGap: 34, plate: 20, plateGap: 7, sweep: 0.18 };

const r1 = (n) => Math.round(n * 10) / 10;
const pts = (list) => list.map((q) => `${r1(q.x)} ${r1(q.y)}`).join(' L ');

// Points along a route by distance: at(s) gives the point s pixels along it, its direction u and the normal n (u turned a quarter to the left).
export function alongPoints(points) {
  const list = points.filter((q, i) => i === 0 || Math.hypot(q.x - points[i - 1].x, q.y - points[i - 1].y) > 0.01);
  if (list.length < 2) return null;
  const lengths = [0];
  for (let i = 1; i < list.length; i += 1) lengths.push(lengths[i - 1] + Math.hypot(list[i].x - list[i - 1].x, list[i].y - list[i - 1].y));
  const total = lengths.at(-1);
  const at = (distance) => {
    const s = Math.min(total, Math.max(0, distance));
    let i = 1;
    while (i < list.length - 1 && lengths[i] < s) i += 1;
    const f = (s - lengths[i - 1]) / ((lengths[i] - lengths[i - 1]) || 1);
    const dx = list[i].x - list[i - 1].x; const dy = list[i].y - list[i - 1].y; const d = Math.hypot(dx, dy) || 1;
    return { p: { x: list[i - 1].x + dx * f, y: list[i - 1].y + dy * f }, u: { x: dx / d, y: dy / d }, n: { x: -dy / d, y: dx / d } };
  };
  return { total, at, end: list.at(-1) };
}

export function ribbonOf(points, { kind = 'solid', phase = 0, size = 1, dims = null, taper = null, taperShare = null, ease = null, marks: markStyle = 'filled' } = {}) {
  const route = alongPoints(points ?? []);
  if (!route || route.total < 1) return null;
  const { total, at } = route;
  const scale = size * Math.min(1, Math.max(0.55, total / 260));
  const sizes = { ...RIBBON, ...(dims ?? {}) };
  const [tail, neck, fullHead, fullWidth] = [sizes.tail, sizes.neck, sizes.headLength, sizes.headWidth].map((n) => n * scale);
  // the head fits on the route's last straight run (a square-cornered route may turn just before its end: a longer head would sit on the bend), and narrows with it
  const lastWay = at(total).u;
  let run = 0;
  while (run < fullHead && run < total) { const { u: w } = at(total - run - 2); if (w.x * lastWay.x + w.y * lastWay.y < 0.995) break; run += 2; }
  const headLength = Math.max(Math.min(fullHead, run / 1.3), Math.min(fullHead, 5 * scale)); // (1.3: room for the wings, which sweep back behind the head's base)
  const headWidth = fullWidth * headLength / fullHead;
  const base = Math.max(0, total - headLength);
  const reach = Number.isFinite(taperShare) && taperShare > 0 ? base * Math.min(1, taperShare) : Number.isFinite(taper) && taper > 0 ? Math.min(base, taper * scale) : base;
  const grown = (x) => (ease === 'out' ? 1 - (1 - x) ** 2 : Math.pow(x, 0.9));
  const width = (s) => tail + (neck - tail) * grown(Math.min(1, s / (reach || 1)));
  const side = (s, sign) => { const { p, n } = at(s); const w = width(s) / 2 * sign; return { x: p.x + n.x * w, y: p.y + n.y * w }; };
  // the steps along the body: every 6 pixels (close enough for a corner rounded by 7 pixels or more)
  const range = (from, till) => {
    const steps = Math.max(1, Math.ceil((till - from) / 6));
    return Array.from({ length: steps + 1 }, (_, i) => from + (till - from) * i / steps);
  };
  // the head: wings swept back a little from the base, the tip at the end of the route
  const { p: bp, u, n } = at(base);
  const back = headLength * (Number.isFinite(sizes.sweep) ? sizes.sweep : 0.18);
  const wingL = { x: bp.x - u.x * back + n.x * headWidth / 2, y: bp.y - u.y * back + n.y * headWidth / 2 };
  const wingR = { x: bp.x - u.x * back - n.x * headWidth / 2, y: bp.y - u.y * back - n.y * headWidth / 2 };
  const tip = route.end;
  let body;
  let marks = '';
  let parts = {};
  if (kind === 'plates') {
    const pieces = [];
    const step = (sizes.plate + sizes.plateGap) * scale;
    for (let s0 = (phase % step) - step; s0 < base; s0 += step) {
      const from = Math.max(0, s0); const till = Math.min(base - 3 * scale, s0 + sizes.plate * scale);
      if (till - from < 2) continue;
      const span = range(from, till);
      pieces.push(`M ${pts([...span.map((s) => side(s, 1)), ...[...span].reverse().map((s) => side(s, -1))])} Z`);
    }
    pieces.push(`M ${pts([side(base, 1), wingL, tip, wingR, side(base, -1)])} Z`);
    body = pieces.join(' ');
  } else {
    const span = range(0, base);
    body = `M ${pts([...span.map((s) => side(s, 1)), wingL, tip, wingR, ...[...span].reverse().map((s) => side(s, -1))])} Z`;
    const under = range(0, Math.min(total, base + 0.5));
    parts = {
      shaft: `M ${pts([...under.map((s) => side(s, 1)), ...[...under].reverse().map((s) => side(s, -1))])} Z`,
      head: `M ${pts([side(base, 1), wingL, tip, wingR, side(base, -1)])} Z`,
      base: { x: r1(bp.x), y: r1(bp.y) },
    };
    const gap = sizes.chevronGap * scale;
    const chevrons = [];
    for (let s = phase % gap; s < base - 4 * scale; s += gap) {
      if (s < 10 * scale) continue;
      const { p, u: d, n: m } = at(s);
      const point = (along, across) => ({ x: p.x + d.x * along + m.x * across, y: p.y + d.y * along + m.y * across });
      if (markStyle === 'open') { // (an open chevron, stroked: only where the body is at least 60% of its full width, so none crowd the narrow tail)
        if (width(s) < neck * 0.6) continue;
        const h = width(s) * 0.33;
        chevrons.push(`M ${pts([point(-h * 0.6, h), point(h * 0.6, 0), point(-h * 0.6, -h)])}`);
        continue;
      }
      const h = width(s) * 0.38;
      chevrons.push(`M ${pts([point(-h * 0.5, h), point(h * 0.7, 0), point(-h * 0.5, -h), point(0, 0)])} Z`);
    }
    marks = chevrons.join(' ');
  }
  const start = at(0).p;
  return { body, marks, origin: { x: r1(start.x), y: r1(start.y), r: r1(5 * scale) }, ...parts };
}
