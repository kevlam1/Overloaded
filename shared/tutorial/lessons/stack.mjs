// Stack and timing lessons (docs/tutorial-plan.md, category 3). Lesson format: shared/tutorial/runner.mjs. Card fields i, t, m, k, pt, mn are
// copied from the card list (scripts/test-tutorial-cards.mjs compares them); spell says what the card does in the tutorial.

export const CARDS = {
  Forest: { i: '2e781bfd-f8cb-4d20-b977-4359f3a21311', t: 'Basic Land — Forest', m: '', k: [], mn: ['G'] },
  Mountain: { i: '85177bd7-6c50-48da-b692-ae5fe7bd357c', t: 'Basic Land — Mountain', m: '', k: [], mn: ['R'] },
  Island: { i: '1335d293-3dd2-4f13-bd2c-22181f4528ee', t: 'Basic Land — Island', m: '', k: [], mn: ['U'] },
  'Grizzly Bears': { i: '409f9b88-f03e-40b6-9883-68c14c37c0de', t: 'Creature — Bear', m: '{1}{G}', k: [], pt: '2/2' },
  'Hill Giant': { i: '14c2be6a-9ca6-4d3a-8dd0-db4ea40799f8', t: 'Creature — Giant', m: '{3}{R}', k: [], pt: '3/3' },
  Shock: { i: 'b23900fb-efe9-43ab-9f67-4545dd01fb9c', t: 'Instant', m: '{R}', k: [], spell: { speed: 'instant', target: 'any', effect: { damage: 2 } } },
  'Giant Growth': { i: 'fd1f95bf-48ea-455a-8a6c-0249b11c8900', t: 'Instant', m: '{G}', k: [], spell: { speed: 'instant', target: 'creature', effect: { pump: [3, 3] } } },
  Counterspell: { i: '4f616706-ec97-4923-bb1e-11a69fbaa1f8', t: 'Instant', m: '{U}{U}', k: [], spell: { speed: 'instant', target: 'spell', effect: { counter: true } } },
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
      { say: 'Pass: Giant Growth resolves first.', expect: { kind: 'pass' } },
      { say: 'Pass: now Shock resolves.', expect: { kind: 'pass' } },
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
      { say: 'They Shock it! Pass.', expect: { kind: 'pass' } },
      { say: 'Pass: Giant Growth has no target.', expect: { kind: 'pass' } },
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
      { say: 'Pass: the Giant is countered.', expect: { kind: 'pass' } },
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
];
