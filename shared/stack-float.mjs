// What the stack floating over the table shows (src/stack-float.js draws it; Kevin, 2026-12-18). Plain logic with no browser code (scripts/test-stack-float.mjs).
// A stack is shared/stack.mjs's { items } (index 0 is the top, the one that resolves first; the live table's items also carry owner, shared/stack-sync.mjs).
export const MAX_SHOWN = 6; // cards and notes standing in the pile; older ones wait unseen behind ("2 more")

// prev: the stack as last shown (or null), next: the stack now. on: the Settings switch.
// Returns { items: [{ id, kind, card | text, owner, depth, number }], shown, cards, more, resolved }:
//   depth 0 is in front (the top of the stack), each older item one more; number is 1 for the top card, 2 for the next card... (a note has none: it does not resolve);
//   resolved is the id of the top card when the stack is now exactly what was under it (Resolve top, shared/stack.mjs resolveTop, which also takes the notes above it), else null
//   (a card taken off by hand from under a note, a clear: they drop). Taking the top card off by hand looks the same as resolving it, and lifts away too.
export function floatPlan(prev, next, { on = true } = {}) {
  const list = on && Array.isArray(next?.items) ? next.items : [];
  let number = 0;
  const items = list.map((item, depth) => ({
    id: item.id,
    kind: item.kind === 'card' ? 'card' : 'text',
    ...(item.kind === 'card' ? { card: item.card } : { text: String(item.text ?? '') || '...' }),
    owner: item.owner ?? null,
    depth,
    number: item.kind === 'card' ? ++number : null,
  }));
  const before = Array.isArray(prev?.items) ? prev.items : [];
  const top = before.find((item) => item.kind === 'card') ?? null;
  const under = top ? before.slice(before.indexOf(top) + 1).map((item) => item.id) : [];
  const resolved = on && top && under.length === list.length && under.every((id, index) => list[index].id === id) ? top.id : null;
  return { items, shown: MAX_SHOWN, cards: number, more: Math.max(0, items.length - MAX_SHOWN), resolved };
}
