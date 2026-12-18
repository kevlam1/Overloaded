// The cards of one player's game and where they are: library, hand, battlefield, graveyard, exile, the command zone and
// the sideboard. Plain JavaScript with no browser or network code, so Node tests can load it, and so the live game can use
// the same moves later (the live data model in docs/live-play.md keeps the same zones: hand and library private, the rest
// public). Casual play: nothing here knows the rules of the game; it moves cards and keeps count, like a paper table.
//
// Every function takes a game and returns a NEW game (nothing is changed in place), so a move can be tried, compared and
// undone, and a game is plain data that can be saved or sent as it is. A game is:
//   { zones: { library, hand, battlefield, graveyard, exile, command, sideboard }, life, turn, mulligans, nextUid }
// and each zone is an array of cards { uid, i, n, t, m, k, tapped, turnEntered } and, when the player's deck named one, p:
//   uid: this copy of the card (two Forests have two uids), i: the Scryfall id of the card in the card list (what the card IS,
//   and its default picture), p: the Scryfall id of the printing whose picture to draw (only the art differs: n, t, m, k are
//   the same in every printing; the picture is drawn from p when there is one, else from i), n: name,
//   t: type line, m: mana cost, k: keywords, tapped, turnEntered: the turn it came to the battlefield (null elsewhere).
// For the library, the graveyard and the other piles, index 0 is the TOP.
// A card on the battlefield may also hold, each only when set: ct (counters, an object from kind to count, see COUNTER_KINDS), mp and
// mt (the power and toughness modifier set by hand), nt (a short note), faceDown, sick (summoning sick, a reminder only: see entersSick),
// noUntap (set by hand: skipped by the untap step), turned (the other face of a two-sided card shows),
// and for a token tok: true with pt and cl. A card whose list entry has a back face to turn over (transform and modal cards) has b: 1,
// in any zone, and md: 1 as well when it is a modal card (playable as either face); both are copied from the card list when the game is
// made or read back, never chosen by a player. A token that copies a turned-over card has turned: true too, fixed: its picture is the
// back face of the card it copies (it is no two-sided card itself and cannot be turned). A game may hold
// pc (poison, energy, experience) and cd (commander damage by seat). docs/tokens-counters.md explains them.

import { scrubText } from './player-name.mjs';
import { isCounterKey, PT_COUNTERS } from './counter-catalog.mjs';
import { validCell, cellOf, cellOf as boardCellOf, cellOrder, firstEmptyCell, centerCell, placeAll, arrangeAll, overlaps, nearbyFreeBlock, CARD_COLS, CARD_ROWS, TAP_GAP, BOARD_COLS, MAX_COL, MAX_ROW } from './board-grid.mjs';
import { stackKey, stackCellFor, snapToStack } from './stacks.mjs';
import { isDayNightToken, DAY_NIGHT_NAME } from './day-night.mjs';
import { readEffect, addEffect, withLiveEffects, effectWords } from './end-of-turn.mjs';
import { dropOldDamage } from './damage.mjs';
import { isTracker, isUndercityToken, UNDERCITY_TOKEN, setRingBearer } from './trackers.mjs';

const SCRYFALL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const ZONES = ['library', 'hand', 'battlefield', 'graveyard', 'exile', 'command', 'sideboard'];
export const HAND_SIZE = 7;
export const DEFAULT_LIFE = 20;
export const COMMANDER_LIFE = 40;
export const MAX_DRAW = 100;
// One trillion: no limit that matters in play (doublers reach billions), but whole numbers are only exact up to about 9 quadrillion, so a
// ceiling keeps every count, life total and sum of a few of them exact. One number for life, every counter and the modifier (Kevin, 2026-11-04).
export const NUMBER_LIMIT = 1_000_000_000_000;

// The ways to play a card face down as a 2/2 creature (Kevin, 2026-12-04). A card played or flipped face down without one is only hidden: no power and toughness,
// not summoning sick (a mark would tell the table it is a creature). The kind is kept as fk beside faceDown, on the battlefield only.
export const FACE_DOWN_KINDS = { morph: 'Morph', megamorph: 'Megamorph', disguise: 'Disguise', manifest: 'Manifest', cloak: 'Cloak' };
export const isFaceDownKind = (kind) => typeof kind === 'string' && Object.hasOwn(FACE_DOWN_KINDS, kind);
export const MAX_LIFE = 9_000_000_000_000_000; // (raised from NUMBER_LIMIT for the life options, Kevin 2026-12-02: just under the largest whole number JavaScript keeps exact; from 1e15 it is shown in notation)
export const MAX_LIFE_STEP = MAX_LIFE;
const EM_DASH = ' ' + String.fromCharCode(0x2014) + ' ';

// Counters, the power and toughness modifier, a note, face-down and tokens (docs/tokens-counters.md). They belong to a card ON THE
// BATTLEFIELD and are cleared when it leaves it; a token that leaves the battlefield stops existing.
export const COUNTER_KINDS = ['p', 'm', 'l', 'c', 't', 'o']; // +1/+1, -1/-1, loyalty, charge, time, other
export const COUNTER_WORDS = { p: '+1/+1', m: '-1/-1', l: 'Loyalty', c: 'Charge', t: 'Time', o: 'Other' };
export const MAX_COUNT = NUMBER_LIMIT;
export const MAX_COUNTER_KINDS = 12; // a card holds at most this many different kinds of counter
// A kind of counter a card may hold: the six fixed kinds, or a named one (shared/counter-catalog.mjs: flying, lore, a typed name).
export const isCounterKind = (kind) => COUNTER_KINDS.includes(kind) || isCounterKey(kind);
export const MAX_MODIFIER = NUMBER_LIMIT;
export const MAX_NOTE = 40;
export const MAX_TOKEN_TEXT = 60;
export const MAX_ZONE_CARDS = 250;
// What a player can have on them. The first six are counts; the last three are marks that are either on or off (the monarch, the initiative, the city's blessing).
export const PLAYER_FLAGS = ['monarch', 'initiative', 'blessing'];
export const PLAYER_COUNTERS = ['poison', 'energy', 'experience', 'rad', 'ticket', 'speed', 'ring', ...PLAYER_FLAGS];
export const COMMANDER_SEATS = ['1', '2', '3', '4'];
const BATTLEFIELD_STATE = ['ct', 'mp', 'mt', 'eo', 'faceDown', 'fk', 'turned', 'nt', 'sick', 'noUntap', 'phased', 'px', 'py', 'rt']; // px and py: the cell on the battlefield grid (shared/board-grid.mjs)
export const MAX_TURN = 100000; // the largest turn number a game or a saved game may have
export const TOKEN_POWER_TOUGHNESS = /^[0-9*+-]{1,3}\/[0-9*+-]{1,3}$/;
export const TOKEN_COLORS = /^[WUBRG]{1,5}$/;

// Where a card goes in a pile when no position is given: on top of the library and of the graveyard (the newest card is
// first), at the end of the others.
const DEFAULT_POSITION = { library: 'top', graveyard: 'top', hand: 'bottom', battlefield: 'bottom', exile: 'bottom', command: 'bottom', sideboard: 'bottom' };

// ---- randomness ----
// A function that returns a number from 0 up to but not including 1. The shuffle takes one so tests can give it a known
// sequence; the real one comes from the browser's secure random source.
export function secureRandom() {
  const words = new Uint32Array(1);
  globalThis.crypto.getRandomValues(words);
  return words[0] / 4294967296;
}
// A small repeatable generator for tests and demos (mulberry32).
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A fair shuffle (Fisher-Yates): every order is equally likely if the generator is fair. Returns a new array.
export function shuffled(list, random = secureRandom) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// ---- what a card is ----
// The type line of the face that shows. A card is judged by its front face, even a split or adventure card (its type line has both
// halves after " // "), until a card with a back face (b: 1) is turned over: then the part after " // " is the one that shows.
export function faceType(card) {
  const parts = String(card?.t ?? '').split(' // ');
  return card?.b === 1 && card.turned === true && parts.length === 2 ? parts[1] : parts[0];
}

// The name of the face that shows, the same rule as faceType: a card named "Front // Back" shows its front, which is the part on the
// battlefield even for an adventure or split card (Bonecrusher Giant // Stomp is a Bonecrusher Giant there), until a card with a back
// face (b: 1) is turned over and shows the back. A name with no two halves (an older saved deck may hold only the front name) is just
// its name.
export function faceName(card) {
  const name = String(card?.n ?? '');
  const parts = name.split(' // ');
  if (parts.length !== 2) return name;
  return card?.b === 1 && card.turned === true ? parts[1] : parts[0];
}

// Is this card a land? Judged by the face that shows, because some two-faced cards are a land only on their back (82 of them,
// checked in docs/scryfall.md): the front face shows until the card is turned over. "Land Creature" and "Artifact Land" are lands.
export function isLandCard(card) {
  if (card?.faceDown === true) return false; // (a face-down card's row never gives away a land)
  return /\bLand\b/.test(faceType(card).split(EM_DASH)[0]);
}

