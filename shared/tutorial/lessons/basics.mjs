// Basics lessons (docs/tutorial-plan.md, categories 0 "Using the table" and 1 "Basics"). Lesson format: shared/tutorial/runner.mjs. Card
// fields i, t, m, k, pt, mn are copied from the card list (scripts/test-tutorial-cards.mjs compares them); spell and grant say what the card
// does in the tutorial. A card that another lesson file also uses must be described exactly the same way there.

export const CARDS = {
  Forest: { i: '2e781bfd-f8cb-4d20-b977-4359f3a21311', t: 'Basic Land — Forest', m: '', k: [], mn: ['G'] },
  Mountain: { i: '85177bd7-6c50-48da-b692-ae5fe7bd357c', t: 'Basic Land — Mountain', m: '', k: [], mn: ['R'] },
  'Grizzly Bears': { i: '409f9b88-f03e-40b6-9883-68c14c37c0de', t: 'Creature — Bear', m: '{1}{G}', k: [], pt: '2/2' },
  'Llanowar Elves': { i: '6a0b230b-d391-4998-a3f7-7b158a0ec2cd', t: 'Creature — Elf Druid', m: '{G}', k: [], pt: '1/1', mn: ['G'] },
  'Raging Goblin': { i: '3480927c-10da-4817-9954-10aea2bc7100', t: 'Creature — Goblin Berserker', m: '{R}', k: ['Haste'], pt: '1/1' },
  'Wall of Stone': { i: '718da336-ad97-41a6-86bd-4f124e2cc716', t: 'Creature — Wall', m: '{1}{R}{R}', k: ['Defender'], pt: '0/8' },
  'Hill Giant': { i: '14c2be6a-9ca6-4d3a-8dd0-db4ea40799f8', t: 'Creature — Giant', m: '{3}{R}', k: [], pt: '3/3' },
  'Gray Ogre': { i: '11bf2cc0-799f-4eb8-b338-ed7543f469e7', t: 'Creature — Ogre', m: '{2}{R}', k: [], pt: '2/2' },
  'Goblin Piker': { i: '083ec3e7-950c-4e9d-aba5-02ed13d723f0', t: 'Creature — Goblin Warrior', m: '{1}{R}', k: [], pt: '2/1' },
  Shock: { i: 'b23900fb-efe9-43ab-9f67-4545dd01fb9c', t: 'Instant', m: '{R}', k: [], spell: { speed: 'instant', target: 'any', effect: { damage: 2 } } },
  'Volcanic Hammer': { i: '9db3f454-4aeb-4e48-b961-bea760ea8ddf', t: 'Sorcery', m: '{1}{R}', k: [], spell: { speed: 'sorcery', target: 'any', effect: { damage: 3 } } },
  'Sol Ring': { i: 'fc817e07-c1f3-469f-9cf7-0945dea7400f', t: 'Artifact', m: '{1}', k: [], mn: ['CC'] },
  'Mind Stone': { i: '091600ae-6578-4353-8e0f-d170f555bcd0', t: 'Artifact', m: '{2}', k: [], mn: ['C'] },
};

// The dummy's "next" presses, n of them: they walk the rest of a turn without the player clicking through every step.
const nexts = (n) => Array.from({ length: n }, () => ({ kind: 'next' }));
const NEXT = { kind: 'next' };

