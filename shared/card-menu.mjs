// What the right-click menu of a card offers and what each choice does. Plain data in, plain data out, no browser code, so Node
// tests can load it (scripts/test-card-menu.mjs). The menu itself is drawn by frontend/src/card-menu.js; the pages run the
// action with their own apply() so a refused move leaves the game as it was.
import { isNotepad, FACE_DOWN_KINDS, isFaceDownKind, removeEmblem, isEmblem, emblemCount, moveCard, setTapped, setFaceDown, changeCounter, turnOver, rotateCard, copyAsToken, exactCopy, deleteCard, faceName, setNoUntap, setPhased, setSick, markSickByFace, heldTapped, setNote, NUMBER_LIMIT } from './zones.mjs';
import { canPing } from './ping.mjs';
import { isDayNightToken } from './day-night.mjs';
import { trackerShortcut } from './trackers.mjs';
import { counterMenuItems, counterLabel, COUNTER_GROUPS } from './counter-catalog.mjs';

export const ZONE_NAMES = { library: 'your library', hand: 'your hand', battlefield: 'the battlefield', graveyard: 'your graveyard', exile: 'exile', command: 'the command zone', sideboard: 'your sideboard' };
export const MOVE_TARGETS = [['hand', 'Hand'], ['battlefield', 'Battlefield'], ['graveyard', 'Graveyard'], ['exile', 'Exile'], ['command', 'Command zone'], ['sideboard', 'Sideboard']];
export const COUNTER_ASK = { max: NUMBER_LIMIT, unit: 'counters', title: 'Add how many +1/+1 counters?', hint: 'They go on this card.' }; // "+1/+1 counters X..." (Kevin, 2026-11-15: no quick buttons; 2026-12-02: no limit but the game's own)

// The words for turning a two-sided card over, and the sentence for a screen reader or the message line after it (the pages use
// both, so the menu and the selected-card button say the same).
// (Kevin, 2026-11-12: "Flip" turns a card face down so it shows the sleeve; "Flip double-faced card" shows the other face of a two-sided card)
export const turnLabel = () => 'Flip double-faced card';
export const flipLabel = () => 'Flip';
export const flipMessage = (card) => (card.faceDown ? `Flipped ${card.n} face up.` : `Flipped ${card.n} face down.`);
export const turnMessage = (card) => (isDayNightToken(card) ? (card.turned ? 'It is day.' : 'It is night.') : `Turned ${card.n} ${card.turned ? 'back to its front' : 'over'}.`);

// "Doesn't untap" (the untap step skips the card) and "Summoning sick" (a reminder): two toggles the player sets by hand, because the card data
// cannot tell which cards say so or which have haste from somewhere else. The same words are used by the menu and by the buttons.
export const noUntapLabel = (card) => (card?.noUntap ? 'Untaps normally' : "Doesn't untap");
export const phaseLabel = (card) => (card?.phased ? 'Phase in' : 'Phase out'); // (log entry 522)
export const phaseMessage = (card) => (card.phased ? `${card.n} phased in.` : `${card.n} phased out.`);
export const noUntapMessage = (card) => (card.noUntap ? `${card.n} untaps normally again.` : `${card.n} will not untap in the untap step.`);
export const sickLabel = (card) => (card?.sick ? 'Not summoning sick' : 'Summoning sick');
export const sickMessage = (card) => (card.sick ? `${card.n} is no longer marked summoning sick.` : `${card.n} is marked summoning sick.`);

// What the untap step says it did: "Untapped everything." or, when marked cards stay tapped, how many did. game is the game BEFORE the untap.
export function untapMessage(game, what = 'Untapped everything') {
  const held = heldTapped(game);
  return held ? `${what} except ${held} ${held === 1 ? 'card that does not' : 'cards that do not'} untap.` : `${what}.`;
}

// Playing a modal card as its back face (a spell on the front and a land on the back, for example): the name of that face, or words for it
// when the saved name has no two halves. A transform card has a back face too, but only a modal card (md: 1) can be played as it.
// It is offered where a card can be cast from: the hand, the graveyard, exile and the command zone.
export const PLAY_BACK_ZONES = ['hand', 'graveyard', 'exile', 'command'];
const backNameOf = (card) => { const parts = String(card?.n ?? '').split(' // '); return parts.length === 2 ? parts[1] : null; };
export const playBackLabel = (card) => `Play ${backNameOf(card) ?? 'its back face'}`;

