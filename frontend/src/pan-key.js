// The key held to drag the Shared view's table around (List 9, Kevin's decision of 2026-12-05, log entries 399 and 405): Ctrl and a drag on the empty table by default, with
// Space still working, since Ctrl and a click is a right-click on a Mac. A choice in Settings > Keybinds, kept in this browser. The middle button always drags too.
export const PAN_KEY = 'overloaded.panKey';
export const PAN_CHOICES = [['both', 'Ctrl or Space'], ['ctrl', 'Ctrl'], ['space', 'Space']];
const DEFAULT = 'both';

export function panKeyNow() {
  try {
    const saved = localStorage.getItem(PAN_KEY);
    return PAN_CHOICES.some(([value]) => value === saved) ? saved : DEFAULT;
  } catch { return DEFAULT; }
}
export function setPanKey(value) {
  if (!PAN_CHOICES.some(([choice]) => choice === value)) return;
  try { localStorage.setItem(PAN_KEY, value); } catch { /* (blocked storage: the default stays) */ }
}
// Whether 'ctrl' or 'space' drags the table now.
export const panAllows = (key) => { const now = panKeyNow(); return now === 'both' || now === key; };
