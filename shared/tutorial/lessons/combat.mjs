// Combat lessons (Kevin, 2026-12-12: "do all of it", the combat group Claude suggested: chump block, double block, a trick after blocks, a tapped
// creature can't block, and a whole turn to win). Lesson format: shared/tutorial/runner.mjs. Card fields i, t, m, k, pt, mn come from the card list
// (shared/tutorial/card-data.mjs); a card that another lesson file also uses is described exactly the same way here. Rule quotes are from the
// Comprehensive Rules effective 2026-11-06, read on 2026-12-12.

export const CARDS = {
  Forest: {},
  Mountain: {},
  'Grizzly Bears': {},
  'Llanowar Elves': {},
  'Raging Goblin': {},
  'Hill Giant': {},
  'Gray Ogre': {},
  'Goblin Piker': {},
  'Vigilant Baloth': {},
  Shock: { spell: { speed: 'instant', target: 'any', effect: { damage: 2 } } },
  'Giant Growth': { spell: { speed: 'instant', target: 'creature', effect: { pump: [3, 3] } } },
};

const NEXT = { kind: 'next' };
const gone = (state, who, uid) => state[who].graveyard.some((card) => card.uid === uid);
const pastDamage = (state) => ['damage', 'end-combat', 'main2', 'end', 'cleanup'].includes(state.step) || state.turn > 2;
const BLOCKING = { cr: '509.1a', quote: 'The defending player chooses which creatures they control, if any, will block. The chosen creatures must be untapped' };

