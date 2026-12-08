// The keys held to show the big picture of a card (Kevin, 2026-12-07): two slots, Alt and Space by default (Space only on a Mac, where Option and the wheel zoom the page), chosen in
// Settings > Keybinds and kept in this browser. The logic is in shared/preview-keys.mjs; src/card-hover.js listens for the keys.
import { readPreviewKeys, setPreviewSlot, previewDefault } from '../../shared/preview-keys.mjs';
import { isMacPlatform } from '../../shared/platform-keys.mjs';
import { dropPanKey } from './pan-key.js';

const LIST = 'overloaded.previewKeys';
const MAC = isMacPlatform(globalThis.navigator);

export function previewKeysNow() {
  try { return readPreviewKeys(localStorage.getItem(LIST), MAC); } catch { return previewDefault(MAC); }
}
function save(keys) {
  try { localStorage.setItem(LIST, JSON.stringify(keys)); } catch { /* (blocked storage: the default stays) */ }
}
// A key chosen here leaves the keys that drag the table, so one key never does both.
export function setPreviewKey(slot, key) { save(setPreviewSlot(previewKeysNow(), slot, key)); if (key !== null) dropPanKey(key); }
export function resetPreviewKeys() { save(previewDefault(MAC)); for (const key of previewDefault(MAC)) if (key !== null) dropPanKey(key); }
export const previewIsDefault = () => JSON.stringify(previewKeysNow()) === JSON.stringify(previewDefault(MAC));
