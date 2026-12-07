// The "Hand card size" slider in Settings (2026-11-26 feedback): 70% to 200%, kept in this browser, one size for each view and one for Solo (entry 444). The rules are in shared/hand-size.mjs.
// It sets --hand-scale on <body>; the style sheet multiplies a hand card's height by it, and the hand is laid out again through onChange().
import { makeSafeStore } from './safe-store.js';
import { sizeKey, MIN_SIZE, MAX_SIZE, SIZE_STEP, readSize, writeSize, sizeScale, sizeWords } from '../../shared/hand-size.mjs';

const store = makeSafeStore();
let view = 'solo';
let size = readSize(store.get(sizeKey(view)), view);
let shown = null; // { slider, words } once the slider is in Settings
let changed = () => {};
const apply = () => {
  document.body.style.setProperty('--hand-scale', String(sizeScale(size, view)));
  if (shown) { shown.slider.value = String(size); shown.words.textContent = sizeWords(size, view); }
};
apply();

// The view the size is for: 'solo', or the table's 'grid', 'sidebar' or 'shared'. The slider and the hand take that view's size at once.
export function setHandSizeView(next) {
  if (next === view) return;
  view = next;
  size = readSize(store.get(sizeKey(view)), view);
  apply();
  requestAnimationFrame(() => changed()); // (after the page's own setup: the table page sets the view while it draws, before its hand exists)
}

// Appends the slider to `host` (after anything already there, such as the Resting hand slider). view: the view the page starts in.
export function mountHandSizeSetting(host, { onChange = () => {}, view: startView = 'solo' } = {}) {
  changed = onChange;
  if (startView !== view) { view = startView; size = readSize(store.get(sizeKey(view)), view); }
  if (!host) { apply(); return; }
  const group = document.createElement('div');
  group.className = 'sound-settings hand-size-settings';
  const label = document.createElement('label');
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.id = 'hand-size';
  slider.min = String(MIN_SIZE);
  slider.max = String(MAX_SIZE);
  slider.step = String(SIZE_STEP);
  slider.setAttribute('aria-label', 'Hand card size');
  const words = document.createElement('output');
  words.id = 'hand-size-words';
  words.htmlFor = 'hand-size';
  label.append('Card size ', slider, ' ', words);
  shown = { slider, words };
  apply();
  slider.addEventListener('input', () => {
    size = readSize(slider.value, view);
    store.set(sizeKey(view), writeSize(size, view));
    apply();
    onChange();
  });
  group.append(label);
  host.append(group);
}
