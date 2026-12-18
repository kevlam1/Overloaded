// Basics lessons (docs/tutorial-plan.md, the groups "Using the table", "First steps" and "A full turn"). Lesson format: shared/tutorial/runner.mjs. Card
// fields i, t, m, k, pt, mn come from the card list (shared/tutorial/card-data.mjs, written by scripts/make-tutorial-cards.mjs); spell and grant say what the card
// does in the tutorial. A card that another lesson file also uses must be described exactly the same way there.

export const CARDS = {
  Forest: {},
  Mountain: {},
  'Grizzly Bears': {},
  'Llanowar Elves': {},
  'Raging Goblin': {},
  'Wall of Stone': {},
  'Hill Giant': {},
  'Gray Ogre': {},
  'Goblin Piker': {},
  Shock: { spell: { speed: 'instant', target: 'any', effect: { damage: 2 } } },
  'Volcanic Hammer': { spell: { speed: 'sorcery', target: 'any', effect: { damage: 3 } } },
  'Sol Ring': {},
  'Mind Stone': {},
  'Giant Growth': { spell: { speed: 'instant', target: 'creature', effect: { pump: [3, 3] } } },
};

// The dummy's "next" presses, n of them: they walk the rest of a turn without the player clicking through every step.
const nexts = (n) => Array.from({ length: n }, () => ({ kind: 'next' }));
const NEXT = { kind: 'next' };
// From the player's Next in Main 1 to their next untap step: the rest of their turn and the whole of the dummy's, each step a Next (counted with the engine, 2026-12-11).
const END_TO_YOUR_UNTAP = 16;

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
    // (Kevin, 2026-12-11: it used to start in Main 1 while saying "Draw a card", and end by untapping by hand, which the explanation said not to do.
    // Now it starts in the draw step of turn 3, as the first player skips the draw of turn 1 (103.8a), and the Forest untaps on its own in the next untap step.)
    setup: { turn: 3, step: 'draw', you: { battlefield: [{ ref: 'forest', name: 'Forest' }], library: [{ ref: 'bears', name: 'Grizzly Bears' }] }, opp: { library: ['Forest'] } },
    steps: [
      { say: 'Draw: click Draw or your Library.', expect: { kind: 'draw' } },
      { say: 'Next: Main 1.', expect: NEXT },
      { say: 'Tap the Forest.', expect: { kind: 'tap', ref: 'forest' } },
      { say: 'End your turn: Next step.', expect: NEXT, then: nexts(END_TO_YOUR_UNTAP) },
    ],
    hints: ['Tapped means turned sideways.'],
    explain: 'You draw in your draw step. Tapping turns a card sideways to use it, here for {G}. At the start of your next turn, in the untap step, your cards untap on their own.',
    solution: [{ kind: 'draw' }, NEXT, { kind: 'tap', ref: 'forest' }, NEXT],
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
  // The table's own tools (2026-12-17, plan part B): a lesson's tools list turns on the table's menus for it (TOOL_OF in runner.mjs); the other lessons keep
  // their menus to real moves of the game. Each uses the table's words: Move to, +1/+1 counter, Exact copy, Create token, Scry, Surveil, Move top X cards.
  {
    id: 'table-move-zones', category: 'table', level: 1, kind: 'locked', tools: ['move'],
    title: 'Move to: where cards go', teaches: 'Moving cards between zones by hand.',
    rules: [
      { cr: '400.1', quote: 'A zone is a place where objects can be during a game. There are normally seven zones: library, hand, battlefield, graveyard, stack, exile, and command.' },
      { cr: '401.1', quote: 'When a game begins, each player’s deck becomes their library.' },
    ],
    setup: { step: 'main1', you: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }, { ref: 'giant', name: 'Hill Giant' }], hand: [{ ref: 'elves', name: 'Llanowar Elves' }, { ref: 'shock', name: 'Shock' }] } },
    steps: [
      { say: 'Bears: Move to, Graveyard.', expect: { kind: 'move', ref: 'bears', to: 'graveyard' } },
      { say: 'Giant: Move to, Exile.', expect: { kind: 'move', ref: 'giant', to: 'exile' } },
      { say: 'Elves: Move to, Top of library.', expect: { kind: 'move', ref: 'elves', to: 'library', bottom: false } },
      { say: 'Shock: Move to, Bottom of library.', expect: { kind: 'move', ref: 'shock', to: 'library', bottom: true } },
    ],
    hints: ['Click the highlighted card.', 'Or drag it onto the pile.'],
    explain: 'On the table you move cards yourself, as with paper cards: click or right-click a card and use Move to, or drag it onto a pile. A card dropped on your library goes on top. Top of library is the next card you draw; Bottom of library is the last.',
    solution: [{ kind: 'move', ref: 'bears', to: 'graveyard' }, { kind: 'move', ref: 'giant', to: 'exile' }, { kind: 'move', ref: 'elves', to: 'library', bottom: false }, { kind: 'move', ref: 'shock', to: 'library', bottom: true }],
  },
  {
    id: 'table-life-counters', category: 'table', level: 1, kind: 'locked', tools: ['life', 'counters'],
    title: 'Life and counters', teaches: 'Your life buttons, and a +1/+1 counter.',
    rules: [
      { cr: '119.3', quote: 'If an effect causes a player to gain life or lose life, that player’s life total is adjusted accordingly.' },
      { cr: '122.1a', quote: 'A +X/+Y counter on a creature … adds X to that object’s power and Y to that object’s toughness.' },
    ],
    setup: { step: 'main1', you: { life: 20, battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }] } },
    steps: [
      { say: 'Lose 1 life: the − on your pill.', expect: { kind: 'life', delta: -1 } },
      { say: 'Again: −.', expect: { kind: 'life', delta: -1 } },
      { say: 'Gain 1 back: the +.', expect: { kind: 'life', delta: 1 } },
      { say: 'Bears: +1/+1 counter.', expect: { kind: 'counter', ref: 'bears' } },
    ],
    hints: ['The buttons sit beside your life.'],
    explain: 'Nobody changes your life for you: when a card says you lose or gain life, press − or + on your own pill. A +1/+1 counter stays on the card and makes it bigger for good; here the Bears are 3/3.',
    solution: [{ kind: 'life', delta: -1 }, { kind: 'life', delta: -1 }, { kind: 'life', delta: 1 }, { kind: 'counter', ref: 'bears' }],
  },
  {
    id: 'table-tokens-copies', category: 'table', level: 1, kind: 'locked', tools: ['tokens'], tokens: ['Elephant', 'Treasure'],
    title: 'Tokens and copies', teaches: 'Make a token, and a copy of a card.',
    rules: [
      { cr: '111.1', quote: 'Some effects put tokens onto the battlefield. A token is a marker used to represent any permanent that isn’t represented by a card.' },
      { cr: '707.2', quote: 'When copying an object, the copy acquires the copiable values of the original object’s characteristics …' },
    ],
    setup: { step: 'main1', you: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }] } },
    steps: [
      { say: 'Bears: Exact copy.', expect: { kind: 'copy', ref: 'bears' } },
      { say: 'Right-click your battlefield.', expect: { kind: 'token', name: 'Elephant' } },
    ],
    hints: ['Create token, then Elephant.'],
    explain: 'A token is a card that isn’t a real card: Create token makes one, and Exact copy makes a token copy of a card. A token that leaves the battlefield is gone. The table lets you search every token; here there are two.',
    solution: [{ kind: 'copy', ref: 'bears' }, { kind: 'token', name: 'Elephant' }],
  },
  {
    id: 'table-stack-library', category: 'table', level: 1, kind: 'locked', tools: ['library'],
    title: 'Scry, surveil, mill', teaches: 'The library’s menu: look at and move top cards.',
    rules: [
      { cr: '701.22a', quote: 'To “scry N” means to look at the top N cards of your library, then put any number of them on the bottom of your library in any order and the rest on top of your library in any order.' },
      { cr: '701.25a', quote: 'To “surveil N” means to look at the top N cards of your library, then put any number of them into your graveyard and the rest on top of your library in any order.' },
      { cr: '701.17a', quote: 'For a player to mill a number of cards, that player puts that many cards from the top of their library into their graveyard.' },
    ],
    setup: { step: 'main1', you: { library: [{ ref: 'shock', name: 'Shock' }, { ref: 'forest', name: 'Forest' }, { ref: 'giant', name: 'Hill Giant' }, { ref: 'elves', name: 'Llanowar Elves' }] } },
    steps: [
      { say: 'Click your Library: Scry 1.', expect: { kind: 'library', what: 'scry', count: 1 } },
      { say: 'Put the Shock on the bottom.', expect: { kind: 'scry', bottom: ['shock'] } },
      { say: 'Library again: Surveil 1.', expect: { kind: 'library', what: 'surveil', count: 1 } },
      { say: 'Put the Forest in the graveyard.', expect: { kind: 'surveil', grave: ['forest'] } },
      { say: 'Mill 1: Move top X cards.', expect: { kind: 'library', what: 'mill', count: 1 } },
    ],
    hints: ['Mill: Move top X cards, Graveyard.'],
    explain: 'Scry looks at the top card and may put it on the bottom. Surveil may put it in your graveyard instead. Mill puts the top cards straight into your graveyard, unseen. Your library’s menu does all three.',
    solution: [{ kind: 'library', what: 'scry', count: 1 }, { kind: 'scry', bottom: ['shock'] }, { kind: 'library', what: 'surveil', count: 1 }, { kind: 'surveil', grave: ['forest'] }, { kind: 'library', what: 'mill', count: 1 }],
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
      { say: 'Click Resolve.', expect: { kind: 'pass' } },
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
      { say: 'Click Resolve.', expect: { kind: 'pass' } },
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
      { say: 'Click Resolve.', expect: { kind: 'pass' } },
      { say: 'Tap Sol Ring now for {C}{C}.', expect: { kind: 'tap', ref: 'sol-ring' } },
      { say: 'Cast Mind Stone.', expect: { kind: 'cast', ref: 'mind-stone' } },
      { say: 'Click Resolve.', expect: { kind: 'pass' } },
    ],
    hints: ['Sol Ring isn’t a creature.'],
    explain: 'Summoning sickness is a creature rule. Sol Ring is an artifact, so it taps for {C}{C} the turn it arrives, enough for Mind Stone.',
    solution: [{ kind: 'tap', ref: 'mountain' }, { kind: 'cast', ref: 'sol-ring' }, { kind: 'pass' }, { kind: 'tap', ref: 'sol-ring' }, { kind: 'cast', ref: 'mind-stone' }, { kind: 'pass' }],
  },
  {
    id: 'basics-attack', category: 'turn', level: 1, kind: 'locked',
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
    id: 'basics-block', category: 'turn', level: 1, kind: 'locked',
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
    id: 'basics-combat-damage', category: 'turn', level: 1, kind: 'quiz',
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
    id: 'basics-whole-turn', category: 'turn', level: 2, kind: 'locked',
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
      { say: 'Click Resolve.', expect: { kind: 'pass' } },
      { say: 'Hammer is a sorcery: not now. Next.', expect: NEXT, then: nexts(9) },
      { say: 'Your main phase. Tap a Mountain.', expect: { kind: 'tap', ref: 'mountain-1' } },
      { say: 'Tap the other Mountain.', expect: { kind: 'tap', ref: 'mountain-2' } },
      { say: 'Cast Volcanic Hammer at the opponent.', expect: { kind: 'cast', ref: 'hammer', target: 'opp' } },
      { say: 'Click Resolve.', expect: { kind: 'pass' } },
    ],
    hints: ['Sorceries wait for your turn.'],
    explain: 'Shock is an instant, so you cast it in their attack and the Piker dies. Volcanic Hammer is a sorcery: only in your own main phase, with the stack empty.',
    solution: [
      { kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'shock', target: 'piker' }, { kind: 'pass' }, NEXT,
      { kind: 'tap', ref: 'mountain-1' }, { kind: 'tap', ref: 'mountain-2' }, { kind: 'cast', ref: 'hammer', target: 'opp' }, { kind: 'pass' },
    ],
  },
  {
    id: 'basics-damage-wears-off', category: 'turn', level: 2, kind: 'locked',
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
      { say: 'Resolve: 2 damage, it lives.', expect: { kind: 'pass' } },
      { say: 'Next: end your turn.', expect: NEXT, then: nexts(7) },
      { say: 'Their upkeep. Tap a Mountain.', expect: { kind: 'tap', ref: 'mountain-2' } },
      { say: 'Shock the Giant again.', expect: { kind: 'cast', ref: 'shock-2', target: 'giant' } },
      { say: 'Resolve: it still lives.', expect: { kind: 'pass' } },
    ],
    hints: ['Cleanup removes damage.'],
    explain: 'The first Shock marked 2 damage on the 3/3 Giant, but cleanup removed it. The second Shock started from zero. To kill it, deal 3 in the same turn.',
    solution: [
      { kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'shock-1', target: 'giant' }, { kind: 'pass' }, NEXT,
      { kind: 'tap', ref: 'mountain-2' }, { kind: 'cast', ref: 'shock-2', target: 'giant' }, { kind: 'pass' },
    ],
  },
  {
    id: 'basics-hand-size', category: 'turn', level: 1, kind: 'locked',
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
  {
    id: 'basics-until-end-of-turn', category: 'turn', level: 2, kind: 'locked',
    title: 'Until end of turn', teaches: 'A pump ends in the cleanup step.',
    rules: [
      { cr: '611.2a', quote: 'A continuous effect generated by the resolution of a spell or ability lasts as long as stated by the spell or ability creating it (such as “until end of turn”).' },
      { cr: '514.2', quote: 'all damage marked on permanents (including phased-out permanents) is removed and all “until end of turn” and “this turn” effects end.' },
    ],
    setup: {
      step: 'main1',
      you: { battlefield: [{ ref: 'forest', name: 'Forest' }, { ref: 'bears', name: 'Grizzly Bears' }], hand: [{ ref: 'growth', name: 'Giant Growth' }] },
    },
    steps: [
      { say: 'Tap the Forest for {G}.', expect: { kind: 'tap', ref: 'forest' } },
      { say: 'Giant Growth your Bears.', expect: { kind: 'cast', ref: 'growth', target: 'bears' } },
      { say: 'Resolve: the Bears are 5/5.', expect: { kind: 'pass' } },
      { say: 'Next: end your turn.', expect: NEXT, then: nexts(7) },
    ],
    hints: ['Watch the Bears’ numbers.'],
    explain: 'Giant Growth lasts until end of turn. In your cleanup step it ended, and the Bears went back to 2/2 for their turn. Cast a pump when it matters: in combat, or in response.',
    solution: [{ kind: 'tap', ref: 'forest' }, { kind: 'cast', ref: 'growth', target: 'bears' }, { kind: 'pass' }, NEXT],
  },
  {
    id: 'basics-mulligan', category: 'basics', level: 1, kind: 'quiz',
    title: 'Mulligan', teaches: 'Draw seven again, then bottom one per mulligan.',
    rules: [
      { cr: '103.5', quote: 'A player who is dissatisfied with their initial hand may take a mulligan.' },
      { cr: '103.5', quote: 'then puts a number of those cards equal to the number of times that player has taken a mulligan on the bottom of their library in any order.' },
      { cr: '103.5c', quote: 'In a multiplayer game and in any Brawl game, the first mulligan a player takes doesn’t count toward the number of cards that player will put on the bottom' },
    ],
    setup: { turn: 1, step: 'upkeep', you: { hand: ['Mountain', 'Mountain', 'Mountain', 'Forest', 'Forest', 'Mountain', 'Forest'] } },
    question: 'Seven lands. You mulligan once. How many cards?', choices: ['7', '6', '5'], answer: 1,
    hints: ['One mulligan, one card bottom.'],
    explain: 'You shuffle, draw a fresh seven, then put one card on the bottom for each mulligan: one mulligan keeps six. In Commander and other multiplayer games, the first mulligan is free.',
    solution: [{ kind: 'answer', pick: 1 }],
  },
  // (2026-12-16, Kevin: "continue, ensure quality is up to standard", after Claude's second list of what to teach; ideas 1 to 7)
  {
    id: 'turn-empty-library', category: 'turn', level: 2, kind: 'drill',
    title: 'An empty library at upkeep', aim: 'Win the game.', teaches: 'What happens when your library runs out?',
    rules: [
      { cr: '704.5b', quote: 'If a player attempted to draw a card from a library with no cards in it since the last time state-based actions were checked, that player loses the game.' },
      { cr: '504.1', quote: 'First, the active player draws a card. This turn-based action doesn’t use the stack.' },
    ],
    setup: { turn: 9, step: 'upkeep', you: { battlefield: [{ ref: 'mountain', name: 'Mountain' }], hand: [{ ref: 'shock', name: 'Shock' }], library: [] }, opp: { life: 2 } },
    goal: (state) => state.opp.life <= 0,
    hints: ['Your draw step is next.', 'Shock them now, in your upkeep.'],
    explain: 'Drawing from an empty library loses the game, and your draw step comes right after upkeep. So the Shock had to hit them now, in your upkeep. Waiting for your main phase would have been too late.',
    solution: [{ kind: 'tap', ref: 'mountain' }, { kind: 'cast', ref: 'shock', target: 'opp' }, { kind: 'pass' }],
  },
  {
    id: 'basics-paying-costs', category: 'basics', level: 1, kind: 'drill',
    title: 'Bears and a Shock', picture: 'Grizzly Bears', aim: 'Cast both spells this turn.', teaches: 'Which mana pays a {1}?',
    rules: [
      { cr: '601.2h', quote: 'The player pays the total cost. … Partial payments are not allowed. Unpayable costs can’t be paid.' },
      { cr: '106.4', quote: 'Each player’s mana pool empties at the end of each step and phase, and the player is said to lose this mana.' },
    ],
    setup: {
      step: 'main1',
      you: { battlefield: [{ ref: 'forest-1', name: 'Forest' }, { ref: 'forest-2', name: 'Forest' }, { ref: 'mountain', name: 'Mountain' }], hand: [{ ref: 'bears', name: 'Grizzly Bears' }, { ref: 'shock', name: 'Shock' }] },
    },
    goal: (state) => state.you.battlefield.some((card) => card.uid === 'bears') && state.you.graveyard.some((card) => card.uid === 'shock'),
    fail: (state) => state.you.hand.some((card) => card.uid === 'shock') && state.you.battlefield.find((card) => card.uid === 'mountain')?.tapped && !state.you.pool.R,
    hints: ['Shock needs your only red.', 'Pay the Bears with both Forests.'],
    explain: 'The {1} in a cost can be paid with any color, but {R} needs red. Paying the Bears with a Forest and the Mountain spent your only red, so Shock had nothing left. Pay generic mana with what you won’t need.',
    solution: [{ kind: 'tap', ref: 'forest-1' }, { kind: 'tap', ref: 'forest-2' }, { kind: 'cast', ref: 'bears' }, { kind: 'pass' }, { kind: 'tap', ref: 'mountain' }, { kind: 'cast', ref: 'shock', target: 'opp' }, { kind: 'pass' }],
  },
];
