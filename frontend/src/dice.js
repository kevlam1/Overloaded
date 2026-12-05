// Dice and coins on the table (Kevin, 2026-12-02): the "Roll dice / Flip coin" window, the dice tumbling over the battlefield, and the banner at the top
// that says who rolled what. The rules of a roll are in shared/dice.mjs. Every animation is skipped under prefers-reduced-motion.
import { dragByTitle } from './drag-title.js';
import { DICE, MAX_DICE, rollDice, readSides } from '../../shared/dice.mjs';

const make = (tag, className, text) => { const element = document.createElement(tag); if (className) element.className = className; if (text !== undefined) element.textContent = text; return element; };
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const NS = 'http://www.w3.org/2000/svg';

// The outline of each die (24 by 24), drawn with lines only.
const SHAPES = {
  coin: '<ellipse cx="12" cy="12" rx="7" ry="10"/><ellipse cx="12" cy="12" rx="4" ry="7"/>',
  d4: '<path d="M12 3 21 20H3Z"/><path d="M12 3v17"/>',
  d6: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.3"/><circle cx="15" cy="15" r="1.3"/><circle cx="15" cy="9" r="1.3"/><circle cx="9" cy="15" r="1.3"/>',
  d8: '<path d="M12 2 21 12 12 22 3 12Z"/><path d="M3 12h18"/>',
  d10: '<path d="M12 2 21 10 12 22 3 10Z"/><path d="M3 10 12 14 21 10M12 14v8"/>',
  d12: '<path d="M12 2 21 9 18 20H6L3 9Z"/><path d="M12 7 16 10 14.5 15H9.5L8 10Z"/>',
  d20: '<path d="M12 2 21 7v10l-9 5-9-5V7Z"/><path d="M12 7 17 15H7Z"/>',
  d100: '<path d="M9 3 16 9 9 20 2 9Z"/><path d="M15 4 22 10 15 21"/>',
  custom: '<path d="M12 2 21 7v10l-9 5-9-5V7Z"/>',
};
function shape(id, size = 30) {
  const svg = document.createElementNS(NS, 'svg');
  for (const [name, value] of [['viewBox', '0 0 24 24'], ['width', String(size)], ['height', String(size)], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.6'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']]) svg.setAttribute(name, value);
  svg.innerHTML = SHAPES[id] ?? SHAPES.custom;
  return svg;
}

let open = null;
// onRoll(roll): called with the result of shared/dice.mjs rollDice; the page records it, shows it and tells the table.
export function openDiceWindow({ onRoll, returnFocus = null }) {
  open?.close();
  let count = 1;
  const overlay = make('div', 'dice-overlay');
  const panel = make('div', 'dice-window');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', 'Roll dice or flip a coin');
  const head = make('div', 'dice-head');
  const close = make('button', 'dice-close', '×'); close.type = 'button'; close.setAttribute('aria-label', 'Close');
  head.append(make('h2', 'dice-title', 'Roll Dice / Flip Coin'), close);
  dragByTitle(panel, head); // (its title drags it: Kevin, 2026-12-05, entry 414)
  const countRow = make('div', 'dice-count');
  const minus = make('button', 'dice-step', '−'); minus.type = 'button'; minus.setAttribute('aria-label', 'Fewer');
  const plus = make('button', 'dice-step', '+'); plus.type = 'button'; plus.setAttribute('aria-label', 'More');
  const number = make('span', 'dice-count-value num', '1');
  countRow.append(make('span', 'dice-count-label', 'How many at once'), minus, number, plus);
  const grid = make('div', 'dice-grid');
  for (const die of DICE) {
    const button = make('button', 'dice-pick'); button.type = 'button'; button.dataset.die = die.id;
    button.append(shape(die.id), make('span', 'dice-pick-label', die.label));
    button.addEventListener('click', () => roll(die.coin ? { coin: true } : { sides: die.sides }));
    grid.append(button);
  }
  const custom = make('form', 'dice-custom'); custom.noValidate = true;
  const input = make('input', 'dice-custom-input'); input.inputMode = 'numeric'; input.placeholder = '2–100'; input.setAttribute('aria-label', 'Sides of a custom die');
  const go = make('button', 'dice-custom-roll', 'Roll'); go.type = 'submit'; go.disabled = true;
  custom.append(make('span', 'dice-custom-d', 'D'), input, go);
  panel.append(head, countRow, grid, make('p', 'dice-or', 'or a custom die'), custom);
  overlay.append(panel);
  document.body.append(overlay);

  const show = () => { number.textContent = String(count); minus.disabled = count <= 1; plus.disabled = count >= MAX_DICE; };
  show();
  minus.addEventListener('click', () => { count = Math.max(1, count - 1); show(); });
  plus.addEventListener('click', () => { count = Math.min(MAX_DICE, count + 1); show(); });
  input.addEventListener('input', () => { go.disabled = readSides(input.value) === null; });
  custom.addEventListener('submit', (event) => { event.preventDefault(); const sides = readSides(input.value); if (sides !== null) roll({ sides }); });
  function roll(what) {
    const result = rollDice({ ...what, count });
    if (!result) return;
    shut();
    onRoll(result);
  }
  const onKey = (event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); shut(); } };
  function shut() {
    overlay.remove();
    window.removeEventListener('keydown', onKey, true);
    if (open?.overlay === overlay) open = null;
    returnFocus?.focus?.({ preventScroll: true });
  }
  close.addEventListener('click', shut);
  overlay.addEventListener('pointerdown', (event) => { if (event.target === overlay) shut(); });
  window.addEventListener('keydown', onKey, true);
  open = { overlay, close: shut };
  grid.querySelector('[data-die="d20"]')?.focus({ preventScroll: true });
}

