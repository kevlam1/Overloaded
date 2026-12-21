// The Master puzzles (6 stars; docs/puzzles-plan.md, step 11; Kevin, 2026-12-21): a 1v1 and a pod that combine more ideas, bait and answers than
// 5 stars, with no more moves (STAR_RULES[6] in shared/puzzles/format.mjs). Proven like the others by scripts/test-puzzles.mjs. Cards and their
// behaviour come from the lessons' card table; never type a card's id or stats here.
const NEXT = { kind: 'next' };
// The pod helpers, the same as in shared/puzzles/pods.mjs.
const ALL_OUT = (state) => ['opp', 'opp2', 'opp3'].every((who) => state[who].life <= 0);
const LEAVES = { cr: '104.5', quote: 'If a player loses the game, that player leaves the game. If the game is a draw for a player, that player leaves the game. The multiplayer rules handle what happens when a player leaves the game; see rule 800.4.' };
const OWNED = { cr: '800.4a', quote: 'When a player leaves the game, all objects (see rule 109) owned by that player leave the game and any effects which give that player control of any objects or players end.' };

export const PUZZLES = [
  {
    id: 'four-answers', stars: 6, pod: 2, lethal: ['opp'],
    title: 'Four answers', aim: 'Take them from 12 to 0 this turn.',
    ideas: ['Feed the counter the Goblin', 'Their Growth can’t stop Pacifism', 'Make them spend the Bolt on the Drake', 'One mana short: no Ashcoat Bear'],
    answers: ['Counterspell on your first spell.', 'Lightning Bolt on a creature you pump.', 'Giant Growth if you target the Whiptail.', 'Ashcoat Bear when you attack, to block.'],
    bait: [
      { ref: 'growth', why: 'Giant Growth first, on the Drake.', line: [{ kind: 'tap', ref: 'forest' }, { kind: 'cast', ref: 'growth', target: 'drake' }] },
      { ref: 'mutagenic', why: 'Mutagenic Growth is the cheapest: feed it to the counter.', line: [{ kind: 'tap', ref: 'elves' }, { kind: 'cast', ref: 'mutagenic', target: 'scout' }] },
      { ref: 'scout', why: 'Their Bolt can’t target the hexproof Scout: pump it instead.', line: [{ kind: 'play', ref: 'mountain-2' }, { kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'goblin' }, { kind: 'pass' },
        { kind: 'tap', ref: 'plains-1' }, { kind: 'tap', ref: 'plains-2' }, { kind: 'cast', ref: 'pacifism', target: 'whiptail' }, { kind: 'pass' }, { kind: 'pass' },
        { kind: 'tap', ref: 'forest' }, { kind: 'cast', ref: 'growth', target: 'scout' }, { kind: 'pass' }] },
      { ref: 'shock', why: 'Shock first: they can’t block burn.', line: [{ kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'shock', target: 'opp' }] },
    ],
    reactions: [
      { who: 'opp', when: { kind: 'cast' }, do: [{ kind: 'tap', ref: 'their-island-1' }, { kind: 'tap', ref: 'their-island-2' }, { kind: 'cast', ref: 'their-counter', target: '$spell' }] },
      ...['drake', 'elves', 'goblin'].map((ref) => ({ who: 'opp', when: { kind: 'cast', target: ref }, do: [{ kind: 'tap', ref: 'their-mountain' }, { kind: 'cast', ref: 'their-bolt', target: ref }] })),
      { who: 'opp', when: { kind: 'cast', target: 'whiptail' }, do: [{ kind: 'tap', ref: 'their-forest-1' }, { kind: 'cast', ref: 'their-growth', target: 'whiptail' }] },
      ...[['their-forest-2', 'their-mountain'], ['their-forest-2', 'their-forest-1'], ['their-forest-1', 'their-mountain']].map((lands) => (
        { who: 'opp', when: { kind: 'attacks' }, do: [...lands.map((ref) => ({ kind: 'tap', ref })), { kind: 'cast', ref: 'their-bear' }] })),
    ],
    rules: [
      { cr: '701.6a', quote: 'To counter a spell or ability means to cancel it, removing it from the stack. It doesn’t resolve and none of its effects occur.' },
      { cr: '702.8a', quote: 'Flash is a static ability that functions in any zone from which you could play the card it’s on. “Flash” means “You may play this card any time you could cast an instant.”' },
      { cr: '601.2h', quote: 'The player pays the total cost. … Partial payments are not allowed. Unpayable costs can’t be paid.' },
    ],
    setup: {
      turn: 9, step: 'main1',
      you: {
        life: 1,
        battlefield: [{ ref: 'plains-1', name: 'Plains' }, { ref: 'plains-2', name: 'Plains' }, { ref: 'forest', name: 'Forest' }, { ref: 'mountain-1', name: 'Mountain' },
          { ref: 'elves', name: 'Llanowar Elves' }, { ref: 'scout', name: 'Gladecover Scout' }, { ref: 'drake', name: 'Wind Drake' }, { ref: 'budoka', name: 'Humble Budoka' }],
        hand: [{ ref: 'mountain-2', name: 'Mountain' }, { ref: 'goblin', name: 'Raging Goblin' }, { ref: 'pacifism', name: 'Pacifism' }, { ref: 'growth', name: 'Giant Growth' },
          { ref: 'mutagenic', name: 'Mutagenic Growth' }, { ref: 'shock', name: 'Shock' }],
      },
      opp: {
        life: 12,
        battlefield: [{ ref: 'their-island-1', name: 'Island' }, { ref: 'their-island-2', name: 'Island' }, { ref: 'their-mountain', name: 'Mountain' },
          { ref: 'their-forest-1', name: 'Forest' }, { ref: 'their-forest-2', name: 'Forest' }, { ref: 'whiptail', name: 'Grazing Whiptail' }],
        hand: [{ ref: 'their-counter', name: 'Counterspell' }, { ref: 'their-bolt', name: 'Lightning Bolt' }, { ref: 'their-growth', name: 'Giant Growth' }, { ref: 'their-bear', name: 'Ashcoat Bear' }],
      },
    },
    goal: (state) => state.opp.life <= 0,
    fail: (state) => state.turn > 9,
    hints: ['Which spell do you need least?', 'Each answer taps mana they need for the next.', 'Their Bolt can’t target the Scout. Is that good?', 'Ashcoat Bear costs {1}{G}. Count their lands.'],
    explain: 'Feed their Counterspell the Raging Goblin. Pacifism the Whiptail: their Giant Growth answers, but the Whiptail still can’t block, and a Forest is tapped. Giant Growth the Drake: their Bolt answers, and Mutagenic Growth (the Elves’ {G}) in response keeps it alive, a 7/7 flyer. Now they have one Forest: no Ashcoat Bear. Shock them, and the Scout, the Drake and the Budoka attack unblocked: 2 + 1 + 7 + 2 is 12.',
    solution: [
      { kind: 'play', ref: 'mountain-2' }, { kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'goblin' }, { kind: 'pass' },
      { kind: 'tap', ref: 'plains-1' }, { kind: 'tap', ref: 'plains-2' }, { kind: 'cast', ref: 'pacifism', target: 'whiptail' }, { kind: 'pass' }, { kind: 'pass' },
      { kind: 'tap', ref: 'forest' }, { kind: 'cast', ref: 'growth', target: 'drake' },
      { kind: 'tap', ref: 'elves' }, { kind: 'cast', ref: 'mutagenic', target: 'drake' }, { kind: 'pass' }, { kind: 'pass' }, { kind: 'pass' },
      { kind: 'tap', ref: 'mountain-2' }, { kind: 'cast', ref: 'shock', target: 'opp' }, { kind: 'pass' },
      NEXT, NEXT, { kind: 'attack', ref: 'scout' }, { kind: 'attack', ref: 'drake' }, { kind: 'attack', ref: 'budoka' }, NEXT, NEXT,
    ],
  },
  {
    id: 'the-whole-table', stars: 6, pod: 4, lethal: ['opp', 'opp2', 'opp3'],
    title: 'The whole table', aim: 'Take all three to 0 this turn.',
    ideas: ['Feed Ana’s counter the Goblin', 'Bolt Bo first: his Pacifism holds your Dreadmaw', 'Pump the Drake in answer to Bo’s Shock', 'Cy’s Pacifism holds Ana’s Wall: Cy goes last'],
    answers: ['Ana: Counterspell on your first spell.', 'Ana: Ashcoat Bear as you attack, to block.', 'Bo: Shock your Drake if you target him.'],
    bait: [
      { ref: 'bolt', why: 'Bolt Bo first thing.', line: [{ kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'bolt', target: 'opp2' }, { kind: 'pass' }, { kind: 'pass' }] },
      { ref: 'shock', why: 'Shock Cy first: she has only 2 life.', line: [{ kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'shock', target: 'opp3' }, { kind: 'pass' }] },
      { ref: 'growth', why: 'Giant Growth is the cheapest: feed it to the counter.', line: [{ kind: 'tap', ref: 'elves' }, { kind: 'cast', ref: 'growth', target: 'drake' }, { kind: 'pass' }] },
      { ref: 'drake', why: 'Let Bo’s Shock go: save the Growth for after blocks.', line: [{ kind: 'play', ref: 'mountain-3' }, { kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'goblin' }, { kind: 'pass' },
        { kind: 'tap', ref: 'mountain-2' }, { kind: 'cast', ref: 'bolt', target: 'opp2' }, { kind: 'pass' }, { kind: 'pass' }] },
    ],
    reactions: [
      { who: 'opp', when: { kind: 'cast' }, do: [{ kind: 'tap', ref: 'ana-island-1' }, { kind: 'tap', ref: 'ana-island-2' }, { kind: 'cast', ref: 'ana-counter', target: '$spell' }] },
      { who: 'opp', when: { kind: 'attacks' }, do: [{ kind: 'tap', ref: 'ana-forest-1' }, { kind: 'tap', ref: 'ana-forest-2' }, { kind: 'cast', ref: 'ana-bear' }] },
      { who: 'opp2', when: { kind: 'cast', target: 'opp2' }, do: [{ kind: 'tap', ref: 'bo-mountain' }, { kind: 'cast', ref: 'bo-shock', target: 'drake' }] },
    ],
    rules: [LEAVES, OWNED],
    setup: {
      turn: 10, step: 'main1',
      you: {
        battlefield: [{ ref: 'mountain-1', name: 'Mountain' }, { ref: 'mountain-2', name: 'Mountain' }, { ref: 'elves', name: 'Llanowar Elves' }, { ref: 'dreadmaw', name: 'Colossal Dreadmaw' },
          { ref: 'drake', name: 'Wind Drake' }, { ref: 'giant', name: 'Hill Giant' }, { ref: 'bears', name: 'Grizzly Bears' }],
        hand: [{ ref: 'mountain-3', name: 'Mountain' }, { ref: 'goblin', name: 'Raging Goblin' }, { ref: 'bolt', name: 'Lightning Bolt' }, { ref: 'shock', name: 'Shock' }, { ref: 'growth', name: 'Giant Growth' }],
      },
      opp: {
        name: 'Ana', life: 13,
        battlefield: [{ ref: 'ana-island-1', name: 'Island' }, { ref: 'ana-island-2', name: 'Island' }, { ref: 'ana-forest-1', name: 'Forest' }, { ref: 'ana-forest-2', name: 'Forest' }, { ref: 'ana-wall', name: 'Wall of Stone' }],
        hand: [{ ref: 'ana-counter', name: 'Counterspell' }, { ref: 'ana-bear', name: 'Ashcoat Bear' }],
      },
      opp2: { name: 'Bo', life: 3, battlefield: [{ ref: 'bo-mountain', name: 'Mountain' }, { ref: 'bo-pacifism', name: 'Pacifism', att: 'dreadmaw' }], hand: [{ ref: 'bo-shock', name: 'Shock' }] },
      opp3: { name: 'Cy', life: 2, battlefield: [{ ref: 'cy-pacifism', name: 'Pacifism', att: 'ana-wall' }] },
    },
    goal: ALL_OUT,
    fail: (state) => state.turn > 10,
    hints: ['Whose Pacifism is on what?', 'Ana’s counter takes only your first spell.', 'A pump cast in answer still counts in combat.', 'Ana’s Bear blocks only what attacks Ana.'],
    explain: 'Feed Ana’s Counterspell the Raging Goblin. Bolt Bo: his Pacifism holds your Dreadmaw and leaves with him. Bo Shocks your Drake in answer, so Giant Growth it in answer to that (the Elves’ green): it lives, and attacks as a 5/5 flyer. Cy’s Pacifism holds Ana’s Wall, so Cy stays in until blocks are done: the Bears attack her. The Dreadmaw, the Drake and the Giant attack Ana, and her Bear blocks the Giant. After blocks, Shock Ana: 6 + 5 + 2 is 13. (Or all attack Ana, and the Shock goes at Cy after blocks.)',
    solution: [
      { kind: 'play', ref: 'mountain-3' }, { kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'goblin' }, { kind: 'pass' },
      { kind: 'tap', ref: 'mountain-2' }, { kind: 'cast', ref: 'bolt', target: 'opp2' }, { kind: 'tap', ref: 'elves' }, { kind: 'cast', ref: 'growth', target: 'drake' },
      { kind: 'pass' }, { kind: 'pass' }, { kind: 'pass' },
      NEXT, NEXT, { kind: 'attack', ref: 'dreadmaw', target: 'opp' }, { kind: 'attack', ref: 'drake', target: 'opp' }, { kind: 'attack', ref: 'giant', target: 'opp' }, { kind: 'attack', ref: 'bears', target: 'opp3' },
      NEXT, { kind: 'pass' },
      { kind: 'tap', ref: 'mountain-3' }, { kind: 'cast', ref: 'shock', target: 'opp' }, { kind: 'pass' }, NEXT,
    ],
  },
];
