// The keys held to show the big picture of a card (Kevin, 2026-12-07: "be able to change the button to hold to see the enlarged image (Alt on windows). lets make space the default for mac
// since option + scroll to make the card preview larger or smaller resizes the page instead which i dont want ... we'll have both space and alt"). Two slots, like every keybind:
// Alt and Space on Windows and Linux, Space on a Mac. Space is no longer a default key for dragging the Shared view's table (that was its job until then).
// Plain logic with no browser code (scripts/test-preview-keys.mjs); src/preview-key.js keeps the choice in this browser and src/card-hover.js listens for the keys.
// A key is named as for the pan keys (shared/pan-keys.mjs): 'Alt', 'Control', 'Shift', 'Space', a letter or digit in lower case, or another named key.
import { panKeyOf } from './pan-keys.mjs';

export const PREVIEW_SLOTS = 2;
export const previewDefault = (mac) => (mac ? ['Space', null] : ['Alt', 'Space']);
// The key an event is for, if it can be one (the same keys as for dragging the table).
export const previewKeyOf = (event) => panKeyOf(event);

const valid = (key) => key === null || panKeyOf({ key: key === 'Space' ? ' ' : key, code: key === 'Space' ? 'Space' : '' }) === key;
// The two slots from what was saved, or the default for this computer.
export function readPreviewKeys(saved, mac = false) {
  try {
    const list = JSON.parse(saved);
    if (Array.isArray(list) && list.length === PREVIEW_SLOTS && list.every(valid)) return list;
  } catch { /* (nothing saved, or not a list) */ }
  return previewDefault(mac);
}
// The slots with one changed: a key put in the other slot leaves that slot (no key twice).
export function setPreviewSlot(keys, slot, key) {
  const next = keys.map((each) => (key !== null && each === key ? null : each));
  next[slot] = key;
  return next;
}
// Keys with every key in `taken` emptied: a key held for the big picture does not also drag the table.
export const withoutKeys = (keys, taken) => keys.map((key) => (key !== null && taken.includes(key) ? null : key));
