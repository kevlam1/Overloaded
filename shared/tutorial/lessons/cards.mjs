// Cards and mana lessons (Kevin, 2026-12-15, log entry 556: from the research on what still confuses players): reading a cost, colorless mana,
// hybrid and Phyrexian symbols. Lesson format: shared/tutorial/runner.mjs. Card fields i, t, m, k, pt, mn come from the card list
// (shared/tutorial/card-data.mjs). Rule quotes are from the Comprehensive Rules effective 2026-11-06, read on 2026-12-15.

export const CARDS = {
  Forest: {},
  Mountain: {},
  'Sol Ring': {},
  'Mind Stone': {},
  'Hill Giant': {},
  'Grizzly Bears': {},
  'Grazing Whiptail': {},
  'Boggart Ram-Gang': {},
  Shock: { spell: { speed: 'instant', target: 'any', effect: { damage: 2 } } },
  'Mutagenic Growth': { spell: { speed: 'instant', target: 'creature', effect: { pump: [2, 2] } } },
};

const onField = (state, uid) => state.you.battlefield.some((card) => card.uid === uid);

// The parts of Grazing Whiptail's lesson picture (its GN2 printing, 488 by 680: shared/tutorial/card-data.mjs), in percent of the picture, measured on
// 2026-12-15 (no spiders in the tutorial: Kevin, 2026-12-15). side: where the part's label goes. A study lesson shows the card large over the table;
// each step is a click on one part.
const CARD_PARTS = [
  { id: 'name', x: 6, y: 4.4, w: 70, h: 6, side: 'left', tag: 'Name' },
  { id: 'cost', x: 76.5, y: 4.4, w: 18, h: 6, side: 'right', tag: 'Mana cost: {2}{G}{G}' },
  { id: 'type', x: 6, y: 56.5, w: 81, h: 6, side: 'left', tag: 'Type: a creature' },
  { id: 'set', x: 87.5, y: 56.5, w: 7, h: 6, side: 'right', tag: 'Set symbol: black = common' },
  { id: 'text', x: 7, y: 62.8, w: 86, h: 8.6, side: 'right', tag: 'Rules text: what it does' },
  { id: 'flavor', x: 7, y: 72.6, w: 86, h: 18.4, side: 'left', tag: 'Flavor text: no effect' },
  { id: 'pt', x: 76, y: 88.6, w: 18.5, h: 6.2, side: 'right', tag: 'Power / toughness' },
];

