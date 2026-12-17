// Stack and timing lessons (docs/tutorial-plan.md, category 3). Lesson format: shared/tutorial/runner.mjs. Card fields i, t, m, k, pt, mn
// come from the card list (shared/tutorial/card-data.mjs); spell says what the card does in the tutorial.

export const CARDS = {
  'Monastery Swiftspear': {},
  Forest: {},
  Mountain: {},
  Island: {},
  'Grizzly Bears': {},
  'Hill Giant': {},
  'Llanowar Elves': {},
  'Volcanic Hammer': { spell: { speed: 'sorcery', target: 'any', effect: { damage: 3 } } },
  Shock: { spell: { speed: 'instant', target: 'any', effect: { damage: 2 } } },
  'Giant Growth': { spell: { speed: 'instant', target: 'creature', effect: { pump: [3, 3] } } },
  Counterspell: { spell: { speed: 'instant', target: 'spell', effect: { counter: true } } },
  'Liliana of the Veil': {},
  'Prodigal Pyromancer': { ability: { cost: '{T}', target: 'any', effect: { damage: 1 }, label: '1 damage' } },
  'Giant Growth': { spell: { speed: 'instant', target: 'creature', effect: { pump: [3, 3] } } },
  'Lightning Bolt': { spell: { speed: 'instant', target: 'any', effect: { damage: 3 } } },
  Twincast: { spell: { speed: 'instant', target: 'spell', effect: {} } }, // (quiz only: the tutorial has no copy effect, and a quiz allows only an answer)
};

