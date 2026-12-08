// The keys held to drag the Shared view's table (List 9: "Be able to change 'space' as a keybind to move the camera in shared view ... Lets have it be ctrl OR space as default";
// Kevin, 2026-12-05, log entry 422: Settings > Keybinds shows [Ctrl] [Space], and Escape while setting one removes it). Two slots, like every keybind. Plain logic with no browser
// code (scripts/test-pan-keys.mjs); src/pan-key.js keeps the choice in this browser and src/plane-camera.js listens for the keys.
export const PAN_SLOTS = 2;
export const PAN_DEFAULT = ['Control', null]; // (Ctrl and Space until 2026-12-07: Space became a key held for the big picture of a card, shared/preview-keys.mjs)
export const PAN_MODIFIERS = ['Control', 'Shift', 'Alt']; // (held with a press on the empty table only: with a card they do other things)
const REFUSED = new Set(['Escape', 'Meta', 'OS', 'AltGraph', 'Dead', 'Unidentified', 'Process', 'Enter', 'Tab', 'CapsLock']);

// The pan key an event is for: a modifier by its name, Space by where it is, a letter or digit as itself in lower case, another named key (an arrow, F5) by its name; null for a key that
// cannot be one (Escape removes a key, Command is the Mac's own, Enter and Tab move around the page).
export function panKeyOf(event) {
  const key = typeof event?.key === 'string' ? event.key : '';
  if (PAN_MODIFIERS.includes(key)) return key;
  if (event?.code === 'Space' || key === ' ') return 'Space';
  if (!key || REFUSED.has(key)) return null;
  if ([...key].length === 1) return key.toLowerCase();
  return /^[A-Za-z][A-Za-z0-9]{1,20}$/.test(key) ? key : null;
}
// The words for a pan key: Ctrl (Control on a Mac), Alt (Option on a Mac), Space, Shift, a letter in upper case.
export function panKeyLabel(key, mac = false) {
  if (key === 'Control') return mac ? 'Control' : 'Ctrl';
  if (key === 'Alt') return mac ? 'Option' : 'Alt';
  if (typeof key === 'string' && [...key].length === 1) return key.toUpperCase();
  return typeof key === 'string' ? key : '';
}
// The two slots from what was saved: the list kept since log entry 422 (a slot is a key or null), or the choice of entry 405 ('both', 'ctrl' or 'space'); anything else gives the default.
export function readPanKeys(savedList, savedChoice = null) {
  try {
    const list = JSON.parse(savedList);
    if (Array.isArray(list) && list.length === PAN_SLOTS && list.every((key) => key === null || panKeyOf({ key: key === 'Space' ? ' ' : key, code: key === 'Space' ? 'Space' : '' }) === key)) return list;
  } catch { /* (nothing saved, or not a list) */ }
  if (savedChoice === 'ctrl') return ['Control', null];
  if (savedChoice === 'space') return [null, 'Space'];
  if (savedChoice === 'both') return ['Control', 'Space'];
  return [...PAN_DEFAULT];
}
// The slots with one changed: a key put in another slot of the row leaves that slot (no key twice).
export function setPanSlot(keys, slot, key) {
  const next = keys.map((each) => (key !== null && each === key ? null : each));
  next[slot] = key;
  return next;
}
// Whether this press, with these keys chosen and these other keys held down now, drags the table: a modifier is read from the press itself (and only away from cards), any other key from
// the set of keys held down.
export function pressPans(event, keys, held, { onCard = false } = {}) {
  if (event?.button !== 0 || event.metaKey) return false;
  const modifier = (name, down) => keys.includes(name) && down && !onCard;
  if (modifier('Control', event.ctrlKey && !event.altKey) || modifier('Shift', event.shiftKey && !event.ctrlKey && !event.altKey) || modifier('Alt', event.altKey && !event.ctrlKey)) return true;
  return keys.some((key) => key && !PAN_MODIFIERS.includes(key) && held.has(key));
}