// The items for a card in a zone: { id, label } for a choice, { id, label, ask } for a line that asks for a number first ("+1/+1 counters X..."), { id, label, items } for a heading that opens more.
// Tap, counters and Modify belong to a card on the battlefield; moving is offered everywhere (not to the zone it is already in).
// live: this is a table with other players, so a card in a public zone can also be pinged to them (shared/ping.mjs); the solo table has nobody to ping.
export const STACK_ZONES = ['hand', 'battlefield', 'graveyard', 'exile', 'command']; // a card here can be copied onto the stack window (not the library or the sideboard: their cards are hidden or not in the game)
export const TAG_ZONES = ['graveyard', 'exile'];
export function menuItems(card, zone, { live = false, peek = false, details = false, counters = false, stack = false, deletable = false, arrows = 0, defenders = null, attacking = false, ring = null } = {}) { // arrows: how many of my target arrows come from this card; defenders: [{ uid, name }] the players it can attack (a live table in a match), attacking: it attacks now
  const shortcut = zone === 'battlefield' || zone === 'command' ? trackerShortcut(card) : null; // (a dungeon, the Undercity token or The Ring opens the Dungeon and Ring window: log entry 491)
  const opener = shortcut ? [{ id: `trackers:${shortcut}`, label: shortcut === 'ring' ? 'Open the Ring' : 'Open dungeon' }] : [];
  if (zone === 'command' && isEmblem(card)) return [...opener, ...(emblemCount(card) > 1 ? [{ id: 'emblem-remove', label: 'Remove one' }, { id: 'emblem-remove-all', label: 'Remove all' }] : [{ id: 'emblem-remove', label: 'Remove emblem' }])]; // (an emblem only goes away: it cannot be moved, copied or counted)
  if (zone === 'battlefield' && isNotepad(card)) return [{ id: 'notepad-edit', label: 'Edit note...' }, { id: 'tap', label: card.tapped ? 'Untap' : 'Tap' }, ...(deletable ? [{ id: 'delete', label: 'Delete' }] : [])]; // (a note: its words, and nothing a card has: entry 411)
  const items = [...opener];
  if (zone === 'battlefield') {
    items.push({ id: 'modify', label: 'Modify...' });
    items.push({ id: 'tap', label: card?.tapped ? 'Untap' : 'Tap' });
    items.push({ id: 'flip', label: flipLabel(card) });
    if (card?.b === 1) items.push({ id: 'turn', label: turnLabel(card) }); // only a card with a back face (transform and modal cards)
    items.push({ id: 'rotate', label: 'Rotate 90°' }); // (2026-11-26 feedback) a quarter turn clockwise, apart from tapping
    items.push({ id: 'nountap', label: noUntapLabel(card) });
    items.push({ id: 'sick', label: sickLabel(card) });
    items.push({ id: 'phase', label: phaseLabel(card) });
    items.push({ id: 'counter', label: '+1/+1 counter' });
    items.push({ id: 'counter', label: '+1/+1 counters X...', ask: { ...COUNTER_ASK } });
    if (counters) items.push({ id: 'counters', label: 'Add counter', searchable: true, groups: COUNTER_GROUPS, items: counterMenuItems() }); // (Kevin, 2026-11-15: flying, trample, lore, stun and the rest; the solo table passes counters: the live table's rules know only the fixed kinds)
    // (log entry 501: Kevin, "Are we able to set ring bearers on the field and not just the top bar? Mtg ring bearer rules follow") rule 701.54a: a Ring-bearer is chosen only as the Ring
    // tempts you, so the line does both; the page passes ring ({ bearer }) only for its own creatures, and only in a game that uses the Ring
    if (ring) items.push({ id: 'ring-bearer', label: ring.bearer ? 'The Ring tempts you' : 'Make Ring-bearer', tip: ring.bearer ? 'Tempts you again. It stays your Ring-bearer.' : 'The Ring tempts you. This is your Ring-bearer.' });
    items.push({ id: 'copies', label: 'Create copy', items: [{ id: 'copy', label: 'Token copy' }, { id: 'copy-exact', label: 'Exact copy' }] }); // (Kevin, 2026-12-02: an exact copy keeps counters, tapped and the rest)
  }
  if (zone === 'hand') { // (Kevin, 2026-11-15) the common moves are lines of their own, the rest stay under Move to; a two-sided card can show its other face (only a look: the page keeps it, nothing is stored; the solo table passes peek)
    if (!card?.faceDown) items.push({ id: 'move:battlefield', label: 'Play' });
    // (Kevin, 2026-12-04) a click on the line plays it face down and nothing more; its list plays it face down as a 2/2 creature (morph, disguise and the rest)
    items.push({ id: 'playdown', label: 'Play face down', tip: 'Hidden, no power and toughness. Point for a 2/2.', pickable: true, items: Object.entries(FACE_DOWN_KINDS).map(([kind, label]) => ({ id: `playdown:${kind}`, label, tip: 'Face down as a 2/2 creature.' })) });
    items.push({ id: 'flip', label: card?.faceDown ? 'Flip face up' : 'Flip face down' });
    items.push({ id: 'move:graveyard', label: 'Discard' }, { id: 'move:exile', label: 'Exile' });
    items.push({ id: 'move:command', label: 'Move to command zone' }, { id: 'move:library-top', label: 'Move to top of library' }, { id: 'move:library-bottom', label: 'Move to bottom of library' });
    if (peek && card?.b === 1) items.push({ id: 'peek', label: turnLabel() });
  }
  if (card?.md === 1 && card.b === 1 && PLAY_BACK_ZONES.includes(zone)) items.push({ id: 'playback', label: playBackLabel(card) });
  if (TAG_ZONES.includes(zone)) { // (Kevin, 2026-11-29) a tag on a card in a graveyard or exile: why it is there ("Exiled by Banisher Priest"); the page asks for the words
    items.push({ id: 'tag', label: card?.nt ? 'Edit tag...' : 'Add tag...' });
    if (card?.nt) items.push({ id: 'untag', label: 'Remove tag' });
  }
  if (stack && card && STACK_ZONES.includes(zone)) items.push({ id: 'stack', label: 'Add to the stack' }); // (Kevin, 2026-11-17: the solo table passes stack: a copy of the card, as it is now, goes on top of the stack window; the page does it, so menuAction has nothing to run)
  if (details && card && !card.tok) items.push({ id: 'details', label: 'View details', ...(['battlefield', 'hand', 'command'].includes(zone) ? { keys: ['view'] } : {}) }); // (keys: V shows the details of your card there; on a pile it opens the pile) // (Kevin, 2026-11-15: the rules, mana value, type and the rest of the card in a window; the page opens it. A token is not a card of the list)
  if (live && canPing(zone)) items.push({ id: 'ping', label: 'Ping card' });
  if (live && zone === 'battlefield' && Array.isArray(defenders)) { // (combat lanes, 2026-12-08: a player, or a planeswalker or battle pointed at; shared/combat.mjs)
    items.push({ id: 'attack', label: 'Attack', items: [...defenders.map(({ uid, name }) => ({ id: `attack:${uid}`, label: String(name ?? 'A player') })), { id: 'attack:pw', label: 'A planeswalker or battle...' }] });
    if (attacking) items.push({ id: 'attack-stop', label: 'Stop attacking' });
  }
  if (live && zone === 'battlefield') items.push({ id: 'aim', label: 'Choose Target' }, { id: 'block', label: 'Block Target' }, ...(arrows > 0 ? [{ id: 'clear-card-arrows', label: 'Clear arrows' }] : [])); // (Clear arrows: every arrow going out from this card, Kevin 2026-12-06) // (List 9, log entry 428: an arrow from the card; the page draws it) // the page sends the ping itself (it is not a change to the game), so menuAction has nothing to run for it
  if (deletable) items.push({ id: 'delete', label: 'Delete' }); // (Kevin, 2026-12-02) tokens, copies and added cards; the page says which (canDelete in shared/zones.mjs)
  if (zone === 'hand') return items; // (the hand has every move as a line of its own, and no sideboard: Kevin, 2026-11-15)
  const direct = [];
  items.push({
    id: 'move',
    label: 'Move to',
    items: [
      ...MOVE_TARGETS.filter(([to]) => to !== zone && !direct.includes(to)).map(([to, label]) => ({ id: `move:${to}`, label })),
      ...(zone === 'hand' ? [] : [{ id: 'move:library-top', label: 'Top of library' }, { id: 'move:library-bottom', label: 'Bottom of library' }]),
    ],
  });
  return items;
}

