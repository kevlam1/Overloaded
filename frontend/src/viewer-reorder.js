// Rearranging the cards of a pile window (Kevin, 2026-12-02): drag a card within the window of the library, graveyard or exile. Since the second request that day it moves
// like a card of the hand: the picture follows the pointer with a little lag and leans as it swings, the other cards slide aside to open its place as it passes, and on letting
// go it glides into that place. onMove(uid, targetUid, after) then puts it before (or after) that card. A card dragged out of the window is the table's drag instead
// (src/board-drag.js), and this one stops. Under prefers-reduced-motion nothing glides or leans.
import { reducedMotion } from './card-fly.js';

const DISTANCE = 6;
const FOLLOW_RATE = 18; // per second: how fast the picture catches up with the pointer
const LEAN_PER_PIXEL = 0.35; // degrees of lean for each pixel it is behind
const MAX_LEAN = 16;
const SLIDE_MS = 180;
const SETTLE_MS = 200;

export function mountViewerReorder({ root, onMove, isEnabled = () => true }) {
  let press = null; // { uid, cell, x, y, active, ghost, grab, pos, target, frame }
  const windowOf = () => root.querySelector('.viewer-window');
  const inside = (event) => { const r = windowOf()?.getBoundingClientRect(); return Boolean(r) && event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom; };
  const cells = () => [...root.querySelectorAll('.viewer-card')];
  const uidOf = (cell) => cell?.querySelector('.card[data-uid]')?.dataset.uid ?? null;

  // the place the pointer is at: the nearest other card, and whether the carried one goes after it (the right half of it)
  const spotAt = (event) => {
    let best = null;
    for (const cell of cells()) {
      if (cell === press.cell) continue;
      const r = cell.getBoundingClientRect();
      if (r.width === 0) continue;
      const d = Math.hypot(event.clientX - (r.left + r.width / 2), event.clientY - (r.top + r.height / 2));
      if (!best || d < best.d) best = { d, cell, after: event.clientX > r.left + r.width / 2 };
    }
    return best;
  };
  // moves the carried card's cell to a new place in the list, and slides every card that moved from where it was (FLIP)
  const slideTo = (spot) => {
    const target = spot.after ? spot.cell.nextElementSibling : spot.cell;
    if (target === press.cell || (spot.after ? spot.cell.nextElementSibling === press.cell : spot.cell.previousElementSibling === press.cell)) return;
    const all = cells();
    const before = new Map(all.map((cell) => [cell, cell.getBoundingClientRect()]));
    spot.cell.parentElement.insertBefore(press.cell, target);
    if (reducedMotion()) return;
    for (const cell of all) {
      if (cell === press.cell) continue;
      const was = before.get(cell);
      const now = cell.getBoundingClientRect();
      const dx = was.left - now.left;
      const dy = was.top - now.top;
      if (dx || dy) cell.animate?.([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: SLIDE_MS, easing: 'cubic-bezier(.2,.8,.3,1)' });
    }
  };
  // the picture that follows the pointer: eases toward it and leans with the lag
  const follow = (time) => {
    if (!press?.ghost) return;
    const last = press.time ?? time;
    const dt = Math.min(0.05, (time - last) / 1000);
    press.time = time;
    const still = reducedMotion();
    const share = still ? 1 : 1 - Math.exp(-FOLLOW_RATE * dt);
    press.pos.x += (press.target.x - press.pos.x) * share;
    press.pos.y += (press.target.y - press.pos.y) * share;
    const lean = still ? 0 : Math.max(-MAX_LEAN, Math.min(MAX_LEAN, (press.target.x - press.pos.x) * LEAN_PER_PIXEL));
    press.ghost.style.transform = `translate(${press.pos.x - press.grab.x}px, ${press.pos.y - press.grab.y}px) rotate(${lean}deg)`;
    press.frame = requestAnimationFrame(follow);
  };
  const start = () => {
    press.active = true;
    const r = press.cell.getBoundingClientRect();
    const ghost = press.cell.cloneNode(true);
    ghost.classList.add('viewer-ghost');
    Object.assign(ghost.style, { width: `${r.width}px`, height: `${r.height}px` });
    document.body.append(ghost);
    press.ghost = ghost;
    press.grab = { x: press.x - r.left, y: press.y - r.top };
    press.pos = { x: press.x, y: press.y };
    press.cell.classList.add('reordering'); // (its place stays open in the list, empty)
    press.frame = requestAnimationFrame(follow);
  };
  const stop = () => {
    if (!press) return;
    cancelAnimationFrame(press.frame);
    press.ghost?.remove();
    press.cell?.classList.remove('reordering');
    press = null;
  };
  root.addEventListener('pointerdown', (event) => {
    const card = event.button === 0 && event.pointerType !== 'touch' && !event.shiftKey ? event.target.closest('.card[data-uid]') : null;
    const cell = card?.closest('.viewer-card');
    press = cell && isEnabled() ? { uid: card.dataset.uid, cell, x: event.clientX, y: event.clientY, active: false, target: { x: event.clientX, y: event.clientY } } : null;
  });
  document.addEventListener('pointermove', (event) => {
    if (!press) return;
    if (press.left) return; // (once carried out of the window it stays the table's drag)
    if (!inside(event)) { if (press.active) { const uid = press.uid; stop(); press = { uid, left: true }; } return; }
    if (!press.active && Math.hypot(event.clientX - press.x, event.clientY - press.y) < DISTANCE) return;
    if (!press.active) start();
    press.target = { x: event.clientX, y: event.clientY };
    const spot = spotAt(event);
    if (spot) slideTo(spot);
  }, true);
  document.addEventListener('pointerup', async (event) => {
    const done = press;
    if (!done?.active || !inside(event)) { if (done?.left) press = null; else stop(); return; }
    const swallow = (click) => { click.stopPropagation(); click.preventDefault(); };
    document.addEventListener('click', swallow, { capture: true, once: true }); // (the click that ends a drag does not select the card)
    setTimeout(() => document.removeEventListener('click', swallow, true), 0);
    // where it ended in the list: after the card before it, or else before the card after it
    const previous = uidOf(done.cell.previousElementSibling);
    const next = uidOf(done.cell.nextElementSibling);
    // glide into its place, then tell the page (press is cleared first, so a new press during the glide is its own)
    press = null;
    cancelAnimationFrame(done.frame);
    if (!reducedMotion() && done.ghost?.animate) {
      const to = done.cell.getBoundingClientRect();
      const from = done.ghost.style.transform;
      await done.ghost.animate([{ transform: from }, { transform: `translate(${to.left}px, ${to.top}px) rotate(0deg)` }], { duration: SETTLE_MS, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' }).finished.catch(() => {});
    }
    done.ghost?.remove();
    done.cell.classList.remove('reordering');
    if (previous) onMove(done.uid, previous, true); else if (next) onMove(done.uid, next, false);
  }, true);
  document.addEventListener('pointercancel', stop, true);
}