export const LESSONS = [
  {
    id: 'cards-read-a-card', category: 'cards', level: 1, kind: 'locked',
    title: 'Read a card', teaches: 'Every card has its parts in the same places.',
    rules: [
      { cr: '201.1', quote: 'The name of a card is printed on its upper left corner.' },
      { cr: '202.1', quote: 'On most cards, these symbols are printed in the upper right corner.' },
      { cr: '205.1', quote: 'The type line is printed directly below the illustration.' },
      { cr: '206.2', quote: 'The color of the expansion symbol indicates the rarity of the card within its set.' },
      { cr: '207.2a', quote: 'Reminder text is italicized text within parentheses that summarizes a rule that applies to that card.' },
      { cr: '207.2', quote: 'The text box may also contain italicized text that has no game function.' },
      { cr: '208.1', quote: 'The first number is its power (the amount of damage it deals in combat); the second is its toughness (the amount of damage needed to destroy it).' },
    ],
    study: { card: 'Grazing Whiptail', parts: CARD_PARTS },
    setup: { step: 'main1' },
    steps: [
      { say: 'Its name is at the top. Click it.', expect: { kind: 'look', part: 'name' } },
      { say: 'Top right: the mana cost. Click it.', expect: { kind: 'look', part: 'cost' } },
      { say: 'Under the art: the type line.', expect: { kind: 'look', part: 'type' } },
      { say: 'Right of it: the set symbol.', expect: { kind: 'look', part: 'set' } },
      { say: 'The rules text says what it does.', expect: { kind: 'look', part: 'text' } },
      { say: 'The quote is flavor text.', expect: { kind: 'look', part: 'flavor' } },
      { say: 'Bottom right: power and toughness.', expect: { kind: 'look', part: 'pt' } },
    ],
    hints: ['Click the glowing part.'],
    explain: 'Name and cost on top, the type under the art, then the text box: rules first, with reminder text in brackets, and italic flavor text that does nothing. Power is the damage it deals; toughness is the damage it takes to die.',
    solution: CARD_PARTS.map((part) => ({ kind: 'look', part: part.id })),
  },
  {
    id: 'cards-colorless', category: 'cards', level: 1, kind: 'drill',
    title: 'Colorless mana', aim: 'Cast Hill Giant.', teaches: 'Any mana pays a number; only red pays {R}.',
    rules: [
      { cr: '107.4b', quote: 'Numerical symbols (such as {1}) and variable symbols (such as {X}) represent generic mana in costs. Generic mana in costs can be paid with any type of mana.' },
      { cr: '107.4c', quote: 'The colorless mana symbol {C} is used to represent one colorless mana, and also to represent a cost that can be paid only with one colorless mana.' },
    ],
    setup: {
      step: 'main1',
      you: { battlefield: [{ ref: 'sol-ring', name: 'Sol Ring' }, { ref: 'mind-stone', name: 'Mind Stone' }, { ref: 'mountain', name: 'Mountain' }], hand: [{ ref: 'giant', name: 'Hill Giant' }] },
    },
    goal: (state) => onField(state, 'giant'),
    hints: ['Tap all three.', 'The {3} takes any mana.'],
    explain: 'Hill Giant costs {3}{R}. Sol Ring and Mind Stone make colorless {C}, which pays the {3}: a number takes any mana. Only the Mountain could pay the {R}.',
    solution: [{ kind: 'tap', ref: 'sol-ring' }, { kind: 'tap', ref: 'mind-stone' }, { kind: 'tap', ref: 'mountain' }, { kind: 'cast', ref: 'giant' }, { kind: 'pass' }],
  },
  {
    id: 'cards-hybrid', category: 'cards', level: 2, kind: 'quiz',
    title: 'Hybrid mana', teaches: 'A hybrid symbol takes either color.',
    rules: [
      { cr: '107.4e', quote: 'A hybrid symbol such as {W/U} can be paid with either white or blue mana' },
    ],
    setup: {
      step: 'main1',
      you: { battlefield: [{ ref: 'mountain-1', name: 'Mountain' }, { ref: 'mountain-2', name: 'Mountain' }, { ref: 'mountain-3', name: 'Mountain' }], hand: [{ ref: 'ram-gang', name: 'Boggart Ram-Gang' }] },
    },
    question: 'Ram-Gang costs {R/G}{R/G}{R/G}. Three Mountains?', choices: ['Enough', 'Not enough: it needs {G}'], answer: 0,
    hints: ['Each symbol is red OR green.'],
    explain: 'Each {R/G} is paid with red or green, your pick for each one. Three Mountains pay all three, and so would three Forests or any mix.',
    solution: [{ kind: 'answer', pick: 0 }],
  },
  {
    id: 'cards-phyrexian', category: 'cards', level: 2, kind: 'locked',
    title: 'Pay with life', teaches: '{G/P} takes {G} or 2 life.',
    rules: [
      { cr: '107.4f', quote: 'A Phyrexian mana symbol represents a cost that can be paid either with one mana of its color or by paying 2 life.' },
    ],
    setup: {
      step: 'main1',
      you: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }, { ref: 'mountain', name: 'Mountain', tapped: true }], hand: [{ ref: 'growth', name: 'Mutagenic Growth' }] },
      opp: { battlefield: [{ ref: 'their-mountain', name: 'Mountain' }], hand: [{ ref: 'shock', name: 'Shock' }] },
      opening: [{ kind: 'tap', ref: 'their-mountain' }, { kind: 'cast', ref: 'shock', target: 'bears' }],
    },
    steps: [
      { say: 'Shock on your Bears! Pay with life.', expect: { kind: 'cast', ref: 'growth', target: 'bears' } },
      { say: 'Resolve: Bears get +2/+2.', expect: { kind: 'pass' } },
      { say: 'Resolve the Shock.', expect: { kind: 'pass' } },
    ],
    hints: ['{G/P}: {G} or 2 life.'],
    explain: 'Your only land was tapped, so you paid {G/P} with 2 life instead of {G}. The Bears became 4/4 and lived through the Shock. Life is a cost you can choose.',
    solution: [{ kind: 'cast', ref: 'growth', target: 'bears' }, { kind: 'pass' }, { kind: 'pass' }],
  },
];
