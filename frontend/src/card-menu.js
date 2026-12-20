// The right-click menu of a card: the card's name as a heading and a short list of choices (what is offered is decided in
// shared/card-menu.mjs). One menu at a time. It opens at the pointer and stays inside the window; it closes on a choice, Escape,
// Tab, a click elsewhere, a scroll, a resize or when the window loses focus. By keyboard: Up and Down move, Home and End jump, Right
// opens a heading's menu, Left goes back, Enter and Space choose. A heading ("View", "Move to") opens its lines in a box of their own beside it
// (Kevin, 2026-11-15, not inside the same box any more): on hover or click with a mouse, Right with a keyboard. Card names go in as text.
import { askNumber } from './number-box.js';
import { manaIcon } from './mana-icon.js';
import { fadeOut } from './fade.js';
import { parseCount, startingCount } from '../../shared/number-input.mjs';
import { makeSafeStore } from './safe-store.js';
import { keybinds } from './keybinds.js';
import { arcSuits, arcLine, placeArc, arcOut } from './menu-arc.js';

// (Kevin, 2026-11-28: rework the menus) a line whose action has a key shows the key at its right (drawn from data-key by the style sheet, so the line's words stay its text),
// and the lines are in groups with a thin line between them: what the card does, where it moves, then the stack, pings and details.
// Every key of the action is shown (Tap: E / Q), read from the player's keys each time a menu opens, so a key changed in Settings shows at once (Kevin, 2026-12-07: Rotate had no key and Tap showed only E).
// A line may name its own actions in `keys` (View details and View graveyard: the V key works only on some zones).
const KEYED = { attack: 'attack', tap: 'tap', flip: 'flip', rotate: 'rotate', 'move:command': 'toCommand', draw: 'draw', shuffle: 'shuffle', mulligan: 'mulligan' };
const groupOf = (id) => (id !== 'move:battlefield' && /^(move|moveall|movetop|intolibrary|shuffleinto|discard)/.test(String(id)) ? 'move' : ['stack', 'details', 'ping', 'peek'].includes(String(id)) ? 'more' : 'act');

// The number in a line that has its own box (Scry [1], Mill [1]) is remembered per line (Kevin, 2026-11-15), in this browser.
const NUMBERS_KEY = 'overloaded.menuNumbers';
const numberStore = makeSafeStore();
const rememberedNumbers = () => { try { const data = JSON.parse(numberStore.get(NUMBERS_KEY) ?? '{}'); return data && typeof data === 'object' && !Array.isArray(data) ? data : {}; } catch { return {}; } };
const rememberNumber = (key, value) => numberStore.set(NUMBERS_KEY, JSON.stringify({ ...rememberedNumbers(), [key]: value }));

const SVG_NS = 'http://www.w3.org/2000/svg';
// the arrow on a heading: a chevron pointing at the box that opens beside it, turned round when that box opens on the left (width, height and fill set on the element)
function chevron() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '10'); svg.setAttribute('height', '10'); svg.setAttribute('viewBox', '0 0 10 10'); svg.setAttribute('fill', 'none'); svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'card-menu-arrow');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M3 1.8L6.6 5L3 8.2'); path.setAttribute('stroke', 'currentColor'); path.setAttribute('stroke-width', '1.8'); path.setAttribute('stroke-linecap', 'round'); path.setAttribute('stroke-linejoin', 'round'); path.setAttribute('fill', 'none');
  svg.append(path);
  return svg;
}
let current = null; // the menu on screen: { close }

function make(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}

// Whether a scroll of `target` moves `anchor` on screen: the page scrolling, or a box that holds it. With no anchor, only the page.
export function scrollMoves(target, anchor) {
  if (!target || target.nodeType === 9 || target === target.ownerDocument?.documentElement || target === target.ownerDocument?.body) return true;
  return Boolean(anchor) && typeof target.contains === 'function' && target.contains(anchor);
}

export function closeCardMenu() {
  if (current) current.close({ restore: false });
}

// A table key pressed while a card menu is open (Kevin, 2026-12-19: "tapping e or q should close the options menu"): the line that shows that key does it, as a click would,
// and the menu closes; a key on no line, or on several (a land of two colors), only closes it. False when no menu is open: the page then does the key as usual.
export function menuKey(action) {
  if (!current) return false;
  const label = [...new Set(keybinds.labels(action) ?? [])].join(' / '); // (as keyHint below writes it on a line)
  const lines = label ? [...current.menu.querySelectorAll('[role="menuitem"]')].filter((line) => line.dataset.key === label) : [];
  if (lines.length === 1) lines[0].click(); else closeCardMenu();
  return true;
}