export const LESSONS = [
  {
    id: 'combat-chump-block', category: 'combat', level: 1, kind: 'drill',
    title: 'Chump block', aim: 'Survive their attack.', teaches: 'A small blocker can save your life.',
    rules: [
      BLOCKING,
      { cr: '510.1c', quote: 'If exactly one creature is blocking it, it assigns all its combat damage to that creature.' },
    ],
    setup: {
      turn: 2, active: 'opp', step: 'blockers',
      you: { life: 5, battlefield: [{ ref: 'elves', name: 'Llanowar Elves' }] },
      opp: { battlefield: [{ ref: 'baloth', name: 'Vigilant Baloth' }] },
      combat: { attacks: { baloth: 'you' } },
    },
    goal: (state) => pastDamage(state) && state.you.life > 0,
    hints: ['5 damage, 5 life.', 'Block with the Elves.'],
    explain: 'The 5/5 would have dealt exactly 5, your whole life. Blocking with the 1/1 Elves cost you the Elves, but a blocked creature with no trample deals all its damage to the blocker, not to you.',
    solution: [{ kind: 'block', ref: 'elves', on: 'baloth' }, NEXT],
  },
  {
    id: 'combat-double-block', category: 'combat', level: 2, kind: 'drill',
    title: 'Double block', aim: 'Destroy their Hill Giant.', teaches: 'Two blockers add up their damage.',
    rules: [
      BLOCKING,
      { cr: '510.1c', quote: 'If two or more creatures are blocking it, it assigns its combat damage to those creatures divided as its controller chooses among them.' },
    ],
    setup: {
      turn: 2, active: 'opp', step: 'blockers',
      you: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }, { ref: 'elves', name: 'Llanowar Elves' }] },
      opp: { battlefield: [{ ref: 'giant', name: 'Hill Giant', tapped: true }] },
      combat: { attacks: { giant: 'you' } },
    },
    goal: (state) => gone(state, 'opp', 'giant'),
    fail: (state) => state.step !== 'blockers',
    hints: ['One blocker deals too little.', 'Block with both.'],
    explain: 'The Bears (2) and the Elves (1) dealt 3 together, enough for the 3/3 Giant. Its controller divided its 3 damage: 2 to the Bears and 1 to the Elves, so all three died.',
    solution: [{ kind: 'block', ref: 'bears', on: 'giant' }, { kind: 'block', ref: 'elves', on: 'giant' }, NEXT],
  },
  {
    id: 'combat-pump-after-blocks', category: 'combat', level: 2, kind: 'locked',
    title: 'A trick after blocks', teaches: 'Cast your trick once blockers are set.',
    rules: [
      { cr: '509.1h', quote: 'An attacking creature with one or more creatures declared as blockers for it becomes a blocked creature' },
      { cr: '304.1', quote: 'A player who has priority may cast an instant card from their hand.' },
    ],
    setup: {
      step: 'blockers',
      you: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears', tapped: true }, { ref: 'forest', name: 'Forest' }], hand: [{ ref: 'growth', name: 'Giant Growth' }] },
      opp: { battlefield: [{ ref: 'ogre', name: 'Gray Ogre' }] },
      combat: { attacks: { bears: 'opp' }, blocks: { ogre: 'bears' } },
    },
    steps: [
      { say: 'They blocked. Tap the Forest.', expect: { kind: 'tap', ref: 'forest' } },
      { say: 'Giant Growth your Bears.', expect: { kind: 'cast', ref: 'growth', target: 'bears' } },
      { say: 'Resolve Giant Growth.', expect: { kind: 'pass' } },
      { say: 'Next: combat damage.', expect: NEXT },
    ],
    hints: ['Blocks can’t change now.'],
    explain: 'They blocked to trade 2/2 for 2/2. Once blockers are set they can’t change, so your Giant Growth made the Bears 5/5: the Ogre died and your Bears lived. Tricks hit hardest after blocks.',
    solution: [{ kind: 'tap', ref: 'forest' }, { kind: 'cast', ref: 'growth', target: 'bears' }, { kind: 'pass' }, NEXT],
  },
  {
    id: 'combat-tapped-no-block', category: 'combat', level: 1, kind: 'drill',
    title: 'Tapped can’t block', aim: 'Take no damage.', teaches: 'Only untapped creatures can block.',
    rules: [BLOCKING],
    setup: {
      turn: 2, active: 'opp', step: 'blockers',
      you: { battlefield: [{ ref: 'giant', name: 'Hill Giant', tapped: true }, { ref: 'elves', name: 'Llanowar Elves' }] },
      opp: { battlefield: [{ ref: 'piker', name: 'Goblin Piker', tapped: true }] },
      combat: { attacks: { piker: 'you' } },
    },
    goal: (state) => pastDamage(state) && state.you.life === 20,
    fail: (state) => state.you.life < 20,
    hints: ['Your Giant is tapped.', 'Block with the Elves.'],
    explain: 'Your Hill Giant was tapped (it attacked on your turn), so it couldn’t block. The untapped Elves could: they traded with the 2/1 Piker. Attacking leaves a creature tapped for their turn, unless it has vigilance.',
    solution: [{ kind: 'block', ref: 'elves', on: 'piker' }, NEXT],
  },
  {
    id: 'combat-win-this-turn', category: 'combat', level: 3, kind: 'drill',
    title: 'Win this turn', aim: 'Take them from 8 to 0.', teaches: 'A whole turn: land, haste, attack, tricks.',
    rules: [
      { cr: '305.2', quote: 'A player can normally play one land during their turn' },
      { cr: '702.10b', quote: 'If a creature has haste, it can attack even if it hasn’t been controlled by its controller continuously since their most recent turn began.' },
      { cr: '304.1', quote: 'A player who has priority may cast an instant card from their hand.' },
    ],
    setup: {
      turn: 3, step: 'main1',
      you: {
        battlefield: [{ ref: 'mountain-1', name: 'Mountain' }, { ref: 'forest', name: 'Forest' }, { ref: 'bears', name: 'Grizzly Bears' }],
        hand: [{ ref: 'mountain-2', name: 'Mountain' }, { ref: 'goblin', name: 'Raging Goblin' }, { ref: 'growth', name: 'Giant Growth' }, { ref: 'shock', name: 'Shock' }],
      },
      opp: { life: 8 },
    },
    goal: (state) => state.opp.life <= 0,
    fail: (state) => state.turn > 3,
    hints: ['Every card counts.', 'Play the Mountain first.', 'The Goblin has haste.'],
    explain: 'Land first, for a third mana. The Goblin has haste, so it attacked the turn it came in. Bears 2 + Giant Growth 3 + Goblin 1 + Shock 2 = 8, exactly their life.',
    solution: [
      { kind: 'play', ref: 'mountain-2' }, { kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'goblin' }, { kind: 'pass' },
      NEXT, NEXT, { kind: 'attack', ref: 'bears' }, { kind: 'attack', ref: 'goblin' }, NEXT,
      { kind: 'tap', ref: 'forest' }, { kind: 'cast', ref: 'growth', target: 'bears' }, { kind: 'pass' },
      { kind: 'tap', ref: 'mountain-2' }, { kind: 'cast', ref: 'shock', target: 'opp' }, { kind: 'pass' }, NEXT,
    ],
  },
];
