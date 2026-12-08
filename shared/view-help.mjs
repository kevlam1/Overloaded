// The first-time help for each view of the table (2026-11-26 feedback, step 5): a short window of the main keys and controls the first time a view opens, with "Don't show again".
// Settings > About has a switch per view to show it again. Plain data and logic (scripts/test-view-help.mjs); frontend/src/view-help.js draws it. Kept in this browser only.
// Keep every line a few words long (Kevin's rule for UI text), and true. A key written '@tap' is the player's own keys for that action (Settings > Keybinds; Kevin, 2026-12-07: the keys shown
// should follow a change), '@pan' the keys held to drag the Shared view's table, '@preview' the keys held for the big picture, '@pick' the key held to pick a card with a click (Ctrl, or Command on a Mac). helpLines() puts them in.
export const HELP_KEY = 'overloaded.helpSeen';
export const VIEWS = ['solo', 'grid', 'sidebar', 'shared'];
export const VIEW_TITLES = { solo: 'Solo table', grid: 'Grid view', sidebar: 'Sidebar view', shared: 'Shared view' };

// Reorganised on 2026-11-28 (Kevin: fix the help's text and organization): a short intro, then sections (this view first, then cards and the turn), each line one or more keys
// (drawn as key caps; several keys mean "any of them") and a few words.
const CARDS = { heading: 'Cards', lines: [
  [['Right-click'], 'Menu of a card or pile'],
  [['Drag'], 'Move a card'],
  [['Hold', 'Drag'], 'Hold a pile, then drag it all', 'then'],
  [['Double-click', '@tap'], 'Tap or untap'],
  [['@flip'], 'Flip face down'],
  [['@view'], 'View details, or open a pile'],
  [['@pick', 'Click'], 'Pick several cards', 'plus'],
  [['@preview'], 'Hold for a big picture'],
] };
const TURN = { heading: 'Turn', lines: [
  [['@draw'], 'Draw (right-click Draw: 3)'],
  [['@nextPhase'], 'Next step'],
  [['@undo'], 'Undo'],
  [['@settings'], 'Settings and every key'],
] };
export const HELP = {
  solo: { title: 'The solo table', intro: 'Practice a deck on your own.', sections: [CARDS, TURN] },
  grid: { title: 'Grid view', intro: 'Every player has an area; yours is at the bottom.', sections: [{ heading: 'This view', lines: [[['Skip to end step', 'Next turn'], 'Your turn: end it, then pass', 'next'], [['Ping card'], 'In a card menu: show it to all']] }, CARDS, TURN] },
  sidebar: { title: 'Sidebar view', intro: 'One board large, the others at the side.', sections: [{ heading: 'This view', lines: [[['Click a player'], 'Show their board large'], [['Skip to end step', 'Next turn'], 'Your turn: end it, then pass', 'next']] }, CARDS, TURN] },
  shared: { title: 'Shared view', intro: 'One table for everyone. Anyone may move any card.', sections: [{ heading: 'This view', lines: [[['Wheel'], 'Zoom'], [['@pan', 'Middle button'], 'Hold and drag to move around'], [['Ctrl', 'Q'], 'Turn the table left', 'plus'], [['Ctrl', 'E'], 'Turn the table right', 'plus'], [['Fit', 'Mine'], 'See all, or your area']] }, CARDS, TURN] },
};

// The lines as they are shown: every '@name' key becomes the keys keysOf(name) gives (a list; none when that action has no key). A line left with no key, or a pressed-together
// line that lost one of its keys, is left out.
export function helpLines(lines, keysOf) {
  const shown = [];
  for (const [keys, words, join] of lines) {
    const parts = keys.map((key) => (String(key).startsWith('@') ? [...(keysOf(key.slice(1)) ?? [])] : [key]));
    if (parts.every((part) => part.length === 0) || ((join === 'plus' || join === 'then') && parts.some((part) => part.length === 0))) continue;
    shown.push([parts.flat(), words, join]);
  }
  return shown;
}

// The views whose help was put away, from the text kept in the browser: a JSON list of view names. Anything damaged reads as none.
export function readSeen(text) {
  try { const list = JSON.parse(typeof text === 'string' ? text : 'null'); return Array.isArray(list) ? VIEWS.filter((view) => list.includes(view)) : []; } catch { return []; }
}
export const writeSeen = (seen) => JSON.stringify(VIEWS.filter((view) => seen.includes(view)));
export const shouldShow = (seen, view) => VIEWS.includes(view) && !seen.includes(view);
export const markSeen = (seen, view) => (VIEWS.includes(view) && !seen.includes(view) ? VIEWS.filter((v) => v === view || seen.includes(v)) : seen);
export const unmarkSeen = (seen, view) => seen.filter((v) => v !== view);
