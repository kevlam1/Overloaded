// Visual effects, drawn with anime.js (MIT, added 2026-11-26 at Kevin's request): the commander burst, the hop of a sorted hand and a changed life total. The settings (on or off, which commander
// sound) are kept in this browser (shared/effects.mjs). Under prefers-reduced-motion nothing moves: the commander sound still plays, the card simply appears.
// Every effect is drawn on its own layer over the page, or on a part of a card or a number, and every style it sets is removed after; never on a battlefield card's
// `translate` (a pile's offsets live there). NOTE (checked in anime.js 4.5.0's source, 2026-12-08): anime writes `scale` and `rotate` into the element's `transform`
// (its validTransforms list), and only `translate` into the CSS property of that name. So an effect that animates `scale` or `rotate` puts the element's own inline
// `transform` back when it ends (keepTransform), never removeProperty('scale'), which left `transform: scale(1)` on a commander's card from 2026-11-26 to 2026-12-08.
import { animate } from 'animejs';
import { makeSafeStore } from './safe-store.js';
import { play } from './sound.js';
import { EFFECTS_KEY, COMMANDER_SOUNDS, readEffects, writeEffects, commanderSoundFor } from '../../shared/effects.mjs';
import { lifeChange, rollValue, ROLL_MS } from '../../shared/life-fx.mjs';
import { watchLifeShown, lifeText } from '../../shared/life-moves.mjs';

const store = makeSafeStore();
let settings = readEffects(store.get(EFFECTS_KEY));
const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
const moving = () => settings.on && !reducedMotion();
export const effectsMoving = () => moving(); // (for small pieces drawn elsewhere, such as the quick chat bubble: the Effects switch and reduced motion)

let layer = null;
function effectLayer() {
  if (!layer || !layer.isConnected) {
    layer = document.createElement('div');
    layer.className = 'vfx-layer';
    layer.setAttribute('aria-hidden', 'true');
    document.body.append(layer);
  }
  return layer;
}
// What an animation of `scale` or `rotate` calls when it ends: the element's inline `transform` as it was before (none, as a rule), since anime writes those into it.
const keepTransform = (element) => {
  const own = element.style.transform;
  return () => { if (own) element.style.transform = own; else element.style.removeProperty('transform'); };
};
// (a style key that starts with -- is a CSS variable: setProperty, since assigning it as a field does nothing)
const piece = (className, style = {}) => {
  const node = document.createElement('div');
  node.className = className;
  for (const [key, value] of Object.entries(style)) { if (key.startsWith('--')) node.style.setProperty(key, value); else node.style[key] = value; }
  effectLayer().append(node);
  return node;
};

