// Asking to see another player's library or hand (Kevin, 2026-12-02). Hidden cards stay hidden: the asker writes a request (tables/{code}/ask/{owner}/{asker}),
// the owner's page asks them, and only if they allow it does it write the cards, as they are then, where only the asker can read them (tables/{code}/shown/{asker}/{owner}).
// A refusal is a record with no: true. Plain JavaScript with no browser or network code, so Node tests can load it (scripts/test-peek.mjs).
export const PEEK_ZONES = ['library', 'hand'];
export const MAX_SHOWN = 250;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// A request: { z, m, k }. k is a number that differs for every request (the time it was made).
export function makeAsk(zone, match, now = Date.now()) {
  if (!PEEK_ZONES.includes(zone)) throw new Error('Only a library or a hand can be asked for.');
  return { z: zone, m: match, k: Math.max(1, Math.floor(now)) };
}

// The requests made to me this match, from what is stored under ask/{me}: [{ from, z, k }], oldest first.
export function readAsks(value, match) {
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value)
    .filter(([, ask]) => ask && PEEK_ZONES.includes(ask.z) && ask.m === match && Number.isSafeInteger(ask.k))
    .map(([from, ask]) => ({ from, z: ask.z, k: ask.k }))
    .sort((a, b) => a.k - b.k);
}

// The record that shows a zone: the cards in order (the top of the library first), each { n, i?, p? }, at most MAX_SHOWN.
export function makeShown(ask, match, cards) {
  const list = (cards ?? []).slice(0, MAX_SHOWN).map((card) => {
    const out = { n: String(card?.n ?? card?.name ?? '?').slice(0, 200) || '?' };
    if (ID.test(String(card?.i ?? ''))) out.i = card.i;
    if (ID.test(String(card?.p ?? ''))) out.p = card.p;
    return out;
  });
  return { z: ask.z, m: match, k: ask.k, ...(list.length ? { cards: list } : {}) };
}
export const makeRefusal = (ask, match) => ({ z: ask.z, m: match, k: ask.k, no: true });

// What was shown to me this match, from shown/{me}: [{ from, z, k, no, cards }], newest first.
export function readShown(value, match) {
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value)
    .filter(([, shown]) => shown && PEEK_ZONES.includes(shown.z) && shown.m === match && Number.isSafeInteger(shown.k))
    .map(([from, shown]) => ({ from, z: shown.z, k: shown.k, no: shown.no === true, cards: (Array.isArray(shown.cards) ? shown.cards : Object.values(shown.cards ?? {})).filter((card) => card && typeof card.n === 'string') }))
    .sort((a, b) => b.k - a.k);
}
