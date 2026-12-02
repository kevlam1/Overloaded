// The Commander preconstructed decks (Kevin, 2026-12-01): /precons/commander.json, built by scripts/fetch-precons.mjs from MTGJSON.
// Each precon is TEXT in the pasted-list format, like a sample deck (shared/sample-decks.mjs): the deck importer checks it like any
// pasted list, and nothing is saved until the player saves it. Plain logic, no browser code (scripts/test-precons.mjs).

export const PRECONS_URL = '/precons/commander.json';
const MAX_TEXT = 20000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const isText = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max;

// A strict reader for the file: returns a clean list of { id, name, set, date, commanders: [{ n, p }], size, text } (p: the commander's printing id, for its art; size: commanders and main deck), newest first as stored, or null
// when the file is not what the script writes. A single damaged deck is left out and the rest are kept.
export function readPrecons(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.decks)) return null;
  const decks = [];
  for (const deck of raw.decks) {
    if (!deck || !isText(deck.id, 120) || !isText(deck.name, 120) || !isText(deck.set, 10) || !/^\d{4}-\d{2}-\d{2}$/.test(deck.date ?? '')) continue;
    if (!Array.isArray(deck.commanders) || !deck.commanders.length || deck.commanders.length > 2 || !deck.commanders.every((card) => card && isText(card.n, 200) && UUID.test(card.p ?? ''))) continue;
    if (!Number.isInteger(deck.size) || deck.size < 1 || deck.size > 250 || !isText(deck.text, MAX_TEXT)) continue;
    if (decks.some((other) => other.id === deck.id)) continue;
    decks.push({ id: deck.id, name: deck.name, set: deck.set, date: deck.date, commanders: deck.commanders.map((card) => ({ n: card.n, p: card.p })), size: deck.size, text: deck.text });
  }
  return decks;
}

// A precon as the lobby's deck card draws a saved deck (frontend/src/deck-face.js): its commanders with their printings, and the rest of its size as one stand-in line.
export function preconEntry(deck) {
  const commanders = deck.commanders.map((card) => ({ i: card.p, n: card.n, p: card.p, qty: 1, section: 'commander' }));
  return { id: deck.id, format: 'commander', deck: { name: deck.name, cards: [...commanders, { i: '', n: '', qty: Math.max(0, deck.size - commanders.length), section: 'main' }] } };
}

// The precons whose name, commander, set code or year contains every word typed (capitals and accents do not matter).
const fold = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function searchPrecons(decks, query) {
  const words = fold(String(query ?? '')).split(/\s+/).filter(Boolean);
  if (!words.length) return decks;
  return decks.filter((deck) => {
    const hay = fold(`${deck.name} ${deck.commanders.map((card) => card.n).join(' ')} ${deck.set} ${deck.date.slice(0, 4)}`);
    return words.every((word) => hay.includes(word));
  });
}
