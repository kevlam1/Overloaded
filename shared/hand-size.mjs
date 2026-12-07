// The size of the cards in the hand (2026-11-26 feedback): a slider in Settings, kept in this browser (never sent to the database).
// Plain logic with no browser code (scripts/test-hand-size.mjs); frontend/src/hand-size.js draws the slider and sets --hand-scale on the page.
// One size for each view and one for Solo (Kevin, 2026-12-06, entry 444: "lets have card size settings separate for each of the views and solo. lets also increase the card size limit to 200%.
// Grid view default should be 170% Sidebar view default should be 130% Shared view default should be 130%"). Solo keeps the key the one setting had, so a size already chosen there stays.
export const SIZE_KEY = 'overloaded.handSize'; // (Solo's)
export const VIEWS = ['solo', 'grid', 'sidebar', 'shared'];
export const VIEW_DEFAULTS = { solo: 100, grid: 150, sidebar: 130, shared: 130 }; // (Grid 170 in entry 444, 150 since entry 445: Kevin, "make default card size for grid view to be 150%")
export const DEFAULT_SIZE = VIEW_DEFAULTS.solo;
export const MIN_SIZE = 70;
export const MAX_SIZE = 200;
export const SIZE_STEP = 10;

const viewOf = (view) => (VIEWS.includes(view) ? view : 'solo');
// Where a view's size is kept in the browser.
export const sizeKey = (view) => (viewOf(view) === 'solo' ? SIZE_KEY : `${SIZE_KEY}.${viewOf(view)}`);
export const defaultSize = (view) => VIEW_DEFAULTS[viewOf(view)];

// A usable size from anything: a number (or text of one) rounded to the step and kept in range; anything else is the view's default.
export function cleanSize(value, view) {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof number !== 'number' || !Number.isFinite(number)) return defaultSize(view);
  return Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.round(number / SIZE_STEP) * SIZE_STEP));
}
export const readSize = (text, view) => cleanSize(typeof text === 'string' ? text : null, view);
export const writeSize = (value, view) => String(cleanSize(value, view));
// The factor the style sheet multiplies a hand card's height by: 1.2 for 120%.
export const sizeScale = (value, view) => cleanSize(value, view) / 100;
export const sizeWords = (value, view) => `${cleanSize(value, view)}%`;
