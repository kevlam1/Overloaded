// The keys held to drag the Shared view's table (List 9; Kevin's decisions of 2026-12-05, log entries 399, 405 and 422): two slots, Ctrl and Space by default, chosen in Settings > Keybinds
// and kept in this browser. The logic is in shared/pan-keys.mjs. The middle button always drags too.
import { PAN_DEFAULT, readPanKeys, setPanSlot } from '../../shared/pan-keys.mjs';
const LIST = 'overloaded.panKeys';
const OLD_CHOICE = 'overloaded.panKey'; // (entry 405's choice: 'both', 'ctrl' or 'space'; read once, as the starting keys)

export function panKeysNow() {
  try { return readPanKeys(localStorage.getItem(LIST), localStorage.getItem(OLD_CHOICE)); } catch { return [...PAN_DEFAULT]; }
}
function save(keys) {
  try { localStorage.setItem(LIST, JSON.stringify(keys)); localStorage.removeItem(OLD_CHOICE); } catch { /* (blocked storage: the default stays) */ }
}
export function setPanKey(slot, key) { save(setPanSlot(panKeysNow(), slot, key)); }
export function resetPanKeys() { save([...PAN_DEFAULT]); }
export const panIsDefault = () => JSON.stringify(panKeysNow()) === JSON.stringify(PAN_DEFAULT);
