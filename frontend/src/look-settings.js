// How the site looks (the redesign, step 5b, Kevin 2026-11-25): the theme (Dark or Light) for every page, and the pattern on the battlefields (Dots, Crosses, Graph paper or
// None; the first three: one mark on every cell, so a card that sits off the card-sized blocks and the cut edge of a board never look out of place). Kept in this browser.
// applyLook() puts them on the page (html[data-theme], body[data-board-pattern]); mountLookSettings(host) draws the two choices in Settings.
import { makeSafeStore } from './safe-store.js';
import { applyAccent } from './accent.js';

const store = makeSafeStore();
export const THEME_KEY = 'overloaded.theme';
export const PATTERN_KEY = 'overloaded.boardPattern';
const THEMES = { dark: 'Dark', light: 'Light' };
const PATTERNS = { dots: 'Dots', crosses: 'Crosses', grid: 'Graph paper', none: 'None' }; // (None: Kevin, 2026-12-07)
const pick = (value, options, fallback) => (Object.hasOwn(options, value) ? value : fallback);
export const readTheme = (value) => pick(value, THEMES, 'dark');
export const readPattern = (value) => pick(value, PATTERNS, 'dots');
// Playmat opacity (log entry 496): how much of a playmat shows through the table's color, 0 to 100 in steps of 5; 55 is the look it had before the setting. Every playmat
// on this screen (mine and the other players'), only in this browser: nothing is sent.
export const MAT_OPACITY_KEY = 'overloaded.matOpacity';
export const MAT_OPACITY_DEFAULT = 55;
export const readMatOpacity = (value) => { const number = Number(value); return value != null && value !== '' && Number.isFinite(number) ? Math.min(100, Math.max(0, Math.round(number / 5) * 5)) : MAT_OPACITY_DEFAULT; };

export function applyLook() {
  const theme = readTheme(store.get(THEME_KEY));
  const pattern = readPattern(store.get(PATTERN_KEY));
  document.documentElement.dataset.theme = theme;
  if (document.body) document.body.dataset.boardPattern = pattern;
  // (only when it is not the default, like the accent: a page with no setting changed keeps no style attribute on <html>; the deck page check counts them)
  const root = document.documentElement;
  const opacity = readMatOpacity(store.get(MAT_OPACITY_KEY));
  if (opacity !== MAT_OPACITY_DEFAULT) root.style.setProperty('--mat-dim', `${100 - opacity}%`);
  else if (root.hasAttribute('style')) { root.style.removeProperty('--mat-dim'); if (!root.getAttribute('style')) root.removeAttribute('style'); }
  applyAccent(); // (your color as the accent; it depends on the theme)
  return { theme, pattern };
}

function choice(id, label, options, current, onChange) {
  const wrap = document.createElement('label');
  const select = document.createElement('select');
  select.id = id;
  for (const [value, words] of Object.entries(options)) select.append(Object.assign(document.createElement('option'), { value, textContent: words, selected: value === current }));
  select.addEventListener('change', () => onChange(select.value));
  wrap.append(`${label} `, select);
  return wrap;
}

function matSlider() {
  const wrap = document.createElement('label');
  wrap.className = 'mat-opacity-row';
  const slider = Object.assign(document.createElement('input'), { type: 'range', id: 'mat-opacity', min: '0', max: '100', step: '5', value: String(readMatOpacity(store.get(MAT_OPACITY_KEY))) });
  const value = Object.assign(document.createElement('output'), { className: 'slider-value', textContent: `${slider.value}%` });
  value.htmlFor = slider.id;
  slider.addEventListener('input', () => { store.set(MAT_OPACITY_KEY, String(readMatOpacity(slider.value))); value.textContent = `${slider.value}%`; applyLook(); });
  wrap.append('Playmat opacity ', slider, ' ', value);
  return wrap;
}

// { playmats: true } on the table page, the only page with playmats
export function mountLookSettings(host, { playmats = false } = {}) {
  const { theme, pattern } = applyLook();
  if (!host) return;
  host.replaceChildren(
    choice('theme-pick', 'Theme', THEMES, theme, (value) => { store.set(THEME_KEY, readTheme(value)); applyLook(); }),
    choice('pattern-pick', 'Battlefield', PATTERNS, pattern, (value) => { store.set(PATTERN_KEY, readPattern(value)); applyLook(); }),
    ...(playmats ? [matSlider()] : []),
  );
}

applyLook(); // (as soon as the module loads, so a page never shows the other theme for long)