// ---- starting a game ----
// deck: a saved deck as read by shared/deck-preview.mjs (cards with i, n, qty, section, and commander ids).
// lookup: (savedCard) => { t, m, k } or null: what the card list knows about it (type line, cost, keywords). A card the
//   list no longer knows still plays; it just has no type, so it goes in the "other" row.
// The commander goes to the command zone, the main deck to the library (shuffled), the sideboard and the companion to
// the sideboard. Life is 40 with a commander and 20 without. The opening hand is drawn.
export function makeGame(deck, lookup = () => null, { random = secureRandom, handSize = HAND_SIZE } = {}) {
  if (!deck || !Array.isArray(deck.cards)) throw new Error('That is not a deck.');
  const zones = Object.fromEntries(ZONES.map((zone) => [zone, []]));
  let uid = 1;
  const into = { commander: 'command', main: 'library', sideboard: 'sideboard', companion: 'sideboard' };
  for (const saved of deck.cards) {
    const zone = into[saved.section];
    if (!zone) throw new Error(`A card is in a section this game does not know: ${saved.section}`);
    const known = lookup(saved) ?? {};
    for (let copy = 0; copy < saved.qty; copy++) {
      zones[zone].push({ uid: `c${uid++}`, i: saved.i, ...(saved.p ? { p: saved.p } : {}), ...(saved.foil === true ? { foil: true, ...(typeof saved.look === 'string' ? { look: saved.look } : {}) } : {}), n: saved.n, t: known.t ?? '', m: known.m ?? '', k: known.k ?? [], ...(Number.isInteger(known.lo) ? { lo: known.lo } : {}), ...(known.b === 1 ? { b: 1, ...(known.md === 1 ? { md: 1 } : {}) } : {}), tapped: false, turnEntered: null });
    }
  }
  zones.library = shuffled(zones.library, random);
  // cmd: which cards are this player's commanders (the ones in the command zone at the start), so the commander tax can follow a commander that has left the zone
  const game = { zones, life: zones.command.length ? COMMANDER_LIFE : DEFAULT_LIFE, turn: 1, mulligans: 0, nextUid: uid, ...(zones.command.length ? { cmd: zones.command.map((card) => card.uid) } : {}) };
  return draw(game, handSize).game;
}

// ---- moves ----
function locate(game, uid) {
  for (const zone of ZONES) {
    const at = game.zones[zone].findIndex((card) => card.uid === uid);
    if (at >= 0) return { zone, at };
  }
  throw new Error('That card is not in the game.');
}

// A card with a cell on the battlefield: the cell given, or the first free block for its kind (when every block is covered, the last block tried: cards may overlap, nothing is refused).
function withCell(game, card, cell = null, { center = false } = {}) {
  const land = isLandCard(card);
  const at = cell ?? stackCellFor(game.zones.battlefield, card) ?? (center && !land ? centerCell(game.zones.battlefield) : null) ?? firstEmptyCell(game.zones.battlefield, land) ?? cellOrder(land).at(-1); // a card that matches a pile joins it; a token or copy goes to the middle (center), a land to the lands row
  return { ...card, px: at.col, py: at.row };
}

// Moves one card to a zone. position: 'top' or 'bottom' of that pile (see DEFAULT_POSITION). cell: where on the battlefield grid its top-left corner goes if it is moved there ({ col, row }; cards may overlap). A card that leaves the
// battlefield is untapped; one that arrives there remembers the turn it arrived.
// faceDown: for a move to exile ("exile face down": you can see the card, an opponent could not) the card gets xd, which any other move takes off again; for a move onto the battlefield
// ("Play face down": morph, manifest, disguise, 2026-12-03 feedback) it arrives face down. A card flipped face down in the hand stays face down when it is played.
export function moveCard(game, uid, to, { position, cell = null, faceDown = false, kind = null } = {}) {
  if (kind !== null && !isFaceDownKind(kind)) throw new Error('That is not a way to play a card face down.');
  if (!ZONES.includes(to)) throw new Error(`There is no zone called ${to}.`);
  const where = position ?? DEFAULT_POSITION[to];
  if (where !== 'top' && where !== 'bottom') throw new Error('A position is "top" or "bottom".');
  const { zone: from, at } = locate(game, uid);
  const zones = { ...game.zones };
  const card = game.zones[from][at];
  if (card.emb === true && to !== 'command') throw new Error(`${card.n} stays in the command zone. Remove it from its menu.`); // an emblem is not a card: it cannot be in another zone
  if (to === 'command' && from !== 'command' && !mayEnterCommand(game, card)) throw new Error(NOT_A_COMMANDER);
  zones[from] = game.zones[from].filter((_, index) => index !== at);
  const leaving = from === 'battlefield' && to !== 'battlefield';
  // (log entry 501, rule 701.54a) a Ring-bearer that leaves the battlefield is a new object and no longer the Ring-bearer, even if it comes back
  const done = (next) => (leaving && next.tr?.rb === uid ? setRingBearer(next, null) : next);
  if (leaving && card.tok) return done({ ...game, zones }); // a token that leaves the battlefield stops existing
  const moved = { ...card, tapped: to === 'battlefield' ? card.tapped : false, turnEntered: to === 'battlefield' ? (from === 'battlefield' ? card.turnEntered : game.turn) : null };
  if (leaving) for (const key of BATTLEFIELD_STATE) delete moved[key]; // counters, the modifier, the note, face-down, sick and noUntap stay behind
  delete moved.xd;
  if (from === 'hand' && to !== 'hand' && to !== 'battlefield') delete moved.faceDown; // (flipped in the hand: it stays face down only onto the battlefield)
  if (from !== to) delete moved.nt; // a note or tag belongs to the place the card was in (Kevin, 2026-11-29)
  if (to === 'exile' && faceDown) moved.xd = true;
  if (to === 'battlefield' && from !== 'battlefield' && (faceDown || kind)) moved.faceDown = true;
  if (to === 'battlefield' && from !== 'battlefield' && kind) moved.fk = kind; // (a 2/2 creature: morph, disguise and the rest)
  if (to === 'battlefield' && from !== 'battlefield' && Number.isInteger(moved.lo) && moved.lo > 0 && !moved.faceDown && !moved.ct?.l) moved.ct = { ...(moved.ct ?? {}), l: moved.lo }; // a planeswalker comes in with its printed loyalty as counters (2026-12-03 feedback)
  if (to === 'battlefield' && from !== 'battlefield' && entersSick(moved)) moved.sick = true; // a creature that comes in is summoning sick, unless it has printed haste
  if (to === 'battlefield' && from !== 'battlefield') { // it takes the cell it was dropped on, or the first empty cell (lands from the bottom-left, the rest from the top-left)
    if (cell && !validCell(cell.col, cell.row)) throw new Error('That is not a space on the battlefield.');
    Object.assign(moved, withCell(game, moved, cell ? snapToStack(game.zones.battlefield, moved, cell) : null));
  }
  zones[to] = where === 'top' ? [moved, ...zones[to]] : [...zones[to], moved];
  return done({ ...game, zones });
}

// Puts a card of the hand at another place in the hand (the player arranging their own hand). toIndex is where it ends up in the new order (0 is the leftmost), clamped to the hand.
// Only the order changes; the same game comes back when the card is already there. Throws for a card that is not in the hand.
export function reorderHand(game, uid, toIndex) {
  const hand = game.zones.hand;
  const from = hand.findIndex((card) => card.uid === uid);
  if (from < 0) throw new Error('That card is not in your hand.');
  const to = Math.max(0, Math.min(hand.length - 1, Number.isInteger(toIndex) ? toIndex : from));
  if (to === from) return game;
  const next = hand.filter((_, index) => index !== from);
  next.splice(to, 0, hand[from]);
  return { ...game, zones: { ...game.zones, hand: next } };
}

// Puts a card at another place in its own pile (Kevin, 2026-12-02: rearranging the library, graveyard or exile in its window). toIndex is where it ends up (0 is the top), clamped.
export function reorderZone(game, uid, toIndex) {
  const { zone, at } = locate(game, uid);
  const list = game.zones[zone];
  const to = Math.max(0, Math.min(list.length - 1, Number.isInteger(toIndex) ? toIndex : at));
  if (to === at) return game;
  const next = list.filter((_, index) => index !== at);
  next.splice(to, 0, list[at]);
  return { ...game, zones: { ...game.zones, [zone]: next } };
}

// Draws cards from the top of the library into the hand. Returns { game, drawn: [uid], short } where short is true if the
// library ran out before n cards were drawn (the player decides what that means; casual play does not end the game).
export function draw(game, count = 1) {
  if (!Number.isInteger(count) || count < 1 || count > MAX_DRAW) throw new Error(`Draw between 1 and ${MAX_DRAW} cards.`);
  const taken = game.zones.library.slice(0, count);
  const zones = { ...game.zones, library: game.zones.library.slice(taken.length), hand: [...game.zones.hand, ...taken] };
  return { game: { ...game, zones }, drawn: taken.map((card) => card.uid), short: taken.length < count };
}

export function shuffleLibrary(game, random = secureRandom) {
  return { ...game, zones: { ...game.zones, library: shuffled(game.zones.library, random) } };
}

// A mulligan: the hand goes back into the library, which is shuffled, and a new hand is drawn. In casual play the player
// then puts one card per mulligan on the bottom of the library with moveCard (so the count is kept in `mulligans`).
export function mulligan(game, { random = secureRandom, handSize = HAND_SIZE } = {}) {
  const library = shuffled([...game.zones.library, ...game.zones.hand], random);
  const back = { ...game, zones: { ...game.zones, library, hand: [] }, mulligans: game.mulligans + 1 };
  return draw(back, handSize).game;
}

