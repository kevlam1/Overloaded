// The 1v1 puzzles (docs/puzzles-plan.md): you and one opponent. Each is proven by scripts/test-puzzles.mjs: the solution wins, each bait line leaves no
// win, and no win skips a key action. Cards and their behaviour come from the lessons' card table (shared/tutorial/lessons/index.mjs, CARDS); never type a
// card's id or stats here. Fields: shared/puzzles/format.mjs. lethal: the players whose life the goal takes to 0, so the solver can cut lines that
// can't deal that much (shared/puzzles/solver.mjs, damageBound).
const NEXT = { kind: 'next' };

export const PUZZLES = [
  {
    id: 'pump-the-open-one', stars: 1, pod: 2, lethal: ['opp'],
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
  {
    id: 'clear-the-way', stars: 1, pod: 2, lethal: ['opp'],
    title: 'Clear the way', aim: 'Take them from 5 to 0 this turn.',
    ideas: ['Remove the blocker before combat'],
    answers: [],
    bait: [],
    rules: [
      { cr: '506.4', quote: 'A permanent that’s removed from combat stops being an attacking, blocking, blocked, and/or unblocked creature.' },
      { cr: '509.1h', quote: 'An attacking creature with one or more creatures declared as blockers for it becomes a blocked creature.' },
    ],
    setup: {
      turn: 3, step: 'main1',
      you: { battlefield: [{ ref: 'mountain', name: 'Mountain' }, { ref: 'giant', name: 'Hill Giant' }, { ref: 'bears', name: 'Grizzly Bears' }], hand: [{ ref: 'shock', name: 'Shock' }] },
      opp: { life: 5, battlefield: [{ ref: 'elves', name: 'Llanowar Elves' }] },
    },
    goal: (state) => state.opp.life <= 0,
    fail: (state) => state.turn > 3,
    hints: ['Their Elves will block.', 'Shock first, then attack.'],
    explain: 'Shock the Elves first, and nothing can block: Giant 3 + Bears 2 = 5. Once a creature is blocked it stays blocked, so Shocking the Elves after blocks is too late.',
    solution: [
      { kind: 'tap', ref: 'mountain' }, { kind: 'cast', ref: 'shock', target: 'elves' }, { kind: 'pass' },
      NEXT, NEXT, { kind: 'attack', ref: 'giant' }, { kind: 'attack', ref: 'bears' }, NEXT, NEXT,
    ],
  },
  {
    id: 'a-deadly-ping', stars: 2, pod: 2, lethal: ['opp'],
    title: 'A deadly ping', aim: 'Take them from 5 to 0 this turn.',
    ideas: ['Equip the Collar on the pinger', 'A deathtouch ping kills their best blocker'],
    answers: [],
    bait: [],
    rules: [
      { cr: '702.2b', quote: 'A creature with toughness greater than 0 that’s been dealt damage by a source with deathtouch since the last time state-based actions were checked is destroyed.' },
      { cr: '702.6a', quote: 'Equip [cost]” means “[Cost]: Attach this permanent to target creature you control. Activate only as a sorcery.' },
      { cr: '305.2', quote: 'A player can normally play one land during their turn' },
    ],
    setup: {
      turn: 4, step: 'main1',
      you: {
        battlefield: [{ ref: 'mountain-1', name: 'Mountain' }, { ref: 'pyromancer', name: 'Prodigal Pyromancer' }, { ref: 'collar', name: 'Basilisk Collar' }, { ref: 'giant', name: 'Hill Giant' }, { ref: 'bears', name: 'Grizzly Bears' }],
        hand: [{ ref: 'mountain-2', name: 'Mountain' }],
      },
      opp: { life: 5, battlefield: [{ ref: 'baloth', name: 'Vigilant Baloth' }] },
    },
    goal: (state) => state.opp.life <= 0,
    fail: (state) => state.turn > 4,
    hints: ['The Collar gives deathtouch.', 'The Pyromancer’s 1 damage can carry it.'],
    explain: 'Play the Mountain to pay for the equip. With the Collar, the Pyromancer’s 1 damage has deathtouch and kills the Baloth. Then nothing blocks: Giant 3 + Bears 2 = 5.',
    solution: [
      { kind: 'play', ref: 'mountain-2' }, { kind: 'tap', ref: 'mountain-1' }, { kind: 'tap', ref: 'mountain-2' }, { kind: 'equip', ref: 'collar', on: 'pyromancer' },
      { kind: 'activate', ref: 'pyromancer', target: 'baloth' }, { kind: 'pass' },
      NEXT, NEXT, { kind: 'attack', ref: 'giant' }, { kind: 'attack', ref: 'bears' }, NEXT, NEXT,
    ],
  },
  {
    id: 'twice-as-hard', stars: 2, pod: 2, lethal: ['opp'],
    title: 'Twice as hard', aim: 'Take them from 12 to 0 this turn.',
    ideas: ['Double strike counts a pump twice', 'Wait for blocks'],
    answers: [],
    bait: [],
    rules: [
      { cr: '702.4b', quote: 'If at least one attacking or blocking creature has first strike or double strike as the combat damage step begins, the only creatures that assign combat damage in that step are those with first strike or double strike.' },
      { cr: '510.4', quote: 'Any creatures that remain in combat and have double strike deal combat damage a second time.' },
    ],
    setup: {
      turn: 4, step: 'main1',
      you: {
        battlefield: [{ ref: 'forest-1', name: 'Forest' }, { ref: 'ace', name: 'Fencing Ace' }, { ref: 'giant', name: 'Hill Giant' }],
        hand: [{ ref: 'forest-2', name: 'Forest' }, { ref: 'growth-1', name: 'Giant Growth' }, { ref: 'growth-2', name: 'Giant Growth' }],
      },
      opp: { life: 12, battlefield: [{ ref: 'wall', name: 'Wall of Stone' }] },
    },
    goal: (state) => state.opp.life <= 0,
    fail: (state) => state.turn > 4,
    hints: ['The Ace hits twice.', 'Which one will the Wall block?'],
    explain: 'They block the Giant, which hits harder. Then both Giant Growths go on the unblocked Ace: 7 power, twice, is 14. Pump first and the Wall blocks the Ace instead.',
    solution: [
      { kind: 'play', ref: 'forest-2' }, NEXT, NEXT, { kind: 'attack', ref: 'ace' }, { kind: 'attack', ref: 'giant' }, NEXT,
      { kind: 'tap', ref: 'forest-1' }, { kind: 'cast', ref: 'growth-1', target: 'ace' }, { kind: 'pass' },
      { kind: 'tap', ref: 'forest-2' }, { kind: 'cast', ref: 'growth-2', target: 'ace' }, { kind: 'pass' }, NEXT, NEXT,
    ],
  },
  {
    id: 'draw-out-the-counter', stars: 3, pod: 2, lethal: ['opp'],
    title: 'Draw out the counter', aim: 'Take them from 6 to 0 this turn.',
    ideas: ['Let the counter take a cheap spell', 'Pump the one they don’t block'],
    answers: ['Counterspell on your first spell.'],
    bait: [{ ref: 'growth', why: 'Cast first, Giant Growth is countered.', line: [{ kind: 'tap', ref: 'forest' }, { kind: 'cast', ref: 'growth', target: 'bears' }] }],
    reactions: [{ who: 'opp', when: { kind: 'cast' }, do: [{ kind: 'tap', ref: 'island-1' }, { kind: 'tap', ref: 'island-2' }, { kind: 'cast', ref: 'counter', target: '$spell' }] }],
    rules: [
      { cr: '701.6a', quote: 'To counter a spell or ability means to cancel it, removing it from the stack.' },
      { cr: '305.2', quote: 'A player can normally play one land during their turn' },
    ],
    setup: {
      turn: 5, step: 'main1',
      you: {
        battlefield: [{ ref: 'mountain-1', name: 'Mountain' }, { ref: 'forest', name: 'Forest' }, { ref: 'bears', name: 'Grizzly Bears' }, { ref: 'piker', name: 'Goblin Piker' }],
        hand: [{ ref: 'mountain-2', name: 'Mountain' }, { ref: 'goblin', name: 'Raging Goblin' }, { ref: 'shock', name: 'Shock' }, { ref: 'growth', name: 'Giant Growth' }],
      },
      opp: { life: 6, battlefield: [{ ref: 'island-1', name: 'Island' }, { ref: 'island-2', name: 'Island' }, { ref: 'giant', name: 'Hill Giant' }], hand: [{ ref: 'counter', name: 'Counterspell' }] },
    },
    goal: (state) => state.opp.life <= 0,
    fail: (state) => state.turn > 5,
    hints: ['They counter only one spell.', 'Which spell can you spare?'],
    explain: 'Their one Counterspell takes your first spell, so make it a cheap one: the Goblin. Attack with the Bears and the Piker, Giant Growth the one they don’t block (5), and Shock them for the last 2.',
    solution: [
      { kind: 'play', ref: 'mountain-2' }, { kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'goblin' }, { kind: 'pass' },
      NEXT, NEXT, { kind: 'attack', ref: 'bears' }, { kind: 'attack', ref: 'piker' }, NEXT,
      { kind: 'tap', ref: 'forest' }, { kind: 'cast', ref: 'growth', target: 'piker' }, { kind: 'pass' },
      { kind: 'tap', ref: 'mountain-2' }, { kind: 'cast', ref: 'shock', target: 'opp' }, { kind: 'pass' }, NEXT,
    ],
  },
  {
    id: 'over-the-top', stars: 4, pod: 2, lethal: ['opp'],
    title: 'Over the top', aim: 'Take them from 8 to 0 this turn.',
    ideas: ['A deathtouch ping kills their reach blocker', 'Feed the counter your smallest spell', 'The Elves are mana this turn'],
    answers: ['Counterspell on your first spell.'],
    bait: [
      { ref: 'bolt', why: 'Cast first, Lightning Bolt is countered.', line: [{ kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'bolt', target: 'opp' }] },
      { ref: 'collar', why: 'On the Drake, the Whiptail still blocks it.', line: [{ kind: 'tap', ref: 'mountain-1' }, { kind: 'tap', ref: 'mountain-2' }, { kind: 'equip', ref: 'collar', on: 'drake' }] },
    ],
    reactions: [{ who: 'opp', when: { kind: 'cast' }, do: [{ kind: 'tap', ref: 'island-1' }, { kind: 'tap', ref: 'island-2' }, { kind: 'cast', ref: 'counter', target: '$spell' }] }],
    rules: [
      { cr: '702.2b', quote: 'A creature with toughness greater than 0 that’s been dealt damage by a source with deathtouch since the last time state-based actions were checked is destroyed.' },
      { cr: '702.9b', quote: 'A creature with flying can’t be blocked except by creatures with flying and/or reach.' },
      { cr: '701.6a', quote: 'To counter a spell or ability means to cancel it, removing it from the stack.' },
    ],
    setup: {
      turn: 6, step: 'main1',
      you: {
        battlefield: [{ ref: 'mountain-1', name: 'Mountain' }, { ref: 'mountain-2', name: 'Mountain' }, { ref: 'forest', name: 'Forest' }, { ref: 'elves', name: 'Llanowar Elves' },
          { ref: 'pyromancer', name: 'Prodigal Pyromancer' }, { ref: 'collar', name: 'Basilisk Collar' }, { ref: 'drake', name: 'Wind Drake' }],
        hand: [{ ref: 'mountain-3', name: 'Mountain' }, { ref: 'shock', name: 'Shock' }, { ref: 'bolt', name: 'Lightning Bolt' }, { ref: 'growth', name: 'Giant Growth' }],
      },
      opp: {
        life: 8,
        battlefield: [{ ref: 'island-1', name: 'Island' }, { ref: 'island-2', name: 'Island' }, { ref: 'whiptail', name: 'Grazing Whiptail' }, { ref: 'myr', name: 'Darksteel Myr' }],
        hand: [{ ref: 'counter', name: 'Counterspell' }],
      },
    },
    goal: (state) => state.opp.life <= 0,
    fail: (state) => state.turn > 6,
    hints: ['Only the Whiptail can block a flyer.', 'Their counter takes your first spell.', 'You need every mana.'],
    explain: 'Collar the Pyromancer and ping the Whiptail: deathtouch kills it, and nothing else can block the Drake. Shock first, so the Counterspell takes the smallest spell. Then Bolt them (3), and Giant Growth the Drake (5). The Elves tap for the last green.',
    solution: [
      { kind: 'play', ref: 'mountain-3' }, { kind: 'tap', ref: 'mountain-1' }, { kind: 'tap', ref: 'forest' }, { kind: 'equip', ref: 'collar', on: 'pyromancer' },
      { kind: 'activate', ref: 'pyromancer', target: 'whiptail' }, { kind: 'pass' },
      { kind: 'tap', ref: 'mountain-2' }, { kind: 'cast', ref: 'shock', target: 'opp' }, { kind: 'pass' },
      { kind: 'tap', ref: 'mountain-3' }, { kind: 'cast', ref: 'bolt', target: 'opp' }, { kind: 'pass' },
      NEXT, NEXT, { kind: 'attack', ref: 'drake' }, NEXT,
      { kind: 'tap', ref: 'elves' }, { kind: 'cast', ref: 'growth', target: 'drake' }, { kind: 'pass' }, NEXT,
    ],
  },
  {
    id: 'every-mana-counts', stars: 5, pod: 2, lethal: ['opp'],
    title: 'Every mana counts', aim: 'Take them from 13 to 0 this turn.',
    ideas: ['Feed the counter the Goblin', 'Kill the Whiptail with a ping, not a spell', 'The Elves are your only green'],
    answers: ['Counterspell on your first spell.', 'Giant Growth if a spell targets the Whiptail.'],
    bait: [
      { ref: 'shock', why: 'Cast first, Shock is countered.', line: [{ kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'shock', target: 'opp' }] },
      { ref: 'collar', why: 'On the Drake, the Whiptail still blocks it.', line: [{ kind: 'tap', ref: 'mountain-1' }, { kind: 'tap', ref: 'mountain-2' }, { kind: 'equip', ref: 'collar', on: 'drake' }] },
      { ref: 'hammer', why: 'At the Whiptail, it meets their Giant Growth.', line: [{ kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'goblin' }, { kind: 'pass' }, { kind: 'tap', ref: 'mountain-2' }, { kind: 'tap', ref: 'mountain-3' }, { kind: 'cast', ref: 'hammer', target: 'whiptail' }] },
    ],
    reactions: [
      { who: 'opp', when: { kind: 'cast' }, do: [{ kind: 'tap', ref: 'island-1' }, { kind: 'tap', ref: 'island-2' }, { kind: 'cast', ref: 'counter', target: '$spell' }] },
      { who: 'opp', when: { kind: 'cast', target: 'whiptail' }, do: [{ kind: 'tap', ref: 'their-forest' }, { kind: 'cast', ref: 'their-growth', target: 'whiptail' }] },
    ],
    rules: [
      { cr: '702.2b', quote: 'A creature with toughness greater than 0 that’s been dealt damage by a source with deathtouch since the last time state-based actions were checked is destroyed.' },
      { cr: '702.9b', quote: 'A creature with flying can’t be blocked except by creatures with flying and/or reach.' },
      { cr: '701.6a', quote: 'To counter a spell or ability means to cancel it, removing it from the stack.' },
    ],
    setup: {
      turn: 7, step: 'main1',
      you: {
        battlefield: [{ ref: 'mountain-1', name: 'Mountain' }, { ref: 'mountain-2', name: 'Mountain' }, { ref: 'mountain-3', name: 'Mountain' },
          { ref: 'mountain-5', name: 'Mountain' }, { ref: 'mountain-6', name: 'Mountain' }, { ref: 'mountain-7', name: 'Mountain' },
          { ref: 'elves', name: 'Llanowar Elves' }, { ref: 'pyromancer', name: 'Prodigal Pyromancer' }, { ref: 'collar', name: 'Basilisk Collar' }, { ref: 'drake', name: 'Wind Drake' }],
        hand: [{ ref: 'mountain-8', name: 'Mountain' }, { ref: 'goblin', name: 'Raging Goblin' }, { ref: 'shock', name: 'Shock' }, { ref: 'hammer', name: 'Volcanic Hammer' },
          { ref: 'bolt', name: 'Lightning Bolt' }, { ref: 'growth', name: 'Giant Growth' }],
      },
      opp: {
        life: 13,
        battlefield: [{ ref: 'island-1', name: 'Island' }, { ref: 'island-2', name: 'Island' }, { ref: 'their-forest', name: 'Forest' },
          { ref: 'whiptail', name: 'Grazing Whiptail' }, { ref: 'myr', name: 'Darksteel Myr' }],
        hand: [{ ref: 'counter', name: 'Counterspell' }, { ref: 'their-growth', name: 'Giant Growth' }],
      },
    },
    goal: (state) => state.opp.life <= 0,
    fail: (state) => state.turn > 7,
    hints: ['Which spell do you need least?', 'Their Giant Growth answers spells only.', 'You need all eight mana.'],
    explain: 'Cast the Goblin first: the Counterspell takes it, and your burn is safe. Collar the Pyromancer and ping the Whiptail: an ability, so their Giant Growth never comes, and deathtouch kills it. Then Shock (2), Volcanic Hammer (3) and Lightning Bolt (3) at them, and Giant Growth on the Drake with the Elves’ green (5): 13.',
    solution: [
      { kind: 'play', ref: 'mountain-8' }, { kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'goblin' }, { kind: 'pass' },
      { kind: 'tap', ref: 'mountain-5' }, { kind: 'tap', ref: 'mountain-6' }, { kind: 'equip', ref: 'collar', on: 'pyromancer' },
      { kind: 'activate', ref: 'pyromancer', target: 'whiptail' }, { kind: 'pass' },
      { kind: 'tap', ref: 'mountain-2' }, { kind: 'cast', ref: 'shock', target: 'opp' }, { kind: 'pass' },
      { kind: 'tap', ref: 'mountain-3' }, { kind: 'tap', ref: 'mountain-7' }, { kind: 'cast', ref: 'hammer', target: 'opp' }, { kind: 'pass' },
      { kind: 'tap', ref: 'mountain-8' }, { kind: 'cast', ref: 'bolt', target: 'opp' }, { kind: 'pass' },
      NEXT, NEXT, { kind: 'attack', ref: 'drake' }, NEXT,
      { kind: 'tap', ref: 'elves' }, { kind: 'cast', ref: 'growth', target: 'drake' }, { kind: 'pass' }, NEXT,
    ],
  },
];
