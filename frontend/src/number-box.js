// The small "X" box (Kevin, 2026-11-15): a menu line such as "Draw X..." opens it, you type a whole number and press Enter (or OK), and the line is done that many times.
// Since 2026-12-02 (Kevin): it opens in the middle of the screen, its title is a handle to drag it elsewhere, it says in a line what the number does (hint), it has no
// limit but what the number means (min, and max only where a caller sets one), and it can ask for more than one number at once (fields: Cascade's mana value and times).
// What is accepted is decided in shared/number-input.mjs; the last number used is kept in this browser and offered next time.
// askNumber({ title, hint, min, max, unit, returnFocus, start, parse }) gives a promise of the number, or null when it is cancelled (Escape, Cancel, or a click outside).
// askNumber({ title, hint, fields: [{ key, label, min, start }] }) gives { key: number } instead.
import { parseCount, startingCount, COUNT_LIMIT } from '../../shared/number-input.mjs';
import { makeSafeStore } from './safe-store.js';
import { fadeOut } from './fade.js';

const LAST_KEY = 'overloaded.lastNumber';
const store = makeSafeStore();
let current = null; // { close } while a box is open: only one at a time

const make = (tag, className, text) => { const element = document.createElement(tag); if (className) element.className = className; if (text !== undefined) element.textContent = text; return element; };

// start: the text the box starts with; parse(text): { ok, value, message } in place of the usual whole number (a life total takes a sign and 16 digits: 2026-12-02).
// (x and y are still accepted from older callers and ignored: the box is in the middle of the screen.)
export function askNumber({ title, hint = '', min = 1, max = COUNT_LIMIT, unit = '', returnFocus = null, start, parse, fields = null } = {}) {
  current?.close(null);
  const many = Array.isArray(fields) && fields.length > 0;
  const specs = many ? fields : [{ key: 'value', label: '', min, max, start, parse }];
  return new Promise((resolve) => {
    const box = make('form', 'number-box');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', String(title ?? 'Number'));
    box.noValidate = true;
    const heading = make('div', 'number-box-title', String(title ?? 'Number'));
    heading.title = 'Drag to move';
    box.append(heading);
    if (hint) box.append(make('p', 'number-box-hint', hint));
    const note = make('p', 'number-box-note', '');
    note.setAttribute('role', 'status');
    note.id = 'number-box-note';
    const rows = specs.map((spec) => {
      const low = Number.isInteger(spec.min) ? spec.min : 1;
      const high = Number.isInteger(spec.max) ? spec.max : COUNT_LIMIT;
      const read = spec.parse ?? ((text) => parseCount(text, { min: low, max: high }));
      const field = make('input', 'number-box-input');
      field.type = 'text';
      field.inputMode = 'numeric';
      field.autocomplete = 'off';
      field.spellcheck = false;
      field.setAttribute('aria-label', spec.label || (unit ? `${title} (${unit})` : String(title)));
      field.setAttribute('aria-describedby', 'number-box-note');
      field.value = spec.start !== undefined ? String(spec.start) : String(startingCount(store.get(LAST_KEY), { min: low, max: high }));
      field.addEventListener('input', () => { note.classList.remove('bad'); field.removeAttribute('aria-invalid'); note.textContent = ''; });
      // Buttons as well as typing (Kevin's friends, 2026-11-26): - and + beside the box.
      const step = (delta) => { const now = read(field.value); const base = now.ok ? now.value : low; field.value = String(Math.min(high, Math.max(low, base + delta))); field.dispatchEvent(new Event('input')); };
      const minus = make('button', 'number-box-step', '−'); minus.type = 'button'; minus.setAttribute('aria-label', 'One less'); minus.addEventListener('click', () => step(-1));
      const plus = make('button', 'number-box-step', '+'); plus.type = 'button'; plus.setAttribute('aria-label', 'One more'); plus.addEventListener('click', () => step(1));
      const line = make('div', 'number-box-line'); line.append(minus, field, plus);
      if (spec.label) { const label = make('label', 'number-box-label', spec.label); label.append(line); box.append(label); } else box.append(line);
      return { spec, field, read };
    });
    const buttons = make('div', 'number-box-buttons');
    const ok = make('button', 'number-box-ok', 'OK'); ok.type = 'submit';
    const cancel = make('button', 'number-box-cancel', 'Cancel'); cancel.type = 'button';
    buttons.append(ok, cancel);
    box.append(note, buttons);
    document.body.append(box);

    // In the middle of the screen; the title drags it (kept inside the window).
    const put = (left, top) => {
      const room = document.documentElement;
      const size = box.getBoundingClientRect();
      box.style.left = `${Math.max(8, Math.min(left, room.clientWidth - size.width - 8))}px`;
      box.style.top = `${Math.max(8, Math.min(top, room.clientHeight - size.height - 8))}px`;
    };
    heading.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      const at = box.getBoundingClientRect();
      const dx = event.clientX - at.left;
      const dy = event.clientY - at.top;
      heading.setPointerCapture?.(event.pointerId);
      const move = (e) => put(e.clientX - dx, e.clientY - dy);
      const up = () => { heading.removeEventListener('pointermove', move); heading.removeEventListener('pointerup', up); heading.removeEventListener('pointercancel', up); };
      heading.addEventListener('pointermove', move);
      heading.addEventListener('pointerup', up);
      heading.addEventListener('pointercancel', up);
    });
    let done = false;
    const onOutside = (event) => { if (!box.contains(event.target)) close(null); };
    const onKey = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(null); }
    };
    function close(value) {
      if (done) return;
      done = true;
      current = null;
      document.removeEventListener('pointerdown', onOutside, true);
      document.removeEventListener('keydown', onKey, true);
      fadeOut(box);
      if (value === null && returnFocus && returnFocus.isConnected) returnFocus.focus({ preventScroll: true });
      resolve(value);
    }
    box.addEventListener('submit', (event) => {
      event.preventDefault();
      const out = {};
      for (const { spec, field, read } of rows) {
        const result = read(field.value);
        if (!result.ok) { note.textContent = spec.label ? `${spec.label}: ${result.message}` : result.message; note.classList.add('bad'); field.setAttribute('aria-invalid', 'true'); field.focus(); return; }
        out[spec.key] = result.value;
      }
      if (!many && !parse) store.set(LAST_KEY, String(out.value));
      close(many ? out : out.value);
    });
    cancel.addEventListener('click', () => close(null));
    document.addEventListener('pointerdown', onOutside, true);
    document.addEventListener('keydown', onKey, true);
    current = { close };
    const size = box.getBoundingClientRect();
    put((document.documentElement.clientWidth - size.width) / 2, (document.documentElement.clientHeight - size.height) / 2);
    rows[0].field.focus({ preventScroll: true });
    rows[0].field.select();
  });
}