// A card that was tapped or untapped may have to change pile (shared/stacks.mjs): tapped and untapped copies are different stacks. list is the battlefield after the change, index the card.
//  - Tapped: it joins the pile of tapped copies of its name if one is within a card of it; else, if it was in a pile (others with its old state on its cell), it steps to a free place beside
//    that pile (nearbyFreeBlock), so the tapped copies sit next to the untapped ones instead of under them. A card alone on its cell with no tapped pile next to it stays where it is.
//  - Untapped: it goes back to the pile of untapped copies of its name if one is within a card of it. (A pile farther away is not joined: a card does not jump across the board.)
// The card goes to the end of the list (drawn on top) when it lands on a card that is later in the list; otherwise it keeps its place, so one card is one small write.
function regroupAfterTap(list, index, before, stepOut = tapStepOut) {
  const card = list[index];
  const here = cellOf(card);
  if (!here) return list;
  const others = list.filter((c, i) => i !== index);
  let to = null;
  const pile = stackCellFor(others, card);
  const close = pile && Math.abs(pile.col - here.col) <= CARD_COLS + TAP_GAP && Math.abs(pile.row - here.row) <= CARD_ROWS; // within a card of it (and the gap a tapped card steps out by)
  const oldKey = stackKey(before);
  const mates = others.some((c) => stackKey(c) === oldKey && c.px === here.col && c.py === here.row);
  if (close) to = pile;
  else if (card.tapped) {
    if (mates) to = nearbyFreeBlock(others, here, stepOut);
  } else if (mates) {
    // Untapped out of a stack of tapped cards with no untapped pile beside it: it appears on the OTHER side of the stack from where tapped cards step out (on the left, or below when they go up).
    // If the left is off the board but there is room on the right, the stack is scooched over to the right by that much and the card takes the place the stack was in.
    const opposite = stepOut === 'up' ? 'down' : 'left';
    to = nearbyFreeBlock(others, here, opposite);
    const leftOff = !validCell(here.col - CARD_COLS - TAP_GAP, here.row);
    if (opposite === 'left' && leftOff) {
      const shifted = { col: here.col + CARD_COLS + TAP_GAP, row: here.row };
      const stack = others.filter((c) => stackKey(c) === oldKey && c.px === here.col && c.py === here.row);
      const rest = others.filter((c) => !stack.includes(c));
      if (validCell(shifted.col, shifted.row) && !rest.some((c) => overlaps(shifted, { col: c.px, row: c.py }))) {
        const moved = new Set(stack.map((c) => c.uid));
        return list.map((c) => (moved.has(c.uid) ? { ...c, px: shifted.col } : c)); // the card itself stays on the cell the stack was on
      }
    }
  }
  if (!to || (to.col === here.col && to.row === here.row)) return list;
  const moved = { ...card, px: to.col, py: to.row };
  const coversALaterCard = list.slice(index + 1).some((c) => overlaps(to, { col: c.px, row: c.py }));
  return coversALaterCard ? [...list.filter((c, i) => i !== index), moved] : list.map((c, i) => (i === index ? moved : c));
}

// Where a tapped card steps out of its pile: 'right' (beside it, the first pile style) or 'up' (on top of it, a whole card higher, the horizontal pile style). A page sets it from the "Piles" choice
// (frontend/src/pile-style.js); it only decides where a card goes, never anything else.
let tapStepOut = 'right';
export function setTapStepOut(direction) { tapStepOut = direction === 'up' ? 'up' : 'right'; }
export const getTapStepOut = () => tapStepOut;

export function setTapped(game, uid, tapped) {
  const { zone, at } = locate(game, uid);
  if (zone !== 'battlefield') throw new Error('Only a card on the battlefield can be tapped.');
  const before = game.zones.battlefield[at];
  if (Boolean(before.tapped) === Boolean(tapped)) return game;
  const changed = game.zones.battlefield.map((card, index) => (index === at ? { ...card, tapped: Boolean(tapped) } : card));
  const settled = settleBoard({ ...game, zones: { ...game.zones, battlefield: changed } });
  return { ...settled, zones: { ...settled.zones, battlefield: regroupAfterTap(settled.zones.battlefield, at, before) } };
}

// Untaps the battlefield, except the cards marked "doesn't untap" (setNoUntap): the card data cannot tell which cards say so, so the
// player marks them. A marked card is still untapped by hand with setTapped. First, as in the untap step (rule 502.1), every card of
// yours that is phased out phases in (setPhased; Kevin, 2026-12-10, log entry 522), and then untaps with the rest.
export function untapAll(game) {
  if (game.zones.battlefield.some((card) => card.phased)) game = { ...game, zones: { ...game.zones, battlefield: game.zones.battlefield.map((card) => { if (!card.phased) return card; const { phased: _in, ...rest } = card; return rest; }) } };
  const untapped = game.zones.battlefield.filter((card) => card.tapped && !card.noUntap).map((card) => card.uid);
  if (!untapped.length) return game;
  // One card at a time, so each card finds the pile of UNTAPPED copies of its name (the others are still tapped, a different stack) and rejoins it if one is next to it.
  let settled = settleBoard(game);
  let list = settled.zones.battlefield;
  for (const uid of untapped) {
    const index = list.findIndex((card) => card.uid === uid);
    const before = list[index];
    list = list.map((card, i) => (i === index ? { ...card, tapped: false } : card));
    list = regroupAfterTap(list, index, before);
  }
  return { ...settled, zones: { ...settled.zones, battlefield: list } };
}
// How many cards the untap step would leave tapped (tapped and marked "doesn't untap").
export const heldTapped = (game) => game.zones.battlefield.filter((card) => card.tapped && card.noUntap).length;

export function adjustLife(game, delta) {
  if (!Number.isInteger(delta) || Math.abs(delta) > MAX_LIFE_STEP) throw new Error(`Change life by a whole number up to ${MAX_LIFE_STEP}.`);
  return { ...game, life: Math.min(MAX_LIFE, Math.max(-MAX_LIFE, game.life + delta)) };
}

// Your turn begins at a table: the turn number is set (the table's turn number, see shared/turn-order.mjs) and summoning sickness ends for
// every permanent (a reminder that ends when your own turn comes again). NOTHING ELSE is automatic (Kevin, 2026-11-06): a player draws their
// own card and untaps with the buttons, because some turns have exceptions (a player may not be allowed to draw or to untap). Returns the game.
export function beginTurn(game, turn = game.turn + 1) {
  if (!Number.isInteger(turn) || turn < 1 || turn > MAX_TURN) throw new Error('That is not a turn number.');
  const battlefield = withLiveEffects(game.zones.battlefield, turn).map((card) => { if (!('sick' in card)) return card; const { sick: _gone, ...rest } = card; return rest; }); // (effects until end of turn from an earlier turn end too)
  return dropOldDamage({ ...game, turn, zones: { ...game.zones, battlefield } }, turn); // (damage from an earlier turn is gone: shared/damage.mjs)
}
// A whole turn start for a game with no table to pass to (the solo table's "Next turn" button, pressed by the player): the turn begins, the
// untap step runs (cards marked "doesn't untap" stay tapped) and one card is drawn. Returns { game, drawn, short }.
export function startTurn(game, turn = game.turn + 1) {
  return draw(untapAll(beginTurn(game, turn)), 1);
}
export const nextTurn = (game) => startTurn(game, game.turn + 1);

// ---- counters, the modifier, notes, face-down and tokens ----
// The card on the battlefield with this uid, and where it is in that zone. Anything else is refused in words.
function onBattlefield(game, uid, what) {
  const { zone, at } = locate(game, uid);
  if (zone !== 'battlefield') throw new Error(`Only a card on the battlefield can have ${what}.`);
  return { card: game.zones.battlefield[at], at };
}
const putBattlefield = (game, at, card) => ({ ...game, zones: { ...game.zones, battlefield: game.zones.battlefield.map((existing, index) => (index === at ? card : existing)) } });
// A card with this field set, or without it when the value is empty (0, '', false, no counters): nothing is stored for "none".
function with_(card, key, value, empty) {
  const { [key]: _gone, ...rest } = card;
  return empty ? rest : { ...rest, [key]: value };
}
const wholeStep = (delta, what) => {
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > NUMBER_LIMIT) throw new Error(`Change ${what} by a whole number from 1 to ${NUMBER_LIMIT.toLocaleString('en-US')}, up or down.`);
};

// Adds (delta above 0) or removes (below 0) counters of one kind. Adding a +1/+1 counter to a card with -1/-1 counters removes
// -1/-1 counters first, and the other way round, as the real rules cancel them in pairs. A count stops at 0 and at MAX_COUNT.
export function changeCounter(game, uid, kind, delta) {
  if (!isCounterKind(kind)) throw new Error('That is not a kind of counter.');
  wholeStep(delta, 'a counter');
  const { card, at } = onBattlefield(game, uid, 'counters');
  const counts = { ...(card.ct ?? {}) };
  const rival = kind === 'p' ? 'm' : kind === 'm' ? 'p' : null;
  let amount = delta;
  if (rival && amount > 0 && counts[rival] > 0) {
    const cancelled = Math.min(amount, counts[rival]);
    counts[rival] -= cancelled;
    amount -= cancelled;
    if (!counts[rival]) delete counts[rival];
  }
  if (!(kind in counts) && amount > 0 && Object.keys(counts).length >= MAX_COUNTER_KINDS) throw new Error(`A card can hold at most ${MAX_COUNTER_KINDS} kinds of counter.`);
  counts[kind] = Math.min(MAX_COUNT, Math.max(0, (counts[kind] ?? 0) + amount));
  if (!counts[kind]) delete counts[kind];
  return putBattlefield(game, at, with_(card, 'ct', counts, Object.keys(counts).length === 0));
}

