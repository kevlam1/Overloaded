// What the lobby does with decks (Kevin, 2026-10-30): you bring one of your saved decks of the table's format, the table
// learns only the commander(s), the bracket and whether you are ready, and nobody sees inside another player's deck.
// Plain functions with no browser or network code, so Node tests can load them. The page (frontend/pages/lobby/) draws
// what these return, as text, never as markup: everything from other players is untrusted.
import { commanderText, BRACKETS, ART_ID } from './deck-fields.mjs';
import { decksOfFormat, selectedEntry } from './deck-library.mjs';

// The fields setDeck sends for a saved deck entry ({ id, format, bracket?, deck }): the commander names of a Commander deck
// (a Standard deck has none, and no bracket: brackets are a Commander idea). A bracket the player did not choose but the deck
// page guessed from the Game Changers is marked as a guess, so the table can say so.
export function deckFieldsOf(entry) {
  if (entry.format !== 'commander') return { commander: '', bracket: null, bracketGuess: false, art: null };
  const commanders = entry.deck.cards.filter((card) => card.section === 'commander');
  const names = commanders.map((card) => card.n);
  const bracket = entry.bracket ?? null;
  const art = typeof commanders[0]?.p === 'string' && ART_ID.test(commanders[0].p) ? commanders[0].p : null; // (the printing the deck names; none means the default art)
  return { commander: commanderText(names), bracket, bracketGuess: bracket !== null && entry.bracketGuess === true, art };
}

// The deck the lobby offers first: the one selected in the library if it is for this table's format, otherwise the first
// deck of that format, otherwise null.
export function defaultDeckFor(library, format) {
  const selected = selectedEntry(library);
  if (selected && selected.format === format) return selected;
  return decksOfFormat(library, format)[0] ?? null;
}

// One line for the picker: the deck's name and, for Commander, its commander and bracket.
export function deckChoiceLabel(entry) {
  const fields = deckFieldsOf(entry);
  const details = [fields.commander, fields.bracket ? `bracket ${fields.bracket}${fields.bracketGuess ? ' (guess)' : ''}` : ''].filter(Boolean).join(', ');
  return details ? `${entry.deck.name} (${details})` : entry.deck.name;
}

// A member entry comes from another person's browser, so only values of the right kind are trusted for display.
const commanderOf = (member) => (typeof member?.commander === 'string' ? member.commander : '');
const bracketOf = (member) => (BRACKETS.includes(member?.bracket) ? member.bracket : null);

// Ready means ready for THIS match: a mark from an earlier match (a number) does not count.
export const isReady = (member, meta) => Number.isInteger(meta?.match) && member?.ready === meta.match;

// Conceded THIS match: the member's mark is the match number, so a mark from an earlier match does not count (like isReady).
export const hasConceded = (member, meta) => Number.isInteger(meta?.match) && member?.conceded === meta.match;
// Marked as dead THIS match (List 9; Kevin, 2026-12-04, log entry 389: 0 life does not kill, any player may mark a player dead, and it can be undone; log entry 424). Like a concede, the
// mark is the match number, and turns skip the player.
export const isMarkedDead = (member, meta) => Number.isInteger(meta?.match) && member?.dead === meta.match;

// What a seat shows beside the name: the commander(s) and the bracket (with "guess" when the table guessed it), or '' when
// the player has told the table nothing about a deck.
export function seatDeckText(member) {
  const bracket = bracketOf(member);
  return [commanderOf(member), bracket ? `bracket ${bracket}${member.bracketGuess === true ? ' (guess)' : ''}` : ''].filter(Boolean).join(', ');
}

// The commander(s) a seat shows ('' when the player has told the table nothing), and its bracket as { number, guess } or null (Kevin, 2026-11-19: the bracket is a pill of its own on the seat, so the two are given apart).
export const seatCommander = (member) => commanderOf(member);
// The printing a player chose for their first commander, or null (another browser wrote it: only an id of the right shape is used).
export const seatArtId = (member) => (commanderOf(member) && typeof member?.art === 'string' && ART_ID.test(member.art) ? member.art : null);
export function seatBracket(member) {
  const number = bracketOf(member);
  return number ? { number, guess: member.bracketGuess === true } : null;
}

// The bracket limit a table has (Kevin, 2026-11-20): 1 to 5, or null for Any. It only warns: nothing stops a player readying up or playing.
export const BRACKET_LIMITS = [1, 2, 3, 4, 5];
export const bracketLimitOf = (meta) => (BRACKET_LIMITS.includes(meta?.bracketLimit) ? meta.bracketLimit : null);
// Is this player's deck above the table's limit? Only a Commander table has brackets, and only a member who told the table a bracket can be over it.
export function overBracketLimit(member, meta) {
  const limit = bracketLimitOf(meta);
  const bracket = bracketOf(member);
  return limit !== null && bracket !== null && meta?.format === 'commander' && bracket > limit;
}
