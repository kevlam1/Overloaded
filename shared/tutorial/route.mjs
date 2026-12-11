// The tutorial's addresses: /tutorial is the picker, /tutorial/<lesson-id> opens one lesson. Plain JavaScript, tested in scripts/test-tutorial-routes.mjs.
export const LESSON_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// The lesson id in a path, or null for the picker (or anything that isn't one).
export function lessonFromPath(pathname) {
  const match = /^\/tutorial(?:\/([^/?#]+))?\/?$/.exec(String(pathname ?? ''));
  if (!match || !match[1]) return null;
  const id = decodeURIComponent(match[1]).toLowerCase();
  return LESSON_ID.test(id) && id.length <= 60 ? id : null;
}
export const lessonPath = (id) => (id ? `/tutorial/${id}` : '/tutorial');
