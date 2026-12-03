// The window of a Cascade or a Reveal until (shared/library-reveal.mjs, Kevin 2026-12-02): the revealed cards beside the library, the card that stopped the reveal
// marked, and the choices for it (Cast or No for a cascade; Hand, Battlefield, Graveyard or No for a reveal). Nothing is moved until a choice is made.
import { imageUrl } from '../../shared/card-image.mjs';

const make = (tag, className, text) => { const element = document.createElement(tag); if (className) element.className = className; if (text !== undefined) element.textContent = text; return element; };
let current = null;

// title: the heading ("Cascade 4 (1/3)"). cards: the revealed cards, top first. hit: the card that stopped it, or null. choices: [{ id, label }] for the hit.
// rest: whether to offer where the others go (bottom, graveyard). anchor: the library, to sit beside. Resolves { choice, rest } (choice null: none kept).
export function openRevealWindow({ title, cards, hit, choices, rest = false, anchor = null }) {
  current?.finish({ choice: null, rest: 'bottom' });
  return new Promise((resolve) => {
    const box = make('div', 'reveal-window');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', title);
    box.append(make('h2', 'reveal-title', title));
    box.append(make('p', 'reveal-note', hit ? `${cards.length - 1} skipped, then ${hit.n}.` : `No match in ${cards.length} cards.`));
    const list = make('ol', 'reveal-list');
    for (const card of cards) {
      const item = make('li', `reveal-card${card === hit ? ' hit' : ''}`);
      item.title = card.n;
      const id = card.p ?? card.i;
      if (id) { const img = make('img'); img.alt = card.n; img.width = 110; img.height = 154; img.src = imageUrl(id, 'normal'); img.addEventListener('error', () => img.remove(), { once: true }); item.append(img); }
      item.append(make('span', 'reveal-name', card.n));
      list.append(item);
    }
    box.append(list);
    let restPick = null;
    if (rest && cards.length > (hit ? 1 : 0)) {
      const label = make('label', 'reveal-rest', 'Others to ');
      restPick = make('select');
      for (const [value, text] of [['bottom', 'bottom (random)'], ['graveyard', 'graveyard']]) { const option = make('option', '', text); option.value = value; restPick.append(option); }
      label.append(restPick);
      box.append(label);
    }
    const buttons = make('div', 'reveal-buttons');
    for (const choice of hit ? choices : []) { const button = make('button', `reveal-choice${choice.yes ? ' yes' : ''}`, choice.label); button.type = 'button'; button.dataset.choice = choice.id; button.addEventListener('click', () => finish({ choice: choice.id })); buttons.append(button); }
    const no = make('button', 'reveal-choice no', hit ? '✗ No' : 'Done'); no.type = 'button'; no.dataset.choice = 'no';
    no.addEventListener('click', () => finish({ choice: null }));
    buttons.append(no);
    box.append(buttons);
    document.body.append(box);
    place(box, anchor);
    const onKey = (event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); finish({ choice: null }); } };
    document.addEventListener('keydown', onKey, true);
    function finish(result) {
      if (current?.box !== box) return;
      current = null;
      document.removeEventListener('keydown', onKey, true);
      box.remove();
      resolve({ choice: result.choice, rest: result.rest ?? restPick?.value ?? 'bottom' });
    }
    current = { box, finish };
    (buttons.querySelector('.yes') ?? no).focus({ preventScroll: true });
  });
}

// Beside the library: on its right when there is room, else on its left; kept inside the window.
function place(box, anchor) {
  const rect = anchor?.getBoundingClientRect?.();
  const width = box.offsetWidth;
  const height = box.offsetHeight;
  let left = rect ? (rect.right + 8 + width <= innerWidth ? rect.right + 8 : rect.left - 8 - width) : (innerWidth - width) / 2;
  let top = rect ? rect.bottom - height : (innerHeight - height) / 2;
  left = Math.max(8, Math.min(innerWidth - width - 8, left));
  top = Math.max(8, Math.min(innerHeight - height - 8, top));
  box.style.left = `${left}px`;
  box.style.top = `${top}px`;
}
