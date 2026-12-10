// The mana pool (2026-12-03 feedback: "a mana counter in the bottom left of the unused area, or a popup on the side for smaller views"): six mana symbols, W U B R G and C,
// each with the mana you have of it. A click adds 1, a right click takes 1 away, Shift makes it 5, a press held for a moment types a number (2026-12-03 feedback); Empty clears
// them all. Only for you: nothing is saved or sent. Each count has room for three digits, so the piece never changes width as the numbers grow.
// It floats like the action bar (src/floating-bar.js, kept under overloaded.manaPlace, the bottom left corner at first, as a column). Its title, "Mana", is the handle: drag it to move it, click it
// to fold the pool to the title alone (kept under overloaded.manaFolded; it starts folded).
import { mountFloatingBar } from './floating-bar.js';
import { manaNode } from './mana-pips.js';
import { holdPress } from './hold-press.js';
import { askNumber } from './number-box.js';

const HOLD_MS = 500;

export const POOL_COLORS = ['W', 'U', 'B', 'R', 'G', 'C'];
const NAMES = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green', C: 'colorless' };
const MAX = 999;

export function mountManaPool({ parent, store, room = null }) {
  const pool = Object.fromEntries(POOL_COLORS.map((color) => [color, 0]));
  const box = document.createElement('section');
  box.className = 'mana-pool';
  box.id = 'mana-pool';
  box.setAttribute('aria-label', 'Mana pool');
  const grip = document.createElement('button');
  grip.type = 'button';
  grip.className = 'mana-grip';
  const label = document.createElement('span');
  label.textContent = 'Mana';
  const sum = document.createElement('span');
  sum.className = 'mana-total';
  sum.textContent = '0';
  grip.append(label, sum); // (the total under the word, from 0, open or folded: 2026-12-04 feedback)
  grip.title = 'Click to fold, drag to move';
  const body = document.createElement('div');
  body.className = 'mana-body';
  const counts = new Map();
  for (const color of POOL_COLORS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mana-step';
    button.dataset.color = color;
    button.title = `${NAMES[color][0].toUpperCase()}${NAMES[color].slice(1)} mana: click +1, right-click -1, hold to type`;
    const count = document.createElement('span');
    count.className = 'mana-count num';
    button.append(manaNode(`{${color}}`), count);
    const change = (delta) => { pool[color] = Math.max(0, Math.min(MAX, pool[color] + delta)); draw(); };
    button.addEventListener('click', (event) => { if (button.dataset.held) { delete button.dataset.held; return; } change(event.shiftKey ? 5 : 1); });
    holdPress(button, async () => {
      const value = await askNumber({ title: `${NAMES[color][0].toUpperCase()}${NAMES[color].slice(1)} mana`, min: 0, max: MAX, start: pool[color], returnFocus: button });
      if (Number.isInteger(value)) { pool[color] = value; draw(); }
    }, HOLD_MS);
    button.addEventListener('contextmenu', (event) => { event.preventDefault(); change(event.shiftKey ? -5 : -1); });
    counts.set(color, { button, count });
    body.append(button);
  }
  const empty = document.createElement('button');
  empty.type = 'button';
  empty.className = 'mana-empty secondary';
  empty.textContent = 'Empty';
  empty.addEventListener('click', () => { for (const color of POOL_COLORS) pool[color] = 0; draw(); });
  body.append(empty);
  box.append(grip, body);
  parent.append(box);

  const listeners = []; // (log entry 508: the cast glow draws again when the box changes)
  function draw() {
    let total = 0;
    for (const color of POOL_COLORS) {
      const { button, count } = counts.get(color);
      count.textContent = String(pool[color]);
      button.classList.toggle('has', pool[color] > 0);
      button.setAttribute('aria-label', `${pool[color]} ${NAMES[color]} mana. Click to add 1, right-click to take 1 away.`);
      total += pool[color];
    }
    empty.disabled = total === 0;
    sum.textContent = String(total);
    for (const listener of listeners) listener();
  }
  const folded = () => store?.get('overloaded.manaFolded') ?? '1'; // (folded at first: open, it covers cards at the left of the battlefield)
  const fold = (on) => { body.hidden = on; box.classList.toggle('folded', on); grip.setAttribute('aria-expanded', String(!on)); };
  fold(folded() === '1');
  grip.addEventListener('click', () => { const on = !body.hidden; fold(on); store?.set('overloaded.manaFolded', on ? '1' : '0'); bar.relayout?.(); });
  // four players in Grid view (Kevin, 2026-12-07: "mana pill stays in the bottom left by default for all except 4player grid view"): the bottom left is the first player's graveyard there, so it starts at the middle of the bottom
  const gridOfFour = () => document.body.matches('.seats[data-view="grid"][data-seats="4"]');
  const defaultPlace = () => (gridOfFour() ? { dock: 'bottom', fx: 0.5, fy: 1 } : { dock: 'left', fx: 0, fy: 1 });
  const bar = mountFloatingBar({ bar: box, grip, store, key: 'overloaded.manaPlace', defaultPlace, clickThrough: true, room });
  let wasGridOfFour = gridOfFour();
  new MutationObserver(() => { if (gridOfFour() !== wasGridOfFour) { wasGridOfFour = !wasGridOfFour; bar.relayout(); } }).observe(document.body, { attributes: true, attributeFilter: ['class', 'data-view', 'data-seats'] });
  // (the bottom left corner, folded at first: 2026-12-03 feedback. Below the battlefield, where the first lands go; it covers only the lower edge of the
  // resting hand's first card. Lifted higher it covered that card's name.)
  draw();
  // Mana from tapping a land (src/tap-mana.js, log entry 485): add puts { G: 1 } (and the like) in, take takes it out again (never below 0; an Undo of the tap). The colors that
  // changed glow for a moment, and the folded title too (CSS; nothing moves under reduced motion).
  const glow = (colors) => {
    for (const node of [...colors.map((color) => counts.get(color)?.button), grip]) {
      if (!node) continue;
      node.classList.remove('mana-gained');
      void node.offsetWidth; // (to start the glow again)
      node.classList.add('mana-gained');
    }
  };
  const shift = (amounts, sign) => {
    const changed = [];
    for (const [color, amount] of Object.entries(amounts ?? {})) {
      if (!POOL_COLORS.includes(color) || !Number.isInteger(amount) || amount <= 0) continue;
      const next = Math.max(0, Math.min(MAX, pool[color] + sign * amount));
      if (next !== pool[color]) { pool[color] = next; changed.push(color); }
    }
    if (changed.length) { draw(); if (sign > 0) glow(changed); }
    return changed.length > 0;
  };
  return { listen: (listener) => listeners.push(listener), pool: () => ({ ...pool }), bar, add: (amounts) => shift(amounts, 1), take: (amounts) => shift(amounts, -1), element: box };
}