// The dice tumble onto the middle of host (the battlefield) and settle on their results, then fade. Returns a promise that ends when they have settled.
export async function showRoll(roll, host) {
  const box = host?.getBoundingClientRect();
  if (!box || !box.width) return;
  if (!still()) { // real 3D dice (three.js, loaded on the first roll); the flat dice below if it cannot run (no WebGL)
    try { const { throwDice } = await import('./dice3d.js'); return await throwDice(roll, box); } catch { /* (the flat dice instead) */ }
  }
  const layer = make('div', 'dice-layer');
  document.body.append(layer);
  const id = roll.coin ? 'coin' : (DICE.find((die) => !die.coin && die.sides === roll.sides)?.id ?? 'custom');
  const gap = 84;
  const startX = box.left + box.width / 2 - ((roll.results.length - 1) * gap) / 2;
  const settles = roll.results.map((result, index) => {
    const die = make('div', `dice-die${roll.coin ? ' coin' : ''}`);
    const body = shape(id, 64); body.replaceChildren(body.firstElementChild); // (only the outline: the number goes inside)
    die.append(body, make('span', 'dice-face num', ''));
    die.style.left = `${startX + index * gap - 36}px`;
    die.style.top = `${box.top + box.height / 2 - 36}px`;
    layer.append(die);
    const face = die.querySelector('.dice-face');
    const label = (value) => (roll.coin ? (value === 'heads' ? 'H' : 'T') : String(value));
    if (still()) { face.textContent = label(result); return Promise.resolve(); }
    const spin = setInterval(() => { face.textContent = label(roll.coin ? (Math.random() < 0.5 ? 'heads' : 'tails') : 1 + Math.floor(Math.random() * roll.sides)); }, 70);
    const from = (index % 2 ? 1 : -1) * (140 + Math.random() * 80);
    const turns = roll.coin
      ? [{ transform: `translate(${from / 3}px, 160px) rotateX(0deg) scale(0.6)` }, { transform: 'translate(0, -90px) rotateX(900deg) scale(1.15)', offset: 0.55 }, { transform: 'translate(0, 0) rotateX(1800deg) scale(1)' }]
      : [{ transform: `translate(${from}px, -120px) rotate(${from * 3}deg) scale(0.7)`, opacity: 0 }, { transform: `translate(${from / 4}px, 10px) rotate(${from}deg) scale(1.05)`, opacity: 1, offset: 0.45 }, { transform: 'translate(0, -18px) rotate(12deg)', offset: 0.7 }, { transform: 'translate(0, 0) rotate(0deg) scale(1)' }];
    const motion = die.animate(turns, { duration: 1000 + index * 90, easing: 'cubic-bezier(.2, .7, .3, 1)' });
    return motion.finished.catch(() => {}).then(() => { clearInterval(spin); face.textContent = label(result); die.classList.add('settled'); });
  });
  const done = Promise.all(settles);
  done.then(() => setTimeout(() => { layer.classList.add('fading'); setTimeout(() => layer.remove(), still() ? 0 : 400); }, 2600));
  return done;
}

// The banner at the top of the window: "Bob rolled a 17 on a D20." It stays 4.5 seconds; a new one takes its place.
let banner = null;
let bannerTimer = null;
export function announce(text) {
  if (!banner) { banner = make('div', 'roll-banner'); banner.setAttribute('role', 'status'); document.body.append(banner); }
  banner.textContent = text;
  banner.classList.remove('shown');
  void banner.offsetWidth; // (so the entrance plays again for a new roll)
  banner.classList.add('shown');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => banner?.classList.remove('shown'), 4500);
}
