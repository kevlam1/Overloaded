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

// The parts of Grazing Whiptail's lesson picture (its GN2 printing: shared/tutorial/card-data.mjs), in percent of the picture, read off a 2% grid
// drawn over it on 2026-12-15 (no spiders in the tutorial: Kevin, 2026-12-15). box: [x, y, width, height]; points: an outline that isn't a box
// (the flavor text steps around the power and toughness). Parts never touch: at least 0.8% apart. label: which side of the card its label goes,
// and at what height (a line joins it to its part). Kevin, 2026-12-15: "The boxes are not organized well and overlap. should also mention sub type".
const CARD_PARTS = [
  { id: 'name', box: [7, 5, 67, 4.6], label: { side: 'left', at: 7.3 }, tag: 'Name' },
  { id: 'cost', box: [76, 5, 17.5, 4.6], label: { side: 'right', at: 7.3 }, tag: 'Mana cost: {2}{G}{G}' },
  { id: 'type', box: [7, 56.9, 22.3, 4.2], label: { side: 'left', at: 59 }, tag: 'Card type: Creature' },
  { id: 'subtype', box: [31, 56.9, 20.7, 4.2], label: { side: 'left', at: 52 }, tag: 'Subtype: Dinosaur' },
  { id: 'set', box: [85, 56.9, 8, 4.2], label: { side: 'right', at: 59 }, tag: 'Set symbol: black = common' },
  { id: 'text', box: [7, 63.2, 86, 7.4], label: { side: 'right', at: 66.9 }, tag: 'Rules text: what it does' },
  { id: 'flavor', points: [[7, 72.6], [93, 72.6], [93, 87.8], [75.5, 87.8], [75.5, 91.2], [7, 91.2]], label: { side: 'left', at: 81.9 }, tag: 'Flavor text: no effect' },
  { id: 'pt', box: [76.5, 88.6, 18.5, 5.3], label: { side: 'right', at: 91.25 }, tag: 'Power / toughness' },
];

export const LESSONS = [
  {
    id: 'cards-read-a-card', category: 'cards', level: 1, kind: 'locked',
    title: 'Read a card', teaches: 'Every card has its parts in the same places.',
    rules: [
      { cr: '201.1', quote: 'The name of a card is printed on its upper left corner.' },
      { cr: '202.1', quote: 'On most cards, these symbols are printed in the upper right corner.' },
      { cr: '205.1', quote: 'The type line is printed directly below the illustration.' },
      { cr: '205.3a', quote: 'A card can have one or more subtypes printed on its type line.' },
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
      { say: 'Under the art: its card type.', expect: { kind: 'look', part: 'type' } },
      { say: 'After the dash: its subtype.', expect: { kind: 'look', part: 'subtype' } },
      { say: 'At the far right: the set symbol.', expect: { kind: 'look', part: 'set' } },
      { say: 'The rules text says what it does.', expect: { kind: 'look', part: 'text' } },
      { say: 'The quote is flavor text.', expect: { kind: 'look', part: 'flavor' } },
      { say: 'Bottom right: power and toughness.', expect: { kind: 'look', part: 'pt' } },
    ],
    hints: ['Click the glowing part.'],
    explain: 'Name and cost on top. Under the art, the card type, then its subtypes after the dash (a Dinosaur is a kind of creature). Then rules text, with reminder text in brackets, and italic flavor text that does nothing. Power is the damage it deals; toughness, what it takes to die.',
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
