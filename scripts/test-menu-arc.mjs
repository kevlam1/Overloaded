// The arc menu's places (shared/menu-arc.mjs; Kevin, 2026-12-19: design E2 of the card menu canvas, lower and closer to the card): a card's lines on a dotted arc
// beside it, an even gap apart, the nearest one close to its side but none over it, on the left when the right has no room, inside the window, and the usual list when they don't fit.
// node scripts/test-menu-arc.mjs
import { ARC, arcFits, arcLayout } from '../shared/menu-arc.mjs';

let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) { failures.push(label); console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); } };
const near = (a, b, within = 0.5) => Math.abs(a - b) <= within;

const room = { width: 1366, height: 768 };
const card = { left: 500, top: 300, right: 600, bottom: 440 }; // a 100 x 140 card in the middle of the window
const three = arcLayout({ card, widths: [110, 140, 100], room });

// a card with room all round: three lines on its right
check('three lines go on the right of a card with room', three?.side === 'right');
const level = (layout, box) => layout.lines.filter((line) => line.bottom > box.top && line.top < box.bottom); // the lines level with the card
check('the nearest line level with the card starts `clear` px from its side', near(Math.min(...level(three, card).map((line) => line.left)), card.right + ARC.clear), `${Math.min(...level(three, card).map((line) => line.left))}`);
check('every icon sits on the circle', three.lines.every((line) => near(Math.hypot(line.x - three.cx, line.y - three.cy), three.radius, 0.01)));
check('the lines are an even gap apart, top to bottom', near(three.lines[1].y - three.lines[0].y, ARC.gap, 0.01) && near(three.lines[2].y - three.lines[1].y, ARC.gap, 0.01));
check('the arc bows away from the card (its middle line is the farthest)', three.lines[1].left > three.lines[0].left && three.lines[1].left > three.lines[2].left);
check('the first line is the top one', three.lines[0].y < three.lines[1].y && three.lines[1].y < three.lines[2].y);
check('the arc is level with the card\u2019s middle', near(three.lines[1].y, (card.top + card.bottom) / 2));
check('no line covers the card', three.lines.every((line) => line.left >= card.right + ARC.clear - 0.01 || line.bottom <= card.top || line.top >= card.bottom));
check('the dotted arc starts above the first line (where the lines slide in from)', three.start < three.lines[0].angle && near(three.radius * (three.lines[0].angle - three.start), ARC.tail, 0.01));
check('the dotted arc ends below the last line', three.end > three.lines[2].angle && near(three.radius * (three.end - three.lines[2].angle), ARC.tail, 0.01));
check('the arc path goes clockwise from the top end on the right', three.sweep === 1 && three.path.startsWith('M ') && three.path.includes(' 0 0 1 '));

// a card at the window's right edge: the lines go on its left, mirrored
const atRight = arcLayout({ card: { left: 1250, top: 300, right: 1350, bottom: 440 }, widths: [110, 140, 100], room });
check('a card at the right edge gets its lines on its left', atRight.side === 'left');
check('on the left, the nearest line level with the card ends `clear` px from its side', near(Math.max(...level(atRight, { top: 300, bottom: 440 }).map((line) => line.right)), 1250 - ARC.clear), `${Math.max(...level(atRight, { top: 300, bottom: 440 }).map((line) => line.right))}`);
check('on the left, the lines still come top first', atRight.lines[0].y < atRight.lines[2].y);
check('on the left, every line is inside the window', atRight.lines.every((line) => line.left >= ARC.margin && line.right <= room.width - ARC.margin));
check('on the left, the arc path goes anticlockwise from the top end', atRight.sweep === 0 && atRight.start > Math.PI);

// a card in the hand, at the bottom of the window: the arc moves up
const inHand = arcLayout({ card: { left: 500, top: 670, right: 580, bottom: 782 }, widths: [110, 140, 100, 90, 120], room });
check('a card at the bottom gets its arc moved up into the window', inHand.lines.every((line) => line.top >= ARC.margin - 0.01 && line.bottom <= room.height - ARC.margin + 0.01));
const atTop = arcLayout({ card: { left: 500, top: -20, right: 600, bottom: 120 }, widths: [110, 140, 100, 90, 120], room });
check('a card at the top gets its arc moved down into the window', atTop.lines.every((line) => line.top >= ARC.margin - 0.01));

// seven lines: a bigger circle, so the arc does not curl round the card
const seven = arcLayout({ card, widths: [100, 100, 100, 100, 100, 100, 100], room });
check('seven lines curl no more than maxAngle from the middle', Math.abs(seven.lines[0].angle) <= ARC.maxAngle + 1e-9 && Math.abs(seven.lines[6].angle) <= ARC.maxAngle + 1e-9);
check('seven lines still cover no part of the card', seven.lines.every((line) => line.left >= card.right + ARC.clear - 0.01 || line.bottom <= card.top || line.top >= card.bottom));
check('seven lines do not overlap one another', seven.lines.every((line, index) => index === 0 || line.top >= seven.lines[index - 1].bottom - 0.01));

// when the arc does not fit: the usual list
check('eight lines are the usual list', arcLayout({ card, widths: Array(8).fill(100), room }) === null && !arcFits(8, room.height));
check('a window too short for the lines is the usual list', !arcFits(5, 150) && arcLayout({ card, widths: Array(5).fill(100), room: { width: 1366, height: 150 } }) === null);
check('one line is an arc too', arcFits(1, room.height) && arcLayout({ card, widths: [90], room })?.lines.length === 1);

if (failures.length) { console.log(`${failures.length} of ${checks} arc menu checks FAILED.`); process.exit(1); }
console.log(`All ${checks} arc menu checks passed.`);
