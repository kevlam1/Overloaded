// The keys held to drag the Shared view's table (List 9; Kevin's decisions of 2026-12-05, log entries 399, 405 and 422): two slots, chosen in Settings > Keybinds and kept in this browser.
// Ctrl by default; Space was the second default until 2026-12-07, when it became a key held for the big picture of a card (src/preview-key.js). A key held for the big picture
// never also drags the table: panKeysNow() leaves it out, and choosing a key here takes it from the big picture's keys. The logic is in shared/pan-keys.mjs. The middle button always drags too.
import { PAN_DEFAULT, readPanKeys, setPanSlot } from '../../shared/pan-keys.mjs';
import { readPreviewKeys, withoutKeys } from '../../shared/preview-keys.mjs';
import { isMacPlatform } from '../../shared/platform-keys.mjs';
const LIST = 'overloaded.panKeys';
const OLD_CHOICE = 'overloaded.panKey'; // (entry 405's choice: 'both', 'ctrl' or 'space'; read once, as the starting keys)
const PREVIEW_LIST = 'overloaded.previewKeys'; // (src/preview-key.js; read here directly, so the two files do not import each other)
const MAC = isMacPlatform(globalThis.navigator);

const savedPanKeys = () => { try { return readPanKeys(localStorage.getItem(LIST), localStorage.getItem(OLD_CHOICE)); } catch { return [...PAN_DEFAULT]; } };
const previewKeys = () => { try { return readPreviewKeys(localStorage.getItem(PREVIEW_LIST), MAC); } catch { return []; } };
export function panKeysNow() { return withoutKeys(savedPanKeys(), previewKeys()); }
function save(keys) {
  try { localStorage.setItem(LIST, JSON.stringify(keys)); localStorage.removeItem(OLD_CHOICE); } catch { /* (blocked storage: the default stays) */ }
}
export function setPanKey(slot, key) {
  save(setPanSlot(panKeysNow(), slot, key));
  if (key === null) return;
  const preview = previewKeys();
  if (preview.includes(key)) try { localStorage.setItem(PREVIEW_LIST, JSON.stringify(preview.map((each) => (each === key ? null : each)))); } catch { /* (kept for this visit only) */ }
}
// Called when a key is chosen for the big picture: it no longer drags the table.
export function dropPanKey(key) { const saved = savedPanKeys(); if (saved.includes(key)) save(saved.map((each) => (each === key ? null : each))); }
export function resetPanKeys() { save([...PAN_DEFAULT]); }
export const panIsDefault = () => JSON.stringify(panKeysNow()) === JSON.stringify(PAN_DEFAULT);
