// "Until end of turn" (Kevin, 2026-12-08: ""Until end of turn"; yes yes yes, please make this but you must take extra care in making it clear and non-obtrusive. You may already need
// to resize some things. Consider card preview to show extra info of the specific card if it has extra counters whether it is keywords or simple +1/+1 counters. Reuse icons when
// applicable."). Plain JavaScript with no browser or network code, so Node tests can load it (scripts/test-end-of-turn.mjs).
//
// A battlefield card may carry one effect that lasts until the end of the turn it was made in: eo = { n: the table's turn, p?, t?: whole numbers (not 0), k?: up to 6 keyword keys
// (the counter catalog's, so their icons are reused), x?: a note of 1 to 40 characters }. It counts only while the table's turn is still n, so it ends by itself when the turn passes;
// the owner's page drops an expired one the next time it writes that card. Stored as { n, p, t, k: { k0..k5 }, x } (docs/rules-batch5-plan.md: slot keys, because Firebase reads small
// number keys back as a list).
import { KEYWORD_COUNTERS, counterLabel } from './counter-catalog.mjs';
import { keywordNote } from './keyword-glossary.mjs';
import { scrubText } from './player-name.mjs';

export const MAX_EO_KEYWORDS = 6;
export const MAX_EO_NOTE = 40;
export const MAX_EO_TURN = 100000; // (the turn limit of shared/phase.mjs)
export const EO_KEYWORDS = KEYWORD_COUNTERS; // the keywords the Modify window offers
const LIMIT = 1000000000000; // (the modifier's limit, shared/zones.mjs)
const KEY = /^[a-z0-9][a-z0-9'-]{1,23}$/;
const FIELDS = new Set(['n', 'p', 't', 'k', 'x']);
const whole = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;

// An effect as the page keeps it (k as a list), or null when it is not one: never trust what came over the network. Takes the stored shape (k as slots) or the page's (k as a list).
export function readEffect(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (Object.keys(raw).some((key) => !FIELDS.has(key)) || !whole(raw.n, 1, MAX_EO_TURN)) return null;
  const eo = { n: raw.n };
  for (const field of ['p', 't']) {
    if (!(field in raw)) continue;
    if (!whole(raw[field], -LIMIT, LIMIT) || raw[field] === 0) return null;
    eo[field] = raw[field];
  }
  if ('k' in raw) {
    const slots = raw.k && typeof raw.k === 'object' && !Array.isArray(raw.k) ? Object.keys(raw.k) : null;
    if (slots && slots.some((slot) => !/^k[0-5]$/.test(slot))) return null;
    const list = Array.isArray(raw.k) ? raw.k : slots ? slots.sort().map((slot) => raw.k[slot]) : null;
    if (!list || list.length === 0 || list.length > MAX_EO_KEYWORDS || list.some((key) => typeof key !== 'string' || !KEY.test(key)) || new Set(list).size !== list.length) return null;
    eo.k = [...list];
  }
  if ('x' in raw) {
    if (typeof raw.x !== 'string' || raw.x.length < 1 || raw.x.length > MAX_EO_NOTE) return null;
    eo.x = raw.x;
  }
  return 'p' in eo || 't' in eo || eo.k || eo.x ? eo : null;
}

// The stored shape, or null.
export function packEffect(effect) {
  const eo = readEffect(effect);
  if (!eo) return null;
  return { n: eo.n, ...('p' in eo ? { p: eo.p } : {}), ...('t' in eo ? { t: eo.t } : {}), ...(eo.k ? { k: Object.fromEntries(eo.k.map((key, at) => [`k${at}`, key])) } : {}), ...(eo.x ? { x: eo.x } : {}) };
}

// The effect that counts on this turn, or null (none, or one from an earlier turn).
export const liveEffect = (card, turn) => (card?.eo && card.eo.n === turn ? card.eo : null);
// The card as it should be drawn on this turn: an expired effect left out.
export const withLiveEffect = (card, turn) => (card?.eo && card.eo.n !== turn ? (({ eo, ...rest }) => rest)(card) : card);
// A list of cards with every expired effect left out; the same list when there was none, so a page can tell nothing changed.
export function withLiveEffects(cards, turn) {
  if (!Array.isArray(cards) || !cards.some((card) => card?.eo && card.eo.n !== turn)) return cards;
  return cards.map((card) => withLiveEffect(card, turn));
}

// A change from the Modify window with "Until end of turn" on, added to this turn's effect (a new one if the card's is from an earlier turn):
// change = { p?, t?: amounts to add, k?: a keyword to give (or take back, if it has it), x?: a note ('' takes it away) }. The answer is the new effect, or null for none left.
export function addEffect(effect, change, turn) {
  if (!whole(turn, 1, MAX_EO_TURN)) throw new Error('There is no turn to end yet.');
  const base = effect && effect.n === turn ? effect : { n: turn };
  const next = { n: turn, ...('p' in base ? { p: base.p } : {}), ...('t' in base ? { t: base.t } : {}), ...(base.k ? { k: [...base.k] } : {}), ...(base.x ? { x: base.x } : {}) };
  for (const field of ['p', 't']) {
    if (change?.[field] === undefined) continue;
    if (!Number.isInteger(change[field])) throw new Error('Add a whole number.');
    const sum = (next[field] ?? 0) + change[field];
    if (Math.abs(sum) > LIMIT) throw new Error('That is more than the game allows.');
    if (sum === 0) delete next[field]; else next[field] = sum;
  }
  if (change?.k !== undefined) {
    if (typeof change.k !== 'string' || !KEY.test(change.k)) throw new Error('That is not a keyword.');
    const list = next.k ?? [];
    if (list.includes(change.k)) next.k = list.filter((key) => key !== change.k);
    else if (list.length >= MAX_EO_KEYWORDS) throw new Error(`At most ${MAX_EO_KEYWORDS} keywords until end of turn.`);
    else next.k = [...list, change.k];
    if (next.k.length === 0) delete next.k;
  }
  if (change?.x !== undefined) {
    const note = scrubText(change.x); // (invisible characters out, as in a card's note)
    if (note.length > MAX_EO_NOTE) throw new Error(`A note is at most ${MAX_EO_NOTE} characters.`);
    if (note) next.x = note; else delete next.x;
  }
  return readEffect(next);
}

// What the card preview, the card's label and the history say, one part each: ["+3/+3", "Flying", "Can't block"].
const signed = (value) => `${value > 0 ? '+' : value < 0 ? '-' : '+'}${Math.abs(value).toLocaleString('en-US')}`;
export function effectWords(effect) {
  if (!effect) return [];
  const words = [];
  if ('p' in effect || 't' in effect) words.push(`${signed(effect.p ?? 0)}/${signed(effect.t ?? 0)}`);
  for (const key of effect.k ?? []) words.push(counterLabel(key));
  if (effect.x) words.push(effect.x);
  return words;
}

// The card preview's rows for an effect, in the same shape as its other notes (shared/card-notes.mjs: { name, text, icon }), each marked eot so the
// preview can group them under "Until end of turn". A keyword reuses its icon and meaning from the glossary.
export function effectNotes(effect) {
  if (!effect) return [];
  const notes = [];
  const ends = 'Ends when the turn passes.';
  if ('p' in effect || 't' in effect) notes.push({ name: `${signed(effect.p ?? 0)}/${signed(effect.t ?? 0)}`, text: ends, icon: null, eot: true });
  for (const key of effect.k ?? []) {
    const known = keywordNote(counterLabel(key));
    notes.push({ name: counterLabel(key), text: known?.text ?? ends, icon: known?.icon ? `ability-${known.icon}` : null, eot: true });
  }
  if (effect.x) notes.push({ name: effect.x, text: ends, icon: null, eot: true });
  return notes;
}
