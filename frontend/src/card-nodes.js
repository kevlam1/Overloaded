// The card buttons of a table page (the solo table and the live table draw cards the same way). A card is a button with its
// picture from Scryfall's picture server (shared/card-image.mjs) and its name as the fallback; the same card keeps the same
// button when it moves, so its picture is not loaded again. Names go in as text, never as markup.
// onSelect(uid) is called when a card is clicked; isSelected(uid) says whether it is the selected one; `readOnly` makes the
// buttons do nothing (another player's cards: you look, you do not touch). onMenu(uid, { x, y, element }) is called for a right-click
// that is not on a counter or a number (your own cards: the menu is src/card-menu.js). onMark(uid, hit) is called for a click on a counter or on
// the power/toughness numbers and returns false when the change was refused; printedStats(card) gives a card's printed power and
// toughness as text ("2/2") or null.
import { BOARD_ROWS, CARD_ROWS } from '../../shared/board-grid.mjs';
import { imageUrl, cardBackUrl } from '../../shared/card-image.mjs';
import { isLandCard, isNotepad, noteLook } from '../../shared/zones.mjs';
import { stackInfo, STACK_VISIBLE } from '../../shared/stacks.mjs';
import { manaIcon } from './mana-icon.js';
import { setFoilLook } from './foil-layer.js';
import { cardLookGroup } from '../../shared/foil-looks.mjs';
import { changeParts, counterChips, marksSentence, markToast, shortNumber, statsOf } from '../../shared/marks.mjs';
import { effectWords } from '../../shared/end-of-turn.mjs';
import { counterIcon, counterLabel } from '../../shared/counter-catalog.mjs';
import { hourglassIcon } from './hourglass.js';
import { cardFrame, fillFrame } from './card-frame.js';
import { frameLook } from '../../shared/card-frame.mjs';
import { withDamage, damageKey } from '../../shared/damage.mjs';

// The table's turn now, set by the page before it draws (setDamageTurn): damage marked in this turn shows, damage from an earlier one does not (shared/damage.mjs).
let damageTurn = 0;
export function setDamageTurn(turn) { damageTurn = Number.isInteger(turn) ? turn : 0; }

// What each card button last showed (src/marks-pop.js reads it: the marks that spring out beside a card under the pointer), and a call after each card is drawn, so an open pop-out follows a change.
const drawnCards = new WeakMap();
export const drawnOf = (button) => drawnCards.get(button) ?? null;
let drawnHook = null;
export function onCardDrawn(hook) { drawnHook = typeof hook === 'function' ? hook : null; }

function make(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}

