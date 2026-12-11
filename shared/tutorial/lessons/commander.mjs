// Commander lessons (docs/tutorial-plan.md, category 6; 40 life). Lesson format: shared/tutorial/runner.mjs. Card fields i, t, m, k, pt, mn are
// copied from the card list (scripts/test-tutorial-cards.mjs compares them).

export const CARDS = {
  Plains: { i: '09ac862f-0a51-44dd-b86f-9412b8218b13', t: 'Basic Land — Plains', m: '', k: [], mn: ['W'] },
  'Isamaru, Hound of Konda': { i: '6afead32-3542-44c4-82d6-b6a81beb9f90', t: 'Legendary Creature — Dog', m: '{W}', k: [], pt: '2/2' },
};

const commanderBoard = {
  step: 'main1',
  you: { life: 40, command: [{ ref: 'isamaru', name: 'Isamaru, Hound of Konda' }], battlefield: [{ ref: 'plains', name: 'Plains' }] },
  opp: { life: 40 },
};

export const LESSONS = [
  {
    id: 'cmd-cast-commander', category: 'commander', level: 1, kind: 'locked',
    title: 'Cast your commander', teaches: 'Your commander waits in the command zone.',
    rules: [
      { cr: '903.6', quote: 'At the start of the game, each player puts their commander from their deck face up into the command zone.' },
      { cr: '903.8', quote: 'A player may cast a commander they own from the command zone.' },
      { cr: '302.6', quote: 'A creature can’t attack unless it has been under its controller’s control continuously since their most recent turn began.' },
    ],
    setup: commanderBoard,
    steps: [
      { say: 'Tap your Plains for {W}.', expect: { kind: 'tap', ref: 'plains' } },
      { say: 'Cast Isamaru from the command zone.', expect: { kind: 'cast', ref: 'isamaru' } },
      { say: 'Pass: Isamaru resolves.', expect: { kind: 'pass' } },
    ],
    hints: ['Isamaru costs {W}.'],
    explain: 'Your commander starts the game in the command zone, and you can cast it from there like a card in hand. It arrives summoning sick, so it attacks next turn.',
    solution: [{ kind: 'tap', ref: 'plains' }, { kind: 'cast', ref: 'isamaru' }, { kind: 'pass' }],
  },
  {
    id: 'cmd-tax', category: 'commander', level: 2, kind: 'quiz',
    title: 'Commander tax', teaches: 'Each recast costs {2} more.',
    rules: [
      { cr: '903.8', quote: 'A commander cast from the command zone costs an additional {2} for each previous time the player casting it has cast it from the command zone that game.' },
    ],
    setup: commanderBoard,
    question: 'You cast Isamaru twice before. What does it cost now?', choices: ['{W}', '{2}{W}', '{4}{W}'], answer: 2,
    hints: ['{2} more per earlier cast.'],
    explain: 'Two earlier casts from the command zone add {2} each, so {W} becomes {4}{W}. Casts from your hand don’t count.',
    solution: [{ kind: 'answer', pick: 2 }],
  },
  {
    id: 'cmd-zone-choice', category: 'commander', level: 2, kind: 'quiz',
    title: 'When your commander dies', teaches: 'It dies first, then may go to the command zone.',
    rules: [
      { cr: '903.9a', quote: 'If a commander is in a graveyard or in exile and that object was put into that zone since the last time state-based actions were checked, its owner may put it into the command zone.' },
      { cr: '903.9b', quote: 'If a commander would be put into its owner’s hand or library from anywhere, its owner may put it into the command zone instead.' },
    ],
    setup: commanderBoard,
    question: 'Your commander dies. Where does it go first?', choices: ['The graveyard', 'The command zone', 'Your hand'], answer: 0,
    hints: ['Dying means the graveyard.'],
    explain: 'It goes to the graveyard, so it really died. Then you may move it to the command zone. Going to your hand or library is replaced instead: it can go straight to the command zone.',
    solution: [{ kind: 'answer', pick: 0 }],
  },
];