// The power and toughness modifier you set by hand (a pump spell, an equipment): part is 'power' or 'toughness'. It is not a counter.
export function changeModifier(game, uid, part, delta) {
  if (part !== 'power' && part !== 'toughness') throw new Error('The modifier is for power or toughness.');
  wholeStep(delta, 'the modifier');
  const { card, at } = onBattlefield(game, uid, 'a modifier');
  const key = part === 'power' ? 'mp' : 'mt';
  const next = Math.min(MAX_MODIFIER, Math.max(-MAX_MODIFIER, (card[key] ?? 0) + delta));
  return putBattlefield(game, at, with_(card, key, next, next === 0));
}

export function resetModifier(game, uid) {
  const { card, at } = onBattlefield(game, uid, 'a modifier');
  return putBattlefield(game, at, with_(with_(card, 'mp', 0, true), 'mt', 0, true));
}

// What the counters and the modifier add up to: { power, toughness } as changes to the printed values (+2 and +1 shows as +2/+1).
export function netChange(card) {
  const counters = card?.ct ?? {};
  const plusMinus = (counters.p ?? 0) - (counters.m ?? 0);
  let power = plusMinus;
  let toughness = plusMinus;
  for (const [key, [dp, dt]] of Object.entries(PT_COUNTERS)) { const n = Number.isInteger(counters[key]) ? counters[key] : 0; power += dp * n; toughness += dt * n; } // (+1/+0 and the like, 2026-12-04)
  const eo = card?.eo ?? null; // (an effect until end of turn: a page leaves out one from an earlier turn before it draws, shared/end-of-turn.mjs)
  return { power: (card?.mp ?? 0) + (eo?.p ?? 0) + power, toughness: (card?.mt ?? 0) + (eo?.t ?? 0) + toughness };
}

// "Until end of turn" (Kevin, 2026-12-08; shared/end-of-turn.mjs): change = { p?, t?: amounts to add, k?: a keyword key to give or take back, x?: a note } added to the card's effect
// for `turn` (the table's turn; on the solo table, the game's). An effect from an earlier turn is replaced.
export function changeEffect(game, uid, change, turn) {
  const { card, at } = onBattlefield(game, uid, 'an effect until end of turn');
  const next = addEffect(card.eo ?? null, change, turn);
  return putBattlefield(game, at, with_(card, 'eo', next, next === null));
}
// An effect from another player's page (the fx branch): it replaces the card's, when it is for this turn. A card that left the battlefield takes nothing.
export function setEffect(game, uid, effect, turn) {
  const at = game.zones.battlefield.findIndex((card) => card.uid === uid); // (a card that left, or was deleted, takes nothing)
  if (at < 0) return game;
  if (!Number.isInteger(effect?.n) || effect.n !== turn) return game; // (an entry for another turn is stale; one with only its turn ends the effect)
  const eo = readEffect(effect);
  const card = game.zones.battlefield[at];
  return putBattlefield(game, at, with_(card, 'eo', eo, eo === null));
}
export function clearEffect(game, uid) {
  const { card, at } = onBattlefield(game, uid, 'an effect until end of turn');
  return 'eo' in card ? putBattlefield(game, at, with_(card, 'eo', null, true)) : game;
}
// The Modify window's change on the picked cards (cards: [{ uid, name }]; change null ends their effects), with what to say: { game, message }.
export function effectOnCards(game, cards, change, turn) {
  const next = cards.reduce((each, card) => (change === null ? clearEffect(each, card.uid) : changeEffect(each, card.uid, change, turn)), game);
  const words = cards.length === 1 ? cards[0].name : `${cards.length} cards`;
  const eo = next.zones.battlefield.find((card) => card.uid === cards[0]?.uid)?.eo ?? null;
  return { game: next, message: change === null || !eo ? `Ended the effect on ${words}.` : `${words}: ${effectWords(eo).join(', ')} until end of turn.` };
}
// Every effect from an earlier turn taken off; the same game when there was none (the live table calls it when the table's turn passes).
export function endEffects(game, turn) {
  const battlefield = withLiveEffects(game.zones.battlefield, turn);
  return battlefield === game.zones.battlefield ? game : { ...game, zones: { ...game.zones, battlefield } };
}

// A short note on a card ('' takes it off). Invisible characters are removed, like in names.
// A note on a card: on the battlefield, and (Kevin, 2026-11-29) a tag on a card in a graveyard or in exile, such as "Exiled by Banisher Priest", so players remember why it is there. Every player sees
// it; it goes when the card moves to another zone (moveCard). An empty text takes it off.
export const NOTE_ZONES = ['battlefield', 'graveyard', 'exile'];
export function setNote(game, uid, text) {
  const note = scrubText(String(text ?? ''));
  if (note.length > MAX_NOTE) throw new Error(`A note is at most ${MAX_NOTE} characters.`);
  const { zone, at } = locate(game, uid);
  if (!NOTE_ZONES.includes(zone)) throw new Error('Only a card on the battlefield, in a graveyard or in exile can have a note.');
  const card = game.zones[zone][at];
  const next = with_(card, 'nt', note, note === '');
  if (next === card) return game;
  return { ...game, zones: { ...game.zones, [zone]: game.zones[zone].map((c, i) => (i === at ? next : c)) } };
}

// A card on the battlefield, or in the hand (2026-12-03 feedback: flip it in the hand, then play it face down; only you see a hand anyway).
export function setFaceDown(game, uid, down) {
  const inHand = game.zones.hand.findIndex((card) => card.uid === uid);
  if (inHand >= 0) {
    const card = game.zones.hand[inHand];
    const next = with_(card, 'faceDown', true, !down);
    return next === card ? game : { ...game, zones: { ...game.zones, hand: game.zones.hand.map((c, i) => (i === inHand ? next : c)) } };
  }
  const { card, at } = onBattlefield(game, uid, 'a face-down state');
  const next = with_(card, 'faceDown', true, !down);
  return putBattlefield(game, at, down ? next : with_(next, 'fk', null, true)); // (turned face up, it is no longer a face-down 2/2)
}

// ---- summoning sickness (a reminder, never a rule) and "doesn't untap" ----
// Hybrid: a creature that comes onto the battlefield is marked summoning sick unless the card itself has printed haste. The card data lists
// only a card's own printed keywords (Fervor, Lightning Greaves and Urabrask have no Haste there), and a token has no keywords at all,
// so haste from anywhere else is the player's to clear (one click). The mark ends by itself when the owner's next turn starts.
export const isCreatureCard = (card) => /\bCreature\b/.test(faceType(card).split(EM_DASH)[0]);
export const hasPrintedHaste = (card) => Array.isArray(card?.k) && card.k.includes('Haste');
export const entersSick = (card) => (card?.faceDown === true ? isFaceDownKind(card.fk) : isCreatureCard(card) && !hasPrintedHaste(card)); // (a face-down 2/2 is a creature; a card only hidden is not, and a mark would give it away)

export function setSick(game, uid, on) {
  const { card, at } = onBattlefield(game, uid, 'a summoning sickness mark');
  return putBattlefield(game, at, with_(card, 'sick', true, !on));
}
// Sets the mark by what the card is NOW, for a card that just arrived as its back face (a modal card played as its other side).
export function markSickByFace(game, uid) {
  const { card, at } = onBattlefield(game, uid, 'a summoning sickness mark');
  return putBattlefield(game, at, with_(card, 'sick', true, !entersSick(card)));
}
// Phasing (Kevin, 2026-12-10, log entry 522: "add phasing as an option"): a phased-out card stays on the battlefield, shown faded, and is
// treated as though it doesn't exist until it phases in, by hand or in your untap step (untapAll). Nothing else is automatic.
export function setPhased(game, uid, on) {
  const { card, at } = onBattlefield(game, uid, 'phasing');
  return putBattlefield(game, at, with_(card, 'phased', true, !on));
}
// A card the untap step skips (the player says so: Mana Vault, a creature under Claustrophobia).
export function setNoUntap(game, uid, on) {
  const { card, at } = onBattlefield(game, uid, 'a "does not untap" mark');
  return putBattlefield(game, at, with_(card, 'noUntap', true, !on));
}

// Turns a two-sided card over (the other face shows), or back (a second call). Only a card with a back face (b: 1) on the
// battlefield; it goes back to its front when it leaves the battlefield, like a counter is lost.
export function turnOver(game, uid) {
  const { card, at } = onBattlefield(game, uid, 'a turned-over face');
  if (card.b !== 1) throw new Error(`${card.n} has no back face to turn over.`);
  return putBattlefield(game, at, with_(card, 'turned', true, card.turned === true));
}

// Rotate 90 degrees (2026-11-26 feedback): a quarter turn clockwise, apart from tapping (a battlefield card read sideways, or turned to show who controls it).
// rt is 1, 2 or 3 quarter turns; a fourth turn takes it off. Cleared when the card leaves the battlefield.
export function rotateCard(game, uid) {
  const { card, at } = onBattlefield(game, uid, 'a rotation');
  const next = ((card.rt ?? 0) + 1) % 4;
  const { rt, ...rest } = card;
  return putBattlefield(game, at, next ? { ...rest, rt: next } : rest);
}