export const LESSONS = [
  {
    id: 'stack-lifo', category: 'stack', level: 1, kind: 'locked',
    title: 'Respond to a spell', teaches: 'The last spell cast resolves first.',
    rules: [
      { cr: '405.2', quote: 'Each time an object is put on the stack, it’s put on top of all objects already there.' },
      { cr: '405.5', quote: 'When all players pass in succession, the top (last-added) spell or ability on the stack resolves.' },
      { cr: '117.7', quote: 'the new spell or ability has been cast or activated “in response to” the earlier spell or ability. The new spell or ability will resolve first.' },
    ],
    setup: {
      step: 'main1',
      you: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }, { ref: 'forest', name: 'Forest' }], hand: [{ ref: 'growth', name: 'Giant Growth' }] },
      opp: { battlefield: [{ ref: 'mountain', name: 'Mountain' }], hand: [{ ref: 'shock', name: 'Shock' }] },
      opening: [{ kind: 'tap', ref: 'mountain' }, { kind: 'cast', ref: 'shock', target: 'bears' }],
    },
    steps: [
      { say: 'They Shock your Bears! Tap your Forest.', expect: { kind: 'tap', ref: 'forest' } },
      { say: 'Respond: Giant Growth on Bears.', expect: { kind: 'cast', ref: 'growth', target: 'bears' } },
      { say: 'Resolve: Giant Growth goes first.', expect: { kind: 'pass' } },
      { say: 'Resolve again: now the Shock.', expect: { kind: 'pass' } },
    ],
    hints: ['Cast on top of the Shock.'],
    explain: 'Giant Growth went on top of Shock, so it resolved first. Bears became 5/5, then took 2 damage and lived.',
    solution: [{ kind: 'tap', ref: 'forest' }, { kind: 'cast', ref: 'growth', target: 'bears' }, { kind: 'pass' }, { kind: 'pass' }],
  },
  {
    id: 'stack-fizzle', category: 'stack', level: 2, kind: 'locked',
    title: 'Target gone', teaches: 'No legal target: the spell does nothing.',
    rules: [
      { cr: '608.2b', quote: 'If all its targets, for every instance of the word “target,” are now illegal, the spell or ability doesn’t resolve.' },
      { cr: '117.7', quote: 'The new spell or ability will resolve first.' },
    ],
    setup: {
      step: 'main1',
      you: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }, { ref: 'forest', name: 'Forest' }], hand: [{ ref: 'growth', name: 'Giant Growth' }] },
      opp: { battlefield: [{ ref: 'mountain', name: 'Mountain' }], hand: [{ ref: 'shock', name: 'Shock' }] },
    },
    steps: [
      { say: 'Tap your Forest.', expect: { kind: 'tap', ref: 'forest' } },
      { say: 'Giant Growth on Bears.', expect: { kind: 'cast', ref: 'growth', target: 'bears' }, then: [{ kind: 'tap', ref: 'mountain' }, { kind: 'cast', ref: 'shock', target: 'bears' }] },
      { say: 'They Shock it! Click Resolve.', expect: { kind: 'pass' } },
      { say: 'Resolve: Giant Growth has no target.', expect: { kind: 'pass' } },
    ],
    hints: ['Their Shock is on top.'],
    explain: 'Shock went on top, so it resolved first and Bears died. When Giant Growth tried to resolve, its target was gone, so it did nothing.',
    solution: [{ kind: 'tap', ref: 'forest' }, { kind: 'cast', ref: 'growth', target: 'bears' }, { kind: 'pass' }, { kind: 'pass' }],
  },
  {
    id: 'stack-counterspell', category: 'stack', level: 2, kind: 'locked',
    title: 'Counter a spell', teaches: 'A countered spell never resolves.',
    rules: [
      { cr: '701.6a', quote: 'To counter a spell or ability means to cancel it, removing it from the stack. It doesn’t resolve and none of its effects occur.' },
      { cr: '117.7', quote: 'The new spell or ability will resolve first.' },
    ],
    setup: {
      active: 'opp', step: 'main1',
      you: { battlefield: [{ ref: 'island-1', name: 'Island' }, { ref: 'island-2', name: 'Island' }], hand: [{ ref: 'counter', name: 'Counterspell' }] },
      opp: {
        battlefield: [{ ref: 'mountain-1', name: 'Mountain' }, { ref: 'mountain-2', name: 'Mountain' }, { ref: 'mountain-3', name: 'Mountain' }, { ref: 'mountain-4', name: 'Mountain' }],
        hand: [{ ref: 'giant', name: 'Hill Giant' }],
      },
      opening: [
        { kind: 'tap', ref: 'mountain-1' }, { kind: 'tap', ref: 'mountain-2' }, { kind: 'tap', ref: 'mountain-3' }, { kind: 'tap', ref: 'mountain-4' },
        { kind: 'cast', ref: 'giant' },
      ],
    },
    steps: [
      { say: 'They cast Hill Giant. Tap an Island.', expect: { kind: 'tap', ref: 'island-1' } },
      { say: 'Tap the other Island.', expect: { kind: 'tap', ref: 'island-2' } },
      { say: 'Counterspell the Giant.', expect: { kind: 'cast', ref: 'counter', target: 'giant' } },
      { say: 'Resolve: the Giant is countered.', expect: { kind: 'pass' } },
    ],
    hints: ['Counterspell costs {U}{U}.'],
    explain: 'Hill Giant was still on the stack. Counterspell went on top, resolved first and countered it, so the Giant went to the graveyard and never hit the battlefield.',
    solution: [{ kind: 'tap', ref: 'island-1' }, { kind: 'tap', ref: 'island-2' }, { kind: 'cast', ref: 'counter', target: 'giant' }, { kind: 'pass' }],
  },
  {
    id: 'stack-priority', category: 'stack', level: 2, kind: 'quiz',
    title: 'Who acts next?', teaches: 'After you cast, you act again first.',
    rules: [
      { cr: '117.3c', quote: 'If a player has priority when they cast a spell, activate an ability, or take a special action, that player receives priority afterward.' },
      { cr: '117.4', quote: 'If all players pass in succession (that is, if all players pass without taking any actions in between passing), the spell or ability on top of the stack resolves' },
      { cr: '117.3b', quote: 'The active player receives priority after a spell or ability (other than a mana ability) resolves.' },
    ],
    setup: {
      step: 'main1',
      you: { battlefield: [{ ref: 'mountain', name: 'Mountain' }], hand: [{ ref: 'shock', name: 'Shock' }] },
      opp: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }] },
    },
    question: 'You cast Shock. Who may act next?', choices: ['You', 'Your opponent', 'No one: it resolves'], answer: 0,
    hints: ['Casting keeps priority.'],
    explain: 'After you cast, you get priority again, so you could add more spells. It resolves only when both players pass in a row. Then the active player gets priority.',
    solution: [{ kind: 'answer', pick: 0 }],
  },
  {
    id: 'stack-no-response-to-land', category: 'stack', level: 1, kind: 'quiz',
    title: 'Responding to a land', teaches: 'Playing a land skips the stack.',
    rules: [
      { cr: '116.2a', quote: 'Playing a land is a special action.' },
      { cr: '405.6d', quote: 'Special actions don’t use the stack; they happen immediately.' },
    ],
    setup: {
      step: 'main1',
      you: { hand: [{ ref: 'forest', name: 'Forest' }] },
      opp: { battlefield: [{ ref: 'mountain', name: 'Mountain' }], hand: [{ ref: 'shock', name: 'Shock' }] },
    },
    question: 'You play a Forest. Can they respond to it?', choices: ['Yes, with an instant', 'No, it skips the stack'], answer: 1,
    hints: ['Does a land use the stack?'],
    explain: 'Playing a land is a special action. It never goes on the stack, so there is nothing to respond to.',
    solution: [{ kind: 'answer', pick: 1 }],
  },
  {
    id: 'stack-sorcery-needs-empty', category: 'stack', level: 1, kind: 'quiz',
    title: 'Sorceries wait', teaches: 'A sorcery needs your main phase and an empty stack.',
    rules: [
      { cr: '307.1', quote: 'A player who has priority may cast a sorcery card from their hand during a main phase of their turn when the stack is empty.' },
    ],
    setup: {
      step: 'main1',
      you: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }, { ref: 'mountain-1', name: 'Mountain' }, { ref: 'mountain-2', name: 'Mountain' }], hand: [{ ref: 'hammer', name: 'Volcanic Hammer' }] },
      opp: { battlefield: [{ ref: 'mountain', name: 'Mountain' }], hand: [{ ref: 'shock', name: 'Shock' }] },
      opening: [{ kind: 'tap', ref: 'mountain' }, { kind: 'cast', ref: 'shock', target: 'bears' }],
    },
    question: 'Their Shock is on the stack. Cast your Hammer?', choices: ['Yes, in response', 'No, the stack must be empty', 'Only at their end step'], answer: 1,
    hints: ['Volcanic Hammer is a sorcery.'],
    explain: 'A sorcery can only be cast in your main phase with nothing on the stack, so you can’t answer a spell with it. Only instants (and abilities) can respond.',
    solution: [{ kind: 'answer', pick: 1 }],
  },
  {
    id: 'stack-trigger-response', category: 'stack', level: 2, kind: 'quiz',
    title: 'Triggers use the stack', teaches: 'A trigger goes on the stack above its cause.',
    rules: [
      { cr: '702.108a', quote: 'Prowess is a triggered ability. “Prowess” means “Whenever you cast a noncreature spell, this creature gets +1/+1 until end of turn.”' },
      { cr: '603.3', quote: 'Once an ability has triggered, its controller puts it on the stack as an object that’s not a card the next time a player would receive priority.' },
    ],
    setup: {
      step: 'main1',
      you: { battlefield: [{ ref: 'swiftspear', name: 'Monastery Swiftspear' }, { ref: 'mountain', name: 'Mountain' }], hand: [{ ref: 'shock', name: 'Shock' }] },
    },
    question: 'You cast Shock. What resolves first?', choices: ['Shock', 'The prowess trigger', 'Both at once'], answer: 1,
    hints: ['Last in, first out.'],
    explain: 'Casting Shock triggers prowess. The trigger goes on the stack on top of Shock, so it resolves first: the Swiftspear is 2/3 before Shock deals its damage. Either player can respond to each one.',
    solution: [{ kind: 'answer', pick: 1 }],
  },
  {
    id: 'stack-no-response-to-mana', category: 'stack', level: 1, kind: 'quiz',
    title: 'Responding to mana', teaches: 'Mana abilities don’t use the stack.',
    rules: [
      { cr: '605.3b', quote: 'An activated mana ability doesn’t go on the stack, so it can’t be targeted, countered, or otherwise responded to.' },
    ],
    setup: {
      turn: 2, active: 'opp', step: 'main1',
      you: { battlefield: [{ ref: 'mountain', name: 'Mountain' }], hand: [{ ref: 'shock', name: 'Shock' }] },
      opp: { battlefield: [{ ref: 'forest', name: 'Forest' }, { ref: 'elves', name: 'Llanowar Elves' }] },
    },
    question: 'They tap the Forest for mana. Respond?', choices: ['Yes, Shock the Elves first', 'No, mana skips the stack'], answer: 1,
    hints: ['Tapping for mana is instant.'],
    explain: 'Tapping for mana happens at once, with no stack, so there is nothing to respond to. You can respond to the spell they cast with that mana.',
    solution: [{ kind: 'answer', pick: 1 }],
  },
  {
    id: 'stack-loyalty-once', category: 'stack', level: 1, kind: 'quiz',
    title: 'Liliana twice?', teaches: 'How often can a planeswalker use an ability?',
    rules: [
      { cr: '606.3', quote: 'A player may activate a loyalty ability of a permanent they control any time they have priority and the stack is empty during a main phase of their turn' },
      { cr: '606.3', quote: 'but only if no player has previously activated a loyalty ability of that permanent that turn.' },
    ],
    setup: { step: 'main1', you: { battlefield: [{ ref: 'liliana', name: 'Liliana of the Veil' }] }, opp: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }, { ref: 'giant', name: 'Hill Giant' }] } },
    question: 'You used Liliana’s −2 this turn. Use it again?', choices: ['Yes, she has loyalty left', 'No, one ability a turn'], answer: 1,
    hints: ['Loyalty isn’t the limit.'],
    explain: 'A planeswalker can use one loyalty ability each turn, and only in your main phase with an empty stack, like a sorcery. Liliana already used her −2, so she waits for your next turn.',
    solution: [{ kind: 'answer', pick: 1 }],
  },
  {
    id: 'stack-ability-outlives', category: 'stack', level: 2, kind: 'locked',
    title: 'Kill the Pyromancer', teaches: 'Does killing a creature stop its ability?',
    rules: [
      { cr: '113.7a', quote: 'Once activated or triggered, an ability exists on the stack independently of its source. Destruction or removal of the source after that time won’t affect the ability.' },
      { cr: '602.2', quote: 'To activate an ability is to put it onto the stack and pay its costs, so that it will eventually resolve and have its effect.' },
    ],
    setup: {
      turn: 2, active: 'opp', step: 'main1',
      you: { battlefield: [{ ref: 'elves', name: 'Llanowar Elves' }, { ref: 'mountain', name: 'Mountain' }], hand: [{ ref: 'shock', name: 'Shock' }] },
      opp: { battlefield: [{ ref: 'pyromancer', name: 'Prodigal Pyromancer' }] },
      opening: [{ kind: 'activate', ref: 'pyromancer', target: 'elves' }],
    },
    steps: [
      { say: 'It pings your Elves! Tap your Mountain.', expect: { kind: 'tap', ref: 'mountain' } },
      { say: 'Shock the Pyromancer in response.', expect: { kind: 'cast', ref: 'shock', target: 'pyromancer' } },
      { say: 'Resolve: the Pyromancer dies.', expect: { kind: 'pass' } },
      { say: 'Now its ability. Resolve it.', expect: { kind: 'pass' } },
    ],
    hints: ['The ping is already on the stack.'],
    explain: 'Your Shock resolved first and the Pyromancer died, but its ability was already on the stack, on its own. It still dealt 1 damage, and the Elves died. Killing the source doesn’t stop what it already started.',
    solution: [{ kind: 'tap', ref: 'mountain' }, { kind: 'cast', ref: 'shock', target: 'pyromancer' }, { kind: 'pass' }, { kind: 'pass' }],
  },
  {
    id: 'stack-copy-not-cast', category: 'stack', level: 2, kind: 'quiz',
    title: 'Twincast copies their Bolt', picture: 'Twincast', teaches: 'Is a copy of a spell cast?',
    rules: [
      { cr: '707.10', quote: 'To copy a spell, activated ability, or triggered ability means to put a copy of it onto the stack; a copy of a spell isn’t cast and a copy of an activated ability isn’t activated.' },
      { cr: '112.1a', quote: 'A copy of a spell is also a spell, even if it has no card associated with it.' },
    ],
    setup: {
      turn: 2, active: 'opp', step: 'main1',
      you: { battlefield: [{ ref: 'island-1', name: 'Island' }, { ref: 'island-2', name: 'Island' }], hand: [{ ref: 'twincast', name: 'Twincast' }] },
      opp: { hand: [{ ref: 'bolt', name: 'Lightning Bolt' }] },
      opening: [{ kind: 'cast', ref: 'bolt', target: 'you', free: true }],
    },
    question: 'You Twincast their Bolt. Did you cast the copy?', choices: ['Yes: a spell you cast', 'No: it’s put on the stack', 'Only if you pay its {R}'], answer: 1,
    hints: ['Read Twincast: “copy”, not “cast”.'],
    explain: 'A copy of a spell is put on the stack, not cast. You pay none of its costs, and “whenever you cast” abilities don’t see it. It’s still a spell, so a Counterspell can counter it.',
    solution: [{ kind: 'answer', pick: 1 }],
  },
  {
    id: 'stack-mana-empties', category: 'stack', level: 1, kind: 'locked',
    title: 'Green mana in main 1', picture: 'Giant Growth', teaches: 'Does unspent mana wait for later?',
    rules: [
      { cr: '106.4', quote: 'Each player’s mana pool empties at the end of each step and phase, and the player is said to lose this mana.' },
    ],
    setup: {
      step: 'main1',
      you: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }, { ref: 'forest', name: 'Forest' }], hand: [{ ref: 'growth', name: 'Giant Growth' }] },
    },
    steps: [
      { say: 'Tap the Forest now, early.', expect: { kind: 'tap', ref: 'forest' } },
      { say: 'Next: go to combat.', expect: { kind: 'next' } },
      { say: 'The {G} is gone. Next step.', expect: { kind: 'next' } },
    ],
    hints: ['Watch the mana box.'],
    explain: 'The green mana left your pool when main 1 ended, and the Forest stays tapped, so Giant Growth can’t be cast this combat. Mana empties at the end of every step and phase: tap lands when you’re about to spend it.',
    solution: [{ kind: 'tap', ref: 'forest' }, { kind: 'next' }, { kind: 'next' }],
  },
];
