// "Add a card" (2026-11-26 feedback): a window with a search bar over the whole card list (/data/cards.json, the list the site already serves; no Scryfall request), opened from the
// battlefield's right-click menu. Pressing a card calls onAdd({ i, n }) and the page puts it on your battlefield (shared/zones.mjs addCard). It looks like the token window
// (the same picker classes) and stays open so several can be added; Escape or Close ends it.
// Art (Kevin, 2026-12-09, log entry 509: "add the ability to change art printings in Add a card"; since log entry 510 a pencil icon on the card's top corner, Kevin: "instead of a
// dedicated separate art button, lets have an icon button on top of the card, perhaps an editing icon"): each card has a button that opens the deck page's printings window
// (src/printing-picker.js, inside this one); the printing picked is shown on the card and added with it (p, the printing whose picture to draw) until the window closes.
import { loadCardList } from './card-list.js';
import { imageUrl } from '../../shared/card-image.mjs';
import { normalizeName } from '../../shared/card-match.mjs';
import { openPrintingPicker } from './printing-picker.js';
import { makePrintsLoader } from './card-prints.js';

const make = (tag, className, text) => { const element = document.createElement(tag); if (className) element.className = className; if (text !== undefined) element.textContent = text; return element; };
const LIMIT = 60;
let listLoad = null; // (loaded once per page: the list is large)
let names = null; // [normalized name, card] in list order
const printsLoader = makePrintsLoader(); // (a card's printings, fetched when its Art window opens)

// The cards whose name starts with the words first, then those whose name has them anywhere, at most LIMIT.
export function findCards(entries, words) {
  const key = normalizeName(words);
  if (!key) return [];
  const starts = []; const inside = [];
  for (const [name, card] of entries) {
    if (name.startsWith(key)) starts.push(card); else if (inside.length < LIMIT && name.includes(key)) inside.push(card);
    if (starts.length >= LIMIT) break;
  }
  return [...starts, ...inside].slice(0, LIMIT);
}

export function openCardAdder({ root = document.body, onAdd, returnFocus = null }) {
  root.querySelector('.adder-overlay')?.remove();
  const overlay = make('div', 'picker-overlay token-overlay adder-overlay');
  const dialog = make('div', 'picker token-picker card-adder');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', 'Add a card');
  const head = make('div', 'picker-head');
  const close = make('button', 'secondary picker-close', 'Close');
  close.type = 'button';
  const actions = make('div', 'picker-actions');
  actions.append(close);
  head.append(make('h2', '', 'Add a card'), actions);
  const filter = make('input', 'picker-filter');
  filter.type = 'search';
  filter.id = 'card-adder-search';
  filter.placeholder = 'Search every card';
  filter.setAttribute('aria-label', 'Search every card by name');
  filter.autocomplete = 'off';
  filter.spellcheck = false;
  const message = make('p', 'hint picker-message', 'Loading cards...');
  message.setAttribute('role', 'status');
  const grid = make('ul', 'picker-grid token-grid');
  const body = make('div', 'token-body');
  body.append(grid);
  dialog.append(head, filter, message, body);
  overlay.append(dialog);
  root.append(overlay);

  function closeIt() {
    overlay.remove();
    document.removeEventListener('keydown', onKey, true);
    if (returnFocus && returnFocus.isConnected) returnFocus.focus({ preventScroll: true });
  }
  const chosen = new Map(); // card id -> the printing id picked for it while this window is open
  function onKey(event) { if (event.key === 'Escape' && !dialog.querySelector('.picker-overlay')) { event.stopImmediatePropagation(); event.preventDefault(); closeIt(); } } // (the Art window inside handles its own Escape)
  document.addEventListener('keydown', onKey, true);
  close.addEventListener('click', closeIt);
  overlay.addEventListener('pointerdown', (event) => { if (event.target === overlay) closeIt(); });

  function tile(card) {
    const item = make('li', 'token-item adder-item');
    const button = make('button', 'picker-tile token-tile');
    button.type = 'button';
    button.dataset.card = card.i;
    button.title = `${card.n}${card.t ? ': ' + card.t : ''}`;
    button.setAttribute('aria-label', `Add ${card.n}`);
    const art = make('span', 'tile-art');
    art.setAttribute('aria-hidden', 'true');
    const url = imageUrl(chosen.get(card.i) ?? card.i, 'small');
    if (url) { const image = new Image(); image.alt = ''; image.loading = 'lazy'; image.decoding = 'async'; image.draggable = false; image.src = url; image.addEventListener('error', () => { art.replaceChildren(make('span', 'tile-name', card.n)); art.classList.add('noimage'); }); art.append(image); }
    const caption = make('span', 'tile-caption');
    caption.append(make('strong', '', card.n), make('span', '', card.t ?? ''));
    button.append(art, caption);
    button.addEventListener('click', () => {
      const p = chosen.get(card.i);
      try { message.textContent = onAdd({ i: card.i, n: card.n, ...(p ? { p } : {}) }) || `Added ${card.n}.`; message.dataset.error = ''; } catch (error) { message.textContent = error.message; message.dataset.error = '1'; }
    });
    const artButton = make('button', 'adder-art');
    artButton.type = 'button';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    for (const [name, value] of [['viewBox', '0 0 16 16'], ['width', '14'], ['height', '14'], ['fill', 'currentColor'], ['aria-hidden', 'true'], ['focusable', 'false']]) svg.setAttribute(name, value);
    const pencil = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    pencil.setAttribute('d', 'M11.2 1.6a1.2 1.2 0 0 1 1.7 0l1.5 1.5a1.2 1.2 0 0 1 0 1.7L5.6 13.6 1.8 14.6l1-3.8zM10 4.5l1.5 1.5');
    pencil.setAttribute('fill', 'currentColor');
    svg.append(pencil);
    artButton.append(svg);
    artButton.title = `Choose the art of ${card.n}`;
    artButton.setAttribute('aria-label', `Choose the art of ${card.n}`);
    artButton.addEventListener('click', () => {
      openPrintingPicker({ root: dialog, name: card.n, defaultId: card.i, currentId: chosen.get(card.i) ?? null, loader: printsLoader, returnFocus: artButton, onPick: (row) => {
        if (row?.id && row.id !== card.i) chosen.set(card.i, row.id); else chosen.delete(card.i);
        item.replaceWith(tile(card));
        grid.querySelector(`.token-tile[data-card="${card.i}"]`)?.focus({ preventScroll: true });
      } });
    });
    item.append(button, artButton);
    return item;
  }
  function show() {
    if (!names) return;
    const words = filter.value.trim();
    const found = findCards(names, words);
    grid.replaceChildren(...found.map(tile));
    message.dataset.error = '';
    message.textContent = !words ? 'Type a card name.' : found.length ? '' : 'No card matches that.';
  }
  filter.addEventListener('input', show);
  listLoad ??= loadCardList().then((cards) => { names = cards.map((card) => [normalizeName(card.n), card]); }).catch((error) => { listLoad = null; throw error; });
  listLoad.then(show, () => { message.textContent = 'Cards didn’t load. Check your connection.'; message.dataset.error = '1'; });
  filter.focus();
  return { close: closeIt };
}
