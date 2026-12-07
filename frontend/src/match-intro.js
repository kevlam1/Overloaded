// The start of a match (Kevin, 2026-12-01: "WAY too many things are happening at once"): the table glides in from above, fast at first and
// then slowing, and then the view pans to your part of the table, where the opening hand is drawn (src/opening-hand.js). After the hand is kept
// the view goes back to the whole table. Only a transform on the stage changes, so nothing on the page moves for real. The stage is the table itself
// (Kevin, 2026-12-01: "the literal table itself, not the outside ui"): the players' areas (#seats-stage) or the solo battlefield (#my-board); the Shared
// view's plane has its own camera (arrive and showMine in src/plane-camera.js).
// Under prefers-reduced-motion, and in the browser checks (window.__overloadedNoOpening), it does nothing and every promise is settled at once.
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const off = () => reduced() || window.__overloadedNoOpening || typeof Element.prototype.animate !== 'function';

export const GLIDE_MS = 1600;
export const PAN_MS = 900;
export const BACK_MS = 600;
const GLIDE_EASE = 'cubic-bezier(0.33, 1, 0.68, 1)'; // a cubic ease-out: quick at first, then a long slow settle
const PAN_EASE = 'cubic-bezier(0.45, 0, 0.2, 1)';
const MAX_ZOOM = 1.35;
const FILL_MAX_ZOOM = 3; // (fill: only a safety limit; the window decides)
const MIN_ZOOM = 1.2; // (an area as wide as the window still gets a little closer, or there would be no pan at all)

export function mountCamera(stage) {
  let now = 'none'; // the transform the stage is held at
  let running = null;
  const done = (animation) => animation.finished.catch(() => {});
  function move(keyframes, options) {
    if (!stage || off()) return Promise.resolve();
    running?.cancel();
    stage.style.transformOrigin = '0 0';
    running = stage.animate(keyframes, { fill: 'forwards', ...options });
    return done(running);
  }
  // The camera comes down onto the table from straight above it: the table starts small in the middle and grows out toward its corners (Kevin, 2026-12-02: it
  // used to come down from the top of the window, which was not right).
  function glideIn() {
    if (!stage || off()) return Promise.resolve();
    now = 'none';
    const box = stage.getBoundingClientRect();
    const far = 0.4;
    const start = `translate(${((1 - far) * box.width) / 2}px, ${((1 - far) * box.height) / 2}px) scale(${far})`; // (scaled about the middle; the stage turns about its top left corner)
    const animation = move([{ transform: start, opacity: 0 }, { opacity: 1, offset: 0.25 }, { transform: 'none', opacity: 1 }], { duration: GLIDE_MS, easing: GLIDE_EASE });
    // (once down, nothing is left on the stage: a held transform animation would make it the box its fixed pieces are placed in)
    return animation.then(() => { if (now === 'none') { running?.cancel(); running = null; stage.style.transformOrigin = ''; } });
  }
  // The view moves to `target` (an element inside the stage) and zooms in on it a little, never past the edges of the stage.
  // fill (Kevin, 2026-12-06, entry 444: four players in Grid view, "please zoom in more into your personal playmat"): as close as the area still fits the window, not stopped at MAX_ZOOM
  // corner (Kevin, 2026-12-07, four players in Grid view, with a drawing: "the zoom should keep the corner and extend the outside"): the area's outer corner, the one in the corner of the
  // table, stays where it is, and the area grows out of it until it fills the table; the other areas go out past the edges. The way back is release(), as before.
  function panTo(target, { fill = false, corner = false } = {}) {
    if (!stage || !target || off()) return Promise.resolve();
    running?.cancel(); // (measured with nothing applied)
    const area = target.getBoundingClientRect();
    const box = stage.getBoundingClientRect();
    if (!area.width || !box.width) return Promise.resolve();
    if (corner) {
      const right = area.left + area.width / 2 > box.left + box.width / 2; // (which corner of the table the area is in)
      const bottom = area.top + area.height / 2 > box.top + box.height / 2;
      const px = (right ? area.right : area.left) - box.left; // the outer corner, in the stage's own pixels
      const py = (bottom ? area.bottom : area.top) - box.top;
      const zoom = Math.max(1, Math.min(box.width / area.width, box.height / area.height)); // (the area fills the table across or down, whichever comes first: none of it is cut off)
      const from = now;
      now = `translate(${px * (1 - zoom)}px, ${py * (1 - zoom)}px) scale(${zoom})`; // (the stage turns about its top left: this keeps the point (px, py) where it is)
      return move([{ transform: from }, { transform: now }], { duration: PAN_MS, easing: PAN_EASE });
    }
    const zoom = Math.max(MIN_ZOOM, Math.min(fill ? FILL_MAX_ZOOM : MAX_ZOOM, (window.innerWidth * 0.96) / area.width, (window.innerHeight * 0.96) / area.height));
    const centreX = area.left + area.width / 2 - box.left;
    const centreY = area.top + area.height / 2 - box.top;
    const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
    const x = clamp(window.innerWidth / 2 - box.left - zoom * centreX, box.width * (1 - zoom), 0);
    const y = clamp(window.innerHeight / 2 - box.top - zoom * centreY, box.height * (1 - zoom), 0);
    const from = now;
    now = `translate(${x}px, ${y}px) scale(${zoom})`;
    return move([{ transform: from }, { transform: now }], { duration: PAN_MS, easing: PAN_EASE });
  }
  // Back to the whole table, and the stage is left with no transform at all.
  async function release() {
    if (!stage) return;
    if (now !== 'none' && !off()) {
      const from = now;
      now = 'none';
      await move([{ transform: from }, { transform: 'none' }], { duration: BACK_MS, easing: PAN_EASE });
    }
    now = 'none';
    running?.cancel();
    running = null;
    stage.style.transformOrigin = '';
  }
  return { glideIn, panTo, release, active: () => running !== null };
}
