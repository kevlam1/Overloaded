// The window that shows another player's library or hand after they allowed it (shared/peek.mjs, Kevin 2026-12-02): their cards as they were when they said yes,
// the top of the library first, read-only. Close (or Escape, or a click outside) closes it and tells the page, which removes the record.
import { dragByTitle } from './drag-title.js';
import { imageUrl } from '../../shared/card-image.mjs';

const make = (tag, className, text) => { const element = document.createElement(tag); if (className) element.className = className; if (text !== undefined) element.textContent = text; return element; };
let current = null;

export function showPeek({ title, cards, onClose = () => {} }) {
  current?.close();
  const layer = make('div', 'peek-layer');
  const box = make('div', 'peek-window');
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', title);
  const head = make('div', 'peek-head');
  const close = make('button', 'peek-close', 'Close'); close.type = 'button';
  head.append(make('h2', 'peek-title', title), close);
  dragByTitle(box, head); // (its title drags it: Kevin, 2026-12-05, entry 414)
  const list = make('ol', 'peek-list');
  for (const card of cards) {
    const item = make('li', 'peek-card');
    item.title = card.n;
    const id = card.p ?? card.i;
    if (id) {
      const img = make('img');
      img.alt = card.n; img.loading = 'lazy'; img.width = 146; img.height = 204;
      img.src = imageUrl(id, 'normal');
      img.addEventListener('error', () => { img.remove(); item.classList.add('no-picture'); }, { once: true });
      item.append(img);
    } else item.classList.add('no-picture');
    item.append(make('span', 'peek-name', card.n));
    list.append(item);
  }
  box.append(head, cards.length ? list : make('p', 'peek-empty', 'No cards.'));
  layer.append(box);
  document.body.append(layer);
  const onKey = (event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); finish(); } };
  function finish() {
    if (current?.layer !== layer) return;
    current = null;
    document.removeEventListener('keydown', onKey, true);
    layer.remove();
    onClose();
  }
  close.addEventListener('click', finish);
  layer.addEventListener('pointerdown', (event) => { if (event.target === layer) finish(); });
  document.addEventListener('keydown', onKey, true);
  current = { layer, close: finish };
  close.focus({ preventScroll: true });
  return { close: finish };
}