// Makes a token on the battlefield. spec: { n: name, i: the Scryfall id of the token (its picture), tt: its type line, pt: 'P/T'
// (optional), cl: colors such as 'RG' (optional) }. Returns { game, uid }. A token is a card with tok: true; its type line is its t.
export function createToken(game, spec, { near = null } = {}) { // near: the cell to put it at, where the menu was opened (2026-12-04 feedback), else the usual place
  const text = (value, what) => {
    const clean = scrubText(String(value ?? ''));
    if (clean.length === 0 || clean.length > MAX_TOKEN_TEXT) throw new Error(`A token's ${what} is 1 to ${MAX_TOKEN_TEXT} characters.`);
    return clean;
  };
  const n = text(spec?.n, 'name');
  const t = text(spec?.tt, 'type line');
  if (typeof spec?.i !== 'string' || !SCRYFALL_ID.test(spec.i)) throw new Error('A token needs the Scryfall id of its picture.');
  if (spec.pt !== undefined && !(typeof spec.pt === 'string' && TOKEN_POWER_TOUGHNESS.test(spec.pt))) throw new Error('A token\'s power and toughness look like 2/2.');
  if (spec.cl !== undefined && !(typeof spec.cl === 'string' && TOKEN_COLORS.test(spec.cl))) throw new Error('A token\'s colors are letters from WUBRG.');
  if (game.zones.battlefield.length >= MAX_ZONE_CARDS) throw new Error(`The battlefield holds at most ${MAX_ZONE_CARDS} cards.`);
  const uid = `c${game.nextUid}`;
  const dayNight = isDayNightToken({ tok: true, n, t }); // (the Day/Night token: named for both faces, with a back face to turn to Night; shared/day-night.mjs)
  const undercity = !dayNight && isUndercityToken({ tok: true, n }); // (the Undercity token: its back is The Initiative, shared/trackers.mjs, log entry 491)
  const token = { uid, i: spec.i, n: dayNight ? DAY_NIGHT_NAME : undercity ? UNDERCITY_TOKEN : n, t, m: '', k: [], tok: true, ...(dayNight || undercity ? { b: 1 } : {}), ...(spec.pt ? { pt: spec.pt } : {}), ...(spec.cl ? { cl: spec.cl } : {}), ...(entersSick({ t, k: [] }) ? { sick: true } : {}), tapped: false, turnEntered: game.turn };
  return { game: { ...game, zones: { ...game.zones, battlefield: [...game.zones.battlefield, withCell(game, token, (near ? snapToStack(game.zones.battlefield, token, near) : null), { center: true })] }, nextUid: game.nextUid + 1 }, uid };
}

// A notepad (List 9, 2026-12-05, log entry 411: "Create Notepad, like Create token or emblem: a note on the battlefield with any text, for everyone to see"). It is a token with no
// picture: NOTEPAD_ID stands in for a Scryfall id (no card has it, so nothing is looked up or loaded), its type line is "Note" and its text is its name, up to 200 characters, the
// longest name the database takes, so the database rules need no change. It moves, taps, is picked and deleted like any token, and like a token it is gone if it leaves the battlefield.
export const NOTEPAD_ID = '00000000-0000-0000-0000-000000000000';
export const NOTEPAD_TYPE = 'Note';
export const MAX_NOTEPAD_TEXT = 200;
export const isNotepad = (card) => card?.tok === true && card.i === NOTEPAD_ID;
// A note's shape and text size (Kevin, 2026-12-05, log entry 419: "Card, half a card height, quarter of a card height. font size change OK by user too"). They are kept in its type line,
// which the database already stores for a token (tt, up to 60 characters), so the rules need no change: "Note" is a card-sized note with the middle size, "Note half 4" half a card high
// with size 4. Sizes run 1 (small) to 5 (large).
export const NOTE_SHAPES = ['card', 'half', 'quarter'];
export const NOTE_SIZES = 5;
export const NOTE_SIZE_DEFAULT = 3;
export function noteLook(card) {
  const found = /^Note(?: (half|quarter))?(?: ([1-5]))?$/.exec(String(card?.t ?? ''));
  return { shape: found?.[1] ?? 'card', size: found?.[2] ? Number(found[2]) : NOTE_SIZE_DEFAULT };
}
export function noteType({ shape = 'card', size = NOTE_SIZE_DEFAULT } = {}) {
  const kept = NOTE_SHAPES.includes(shape) ? shape : 'card';
  const sized = Number.isInteger(size) && size >= 1 && size <= NOTE_SIZES ? size : NOTE_SIZE_DEFAULT;
  return [NOTEPAD_TYPE, kept === 'card' ? null : kept, sized === NOTE_SIZE_DEFAULT ? null : String(sized)].filter(Boolean).join(' ');
}
function notepadText(text) {
  const clean = scrubText(String(text ?? ''));
  if (clean.length === 0) throw new Error('Type the note first.');
  if (clean.length > MAX_NOTEPAD_TEXT) throw new Error(`A note is at most ${MAX_NOTEPAD_TEXT} characters.`);
  return clean;
}
export function createNotepad(game, text, { near = null, look = null } = {}) {
  const n = notepadText(text);
  if (game.zones.battlefield.length >= MAX_ZONE_CARDS) throw new Error(`The battlefield holds at most ${MAX_ZONE_CARDS} cards.`);
  const uid = `c${game.nextUid}`;
  const pad = { uid, i: NOTEPAD_ID, n, t: noteType(look ?? {}), m: '', k: [], tok: true, tapped: false, turnEntered: game.turn };
  return { game: { ...game, zones: { ...game.zones, battlefield: [...game.zones.battlefield, withCell(game, pad, (near ? snapToStack(game.zones.battlefield, pad, near) : null), { center: true })] }, nextUid: game.nextUid + 1 }, uid };
}
// New words for a notepad on the battlefield, and its shape and size when given (log entry 419).
export function editNotepad(game, uid, text, look = null) {
  const at = game.zones.battlefield.findIndex((card) => card.uid === uid);
  if (at < 0 || !isNotepad(game.zones.battlefield[at])) throw new Error('That is not a note on the battlefield.');
  const card = game.zones.battlefield[at];
  return putBattlefield(game, at, { ...card, n: notepadText(text), ...(look ? { t: noteType({ ...noteLook(card), ...look }) } : {}) });
}

// A card added from the card list onto the battlefield (2026-11-26 feedback, "Add a card"): a REAL card, not a token (it is stored, moved and seen like any card of the deck, and does not vanish
// when it leaves the battlefield). saved: { i, n } from the card list; lookup(saved) gives its type, cost, keywords and faces as for makeGame. Returns { game, uid }.
export function addCard(game, saved, lookup = () => null, { near = null } = {}) { // near: the cell where the menu was opened, like a token (Kevin, 2026-12-09, log entry 510)
  if (typeof saved?.i !== 'string' || !SCRYFALL_ID.test(saved.i)) throw new Error('A card needs its Scryfall id.');
  const n = scrubText(String(saved.n ?? ''));
  if (!n) throw new Error('A card needs its name.');
  if (game.zones.battlefield.length >= MAX_ZONE_CARDS) throw new Error(`The battlefield holds at most ${MAX_ZONE_CARDS} cards.`);
  const known = lookup(saved) ?? {};
  const t = known.t ?? ''; const k = known.k ?? [];
  const uid = `c${game.nextUid}`;
  const card = { uid, i: saved.i, ...(typeof saved.p === 'string' && SCRYFALL_ID.test(saved.p) && saved.p !== saved.i ? { p: saved.p } : {}), n, t, m: known.m ?? '', k, ...(Number.isInteger(known.lo) ? { lo: known.lo } : {}), ...(known.b === 1 ? { b: 1, ...(known.md === 1 ? { md: 1 } : {}) } : {}), ...(entersSick({ t, k }) ? { sick: true } : {}), tapped: false, turnEntered: game.turn }; // (p: the art picked in Add a card, log entry 509)
  return { game: { ...game, zones: { ...game.zones, battlefield: [...game.zones.battlefield, withCell(game, card, (near ? snapToStack(game.zones.battlefield, card, near) : null), { center: true })] }, nextUid: game.nextUid + 1 }, uid };
}

// An emblem (Kevin, 2026-11-19): a marker in the command zone that stays for the rest of the game, made from the emblem list (shared/card-tokens.mjs). It is a card-shaped entry with emb: true, a type line that starts with "Emblem" and the
// Scryfall id of its picture; it cannot be moved to another zone and is only taken away with removeEmblem. Returns { game, uid }.
export const isEmblem = (card) => card?.emb === true;
export const MAX_EMBLEMS = 99;
export const emblemCount = (card) => (Number.isInteger(card?.ec) && card.ec > 1 ? card.ec : 1); // how many of this emblem there are (ec is stored only above 1)
export function createEmblem(game, spec) {
  const text = (value, what) => {
    const clean = scrubText(String(value ?? ''));
    if (clean.length === 0 || clean.length > MAX_TOKEN_TEXT) throw new Error(`An emblem's ${what} is 1 to ${MAX_TOKEN_TEXT} characters.`);
    return clean;
  };
  const n = text(spec?.n, 'name');
  const t = text(spec?.tt, 'type line');
  if (!t.startsWith('Emblem')) throw new Error('The type line of an emblem starts with Emblem.');
  if (typeof spec?.i !== 'string' || !SCRYFALL_ID.test(spec.i)) throw new Error('An emblem needs the Scryfall id of its picture.');
  const same = game.zones.command.find((card) => card.emb === true && card.n === n); // a second emblem of the same name is not a second card: it counts up (ec) on the one there (Kevin, 2026-11-19)
  if (same) {
    const count = emblemCount(same);
    if (count >= MAX_EMBLEMS) throw new Error(`You can have at most ${MAX_EMBLEMS} of one emblem.`);
    return { game: { ...game, zones: { ...game.zones, command: game.zones.command.map((card) => (card.uid === same.uid ? { ...card, ec: count + 1 } : card)) } }, uid: same.uid };
  }
  if (game.zones.command.length >= MAX_ZONE_CARDS) throw new Error(`The command zone holds at most ${MAX_ZONE_CARDS} cards.`);
  const uid = `c${game.nextUid}`;
  const emblem = { uid, i: spec.i, n, t, m: '', k: [], emb: true, tapped: false, turnEntered: null };
  return { game: { ...game, zones: { ...game.zones, command: [...game.zones.command, emblem] }, nextUid: game.nextUid + 1 }, uid };
}
// Takes an emblem away (it is the only way an emblem leaves): one of them when there are several, or all of them with { all: true }. Throws for a card that is not an emblem in the command zone.
export function removeEmblem(game, uid, { all = false } = {}) {
  const found = game.zones.command.find((card) => card.uid === uid);
  if (!found || found.emb !== true) throw new Error('That is not an emblem.');
  if (!all && emblemCount(found) > 1) {
    const count = emblemCount(found) - 1;
    return { ...game, zones: { ...game.zones, command: game.zones.command.map((card) => { if (card.uid !== uid) return card; const { ec, ...rest } = card; return count > 1 ? { ...rest, ec: count } : rest; }) } };
  }
  return { ...game, zones: { ...game.zones, command: game.zones.command.filter((card) => card.uid !== uid) } };
}

