// Rearranging the cards of a pile window (Kevin, 2026-12-02): drag a card within the window of the library, graveyard or exile and a line shows where it will go; let go and
// onMove(uid, targetUid, after) puts it before (or after) that card. A card dragged out of the window is the table's drag instead (src/board-drag.js), and this one stops.
const DISTANCE = 6;
export function mountViewerReorder({ root, onMove, isEnabled = () => true }) {
  let press = null; // { uid, x, y, active }
  const line = document.createElement('div');
  line.className = 'viewer-drop-line';
  line.hidden = true;
  document.body.append(line);
  const windowOf = () => root.querySelector('.viewer-window');
  const inside = (event) => { const r = windowOf()?.getBoundingClientRect(); return Boolean(r) && event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom; };
  // the card the pointer is nearest to, and whether it goes after it (the right half of that card)
  const spotAt = (event) => {
    let best = null;
    for (const card of root.querySelectorAll('.card[data-uid]')) {
      if (card.dataset.uid === press.uid) continue;
      const r = card.getBoundingClientRect();
      if (r.width === 0) continue;
      const d = Math.hypot(event.clientX - (r.left + r.width / 2), event.clientY - (r.top + r.height / 2));
      if (!best || d < best.d) best = { d, card, r, after: event.clientX > r.left + r.width / 2 };
    }
    return best;
  };
  const end = () => { if (press?.element) press.element.classList.remove('reordering'); press = null; line.hidden = true; };
  root.addEventListener('pointerdown', (event) => {
    const card = event.button === 0 && event.pointerType !== 'touch' && !event.shiftKey ? event.target.closest('.card[data-uid]') : null;
    press = card && isEnabled() ? { uid: card.dataset.uid, element: card, x: event.clientX, y: event.clientY, active: false } : null;
  });
  document.addEventListener('pointermove', (event) => {
    if (!press) return;
    if (!inside(event)) { if (press.active) { press.element.classList.remove('reordering'); line.hidden = true; press.active = false; press.left = true; } return; }
    if (press.left) return; // (once carried out of the window it stays the table's drag)
    if (!press.active && Math.hypot(event.clientX - press.x, event.clientY - press.y) < DISTANCE) return;
    press.active = true;
    press.element.classList.add('reordering');
    const spot = spotAt(event);
    if (!spot) { line.hidden = true; return; }
    press.spot = spot;
    Object.assign(line.style, { left: `${(spot.after ? spot.r.right : spot.r.left) - 2}px`, top: `${spot.r.top}px`, height: `${spot.r.height}px` });
    line.hidden = false;
  }, true);
  document.addEventListener('pointerup', (event) => {
    const done = press;
    end();
    if (!done?.active || !done.spot || !inside(event)) return;
    const stop = (click) => { click.stopPropagation(); click.preventDefault(); };
    document.addEventListener('click', stop, { capture: true, once: true }); // (the click that ends a drag does not select the card)
    setTimeout(() => document.removeEventListener('click', stop, true), 0);
    onMove(done.uid, done.spot.card.dataset.uid, done.spot.after);
  }, true);
  document.addEventListener('pointercancel', end, true);
}
