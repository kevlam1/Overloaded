// Which tutorial lessons are done, kept in the browser under overloaded.tutorialDone as a JSON list of lesson ids (like shared/view-help.mjs's
// readSeen). Plain JavaScript with no browser code. Anything damaged, or an id no lesson has any more, reads as not done.
export const DONE_KEY = 'overloaded.tutorialDone';

export function readDone(text, ids) {
  try { const list = JSON.parse(typeof text === 'string' ? text : 'null'); return Array.isArray(list) ? ids.filter((id) => list.includes(id)) : []; } catch { return []; }
}
export const writeDone = (done) => JSON.stringify([...new Set(done)]);
export const markDone = (done, id) => (done.includes(id) ? done : [...done, id]);
