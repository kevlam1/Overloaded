// The puzzles' addresses: /puzzles is the list, /puzzles/<puzzle-id> opens one puzzle. The tutorial page serves both (frontend/pages/tutorial/tutorial.js,
// its puzzle mode), as vercel.json and vite.config.js rewrite them. Plain JavaScript, tested in scripts/test-puzzles-pages.mjs.
export const PUZZLE_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// Is this a puzzles address (the list or one puzzle)?
export const isPuzzlePath = (pathname) => /^\/puzzles(?:\/[^/?#]+)?\/?$/.test(String(pathname ?? ''));
// The puzzle id in a path, or null for the list (or anything that isn't one).
export function puzzleFromPath(pathname) {
  const match = /^\/puzzles(?:\/([^/?#]+))?\/?$/.exec(String(pathname ?? ''));
  if (!match || !match[1]) return null;
  let id;
  try { id = decodeURIComponent(match[1]).toLowerCase(); } catch { return null; }
  return PUZZLE_ID.test(id) && id.length <= 60 ? id : null;
}
export const puzzlePath = (id) => (id ? `/puzzles/${id}` : '/puzzles');
