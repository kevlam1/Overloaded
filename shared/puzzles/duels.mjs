// The 1v1 puzzles (docs/puzzles-plan.md): you and one opponent. Each is proven by scripts/test-puzzles.mjs: the solution wins, each bait line leaves no
// win, and no win skips a key action. Cards and their behaviour come from the lessons' card table (shared/tutorial/lessons/index.mjs, CARDS); never type a
// card's id or stats here. Fields: shared/puzzles/format.mjs.
const NEXT = { kind: 'next' };

export const PUZZLES = [
  {
    id: 'pump-the-open-one', stars: 1, pod: 2,
    title: 'The open lane', aim: 'Take them from 4 to 0 this turn.',
    ideas: ['Pump the one they don’t block'],
    answers: [],
    bait: [],
    rules: [
      { cr: '509.1a', quote: 'The defending player chooses which creatures they control, if any, will block.' },
      { cr: '304.1', quote: 'A player who has priority may cast an instant card from their hand.' },
    ],
    setup: {
      turn: 3, step: 'main1',
      you: {
        battlefield: [{ ref: 'forest', name: 'Forest' }, { ref: 'bears', name: 'Grizzly Bears' }, { ref: 'elves', name: 'Llanowar Elves' }],
        hand: [{ ref: 'growth', name: 'Giant Growth' }],
      },
      opp: { life: 4, battlefield: [{ ref: 'giant', name: 'Hill Giant' }] },
    },
    goal: (state) => state.opp.life <= 0,
    fail: (state) => state.turn > 3,
    hints: ['Attack with both.', 'Wait for their block.'],
    explain: 'They block the Bears, the bigger threat. Giant Growth on the Elves after blocks: 4 damage. Pump first and they just block the big one.',
    solution: [
      NEXT, NEXT, { kind: 'attack', ref: 'bears' }, { kind: 'attack', ref: 'elves' }, NEXT,
      { kind: 'tap', ref: 'forest' }, { kind: 'cast', ref: 'growth', target: 'elves' }, { kind: 'pass' }, NEXT,
    ],
  },
];
