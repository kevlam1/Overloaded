// The "More..." window of Add counter (Kevin, 2026-12-03): every counter there is, in rows and columns, in two groups (Most used, then All counters A to Z), with Custom...
// at the top and a search box. openCounterPicker({ title }) gives a promise of the chosen line's id ('counteradd:<key>' or 'counteradd:custom'), or null when it is closed
// (Escape, Close, or a click outside). It fades in and out (src/fade.js); under prefers-reduced-motion it simply appears and goes.
import { dragByTitle } from './drag-title.js';
import { allCounterItems, COUNTER_GROUPS } from '../../shared/counter-catalog.mjs';
import { manaIcon } from './mana-icon.js';
import { fadeOut } from './fade.js';

const make = (tag, className, text) => { const element = document.createElement(tag); if (className) element.className = className; if (text !== undefined) element.textContent = text; return element; };
let current = null;

export function openCounterPicker({ title = 'Add counter', returnFocus = null } = {}) {
  current?.close(null);
  return new Promise((resolve) => {
    const shade = make('div', 'counter-picker-shade');
    const box = make('div', 'counter-picker');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', title);
    const head = make('div', 'counter-picker-head');
    head.append(make('h2', 'counter-picker-title', title));
    dragByTitle(box, head); // (its title drags it: Kevin, 2026-12-05, entry 414)
    const search = make('input', 'counter-picker-search');
    search.type = 'search';
    search.placeholder = 'Search counters';
    search.setAttribute('aria-label', 'Search counters');
    const shut = make('button', 'counter-picker-close', '✕');
    shut.type = 'button';
    shut.setAttribute('aria-label', 'Close');
    head.append(search, shut);
    box.append(head);
    const body = make('div', 'counter-picker-body');
    const items = allCounterItems();
    const custom = items.find((item) => item.group === 'custom');
    const customButton = make('button', 'counter-pick counter-pick-custom', custom.label);
    customButton.type = 'button';
    customButton.dataset.id = custom.id;
    customButton.title = 'A counter with a name of your own';
    body.append(customButton);
    const sections = [];
    for (const [group, heading] of Object.entries(COUNTER_GROUPS)) {
      const section = make('section', 'counter-picker-group');
      section.append(make('h3', 'counter-picker-heading', heading));
      const grid = make('div', 'counter-picker-grid');
      for (const item of items.filter((each) => each.group === group)) {
        const button = make('button', 'counter-pick');
        button.type = 'button';
        button.dataset.id = item.id;
        button.dataset.label = item.label.toLowerCase();
        if (item.icon) { const icon = manaIcon(item.icon); if (icon) button.append(icon); }
        button.append(make('span', 'counter-pick-label', item.label));
        grid.append(button);
      }
      section.append(grid);
      body.append(section);
      sections.push(section);
    }
    const none = make('p', 'counter-picker-none', 'No counter by that name.');
    none.hidden = true;
    body.append(none);
    box.append(body);
    shade.append(box);
    document.body.append(shade);

    search.addEventListener('input', () => {
      const words = search.value.trim().toLowerCase();
      let shown = 0;
      for (const section of sections) {
        let inSection = 0;
        for (const button of section.querySelectorAll('.counter-pick')) { const match = !words || button.dataset.label.includes(words); button.hidden = !match; if (match) inSection++; }
        section.hidden = inSection === 0;
        shown += inSection;
      }
      none.hidden = shown > 0;
    });
    search.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); box.querySelector('.counter-picker-group .counter-pick:not([hidden])')?.click(); } });
    body.addEventListener('click', (event) => { const button = event.target.closest('.counter-pick'); if (button) close(button.dataset.id); });
    shut.addEventListener('click', () => close(null));
    shade.addEventListener('pointerdown', (event) => { if (event.target === shade) close(null); });
    const onKey = (event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(null); } };
    document.addEventListener('keydown', onKey, true);
    let done = false;
    function close(value) {
      if (done) return;
      done = true;
      current = null;
      document.removeEventListener('keydown', onKey, true);
      fadeOut(shade);
      if (value === null && returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
      resolve(value);
    }
    current = { close };
    // (after the menu that opened it has closed and given the focus back to its card)
    requestAnimationFrame(() => { if (!done) search.focus({ preventScroll: true }); });
  });
}
