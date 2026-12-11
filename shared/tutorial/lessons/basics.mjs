// Basics lessons (docs/tutorial-plan.md, category 1). Lesson format: shared/tutorial/runner.mjs. Card fields i, t, m, k, pt, mn are copied from
// the card list (scripts/test-tutorial-cards.mjs compares them); spell and grant say what the card does in the tutorial.

export const CARDS = {
  Forest: { i: '2e781bfd-f8cb-4d20-b977-4359f3a21311', t: 'Basic Land — Forest', m: '', k: [], mn: ['G'] },
  'Grizzly Bears': { i: '409f9b88-f03e-40b6-9883-68c14c37c0de', t: 'Creature — Bear', m: '{1}{G}', k: [], pt: '2/2' },
};

export const LESSONS = [
  {
    id: 'basics-cast-creature', category: 'basics', level: 1, kind: 'locked',
    title: 'Cast a creature', teaches: 'Tap lands for mana, then cast.',
    rules: [
      { cr: '601.2', quote: 'To cast a spell is to take it from where it is (usually the hand), put it on the stack, and pay its costs' },
      { cr: '302.6', quote: 'A creature can’t attack unless it has been under its controller’s control continuously since their most recent turn began.' },
    ],
    setup: { step: 'main1', you: { hand: ['Grizzly Bears'], battlefield: [{ ref: 'forest-1', name: 'Forest' }, { ref: 'forest-2', name: 'Forest' }] } },
    steps: [
      { say: 'Tap a Forest for {G}.', expect: { kind: 'tap', ref: 'forest-1' } },
      { say: 'Tap the other Forest.', expect: { kind: 'tap', ref: 'forest-2' } },
      { say: 'Cast Grizzly Bears.', expect: { kind: 'cast', ref: 'grizzly-bears' } },
      { say: 'Pass: it resolves.', expect: { kind: 'pass' } },
    ],
    hints: ['Bears costs {1}{G}.'],
    explain: 'Bears costs {1}{G}: two mana, one of it green. It goes on the stack, then resolves onto the battlefield summoning sick: it can attack next turn.',
    solution: [{ kind: 'tap', ref: 'forest-1' }, { kind: 'tap', ref: 'forest-2' }, { kind: 'cast', ref: 'grizzly-bears' }, { kind: 'pass' }],
  },
];
