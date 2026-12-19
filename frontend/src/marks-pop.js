// The marks that spring out beside a card on the battlefield while the pointer is on it (Kevin, 2026-12-18: "simply having your cursor over the card pops the counters
// and marks from the card beside it. It looks bouncy... where the ui is outwards. By moving your cursor away it floats back to where it was. This is different from card
// preview because it quickly shows all the marks and counters on the card instead of details").
// What it lists is shared/marks-pop.mjs; this draws it. Each mark is a slanted tag that flies out of the card's edge with a bounce, one after another, and floats back
// into the card when the pointer leaves. It never takes the pointer, never shows on touch, and gives way to the Alt picture, a menu, a drag, the mouse wheel or a key.
// A card with no marks shows nothing. Settings > Look & sound turns it off ("Marks on hover"). Reduced motion or Effects off: a plain fade.
import { popLines } from '../../shared/marks-pop.mjs';
import { drawnOf, onCardDrawn } from './card-nodes.js';
import { manaIcon } from './mana-icon.js';
import { effectsMoving } from './vfx.js';
import { makeSafeStore } from './safe-store.js';

export const MARKS_POP_KEY = 'overloaded.marksPop'; // 'off' turns it off; on by default
const store = makeSafeStore();
export const marksPopOn = () => store.get(MARKS_POP_KEY) !== 'off';
const WAIT_MS = 70; // (a pointer sweeping across the board does not set off every card it crosses)
const OUT_MS = 260; // (the float back, then the tags are gone)
const GAP = 10; // px between the card and its tags
const EDGE = 8; // px kept clear of the window's edges
const TILTS = [-3, 2, -1.5, 2.5, -2, 1]; // degrees: each tag sits a little crooked, never two alike in a row
const NUDGES = [0, 12, 4, 16, 2, 10]; // px: a ragged edge, out from the card

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