// A copy of a permanent on the battlefield, as a token (what it looks like and is called; no counters, no modifier). Returns { game, uid }.
// A copy copies only the face that shows: its name and type line are that face's (a whole "Front // Back" type line is over the 60
// characters a stored token may have for 93 cards), and a copy of a turned-over card shows the back picture. printed: the card's printed
// power and toughness as text ("3/2"), which the page knows from the card list; a token keeps its own, and values that cannot be
// stored on a token (3.5/3.5, */*) are left out, so the copy simply shows no numbers.
export function copyAsToken(game, uid, { printed = null, near = null } = {}) {
  const { card } = onBattlefield(game, uid, 'a copy');
  if (game.zones.battlefield.length >= MAX_ZONE_CARDS) throw new Error(`The battlefield holds at most ${MAX_ZONE_CARDS} cards.`);
  // A token carries its own type line (it is not in the card list). A card whose type is unknown (the list did not load, or does not have it)
  // would make a token with an empty one, which readers drop and the database rules refuse, and a refused zone write stops ALL saves.
  if (faceType(card).trim() === '') throw new Error(`${faceName(card)} cannot be copied: its type is not known (the card list did not load, or does not have this card).`);
  const copyUid = `c${game.nextUid}`;
  const stats = card.tok ? card.pt : (typeof printed === 'string' && TOKEN_POWER_TOUGHNESS.test(printed) ? printed : null);
  const back = card.turned === true && !card.tok; // a token copy of a turned card; a token that already is one keeps its own mark below
  const copy = { uid: copyUid, i: card.i, ...(card.p ? { p: card.p } : {}), n: faceName(card), t: faceType(card), m: back ? '' : card.m, k: card.k, tok: true, ...(stats ? { pt: stats } : {}), ...(card.cl ? { cl: card.cl } : {}), ...(card.turned === true ? { turned: true } : {}), tapped: false, turnEntered: game.turn };
  if (entersSick(copy)) copy.sick = true; // a copy is a new permanent: a creature without printed haste comes in sick
  return { game: { ...game, zones: { ...game.zones, battlefield: [...game.zones.battlefield, withCell(game, copy, (near ? snapToStack(game.zones.battlefield, copy, near) : null), { center: true })] }, nextUid: game.nextUid + 1 }, uid: copyUid };
}

// An exact copy (Kevin, 2026-12-02, "Create copy > Exact copy"): a token with EVERYTHING the card has (counters, the modifier, a note, tapped,
// face down, turned over, rotated, foil), placed in the next free cell. Its type line and name must fit a stored token, so a longer one uses the face that shows.
export function exactCopy(game, uid, { printed = null, near = null } = {}) {
  const { card } = onBattlefield(game, uid, 'a copy');
  if (game.zones.battlefield.length >= MAX_ZONE_CARDS) throw new Error(`The battlefield holds at most ${MAX_ZONE_CARDS} cards.`);
  const t = card.t.length <= MAX_TOKEN_TEXT ? card.t : faceType(card);
  if (t.trim() === '') throw new Error(`${faceName(card)} cannot be copied: its type is not known.`);
  const n = card.n.length <= MAX_TOKEN_TEXT ? card.n : faceName(card);
  const stats = card.tok ? card.pt : (typeof printed === 'string' && TOKEN_POWER_TOUGHNESS.test(printed) ? printed : null);
  const { px, py, pt, ...rest } = card;
  const copyUid = `c${game.nextUid}`;
  const copy = { ...rest, uid: copyUid, n, t, tok: true, ...(stats ? { pt: stats } : {}), ...(card.ct ? { ct: { ...card.ct } } : {}) };
  return { game: { ...game, zones: { ...game.zones, battlefield: [...game.zones.battlefield, withCell(game, copy, (near ? snapToStack(game.zones.battlefield, copy, near) : null), { center: true })] }, nextUid: game.nextUid + 1 }, uid: copyUid };
}

// Delete (Kevin, 2026-12-02): tokens, copies, emblems and cards added from the card list can be deleted; the cards of your own deck cannot.
// A card of the deck has a uid below deckEnd, the game's nextUid right after makeGame (it numbers the deck first; the page keeps it, it is not stored); with no deckEnd known, only tokens and emblems can go.
const uidNumber = (card) => Number(String(card?.uid ?? '').slice(1));
export const canDelete = (card, deckEnd = null) => Boolean(card) && (card.tok === true || card.emb === true || (Number.isInteger(deckEnd) && uidNumber(card) >= deckEnd));
export function deleteCard(game, uid, deckEnd = null) {
  const { zone, at } = locate(game, uid);
  const card = game.zones[zone][at];
  if (!canDelete(card, deckEnd)) throw new Error(`${card.n} is from your deck, so it can't be deleted.`);
  return { ...game, zones: { ...game.zones, [zone]: game.zones[zone].filter((other) => other.uid !== uid) } };
}

// Counters on the player: poison, energy and experience (0 to MAX_COUNT), and commander damage taken from the commander of seat 1 to 4.
// Only counts above 0 are stored (game.pc and game.cd).
const bumped = (table, key, delta, what) => {
  wholeStep(delta, what);
  const next = { ...(table ?? {}) };
  next[key] = Math.min(PLAYER_FLAGS.includes(key) ? 1 : MAX_COUNT, Math.max(0, (next[key] ?? 0) + delta)); // a mark is on (1) or off (0)
  if (!next[key]) delete next[key];
  return next;
};
export function changePlayerCounter(game, kind, delta) {
  if (!PLAYER_COUNTERS.includes(kind)) throw new Error('That is not a counter a player can have.');
  const pc = bumped(game.pc, kind, delta, 'a counter');
  const { pc: _old, ...rest } = game;
  return Object.keys(pc).length ? { ...rest, pc } : rest;
}
// The commander tax: how many times each commander has been cast from the command zone (game.tax, by the commander's uid, only counts above 0). Each cast makes the next one cost 2 more.
// A game from the live table has no cmd (it is not stored there yet), so the commanders are then the cards in the command zone now.
// Only the deck's commanders go in the command zone (List 9, Kevin's decision of 2026-12-04, log entry 389; entry 402): a commander and its partner or Background, each in a slot of its own,
// so a slot never holds two cards. Emblems are made there and stay. A card refused gets this reason.
export const NOT_A_COMMANDER = 'Only your commanders go in the command zone.';
export const NOT_A_COMMANDER_TOAST = { text: 'Not a commander', tone: 'refuse' }; // (the short note shown on the refused card)
export const mayEnterCommand = (game, card) => card?.emb === true || commanderUids(game).includes(card?.uid);
// A live game read back after a refresh knows its commanders only from the command zone and the tax (shared/game-sync.mjs joinGame), so a commander that is out with no cast
// counted would be forgotten, and could not go back. dealt: the same deck dealt again (makeGame): its commanders have the same card numbers. They are used when each is still
// in the game as the same card; otherwise the game is returned as it was.
export function withDeckCommanders(game, dealt) {
  const uids = Array.isArray(dealt?.cmd) ? dealt.cmd : [];
  const cardOf = (zonesOf, uid) => ZONES.flatMap((zone) => zonesOf.zones[zone]).find((card) => card.uid === uid);
  if (!uids.length || !uids.every((uid) => cardOf(game, uid) && cardOf(game, uid).i === cardOf(dealt, uid)?.i)) return game;
  return { ...game, cmd: [...uids] };
}
export const commanderUids = (game) => (Array.isArray(game.cmd) ? game.cmd : (game.zones?.command ?? []).filter((card) => card.emb !== true).map((card) => card.uid)); // (an emblem is never a commander: in a game with no commander it took a commander slot with a tax pill, found 2026-12-09, log entry 491)
export const MAX_CASTS = 99; // (the live table stores at most 99 casts per commander: shared/game-sync.mjs cleanTax and the database rules)
export function changeTax(game, uid, delta) {
  if (!commanderUids(game).includes(uid)) throw new Error('That card is not one of your commanders.');
  const before = game.tax?.[uid] ?? 0;
  if (Math.min(MAX_CASTS, Math.max(0, before + delta)) === before) { wholeStep(delta, 'a cast count'); return game; } // (no change, the same game: nothing to save, undo or write in the history)
  const tax = bumped(game.tax, uid, delta, 'a cast count');
  if (tax[uid] > MAX_CASTS) tax[uid] = MAX_CASTS;
  const { tax: _old, ...rest } = game;
  return Object.keys(tax).length ? { ...rest, tax } : rest;
}
export function changeCommanderDamage(game, seat, delta) {
  if (!COMMANDER_SEATS.includes(seat)) throw new Error('Commander damage comes from a seat from 1 to 4.');
  const cd = bumped(game.cd, seat, delta, 'commander damage');
  const { cd: _old, ...rest } = game;
  return Object.keys(cd).length ? { ...rest, cd } : rest;
}

