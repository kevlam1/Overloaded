// Keys on a Mac (Kevin, 2026-12-01: "find alternative keybinds for mac users too"). Plain JavaScript with no browser code (scripts/test-platform-keys.mjs).
// What changes on a Mac:
//   - The Alt key is called Option, and the Control key is Control (Ctrl+Q works there as it is: Command+Q would quit the browser, so the table never uses Command).
//   - Option with a letter TYPES another character (Option+Q is "œ", Option+E starts an accent), so a key pressed with Option is read from where it is on the
//     keyboard (event.code, "KeyQ") instead of what it typed (event.key). keyOfEvent does that for every key pressed with Alt or Option.
//   - Copying is Command+C, not Ctrl+C.
// The page asks isMac() once and passes the answer in; nothing here reads the browser.

// Is this a Mac (or an iPad with a keyboard)? `nav` is the browser's navigator (or anything shaped like it).
export function isMacPlatform(nav) {
  const platform = String(nav?.userAgentData?.platform ?? nav?.platform ?? '');
  if (/^mac/i.test(platform) || /^(iphone|ipad|ipod)/i.test(platform)) return true;
  return /Mac OS X|Macintosh/.test(String(nav?.userAgent ?? '')) && !/Windows|Linux|Android/.test(String(nav?.userAgent ?? ''));
}

// A key's name as the player's keyboard says it.
const MAC_NAMES = { Alt: 'Option', Ctrl: 'Control' };
export const keyName = (name, mac) => (mac && MAC_NAMES[name]) || name;

// A sentence with the key names changed for a Mac ("While Alt shows the big card" becomes "While Option shows the big card").
export const platformText = (text, mac) => (mac ? String(text).replace(/\bAlt\b/g, 'Option').replace(/\bCtrl\b/g, 'Control') : String(text));

// A click that adds a card to the picked cards or takes it out (List 9: "holding ctrl to selecting multiple specific cards", log entry 417): Ctrl and a click, or Command and a click on a
// Mac, where Control and a click is a right-click. Not with Alt or Shift held (other things).
export const pickClick = (event, mac) => Boolean(event) && !event.altKey && !event.shiftKey && (mac ? Boolean(event.metaKey) && !event.ctrlKey : Boolean(event.ctrlKey) && !event.metaKey);

// The copy shortcut's words.
export const copyKeys = (mac) => (mac ? 'Command+C' : 'Ctrl+C');

// The key an event is for: what it typed, except when Alt (Option) is held and it did not type a plain letter or digit: then a letter or digit is read from where it is
// on the keyboard. (A plain letter is kept, so a French keyboard's Alt+A stays A on Windows.)
export function keyOfEvent(event) {
  if (event?.altKey && !/^[a-z0-9]$/i.test(String(event.key ?? ''))) {
    const letter = /^Key([A-Z])$/.exec(String(event.code ?? ''));
    if (letter) return letter[1].toLowerCase();
    const digit = /^Digit([0-9])$/.exec(String(event.code ?? ''));
    if (digit) return digit[1];
  }
  return event?.key;
}