// The game is over (shared/match-recap.mjs, src/recap.js): the banner pops in, with a glow the shape of the banner and sparks along it in the winner's color. No sound.
// Only when this page saw the game end (never on a refresh), and nothing under reduced motion or with Effects off. The banner keeps no transform or opacity of its own after.
export function winBurst(banner, { color = 'var(--gold)' } = {}) {
  if (!moving() || !banner?.isConnected) return;
  const box = banner.getBoundingClientRect();
  if (box.width === 0 || box.height === 0) return;
  const made = [];
  const keep = (node) => { made.push(node); return node; };
  const restore = keepTransform(banner);
  animate(banner, { scale: [0.86, 1], opacity: [0, 1], duration: 520, ease: 'outBack(1.8)', onComplete: () => { restore(); banner.style.removeProperty('opacity'); } });
  const glow = keep(piece('vfx-glow', { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`, borderRadius: '12px', '--vfx-color': color }));
  animate(glow, { opacity: [0, 1, 0], scale: [1.12, 1, 1.03], duration: 950, ease: 'outQuad' });
  for (let index = 0; index < 26; index++) { // sparks from along the banner, up or down and outward, never flat along it
    const x = box.left + Math.random() * box.width;
    const y = box.top + box.height / 2;
    const angle = (Math.random() < 0.5 ? -1 : 1) * (35 + Math.random() * 110);
    const spark = keep(piece('vfx-spark', { left: `${x}px`, top: `${y}px`, rotate: `${angle}deg`, '--vfx-color': color }));
    const reach = box.height * (0.9 + Math.random() * 1.1);
    const to = `${Math.round(Math.cos(angle * Math.PI / 180) * reach)}px ${Math.round(Math.sin(angle * Math.PI / 180) * reach)}px`;
    animate(spark, { translate: ['0px 0px', to], scale: [1, 0.2], opacity: [1, 0], duration: 560 + Math.random() * 280, delay: Math.random() * 160, ease: 'outCubic' });
  }
  setTimeout(() => { for (const node of made) node.remove(); }, 1500);
}

// A commander came onto the battlefield (mine or another player's): its sound, and around its card two rings, a glow the shape of the card, sparks and its name.
// `card` is the card's element (or null when it cannot be seen: then only the sound), `color` the player's color, `name` the card's name.
export function commanderBurst(card, { color = 'var(--gold)', name = '' } = {}) {
  const sound = settings.on ? commanderSoundFor(settings) : null;
  if (sound) play(sound);
  if (!moving() || !card?.isConnected) return;
  const box = card.getBoundingClientRect();
  if (box.width === 0 || box.height === 0) return;
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const size = Math.max(box.width, box.height);
  const made = [];
  const keep = (node) => { made.push(node); return node; };

  // the card lands: a little larger, then its size (the `scale` property only)
  animate(card, { scale: [1.28, 1], duration: 620, ease: 'outBack(2.2)', onComplete: keepTransform(card) });
  // the glow: a frame the shape of the card that flares and fades
  const glow = keep(piece('vfx-glow', { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`, '--vfx-color': color }));
  animate(glow, { opacity: [0, 1, 0], scale: [1.35, 1, 1.06], duration: 900, ease: 'outQuad' });
  // two rings that spread out from the middle
  for (const [delay, grow] of [[0, 3.2], [140, 2.4]]) {
    const ring = keep(piece('vfx-ring', { left: `${x - size / 2}px`, top: `${y - size / 2}px`, width: `${size}px`, height: `${size}px`, '--vfx-color': color }));
    animate(ring, { scale: [0.3, grow], opacity: [0.95, 0], borderWidth: ['6px', '1px'], duration: 820, delay, ease: 'outExpo' });
  }
  // sparks: thin streaks that fly out in every direction
  const count = 18;
  for (let index = 0; index < count; index++) {
    const angle = (index / count) * 360 + Math.random() * 12;
    const spark = keep(piece('vfx-spark', { left: `${x}px`, top: `${y}px`, rotate: `${angle}deg`, '--vfx-color': color }));
    const reach = size * (0.55 + Math.random() * 0.45);
    // (the CSS `translate` property moves on the screen, not along the turned piece, so the end point is worked out from the angle)
    const to = `${Math.round(Math.cos(angle * Math.PI / 180) * reach)}px ${Math.round(Math.sin(angle * Math.PI / 180) * reach)}px`;
    animate(spark, { translate: ['0px 0px', to], scale: [1, 0.2], opacity: [1, 0], duration: 520 + Math.random() * 260, delay: Math.random() * 120, ease: 'outCubic' });
  }
  // the name, rising above the card
  if (name) {
    const label = keep(piece('vfx-name', { left: `${x}px`, top: `${box.top}px`, '--vfx-color': color }));
    label.textContent = name;
    // kept inside the window: never past the left or right edge, and under the card when the card is at the very top
    const half = label.offsetWidth / 2;
    label.style.left = `${Math.max(half + 8, Math.min(x, window.innerWidth - half - 8))}px`;
    const below = box.top < 56;
    if (below) label.style.top = `${box.bottom + 6}px`;
    animate(label, { opacity: [0, 1, 1, 0], translate: below ? ['-50% 0px', '-50% 14px'] : ['-50% 0px', '-50% -34px'], duration: 1500, ease: 'outQuad' });
  }
  setTimeout(() => { for (const node of made) node.remove(); }, 1700); // (one timer for all of it: an effect cut short by a page change leaves nothing behind)
}

