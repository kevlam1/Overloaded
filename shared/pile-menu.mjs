// What the right-click menu of a pile (your library, graveyard, exile or sideboard) offers and what each choice does. Plain data in, plain data out, no browser code, so Node tests can
// load it (scripts/test-pile-menu.mjs). The menu is drawn by frontend/src/card-menu.js (the same one a card uses); the pages run the action with their own apply(), and open the
// viewer themselves for "search" and "look" (they change nothing in the game).
// Reworked 2026-11-15 (Kevin: "not a fan of the 2-7 number buttons"): a line that needs a number says so with \`ask\` and the menu opens a small box where the number is typed (frontend/src/number-box.js);
// there are no rows of fixed amounts any more.
import { shuffleLibrary, draw, moveCard, moveAll } from './zones.mjs';

export const PILE_ZONES = ['library', 'graveyard', 'exile', 'sideboard'];
const MOVE_ALL_TARGETS = [['hand', 'Hand'], ['battlefield', 'Battlefield'], ['graveyard', 'Graveyard'], ['exile', 'Exile'], ['sideboard', 'Sideboard']];
const ZONE_WORDS = { library: 'your library', hand: 'your hand', battlefield: 'the battlefield', graveyard: 'your graveyard', exile: 'exile', command: 'the command zone', sideboard: 'your sideboard' };
const VIEW_WORDS = { library: 'library', graveyard: 'graveyard', exile: 'exile', sideboard: 'sideboard' };

