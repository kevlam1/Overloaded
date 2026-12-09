// The card display beside a deck, in every view (the text list, the pictures and the stacks). It shows the card the pointer is on; a click keeps a card there, and when the pointer is on blank space (or leaves the stacks) it
// goes back to the card last clicked. Until something is clicked it shows the deck's default card (the commander). Nothing is highlighted in the stacks.
// A row or a tile carries data-preview-id (the Scryfall id of the picture to show), data-card-name and, for a card with a back face, data-two-sided (src/deck-groups.js).
// The redesign (Kevin, 2026-12-09, log entry 485; he chose "3D tilt + light, Flip two-faced cards, Details on click, Foil animation only when the card is marked as foil"):
//   - the card leans toward the pointer with a soft light that follows it (none under reduced motion; the box is measured untilted, so the lean never feeds itself);
//   - a card with a back face has a Flip button, and the card turns over to show it (the back was a smaller second picture under the front);
//   - a click on the card, or Details, opens the same details window as the table (rules text and rulings);
//   - a foil card keeps its foil layer, which holds still with its own pass of light (Kevin, 2026-11-18: foil never moves because of the pointer); a card that is not foil has none.
// Plain DOM, no dependencies.
import { imageUrl } from '../../shared/card-image.mjs';
import { makeFoilLayer, setFoilLook } from './foil-layer.js';
import { openCardDetails } from './card-details.js';
import { makeRulesLoader } from './card-rules.js';
import { makeRulingsLoader } from './card-rulings.js';

