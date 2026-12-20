// New pod puzzles (you and three opponents), drafts for shared/puzzles/pods.mjs. A player at 0 leaves the game with everything they own
// (104.5, 800.4a; leaveGame in shared/tutorial/runner.mjs), and their answers stop.
const NEXT = { kind: 'next' };
const ALL_OUT = (state) => ['opp', 'opp2', 'opp3'].every((who) => state[who].life <= 0);
// NEXT, ALL_OUT and LEAVES are the same as at the top of shared/puzzles/pods.mjs (do not paste them twice).
const LEAVES = { cr: '104.5', quote: 'If a player loses the game, that player leaves the game. If the game is a draw for a player, that player leaves the game. The multiplayer rules handle what happens when a player leaves the game; see rule 800.4.' };
const OWNED = { cr: '800.4a', quote: 'When a player leaves the game, all objects (see rule 109) owned by that player leave the game and any effects which give that player control of any objects or players end. Then, if that player controlled any objects on the stack not represented by cards, those objects cease to exist.' };

export const PUZZLES = [
  {
    id: 'gone-with-cy', stars: 3, pod: 4, lethal: ['opp', 'opp2', 'opp3'],
    title: 'Gone with Cy', aim: 'Take all three to 0 this turn.',
    ideas: ['Cy’s Wall leaves the game with Cy', 'First strike takes Cy out mid-combat'],
    answers: ['Ana: Counterspell on a spell aimed at Cy.'],
    bait: [
      { ref: 'shock', why: 'Cy is at 2, so Shock Cy. Ana counters it.', line: [{ kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'shock', target: 'opp3' }] },
    ],
    reactions: [
      { who: 'opp', when: { kind: 'cast', target: 'opp3' }, do: [{ kind: 'tap', ref: 'ana-island-1' }, { kind: 'tap', ref: 'ana-island-2' }, { kind: 'cast', ref: 'ana-counter', target: '$spell' }] },
    ],
    rules: [
      LEAVES, OWNED,
      { cr: '702.19d', quote: 'If an attacking creature with trample or trample over planeswalkers is blocked, but there are no creatures blocking it when damage is assigned, its damage is assigned to the defending player' },
    ],
    setup: {
      turn: 6, step: 'main1',
      you: {
        battlefield: [{ ref: 'mountain-1', name: 'Mountain' },
          { ref: 'knight', name: 'Youthful Knight' }, { ref: 'dreadmaw', name: 'Colossal Dreadmaw' }, { ref: 'drake', name: 'Wind Drake' }],
        hand: [{ ref: 'mountain-2', name: 'Mountain' }, { ref: 'shock', name: 'Shock' }, { ref: 'bolt', name: 'Lightning Bolt' }],
      },
      opp: {
        name: 'Ana', life: 8,
        battlefield: [{ ref: 'ana-island-1', name: 'Island' }, { ref: 'ana-island-2', name: 'Island' }, { ref: 'ana-magic', name: 'Control Magic', att: 'cy-wall' },
          { ref: 'cy-wall', name: 'Wall of Stone', owner: 'opp3', ctl: 'ana-magic' }],
        hand: [{ ref: 'ana-counter', name: 'Counterspell' }],
      },
      opp2: { name: 'Bo', life: 5, battlefield: [{ ref: 'bo-whiptail', name: 'Grazing Whiptail' }] },
      opp3: { name: 'Cy', life: 2 },
    },
    goal: ALL_OUT,
    fail: (state) => state.turn > 6,
    hints: ['Whose Wall is it?', 'Ana guards Cy from spells, not from attacks.', 'First strike damage comes first.'],
    explain: 'Bolt and Shock Bo (5), and Bo leaves with the Whiptail. Attack Cy with the Youthful Knight and Ana with the Dreadmaw and the Drake. Ana’s only blocker is Cy’s Wall, and the Knight’s first strike takes Cy out before the other damage, so the Wall leaves the game with its owner. Blocking can’t save Ana: a trampler whose blocker is gone deals all its damage to the player. 6 and 2 is 8.',
    solution: [
      { kind: 'play', ref: 'mountain-2' }, { kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'bolt', target: 'opp2' }, { kind: 'pass' },
      { kind: 'tap', ref: 'mountain-2' }, { kind: 'cast', ref: 'shock', target: 'opp2' }, { kind: 'pass' },
      NEXT, NEXT, { kind: 'attack', ref: 'knight', target: 'opp3' }, { kind: 'attack', ref: 'dreadmaw', target: 'opp' }, { kind: 'attack', ref: 'drake', target: 'opp' }, NEXT, NEXT, NEXT,
    ],
  },
  {
    id: 'loan-from-bo', stars: 3, pod: 4, lethal: ['opp', 'opp2', 'opp3'],
    title: 'A loan from Bo', aim: 'Take all three to 0 this turn.',
    ideas: ['Bo’s Dreadmaw leaves the game with Bo', 'Ana’s Counterspell leaves with Ana'],
    answers: ['Ana: Counterspell on your first spell.'],
    bait: [
      { ref: 'bolt', why: 'Bo is at 3: Bolt him now.', line: [{ kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'bolt', target: 'opp2' }] },
    ],
    reactions: [
      { who: 'opp', when: { kind: 'cast' }, do: [{ kind: 'tap', ref: 'ana-island-1' }, { kind: 'tap', ref: 'ana-island-2' }, { kind: 'cast', ref: 'ana-counter', target: '$spell' }] },
    ],
    rules: [
      LEAVES, OWNED,
    ],
    setup: {
      turn: 7, step: 'main1',
      you: {
        battlefield: [{ ref: 'mountain-1', name: 'Mountain' },
          { ref: 'magic', name: 'Control Magic', att: 'bo-dreadmaw' }, { ref: 'bo-dreadmaw', name: 'Colossal Dreadmaw', owner: 'opp2', ctl: 'magic' },
          { ref: 'drake', name: 'Wind Drake' }, { ref: 'bears', name: 'Grizzly Bears' }],
        hand: [{ ref: 'mountain-2', name: 'Mountain' }, { ref: 'bolt', name: 'Lightning Bolt' }, { ref: 'shock', name: 'Shock' }],
      },
      opp: { name: 'Ana', life: 6, battlefield: [{ ref: 'ana-island-1', name: 'Island' }, { ref: 'ana-island-2', name: 'Island' }], hand: [{ ref: 'ana-counter', name: 'Counterspell' }] },
      opp2: { name: 'Bo', life: 3, battlefield: [{ ref: 'bo-elves', name: 'Llanowar Elves' }] },
      opp3: { name: 'Cy', life: 4, battlefield: [{ ref: 'cy-whiptail', name: 'Grazing Whiptail' }] },
    },
    goal: ALL_OUT,
    fail: (state) => state.turn > 7,
    hints: ['Whose Dreadmaw is it?', 'Ana counters only while she’s in.', 'Each player blocks only what attacks them.'],
    explain: 'The Dreadmaw is Bo’s: take Bo out and it leaves the game with him. So attack first: the Dreadmaw at Ana, who has no blockers (6), the Drake and the Bears at Cy (the Whiptail blocks one: 2). Ana leaves with her Counterspell, so after combat Lightning Bolt takes Bo out and Shock takes Cy out.',
    solution: [
      { kind: 'play', ref: 'mountain-2' }, NEXT, NEXT,
      { kind: 'attack', ref: 'bo-dreadmaw', target: 'opp' }, { kind: 'attack', ref: 'drake', target: 'opp3' }, { kind: 'attack', ref: 'bears', target: 'opp3' }, NEXT, NEXT, NEXT,
      { kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'bolt', target: 'opp2' }, { kind: 'pass' },
      { kind: 'tap', ref: 'mountain-2' }, { kind: 'cast', ref: 'shock', target: 'opp3' }, { kind: 'pass' },
    ],
  },
  {
    id: 'send-them-right', stars: 3, pod: 4, lethal: ['opp', 'opp2', 'opp3'],
    title: 'Send them right', aim: 'Take all three to 0 this turn.',
    ideas: ['Ana’s Wall can’t block a flyer or menace', 'Two blockers at Bo: burn him instead'],
    answers: ['Cy: Giant Growth if you target her Rats.'],
    bait: [
      { ref: 'bolt', why: 'Bolt the Rats, and Cy has no blocker left.', line: [{ kind: 'play', ref: 'mountain' }, { kind: 'tap', ref: 'mountain' }, { kind: 'cast', ref: 'bolt', target: 'cy-rats' }] },
    ],
    reactions: [
      { who: 'opp3', when: { kind: 'cast', target: 'cy-rats' }, do: [{ kind: 'tap', ref: 'cy-forest' }, { kind: 'cast', ref: 'cy-growth', target: 'cy-rats' }] },
    ],
    rules: [
      { cr: '702.111b', quote: 'A creature with menace can’t be blocked except by two or more creatures.' },
      { cr: '702.9b', quote: 'A creature with flying can’t be blocked except by creatures with flying and/or reach.' },
    ],
    setup: {
      turn: 8, step: 'main1',
      you: {
        battlefield: [{ ref: 'brute', name: 'Boggart Brute' }, { ref: 'drake', name: 'Wind Drake' }, { ref: 'dreadmaw', name: 'Colossal Dreadmaw' }, { ref: 'bears', name: 'Grizzly Bears' }],
        hand: [{ ref: 'mountain', name: 'Mountain' }, { ref: 'bolt', name: 'Lightning Bolt' }],
      },
      opp: { name: 'Ana', life: 5, battlefield: [{ ref: 'ana-wall', name: 'Wall of Stone' }] },
      opp2: { name: 'Bo', life: 3, battlefield: [{ ref: 'bo-whiptail', name: 'Grazing Whiptail' }, { ref: 'bo-elves', name: 'Llanowar Elves' }] },
      opp3: { name: 'Cy', life: 6, battlefield: [{ ref: 'cy-forest', name: 'Forest' }, { ref: 'cy-rats', name: 'Typhoid Rats' }], hand: [{ ref: 'cy-growth', name: 'Giant Growth' }] },
    },
    goal: ALL_OUT,
    fail: (state) => state.turn > 8,
    hints: ['Each player blocks only what attacks them.', 'Bo has two blockers; Ana and Cy have one.'],
    explain: 'Bolt Bo: with two blockers, he is safer from attacks than from burn. Ana has only her Wall, and it can’t block the Drake (flying) or the Brute (menace needs two blockers): 2 and 3 is 5. The Dreadmaw and the Bears go at Cy: her Rats can block only one of them, and either way 6 gets through.',
    solution: [
      { kind: 'play', ref: 'mountain' }, { kind: 'tap', ref: 'mountain' }, { kind: 'cast', ref: 'bolt', target: 'opp2' }, { kind: 'pass' },
      NEXT, NEXT, { kind: 'attack', ref: 'brute', target: 'opp' }, { kind: 'attack', ref: 'drake', target: 'opp' }, { kind: 'attack', ref: 'dreadmaw', target: 'opp3' }, { kind: 'attack', ref: 'bears', target: 'opp3' }, NEXT, NEXT,
    ],
  },
  {
    id: 'free-the-dreadmaw', stars: 3, pod: 4, lethal: ['opp', 'opp2', 'opp3'],
    title: 'Free the Dreadmaw', aim: 'Take all three to 0 this turn.',
    ideas: ['Bo’s Pacifism leaves the game with Bo', 'The Giant goes at Cy, not at Ana’s Wall'],
    answers: ['Cy: Giant Growth if you target her Bears.'],
    bait: [
      { ref: 'bolt', why: 'Bolt the Bears, and Cy has no blocker left.', line: [{ kind: 'play', ref: 'mountain-2' }, { kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'bolt', target: 'cy-bears' }] },
    ],
    reactions: [
      { who: 'opp3', when: { kind: 'cast', target: 'cy-bears' }, do: [{ kind: 'tap', ref: 'cy-forest' }, { kind: 'cast', ref: 'cy-growth', target: 'cy-bears' }] },
    ],
    rules: [LEAVES, OWNED],
    setup: {
      turn: 8, step: 'main1',
      you: {
        battlefield: [{ ref: 'mountain-1', name: 'Mountain' }, { ref: 'dreadmaw', name: 'Colossal Dreadmaw' }, { ref: 'giant', name: 'Hill Giant' }, { ref: 'drake', name: 'Wind Drake' }],
        hand: [{ ref: 'mountain-2', name: 'Mountain' }, { ref: 'bolt', name: 'Lightning Bolt' }, { ref: 'shock', name: 'Shock' }],
      },
      opp: { name: 'Ana', life: 4, battlefield: [{ ref: 'ana-wall', name: 'Wall of Stone' }] },
      opp2: { name: 'Bo', life: 3, battlefield: [{ ref: 'bo-pacifism', name: 'Pacifism', att: 'dreadmaw' }] },
      opp3: { name: 'Cy', life: 6, battlefield: [{ ref: 'cy-forest', name: 'Forest' }, { ref: 'cy-bears', name: 'Grizzly Bears' }], hand: [{ ref: 'cy-growth', name: 'Giant Growth' }] },
    },
    goal: ALL_OUT,
    fail: (state) => state.turn > 8,
    hints: ['Who owns the Pacifism on your Dreadmaw?', 'Bo has 3 life.'],
    explain: 'Bo has no creatures and only 3 life, but his Pacifism holds your Dreadmaw. Bolt Bo: he leaves the game, and his Pacifism leaves with him. Now the Dreadmaw and the Giant attack Cy: her Bears can block only one, and at least 6 gets through. The Drake flies over Ana’s Wall for 2, and Shock does her other 2.',
    solution: [
      { kind: 'play', ref: 'mountain-2' }, { kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'bolt', target: 'opp2' }, { kind: 'pass' },
      { kind: 'tap', ref: 'mountain-2' }, { kind: 'cast', ref: 'shock', target: 'opp' }, { kind: 'pass' },
      NEXT, NEXT, { kind: 'attack', ref: 'dreadmaw', target: 'opp3' }, { kind: 'attack', ref: 'giant', target: 'opp3' }, { kind: 'attack', ref: 'drake', target: 'opp' }, NEXT, NEXT,
    ],
  },
  {
    id: 'bolt-bo-last', stars: 3, pod: 4, lethal: ['opp', 'opp2', 'opp3'],
    title: 'Bolt Bo last', aim: 'Take all three to 0 this turn.',
    ideas: ['Bo’s Pacifism holds Cy’s Whiptail: Bolt Bo last', 'Ana’s flash Bear can’t block your Drake'],
    answers: ['Ana: Ashcoat Bear as you attack, to block.'],
    bait: [
      { ref: 'bolt', why: 'Bolt Bo first: he has no creatures and 3 life.', line: [{ kind: 'play', ref: 'mountain-2' }, { kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'bolt', target: 'opp2' }, { kind: 'pass' }] },
    ],
    reactions: [
      { who: 'opp', when: { kind: 'attacks' }, do: [{ kind: 'tap', ref: 'ana-forest-1' }, { kind: 'tap', ref: 'ana-forest-2' }, { kind: 'cast', ref: 'ana-bear' }] },
    ],
    rules: [LEAVES, OWNED],
    setup: {
      turn: 8, step: 'main1',
      you: {
        battlefield: [{ ref: 'mountain-1', name: 'Mountain' }, { ref: 'giant', name: 'Hill Giant' }, { ref: 'bears', name: 'Grizzly Bears' }, { ref: 'drake', name: 'Wind Drake' }],
        hand: [{ ref: 'mountain-2', name: 'Mountain' }, { ref: 'bolt', name: 'Lightning Bolt' }, { ref: 'shock', name: 'Shock' }],
      },
      opp: { name: 'Ana', life: 4, battlefield: [{ ref: 'ana-forest-1', name: 'Forest' }, { ref: 'ana-forest-2', name: 'Forest' }], hand: [{ ref: 'ana-bear', name: 'Ashcoat Bear' }] },
      opp2: { name: 'Bo', life: 3, battlefield: [{ ref: 'bo-pacifism', name: 'Pacifism', att: 'cy-whiptail' }] },
      opp3: { name: 'Cy', life: 5, battlefield: [{ ref: 'cy-whiptail', name: 'Grazing Whiptail' }] },
    },
    goal: ALL_OUT,
    fail: (state) => state.turn > 8,
    hints: ['What happens to Bo’s Pacifism when Bo leaves?', 'Ana’s Bear can block only what attacks Ana.'],
    explain: 'Bo’s Pacifism is what keeps Cy’s Whiptail from blocking, and it leaves the game with Bo. So Bo stays in until blocks are done. The Drake attacks Ana: her flashed-in Bear can’t block a flyer, and Shock does her last 2. The Giant and the Bears attack Cy, and after blocks you Bolt Bo. (The Giant at Bo and the Bolt at Cy works too: Bo still leaves after blocks.)',
    solution: [
      { kind: 'play', ref: 'mountain-2' }, { kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'shock', target: 'opp' }, { kind: 'pass' },
      NEXT, NEXT, { kind: 'attack', ref: 'giant', target: 'opp3' }, { kind: 'attack', ref: 'bears', target: 'opp3' }, { kind: 'attack', ref: 'drake', target: 'opp' }, NEXT, { kind: 'pass' },
      { kind: 'tap', ref: 'mountain-2' }, { kind: 'cast', ref: 'bolt', target: 'opp2' }, { kind: 'pass' }, NEXT,
    ],
  },
  {
    id: 'two-pacifisms', stars: 4, pod: 4, lethal: ['opp', 'opp2', 'opp3'],
    title: 'Two Pacifisms', aim: 'Take all three to 0 this turn.',
    ideas: ['Bolt Bo first: his Pacifism holds your Dreadmaw', 'Cy’s Pacifism holds Ana’s Wall: Shock Cy last', 'Ana’s Bear blocks one: pump what gets through'],
    answers: ['Ana: Ashcoat Bear as you attack, to block.'],
    bait: [
      { ref: 'shock', why: 'Shock Cy first: she has only 2 life.', line: [{ kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'shock', target: 'opp3' }, { kind: 'pass' }] },
      { ref: 'bolt', why: 'Shock Bo and keep the Bolt for Ana.', line: [{ kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'shock', target: 'opp2' }, { kind: 'pass' }] },
    ],
    reactions: [
      { who: 'opp', when: { kind: 'attacks' }, do: [{ kind: 'tap', ref: 'ana-forest-1' }, { kind: 'tap', ref: 'ana-forest-2' }, { kind: 'cast', ref: 'ana-bear' }] },
    ],
    rules: [LEAVES, OWNED],
    setup: {
      turn: 9, step: 'main1',
      you: {
        battlefield: [{ ref: 'mountain-1', name: 'Mountain' }, { ref: 'elves', name: 'Llanowar Elves' }, { ref: 'dreadmaw', name: 'Colossal Dreadmaw' }, { ref: 'giant', name: 'Hill Giant' }, { ref: 'drake', name: 'Wind Drake' }],
        hand: [{ ref: 'mountain-2', name: 'Mountain' }, { ref: 'bolt', name: 'Lightning Bolt' }, { ref: 'shock', name: 'Shock' }, { ref: 'growth', name: 'Giant Growth' }],
      },
      opp: { name: 'Ana', life: 10, battlefield: [{ ref: 'ana-forest-1', name: 'Forest' }, { ref: 'ana-forest-2', name: 'Forest' }, { ref: 'ana-wall', name: 'Wall of Stone' }], hand: [{ ref: 'ana-bear', name: 'Ashcoat Bear' }] },
      opp2: { name: 'Bo', life: 3, battlefield: [{ ref: 'bo-pacifism', name: 'Pacifism', att: 'dreadmaw' }] },
      opp3: { name: 'Cy', life: 2, battlefield: [{ ref: 'cy-pacifism', name: 'Pacifism', att: 'ana-wall' }] },
    },
    goal: ALL_OUT,
    fail: (state) => state.turn > 9,
    hints: ['Two Pacifisms: whose, and on what?', 'A player who leaves takes their cards along.'],
    explain: 'Each Pacifism leaves the game with its owner. Bo’s holds your Dreadmaw, so Bolt Bo first. Cy’s holds Ana’s Wall, so Cy stays in until blocks are done. Everything attacks Ana, and her flashed-in Bear blocks the Giant. Giant Growth the Dreadmaw with the Elves’ mana (9 and the Drake’s 2 is 11), then Shock Cy. (The Giant or the Drake at Cy, and the Shock at Ana, works too: Cy still leaves after blocks.)',
    solution: [
      { kind: 'play', ref: 'mountain-2' }, { kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'bolt', target: 'opp2' }, { kind: 'pass' },
      NEXT, NEXT, { kind: 'attack', ref: 'dreadmaw', target: 'opp' }, { kind: 'attack', ref: 'giant', target: 'opp' }, { kind: 'attack', ref: 'drake', target: 'opp' }, NEXT, { kind: 'pass' },
      { kind: 'tap', ref: 'elves' }, { kind: 'cast', ref: 'growth', target: 'dreadmaw' }, { kind: 'pass' },
      { kind: 'tap', ref: 'mountain-2' }, { kind: 'cast', ref: 'shock', target: 'opp3' }, { kind: 'pass' }, NEXT,
    ],
  },
];