// The items for a pile with this many cards in it: { id, label } for a choice, { id, label, ask: { max, unit } } for a line that asks for a number first (its label ends in "..."),
// { id, label, number: { key, max } } for a line with its own small number box inside it (Scry, Surveil, Mill), or { id, label, items } for a heading that opens more.
// options (the solo table passes them; a page that cannot do these things leaves them out): scry (Scry and Surveil, each with its own window), reveal (Reveal top X, and the line that keeps the top card
// face up), topRevealed (the top card is face up now, so the line says how to stop). The same id may be on two lines (Draw card and Draw X...): the number says how many. Nothing is offered that could not do anything
// (no shuffling or drawing an empty library).
export function pileMenuItems(zone, count, { scry = false, reveal = false, topRevealed = false, downExile = false } = {}) {
  if (!PILE_ZONES.includes(zone)) return [];
  const own = { library: 'viewLibrary', graveyard: 'viewGraveyard', exile: 'viewExile' }[zone];
  const keys = own ? ['view', own] : []; // (the keys that open this pile: V over it, or its own key; the menu shows them. The sideboard has none)
  const items = zone === 'library' ? [] : [{ id: 'search', label: `View ${VIEW_WORDS[zone]}`, keys }]; // (the library builds its own list below, in Kevin's order)
  // No maximum (Kevin, 2026-12-02): more than the pile holds simply takes all of it. Each line says what it does (tip), and the box asks a question.
  const ask = (title, hint) => ({ title, hint, unit: 'cards' });
  if (zone === 'library') {
    // Kevin's sketch (2026-11-15): Draw card, Draw X, View library, View (top card, top X cards, bottom card, bottom X cards), Shuffle, Scry / Surveil with their own number boxes, Move top X cards (graveyard,
    // exile, and for the solo table exile face down), Reveal top X, Play with top revealed
    if (count > 0) {
      items.push({ id: 'draw', label: 'Draw card', tip: 'Draw the top card of your library.' });
      items.push({ id: 'draw', label: 'Draw X...', tip: 'Draw several cards, one at a time.', ask: ask('Draw how many cards?', 'Draw several cards, one at a time.') });
    }
    items.push({ id: 'search', label: 'View library', keys });
    if (count > 0) items.push({ id: 'view', label: 'View', items: [{ id: 'look', label: 'Top card', tip: 'Only you see it.' }, { id: 'look', label: 'Top X cards...', tip: 'Only you see them.', ask: ask('Look at how many from the top?', 'Only you see them. They stay in order.') }, { id: 'lookbottom', label: 'Bottom card', tip: 'Only you see it.' }, { id: 'lookbottom', label: 'Bottom X cards...', tip: 'Only you see them.', ask: ask('Look at how many from the bottom?', 'Only you see them. They stay in order.') }] });
    if (count > 1) items.push({ id: 'shuffle', label: 'Shuffle' });
    if (count > 0) {
      if (scry) {
        items.push({ id: 'scry', label: 'Scry', number: { key: 'scry', max: count } });
        items.push({ id: 'surveil', label: 'Surveil', number: { key: 'surveil', max: count } });
      }
      items.push({ id: 'movetop', label: 'Move top X cards', items: [{ id: 'movetop:graveyard', label: 'Graveyard...', tip: 'Mill: the top cards go to your graveyard.', ask: ask('Mill how many cards?', 'The top cards go to your graveyard.') }, { id: 'movetop:exile', label: 'Exile...', tip: 'The top cards go to exile, face up.', ask: ask('Exile how many from the top?', 'They go to exile, face up.') }, ...(downExile ? [{ id: 'movetop:exiledown', label: 'Exile face down...', tip: 'The top cards go to exile, face down.', ask: ask('Exile how many face down?', 'They go to exile face down. Only you can look at them.') }] : [])] });
      if (reveal) items.push({ id: 'reveal', label: 'Reveal top X...', tip: 'Show the top cards. They stay where they are.', ask: ask('Reveal how many from the top?', 'They are shown, then stay on top in the same order.') });
    }
    if (reveal) items.push({ id: 'toprevealed', label: topRevealed ? 'Stop playing with top revealed' : 'Play with top revealed' });
    // the sections, for the thin lines between them (log entry 526): draw, look, dig (shuffle, scry, surveil, mill), reveal
    const LIBRARY_SECTIONS = { draw: 'draw', search: 'look', view: 'look', shuffle: 'dig', scry: 'dig', surveil: 'dig', movetop: 'dig', reveal: 'reveal', toprevealed: 'reveal' };
    return items.map((item) => ({ ...item, sec: LIBRARY_SECTIONS[item.id] }));
  }
  if (count > 0) {
    if (zone === 'graveyard') items.push({ id: 'moveall:exile', label: 'Exile all' });
    if (zone === 'graveyard' || zone === 'exile') items.push({ id: 'intolibrary', label: 'Shuffle into library' });
    items.push({
      id: 'moveall',
      label: 'Move all to',
      items: [
        ...MOVE_ALL_TARGETS.filter(([to]) => to !== zone).map(([to, label]) => ({ id: `moveall:${to}`, label })),
        { id: 'moveall:library-top', label: 'Top of library' },
        { id: 'moveall:library-bottom', label: 'Bottom of library' },
      ],
    });
  }
  return items;
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const topOfLibrary = (game, n, to, options = {}) => { let next = game; for (let i = 0; i < n && next.zones.library.length; i++) next = moveCard(next, next.zones.library[0].uid, to, options); return next; };

// What a choice does to the game: { run(game) -> game, message } for a change, or null for an id that is not one (search and look are the page's: they only open the viewer).
// zone is the pile the menu was opened on. run throws what the game logic throws, so the page can show it.
export function pileAction(id, zone, amount = 1) {
  if (typeof id !== 'string' || !PILE_ZONES.includes(zone)) return null;
  const n = Number.isInteger(amount) && amount > 0 ? amount : 1;
  if (id === 'shuffle' && zone === 'library') return { run: (game) => shuffleLibrary(game), message: 'Shuffled your library.' };
  if (id === 'draw' && zone === 'library') return { run: (game) => draw(game, Math.min(n, game.zones.library.length || 1)).game, message: `Drew ${plural(n, 'card', 'cards')}.` };
  if (zone === 'library' && (id === 'movetop:graveyard' || id === 'movetop:exile' || id === 'movetop:exiledown')) { // (Kevin, 2026-11-15: Mill and Exile top X are one line, Move top X cards)
    const words = n === 1 ? 'card' : `${n} cards`;
    if (id === 'movetop:graveyard') return { run: (game) => topOfLibrary(game, n, 'graveyard'), message: `Milled the top ${words} of your library into your graveyard.` };
    if (id === 'movetop:exile') return { run: (game) => topOfLibrary(game, n, 'exile'), message: `Exiled the top ${words} of your library.` };
    return { run: (game) => topOfLibrary(game, n, 'exile', { faceDown: true }), message: `Exiled the top ${words} of your library face down.` };
  }
  if (id === 'intolibrary' && (zone === 'graveyard' || zone === 'exile')) {
    return { run: (game) => shuffleLibrary(moveAll(game, zone, 'library', { position: 'top' })), message: `Shuffled everything from ${ZONE_WORDS[zone]} into your library.` };
  }
  const moveAllMatch = /^moveall:(.+)$/.exec(id);
  if (moveAllMatch) {
    const target = moveAllMatch[1];
    const to = target.startsWith('library') ? 'library' : target;
    const position = target === 'library-top' ? 'top' : target === 'library-bottom' ? 'bottom' : undefined;
    if (to === zone || (to !== 'library' && !MOVE_ALL_TARGETS.some(([t]) => t === to))) return null;
    return { run: (game) => moveAll(game, zone, to, position ? { position } : {}), message: `Moved everything from ${ZONE_WORDS[zone]} to ${target === 'library-top' ? 'the top of your library' : target === 'library-bottom' ? 'the bottom of your library' : ZONE_WORDS[to]}.` };
  }
  return null;
}
