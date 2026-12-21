// The survive puzzles (docs/puzzles-plan.md, step 10): the board is set in the opponent's turn, their attack already declared (setup.opening); the
// goal is to reach your own turn alive. You block, cast instants and flash creatures, and tap mana creatures. blocks: 'none' (they attack, so no one
// blocks for them); no `lethal`. The solver acts only in Blockers here (their attack step isn't one of its windows), so a bait line ends with a Next
// into Blockers, and a solution casts its flash creatures in their attack step, as in real Magic (509.1). Proven like the others by
// scripts/test-puzzles.mjs. Cards and their behaviour come from the lessons' card table; never type a card's id or stats here.
const NEXT = { kind: 'next' };
const SURVIVED = (state) => state.active === 'you';
const DEAD = (state) => state.lost === 'you';

export const PUZZLES = [
  {
    id: 'just-in-time', stars: 1, pod: 2, blocks: 'none',
    title: 'Just in time', aim: 'Survive their attack.',
    ideas: ['Flash: cast a blocker in their turn'],
    answers: [],
    bait: [],
    rules: [
      { cr: '702.8a', quote: 'Flash is a static ability that functions in any zone from which you could play the card it’s on. “Flash” means “You may play this card any time you could cast an instant.”' },
      { cr: '509.1a', quote: 'The defending player chooses which creatures they control, if any, will block. The chosen creatures must be untapped' },
    ],
    setup: {
      turn: 4, active: 'opp', step: 'attackers',
      you: { life: 2, battlefield: [{ ref: 'forest-1', name: 'Forest' }, { ref: 'forest-2', name: 'Forest' }, { ref: 'elves', name: 'Llanowar Elves' }], hand: [{ ref: 'bear', name: 'Ashcoat Bear' }] },
      opp: { battlefield: [{ ref: 'giant', name: 'Hill Giant' }, { ref: 'bears', name: 'Grizzly Bears' }] },
      opening: [{ kind: 'attack', ref: 'giant' }, { kind: 'attack', ref: 'bears' }],
    },
    goal: SURVIVED,
    fail: DEAD,
    hints: ['One blocker isn’t enough.', 'Ashcoat Bear has flash.'],
    explain: 'Either attacker alone would finish you. Ashcoat Bear has flash, so cast it now, in their turn, with the two Forests. Then block one attacker with it and the other with the Elves.',
    solution: [
      { kind: 'tap', ref: 'forest-1' }, { kind: 'tap', ref: 'forest-2' }, { kind: 'cast', ref: 'bear' }, { kind: 'pass' },
      NEXT, { kind: 'block', ref: 'elves', on: 'giant' }, { kind: 'block', ref: 'bear', on: 'bears' }, NEXT, NEXT, NEXT, NEXT, NEXT, NEXT,
    ],
  },
  {
    id: 'wall-the-trampler', stars: 1, pod: 2, blocks: 'none',
    title: 'Wall the trampler', aim: 'Survive their attack. You have 2 life.',
    ideas: ['Trample: block it with your toughest creature'],
    answers: [],
    bait: [],
    rules: [
      { cr: '702.19b', quote: 'Once all those blocking creatures are assigned lethal damage, any excess damage is assigned as its controller chooses' },
      { cr: '509.1a', quote: 'The defending player chooses which creatures they control, if any, will block. The chosen creatures must be untapped' },
    ],
    setup: {
      turn: 6, active: 'opp', step: 'attackers',
      you: { life: 2, battlefield: [{ ref: 'wall', name: 'Wall of Stone' }, { ref: 'elves', name: 'Llanowar Elves' }, { ref: 'bears', name: 'Grizzly Bears' }] },
      opp: { battlefield: [{ ref: 'dreadmaw', name: 'Colossal Dreadmaw' }, { ref: 'giant', name: 'Hill Giant' }, { ref: 'their-bears', name: 'Grizzly Bears' }] },
      opening: [{ kind: 'attack', ref: 'dreadmaw' }, { kind: 'attack', ref: 'giant' }, { kind: 'attack', ref: 'their-bears' }],
    },
    goal: SURVIVED,
    fail: DEAD,
    hints: ['Any attacker you don’t block is too much.', 'A chump block doesn’t stop trample.'],
    explain: 'Every attacker must be blocked, and the Dreadmaw tramples: it deals the rest to you once its blocker has lethal damage. Only the Wall (toughness 8) takes all 6. The Elves and the Bears block the other two.',
    solution: [
      NEXT, { kind: 'block', ref: 'wall', on: 'dreadmaw' }, { kind: 'block', ref: 'elves', on: 'giant' }, { kind: 'block', ref: 'bears', on: 'their-bears' }, NEXT, NEXT, NEXT, NEXT, NEXT, NEXT,
    ],
  },
  {
    id: 'drink-as-you-bleed', stars: 1, pod: 2, blocks: 'none',
    title: 'Drink as you bleed', aim: 'Survive their attack. You have 1 life.',
    ideas: ['Lifelink: you gain as the damage hits you'],
    answers: [],
    bait: [],
    rules: [
      { cr: '510.2', quote: 'Second, all combat damage that’s been assigned is dealt simultaneously.' },
      { cr: '702.15b', quote: 'Damage dealt by a source with lifelink causes that source’s controller, or its owner if it has no controller, to gain that much life' },
      { cr: '704.5a', quote: 'If a player has 0 or less life, that player loses the game.' },
    ],
    setup: {
      turn: 6, active: 'opp', step: 'attackers',
      you: { life: 1, battlefield: [{ ref: 'child', name: 'Child of Night' }, { ref: 'elves', name: 'Llanowar Elves' }, { ref: 'bears', name: 'Grizzly Bears' }] },
      opp: { battlefield: [{ ref: 'giant', name: 'Hill Giant' }, { ref: 'ogre', name: 'Gray Ogre' }, { ref: 'their-bears', name: 'Grizzly Bears' }, { ref: 'goblin', name: 'Raging Goblin' }] },
      opening: [{ kind: 'attack', ref: 'giant' }, { kind: 'attack', ref: 'ogre' }, { kind: 'attack', ref: 'their-bears' }, { kind: 'attack', ref: 'goblin' }],
    },
    goal: SURVIVED,
    fail: DEAD,
    hints: ['Four attackers, three blockers: one gets through.', 'Your life is checked after all the damage.'],
    explain: 'One attacker gets through, and at 1 life any damage looks fatal. But all combat damage happens at once, and the Child of Night’s lifelink gains you 2 at that same moment. Block the Hill Giant, block with the Child, and let a 1- or 2-power attacker through: you end at 1 or more.',
    solution: [
      NEXT, { kind: 'block', ref: 'child', on: 'ogre' }, { kind: 'block', ref: 'elves', on: 'goblin' }, { kind: 'block', ref: 'bears', on: 'giant' }, NEXT, NEXT, NEXT, NEXT, NEXT, NEXT,
    ],
  },
  {
    id: 'block-then-tap', stars: 2, pod: 2, blocks: 'none',
    title: 'Block, then tap', aim: 'Survive their attack. You have 1 life.',
    ideas: ['A blocker stays untapped: tap the Elves for mana', 'Make your blocker too big to trample over'],
    answers: [],
    bait: [],
    rules: [
      { cr: '506.4b', quote: 'Tapping or untapping a creature that’s already been declared as an attacker or blocker doesn’t remove it from combat and doesn’t prevent its combat damage.' },
      { cr: '702.19b', quote: 'Once all those blocking creatures are assigned lethal damage, any excess damage is assigned as its controller chooses' },
    ],
    setup: {
      turn: 6, active: 'opp', step: 'attackers',
      you: { life: 1, battlefield: [{ ref: 'forest', name: 'Forest' }, { ref: 'elves', name: 'Llanowar Elves' }, { ref: 'bears', name: 'Grizzly Bears' }], hand: [{ ref: 'growth', name: 'Giant Growth' }, { ref: 'mutagenic', name: 'Mutagenic Growth' }] },
      opp: { battlefield: [{ ref: 'dreadmaw', name: 'Colossal Dreadmaw' }, { ref: 'their-bears', name: 'Grizzly Bears' }] },
      opening: [{ kind: 'attack', ref: 'dreadmaw' }, { kind: 'attack', ref: 'their-bears' }],
    },
    goal: SURVIVED,
    fail: DEAD,
    hints: ['You can’t pay life with 1 life.', 'Blocking doesn’t tap a creature.'],
    explain: 'Block the Dreadmaw with the Bears and their Bears with the Elves. The Elves are still untapped, so tap them for {G}: Giant Growth and Mutagenic Growth (the Forest’s {G}) make your Bears 7/7. Trample must give a blocker lethal damage first, and 6 isn’t lethal to a 7/7, so nothing reaches you.',
    solution: [
      NEXT, { kind: 'block', ref: 'bears', on: 'dreadmaw' }, { kind: 'block', ref: 'elves', on: 'their-bears' },
      { kind: 'tap', ref: 'elves' }, { kind: 'cast', ref: 'growth', target: 'bears' }, { kind: 'pass' },
      { kind: 'tap', ref: 'forest' }, { kind: 'cast', ref: 'mutagenic', target: 'bears' }, { kind: 'pass' },
      NEXT, NEXT, NEXT, NEXT, NEXT, NEXT,
    ],
  },
  {
    id: 'let-them-pump', stars: 3, pod: 2, blocks: 'none',
    title: 'Let them pump', aim: 'Survive their attack. You have 2 life.',
    ideas: ['Their Growth goes on your first target: block it', 'Menace needs two blockers: Shock the Brute'],
    answers: ['Giant Growth on the first one you target.'],
    bait: [
      { ref: 'shock', why: 'Shock the Brute first: it has menace.', line: [{ kind: 'tap', ref: 'mountain' }, { kind: 'cast', ref: 'shock', target: 'brute' }, { kind: 'pass' }, { kind: 'pass' }, NEXT] },
    ],
    reactions: ['their-giant', 'ogre', 'goblin', 'brute'].map((ref) => (
      { who: 'opp', when: { kind: 'cast', target: ref }, do: [{ kind: 'tap', ref: 'their-forest' }, { kind: 'cast', ref: 'their-growth', target: ref }] })),
    rules: [
      { cr: '702.111b', quote: 'A creature with menace can’t be blocked except by two or more creatures.' },
      { cr: '702.8a', quote: 'Flash is a static ability that functions in any zone from which you could play the card it’s on. “Flash” means “You may play this card any time you could cast an instant.”' },
    ],
    setup: {
      turn: 5, active: 'opp', step: 'attackers',
      you: {
        life: 2,
        battlefield: [{ ref: 'forest', name: 'Forest' }, { ref: 'swamp', name: 'Swamp' }, { ref: 'mountain', name: 'Mountain' }, { ref: 'stone', name: 'Mind Stone' }, { ref: 'wall', name: 'Wall of Stone' }],
        hand: [{ ref: 'bear', name: 'Ashcoat Bear' }, { ref: 'disfigure', name: 'Disfigure' }, { ref: 'shock', name: 'Shock' }],
      },
      opp: {
        battlefield: [{ ref: 'their-forest', name: 'Forest' }, { ref: 'their-giant', name: 'Hill Giant' }, { ref: 'ogre', name: 'Gray Ogre' }, { ref: 'goblin', name: 'Raging Goblin' }, { ref: 'brute', name: 'Boggart Brute' }],
        hand: [{ ref: 'their-growth', name: 'Giant Growth' }],
      },
      opening: [{ kind: 'attack', ref: 'their-giant' }, { kind: 'attack', ref: 'ogre' }, { kind: 'attack', ref: 'goblin' }, { kind: 'attack', ref: 'brute' }],
    },
    goal: SURVIVED,
    fail: DEAD,
    hints: ['Their Growth goes on whatever you target first.', 'The Brute has menace: one blocker can’t stop it.'],
    explain: 'Their Giant Growth answers the first creature you target, so aim your first spell at one you’ll block anyway: Disfigure their Hill Giant (it ends 4/4, and the Wall still stops it). Then Shock the Boggart Brute: with menace it would take both your blockers. Flash in Ashcoat Bear with the Forest and Mind Stone, then block the Giant with the Wall and the Ogre with the Bear. Only the Goblin gets through: you end at 1.',
    solution: [
      { kind: 'tap', ref: 'swamp' }, { kind: 'cast', ref: 'disfigure', target: 'their-giant' }, { kind: 'pass' }, { kind: 'pass' },
      { kind: 'tap', ref: 'mountain' }, { kind: 'cast', ref: 'shock', target: 'brute' }, { kind: 'pass' },
      { kind: 'tap', ref: 'forest' }, { kind: 'tap', ref: 'stone' }, { kind: 'cast', ref: 'bear' }, { kind: 'pass' },
      NEXT, { kind: 'block', ref: 'wall', on: 'their-giant' }, { kind: 'block', ref: 'bear', on: 'ogre' },
      NEXT, NEXT, NEXT, NEXT, NEXT, NEXT,
    ],
  },
  {
    id: 'pump-it-twice', stars: 4, pod: 2, blocks: 'none',
    title: 'Pump it twice', aim: 'Survive their attack. You have 4 life.',
    ideas: ['Flash in the Bear: menace needs two blockers', 'Their Shock answers your pump: pump again', 'A blocking Elf still taps for mana'],
    answers: ['Shock at a creature you pump.'],
    bait: [
      { ref: 'mutagenic', why: 'Mutagenic Growth for 2 life: no mana needed.', line: [{ kind: 'tap', ref: 'forest-1' }, { kind: 'tap', ref: 'stone' }, { kind: 'cast', ref: 'ashcoat' }, { kind: 'pass' },
        NEXT, { kind: 'block', ref: 'grizzly', on: 'dreadmaw' }, { kind: 'block', ref: 'ashcoat', on: 'brute' }, { kind: 'block', ref: 'elves', on: 'brute' },
        { kind: 'tap', ref: 'forest-2' }, { kind: 'cast', ref: 'growth', target: 'grizzly' }, { kind: 'cast', ref: 'mutagenic', target: 'grizzly' }] },
      { ref: 'growth', why: 'Giant Growth makes the Bears 5/5: enough.', line: [{ kind: 'tap', ref: 'forest-1' }, { kind: 'tap', ref: 'stone' }, { kind: 'cast', ref: 'ashcoat' }, { kind: 'pass' },
        NEXT, { kind: 'block', ref: 'grizzly', on: 'dreadmaw' }, { kind: 'block', ref: 'ashcoat', on: 'brute' }, { kind: 'block', ref: 'elves', on: 'brute' },
        { kind: 'tap', ref: 'forest-2' }, { kind: 'cast', ref: 'growth', target: 'grizzly' }, { kind: 'pass' }] },
    ],
    reactions: ['grizzly', 'ashcoat', 'elves'].map((ref) => (
      { who: 'opp', when: { kind: 'cast', target: ref }, do: [{ kind: 'tap', ref: 'their-mountain' }, { kind: 'cast', ref: 'their-shock', target: ref }] })),
    rules: [
      { cr: '702.111b', quote: 'A creature with menace can’t be blocked except by two or more creatures.' },
      { cr: '506.4b', quote: 'Tapping or untapping a creature that’s already been declared as an attacker or blocker doesn’t remove it from combat and doesn’t prevent its combat damage.' },
    ],
    setup: {
      turn: 6, active: 'opp', step: 'attackers',
      you: {
        life: 4,
        battlefield: [{ ref: 'forest-1', name: 'Forest' }, { ref: 'forest-2', name: 'Forest' }, { ref: 'stone', name: 'Mind Stone' }, { ref: 'elves', name: 'Llanowar Elves' }, { ref: 'grizzly', name: 'Grizzly Bears' }],
        hand: [{ ref: 'ashcoat', name: 'Ashcoat Bear' }, { ref: 'growth', name: 'Giant Growth' }, { ref: 'mutagenic', name: 'Mutagenic Growth' }],
      },
      opp: {
        battlefield: [{ ref: 'their-mountain', name: 'Mountain' }, { ref: 'dreadmaw', name: 'Colossal Dreadmaw' }, { ref: 'brute', name: 'Boggart Brute' }, { ref: 'drake', name: 'Wind Drake' }],
        hand: [{ ref: 'their-shock', name: 'Shock' }],
      },
      opening: [{ kind: 'attack', ref: 'dreadmaw' }, { kind: 'attack', ref: 'brute' }, { kind: 'attack', ref: 'drake' }],
    },
    goal: SURVIVED,
    fail: DEAD,
    hints: ['One blocker can’t stop the Brute.', 'A pump cast in answer resolves first.', 'Tapping a blocker doesn’t take it out of combat.'],
    explain: 'Flash in Ashcoat Bear with a Forest and the Mind Stone, before blocks: the Boggart Brute has menace, so the Bear and the Elves block it together. The Grizzly Bears block the Dreadmaw. Giant Growth them, and when they Shock the Bears, answer with Mutagenic Growth paid with the blocking Elves’ green (2 life would be too much). The Bears end 7/7 with 2 damage, so only 1 of the Dreadmaw’s 6 tramples over; with the Drake’s 2 you end at 1.',
    solution: [
      { kind: 'tap', ref: 'forest-1' }, { kind: 'tap', ref: 'stone' }, { kind: 'cast', ref: 'ashcoat' }, { kind: 'pass' },
        NEXT, { kind: 'block', ref: 'grizzly', on: 'dreadmaw' }, { kind: 'block', ref: 'ashcoat', on: 'brute' }, { kind: 'block', ref: 'elves', on: 'brute' },
        { kind: 'tap', ref: 'forest-2' }, { kind: 'cast', ref: 'growth', target: 'grizzly' },
      { kind: 'tap', ref: 'elves' }, { kind: 'cast', ref: 'mutagenic', target: 'grizzly' }, { kind: 'pass' }, { kind: 'pass' }, { kind: 'pass' },
      NEXT, NEXT, NEXT, NEXT, NEXT, NEXT,
    ],
  },
];