// ---- looking ----
// The battlefield in its two rows, each in the order the cards came: lands, and everything else.
export function battlefieldRows(game) {
  const lands = [];
  const other = [];
  for (const card of game.zones.battlefield) (isLandCard(card) ? lands : other).push(card);
  return { lands, other };
}

// ---- the battlefield grid (shared/board-grid.mjs, docs/layout.md) ----
// Gives every card on the battlefield the cell it is drawn in: a card keeps a good cell, and one with none (an older game) gets the first free block for its
// kind. Returns the same game object when nothing had to change, so a page does not save a game it did not alter.
export function settleBoard(game) {
  const cells = placeAll(game.zones.battlefield, isLandCard);
  let changed = false;
  const battlefield = game.zones.battlefield.map((card) => {
    const cell = cells.get(card.uid);
    if (cellOf(card) || (card.px === cell.col && card.py === cell.row)) return card; // (a stored cell beyond the edge of the grid in force is kept: it is drawn at the edge, board-grid.mjs cellOf)
    changed = true;
    return { ...card, px: cell.col, py: cell.row };
  });
  return changed ? { ...game, zones: { ...game.zones, battlefield } } : game;
}

// Puts a card on the battlefield with its top-left corner on a cell. Other cards may be there: they overlap. A card later in the battlefield list is drawn on top, so the placed card
// goes to the end of the list only when it now covers a card that comes after it (it must be above that card); otherwise it keeps its place in the list, which makes the common case, a
// card moved to free space, one small write instead of a rewrite of the whole battlefield. Returns { game, swapped } where swapped is always null (cards no longer swap places; the
// field stays so callers need no change). A card dropped on the cell it is already on is not changed.
export function placeCard(game, uid, col, row) {
  if (!validCell(col, row)) throw new Error('That is not a space on the battlefield.');
  const settled = settleBoard(game);
  const { card } = onBattlefield(settled, uid, 'a place on the grid');
  const here = cellOf(card);
  if (here.col === col && here.row === row) return { game: settled, swapped: null };
  const list = settled.zones.battlefield;
  const index = list.findIndex((c) => c.uid === uid);
  const at = snapToStack(list, card, { col, row }, undefined, here); // dropped close to a pile it could join (not the pile it is leaving): it joins it
  const moved = { ...card, px: at.col, py: at.row };
  const coversALaterCard = list.slice(index + 1).some((c) => overlaps(at, { col: c.px, row: c.py }));
  const battlefield = coversALaterCard ? [...list.filter((c) => c.uid !== uid), moved] : list.map((c) => (c.uid === uid ? moved : c));
  return { game: { ...settled, zones: { ...settled.zones, battlefield } }, swapped: null };
}

// Moves a whole pile: every card on the cell of this card with the same name and state (shared/stacks.mjs) goes to the new cell together, in the order they were (the top card stays the top
// card). Like placeCard it snaps onto a pile of the same kind that is close (not the pile it is leaving), and the cards go to the end of the list (drawn on top) only if they land on a card
// that comes after them. A card with no pile mates is a pile of one, so this then moves just that card. Returns { game, moved } where moved is how many cards moved.
export function placeStack(game, uid, col, row) {
  if (!validCell(col, row)) throw new Error('That is not a space on the battlefield.');
  const settled = settleBoard(game);
  const { card } = onBattlefield(settled, uid, 'a place on the grid');
  const here = cellOf(card);
  const key = stackKey(card);
  const list = settled.zones.battlefield;
  const group = list.filter((c) => c.px === here.col && c.py === here.row && stackKey(c) === key);
  if (here.col === col && here.row === row) return { game: settled, moved: group.length };
  const members = new Set(group.map((c) => c.uid));
  const at = snapToStack(list, card, { col, row }, undefined, here); // the pile it is leaving does not pull it back, and its other cards are on that cell
  const firstIndex = list.findIndex((c) => members.has(c.uid));
  const coversALaterCard = list.some((c, i) => i > firstIndex && !members.has(c.uid) && overlaps(at, { col: c.px, row: c.py }));
  const movedCards = group.map((c) => ({ ...c, px: at.col, py: at.row }));
  const battlefield = coversALaterCard ? [...list.filter((c) => !members.has(c.uid)), ...movedCards] : list.map((c) => (members.has(c.uid) ? movedCards.find((m) => m.uid === c.uid) : c));
  return { game: { ...settled, zones: { ...settled.zones, battlefield } }, moved: group.length };
}

// Moves a group of cards together (Kevin, 2026-11-14: the cards picked up by dragging a rectangle over the battlefield move as one): the card `anchorUid` goes to (col, row) and every card of the group
// moves by the same number of cells, so they keep their places relative to each other. The move is cut short, for the whole group, where the first card of it would leave the board (a tapped card needs
// the room of its landscape shape): the group never changes shape. A card that shares a cell with a card of the group and has the same stack key (shared/stacks.mjs) is part of the group, so a pile
// picked by its top card moves whole. The cards go to the end of the list (drawn on top) only if they land on a card that is not in the group and comes after them. Returns { game, moved } where moved is
// how many cards moved (0 when nothing changed). Cards that are not on the battlefield are ignored; the anchor must be on it.
export function placeGroup(game, uids, anchorUid, col, row) {
  if (!validCell(col, row)) throw new Error('That is not a space on the battlefield.');
  const settled = settleBoard(game);
  const { card: anchor } = onBattlefield(settled, anchorUid, 'a place on the grid');
  const list = settled.zones.battlefield;
  const picked = new Set((Array.isArray(uids) ? uids : []).concat(anchorUid));
  const chosen = list.filter((c) => picked.has(c.uid));
  const members = new Set(chosen.map((c) => c.uid));
  for (const c of list) if (!members.has(c.uid) && chosen.some((m) => m.px === c.px && m.py === c.py && stackKey(m) === stackKey(c))) members.add(c.uid); // the rest of a pile
  const group = list.filter((c) => members.has(c.uid));
  const here = cellOf(anchor);
  const limit = (c) => (c.tapped ? BOARD_COLS - CARD_ROWS : MAX_COL);
  const wantCols = col - here.col; const wantRows = row - here.row;
  const dCol = Math.min(Math.max(wantCols, Math.max(...group.map((c) => -c.px))), Math.min(...group.map((c) => Math.max(0, limit(c) - c.px)))); // (a tapped card already past its limit cannot go further right, but must not pull the group left past column 0)
  const dRow = Math.min(Math.max(wantRows, Math.max(...group.map((c) => -c.py))), Math.min(...group.map((c) => MAX_ROW - c.py)));
  if (dCol === 0 && dRow === 0) return { game: settled, moved: 0 };
  const movedCards = group.map((c) => ({ ...c, px: c.px + dCol, py: c.py + dRow }));
  const firstIndex = list.findIndex((c) => members.has(c.uid));
  const coversALaterCard = list.some((c, i) => i > firstIndex && !members.has(c.uid) && movedCards.some((m) => overlaps({ col: m.px, row: m.py }, { col: c.px, row: c.py })));
  const battlefield = coversALaterCard ? [...list.filter((c) => !members.has(c.uid)), ...movedCards] : list.map((c) => (members.has(c.uid) ? movedCards.find((m) => m.uid === c.uid) : c));
  return { game: { ...settled, zones: { ...settled.zones, battlefield } }, moved: group.length };
}

// G (List 9, 2026-12-05; their words: "groups them all together, not as a "pile" necessarily but in the same spot", and Kevin: "all the cards should be on top of each
// other", option A, log entry 415): every picked card of the battlefield goes to the cell of `startUid` (the picked card under the pointer) or else of the first picked card in reading
// order (top to bottom by rows of cards, then left to right), exactly over one another. They are put last in the list, in reading order with the start card last, so it is drawn on top.
// Entries 407 to 414 put them side by side in a row instead. Fewer than two picked cards on the battlefield change nothing. Returns a NEW game.
// settle (log entry 412): put every card on the board first; not on the Shared view's table, whose cells are not the board's.
export function gatherCards(game, uids, startUid = null, { settle = true } = {}) {
  const settled = settle ? settleBoard(game) : game;
  const list = settled.zones.battlefield;
  const cellOf = settle ? boardCellOf : (card) => (Number.isInteger(card?.px) && Number.isInteger(card?.py) ? { col: card.px, row: card.py } : null); // (the shared table's cells as stored, not kept on the board)
  const wanted = new Set(Array.isArray(uids) ? uids : []);
  const band = (card) => Math.round(card.py / CARD_ROWS);
  const picked = list.filter((card) => wanted.has(card.uid)).sort((a, b) => band(a) - band(b) || a.px - b.px || a.py - b.py);
  if (picked.length < 2) return settled;
  const top = picked.find((card) => card.uid === startUid) ?? picked[0];
  const start = cellOf(top);
  if (!start) return settled;
  const moved = [...picked.filter((card) => card !== top), top].map((card) => (card.px === start.col && card.py === start.row ? card : { ...card, px: start.col, py: start.row }));
  return { ...settled, zones: { ...settled.zones, battlefield: [...list.filter((card) => !wanted.has(card.uid)), ...moved] } };
}

