// The Gather animation (Kevin, 2026-12-10, log entry 520: "creating a grouping animation when i use the grouping feature (G)"). G puts the picked cards of your
// battlefield on one spot at once (shared/zones.mjs gatherCards); this makes them slide there: before the move, where each card is on screen is remembered
// (placesOf); after the table is drawn again, each card starts from its old place and glides into the stack, all of them at once (Kevin, 2026-12-10, log entry 521:
// "all cards flow to one point instead of one at a time"; entry 520 sent them one after another), with a soft settle (glideFrom). Only the card's own transform is animated: its place on the board is its grid cell, a pile offset is its translate (--tx/--ty) and a
// tap turns its .face, so none of those is touched. The moves are divided by the camera's zoom, so they are right at any zoom. Under prefers-reduced-motion
// nothing moves. Plain DOM, no dependencies.

const reduced = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
const cardOf = (uid) => document.querySelector(`#battlefield > .card[data-uid="${CSS.escape(uid)}"]`); // (only your own cards: every player's are numbered from c1)

export const GLIDE_MS = 340; // each card's slide
export const GLIDE_STAGGER_MS = 0; // between one card starting and the next (45 in log entry 520; 0 since 521: they all go together)

// uids: the cards about to move. Returns Map uid -> { left, top } on screen.
export function placesOf(uids) {
  const places = new Map();
  for (const uid of uids) {
    const node = cardOf(uid);
    if (node) { const rect = node.getBoundingClientRect(); places.set(uid, { left: rect.left, top: rect.top }); }
  }
  return places;
}

// places: from placesOf, read before the move. Call it right after the table was drawn with the cards in their new places.
export function glideFrom(places) {
  if (reduced() || !places?.size) return;
  const moving = [];
  for (const [uid, was] of places) {
    const node = cardOf(uid);
    if (!node || !node.offsetWidth) continue;
    const rect = node.getBoundingClientRect();
    const zoom = rect.width / node.offsetWidth || 1; // (the camera's zoom: the transform below is in the board's own pixels)
    const dx = (was.left - rect.left) / zoom;
    const dy = (was.top - rect.top) / zoom;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue; // (the card the others gather on stays where it is)
    moving.push({ node, dx, dy, depth: Number(node.dataset.stackDepth ?? 0) });
  }
  // the bottom of the stack first (the deepest card), so each card lands on the one before it
  moving.sort((a, b) => b.depth - a.depth);
  moving.forEach(({ node, dx, dy }, index) => {
    node.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(1)`, offset: 0 },
      { transform: `translate(${dx * 0.45}px, ${dy * 0.45}px) scale(1.06)`, offset: 0.4 }, // (lifted on the way)
      { transform: 'translate(0px, 0px) scale(0.985)', offset: 0.82 }, // (lands, pressed down a little)
      { transform: 'translate(0px, 0px) scale(1)', offset: 1 },
    ], { duration: GLIDE_MS, delay: index * GLIDE_STAGGER_MS, easing: 'cubic-bezier(0.25, 0.8, 0.35, 1)', fill: 'backwards' });
  });
}
