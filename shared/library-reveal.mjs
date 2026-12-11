// Library lines that reveal cards from the top (Kevin, 2026-12-02): Cascade, Reveal until a card type, and Get a basic land.
// Cascade (the rule): exile cards from the top until a nonland card with a mana value LESS than X; you may cast it free; the other exiled cards go to the bottom
// in a random order. Here the game only changes once the player has chosen (finishReveal), so a cascade never leaves cards half moved.
// Plain JavaScript with no browser or network code, so Node tests can load it (scripts/test-library-reveal.mjs).
import { moveCard, shuffleLibrary, commanderUids } from './zones.mjs';
import { manaValue } from './deck-view.mjs';
import { typeWordsOf, TYPE_OPTIONS } from './pile-filter.mjs';
import { centerCell } from './board-grid.mjs';

export const REVEAL_TYPES = ['nonland', ...TYPE_OPTIONS];
export const BASIC_BY_COLOR = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };

const words = (card) => typeWordsOf(card?.t ?? '');
export const isLand = (card) => words(card).has('land');

// The tests: a card that stops a cascade of x, or a reveal until a type.
export const cascadeHit = (x) => (card) => !isLand(card) && manaValue(card?.m ?? '') < x;
export const typeHit = (type) => (card) => (type === 'nonland' ? !isLand(card) : words(card).has(type));

// The cards from the top up to and including the first that passes test: { revealed, hit } (hit is null when none does; then the whole library is revealed).
export function revealUntil(library, test) {
  const at = library.findIndex(test);
  return at < 0 ? { revealed: [...library], hit: null } : { revealed: library.slice(0, at + 1), hit: library[at] };
}

// Where a cast card goes: an instant or sorcery to the graveyard (it resolved), anything else to the battlefield.
export const castZone = (card) => (words(card).has('instant') || words(card).has('sorcery') ? 'graveyard' : 'battlefield');

const shuffled = (list, random) => { const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; };

// Ends a reveal. uids: the revealed cards (from the top of the library). keep: { uid, to } for the card that is kept (null when none is), rest: where the others go
// ('bottom' in a random order, 'graveyard' or 'exile'). Returns a new game; throws when a revealed card is no longer on top of the library.
export function finishReveal(game, { uids, keep = null, rest = 'bottom', random = Math.random }) {
  const top = game.zones.library.slice(0, uids.length).map((card) => card.uid);
  if (uids.some((uid, index) => top[index] !== uid)) throw new Error('The library changed. Try again.');
  let next = game;
  if (keep) { const card = next.zones.library.find((c) => c.uid === keep.uid); next = moveCard(next, keep.uid, keep.to, keep.to === 'battlefield' && !isLand(card) ? { cell: centerCell(next.zones.battlefield) } : {}); } // (a nonland card goes to the middle of the board, Kevin 2026-12-02)
  const others = uids.filter((uid) => uid !== keep?.uid);
  if (rest === 'graveyard' || rest === 'exile') { for (const uid of others) next = moveCard(next, uid, rest); return next; }
  const set = new Set(others);
  const library = next.zones.library;
  const bottom = shuffled(library.filter((card) => set.has(card.uid)), random);
  return { ...next, zones: { ...next.zones, library: [...library.filter((card) => !set.has(card.uid)), ...bottom] } };
}

// The basic lands to offer: by the commanders' colors (ci, "WUBRG" letters), Wastes for a colorless commander, and all of them with no commander.
export function basicChoices(ci) {
  if (ci === null || ci === undefined) return [...Object.values(BASIC_BY_COLOR), 'Wastes'];
  const names = Object.entries(BASIC_BY_COLOR).filter(([letter]) => ci.includes(letter)).map(([, name]) => name);
  return names.length ? names : ['Wastes'];
}

// The commanders' colors ("RG"), wherever the commanders are; null with no commander. ciOf(card) gives a card's color identity from the card list.
export function commanderColors(game, ciOf) {
  const uids = commanderUids(game);
  if (!uids.length) return null;
  const all = Object.values(game.zones).flat();
  return uids.map((uid) => all.find((card) => card.uid === uid)).filter(Boolean).map((card) => ciOf(card) ?? '').join('');
}

// The first basic of that name in the library (a snow-covered one counts), or null.
export const findBasic = (library, name) => library.find((card) => card.n === name || card.n === `Snow-Covered ${name}`) ?? null;

// Takes that basic out of the library to `to` (battlefield or hand), then shuffles. Returns { game, card } or null when there is none.
export function getBasic(game, name, to = 'battlefield', random) {
  const card = findBasic(game.zones.library, name);
  if (!card) return null;
  return { game: shuffleLibrary(moveCard(game, card.uid, to), random), card };
}

// The menu lines (the library's right-click menu). ci: the commanders' colors, null with no commander.
export function revealMenuItems(count, ci) {
  if (count < 1) return [];
  return [ // (sec: with Reveal top X in the library's menu, log entry 526)
    { id: 'cascade', sec: 'reveal', label: 'Cascade...', tip: 'Reveal from the top until a nonland card with mana value under X. You may cast it free; the rest go to the bottom in a random order.', ask: { title: 'Cascade', hint: 'Reveal until a nonland card with mana value under X.', fields: [{ key: 'x', label: 'CMC of the cascade spell (X)', start: 4 }, { key: 'times', label: 'How many cascades', start: 1 }] } },
    { id: 'revealuntil', sec: 'reveal', label: 'Reveal until', tip: 'Reveal from the top until a card of a type.', items: REVEAL_TYPES.map((type) => { const name = type === 'nonland' ? 'nonland card' : type; const label = `${name[0].toUpperCase()}${name.slice(1)}`; return { id: `revealuntil:${type}`, label, tip: `Reveal from the top until a ${name}.`, ask: { title: `Reveal until a ${name}: how many times?`, hint: 'Each time you choose where the card goes. The others go to the bottom or the graveyard.', start: 1 } }; }) },
    { id: 'basic', sec: 'reveal', label: 'Get basic land', tip: 'A basic land of your commander colors: onto the battlefield, then the library is shuffled.', items: basicChoices(ci).map((name) => ({ id: `basic:${name}`, label: name, tip: `Put a ${name} from your library onto the battlefield, then shuffle.` })) },
  ];
}
