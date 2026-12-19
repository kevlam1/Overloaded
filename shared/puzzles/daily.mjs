// The daily puzzle: picked by the date, the same for everyone on the same calendar day, and every puzzle once before any comes back. The puzzles are
// put in a fixed mixed order (by a hash of their ids, so the stars vary from day to day) and day N takes puzzle N of that order, round and round.
// Plain JavaScript, tested in scripts/test-puzzles-pages.mjs.
const DAY_MS = 86400000;

// The day number of a date: days since 1970-01-01, by the calendar date where the player is (not the time of day).
export const dayNumber = (date) => Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS);
// A small fixed hash of a text (FNV-1a, 32 bits), for the order.
function hash(text) {
  let h = 0x811c9dc5;
  for (const char of text) { h ^= char.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h;
}
export const dailyOrder = (puzzles) => [...puzzles].sort((a, b) => hash(a.id) - hash(b.id) || (a.id < b.id ? -1 : 1));
// Today's puzzle (or null when there are none).
export function dailyPuzzle(puzzles, date = new Date()) {
  const order = dailyOrder(puzzles);
  return order.length ? order[((dayNumber(date) % order.length) + order.length) % order.length] : null;
}
