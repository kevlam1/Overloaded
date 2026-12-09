// The chips next to a player's life total: one small chip for each counter or mark the player has (an icon and a number; a mark such as the monarch is only
// the icon) and for each commander damage taken. What to show comes from chipEntries() in shared/player-counters.mjs; this only draws it. A chip is made once and
// then updated in place, so nothing flickers when a number changes. Text only: a player's name is another person's text and is never put in as markup.
import { counterIcon } from './counter-icons.js';
import { holdPress } from './hold-press.js';
import { askNumber } from './number-box.js';

const HOLD_MS = 450;

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

// entry: from counterEntry() or commanderDamageEntry(). onStep(id, delta): given for your own chips, which then work like the mana tracker's buttons (2026-12-04 feedback):
// a click adds 1, a right-click takes 1 away, Shift makes it 5, holding asks for a number (sent as the difference); a mark's click does nothing, its right-click takes it off.
// Returns { element, update(entry) }.
function chipNode(entry, onStep, onOpen = null) {
  const element = make('span', 'counter-chip');
  const opens = Boolean(entry.info && onOpen); // (the dungeon chip: a click opens its window, log entry 485)
  if (entry.info) onStep = null;
  element.setAttribute('role', onStep || opens ? 'button' : 'img');
  if (opens) {
    element.tabIndex = 0;
    element.classList.add('live');
    element.addEventListener('click', (event) => { event.stopPropagation(); onOpen(current.id, element); });
    element.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); onOpen(current.id, element); } });
  }
  let current = entry;
  if (onStep) {
    element.tabIndex = 0;
    element.classList.add('live');
    element.addEventListener('click', (event) => { event.stopPropagation(); if (element.dataset.held) { delete element.dataset.held; return; } if (!current.flag) onStep(current.id, event.shiftKey ? 5 : 1); });
    element.addEventListener('contextmenu', (event) => { event.preventDefault(); event.stopPropagation(); onStep(current.id, event.shiftKey && !current.flag ? -5 : -1); });
    element.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ' || event.key === '+' || event.key === 'ArrowUp') { event.preventDefault(); event.stopPropagation(); if (!current.flag) onStep(current.id, 1); }
      else if (event.key === '-' || event.key === 'ArrowDown' || event.key === 'Delete') { event.preventDefault(); event.stopPropagation(); onStep(current.id, -1); }
    });
    holdPress(element, async () => {
      if (current.flag) return;
      const value = await askNumber({ title: current.id.startsWith('damage:') ? `Commander damage from ${current.label}` : current.label, min: 0, max: 999, start: current.count, returnFocus: element });
      if (Number.isSafeInteger(value) && value !== current.count) onStep(current.id, value - current.count);
    }, HOLD_MS);
  }
  const icon = make('span', 'chip-icon');
  const count = make('strong', 'chip-count');
  const seat = make('span', 'chip-seat');
  const lethal = make('span', 'chip-lethal', 'lethal');
  element.append(icon, count, seat, lethal);
  let drawnKind = null;
  function update(next) {
    current = next;
    const damage = next.id.startsWith('damage:');
    const kind = damage ? 'damage' : next.kind;
    if (kind !== drawnKind) { icon.replaceChildren(counterIcon(kind) ?? ''); drawnKind = kind; }
    element.dataset.id = next.id;
    element.dataset.kind = kind;
    count.textContent = next.count.toLocaleString('en-US');
    count.hidden = Boolean(next.flag); // a mark is on or off: the icon is all there is
    // (Kevin, 2026-11-28) given the color of the player who dealt it (the Players section), a damage chip reads as their dot, their name and the number, like the pills on the table
    const from = damage && typeof next.color === 'string' && next.color !== '';
    element.classList.toggle('from', from);
    if (from) element.style.setProperty('--cd-color', next.color); else element.style.removeProperty('--cd-color');
    seat.textContent = damage ? (from ? next.name || `Seat ${next.seat}` : next.seat) : '';
    seat.hidden = !damage;
    lethal.hidden = !next.lethal;
    element.classList.toggle('lethal', next.lethal);
    const words = damage ? `Commander damage from ${next.label}: ${next.count}` : next.flag || next.info ? next.label : `${next.label} ${next.count}`;
    const how = onStep ? (next.flag ? ' (right-click: off)' : ' (click +1, right-click -1, hold to type)') : opens ? ' (click: open)' : '';
    element.classList.toggle('in', next.in === true);
    element.title = `${next.lethal ? `${words} (lethal at ${next.lethalAt})` : words}${how}`;
    element.setAttribute('aria-label', next.lethal ? `${words} (lethal)` : words);
  }
  update(entry);
  return { element, update };
}

// A block of chips. update(entries) draws exactly those entries (an entry that is gone loses its chip) and returns whether any chip is showing.
// { onStep }: your own chips, which can be changed (see chipNode).
export function mountCounterChips(container, { onStep = null, onOpen = null } = {}) {
  const nodes = new Map();
  return {
    element: container,
    update(entries) {
      const wanted = entries.map((entry) => {
        let node = nodes.get(entry.id);
        if (!node) { node = chipNode(entry, onStep, onOpen); nodes.set(entry.id, node); }
        node.update(entry);
        return node.element;
      });
      const ids = new Set(entries.map((entry) => entry.id));
      for (const id of [...nodes.keys()]) if (!ids.has(id)) nodes.delete(id);
      const same = wanted.length === container.children.length && wanted.every((element, index) => container.children[index] === element);
      if (!same) container.replaceChildren(...wanted);
      return wanted.length > 0;
    },
  };
}