// What a card shows about its counters and its power and toughness, drawn over the bottom of the card:
// - the counters as a small column of chips at the bottom-left;
// - at the bottom-right a box with the power and toughness the card has NOW (printed numbers plus counters plus the hand-set
//   change), when the printed ones are two whole numbers. A number above the printed one is green, below it red. For any
//   creature on the battlefield (another player's too, since 2026-12-03) the box is also there with the printed numbers while nothing is changed,
//   always with the "Always show P/T" setting (on by default), else only while the pointer is on the card or it is selected;
// - when the printed numbers are not known (a non-creature with counters, a star), the change alone as "+5/+3" in a pill.
// Each chip and each piece of the box (power, the line between, toughness) carries data-mark so a click on it can be told from a
// click on the card; the marks answer clicks only when the table gave an onMark (your own cards).
const CHIPS_SHOWN = 4; // (the most counter pills a card shows; past it, three and a +N pill)
const MARK_HELP = ' Click a counter or number to add 1, right-click to take 1 off, hold Shift for 10; the line or "/" between the numbers changes both.';
function updateMarks(button, card, interactive, printed, onBattlefield) {
  // a planeswalker on the battlefield shows its loyalty counters as a box at the bottom-right, like a creature's P/T (2026-12-03 feedback), not as a chip
  const loyal = onBattlefield && !card.faceDown && (Number.isInteger(card.lo) || Boolean(card.ct?.l));
  const chips = counterChips(card).filter((chip) => !(loyal && chip.kind === 'l'));
  const eoKeywords = (card.eo?.k ?? []).map((key) => ({ key, icon: counterIcon(key), word: counterLabel(key) })); // (until end of turn, shared/end-of-turn.mjs: the keyword counters' icons)
  const eoPT = Boolean(card.eo && ('p' in card.eo || 't' in card.eo));
  const parts = changeParts(card);
  const stats = statsOf(card, printed);
  const showBox = Boolean(stats) && (Boolean(parts) || onBattlefield); // (other players' creatures too since 2026-12-03 feedback: "I can't see my opponents P/T"; shown like yours, by the Settings choice)
  let box = button.querySelector(':scope > .marks');
  const hurt = showBox && card.dm > 0 ? card.dm : 0; // (damage this turn: the toughness left in red and an "N damage" tag, as in the tutorial)
  if (!chips.length && !eoKeywords.length && !parts && !showBox && !loyal) { if (box) box.remove(); return; }
  if (!box) {
    box = make('span', 'marks');
    box.setAttribute('aria-hidden', 'true'); // the card's aria-label says the same in words
    button.append(box);
  }
  const piece = (className, text, mark, kind) => {
    const element = make('span', className, text);
    if (interactive) { element.dataset.mark = mark; if (kind) element.dataset.kind = kind; }
    return element;
  };
  const nodes = [];
  if (chips.length || eoKeywords.length) {
    const column = make('span', 'chips');
    column.append(...chips.map((chip) => {
      const element = piece(`chip chip-${chip.kind}`, chip.text, 'chip', chip.kind);
      const icon = chip.icon ? manaIcon(chip.icon) : null; // a counter with an icon of its own shows it and the number, its name is in the tooltip and the card's words
      if (icon) { element.textContent = String(shortNumber(chip.count)); element.prepend(icon); element.title = chip.text; element.classList.add('chip-iconic'); }
      else { // the name, then the count in a bubble of its own (Kevin, 2026-12-02: "+1/+1 3" read as "+1/+13")
        element.textContent = '';
        element.append(make('span', 'chip-word', chip.word), ' ', make('span', 'chip-n', String(shortNumber(chip.count))));
        element.title = chip.text;
      }
      return element;
    }));
    column.append(...eoKeywords.map(({ key, icon, word }) => { // (no count, and no click: the Modify window changes them)
      const element = make('span', 'chip chip-eot');
      const glyph = icon ? manaIcon(icon) : null;
      if (glyph) element.append(glyph); else element.textContent = word;
      element.title = `${word} until end of turn`;
      element.dataset.eot = key;
      return element;
    }));
    // (log entry 501: Kevin, "overcrowding issue on cards on the table where some pills are larger than others of theres cramming") past four kinds the card shows three
    // and a +N pill; its tooltip names the rest, and the card's words still say every counter. The menu still changes the hidden ones.
    const pills = [...column.children];
    if (pills.length > CHIPS_SHOWN) {
      const rest = pills.slice(CHIPS_SHOWN - 1);
      for (const pill of rest) pill.remove();
      const more = make('span', 'chip chip-more', `+${rest.length}`);
      more.title = rest.map((pill) => pill.title || pill.textContent).join(', ');
      column.append(more);
    }
    nodes.push(column);
  }
  if (showBox) {
    const shiftClass = (shift) => (shift > 0 ? ' up' : shift < 0 ? ' down' : '');
    const ptbox = make('span', `${parts || hurt ? 'ptbox' : 'ptbox idle'}${eoPT ? ' eot' : ''}`); // (eot: part of the change lasts until end of turn, drawn in the accent color)
    ptbox.append(
      piece(`pt power${shiftClass(stats.shift.power)}`, shortNumber(stats.power), 'power'),
      piece('pt both', '/', 'both'),
      piece(`pt toughness${shiftClass(stats.shift.toughness)}${hurt ? ' hurt' : ''}`, shortNumber(stats.toughness - hurt), 'toughness'),
    );
    if (hurt) { const tag = piece('chip chip-dmg', `${shortNumber(hurt)} damage`, 'chip', damageKey(damageTurn)); tag.title = `${hurt} damage this turn`; nodes.push(tag); }
    nodes.push(ptbox);
  } else if (parts) {
    const change = make('span', eoPT ? 'change eot' : 'change');
    change.append(piece('power', parts.power, 'power'), piece('both', '/', 'both'), piece('toughness', parts.toughness, 'toughness'));
    nodes.push(change);
  }
  if (loyal) { const loyalty = make('span', 'ptbox loyalty'); loyalty.append(piece('pt', String(shortNumber(card.ct?.l ?? 0)), 'chip', 'l')); loyalty.title = 'Loyalty'; nodes.push(loyalty); }
  box.classList.toggle('live', interactive);
  for (const node of nodes) lineSixNine(node);
  box.replaceChildren(...nodes);
  box.title = marksSentence(card, printed) + (interactive ? MARK_HELP : '');
}

