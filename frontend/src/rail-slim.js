// Folding the right column (List 9, 2026-12-05, log entry 409: "collapse the right dock column entirely, leaving a smaller version of the players' names and life and of the control bar").
// A small tab on the column's left edge folds it to a narrow strip and opens it again. Folded (body.rail-slim, styles in src/styles/game-shell.css), the Players section keeps each
// player's name and life, the control bar keeps its buttons as icons (their words stay for a screen reader and as tooltips) and your life, and the game history and the stack are hidden
// until it opens again; tools dragged out to float are not changed. The choice is kept in this browser. onChange() is called after a change, so the page can lay things out again.
import { makeSafeStore } from './safe-store.js';

const KEY = 'overloaded.railSlim';
const NS = 'http://www.w3.org/2000/svg';

export function mountRailSlim({ store = makeSafeStore(), onChange = () => {} } = {}) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'rail-toggle';
  const svg = document.createElementNS(NS, 'svg');
  for (const [name, value] of Object.entries({ width: '12', height: '12', viewBox: '0 0 12 12', fill: 'none', 'aria-hidden': 'true' })) svg.setAttribute(name, value);
  const path = document.createElementNS(NS, 'path');
  for (const [name, value] of Object.entries({ d: 'M4 2l4 4-4 4', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) path.setAttribute(name, value);
  svg.append(path);
  button.append(svg);
  document.body.append(button);

  function set(slim, { save = true } = {}) {
    document.body.classList.toggle('rail-slim', slim);
    const words = slim ? 'Open the side column' : 'Fold the side column';
    button.setAttribute('aria-label', words);
    button.title = words;
    button.setAttribute('aria-pressed', String(slim));
    if (save) store.set(KEY, slim ? '1' : '0');
    requestAnimationFrame(() => { window.dispatchEvent(new Event('resize')); onChange(slim); }); // (the boards, the hand and the floating tools measure the room again)
  }
  button.addEventListener('click', () => set(!document.body.classList.contains('rail-slim')));
  set(store.get(KEY) === '1', { save: false });
  return { set, isSlim: () => document.body.classList.contains('rail-slim') };
}
