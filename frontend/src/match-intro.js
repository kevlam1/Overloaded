// The start of a match (Kevin, 2026-12-01: "WAY too many things are happening at once"): the table glides in from above, fast at first and
// then slowing, and then the view pans to your part of the table, where the opening hand is drawn (src/opening-hand.js). After the hand is kept
// the view goes back to the whole table. Only a transform on the stage (the game's element) changes, so nothing on the page moves for real.
// Under prefers-reduced-motion, and in the browser checks (window.__overloadedNoOpening), it does nothing and every promise is settled at once.
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const off = () => reduced() || window.__overloadedNoOpening || typeof Element.prototype.animate !== 'function';

export const GLIDE_MS = 1300;
export const PAN_MS = 900;
export const BACK_MS = 600;
const GLIDE_EASE = 'cubic-bezier(0.12, 0.75, 0.2, 1)'; // quick at first, then a long slow settle
const PAN_EASE = 'cubic-bezier(0.45, 0, 0.2, 1)';
const MAX_ZOOM = 1.35;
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
  // The table comes down from above the window.
  function glideIn() {
    if (!stage || off()) return Promise.resolve();
    now = 'none';
    const animation = move([{ transform: 'translateY(-85vh) scale(0.94)', opacity: 0.15 }, { transform: 'none', opacity: 1 }], { duration: GLIDE_MS, easing: GLIDE_EASE });
    // (once down, nothing is left on the stage: a held transform animation would make it the box its fixed pieces are placed in)
    return animation.then(() => { if (now === 'none') { running?.cancel(); running = null; stage.style.transformOrigin = ''; } });
  }
  // The view moves to `target` (an element inside the stage) and zooms in on it a little, never past the edges of the stage.
  function panTo(target) {
    if (!stage || !target || off()) return Promise.resolve();
    running?.cancel(); // (measured with nothing applied)
    const area = target.getBoundingClientRect();
    const box = stage.getBoundingClientRect();
    if (!area.width || !box.width) return Promise.resolve();
    const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, (window.innerWidth * 0.96) / area.width, (window.innerHeight * 0.96) / area.height));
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