// blocked(): true while something else owns the pointer (the Alt picture, a menu): the page knows.
export function mountMarksPop({ blocked = () => false } = {}) {
  let shown = null; // { button, layer }
  let waiting = null; // { button, timer }: the wait before a pop
  let quiet = null; // { button, key }: the card last pressed stays quiet until the pointer leaves it, or until its marks change (a menu added a counter)
  let point = null; // where the pointer is: the tags come back only to a card still under it

  const linesOf = (button) => {
    const drawn = drawnOf(button);
    return drawn?.onBattlefield ? popLines(drawn.card, drawn.printed) : [];
  };
  const keyOf = (lines) => lines.map((line) => line.text).join('|');
  const pointerOn = (button) => Boolean(point) && document.elementFromPoint(point.x, point.y)?.closest('.card') === button;
  const tagsFor = (lines) => lines.map((line, index) => {
    const tag = make('span', `pop-tag tone-${line.tone}`);
    tag.style.setProperty('--i', String(index));
    tag.style.setProperty('--tilt', `${TILTS[index % TILTS.length]}deg`);
    tag.style.setProperty('--nudge', `${NUDGES[index % NUDGES.length]}px`);
    const words = make('span', 'pop-words', line.text);
    const icon = line.icon ? manaIcon(line.icon) : null;
    if (icon) words.prepend(icon);
    tag.append(words);
    return tag;
  });

  function place(layer, button) {
    const rect = button.getBoundingClientRect();
    const width = layer.offsetWidth;
    const height = layer.offsetHeight;
    const right = rect.right + GAP + width <= window.innerWidth - EDGE || rect.left - GAP - width < EDGE;
    layer.classList.toggle('left', !right);
    layer.style.setProperty('--from', right ? '-1' : '1'); // (the tags fly out of the card: from its right edge rightwards, or its left edge leftwards)
    layer.style.left = `${Math.round(right ? Math.min(rect.right + GAP, window.innerWidth - EDGE - width) : Math.max(EDGE, rect.left - GAP - width))}px`;
    layer.style.top = `${Math.round(Math.max(EDGE, Math.min(rect.top, window.innerHeight - EDGE - height)))}px`;
  }

  function show(button) {
    hide(true);
    if (!marksPopOn() || blocked() || !button.isConnected) return;
    const lines = linesOf(button);
    if (!lines.length) return;
    const layer = make('div', 'marks-pop');
    layer.setAttribute('aria-hidden', 'true'); // (the card's own words say the same to a screen reader)
    layer.classList.toggle('still', !effectsMoving());
    layer.append(...tagsFor(lines));
    layer.style.visibility = 'hidden';
    document.body.append(layer);
    place(layer, button);
    layer.style.visibility = '';
    layer.style.setProperty('--n', String(lines.length));
    shown = { button, layer };
  }

  // Back into the card (or at once): each tag floats back the way it came, the last one first.
  function hide(now = false) {
    if (waiting) clearTimeout(waiting.timer);
    waiting = null;
    if (!shown) return;
    const { layer } = shown;
    shown = null;
    if (now) { layer.remove(); return; }
    layer.classList.add('out');
    setTimeout(() => layer.remove(), OUT_MS + 40 * Number(layer.style.getPropertyValue('--n') || 1));
  }

  // The card under the pointer was drawn again (a counter added, damage marked): the tags follow, without bouncing again.
  // A quiet card whose marks changed (from its menu or the number box) springs them out again, once the menu has gone and if the pointer is still on it.
  onCardDrawn((button) => {
    if (!shown && quiet?.button === button) {
      const key = keyOf(linesOf(button));
      if (key === quiet.key) return;
      quiet.key = key;
      setTimeout(() => { if (!shown && !waiting && quiet?.button === button && pointerOn(button)) { quiet = null; show(button); } }, 0);
      return;
    }
    if (!shown || button !== shown.button) return;
    const lines = linesOf(button);
    if (!lines.length) { hide(); return; }
    const tags = tagsFor(lines);
    const before = [...shown.layer.children].map((tag) => tag.textContent).join('|');
    if (before === tags.map((tag) => tag.textContent).join('|')) return;
    shown.layer.classList.add('settled');
    shown.layer.replaceChildren(...tags);
    shown.layer.style.setProperty('--n', String(lines.length));
    place(shown.layer, button);
  });

  const cardUnder = (target) => {
    const button = target?.closest?.('.card');
    return button && drawnOf(button)?.onBattlefield ? button : null;
  };
  const onMark = (target) => Boolean(target?.closest?.('[data-mark], [data-badge]')) && Boolean(cardUnder(target)); // (a counter, the damage tag, SICK: a click changes it)
  const overMenu = (target) => Boolean(target?.closest?.('.card-menu, .number-box')); // (a menu opened from the quiet card: still its)
  document.addEventListener('pointermove', (event) => { point = { x: event.clientX, y: event.clientY }; }, { capture: true, passive: true });
  document.addEventListener('pointerover', (event) => {
    if (event.pointerType === 'touch') return;
    const button = cardUnder(event.target);
    if (button && (button === shown?.button || button === waiting?.button || (button === quiet?.button && button.contains(event.relatedTarget)))) return; // (a quiet card entered again from outside pops as usual)
    if (!button && quiet && overMenu(event.target)) return;
    quiet = null;
    hide();
    if (!button || event.buttons) return; // (no pop while a button is held: a drag or a marquee)
    const timer = setTimeout(() => { waiting = null; show(button); }, WAIT_MS);
    waiting = { button, timer };
  }, { passive: true });
  document.addEventListener('pointerout', (event) => { if (!event.relatedTarget) hide(); }, { passive: true }); // (out of the window)
  for (const type of ['pointerdown', 'wheel', 'contextmenu', 'keydown', 'dragstart']) {
    document.addEventListener(type, (event) => {
      const press = type === 'pointerdown' || type === 'contextmenu';
      if (press && onMark(event.target)) return; // (adding or taking off a mark: the tags stay out and follow the change)
      if (press && !overMenu(event.target)) { const button = cardUnder(event.target); quiet = button ? { button, key: keyOf(linesOf(button)) } : null; }
      hide(type !== 'keydown');
    }, { capture: true, passive: true });
  }
  window.addEventListener('blur', () => hide(true));
  // (the live table moves its boards in code as it draws, which scrolls them: the tags follow their card, and go only if it has gone)
  window.addEventListener('scroll', () => { if (!shown) return; if (shown.button.isConnected) place(shown.layer, shown.button); else hide(true); }, { capture: true, passive: true });
}

// The switch in Settings > Look & sound (settings-tidy.js names it: "Marks on hover").
export function mountMarksPopSetting(host) {
  if (!host) return;
  const label = make('label', 'marks-pop-setting');
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = 'marks-pop-on';
  box.checked = marksPopOn();
  box.addEventListener('change', () => store.set(MARKS_POP_KEY, box.checked ? 'on' : 'off'));
  label.append(box, ' Marks on hover');
  host.append(label);
}
