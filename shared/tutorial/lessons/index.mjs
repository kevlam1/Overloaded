// Every tutorial lesson, in its category's order (docs/tutorial-plan.md). Each lesson file exports CARDS (the cards its lessons use) and
// LESSONS; this file merges them and gives each lesson the merged card table. Only the lead edits this file. A category with no lessons
// yet is hidden on the page.
import * as basics from './basics.mjs';
import * as stack from './stack.mjs';
import * as keywords from './keywords.mjs';
import * as advanced from './advanced.mjs';
import * as commander from './commander.mjs';
import * as combat from './combat.mjs';
import * as cards from './cards.mjs';
import { CARD_DATA } from '../card-data.mjs';

export const CATEGORIES = [
  { id: 'table', title: 'Using the table', blurb: 'Draw, tap, steps.' },
  { id: 'basics', title: 'First steps', blurb: 'Lands, mana, casting.' },
  { id: 'turn', title: 'A full turn', blurb: 'Attack, block, end of turn.' },
  { id: 'cards', title: 'Cards and mana', blurb: 'Costs and mana symbols.' },
  { id: 'combat', title: 'Combat', blurb: 'Blocks and damage.' },
  { id: 'stack', title: 'Stack and timing', blurb: 'Responses, last in first out.' },
  { id: 'keywords', title: 'Keywords', blurb: 'One drill each.' },
  { id: 'advanced', title: 'Tricky combat', blurb: 'Damage that surprises people.' },
  { id: 'rules', title: 'Rules people get wrong', blurb: 'Targets, dying, owners.' },
  { id: 'commander', title: 'Commander', blurb: 'Command zone, tax, damage.' },
  { id: 'extras', title: 'Extras', blurb: 'Counters, tokens, more.' },
];

const FILES = [basics, cards, combat, stack, keywords, advanced, commander];

// Each lesson file names its cards and adds only what the tutorial needs (spell, grant); the picture, type, cost, keywords, power and
// toughness and mana come from the card list, through shared/tutorial/card-data.mjs (written by scripts/make-tutorial-cards.mjs).
function mergeCards(files) {
  const out = {};
  for (const file of files) for (const [name, card] of Object.entries(file.CARDS ?? {})) {
    if (out[name] && JSON.stringify(out[name]) !== JSON.stringify(card)) throw new Error(`Two lesson files describe ${name} differently.`);
    out[name] = card;
  }
  return out;
}
const EXTRAS = mergeCards(FILES);
export const LESSON_CARD_NAMES = Object.keys(EXTRAS);
export const CARDS = Object.fromEntries(LESSON_CARD_NAMES.map((name) => [name, { ...(CARD_DATA[name] ?? {}), ...EXTRAS[name] }]));
const order = (lesson) => CATEGORIES.findIndex((category) => category.id === lesson.category);
export const LESSONS = FILES.flatMap((file) => file.LESSONS).map((lesson) => ({ ...lesson, cards: CARDS })).sort((a, b) => order(a) - order(b));
export const lessonById = (id) => LESSONS.find((lesson) => lesson.id === id) ?? null;
export const lessonsIn = (category) => LESSONS.filter((lesson) => lesson.category === category);
