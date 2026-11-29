// The first-time help for each view of the table (2026-11-26 feedback, step 5): a short window of the main keys and controls the first time a view opens, with "Don't show again".
// Settings > About has a switch per view to show it again. Plain data and logic (scripts/test-view-help.mjs); frontend/src/view-help.js draws it. Kept in this browser only.
// Keep every line a few words long (Kevin's rule for UI text), and true: the keys named here are the defaults in shared/keybinds.mjs.
export const HELP_KEY = 'overloaded.helpSeen';
export const VIEWS = ['solo', 'grid', 'sidebar', 'shared'];
export const VIEW_TITLES = { solo: 'Solo table', grid: 'Grid view', sidebar: 'Sidebar view', shared: 'Shared view' };

// Reorganised on 2026-11-28 (Kevin: fix the help's text and organization): a short intro, then sections (this view first, then cards and the turn), each line one or more keys
// (drawn as key caps; several keys mean "any of them") and a few words.
const CARDS = { heading: 'Cards', lines: [
  [['Right-click'], 'Menu of a card or pile'],
  [['Drag'], 'Move a card'],
  [['Hold', 'Drag'], 'Hold a pile, then drag it all', 'then'],
  [['Double-click', 'E', 'Q'], 'Tap or untap'],
  [['F'], 'Flip face down'],
  [['Alt'], 'Hold for a big picture'],
] };
const TURN = { heading: 'Turn', lines: [
  [['D'], 'Draw (right-click Draw: 3)'],
  [['P'], 'Next step'],
  [['Z'], 'Undo'],
  [['Tab'], 'Settings and every key'],
] };
export const HELP = {
  solo: { title: 'The solo table', intro: 'Practice a deck on your own.', sections: [CARDS, TURN] },
  grid: { title: 'Grid view', intro: 'Every player has an area; yours is at the bottom.', sections: [{ heading: 'This view', lines: [[['Next turn'], 'Pass to the next player'], [['Ping card'], 'In a card menu: show it to all']] }, CARDS, TURN] },
  sidebar: { title: 'Sidebar view', intro: 'One board large, the others at the side.', sections: [{ heading: 'This view', lines: [[['Click a player'], 'Show their board large'], [['Next turn'], 'Pass to the next player']] }, CARDS, TURN] },
  shared: { title: 'Shared view', intro: 'One table for everyone. Anyone may move any card.', sections: [{ heading: 'This view', lines: [[['Wheel'], 'Zoom'], [['Space', 'Drag'], 'Move around', 'then'], [['Ctrl', 'Q'], 'Turn the table left', 'plus'], [['Ctrl', 'E'], 'Turn the table right', 'plus'], [['Fit', 'Mine'], 'See all, or your area']] }, CARDS, TURN] },
};

// The views whose help was put away, from the text kept in the browser: a JSON list of view names. Anything damaged reads as none.
export function readSeen(text) {
  try { const list = JSON.parse(typeof text === 'string' ? text : 'null'); return Array.isArray(list) ? VIEWS.filter((view) => list.includes(view)) : []; } catch { return []; }
}
export const writeSeen = (seen) => JSON.stringify(VIEWS.filter((view) => seen.includes(view)));
export const shouldShow = (seen, view) => VIEWS.includes(view) && !seen.includes(view);
export const markSeen = (seen, view) => (VIEWS.includes(view) && !seen.includes(view) ? VIEWS.filter((v) => v === view || seen.includes(v)) : seen);
export const unmarkSeen = (seen, view) => seen.filter((v) => v !== view);
