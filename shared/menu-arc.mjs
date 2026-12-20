// Where the lines of a card's arc menu go (Kevin, 2026-12-19: design E2 of the card menu canvas, "the dotted arc grows from the top, then each option slides from
// the top arc"; then "reduce the height and reduce the distance of the arc to the side of the card"). Pure numbers, so Node can test it (scripts/test-menu-arc.mjs);
// frontend/src/menu-arc.js draws it. Each line is a pill whose icon sits on a circle beside the card: the lines are an even `gap` apart from top to bottom (so they never
// overlap, however many), the nearest line level with the card `clear` px from its side (the arc bows outward, so that is its top or bottom line), and the dotted arc
// reaches `tail` px past the first and last line along the circle.
// The arc goes on the card's right, or on its left when the right has no room; the whole arc moves up or down to stay inside the window.
export const ARC = Object.freeze({
  height: 34, // a line's height (px)
  gap: 40, // from one line's middle to the next, top to bottom
  radius: 88, // the circle, for a few lines; more lines get a bigger circle so the arc never curls past maxAngle
  maxAngle: 1.0, // radians from the circle's level to its first or last line
  tail: 22, // how far the dotted arc reaches past the first and last line
  clear: 8, // from the card's side to the nearest line level with the card
  lead: 18, // from a line's near end to its icon's middle (3px padding, 1px border, half of a 28px icon: components.css)
  margin: 8, // from the window's edge
  maxLines: 7, // more than this and the menu is the usual list
});

// Whether `count` lines fit on an arc in a window `height` px tall.
export const arcFits = (count, height, arc = ARC) => count >= 1 && count <= arc.maxLines && (count - 1) * arc.gap + arc.height <= height - 2 * arc.margin;

// card: the card's box on screen { left, top, right, bottom }. widths: each line's width in px, first line first (the top one). room: the window { width, height }.
// Returns null when the lines can't go on an arc (arcFits). Otherwise { side, cx, cy, radius, lines, start, end, sweep, path }: the circle's middle (window px), each
// line's { angle, x, y, left, right, top, bottom } (angle in radians from the circle's middle, where its icon sits), the angles where the dotted arc starts (its top end,
// where the lines slide in from) and ends, and the arc as an SVG path drawn around the circle's middle.
export function arcLayout({ card, widths, room, arc = ARC }) {
  const n = widths.length;
  if (!arcFits(n, room.height, arc)) return null;
  const half = ((n - 1) / 2) * arc.gap;
  const radius = Math.max(arc.radius, half / Math.sin(arc.maxAngle));
  const angles = widths.map((width, index) => Math.asin(((index - (n - 1) / 2) * arc.gap) / radius)); // 0 is level with the circle's middle; below it is positive (the window's y grows downward)
  const tail = arc.tail / radius;
  let cy = (card.top + card.bottom) / 2;
  const highest = cy + radius * Math.sin(angles[0]) - arc.height / 2;
  const lowest = cy + radius * Math.sin(angles[n - 1]) + arc.height / 2;
  if (highest < arc.margin) cy += arc.margin - highest;
  else if (lowest > room.height - arc.margin) cy -= lowest - (room.height - arc.margin);

  const place = (side, shift = 0) => {
    const dir = side === 'right' ? 1 : -1;
    const edge = side === 'right' ? card.right + arc.clear : card.left - arc.clear;
    let cx = edge + dir * (arc.lead - radius); // the arc's level point at `edge`; then out until no line level with the card is nearer than that
    let push = -Infinity;
    for (const angle of angles) {
      const y = cy + radius * Math.sin(angle);
      if (y + arc.height / 2 <= card.top || y - arc.height / 2 >= card.bottom) continue; // above or below the card: it may come in closer
      const near = cx + dir * (radius * Math.cos(angle) - arc.lead);
      push = Math.max(push, dir * (edge - near));
    }
    cx += dir * (push === -Infinity ? 0 : push) + shift;
    const lines = angles.map((angle, index) => {
      const x = cx + dir * radius * Math.cos(angle);
      const y = cy + radius * Math.sin(angle);
      const near = x - dir * arc.lead;
      const far = near + dir * widths[index];
      return { angle: side === 'right' ? angle : Math.PI - angle, x, y, left: Math.min(near, far), right: Math.max(near, far), top: y - arc.height / 2, bottom: y + arc.height / 2 };
    });
    const tooFarLeft = Math.max(0, arc.margin - Math.min(...lines.map((line) => line.left)));
    const tooFarRight = Math.max(0, Math.max(...lines.map((line) => line.right)) - (room.width - arc.margin));
    return { side, cx, lines, over: tooFarLeft + tooFarRight, tooFarLeft, tooFarRight };
  };
  let chosen = place('right');
  if (chosen.over > 0) { const left = place('left'); if (left.over < chosen.over) chosen = left; }
  if (chosen.over > 0) chosen = place(chosen.side, chosen.tooFarLeft - chosen.tooFarRight); // no side has room: moved inside the window, even over the card

  const right = chosen.side === 'right';
  const start = right ? angles[0] - tail : Math.PI - (angles[0] - tail);
  const end = right ? angles[n - 1] + tail : Math.PI - (angles[n - 1] + tail);
  const sweep = right ? 1 : 0; // along the circle from the top end to the bottom end: clockwise on the right, anticlockwise on the left
  const at = (angle) => `${(radius * Math.cos(angle)).toFixed(2)} ${(radius * Math.sin(angle)).toFixed(2)}`;
  const path = `M ${at(start)} A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 0 ${sweep} ${at(end)}`;
  return { side: chosen.side, cx: chosen.cx, cy, radius, lines: chosen.lines, start, end, sweep, path };
}