function make(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}
function cardImage(className) {
  const image = make('img', className);
  image.width = 488;
  image.height = 680;
  image.decoding = 'async';
  image.referrerPolicy = 'no-referrer';
  image.alt = '';
  return image;
}
const stillMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// aside: the box that holds the display (made in it). sections: the element that holds the tiles. infoFor(id): the card list's entry for a picture id (type, cost, color identity
// and the rest, for the details window), or null.
// Returns { refresh(defaultCard, active) }, to call after the tiles were drawn again; a card is { id, name, twoSided, foil }. active: whether a view with the display is showing.
export function mountStackPreview({ aside, sections, infoFor = () => null }) {
  const stage = make('button', 'sp-stage');
  stage.type = 'button';
  stage.setAttribute('aria-label', 'Card details');
  const card = make('span', 'sp-card');
  const front = make('span', 'sp-face sp-front');
  const back = make('span', 'sp-face sp-back');
  const picture = cardImage('stack-preview-image');
  const backPicture = cardImage('stack-preview-image stack-preview-back');
  backPicture.hidden = true;
  // A foil card shows its foil over the front picture, which holds still (a row or tile says which foil with data-foil).
  const shine = makeFoilLayer(null);
  shine.hidden = true;
  front.append(picture, shine, make('span', 'sp-glare'));
  back.append(backPicture, make('span', 'sp-glare'));
  card.append(front, back);
  stage.append(card);
  const bar = make('div', 'sp-bar');
  const name = make('p', 'stack-preview-name');
  const buttons = make('div', 'sp-buttons');
  const flip = make('button', 'sp-flip', 'Flip');
  flip.type = 'button';
  flip.hidden = true;
  const details = make('button', 'sp-details', 'Details');
  details.type = 'button';
  buttons.append(flip, details);
  bar.append(name, buttons);
  aside.append(stage, bar);

  let selected = null; // the card last clicked, or the default
  let shown = null;
  let active = false; // a picture is asked for only while the display is showing
  let rules = null;
  let rulings = null;
  const tileOf = (target) => (target instanceof Element ? target.closest('[data-preview-id]') : null);
  const read = (tile) => ({ id: tile.dataset.previewId, name: tile.dataset.cardName ?? '', twoSided: tile.dataset.twoSided === '1', foil: tile.dataset.foil ?? null });

  function turn(over) {
    card.classList.toggle('flipped', over);
    flip.setAttribute('aria-pressed', String(over));
    stage.setAttribute('aria-label', shown ? `Details of ${shown.name}${over ? ' (back)' : ''}` : 'No card');
  }
  function show(next) {
    if (!active) return;
    if (next?.id === shown?.id && next?.name === shown?.name && (next?.foil ?? null) === (shown?.foil ?? null)) return;
    shown = next;
    const url = next ? imageUrl(next.id, 'normal') : null;
    picture.hidden = !url;
    stage.hidden = !url;
    name.textContent = next ? next.name : '';
    details.hidden = !next;
    setFoilLook(shine, next?.foil ?? null);
    shine.hidden = !url || !next?.foil;
    if (url) { picture.alt = next.name; picture.src = url; }
    else picture.removeAttribute('src');
    const backUrl = url && next.twoSided ? imageUrl(next.id, 'normal', 'back') : null;
    backPicture.hidden = !backUrl;
    flip.hidden = !backUrl;
    if (backUrl) { backPicture.alt = `${next.name} (back)`; backPicture.src = backUrl; }
    else backPicture.removeAttribute('src');
    turn(false); // (a new card shows its front)
  }
  picture.addEventListener('error', () => { picture.hidden = true; shine.hidden = true; stage.hidden = true; }); // the name line stays
  backPicture.addEventListener('error', () => { backPicture.hidden = true; flip.hidden = true; turn(false); }); // a back picture that does not exist: the front alone

  // the lean and the light: at most once a frame, from the stage's untilted box
  let frame = 0;
  let last = null;
  const rest = () => { cancelAnimationFrame(frame); frame = 0; stage.classList.remove('leaning'); card.style.setProperty('--tilt-x', '0deg'); card.style.setProperty('--tilt-y', '0deg'); };
  const lean = () => {
    frame = 0;
    if (!last || stillMotion()) { rest(); return; }
    const box = stage.getBoundingClientRect();
    const x = (last.clientX - box.left) / box.width - 0.5;
    const y = (last.clientY - box.top) / box.height - 0.5;
    if (Math.abs(x) > 0.5 || Math.abs(y) > 0.5) { rest(); return; }
    card.style.setProperty('--tilt-x', `${(-y * 16).toFixed(2)}deg`);
    card.style.setProperty('--tilt-y', `${(x * 20).toFixed(2)}deg`);
    card.style.setProperty('--glare-x', `${Math.round((x + 0.5) * 100)}%`);
    card.style.setProperty('--glare-y', `${Math.round((y + 0.5) * 100)}%`);
    stage.classList.add('leaning');
  };
  stage.addEventListener('pointermove', (event) => { last = event; if (!frame) frame = requestAnimationFrame(lean); });
  stage.addEventListener('pointerleave', () => { last = null; rest(); });

  function openDetails() {
    if (!shown) return;
    rules ??= makeRulesLoader();
    rulings ??= makeRulingsLoader();
    openCardDetails({ card: { i: shown.id, n: shown.name, ...(shown.twoSided ? { b: 1 } : {}) }, info: infoFor(shown.id), loader: rules, rulingsLoader: rulings, returnFocus: stage });
  }
  stage.addEventListener('click', openDetails);
  details.addEventListener('click', openDetails);
  flip.addEventListener('click', () => turn(!card.classList.contains('flipped')));

  sections.addEventListener('pointerover', (event) => { const tile = tileOf(event.target); show(tile ? read(tile) : selected); });
  sections.addEventListener('pointerleave', () => show(selected));
  sections.addEventListener('focusin', (event) => { const tile = tileOf(event.target); if (tile) show(read(tile)); });
  sections.addEventListener('focusout', () => show(selected));
  const choose = (tile) => { selected = read(tile); show(selected); };
  sections.addEventListener('click', (event) => {
    const tile = tileOf(event.target);
    if (tile && !(event.target instanceof Element && event.target.closest('.row-menu'))) choose(tile);
  });
  sections.addEventListener('keydown', (event) => {
    const tile = tileOf(event.target);
    if (tile && (event.target === tile || (event.target instanceof Element && event.target.classList.contains('name'))) && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); choose(tile); }
  });

  return {
    refresh(defaultCard, isActive) {
      active = Boolean(isActive);
      if (!active) { shown = null; shine.hidden = true; picture.removeAttribute('src'); return; }
      const keptTile = selected && [...sections.querySelectorAll('[data-preview-id]')].find((tile) => tile.dataset.previewId === selected.id);
      selected = keptTile ? read(keptTile) : (defaultCard ?? null); // (read again, so a card made foil or not foil shows it)
      show(selected);
    },
  };
}