// The hand was sorted: each card's picture and cost hop up and back, one card after another from the left, while the cards glide to their new places.
export function sortHop(cards) {
  if (!moving()) return;
  const parts = [];
  const order = new Map();
  cards.forEach((card, index) => { for (const part of card.querySelectorAll(':scope > .face, :scope > .hand-cost')) { parts.push(part); order.set(part, index); } });
  if (!parts.length) return;
  animate(parts, {
    translate: [{ to: '0px -14px', duration: 150, ease: 'outQuad' }, { to: '0px 0px', duration: 260, ease: 'outBounce' }],
    delay: (part) => order.get(part) * 35,
    onComplete: () => { for (const part of parts) part.style.removeProperty('translate'); },
  });
}

// A life total changed on screen (any player's: shared/life-moves.mjs `showLife` calls this, see shared/life-fx.mjs; Kevin, 2026-12-08). Every copy of the number that
// can be seen flashes green or red; the number rolls to the new total; a big loss shakes it; and the change, "+3" or "-7", floats up ONCE per change, not from every copy:
// from the main copy (the life box, a pill on the Shared view, a player's panel) or, when none can be seen (another player in Seats and Grid), from the players list;
// never from your nameplate, which repeats your life box. Under reduced motion only the flash and the change, which fades in place.
// The element's own text is the new total all along (checks and screen readers read it): the roll is drawn by its ::after from data-roll, over its hidden text.
const LIST_LIFE = 'pp-life'; // (the players list: it floats a change only when no main copy did)
const PLATE_LIFE = 'plate-life'; // (your nameplate: a flash only)
const lifeTimers = new WeakMap(); // element -> the timer that ends its flash
const lifeRolls = new WeakMap(); // element -> its roll, cut short by a newer change
let mainFloats = []; // { key: 'old>new', at }: the changes a main copy floated just now (the players list skips those)
// The element's box when it can be seen, or null: hidden, see-through, or clipped away by a parent (a visually hidden head is 1 pixel wide and clipped, yet has a box).
function seenBox(element) {
  if (element.checkVisibility && !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return null;
  const box = element.getBoundingClientRect();
  let [left, top, right, bottom] = [Math.max(0, box.left), Math.max(0, box.top), Math.min(window.innerWidth, box.right), Math.min(window.innerHeight, box.bottom)];
  for (let node = element.parentElement; node && node !== document.body && right - left >= 4 && bottom - top >= 4; node = node.parentElement) {
    const style = getComputedStyle(node);
    if ((style.overflowX === 'visible' && style.overflowY === 'visible' && style.clip === 'auto') || style.display === 'contents') continue; // (display: contents has no box and clips nothing)
    const outer = node.getBoundingClientRect();
    [left, top, right, bottom] = [Math.max(left, outer.left), Math.max(top, outer.top), Math.min(right, outer.right), Math.min(bottom, outer.bottom)];
  }
  return right - left >= 4 && bottom - top >= 4 ? box : null;
}
function lifeEffect(element, from, to) {
  const change = lifeChange(from, to);
  if (!change || !settings.on || !element?.isConnected) return;
  const box = seenBox(element);
  if (!box) return; // (not on screen)
  // the flash: a color that fades back (CSS, nothing moves), started again by every change
  element.classList.remove('life-fx-gain', 'life-fx-loss');
  const base = getComputedStyle(element).color; // (its own color, read with no flash on: the rolling number fades back to it)
  void element.offsetWidth;
  element.classList.add(`life-fx-${change.kind}`);
  clearTimeout(lifeTimers.get(element));
  lifeTimers.set(element, setTimeout(() => element.classList.remove('life-fx-gain', 'life-fx-loss'), 950));
  const key = `${from}>${to}`;
  const now = performance.now();
  mainFloats = mainFloats.filter((entry) => now - entry.at < 600);
  if (element.classList.contains(LIST_LIFE)) {
    // (the main copy may be drawn just after the list: wait a moment, then float only if none did)
    setTimeout(() => { const later = seenBox(element); if (later && !mainFloats.some((entry) => entry.key === key && performance.now() - entry.at < 600)) floatLifeChange(later, change); }, 120);
  } else if (!element.classList.contains(PLATE_LIFE)) {
    mainFloats.push({ key, at: now });
    floatLifeChange(box, change);
  }
  if (!moving()) return;
  rollLife(element, from, to, base);
  if (change.big) animate(element, { translate: ['0px 0px', '-5px 0px', '5px 0px', '-4px 0px', '3px 0px', '0px 0px'], duration: 420, ease: 'linear', onComplete: () => { element.style.removeProperty('translate'); } });
  else animate(element, { scale: [1.22, 1], duration: 380, ease: 'outBack(2)', onComplete: keepTransform(element) });
}
function floatLifeChange(box, change) {
  const label = piece(`vfx-life-delta ${change.kind}${change.big ? ' big' : ''}`, { left: `${box.left + box.width / 2}px`, top: `${box.top}px` });
  label.textContent = change.text;
  const height = label.offsetHeight;
  const below = box.top - height < 4; // (a number at the very top of the window: the change shows under it, and goes down)
  label.style.top = `${below ? box.bottom + 2 : box.top - height - 2}px`;
  const half = label.offsetWidth / 2;
  label.style.left = `${Math.max(half + 4, Math.min(box.left + box.width / 2, window.innerWidth - half - 4))}px`;
  if (moving()) animate(label, { opacity: [0, 1, 1, 0], translate: below ? ['-50% 0px', '-50% 18px'] : ['-50% 0px', '-50% -26px'], duration: 1150, ease: 'outQuad' });
  else animate(label, { opacity: [0, 1, 1, 0], duration: 1400, ease: 'linear' });
  setTimeout(() => label.remove(), 1500);
}
function rollLife(element, from, to, base) {
  const previous = lifeRolls.get(element);
  if (previous) cancelAnimationFrame(previous.frame);
  const start = previous ? previous.value : from; // (a change during a roll goes on from the number showing)
  if (getComputedStyle(element).position === 'static') element.classList.add('life-fx-rel');
  if (!previous) element.style.setProperty('--life-base', base); // (during a roll the element's own color reads as the hidden text's: keep the first one)
  element.classList.add('life-fx-rolling');
  const roll = { frame: 0, value: start };
  const show = (value) => { roll.value = value; element.dataset.roll = lifeText(value); };
  lifeRolls.set(element, roll);
  const began = performance.now();
  const step = (now) => {
    const progress = (now - began) / ROLL_MS;
    if (progress >= 1 || !element.isConnected || lifeRolls.get(element) !== roll) {
      if (lifeRolls.get(element) === roll) { lifeRolls.delete(element); element.classList.remove('life-fx-rolling', 'life-fx-rel'); element.style.removeProperty('--life-base'); delete element.dataset.roll; }
      return;
    }
    show(rollValue(start, to, progress));
    roll.frame = requestAnimationFrame(step);
  };
  show(start);
  roll.frame = requestAnimationFrame(step);
}
watchLifeShown(lifeEffect);

// Death and exile (Kevin, 2026-12-08; shared/card-exits.mjs finds the cards): a card that left the battlefield for a graveyard leaves a ghost where it was, which darkens,
// sheds embers and flies into that player's graveyard; one that went to exile flashes a cold white, rises and flies into the exile; a token that left (it stops existing)
// darkens, sheds embers and fades where it was. Any player's cards. The page reads each card's place with cardPlace BEFORE it draws the move (the card is gone after),
// then calls cardExit once it has drawn it. The picture is never changed: the dark and the white are a veil drawn over it. Under reduced motion or with Effects off nothing
// is drawn (the card simply goes, as before). A card dropped on a pile already flies into it (src/card-fly.js): the pages do not call this for a drop.
export const MAX_EXITS = 24; // (a board wipe: the first 24 cards get a ghost)
// Where a card element is on the screen: { x, y, w, h, turn, src } (its middle, its upright size, 90 when tapped, the picture it shows), or null when it is not on screen.
export function cardPlace(card) {
  if (!card?.isConnected) return null;
  const box = card.getBoundingClientRect();
  if (box.width < 4 || box.height < 4) return null;
  const tapped = card.classList.contains('tapped');
  const picture = card.querySelector(':scope > .face img');
  return { x: box.left + box.width / 2, y: box.top + box.height / 2, w: tapped ? box.height : box.width, h: tapped ? box.width : box.height, turn: tapped ? 90 : 0, src: picture?.currentSrc || picture?.src || '' };
}
export function cardExit(place, { to = 'graveyard', pile = null } = {}) {
  if (!moving() || !place) return;
  const made = [];
  const keep = (node) => { made.push(node); return node; };
  const ghost = keep(piece(`vfx-ghost ${to}`, { left: `${place.x - place.w / 2}px`, top: `${place.y - place.h / 2}px`, width: `${place.w}px`, height: `${place.h}px`, transform: `rotate(${place.turn}deg)` })); // (anime reads and animates rotate and scale in `transform`)
  if (place.src) { const picture = document.createElement('img'); picture.alt = ''; picture.referrerPolicy = 'no-referrer'; picture.src = place.src; ghost.append(picture); }
  const veil = document.createElement('div');
  veil.className = 'vfx-ghost-veil';
  ghost.append(veil);
  const exile = to === 'exile';
  if (exile) {
    animate(veil, { opacity: [0, 0.9, 0.3], duration: 460, ease: 'outQuad' });
    const size = Math.max(place.w, place.h);
    const ring = keep(piece('vfx-ring', { left: `${place.x - size / 2}px`, top: `${place.y - size / 2}px`, width: `${size}px`, height: `${size}px`, '--vfx-color': '#e4f4ff' }));
    animate(ring, { scale: [0.4, 1.7], opacity: [0.9, 0], borderWidth: ['5px', '1px'], duration: 620, ease: 'outExpo' });
  } else {
    animate(veil, { opacity: [0, 0.74], duration: 320, ease: 'outQuad' });
    for (let index = 0; index < 12; index++) { // embers: small sparks that rise from the card and drift
      const ember = keep(piece('vfx-ember', { left: `${place.x + (Math.random() - 0.5) * place.w * 0.9}px`, top: `${place.y + (Math.random() - 0.1) * place.h * 0.45}px` }));
      animate(ember, { translate: ['0px 0px', `${Math.round((Math.random() - 0.5) * 30)}px ${-Math.round(30 + Math.random() * 50)}px`], scale: [1, 0.3], opacity: [0, 1, 0], duration: 650 + Math.random() * 350, delay: Math.random() * 220, ease: 'outQuad' });
    }
  }
  const target = to !== 'gone' && pile?.isConnected ? pile.getBoundingClientRect() : null;
  if (target && target.width > 0 && target.height > 0) {
    const dx = Math.round(target.left + target.width / 2 - place.x);
    const dy = Math.round(target.top + target.height / 2 - place.y);
    const shrink = Math.max(0.2, Math.min(1, Math.min(target.width, target.height * 0.72) / place.w));
    const hold = exile ? 200 : 300;
    animate(ghost, {
      translate: [{ to: exile ? '0px -16px' : '0px 0px', duration: hold, ease: 'outQuad' }, { to: `${dx}px ${dy}px`, duration: 440, ease: 'inOutQuad' }],
      scale: [{ to: 1, duration: hold }, { to: shrink, duration: 440, ease: 'inOutQuad' }],
      rotate: [{ to: `${place.turn}deg`, duration: hold }, { to: '0deg', duration: 440 }],
      opacity: [{ to: 1, duration: hold + 280 }, { to: 0.1, duration: 160 }],
    });
  } else {
    animate(ghost, { scale: [{ to: 1, duration: 300 }, { to: 0.86, duration: 420, ease: 'inQuad' }], opacity: [{ to: 1, duration: 300 }, { to: 0, duration: 420 }] }); // (a token, or no pile on screen: it fades where it was)
  }
  setTimeout(() => { for (const node of made) node.remove(); }, 1250);
}
// Plays the exits a page found: [{ to, place, pile }], at most MAX_EXITS of them.
export function cardExitsShown(exits) {
  for (const exit of (exits ?? []).slice(0, MAX_EXITS)) cardExit(exit.place, { to: exit.to, pile: exit.pile });
}

// The turn passed (shared/turn-handoff.mjs decides when, and what it says; Kevin, 2026-12-08): a band in the player's color wipes across `area` (my board, their seat,
// or the table) with "Your turn" and the turn number, or a thinner one with "Bob's turn", then wipes away, about a second and a half. It takes no clicks, and a newer
// pass replaces one still showing. Under reduced motion it fades in and out in place. Drawn by CSS animations (overlays.css), removed after.
export function turnSweep(area, { mine = false, title = '', line = '', color = 'var(--gold)' } = {}) {
  if (!settings.on || !title || !area?.isConnected) return;
  const box = area.getBoundingClientRect();
  const left = Math.max(0, box.left);
  const right = Math.min(window.innerWidth, box.right);
  const top = Math.max(0, box.top);
  const bottom = Math.min(window.innerHeight, box.bottom);
  if (right - left < 60 || bottom - top < 30) return; // (the area is off the screen)
  for (const old of document.querySelectorAll('.vfx-turn')) old.remove();
  const band = piece(`vfx-turn${mine ? ' mine' : ''}${moving() ? '' : ' still'}`, { left: `${left}px`, top: `${(top + bottom) / 2}px`, width: `${right - left}px`, '--vfx-color': color });
  const words = document.createElement('div');
  words.className = 'vfx-turn-words';
  const big = document.createElement('strong');
  if (mine) { // (Kevin, 2026-12-09: "Lets consider making it more flairish": the letters pop in one by one, a light sweeps across, the edges grow out from the middle, sparks; log entry 485)
    [...title].forEach((letter, index) => { const one = document.createElement('i'); one.textContent = letter; one.style.setProperty('--i', String(index)); big.append(one); });
    for (const name of ['vfx-turn-shine', 'vfx-turn-edge top', 'vfx-turn-edge bottom', 'vfx-turn-flare']) { const node = document.createElement('div'); node.className = name; band.append(node); }
  } else big.textContent = title;
  words.append(big);
  if (mine && line) { const small = document.createElement('span'); small.textContent = line; words.append(small); }
  band.append(words);
  const made = [band];
  if (mine && moving()) { // sparks off the two edges, outward, while the band is in
    const middle = (top + bottom) / 2;
    const half = 48;
    for (let index = 0; index < 28; index++) {
      const up = index % 2 === 0;
      const x = left + (right - left) * (0.12 + Math.random() * 0.76);
      const angle = (up ? -1 : 1) * (25 + Math.random() * 130);
      const spark = piece('vfx-spark', { left: `${x}px`, top: `${middle + (up ? -half : half)}px`, rotate: `${angle}deg`, '--vfx-color': color });
      made.push(spark);
      const reach = 40 + Math.random() * 90;
      const to = `${Math.round(Math.cos(angle * Math.PI / 180) * reach)}px ${Math.round(Math.sin(angle * Math.PI / 180) * reach)}px`;
      animate(spark, { translate: ['0px 0px', to], scale: [1, 0.15], opacity: [0, 1, 0], duration: 620 + Math.random() * 360, delay: 120 + Math.random() * 520, ease: 'outCubic' });
    }
  }
  setTimeout(() => { for (const node of made) node.remove(); }, mine && moving() ? 2500 : 1600);
}

// The step changed inside a turn (the tutorial, Kevin 2026-12-17: "whenever there is a step change, please add an indicator of some kind, similar to the screenwide
// banner when there's a turn change. shouldn't be the exact replica"): a slimmer band than the turn's, in the active player's color, across `area`. A chevron and the
// step's name slide in from the left over a line that draws itself under them, with the phase above in small capitals when the step is inside one (Combat, End);
// about a second, no clicks, and a newer step replaces one still showing. Under reduced motion it fades in place. Drawn by CSS animations (overlays.css).
export function stepSweep(area, { title = '', phase = '', color = 'var(--gold)' } = {}) {
  if (!settings.on || !title || !area?.isConnected) return;
  const box = area.getBoundingClientRect();
  const left = Math.max(0, box.left);
  const right = Math.min(window.innerWidth, box.right);
  const top = Math.max(0, box.top);
  const bottom = Math.min(window.innerHeight, box.bottom);
  if (right - left < 60 || bottom - top < 30) return; // (the area is off the screen)
  for (const old of document.querySelectorAll('.vfx-step')) old.remove();
  const band = piece(`vfx-step${moving() ? '' : ' still'}`, { left: `${left}px`, top: `${(top + bottom) / 2}px`, width: `${right - left}px`, '--vfx-color': color });
  const words = document.createElement('div');
  words.className = 'vfx-step-words';
  if (phase) { const small = document.createElement('span'); small.textContent = phase; words.append(small); }
  const big = document.createElement('strong');
  big.textContent = title;
  words.append(big);
  const line = document.createElement('div');
  line.className = 'vfx-step-line';
  band.append(words, line);
  setTimeout(() => band.remove(), 1300);
}
// A new game on the same page (the tutorial's Reset, a puzzle's Restart): the old game's turn and step bands go at once, not after their second or so.
export function clearSweeps() {
  for (const old of document.querySelectorAll('.vfx-turn, .vfx-step, .vfx-spark')) old.remove();
}

// Settings: an Effects switch and the commander sound, added to the end of `host` (Settings > General). Changing them makes no sound and no effect.
// Day and night (shared/day-night.mjs, src/day-night.js): the table's light, as body[data-light] ("day", "night", or none), drawn as layers of the felt under the cards
// (styles/game-shell.css). It fades over 1.4 s when a page sees the token turn; at once on a first look (a refresh) and with Effects off. Reduced motion keeps the fade: nothing moves.
export function tableLight(light, { fade = true } = {}) {
  const body = document.body;
  const now = light === 'day' || light === 'night' ? light : '';
  if ((body.dataset.light ?? '') === now) return;
  body.classList.toggle('light-instant', !fade || !settings.on);
  if (now) body.dataset.light = now; else delete body.dataset.light;
}

export function mountEffectSettings(host) {
  if (!host) return;
  const save = () => store.set(EFFECTS_KEY, writeEffects(settings));
  const onLabel = document.createElement('label');
  const on = Object.assign(document.createElement('input'), { type: 'checkbox', id: 'effects-on', checked: settings.on });
  onLabel.append(on, ' Effects');
  const soundLabel = document.createElement('label');
  const sound = Object.assign(document.createElement('select'), { id: 'commander-sound' });
  for (const [value, words] of Object.entries(COMMANDER_SOUNDS)) sound.append(Object.assign(document.createElement('option'), { value, textContent: words, selected: value === settings.commanderSound }));
  sound.disabled = !settings.on;
  soundLabel.append('Commander sound ', sound);
  on.addEventListener('change', () => { settings = { ...settings, on: on.checked }; sound.disabled = !on.checked; save(); });
  sound.addEventListener('change', () => { settings = { ...settings, commanderSound: sound.value }; save(); });
  host.append(onLabel, soundLabel);
}
