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

// Collector's Editions (Kevin, 2026-12-01): a deck named like another of the same set with " Collector's Edition" in it, and the same
// commanders, is that deck's Collector's Edition. It is not listed on its own: the normal deck carries it as `collector`, and the
// lobby shows a star on the normal deck's card to use it. A Collector's Edition with no normal deck stays in the list.
const COLLECTOR = " Collector's Edition";
const commanderKey = (deck) => deck.commanders.map((card) => card.n).join('|');
export function pairCollectors(decks) {
  const used = new Set();
  const paired = new Map();
  for (const deck of decks) {
    if (!deck.name.includes(COLLECTOR)) continue;
    const base = deck.name.replace(COLLECTOR, '');
    const normal = decks.find((other) => other !== deck && other.set === deck.set && other.name === base && commanderKey(other) === commanderKey(deck));
    if (!normal || paired.has(normal.id)) continue;
    paired.set(normal.id, deck);
    used.add(deck.id);
  }
  return decks.filter((deck) => !used.has(deck.id)).map((deck) => (paired.has(deck.id) ? { ...deck, collector: paired.get(deck.id) } : deck));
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

// The color filter of the Preconstructed tab (2026-12-03 feedback): picked is a set of 'W', 'U', 'B', 'R', 'G' and 'C'. A deck shows when its colors (colorsOf(deck), a string such as 'WU')
// include every picked color; 'C' alone shows the colorless decks. Nothing picked shows every deck. togglePreconColor keeps 'C' and the colors apart: picking one clears the other.
export const PRECON_COLORS = ['W', 'U', 'B', 'R', 'G', 'C'];
export function filterPreconColors(decks, picked, colorsOf) {
  const wanted = [...picked].filter((color) => PRECON_COLORS.includes(color));
  if (!wanted.length) return decks;
  if (wanted.includes('C')) return decks.filter((deck) => colorsOf(deck) === '');
  return decks.filter((deck) => { const colors = colorsOf(deck); return wanted.every((color) => colors.includes(color)); });
}
export function togglePreconColor(picked, color) {
  const next = new Set(picked);
  if (next.has(color)) { next.delete(color); return next; }
  if (color === 'C') return new Set(['C']);
  next.delete('C');
  next.add(color);
  return next;
}