// Tidies the battlefield: every card placed again, lands from the bottom-left and the rest from the top-left, cards of the same name side by side.
export function arrangeBoard(game) {
  const cells = arrangeAll(game.zones.battlefield, isLandCard, stackKey); // cards of one stack stay together
  const battlefield = game.zones.battlefield.map((card) => { const cell = cells.get(card.uid); return card.px === cell.col && card.py === cell.row ? card : { ...card, px: cell.col, py: cell.row }; });
  return { ...game, zones: { ...game.zones, battlefield } };
}

// Where each card on the battlefield is drawn: a Map from uid to { col, row } (shared/board-grid.mjs placeAll).
export const boardCells = (game) => placeAll(game.zones.battlefield, isLandCard);

// Moves every card of one zone to another (the whole graveyard back to the hand, the whole library to the graveyard), keeping their order: the card that was first in the zone goes first (the top of
// a library it is put on, the first card of a pile it lands in). `position` is 'top' or 'bottom' for a library. A token that leaves the battlefield stops existing, like with any move. Returns a NEW game.
export function moveAll(game, from, to, { position } = {}) {
  if (!ZONES.includes(from) || !ZONES.includes(to)) throw new Error('There is no such zone.');
  if (from === to) return game;
  const uids = game.zones[from].map((card) => card.uid);
  // put on TOP one by one means the last one ends up on top, so go through them backwards to keep the first one first
  const order = (position ?? DEFAULT_POSITION[to]) === 'top' ? [...uids].reverse() : uids;
  return order.reduce((next, uid) => moveCard(next, uid, to, position ? { position } : {}), game);
}

export const zoneCounts = (game) => Object.fromEntries(ZONES.map((zone) => [zone, game.zones[zone].length]));

// Is this game consistent? Every card is in exactly one zone, uids are unique, every card has the fields a card needs,
// only battlefield cards are tapped or have an entry turn. Returns a list of problems; empty means fine. Used by the
// tests, and by the live game later to refuse a damaged state.
export function checkGame(game) {
  const problems = [];
  if (!game || typeof game !== 'object' || !game.zones) return ['not a game'];
  const seen = new Set();
  for (const zone of ZONES) {
    if (!Array.isArray(game.zones[zone])) { problems.push(`zone ${zone} is not a list`); continue; }
    for (const card of game.zones[zone]) {
      if (!card || typeof card.uid !== 'string' || typeof card.i !== 'string' || typeof card.n !== 'string') { problems.push(`a card in ${zone} is missing a field`); continue; }
      if (seen.has(card.uid)) problems.push(`card ${card.uid} is in two places`);
      seen.add(card.uid);
      if ('p' in card && !(typeof card.p === 'string' && SCRYFALL_ID.test(card.p))) problems.push(`card ${card.uid} has a printing that is not an id`);
      if (zone !== 'battlefield' && (card.tapped || card.turnEntered !== null)) problems.push(`card ${card.uid} is tapped or has an entry turn outside the battlefield`);
      if (zone === 'battlefield' && !Number.isInteger(card.turnEntered)) problems.push(`battlefield card ${card.uid} has no entry turn`);
      if (zone === 'battlefield' && ('px' in card || 'py' in card) && !validCell(card.px, card.py)) problems.push(`battlefield card ${card.uid} has a cell that is not on the grid`);
      if ('xd' in card && !(card.xd === true && zone === 'exile')) problems.push(`card ${card.uid} has a damaged exiled-face-down mark`);
      if (zone !== 'battlefield') {
        for (const key of [...BATTLEFIELD_STATE, 'tok', 'pt', 'cl']) if (key in card && !(key === 'nt' && NOTE_ZONES.includes(zone)) && !(key === 'faceDown' && zone === 'hand')) problems.push(`card ${card.uid} has ${key} outside the battlefield`);
      }
      if ('ct' in card) {
        const counts = card.ct;
        const keys = counts && typeof counts === 'object' && !Array.isArray(counts) ? Object.keys(counts) : null;
        if (!keys || keys.length === 0) problems.push(`card ${card.uid} has an empty or damaged counters field`);
        else {
          if (keys.length > MAX_COUNTER_KINDS) problems.push(`card ${card.uid} has more than ${MAX_COUNTER_KINDS} kinds of counter`);
          for (const key of keys) if (!isCounterKind(key) || !Number.isInteger(counts[key]) || counts[key] < 1 || counts[key] > MAX_COUNT) problems.push(`card ${card.uid} has a damaged ${key} counter`);
          if (counts.p && counts.m) problems.push(`card ${card.uid} has both +1/+1 and -1/-1 counters`);
        }
      }
      for (const key of ['mp', 'mt']) {
        if (key in card && !(Number.isInteger(card[key]) && card[key] !== 0 && Math.abs(card[key]) <= MAX_MODIFIER)) problems.push(`card ${card.uid} has a damaged ${key}`);
      }
      if ('eo' in card && (readEffect(card.eo) === null || !Array.isArray(card.eo.k ?? []))) problems.push(`card ${card.uid} has a damaged effect until end of turn`);
      if ('nt' in card && !(typeof card.nt === 'string' && card.nt.length > 0 && card.nt.length <= MAX_NOTE)) problems.push(`card ${card.uid} has a damaged note`);
      if ('faceDown' in card && card.faceDown !== true) problems.push(`card ${card.uid} has a damaged face-down mark`);
      if ('fk' in card && !(isFaceDownKind(card.fk) && card.faceDown === true)) problems.push(`card ${card.uid} has a damaged face-down kind`);
      if ('b' in card && card.b !== 1) problems.push(`card ${card.uid} has a damaged back-face mark`);
      if ('lo' in card && !(Number.isInteger(card.lo) && card.lo >= 0 && card.lo <= 99)) problems.push(`card ${card.uid} has a damaged printed loyalty`);
      if ('sick' in card && card.sick !== true) problems.push(`card ${card.uid} has a damaged summoning sickness mark`);
      if ('noUntap' in card && card.noUntap !== true) problems.push(`card ${card.uid} has a damaged "doesn't untap" mark`);
      if ('phased' in card && card.phased !== true) problems.push(`card ${card.uid} has a damaged phased-out mark`);
      if ('md' in card && !(card.md === 1 && card.b === 1)) problems.push(`card ${card.uid} has a damaged modal mark`);
      // turned: a card with a back face, or a token that copies a turned-over card (its picture is that back face, fixed)
      if ('turned' in card && !(card.turned === true && (card.b === 1 || card.tok === true))) problems.push(`card ${card.uid} is turned over but has no back face`);
      if ('tok' in card && card.tok !== true) problems.push(`card ${card.uid} has a damaged token mark`);
      if (('pt' in card || 'cl' in card) && card.tok !== true) problems.push(`card ${card.uid} has token fields but is not a token`);
      if ('pt' in card && !(typeof card.pt === 'string' && TOKEN_POWER_TOUGHNESS.test(card.pt))) problems.push(`token ${card.uid} has a damaged power and toughness`);
      if ('cl' in card && !(typeof card.cl === 'string' && TOKEN_COLORS.test(card.cl))) problems.push(`token ${card.uid} has damaged colors`);
    }
  }
  if ('pc' in game) {
    const ok = game.pc && typeof game.pc === 'object' && !Array.isArray(game.pc) && Object.keys(game.pc).length > 0 && Object.entries(game.pc).every(([key, value]) => PLAYER_COUNTERS.includes(key) && Number.isInteger(value) && value >= 1 && value <= (PLAYER_FLAGS.includes(key) ? 1 : MAX_COUNT));
    if (!ok) problems.push('the player counters are damaged');
  }
  if ('cd' in game) {
    const ok = game.cd && typeof game.cd === 'object' && !Array.isArray(game.cd) && Object.keys(game.cd).length > 0 && Object.entries(game.cd).every(([key, value]) => COMMANDER_SEATS.includes(key) && Number.isInteger(value) && value >= 1 && value <= MAX_COUNT);
    if (!ok) problems.push('the commander damage is damaged');
  }
  if ('tr' in game && !isTracker(game.tr)) problems.push('the dungeon and Ring are damaged'); // (game.tr: shared/trackers.mjs, log entry 485)
  if ('cmd' in game) {
    const everyCard = ZONES.flatMap((zone) => (Array.isArray(game.zones[zone]) ? game.zones[zone] : []).map((card) => card?.uid));
    const ok = Array.isArray(game.cmd) && game.cmd.length > 0 && game.cmd.length <= 2 && new Set(game.cmd).size === game.cmd.length && game.cmd.every((uid) => everyCard.includes(uid));
    if (!ok) problems.push('the list of commanders is damaged');
  }
  if ('tax' in game) {
    const ok = game.tax && typeof game.tax === 'object' && !Array.isArray(game.tax) && Object.keys(game.tax).length > 0 && Object.entries(game.tax).every(([uid, value]) => commanderUids(game).includes(uid) && Number.isInteger(value) && value >= 1 && value <= MAX_COUNT);
    if (!ok) problems.push('the commander tax is damaged');
  }
  for (const key of Object.keys(game.zones)) if (!ZONES.includes(key)) problems.push(`unknown zone ${key}`);
  if (!Number.isInteger(game.life) || Math.abs(game.life) > MAX_LIFE) problems.push('life is not a whole number within the limit');
  if (!Number.isInteger(game.turn) || game.turn < 1) problems.push('the turn is not a whole number from 1');
  if (!Number.isInteger(game.mulligans) || game.mulligans < 0) problems.push('mulligans is not a whole number from 0');
  return problems.slice(0, 20);
}
