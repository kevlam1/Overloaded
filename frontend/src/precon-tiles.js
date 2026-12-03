// The preconstructed Commander decks as deck cards (shared/precons.mjs, /precons/commander.json from MTGJSON, about 170 KB compressed), for the lobby's
// Preconstructed tab and the deck page's (Kevin, 2026-12-02: precons on the solo table too). Fetched once, the first time either asks.
import { makeDeckFace } from './deck-face.js';
import { PRECONS_URL, readPrecons, pairCollectors, searchPrecons, preconEntry } from '../../shared/precons.mjs';

let precons = null; // null until loaded, [] when they could not be loaded
let loading = null;

// The precons, or null while they load (`then` runs once they are in or have failed). [] when they failed; retry: true tries again (a click on the tab).
export function preconsNow(then, { retry = false } = {}) {
  if (precons !== null && (precons.length || !retry)) return precons;
  if (!loading) precons = null;
  loading ??= fetch(PRECONS_URL).then((response) => { if (!response.ok) throw new Error(String(response.status)); return response.json(); })
    .then((raw) => { precons = pairCollectors(readPrecons(raw) ?? []); })
    .catch(() => { precons = []; loading = null; })
    .finally(() => then?.());
  return precons;
}

// Draws the precons matching `query` into `host` and says how many in `note`. chosen(id): that precon is the one in use. onPick(deck): a precon, or its
// Collector's Edition (the four-pointed star at its top right), was clicked. onOpen(deck), when given (the lobby, Kevin 2026-12-03): a click only picks the precon, and its list
// opens from a View button over the card's top left (shown on hover or focus, like a deck's Edit) or a right click; without it (the deck page) a click opens it.
export function drawPrecons(host, note, { query = '', byName = new Map(), chosen = () => false, onPick, onOpen = null, redraw, retry = false }) {
  const all = preconsNow(redraw, { retry });
  if (all === null) { host.replaceChildren(); note.textContent = 'Loading precons...'; return; }
  if (!all.length) { host.replaceChildren(); note.textContent = 'The precons could not be loaded. Try the tab again.'; return; }
  const shown = searchPrecons(all, query);
  host.replaceChildren(...shown.map((deck) => {
    const face = makeDeckFace(preconEntry(deck), byName, { action: 'precon', label: `${deck.name} (${deck.set} ${deck.date.slice(0, 4)}). ${onOpen ? 'Use it.' : 'Open it.'}` });
    face.classList.add('deck-choice', 'precon-choice');
    face.dataset.id = deck.id;
    const tag = document.createElement('span');
    tag.className = 'face-set';
    tag.textContent = `${deck.set} · ${deck.date.slice(0, 4)}`;
    face.querySelector('.face-bottom')?.append(tag);
    const inUse = [deck.id, deck.collector?.id].some((id) => id && chosen(id));
    face.classList.toggle('chosen', inUse);
    face.setAttribute('aria-pressed', String(inUse));
    face.addEventListener('click', () => onPick(deck));
    if (onOpen) face.addEventListener('contextmenu', (event) => { event.preventDefault(); onOpen(deck); });
    if (!deck.collector && !onOpen) return face;
    const wrap = document.createElement('div');
    wrap.className = 'precon-wrap';
    if (onOpen) {
      const tools = document.createElement('div');
      tools.className = 'deck-choice-tools';
      const view = document.createElement('button');
      view.type = 'button';
      view.className = 'deck-tool secondary deck-tool-view';
      view.textContent = 'View';
      view.setAttribute('aria-label', `View the list: ${deck.name}`);
      view.addEventListener('click', (event) => { event.stopPropagation(); onOpen(deck); });
      tools.append(view);
      wrap.append(tools);
    }
    wrap.prepend(face);
    if (!deck.collector) return wrap;
    const star = document.createElement('button');
    star.type = 'button';
    star.className = 'precon-collector';
    star.title = "Use Collector's Edition";
    star.setAttribute('aria-label', `Use Collector's Edition: ${deck.name}`);
    star.append(starIcon());
    star.addEventListener('click', (event) => { event.stopPropagation(); onPick(deck.collector); });
    if (onOpen) star.addEventListener('contextmenu', (event) => { event.preventDefault(); event.stopPropagation(); onOpen(deck.collector); }); // (a right click on the star shows the Collector's Edition's list)
    wrap.append(star);
    return wrap;
  }));
  note.textContent = shown.length ? `${shown.length} of ${all.length} Commander precons. Lists from MTGJSON.` : 'No precon matches.';
}

// A four-pointed star (inline SVG with its size and fill set directly)
function starIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [name, value] of [['viewBox', '0 0 16 16'], ['width', '16'], ['height', '16'], ['fill', 'currentColor'], ['aria-hidden', 'true'], ['focusable', 'false']]) svg.setAttribute(name, value);
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M8 0 9.7 6.3 16 8 9.7 9.7 8 16 6.3 9.7 0 8 6.3 6.3Z');
  path.setAttribute('fill', 'currentColor');
  svg.append(path);
  return svg;
}
