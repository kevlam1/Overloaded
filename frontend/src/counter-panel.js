// The counters panel that opens under your life total on the table page (Kevin, 2026-11-20): commander damage you have taken from each seat with a commander (the player and their
// commander), then your counters (poison and so on), each line with its number. It stays open while you change numbers, and closes on
// Escape, a click outside it, or a second press on the button that opened it. The lines come from shared/player-counters.mjs counterPanelRows; the page does the change.
// Each line is ONE button, like the mana tracker's (2026-12-04 feedback): a click adds 1, a right-click takes 1 away, Shift makes it 5, and holding it asks for a number. A mark
// (the monarch and the rest) shows On or Off. It also opens at the pointer (openAt), for a right-click on the life total.
// Plain DOM. Names are other people's text: put in as text, never as markup.
import { holdPress } from './hold-press.js';
import { askNumber } from './number-box.js';

const HOLD_MS = 450;

function make(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}

// anchor: the button that opens it (or null). groups(): the groups to show now. onStep(id, delta): a line was changed (id as in counterPanelRows; a typed number is sent as
// the difference). onClose(): it closed. Returns { update(), close(), isOpen(), openAt(x, y, returnFocus) }.
export function createCounterPanel({ anchor, groups, onStep, onClose = () => {} }) {
  let panel = null;
  let point = null; // { x, y } when opened at the pointer
  let back = null; // what gets the focus back on Escape
  const outside = (event) => { if (panel && !panel.contains(event.target) && !anchor?.contains(event.target) && !event.target.closest?.('.number-box')) close(); };
  const keys = (event) => { if (event.key === 'Escape' && panel && !document.querySelector('.number-box')) { event.preventDefault(); const to = back; close(); to?.focus?.({ preventScroll: true }); } };

  function draw() {
    if (!panel) return;
    const focusedId = document.activeElement?.closest?.('.cp-row')?.dataset.id ?? null;
    panel.replaceChildren();
    const all = groups();
    if (!all.length) panel.append(make('p', 'cp-empty', 'Nothing to count.'));
    for (const group of all) {
      panel.append(make('h3', 'cp-title', group.title));
      for (const row of group.rows) {
        const line = make('div', `cp-row${row.lethal ? ' lethal' : ''}`);
        line.dataset.id = row.id;
        const words = make('div', 'cp-words');
        words.append(make('span', 'cp-label', row.label));
        if (row.detail) words.append(make('span', 'cp-detail', row.detail));
        const count = make('button', 'cp-count', row.flag ? (row.count ? 'On' : 'Off') : String(row.count));
        count.type = 'button';
        const name = `${row.label}${row.detail ? ` (${row.detail})` : ''}`;
        count.setAttribute('aria-label', row.flag ? `${name}: ${row.count ? 'on' : 'off'}` : `${name}: ${row.count}${row.lethal ? ', lethal' : ''}`);
        count.title = row.flag ? 'Click: on. Right-click: off.' : 'Click +1, right-click -1, Shift 5, hold to type.';
        count.classList.toggle('on', Boolean(row.flag && row.count));
        count.addEventListener('click', (event) => { if (count.dataset.held) { delete count.dataset.held; return; } onStep(row.id, row.flag ? (row.count ? -1 : 1) : event.shiftKey ? 5 : 1); });
        count.addEventListener('contextmenu', (event) => { event.preventDefault(); event.stopPropagation(); onStep(row.id, event.shiftKey && !row.flag ? -5 : -1); });
        count.addEventListener('keydown', (event) => { if (event.key === '-' || event.key === 'ArrowDown') { event.preventDefault(); onStep(row.id, -1); } else if (event.key === '+' || event.key === '=' || event.key === 'ArrowUp') { event.preventDefault(); onStep(row.id, 1); } });
        if (!row.flag) holdPress(count, async () => {
          const value = await askNumber({ title: name, min: 0, max: 999, start: row.count, returnFocus: count });
          if (Number.isSafeInteger(value) && value !== row.count) onStep(row.id, value - row.count);
        }, HOLD_MS);
        line.append(words, count);
        panel.append(line);
        if (row.id === focusedId) queueMicrotask(() => line.querySelector('.cp-count')?.focus({ preventScroll: true })); // a redrawn line keeps the pressed button focused
      }
    }
    put();
  }
  function put() {
    const at = point ? { left: point.x, right: point.x, top: point.y, bottom: point.y } : anchor.getBoundingClientRect();
    const box = panel.getBoundingClientRect();
    const room = document.documentElement;
    const below = at.bottom + 4 + box.height <= room.clientHeight - 8;
    panel.style.left = `${Math.max(8, Math.min(at.left, room.clientWidth - box.width - 8))}px`;
    panel.style.top = `${Math.max(8, below ? at.bottom + 4 : at.top - 4 - box.height)}px`;
  }
  function open(at = null, returnFocus = anchor) {
    if (panel) close();
    point = at;
    back = returnFocus;
    panel = make('div', 'counter-panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Counters and commander damage');
    document.body.append(panel);
    anchor?.setAttribute('aria-expanded', 'true');
    draw();
    panel.querySelector('.cp-count')?.focus({ preventScroll: true });
    setTimeout(() => document.addEventListener('pointerdown', outside, true), 0); // (not the press that opened it)
    document.addEventListener('keydown', keys);
  }
  function close() {
    if (!panel) return;
    panel.remove();
    panel = null;
    anchor?.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', keys);
    onClose();
  }
  anchor?.addEventListener('click', () => (panel && !point ? close() : open()));
  return { update: draw, close, isOpen: () => panel !== null, openAt: (x, y, returnFocus = null) => open({ x, y }, returnFocus) };
}