// title: the card's name. items: from menuItems(). x, y: where the pointer is (window coordinates). onPick(id, amount) is called
// after the menu has closed. returnFocus: the element to give focus back to when the menu closes (the card).
// An item with `number: { key, min, max }` is a line with its own small number box inside it ("Scry [1]"): click the word and it is done with the number in the box, which starts at 1 or at the last number
// used on that line (key) and can be changed there (Right arrow goes from the word into the box, Enter in the box does it).
// An item with `ask: { min, max, unit }` is a line like "Draw X...": choosing it closes the menu and opens the small number box (src/number-box.js) where the menu was, and onPick(id, number) is called with
// the number typed (nothing is called when the box is cancelled). onClose: called when the menu has closed, however it closed (a caret that turns while its menu is open uses it).
// avoid: the box ({ top }) of that button: when the menu does not fit below y it opens above the button instead of being pushed up over it.
// toggleOn: a button that opens this menu (a caret); a press on it does not count as "a click elsewhere", so the button itself can close the menu with closeCardMenu() instead of the menu closing first and the click opening it again.
// around: the card's element, to put the lines on a dotted arc beside it instead of in a box at the pointer (lessons and puzzles, Kevin 2026-12-19: src/menu-arc.js),
// each line with an icon (item.glyph) in its colour (item.tone); a menu with more lines than fit, or a line with its own number box, is the usual box. words(element, item):
// draws a line's words into the element (the lesson page draws mana symbols there); the words then sit in a span of their own, so a symbol stays next to them.
export function openCardMenu({ title, items, x, y, onPick, returnFocus = null, onClose = null, toggleOn = null, avoid = null, around = null, words = null }) {
  closeCardMenu();
  const arc = Boolean(around?.isConnected) && arcSuits(items);
  const menu = make('div', arc ? 'card-menu arc' : 'card-menu');
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', String(title));
  menu.tabIndex = -1;
  menu.append(make('div', 'card-menu-title', String(title)));

  // The room is the window without its scrollbar (clientWidth), not innerWidth, and the menu has its natural width wherever it
  // sits (width: max-content in the style), so placing it near an edge cannot make a line wrap and the menu grow past the edge.
  const place = () => {
    const room = document.documentElement;
    const box = menu.getBoundingClientRect();
    let top = y;
    let left = x;
    if (avoid && y + box.height > room.clientHeight - 8) top = avoid.top - 4 - box.height; // no room below the button that opened it: above it, so the menu never covers the button (it is pressed again to close the menu)
    // No room below or to the right of the pointer: the menu opens above it or to its left, as a menu of the system does, never pushed back under the pointer
    // (the redesign, 2026-11-24: with your life at the bottom of the rail, a right-click on it put the pointer on a line of the menu, which opened that line's own menu by itself).
    else if (y + box.height > room.clientHeight - 8) top = y - box.height;
    if (x + box.width > room.clientWidth - 8) left = x - box.width;
    menu.style.left = `${Math.max(8, Math.min(left, room.clientWidth - box.width - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(top, room.clientHeight - box.height - 8))}px`;
  };
  const itemButton = (label, className) => {
    const button = make('button', className, label);
    button.type = 'button';
    button.tabIndex = -1;
    button.setAttribute('role', 'menuitem');
    return button;
  };
  const fillWords = (button, item) => { // (the words in a span of their own on an arc, its icon goes in front, or when the page draws them)
    if (!arc && !words) return;
    const label = make('span', 'card-menu-label');
    if (words) words(label, item); else label.textContent = item.label;
    button.replaceChildren(label);
  };
  // the lines of a menu or a list beside it, in order (on an arc each line sits inside the two holders that turn it: src/menu-arc.js)
  const LINES = ':scope > [role="menuitem"], :scope > .card-menu-row [role="menuitem"], :scope > .arc-pivot > .arc-arm > [role="menuitem"]';
  const pick = (id, amount) => {
    close({ restore: false });
    onPick(id, amount);
    if (id !== 'modify' && returnFocus && returnFocus.isConnected) returnFocus.focus({ preventScroll: true });
  };
  // What a click on a plain line does: a line that asks for a number closes the menu and opens the number box where the line was; any other line is done at once.
  const bindChoice = (button, item) => {
    if (item.tip) button.title = item.tip; // (a line that says what it does when the pointer rests on it: Kevin, 2026-12-02)
    if (!item.ask) { button.addEventListener('click', () => pick(item.id, 1)); return; }
    button.addEventListener('click', () => {
      close({ restore: false });
      askNumber({ title: item.ask.title ?? item.label.replace(/\.\.\.$/, ''), hint: item.ask.hint ?? item.tip ?? '', min: item.ask.min ?? 1, max: item.ask.max, unit: item.ask.unit ?? '', fields: item.ask.fields ?? null, start: item.ask.start, returnFocus }).then((number) => { if (number !== null) onPick(item.id, number); });
    });
  };
  const flyouts = []; // the boxes beside the headings: { head, sub }
  const placeFly = (head, sub) => { // beside the heading (on the right, or on the left when there is no room), kept inside the window
    const room = document.documentElement;
    const at = head.getBoundingClientRect();
    const edge = arc ? at : menu.getBoundingClientRect(); // (beside the menu's outer edge, not the line's: the lines sit inside the menu's padding, 2026-11-28; on an arc, beside the line)
    const box = sub.getBoundingClientRect();
    const right = edge.right + 2;
    const leftFits = edge.left - box.width - 2 >= 8;
    const onLeft = arc && menu.dataset.side === 'left' ? leftFits || right + box.width > room.clientWidth - 8 : right + box.width > room.clientWidth - 8 && leftFits; // (an arc on the card's left opens its lists on the left too)
    sub.style.left = `${Math.max(8, onLeft ? edge.left - box.width - 2 : Math.min(right, room.clientWidth - box.width - 8))}px`;
    sub.style.top = `${Math.max(8, Math.min(at.top - 4, room.clientHeight - box.height - 8))}px`;
    sub.dataset.side = onLeft ? 'left' : 'right';
    head.dataset.side = sub.dataset.side;
  };
  const expand = (head, sub, open) => {
    if (open) for (const other of flyouts) if (other.sub !== sub && !other.sub.hidden) { other.sub.hidden = true; other.head.setAttribute('aria-expanded', 'false'); }
    sub.hidden = !open;
    head.setAttribute('aria-expanded', String(open));
    if (open) placeFly(head, sub);
  };
  // (a list whose search box has text stays open while the pointer crosses other lines: it closes on a click outside, Escape, Left or another list; 2026-12-03 feedback, the counter search closed while typing)
  const closeFlyouts = () => { for (const other of flyouts) if (!other.sub.hidden && !other.filter?.value) expand(other.head, other.sub, false); };

  let lastGroup = null;
  const groupLine = (item) => { // a thin line where the group changes (none on an arc: its lines stand apart already)
    if (arc) return;
    const group = item.sec ?? groupOf(item.id); // (a line may name its section: shared/card-menu.mjs, log entry 526)
    if (lastGroup !== null && group !== lastGroup) { const line = make('div', 'card-menu-sep'); line.setAttribute('role', 'separator'); menu.append(line); }
    lastGroup = group;
  };
  // (no key on a line that asks for a number: the key does the plain action)
  const keyHint = (button, item) => { if (item.ask || item.number) return; const actions = item.keys ?? (KEYED[item.id] ? [KEYED[item.id]] : []); const labels = [...new Set(actions.flatMap((action) => keybinds.labels(action) ?? []))]; if (labels.length > 0) button.dataset.key = labels.join(' / '); };
  for (const item of items) {
    groupLine(item);
    if (Array.isArray(item.items)) {
      const head = itemButton(item.label, 'card-menu-item has-sub');
      fillWords(head, item);
      head.setAttribute('aria-haspopup', 'menu');
      head.setAttribute('aria-expanded', 'false');
      head.append(chevron());
      keyHint(head, item); // (a line with a submenu shows its key too: Attack's A, log entry 493)
      const sub = make('div', 'card-menu-fly card-menu-sub'); // (inside the menu's element, but drawn at the window with position: fixed, so it is a box of its own beside the heading)
      sub.hidden = true;
      sub.setAttribute('role', 'menu');
      sub.setAttribute('aria-label', item.label);
      sub.tabIndex = -1;
      if (item.columns) sub.dataset.columns = String(item.columns); // (Add counter in two columns: Kevin, 2026-12-10, log entry 527; style.css)
      // A long list (the counters) has a box at the top to type in: the lines that do not contain the letters typed are hidden (Kevin, 2026-11-15).
      let filter = null;
      if (item.searchable) {
        filter = make('input', 'card-menu-filter');
        filter.type = 'search';
        filter.placeholder = 'Type to find one...';
        filter.autocomplete = 'off';
        filter.spellcheck = false;
        filter.setAttribute('aria-label', `Find in ${item.label}`);
        sub.append(filter);
      }
      let childGroup = null;
      for (const child of item.items) {
        if (child.group && child.group !== childGroup && item.groups?.[child.group]) { const heading = make('div', 'card-menu-heading', item.groups[child.group]); heading.setAttribute('role', 'presentation'); sub.append(heading); } // (a small heading over each group: Most used, All counters; Kevin 2026-11-29)
        else if (child.group && childGroup && child.group !== childGroup && !item.groups) { const line = make('div', 'card-menu-sep'); line.setAttribute('role', 'separator'); sub.append(line); }
        childGroup = child.group ?? childGroup;
        const button = itemButton(child.label, 'card-menu-item card-menu-subitem');
        if (words) fillWords(button, child);
        bindChoice(button, child);
        keyHint(button, child); // (a line inside a submenu shows its key too: Rotate 90° under Card state, Kevin 2026-12-10, log entry 527)
        if (child.icon) { const icon = manaIcon(child.icon); if (icon) { button.prepend(icon); sub.dataset.icons = '1'; } } // (a line may name a Mana icon to show before its words)
        sub.append(button);
      }
      if (filter) {
        const lines = () => [...sub.querySelectorAll(':scope > [role="menuitem"]')];
        filter.addEventListener('input', () => { const wanted = filter.value.trim().toLowerCase(); for (const line of lines()) line.hidden = wanted !== '' && !line.textContent.toLowerCase().includes(wanted); for (const sep of sub.querySelectorAll(':scope > .card-menu-sep, :scope > .card-menu-heading')) sep.hidden = wanted !== ''; });
        filter.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); lines().find((line) => !line.hidden)?.click(); }
          else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Home' || event.key === 'End') event.stopPropagation(); // (the box keeps its own cursor keys)
        });
      }
      flyouts.push({ head, sub, filter });
      if (item.tip) head.title = item.tip;
      head.addEventListener('click', () => { // (a click opens it and keeps it open: it may be open already because the pointer came over the heading)
        if (item.pickable) { pick(item.id, 1); return; } // (a line that does its own thing when clicked, its list beside it: Play face down, Kevin 2026-12-04)
        expand(head, sub, true);
        (filter ?? sub.querySelector('[role="menuitem"]'))?.focus({ preventScroll: true });
      });
      head.addEventListener('pointerenter', (event) => { if (event.pointerType !== 'touch') expand(head, sub, true); });
      sub.addEventListener('keydown', onKeydown);
      menu.append(arc ? arcLine(head, item) : head, sub);
    } else if (item.number) {
      const min = item.number.min ?? 1;
      const max = item.number.max ?? 999;
      const row = make('div', 'card-menu-row');
      const main = itemButton(item.label, 'card-menu-item');
      const field = make('input', 'card-menu-number');
      field.type = 'text';
      field.inputMode = 'numeric';
      field.autocomplete = 'off';
      field.spellcheck = false;
      field.value = String(startingCount(rememberedNumbers()[item.number.key], { min, max }));
      field.setAttribute('aria-label', `${item.label}: how many (${min} to ${max})`);
      const run = () => {
        const result = parseCount(field.value, { min, max });
        if (!result.ok) { field.setAttribute('aria-invalid', 'true'); field.title = result.message; field.focus(); field.select(); return; }
        rememberNumber(item.number.key, result.value);
        pick(item.id, result.value);
      };
      main.addEventListener('click', run);
      field.addEventListener('input', () => { field.removeAttribute('aria-invalid'); field.title = ''; });
      field.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); run(); }
        else if (event.key === 'ArrowLeft' && field.selectionStart === 0) { event.preventDefault(); event.stopPropagation(); main.focus({ preventScroll: true }); }
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Home' || event.key === 'End') event.stopPropagation(); // (the box keeps its own cursor keys)
      });
      // - and + beside the box (Kevin's friends, 2026-11-26: buttons as well as typing)
      const stepper = (text, label, delta) => {
        const button = make('button', 'card-menu-step', text); button.type = 'button'; button.tabIndex = -1; button.setAttribute('aria-label', label);
        button.addEventListener('click', (event) => { event.stopPropagation(); const now = parseCount(field.value, { min, max }); field.value = String(Math.min(max, Math.max(min, (now.ok ? now.value : min) + delta))); field.removeAttribute('aria-invalid'); });
        return button;
      };
      row.append(main, stepper('−', 'One less', -1), field, stepper('+', 'One more', 1));
      row.addEventListener('pointerenter', closeFlyouts);
      menu.append(row);
    } else {
      const button = itemButton(item.label, 'card-menu-item');
      fillWords(button, item);
      keyHint(button, item);
      bindChoice(button, item);
      button.addEventListener('pointerenter', closeFlyouts);
      menu.append(arc ? arcLine(button, item) : button);
    }
  }

  function onKeydown(event) {
    const container = event.currentTarget;
    const list = [...container.querySelectorAll(LINES)].filter((line) => !line.hidden);
    const active = document.activeElement;
    const target = active?.classList?.contains('card-menu-number') ? active.parentElement.querySelector('[role="menuitem"]') : active; // (a number box counts as its line)
    const at = list.indexOf(target);
    const go = (index) => { list[(index + list.length) % list.length].focus({ preventScroll: true }); event.preventDefault(); };
    if (event.key === 'ArrowDown') go(at + 1);
    else if (event.key === 'ArrowUp') go(at < 0 ? -1 : at - 1);
    else if (event.key === 'Home') go(0);
    else if (event.key === 'End') go(list.length - 1);
    else if (event.key === 'ArrowRight') {
      if (target?.classList.contains('has-sub')) {
        const entry = flyouts.find((fly) => fly.head === target);
        if (entry.sub.hidden) expand(target, entry.sub, true);
        (entry.filter ?? entry.sub.querySelector('[role="menuitem"]'))?.focus({ preventScroll: true });
      } else if (target?.closest('.card-menu-row')) {
        const box = target.parentElement.querySelector('.card-menu-number');
        if (box) { box.focus({ preventScroll: true }); box.select(); }
      }
      event.preventDefault();
    } else if (event.key === 'ArrowLeft') {
      const entry = flyouts.find((fly) => fly.sub === container);
      if (entry) {
        expand(entry.head, entry.sub, false);
        entry.head.focus({ preventScroll: true });
      }
      event.preventDefault();
    } else if (event.key === 'Escape') {
      close({ restore: true });
      event.preventDefault();
      event.stopPropagation(); // the page's own Escape (deselect) must not also run
    } else if (event.key === 'Tab') {
      close({ restore: true });
    }
  }
  menu.addEventListener('keydown', onKeydown);

  const onOutside = (event) => { if (!menu.contains(event.target) && !(event.type === 'pointerdown' && toggleOn?.contains(event.target))) close({ restore: false }); };
  const onAway = () => close({ restore: false });
  // Only the page moving under the menu closes it: the page itself, or a box holding the button it opened from. The menu's own long lists scroll inside it (Kevin, 2026-11-29),
  // and another box scrolling by itself must not close it (List 9, 2026-12-05: a new line from another player scrolled the open Game history, which closed my menu).
  const anchor = returnFocus ?? toggleOn;
  const onScroll = (event) => { const target = event.target; if (target instanceof Node && menu.contains(target)) return; if (scrollMoves(target, anchor)) onAway(); };
  document.addEventListener('pointerdown', onOutside, true);
  document.addEventListener('contextmenu', onOutside, true);
  window.addEventListener('resize', onAway);
  window.addEventListener('blur', onAway);
  // A right-click selects the card, which can change the height of the selected-card panel above the cards; the browser then moves the
  // scroll position to keep the cards still, and that scroll arrives a frame or two after the menu opens. It is not the player scrolling
  // away, so scrolling is only listened for from the second frame on (found 2026-11-06 with a card whose type line has two lines).
  let closed = false;
  requestAnimationFrame(() => requestAnimationFrame(() => { if (!closed) window.addEventListener('scroll', onScroll, true); }));

  function close({ restore }) {
    closed = true;
    document.removeEventListener('pointerdown', onOutside, true);
    document.removeEventListener('contextmenu', onOutside, true);
    window.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('resize', onAway);
    window.removeEventListener('blur', onAway);
    if (arc) arcOut(menu); // (the lines slide back up the arc: src/menu-arc.js)
    else fadeOut(menu); // (fades out: src/fade.js)
    if (current && current.menu === menu) current = null;
    if (onClose) onClose();
    if (restore && returnFocus && returnFocus.isConnected) returnFocus.focus({ preventScroll: true });
  }

  document.body.append(menu);
  if (arc) placeArc(menu, around);
  else place();
  menu.querySelector(LINES)?.focus({ preventScroll: true });
  current = { menu, close };
  return () => close({ restore: false });
}