const MOVES = Object.fromEntries([
  ...MOVE_TARGETS.map(([to]) => [`move:${to}`, { to }]),
  ['move:library-top', { to: 'library', position: 'top' }],
  ['move:library-bottom', { to: 'library', position: 'bottom' }],
]);

// What a choice does to a card: { run(game) -> game, message, toast? }, or null for an id the page handles itself ("modify") or
// that is not a choice at all. run throws what the game logic throws (a card that is not there, a card not on the battlefield).
// printed (optional): the printed power and toughness of the face that shows, as text, for "Create copy" (the page knows it from the card list).
export function menuAction(id, card, amount = 1, { printed = null, deckEnd = null, near = null } = {}) {
  if (typeof id !== 'string' || !card) return null;
  const name = card.n;
  if (id === 'emblem-remove') return { run: (game) => removeEmblem(game, card.uid), message: emblemCount(card) > 1 ? `Removed one ${name} (${emblemCount(card) - 1} left).` : `Removed ${name}.` };
  if (id === 'emblem-remove-all') return { run: (game) => removeEmblem(game, card.uid, { all: true }), message: `Removed all ${emblemCount(card)} of ${name}.` };
  if (id === 'untag') return { run: (game) => setNote(game, card.uid, ''), message: `Took the tag off ${name}.` };
  if (id === 'copy-exact') return { run: (game) => exactCopy(game, card.uid, { printed, near }).game, message: `Made an exact copy of ${name}.` };
  if (id === 'delete') return { run: (game) => deleteCard(game, card.uid, deckEnd), message: `Deleted ${name}.` };
  if (id === 'copy') return { run: (game) => copyAsToken(game, card.uid, { printed, near }).game, message: `Made a token copy of ${faceName(card)}.` };
  if (id === 'playback') {
    return {
      run: (game) => {
        if (card.md !== 1 || card.b !== 1) throw new Error(`${name} cannot be played as its back face (only a modal card can).`);
        if (game.zones.battlefield.some((on) => on.uid === card.uid)) throw new Error(`${name} is already on the battlefield.`);
        // On the battlefield turned over, and summoning sick by the face that shows (a creature on the back, not a land).
        return markSickByFace(turnOver(moveCard(game, card.uid, 'battlefield'), card.uid), card.uid);
      },
      message: `Played ${backNameOf(card) ?? 'the back face'} (the back of ${String(name).split(' // ')[0]}).`,
    };
  }
  if (id === 'nountap') return { run: (game) => setNoUntap(game, card.uid, !card.noUntap), message: noUntapMessage(card) };
  if (id === 'phase') return { run: (game) => setPhased(game, card.uid, !card.phased), message: phaseMessage(card) };
  if (id === 'sick') return { run: (game) => setSick(game, card.uid, !card.sick), message: sickMessage(card) };
  if (id === 'tap') return { run: (game) => setTapped(game, card.uid, !card.tapped), message: `${card.tapped ? 'Untapped' : 'Tapped'} ${name}.` };
  if (id === 'flip') return { run: (game) => setFaceDown(game, card.uid, !card.faceDown), message: flipMessage(card) };
  if (id === 'playdown') return { run: (game) => moveCard(game, card.uid, 'battlefield', { faceDown: true }), message: `Played ${name} face down.` };
  if (id.startsWith('playdown:')) {
    const kind = id.slice('playdown:'.length);
    if (!isFaceDownKind(kind)) throw new Error('That is not a way to play a card face down.');
    return { run: (game) => moveCard(game, card.uid, 'battlefield', { kind }), message: `Played ${name} face down (${FACE_DOWN_KINDS[kind]}, a 2/2).` };
  }
  if (id === 'turn') return { run: (game) => turnOver(game, card.uid), message: turnMessage(card) };
  if (id === 'rotate') return { run: (game) => rotateCard(game, card.uid), message: `Rotated ${name}.` };
  if (id === 'counter') {
    if (!Number.isInteger(amount) || amount < 1 || amount > COUNTER_ASK.max) throw new Error(`Add from 1 to ${COUNTER_ASK.max} counters from the menu.`);
    return {
      run: (game) => changeCounter(game, card.uid, 'p', amount),
      message: `Added ${amount} +1/+1 counter${amount === 1 ? '' : 's'} to ${name}.`,
      toast: { text: `+${amount}/+${amount}`, tone: 'up' },
    };
  }
  const add = /^counteradd:(.+)$/.exec(id);
  if (add) { // one counter of a kind from the "Add counter" menu (the line that types a name is the page's)
    const kind = add[1];
    if (kind === 'custom') return null;
    const word = counterLabel(kind);
    return {
      run: (game) => changeCounter(game, card.uid, kind, 1),
      message: `Added a ${word} counter to ${name}.`,
      toast: kind === 'p' ? { text: '+1/+1', tone: 'up' } : kind === 'm' ? { text: '-1/-1', tone: 'down' } : { text: `+1 ${word}`, tone: 'plain' },
    };
  }
  if (!Object.hasOwn(MOVES, id)) return null;
  const { to, position } = MOVES[id];
  const gone = card.tok && to !== 'battlefield'; // a token that leaves the battlefield stops existing (shared/zones.mjs)
  const message = gone ? `${name} is a token, so it is gone.`
    : to === 'library' ? `Put ${name} ${position === 'top' ? 'on top of' : 'on the bottom of'} your library.`
      : `Moved ${name} to ${ZONE_NAMES[to]}.`;
  return { run: (game) => moveCard(game, card.uid, to, position ? { position } : {}), message };
}