// Every 6 and 9 of a card's numbers gets a short line under it (.d69 in style.css), so a number on a card turned toward another player is never misread (2026-12-03 feedback).
function lineSixNine(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const found = [];
  for (let text = walker.nextNode(); text; text = walker.nextNode()) if (/[69]/.test(text.data)) found.push(text);
  for (const text of found) {
    const parts = text.data.split(/([69])/).filter(Boolean).map((part) => (part === '6' || part === '9' ? make('span', 'd69', part) : document.createTextNode(part)));
    text.replaceWith(...parts);
  }
}

// The two state badges at the top-left of a card: the lock icon ("doesn't untap": the untap step skips this card) and SICK (summoning sick, a
// reminder). Another player sees them too. On your own card a click on a badge clears it (data-badge, answered through onBadge), which is the
// one-click fix when haste comes from somewhere the card data cannot see. The icon is our own plain turn arrow with a lock in the middle;
// the Magic tap symbol belongs to Wizards and is not used. The SVG has its width, height and fill set directly.
const SVG_NS = 'http://www.w3.org/2000/svg';
function lockIcon() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  for (const [name, value] of [['width', '18'], ['height', '18'], ['viewBox', '0 0 24 24'], ['fill', 'none'], ['aria-hidden', 'true'], ['focusable', 'false']]) svg.setAttribute(name, value);
  const part = (tag, attributes) => { const element = document.createElementNS(SVG_NS, tag); for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value); svg.append(element); };
  part('path', { d: 'M17.14 5.87A8 8 0 1 1 12 4', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', fill: 'none' }); // the arc
  part('path', { d: 'M11 0.9L11 7.1L15.4 4Z', fill: 'currentColor' }); // its arrowhead
  part('rect', { x: '9.2', y: '11.2', width: '5.6', height: '5', rx: '0.9', fill: 'currentColor' }); // the lock
  part('path', { d: 'M10.4 11.2V9.9a1.6 1.6 0 0 1 3.2 0V11.2', stroke: 'currentColor', 'stroke-width': '1.3', fill: 'none' }); // its shackle
  return svg;
}
function updateBadges(button, card, clickable, copy = false, bearer = false) {
  const wantRing = bearer === true; // (the player's Ring-bearer: shared/trackers.mjs, log entry 485)
  const wantLock = card.noUntap === true;
  const wantSick = card.sick === true;
  const wantCopy = copy === true;
  const wantEot = Boolean(card.eo);
  let box = button.querySelector(':scope > .badges');
  if (!wantLock && !wantSick && !wantCopy && !wantEot && !wantRing) { if (box) box.remove(); return; }
  if (!box) {
    box = make('span', 'badges');
    box.setAttribute('aria-hidden', 'true'); // the card's aria-label says the same in words
    button.append(box);
  }
  const badge = (className, kind, title, build) => {
    let element = box.querySelector(`:scope > .${className}`);
    if (!element) {
      element = make('span', `badge ${className}`);
      build(element);
      box.append(element);
    }
    element.title = clickable ? `${title} Click to clear it.` : title;
    if (clickable) element.dataset.badge = kind; else delete element.dataset.badge;
    return element;
  };
  const existing = (className) => box.querySelector(`:scope > .${className}`);
  if (wantLock) badge('badge-lock', 'nountap', "Doesn't untap: the untap step skips this card.", (element) => element.append(lockIcon())); else existing('badge-lock')?.remove();
  if (wantSick) badge('badge-sick', 'sick', 'Summoning sick: a reminder that it came in this turn, until your next turn starts.', (element) => { element.textContent = 'SICK'; }); else existing('badge-sick')?.remove();
  if (wantCopy) { const mark = badge('badge-copy', 'copy', 'A copy of a card.', (element) => { element.textContent = 'COPY'; }); delete mark.dataset.badge; } else existing('badge-copy')?.remove();
  if (wantEot) { const mark = badge('badge-eot', 'eot', '', (element) => element.append(hourglassIcon(12))); delete mark.dataset.badge; mark.title = `Until end of turn: ${effectWords(card.eo).join(', ')}.`; } else existing('badge-eot')?.remove(); // (an effect until end of turn: shared/end-of-turn.mjs)
  if (wantRing) { const mark = badge('badge-ring', 'ring', 'Ring-bearer.', (element) => { const icon = manaIcon('ability-ring-bearer'); if (icon) element.append(icon); }); delete mark.dataset.badge; } else existing('badge-ring')?.remove();
}

// The floating text after a click on a mark (shared/marks.mjs says what it is). It rises and fades; with prefers-reduced-motion
// it stays still. Removed after a second, and a new one replaces the old.
function showToast(button, toast) {
  if (!toast) return;
  const old = button.querySelector(':scope > .toast');
  if (old) old.remove();
  const element = make('span', `toast toast-${toast.tone}`, toast.text);
  element.setAttribute('aria-hidden', 'true');
  button.append(element);
  setTimeout(() => element.remove(), 1000);
}

// The picture of the face that shows: the printing the deck named (else the card's default printing), or with `tried` the default
// one. A card turned over shows the back face's picture of the same printing (Scryfall keeps both under the one id).
// A card flipped face down shows the sleeve (the card back), whatever its faces are; otherwise the front, or the back face of a two-sided card turned over.
const sideShown = (card) => (card.faceDown === true ? 'sleeve' : card.turned === true ? 'back' : 'front');
const pictureAddress = (card, side, tried, size = 'small') => isNotepad(card) ? null : side === 'sleeve' ? cardBackUrl(size === 'large' ? 'large' : size) : imageUrl(tried ? card.i : (card.p ?? card.i), size, side);
// The size a picture was asked for (data-size: small, normal or large) is kept on it, so a card turned over or flipped keeps it (2026-11-28: a flip went back to the blurry small one).
const sizeOf = (picture) => (['normal', 'large'].includes(picture?.dataset.size) ? picture.dataset.size : 'small');

// Shows the face the card has now. A card button is built once and reused, so a turn changes the picture in place.
function showFace(button, card) {
  const picture = button.querySelector('img');
  const side = sideShown(card);
  // the hand's lifted copy of this card (hand-view.js showLift) turns with it, so a flip under the pointer shows at once (Kevin, 2026-12-08: it showed only once the pointer left)
  const uid = button.dataset.uid;
  const copies = uid && typeof document !== 'undefined' ? [...document.querySelectorAll('.hand-lift-layer .card')].filter((copy) => copy.dataset.copyOf === uid) : [];
  for (const shown of [button, ...copies]) {
    shown.classList.toggle('face-down', card.faceDown === true);
    shown.classList.toggle('foil', card.foil === true); // (a shimmer over the picture: style.css)
    setFoilLook(shown, cardLookGroup(card)); // (which foil: data-foil, one of the 8 looks)
    shown.classList.toggle('exiled-down', card.xd === true); // (exiled face down: you see the card with a label, an opponent would not)
  }
  const copyPictures = copies.map((copy) => copy.querySelector('img')).filter(Boolean);
  if (!picture || picture.dataset.side === side) return;
  const before = picture.dataset.side; // (none the first time the card is drawn: no turn then)
  for (const shown of [picture, ...copyPictures]) { shown.dataset.side = side; shown.dataset.tried = ''; }
  for (const shown of [button, ...copies]) shown.classList.remove('noimage'); // the other face may have a picture even if this one had none
  const next = pictureAddress(card, side, false, sizeOf(picture)) ?? '';
  const setPictures = () => { for (const shown of [picture, ...copyPictures]) shown.src = next; };
  // A card turned over or flipped face down turns like the card on the home page (Kevin, 2026-11-28): edge on, the other face, and back; at once under reduced motion.
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!before || still || typeof picture.animate !== 'function') { setPictures(); return; }
  // the whole face turns, and the card's own box is hidden meanwhile (2026-11-28: it stayed behind the turning picture as a blank card)
  // the WHOLE card turns, its box, picture and marks together, like the card on the home page (Kevin, 2026-11-29: the card's box and its marks stood still behind the turning picture); in the hand the
  // card's place is its transform, moved every frame, so there only the face turns. The sleeve shows only once the back's picture is in (game-shell.css reads the picture's address).
  const inHand = Boolean(button.closest('#hand, .hand-lift-layer'));
  const turning = inHand ? (picture.closest('.face') ?? picture) : button;
  const copyFaces = copies.map((copy) => copy.querySelector('.face')).filter(Boolean);
  button.classList.add('flipping');
  // the other face is loaded while the card turns edge on, so it never shows as an empty grey card while it loads (2026-11-28; at most a short wait)
  const loading = typeof Image === 'function' ? Object.assign(new Image(), { referrerPolicy: 'no-referrer', src: next }) : null;
  const ready = loading?.decode ? Promise.race([loading.decode().catch(() => {}), new Promise((done) => setTimeout(done, 600))]) : Promise.resolve();
  const AWAY = [[{ transform: 'perspective(700px) rotateY(0deg)' }, { transform: 'perspective(700px) rotateY(90deg)' }], { duration: 140, easing: 'ease-in', fill: 'forwards' }];
  const away = turning.animate(...AWAY); // (held edge on until the other face has loaded)
  const copyAways = copyFaces.map((face) => face.animate(...AWAY)); // (the hand's lifted copy turns alongside)
  away.onfinish = async () => {
    await ready;
    if (picture.dataset.side !== side) { away.cancel(); for (const copyAway of copyAways) copyAway.cancel(); return; } // (turned again meanwhile: the newer turn shows)
    setPictures();
    try { await picture.decode(); } catch { /* shown as it comes */ }
    const BACK = [[{ transform: 'perspective(700px) rotateY(-90deg)' }, { transform: 'perspective(700px) rotateY(0deg)' }], { duration: 200, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }];
    const back = turning.animate(...BACK);
    away.cancel(); // (the second half has taken over)
    copyFaces.forEach((face, index) => { if (face.isConnected) face.animate(...BACK); copyAways[index].cancel(); });
    back.onfinish = () => button.classList.remove('flipping'); back.oncancel = back.onfinish;
  };
}

