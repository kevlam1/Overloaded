// The pod puzzles (docs/puzzles-plan.md, step 6): you and three opponents, 3 stars and up, all three to take out this turn. Each opponent blocks only the
// creatures attacking them (509.1a), and one at 0 leaves the game with everything they own, their answers too (104.5, 800.4a; shared/tutorial/runner.mjs,
// leaveGame). Proven like the 1v1 puzzles by scripts/test-puzzles.mjs. Cards and their behaviour come from the lessons' card table; never type a card's
// id or stats here. Fields: shared/puzzles/format.mjs.
const NEXT = { kind: 'next' };
const ALL_OUT = (state) => ['opp', 'opp2', 'opp3'].every((who) => state[who].life <= 0);
const LEAVES = { cr: '104.5', quote: 'If a player loses the game, that player leaves the game. If the game is a draw for a player, that player leaves the game. The multiplayer rules handle what happens when a player leaves the game; see rule 800.4.' };

export const PUZZLES = [
  {
    id: 'first-things-first', stars: 3, pod: 4, lethal: ['opp', 'opp2', 'opp3'],
    title: 'First things first', aim: 'Take all three to 0 this turn.',
    ideas: ['Bo’s counter leaves the game with Bo', 'Take Bo out before your spells resolve'],
    answers: ['Bo: Counterspell on your first spell.'],
    bait: [
      { ref: 'shock', why: 'At Ana, Shock is countered, or wasted: it’s the spell that can take Bo out.', line: [{ kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'shock', target: 'opp' }] },
    ],
    reactions: [{ who: 'opp2', when: { kind: 'cast' }, do: [{ kind: 'tap', ref: 'island-1' }, { kind: 'tap', ref: 'island-2' }, { kind: 'cast', ref: 'counter', target: '$spell' }] }],
    rules: [
      LEAVES,
      { cr: '702.7b', quote: 'If at least one attacking or blocking creature has first strike or double strike (see rule 702.4) as the combat damage step begins, the only creatures that assign combat damage in that step are those with first strike or double strike. After that step, instead of proceeding to the end of combat step, the phase gets a second combat damage step.' },
    ],
    setup: {
      turn: 5, step: 'main1',
      you: {
        battlefield: [{ ref: 'mountain-1', name: 'Mountain' }, { ref: 'mountain-2', name: 'Mountain' },
          { ref: 'knight', name: 'Youthful Knight' }, { ref: 'drake', name: 'Wind Drake' }, { ref: 'giant', name: 'Hill Giant' }],
        hand: [{ ref: 'forest', name: 'Forest' }, { ref: 'growth', name: 'Giant Growth' }, { ref: 'bolt', name: 'Lightning Bolt' }, { ref: 'shock', name: 'Shock' }],
      },
      opp: { name: 'Ana', life: 5, battlefield: [{ ref: 'whiptail', name: 'Grazing Whiptail' }] },
      opp2: { name: 'Bo', life: 2, battlefield: [{ ref: 'island-1', name: 'Island' }, { ref: 'island-2', name: 'Island' }], hand: [{ ref: 'counter', name: 'Counterspell' }] },
      opp3: { name: 'Cy', life: 4, battlefield: [{ ref: 'wall', name: 'Wall of Stone' }] },
    },
    goal: ALL_OUT,
    fail: (state) => state.turn > 5,
    hints: ['Bo counters your first spell, while Bo is still in.', 'First strike damage comes before the rest.'],
    explain: 'Attack Bo with the Youthful Knight and Cy with the Drake (the Wall can’t block a flyer). First strike damage takes Bo out, and Bo’s Counterspell leaves with Bo. Now Giant Growth the Drake (5 to Cy), and after combat Lightning Bolt and Shock Ana (5). (Or let Bo counter a spell and Shock Bo in response: the Counterspell leaves with Bo.)',
    solution: [
      { kind: 'play', ref: 'forest' }, NEXT, NEXT,
      { kind: 'attack', ref: 'knight', target: 'opp2' }, { kind: 'attack', ref: 'drake', target: 'opp3' }, NEXT, NEXT,
      { kind: 'tap', ref: 'forest' }, { kind: 'cast', ref: 'growth', target: 'drake' }, { kind: 'pass' }, NEXT, NEXT,
      { kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'bolt', target: 'opp' }, { kind: 'pass' },
      { kind: 'tap', ref: 'mountain-2' }, { kind: 'cast', ref: 'shock', target: 'opp' }, { kind: 'pass' },
    ],
  },
  {
    id: 'answer-the-answer', stars: 4, pod: 4, lethal: ['opp', 'opp2', 'opp3'],
    title: 'Answer the answer', aim: 'Take all three to 0 this turn.',
    ideas: ['Take Ana out in response: her counter goes too', 'Bo and his pinger leave before you attack', 'Giant Growth the double striker after blocks'],
    answers: ['Ana: Counterspell on your first spell.', 'Bo: pings your Fencing Ace when you attack.'],
    bait: [
      { ref: 'growth', why: 'Before blocks, the pumped Ace is the one the Whiptail blocks.', line: [{ kind: 'tap', ref: 'elves' }, { kind: 'cast', ref: 'growth', target: 'ace' }] },
      { ref: 'shock', why: 'At Bo, Shock leaves him at 1.', line: [{ kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'shock', target: 'opp2' }] },
    ],
    reactions: [
      { who: 'opp', when: { kind: 'cast' }, do: [{ kind: 'tap', ref: 'island-1' }, { kind: 'tap', ref: 'island-2' }, { kind: 'cast', ref: 'counter', target: '$spell' }] },
      { who: 'opp2', when: { kind: 'attacks' }, do: [{ kind: 'activate', ref: 'bo-pyromancer', target: 'ace' }] },
    ],
    rules: [
      LEAVES,
      { cr: '800.4a', quote: 'When a player leaves the game, all objects (see rule 109) owned by that player leave the game and any effects which give that player control of any objects or players end. Then, if that player controlled any objects on the stack not represented by cards, those objects cease to exist.' },
    ],
    setup: {
      turn: 6, step: 'main1',
      you: {
        battlefield: [{ ref: 'mountain-1', name: 'Mountain' }, { ref: 'elves', name: 'Llanowar Elves' },
          { ref: 'ace', name: 'Fencing Ace' }, { ref: 'drake', name: 'Wind Drake' }, { ref: 'giant', name: 'Hill Giant' }],
        hand: [{ ref: 'mountain-2', name: 'Mountain' }, { ref: 'bolt', name: 'Lightning Bolt' }, { ref: 'shock', name: 'Shock' }, { ref: 'growth', name: 'Giant Growth' }],
      },
      opp: { name: 'Ana', life: 2, battlefield: [{ ref: 'island-1', name: 'Island' }, { ref: 'island-2', name: 'Island' }], hand: [{ ref: 'counter', name: 'Counterspell' }] },
      opp2: { name: 'Bo', life: 3, battlefield: [{ ref: 'bo-pyromancer', name: 'Prodigal Pyromancer' }] },
      opp3: { name: 'Cy', life: 10, battlefield: [{ ref: 'whiptail', name: 'Grazing Whiptail' }] },
    },
    goal: ALL_OUT,
    fail: (state) => state.turn > 6,
    hints: ['Ana’s counter is a spell: what if Ana leaves first?', 'Bo’s ping waits for your attack.', 'Cy blocks your biggest attacker.', 'The Elves are your only green.'],
    explain: 'Play the Mountain and Bolt Bo. Ana counters it: in response, Shock Ana, and she leaves with her Counterspell, so the Bolt takes Bo out, Pyromancer and all. Attack Cy with the Ace, the Drake and the Giant, and after the Whiptail blocks the Giant, Giant Growth the Ace with the Elves’ green: 8 and 2 is 10.',
    solution: [
      { kind: 'play', ref: 'mountain-2' }, { kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'bolt', target: 'opp2' },
      { kind: 'tap', ref: 'mountain-2' }, { kind: 'cast', ref: 'shock', target: 'opp' }, { kind: 'pass' }, { kind: 'pass' },
      NEXT, NEXT, { kind: 'attack', ref: 'ace', target: 'opp3' }, { kind: 'attack', ref: 'drake', target: 'opp3' }, { kind: 'attack', ref: 'giant', target: 'opp3' }, NEXT,
      { kind: 'tap', ref: 'elves' }, { kind: 'cast', ref: 'growth', target: 'ace' }, { kind: 'pass' }, NEXT, NEXT,
    ],
  },
  {
    id: 'stop-the-leader', stars: 3, pod: 4, lethal: ['opp3'],
    title: 'Stop the leader', aim: 'Take Cy to 0 before Cy wins.',
    ideas: ['Ana counters only spells aimed at Cy', 'Clear Cy’s one blocker, then swing'],
    answers: ['Ana: Counterspell on a spell aimed at Cy.'],
    bait: [
      { ref: 'bolt', why: 'Cy is the target, so Bolt Cy. Ana counters it.', line: [{ kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'bolt', target: 'opp3' }] },
    ],
    reactions: [{ who: 'opp', when: { kind: 'cast', target: 'opp3' }, do: [{ kind: 'tap', ref: 'island-1' }, { kind: 'tap', ref: 'island-2' }, { kind: 'cast', ref: 'counter', target: '$spell' }] }],
    rules: [
      { cr: '509.1a', quote: 'The defending player chooses which creatures they control, if any, will block. The chosen creatures must be untapped and they can’t also be battles. For each of the chosen creatures, the defending player chooses one creature for it to block that’s attacking that player, a planeswalker they control, or a battle they protect.' },
      { cr: '702.17b', quote: 'A creature with flying can’t be blocked except by creatures with flying and/or reach.' },
    ],
    setup: {
      turn: 7, step: 'main1',
      you: {
        battlefield: [{ ref: 'mountain-1', name: 'Mountain' }, { ref: 'mountain-2', name: 'Mountain' },
          { ref: 'baloth', name: 'Vigilant Baloth' }, { ref: 'drake', name: 'Wind Drake' }],
        hand: [{ ref: 'mountain-3', name: 'Mountain' }, { ref: 'goblin', name: 'Raging Goblin' }, { ref: 'bolt', name: 'Lightning Bolt' }, { ref: 'shock', name: 'Shock' }],
      },
      opp: { name: 'Ana', life: 20, battlefield: [{ ref: 'island-1', name: 'Island' }, { ref: 'island-2', name: 'Island' }], hand: [{ ref: 'counter', name: 'Counterspell' }] },
      opp2: { name: 'Bo', life: 20, battlefield: [{ ref: 'wall', name: 'Wall of Stone' }] },
      opp3: { name: 'Cy', life: 8, battlefield: [{ ref: 'whiptail', name: 'Grazing Whiptail' }] },
    },
    goal: (state) => state.opp3.life <= 0,
    fail: (state) => state.turn > 7,
    hints: ['Ana guards Cy from spells, not Cy’s creatures.', 'Cy’s Whiptail blocks your biggest attacker.'],
    explain: 'Ana counters a spell aimed at Cy, but not one aimed at Cy’s Whiptail. Lightning Bolt and Shock it (5 damage to a 3/4), cast the Raging Goblin (haste), and attack Cy with the Baloth, the Drake and the Goblin: 5, 2 and 1 is 8.',
    solution: [
      { kind: 'play', ref: 'mountain-3' },
      { kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'bolt', target: 'whiptail' }, { kind: 'pass' },
      { kind: 'tap', ref: 'mountain-2' }, { kind: 'cast', ref: 'shock', target: 'whiptail' }, { kind: 'pass' },
      { kind: 'tap', ref: 'mountain-3' }, { kind: 'cast', ref: 'goblin' }, { kind: 'pass' },
      NEXT, NEXT, { kind: 'attack', ref: 'baloth', target: 'opp3' }, { kind: 'attack', ref: 'drake', target: 'opp3' }, { kind: 'attack', ref: 'goblin', target: 'opp3' }, NEXT, NEXT,
    ],
  },
];
