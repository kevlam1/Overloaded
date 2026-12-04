// Press and hold to type a number (2026-12-03 feedback: "holding player health I still can't change"): a life total or commander damage held for `ms` runs onHold(event).
// After a short wait a circle fills round the pointer, as when holding a pile, so a player sees the hold coming (nothing showed before, and a press let go early did nothing).
// The press may wobble a little: only a move of more than SLOP pixels, letting go or a cancel stops it (a number on the zoomed-out table is about 14 by 9 pixels, so
// stopping when the pointer left the element made holds fail). The element gets data-held="1" once the hold has run, so the click that ends it can be ignored.
const SVG = 'http://www.w3.org/2000/svg';
const RING_DELAY_MS = 250; // (a click is quicker: the circle shows only once the press is clearly a hold)
const SLOP = 10;

function ringAt(x, y, ms) {
  const ring = document.createElementNS(SVG, 'svg');
  for (const [name, value] of [['class', 'stack-hold-ring holding'], ['width', '44'], ['height', '44'], ['viewBox', '0 0 44 44'], ['fill', 'none'], ['aria-hidden', 'true']]) ring.setAttribute(name, value);
  ring.style.position = 'fixed';
  ring.style.zIndex = '90';
  ring.style.left = `${x - 22}px`;
  ring.style.top = `${y - 22}px`;
  ring.style.setProperty('--hold', `${ms}ms`);
  for (const name of ['track', 'fill']) {
    const circle = document.createElementNS(SVG, 'circle');
    for (const [key, value] of [['class', name], ['cx', '22'], ['cy', '22'], ['r', '18'], ['fill', 'none']]) circle.setAttribute(key, value);
    ring.append(circle);
  }
  document.body.append(ring);
  return ring;
}

export function holdPress(element, onHold, ms) {
  let press = null; // { x, y, timer, ringTimer, ring }
  const stop = () => {
    if (!press) return;
    clearTimeout(press.timer);
    clearTimeout(press.ringTimer);
    press.ring?.remove();
    press = null;
    window.removeEventListener('pointermove', onMove, true);
    window.removeEventListener('pointerup', stop, true);
    window.removeEventListener('pointercancel', stop, true);
  };
  const onMove = (event) => { if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > SLOP) stop(); };
  element.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    stop();
    event.stopPropagation(); // (the table under a pill must not start a rectangle or a drag)
    const { clientX: x, clientY: y } = event;
    press = { x, y, ring: null };
    press.ringTimer = setTimeout(() => { if (press) press.ring = ringAt(x, y, Math.max(100, ms - RING_DELAY_MS)); }, Math.min(RING_DELAY_MS, ms));
    press.timer = setTimeout(() => { stop(); element.dataset.held = '1'; onHold(event); }, ms);
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', stop, true);
    window.addEventListener('pointercancel', stop, true);
  });
}