export const LESSONS = [
  // ---- 0. Using the table ----
  {
    id: 'table-draw-tap', category: 'table', level: 1, kind: 'locked',
    title: 'Draw, tap, untap', teaches: 'The three moves you make every turn.',
    rules: [
      { cr: '121.1', quote: 'A player draws a card by putting the top card of their library into their hand.' },
      { cr: '701.26a', quote: 'To tap a permanent, turn it sideways from an upright position. Only untapped permanents can be tapped.' },
      { cr: '701.26b', quote: 'To untap a permanent, rotate it back to the upright position from a sideways position.' },
    ],
    setup: { step: 'main1', you: { battlefield: [{ ref: 'forest', name: 'Forest' }], library: [{ ref: 'bears', name: 'Grizzly Bears' }] } },
    steps: [
      { say: 'Draw a card.', expect: { kind: 'draw' } },
      { say: 'Tap the Forest.', expect: { kind: 'tap', ref: 'forest' } },
      { say: 'Untap the Forest.', expect: { kind: 'untap', ref: 'forest' } },
    ],
    hints: ['Tapped means turned sideways.'],
    explain: 'Drawing takes the top card of your library. Tapping turns a card sideways to use it, here for {G}. Your cards untap on their own at the start of your turn; untap by hand only to fix a mistake.',
    solution: [{ kind: 'draw' }, { kind: 'tap', ref: 'forest' }, { kind: 'untap', ref: 'forest' }],
  },
  {
    id: 'table-steps', category: 'table', level: 1, kind: 'locked',
    title: 'The steps of a turn', teaches: 'Walk one whole turn, step by step.',
    rules: [
      { cr: '500.1', quote: 'A turn consists of five phases, in this order: beginning, precombat main, combat, postcombat main, and ending.' },
      { cr: '501.1', quote: 'The beginning phase consists of three steps, in this order: untap, upkeep, and draw.' },
      { cr: '506.1', quote: 'The declare blockers and combat damage steps are skipped if no creatures are declared as attackers' },
    ],
    setup: { turn: 3, step: 'untap', you: { library: [{ ref: 'forest', name: 'Forest' }] } }, // (turn 3: the player who goes first skips the draw of turn 1, 103.8a)
    steps: [
      { say: 'Next: Upkeep.', expect: NEXT },
      { say: 'Next: Draw. You draw a card.', expect: NEXT },
      { say: 'Next: Main 1.', expect: NEXT },
      { say: 'Next: Begin combat.', expect: NEXT },
      { say: 'Next: Attackers.', expect: NEXT },
      { say: 'No attackers. Next: End combat.', expect: NEXT },
      { say: 'Next: Main 2.', expect: NEXT },
      { say: 'Next: End.', expect: NEXT },
      { say: 'Next: Cleanup.', expect: NEXT },
    ],
    hints: ['Watch the step strip.'],
    explain: 'A turn is untap, upkeep, draw, main 1, combat, main 2, end and cleanup. With no attackers, blocks and damage are skipped. The game table shows combat as one step, so its strip has 7 steps.',
    solution: nexts(9),
  },

  // ---- 1. Basics ----
  {
    id: 'basics-play-land', category: 'basics', level: 1, kind: 'locked',
    title: 'Play a land', teaches: 'One land per turn, in your main phase.',
    rules: [
      { cr: '305.2', quote: 'A player can normally play one land during their turn' },
      { cr: '116.2a', quote: 'A player can take this action any time they have priority and the stack is empty during a main phase of their turn.' },
    ],
    setup: { step: 'main2', you: { hand: [{ ref: 'forest', name: 'Forest' }, { ref: 'mountain', name: 'Mountain' }], library: ['Forest'] }, opp: { library: ['Forest'] } }, // (a card each to draw: drawing from an empty library loses, 704.5b)
    steps: [
      { say: 'Play the Forest.', expect: { kind: 'play', ref: 'forest' } },
      { say: 'One land a turn. Next: end it.', expect: NEXT, then: nexts(15) },
      { say: 'New turn: play the Mountain.', expect: { kind: 'play', ref: 'mountain' } },
    ],
    hints: ['Lands don’t use the stack.'],
    explain: 'You may play one land on each of your turns, in a main phase with the stack empty. It is a special action: no mana, no stack, nobody can respond. The Mountain had to wait for your next turn.',
    solution: [{ kind: 'play', ref: 'forest' }, NEXT, { kind: 'play', ref: 'mountain' }],
  },
  {
    id: 'basics-tap-mana', category: 'basics', level: 1, kind: 'locked',
    title: 'Tap for mana', teaches: 'Mana comes at once and empties each step.',
    rules: [
      { cr: '605.3b', quote: 'An activated mana ability doesn’t go on the stack, so it can’t be targeted, countered, or otherwise responded to.' },
      { cr: '106.4', quote: 'Each player’s mana pool empties at the end of each step and phase' },
    ],
    setup: { step: 'main1', you: { battlefield: [{ ref: 'mountain', name: 'Mountain' }, { ref: 'forest', name: 'Forest' }], hand: [{ ref: 'shock', name: 'Shock' }] } },
    steps: [
      { say: 'Tap the Mountain for {R}.', expect: { kind: 'tap', ref: 'mountain' } },
      { say: 'Cast Shock at the opponent.', expect: { kind: 'cast', ref: 'shock', target: 'opp' } },
      { say: 'Pass: it resolves.', expect: { kind: 'pass' } },
      { say: 'Tap the Forest for {G}.', expect: { kind: 'tap', ref: 'forest' } },
      { say: 'Next: the {G} is lost.', expect: NEXT },
    ],
    hints: ['Shock costs {R}.'],
    explain: 'Tapping a land adds its mana right away, with no stack. Spend it on a spell, like Shock. Mana you don’t spend empties when the step or phase ends, so tap only when you need it.',
    solution: [{ kind: 'tap', ref: 'mountain' }, { kind: 'cast', ref: 'shock', target: 'opp' }, { kind: 'pass' }, { kind: 'tap', ref: 'forest' }, NEXT],
  },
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
  {
    id: 'basics-summoning-sickness', category: 'basics', level: 1, kind: 'locked',
    title: 'Summoning sickness', teaches: 'New creatures wait a turn, unless haste.',
    rules: [
      { cr: '302.6', quote: 'A creature can’t attack unless it has been under its controller’s control continuously since their most recent turn began.' },
      { cr: '702.10b', quote: 'If a creature has haste, it can attack even if it hasn’t been controlled by its controller continuously since their most recent turn began.' },
    ],
    setup: {
      step: 'main1',
      you: { battlefield: [{ ref: 'elves', name: 'Llanowar Elves', sick: true }, { ref: 'bears', name: 'Grizzly Bears', sick: true }, { ref: 'goblin', name: 'Raging Goblin', sick: true }] },
    },
    steps: [
      { say: 'Next: Begin combat.', expect: NEXT },
      { say: 'Next: Attackers.', expect: NEXT },
      { say: 'Only the Goblin has haste: attack.', expect: { kind: 'attack', ref: 'goblin' } },
      { say: 'Next: Blockers.', expect: NEXT },
      { say: 'Next: Damage.', expect: NEXT },
    ],
    hints: ['Haste ignores the wait.'],
    explain: 'All three came in this turn. The Elves and the Bears can’t attack, and the Elves can’t tap for mana yet either. Raging Goblin has haste, so it attacks right away.',
    solution: [NEXT, NEXT, { kind: 'attack', ref: 'goblin' }, NEXT, NEXT],
  },
  {
    id: 'basics-artifacts-not-sick', category: 'basics', level: 1, kind: 'locked',
    title: 'Artifacts aren’t sick', teaches: 'Only creatures wait a turn to tap.',
    rules: [
      { cr: '302.6', quote: 'A creature’s activated ability with the tap symbol or the untap symbol in its activation cost can’t be activated unless the creature has been under its controller’s control' },
    ],
    setup: { step: 'main1', you: { battlefield: [{ ref: 'mountain', name: 'Mountain' }], hand: [{ ref: 'sol-ring', name: 'Sol Ring' }, { ref: 'mind-stone', name: 'Mind Stone' }] } },
    steps: [
      { say: 'Tap the Mountain.', expect: { kind: 'tap', ref: 'mountain' } },
      { say: 'Cast Sol Ring.', expect: { kind: 'cast', ref: 'sol-ring' } },
      { say: 'Pass: it resolves.', expect: { kind: 'pass' } },
      { say: 'Tap Sol Ring now for {C}{C}.', expect: { kind: 'tap', ref: 'sol-ring' } },
      { say: 'Cast Mind Stone.', expect: { kind: 'cast', ref: 'mind-stone' } },
      { say: 'Pass: it resolves.', expect: { kind: 'pass' } },
    ],
    hints: ['Sol Ring isn’t a creature.'],
    explain: 'Summoning sickness is a creature rule. Sol Ring is an artifact, so it taps for {C}{C} the turn it arrives, enough for Mind Stone.',
    solution: [{ kind: 'tap', ref: 'mountain' }, { kind: 'cast', ref: 'sol-ring' }, { kind: 'pass' }, { kind: 'tap', ref: 'sol-ring' }, { kind: 'cast', ref: 'mind-stone' }, { kind: 'pass' }],
  },
  {
    id: 'basics-attack', category: 'basics', level: 1, kind: 'locked',
    title: 'Attack', teaches: 'Attack in combat; unblocked damage hits them.',
    rules: [
      { cr: '508.1a', quote: 'The active player chooses which creatures that they control, if any, will attack. The chosen creatures must be untapped' },
      { cr: '508.1f', quote: 'The active player taps the chosen creatures.' },
      { cr: '510.1b', quote: 'An unblocked creature assigns its combat damage to the player, planeswalker, or battle it’s attacking.' },
    ],
    setup: { step: 'main1', you: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }] } },
    steps: [
      { say: 'Next: Begin combat.', expect: NEXT },
      { say: 'Next: Attackers.', expect: NEXT },
      { say: 'Attack with the Bears.', expect: { kind: 'attack', ref: 'bears' } },
      { say: 'Next: Blockers (they have none).', expect: NEXT },
      { say: 'Next: Damage.', expect: NEXT },
    ],
    hints: ['Attacking taps the creature.'],
    explain: 'You pick attackers in the attack step, and attacking taps them. Nobody blocked, so the Bears deal their 2 damage to the player: 20 down to 18.',
    solution: [NEXT, NEXT, { kind: 'attack', ref: 'bears' }, NEXT, NEXT],
  },
  {
    id: 'basics-block', category: 'basics', level: 1, kind: 'locked',
    title: 'Block', teaches: 'Put a creature in the way of an attacker.',
    rules: [
      { cr: '509.1a', quote: 'The defending player chooses which creatures they control, if any, will block. The chosen creatures must be untapped' },
      { cr: '510.1c', quote: 'A blocked creature assigns its combat damage to the creatures blocking it.' },
    ],
    setup: {
      turn: 2, active: 'opp', step: 'attackers',
      you: { battlefield: [{ ref: 'wall', name: 'Wall of Stone' }] },
      opp: { battlefield: [{ ref: 'giant', name: 'Hill Giant' }] },
      opening: [{ kind: 'attack', ref: 'giant' }],
    },
    steps: [
      { say: 'Their Giant attacks. Next: Blockers.', expect: NEXT },
      { say: 'Block the Giant with the Wall.', expect: { kind: 'block', ref: 'wall', on: 'giant' } },
      { say: 'Next: Damage.', expect: NEXT },
    ],
    hints: ['Defender can still block.'],
    explain: 'In their attack, you choose blockers. The Giant’s 3 damage goes to the Wall, not to you, and a 0/8 Wall survives it. Defender stops a creature attacking, never blocking.',
    solution: [NEXT, { kind: 'block', ref: 'wall', on: 'giant' }, NEXT],
  },
  {
    id: 'basics-combat-damage', category: 'basics', level: 1, kind: 'quiz',
    title: 'Who dies?', teaches: 'Creatures deal combat damage at once.',
    rules: [
      { cr: '510.2', quote: 'Second, all combat damage that’s been assigned is dealt simultaneously.' },
      { cr: '704.5g', quote: '… the total damage marked on it is greater than or equal to its toughness, that creature has been dealt lethal damage and is destroyed.' },
    ],
    setup: {
      step: 'blockers',
      you: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears', tapped: true }] },
      opp: { battlefield: [{ ref: 'ogre', name: 'Gray Ogre' }] },
      combat: { attacks: { bears: 'opp' }, blocks: { ogre: 'bears' } },
    },
    question: 'Your Bears (2/2) meet their Ogre (2/2). Who dies?', choices: ['Both', 'Only the Bears', 'Only the Ogre', 'Neither'], answer: 0,
    hints: ['Nobody strikes first here.'],
    explain: 'Both deal 2 damage at the same moment. Each has toughness 2, so each has lethal damage and both die. Attacking doesn’t mean you hit first.',
    solution: [{ kind: 'answer', pick: 0 }],
  },
  {
    id: 'basics-whole-turn', category: 'basics', level: 2, kind: 'locked',
    title: 'A whole turn', teaches: 'Untap, draw, land, attack.',
    rules: [
      { cr: '502.3', quote: 'Third, the active player determines which permanents they control will untap. Then they untap them all simultaneously.' },
      { cr: '504.1', quote: 'First, the active player draws a card.' },
      { cr: '103.8a', quote: 'In a two-player game, the player who plays first skips the draw step' },
    ],
    setup: {
      turn: 1, active: 'opp', step: 'cleanup',
      you: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears', tapped: true }], library: [{ ref: 'forest', name: 'Forest' }] },
    },
    steps: [
      { say: 'Next: your turn. Untap.', expect: NEXT },
      { say: 'Next: Upkeep.', expect: NEXT },
      { say: 'Next: Draw.', expect: NEXT },
      { say: 'Next: Main 1.', expect: NEXT },
      { say: 'Play the Forest you drew.', expect: { kind: 'play', ref: 'forest' } },
      { say: 'Next: Begin combat.', expect: NEXT },
      { say: 'Next: Attackers.', expect: NEXT },
      { say: 'Attack with the Bears.', expect: { kind: 'attack', ref: 'bears' } },
      { say: 'Next: Blockers.', expect: NEXT },
      { say: 'Next: Damage.', expect: NEXT },
    ],
    hints: ['Your Bears untap first.'],
    explain: 'Your turn starts by untapping everything, so the Bears are ready again. Then you draw: only the player who went first skips that draw, on turn 1. Play a land, then attack.',
    solution: [NEXT, NEXT, NEXT, NEXT, { kind: 'play', ref: 'forest' }, NEXT, NEXT, { kind: 'attack', ref: 'bears' }, NEXT, NEXT],
  },
  {
    id: 'basics-instant-vs-sorcery', category: 'basics', level: 2, kind: 'locked',
    title: 'Instant or sorcery', teaches: 'Instants any time; sorceries on your turn.',
    rules: [
      { cr: '117.1a', quote: 'A player may cast an instant spell any time they have priority.' },
      { cr: '307.1', quote: 'A player who has priority may cast a sorcery card from their hand during a main phase of their turn when the stack is empty.' },
    ],
    setup: {
      turn: 2, active: 'opp', step: 'attackers',
      you: {
        battlefield: [{ ref: 'mountain-1', name: 'Mountain' }, { ref: 'mountain-2', name: 'Mountain' }],
        hand: [{ ref: 'shock', name: 'Shock' }, { ref: 'hammer', name: 'Volcanic Hammer' }],
        library: ['Mountain'],
      },
      opp: { battlefield: [{ ref: 'piker', name: 'Goblin Piker' }] },
      opening: [{ kind: 'attack', ref: 'piker' }],
    },
    steps: [
      { say: 'Their Piker attacks. Tap a Mountain.', expect: { kind: 'tap', ref: 'mountain-1' } },
      { say: 'Shock is an instant: cast it.', expect: { kind: 'cast', ref: 'shock', target: 'piker' } },
      { say: 'Pass: it resolves.', expect: { kind: 'pass' } },
      { say: 'Hammer is a sorcery: not now. Next.', expect: NEXT, then: nexts(9) },
      { say: 'Your main phase. Tap a Mountain.', expect: { kind: 'tap', ref: 'mountain-1' } },
      { say: 'Tap the other Mountain.', expect: { kind: 'tap', ref: 'mountain-2' } },
      { say: 'Cast Volcanic Hammer at the opponent.', expect: { kind: 'cast', ref: 'hammer', target: 'opp' } },
      { say: 'Pass: it resolves.', expect: { kind: 'pass' } },
    ],
    hints: ['Sorceries wait for your turn.'],
    explain: 'Shock is an instant, so you cast it in their attack and the Piker dies. Volcanic Hammer is a sorcery: only in your own main phase, with the stack empty.',
    solution: [
      { kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'shock', target: 'piker' }, { kind: 'pass' }, NEXT,
      { kind: 'tap', ref: 'mountain-1' }, { kind: 'tap', ref: 'mountain-2' }, { kind: 'cast', ref: 'hammer', target: 'opp' }, { kind: 'pass' },
    ],
  },
  {
    id: 'basics-damage-wears-off', category: 'basics', level: 2, kind: 'locked',
    title: 'Damage wears off', teaches: 'Damage on a creature is gone at end of turn.',
    rules: [
      { cr: '120.6', quote: 'Damage marked on a creature remains until the cleanup step, even if that permanent stops being a creature.' },
      { cr: '514.2', quote: 'all damage marked on permanents (including phased-out permanents) is removed and all “until end of turn” and “this turn” effects end.' },
    ],
    setup: {
      step: 'main1',
      you: { battlefield: [{ ref: 'mountain-1', name: 'Mountain' }, { ref: 'mountain-2', name: 'Mountain' }], hand: [{ ref: 'shock-1', name: 'Shock' }, { ref: 'shock-2', name: 'Shock' }] },
      opp: { battlefield: [{ ref: 'giant', name: 'Hill Giant' }] },
    },
    steps: [
      { say: 'Tap a Mountain.', expect: { kind: 'tap', ref: 'mountain-1' } },
      { say: 'Shock the Giant.', expect: { kind: 'cast', ref: 'shock-1', target: 'giant' } },
      { say: 'Pass: 2 damage, it lives.', expect: { kind: 'pass' } },
      { say: 'Next: end your turn.', expect: NEXT, then: nexts(7) },
      { say: 'Their upkeep. Tap a Mountain.', expect: { kind: 'tap', ref: 'mountain-2' } },
      { say: 'Shock the Giant again.', expect: { kind: 'cast', ref: 'shock-2', target: 'giant' } },
      { say: 'Pass: it still lives.', expect: { kind: 'pass' } },
    ],
    hints: ['Cleanup removes damage.'],
    explain: 'The first Shock marked 2 damage on the 3/3 Giant, but cleanup removed it. The second Shock started from zero. To kill it, deal 3 in the same turn.',
    solution: [
      { kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'shock-1', target: 'giant' }, { kind: 'pass' }, NEXT,
      { kind: 'tap', ref: 'mountain-2' }, { kind: 'cast', ref: 'shock-2', target: 'giant' }, { kind: 'pass' },
    ],
  },
  {
    id: 'basics-hand-size', category: 'basics', level: 1, kind: 'locked',
    title: 'Seven cards in hand', teaches: 'Discard down to seven at cleanup.',
    rules: [
      { cr: '402.2', quote: 'Each player has a maximum hand size, which is normally seven cards.' },
      { cr: '514.1', quote: 'First, if the active player’s hand contains more cards than their maximum hand size (normally seven), they discard enough cards to reduce their hand size to that number.' },
    ],
    setup: {
      step: 'end',
      you: { hand: ['Forest', 'Forest', 'Forest', 'Forest', 'Mountain', 'Mountain', 'Mountain', { ref: 'extra', name: 'Mountain' }] },
    },
    steps: [
      { say: 'Eight cards. Next: Cleanup.', expect: NEXT },
      { say: 'Discard a Mountain.', expect: { kind: 'move', ref: 'extra', to: 'graveyard' } },
    ],
    hints: ['The limit is checked at cleanup.'],
    explain: 'You may hold any number of cards during the turn. At your cleanup step, you discard down to seven.',
    solution: [NEXT, { kind: 'move', ref: 'extra', to: 'graveyard' }],
  },
];
