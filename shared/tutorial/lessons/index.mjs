// Every tutorial lesson, in its category's order (docs/tutorial-plan.md). Each category file exports CARDS (the cards its lessons use) and
// LESSONS; this file merges them and gives each lesson the merged card table. Only the lead edits this file.
import * as basics from './basics.mjs';
import * as advanced from './advanced.mjs';

export const CATEGORIES = [
  { id: 'basics', title: 'Basics', blurb: 'Lands, mana, casting.' },
  { id: 'advanced', title: 'Advanced', blurb: 'Tricky interactions.' },
];

const FILES = [basics, advanced];

function mergeCards(files) {
  const out = {};
  for (const file of files) for (const [name, card] of Object.entries(file.CARDS ?? {})) {
    if (out[name] && JSON.stringify(out[name]) !== JSON.stringify(card)) throw new Error(`Two lesson files describe ${name} differently.`);
    out[name] = card;
  }
  return out;
}
export const CARDS = mergeCards(FILES);
export const LESSONS = FILES.flatMap((file) => file.LESSONS).map((lesson) => ({ ...lesson, cards: CARDS }));
export const lessonById = (id) => LESSONS.find((lesson) => lesson.id === id) ?? null;