export function makeCardNodes({ onSelect = () => {}, isSelected = () => false, readOnly = false, onMark = null, onMenu = null, onBadge = null, printedStats = () => null, isCopy = () => false, isBearer = () => false } = {}) {
  const nodes = new Map(); // uid -> its button

  function nodeFor(card, onBattlefield = false) {
    if (onBattlefield) card = withDamage(card, damageTurn); // (dm: this turn's damage; no damage counter is drawn as a counter)
    let button = nodes.get(card.uid);
    // a number used again for another card (Undo gives back the numbers of the cards it takes away): the button was built for the old card, with its picture, so it is built
    // again (2026-12-05, log entry 411: a note made after an Undo showed the undone copy's picture)
    if (button && button.dataset.builtFor !== String(card.i)) { nodes.delete(card.uid); button = null; }
    if (!button) {
      button = make('button', 'card');
      button.type = 'button';
      button.tabIndex = -1; // a card is not reached with Tab (Kevin, 2026-11-13: Tab opens Settings); it is clicked, dragged and right-clicked
      button.dataset.uid = card.uid;
      button.dataset.builtFor = String(card.i);
      const face = make('span', 'face');
      const side = sideShown(card);
      const url = pictureAddress(card, side, false);
      if (url) {
        const picture = document.createElement('img');
        picture.alt = '';
        picture.width = 146;
        picture.height = 204;
        picture.loading = 'lazy';
        picture.decoding = 'async';
        picture.referrerPolicy = 'no-referrer';
        picture.dataset.side = side;
        picture.addEventListener('error', () => {
          // The printing has no picture (or a damaged id): try the card's default picture once, then show the name.
          let fallback = card.p && !picture.dataset.tried ? pictureAddress(card, picture.dataset.side, true) : null;
          if (fallback && sizeOf(picture) !== 'small') fallback = fallback.replace('/small/', `/${sizeOf(picture)}/`); // (a sharp picture stays sharp)
          picture.dataset.tried = '1';
          if (fallback) { picture.src = fallback; return; }
          button.classList.add('noimage');
        });
        picture.src = url;
        face.append(picture);
      } else {
        button.classList.add('noimage');
      }
      // the card drawn without its picture (name, cost, type, power/toughness on a frame in its colour: card-frame.js), UNDER the picture, so a picture that is slow or
      // can't load still leaves a readable card (Kevin, 2026-12-12, when Scryfall's picture server was down). A note keeps its own text (.fallback).
      if (isNotepad(card)) face.append(make('span', 'fallback', card.n));
      else face.append(cardFrame(frameLook(card, side, printedStats(card)))); // (after the picture: page code reads a card's first child and its img as the picture)
      button.append(face);
      if (readOnly) {
        button.disabled = true;
      } else {
        // A click on a chip or on the change label is a counter change; anywhere else on the card it selects the card.
        const markHit = (event) => {
          const target = onMark && event.target instanceof Element ? event.target.closest('[data-mark]') : null;
          return target && button.contains(target) ? { mark: target.dataset.mark, kind: target.dataset.kind, big: event.shiftKey } : null;
        };
        // A click on a state badge (SICK, the lock) clears it: onBadge(uid, 'sick' | 'nountap').
        const badgeHit = (event) => {
          const target = onBadge && event.target instanceof Element ? event.target.closest('[data-badge]') : null;
          return target && button.contains(target) ? target.dataset.badge : null;
        };
        button.addEventListener('click', (event) => {
          const hit = markHit(event);
          const badge = badgeHit(event);
          if (hit) { event.stopPropagation(); if (onMark(card.uid, hit) !== false) showToast(button, markToast(hit)); }
          else if (badge) { event.stopPropagation(); onBadge(card.uid, badge); }
          else onSelect(card.uid, event);
        });
        button.addEventListener('contextmenu', (event) => {
          const hit = markHit(event);
          if (hit) { event.preventDefault(); const removal = { ...hit, remove: true }; if (onMark(card.uid, removal) !== false) showToast(button, markToast(removal)); return; }
          if (!onMenu) return; // no menu: the browser's own menu stays
          event.preventDefault();
          const box = button.getBoundingClientRect();
          const fromKeyboard = event.clientX === 0 && event.clientY === 0; // the Menu key or Shift+F10 gives no pointer position
          onMenu(card.uid, { x: fromKeyboard ? box.left + box.width / 2 : event.clientX, y: fromKeyboard ? box.top + box.height / 2 : event.clientY, element: button });
        });
      }
      nodes.set(card.uid, button);
    }
    const selected = !readOnly && isSelected(card.uid);
    const wasTapped = button.classList.contains('tapped');
    button.classList.toggle('tapped', card.tapped);
    button.classList.toggle('phased', card.phased === true); // (phased out: faded, style.css; log entry 522)
    // a tap or an untap turns the card with a small overshoot instead of snapping (2026-12-02; the curve is the one the reference game's cards settle with). Only on a card
    // already drawn, so a page that loads with tapped cards does not spin them; none under reduced motion.
    if (button.dataset.drawn && wasTapped !== Boolean(card.tapped) && !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      const face = button.querySelector(':scope > .face');
      const turned = 'translate(-50%, -50%) rotate(90deg)';
      button.classList.add('turning'); // (no gray box behind the card while it turns: style.css)
      const spin = face?.animate(card.tapped ? [{ transform: 'translate(-50%, -50%) rotate(0deg)' }, { transform: turned }] : [{ transform: 'rotate(90deg)' }, { transform: 'rotate(0deg)' }], { duration: 340, easing: 'cubic-bezier(.34, 1.15, .4, 1)' });
      button.spin?.cancel(); // (a fast second tap: the first turn stops, and only the newest one clears the mark when it ends)
      button.spin = spin;
      const done = () => { if (button.spin === spin) { button.classList.remove('turning'); button.spin = null; } };
      if (spin) { spin.onfinish = done; spin.oncancel = done; } else done();
    }
    button.dataset.drawn = '1';
    if (card.rt) button.dataset.rt = String(card.rt); else delete button.dataset.rt; // (Rotate 90 degrees: quarter turns, apart from tapping; style.css)
    // a tapped card is greyed (the style sheet) and has the tap symbol in the middle of it; in a pile of tapped cards only the top one shows it (the style sheet hides the others')
    const tapMark = button.querySelector(':scope > .tap-mark');
    if (card.tapped && !tapMark) { const mark = manaIcon('tap', { className: 'tap-mark' }); if (mark) button.append(mark); } else if (!card.tapped) tapMark?.remove();
    button.classList.toggle('selected', selected);
    if (!readOnly) button.setAttribute('aria-pressed', String(selected));
    showFace(button, card);
    if (isNotepad(card)) { const look = noteLook(card); button.classList.add('notepad'); button.classList.toggle('note-half', look.shape === 'half'); button.classList.toggle('note-quarter', look.shape === 'quarter'); if (button.dataset.noteSize !== String(look.size)) button.dataset.noteSize = String(look.size); /* (its shape and text size: log entry 419) */ const words = button.querySelector('.fallback'); if (words && words.textContent !== card.n) words.textContent = card.n; } // (a note shows its words, and an edit changes them: entry 411)
    // your own face-down card: Alt shows you the real card (card-hover.js reads data-real); another player's never has it (2026-12-03 feedback)
    if (!readOnly && card.faceDown === true) button.dataset.real = imageUrl(card.p ?? card.i, 'normal', card.turned === true ? 'back' : 'front') ?? ''; else delete button.dataset.real;
    const printed = printedStats(card);
    // the frame under the picture follows the face that shows (turned over, face down) and the printed stats
    const frame = button.querySelector(':scope > .face > .card-frame');
    const frameKey = `${sideShown(card)}|${card.n}|${printed ?? ''}`;
    if (frame && frame.dataset.key !== frameKey) { fillFrame(frame, frameLook(card, sideShown(card), printed)); frame.dataset.key = frameKey; }
    const marks = marksSentence(card, printed);
    button.setAttribute('aria-label', `${readOnly && card.faceDown ? 'A face-down card' : card.n}${card.faceDown ? ', face down' : ''}${card.foil ? ', foil' : ''}${card.phased ? ', phased out' : ''}${card.xd ? ', exiled face down' : ''}${card.turned && (!card.tok || card.b === 1) ? ', turned over' : ''}${card.tapped ? ', tapped' : ''}${card.noUntap ? ", doesn't untap" : ''}${card.sick ? ', summoning sick' : ''}${card.eo ? `, until end of turn: ${effectWords(card.eo).join(', ')}` : ''}${marks ? `. ${marks}` : ''}`);
    updateBadges(button, card, Boolean(onBadge) && !readOnly, isCopy(card), isBearer(card));
    updateMarks(button, card, Boolean(onMark) && !readOnly, printed, onBattlefield);
    drawnCards.set(button, { card, printed, onBattlefield });
    drawnHook?.(button);
    // a tag on a card in a graveyard or exile (Kevin, 2026-11-29): a strip across the bottom of the card, the whole words in its title; as text, never markup (it is another player's text)
    let tag = button.querySelector(':scope > .card-tag');
    const tagWords = !onBattlefield && typeof card.nt === 'string' ? card.nt : '';
    if (tagWords) { if (!tag) { tag = make('span', 'card-tag'); button.append(tag); } tag.textContent = tagWords; tag.title = tagWords; } else tag?.remove();
    return button;
  }

  return {
    nodeFor,
    // Shows the floating text (see markToast in shared/marks.mjs) on a card, for a change made some other way than clicking its numbers.
    flash: (uid, toast) => { const button = nodes.get(uid); if (button) showToast(button, toast); },
    // battlefield: true for the battlefield grid; only there does your own creature offer its power and toughness box, and each card is put on its cell (cells: a Map from uid to
    // { col, row }, shared/zones.mjs boardCells) with data-col and data-row, which the style sheet turns into a place in the grid; data-kind says land or other (the checks use it).
    // Cards with the same name and state on one cell are a pile (shared/stacks.mjs): the top one carries the count (a "3x" badge), up to STACK_VISIBLE copies are drawn each a little lower and to the right of
    // the one above it (data-stack-depth, the style sheet offsets them), and the rest are hidden. Every card is still its own button.
    place: (container, cards, { battlefield = false, cells = null, sharp = false } = {}) => { // sharp: ask for the NORMAL size of each picture (the small one is 146 px wide and looks blurry drawn larger or on a sharp screen; the hand and the pile windows do the same, Kevin 2026-11-16)
      const stacks = battlefield && cells ? stackInfo(cards, cells) : null;
      const kept = [...container.children].filter((child) => child.classList.contains('plane-keep')); // (the Shared view's homes and other players' layers stay under your cards)
      const wanted = [...kept, ...cards.map((card) => {
        const button = nodeFor(card, battlefield); if (sharp) sharpenPicture(button, sharp === 'large' ? 'large' : 'normal');
        const cell = battlefield ? cells?.get(card.uid) : null;
        // (the place in the grid is also set on the card itself: the style sheet's rules per column stop at the solo table's 112, and the table page's grid can be wider, shared/board-grid.mjs setBoardSize)
        if (cell) { button.dataset.col = String(cell.col); button.dataset.row = String(cell.row); button.style.gridColumnStart = String(cell.col + 1); button.style.gridRowStart = String(cell.row + 1); } else { delete button.dataset.col; delete button.dataset.row; button.style.gridColumnStart = ''; button.style.gridRowStart = ''; }
        if (battlefield) button.dataset.kind = isLandCard(card) ? 'land' : 'other'; else delete button.dataset.kind;
        const stack = stacks?.get(card.uid);
        const count = button.querySelector(':scope > .stack-count');
        if (stack && stack.size > 1) {
          button.dataset.stackSize = String(stack.size);
          button.dataset.stackDepth = String(stack.depth);
          if (stack.depth >= STACK_VISIBLE) button.dataset.stackHidden = '1'; else delete button.dataset.stackHidden;
          if (stack.depth === 0) button.dataset.stackExt = String(Math.min(stack.size, STACK_VISIBLE) - 1); else delete button.dataset.stackExt;
          button.style.setProperty('--pile-up', String(Math.max(0, Math.min(stack.size, STACK_VISIBLE) - 1 - stack.depth))); // (how many steps up this card sits in a (B) Vertical pile: the top card highest)
          if (stack.depth === 0) {
            const badge = count ?? make('span', 'stack-count');
            badge.textContent = `${stack.size}x`; lineSixNine(badge);
            badge.setAttribute('aria-hidden', 'true');
            if (!count) button.append(badge);
            // (no room under the pile, at the bottom edge of the board: the count goes above it instead, or the edge hid it; Kevin, 2026-12-02)
            badge.classList.toggle('above', Boolean(cell) && cell.row + CARD_ROWS > BOARD_ROWS - 2);
            button.setAttribute('aria-label', `${button.getAttribute('aria-label')}, top of a stack of ${stack.size}`);
          } else { count?.remove(); }
        } else {
          delete button.dataset.stackSize; delete button.dataset.stackDepth; delete button.dataset.stackHidden; delete button.dataset.stackExt;
          button.style.removeProperty('--pile-up');
          count?.remove();
        }
        return button;
      })];
      // the kept elements are never touched: taking one out and back in loses the pointer's hover, and a life pill in the Shared view collapsed under a click (2026-11-28).
      // Only the cards that are not already in their place are moved (Kevin, 2026-12-07: drawing fast with D lagged): every card used to be taken out and put back at every render, so the
      // browser worked out the style of the whole hand, and of the whole battlefield, again for each draw. A card that stays where it is keeps its focus and the pointer's hover now.
      const cardsWanted = wanted.slice(kept.length);
      const keepSet = new Set(cardsWanted);
      for (const child of [...container.children]) if (!kept.includes(child) && !keepSet.has(child)) child.remove();
      const children = [...container.children];
      const lastKept = Math.max(-1, ...kept.map((k) => children.indexOf(k)));
      const firstCard = children.findIndex((child) => !kept.includes(child));
      const staying = children.filter((child) => !kept.includes(child));
      const sameOrder = cardsWanted.filter((node) => node.parentElement === container).every((node, index) => node === staying[index]);
      // a kept layer has come after the cards, or cards that stay change their order (the hand sorted or a card dragged along it, which relies on every card being put back): all of them are taken out and put back above the kept ones, as before
      if (!sameOrder || (firstCard !== -1 && lastKept > firstCard)) { for (const node of staying) node.remove(); container.append(...cardsWanted); return; }
      let cursor = firstCard === -1 ? null : children[firstCard];
      for (const node of cardsWanted) {
        if (node === cursor) { cursor = cursor.nextElementSibling; continue; }
        container.insertBefore(node, cursor);
      }
    },
    clear: () => nodes.clear(),
  };
}

// A card button shown large (a pile window) asks for the NORMAL size of its picture, not the small one it was made with: the small one is 146 px wide and looks blurry at 160 px and more (Kevin, 2026-11-15). Safe to call
// more than once; a picture that fails keeps the usual fallback.
export function sharpenPicture(button, size = 'normal') {
  const picture = button?.querySelector?.('.face img');
  if (!picture) return button;
  const want = size === 'large' || sizeOf(picture) === 'large' ? 'large' : 'normal'; // (never smaller than it was)
  picture.dataset.size = want; picture.dataset.sharp = '1';
  const src = picture.getAttribute('src') ?? '';
  const next = src.replace(/\/(small|normal)\//, `/${want}/`);
  if (next !== src) picture.src = next;
  return button;
}
