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
  Plains: {},
  'Ashcoat Bear': {},
  'Liliana of the Veil': {},
  Island: {},
  'Control Magic': { spell: { target: 'creature' }, aura: { control: true } },
  Shock: { spell: { speed: 'instant', target: 'any', effect: { damage: 2 } } },
  'Pressure Point': { spell: { speed: 'instant', target: 'creature', effect: { tap: true, draw: 1 } } },
  'Giant Growth': { spell: { speed: 'instant', target: 'creature', effect: { pump: [3, 3] } } },
  'Fencing Ace': {},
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
  {
    id: 'combat-block-no-tap', category: 'combat', level: 2, kind: 'locked',
    title: 'Blockers and mana', teaches: 'Can a creature that blocked still tap?',
    rules: [
      { cr: '508.1f', quote: 'Tapping a creature when it’s declared as an attacker isn’t a cost; attacking simply causes creatures to become tapped.' },
      { cr: '509.1g', quote: 'Each chosen creature still controlled by the defending player becomes a blocking creature.' },
      { cr: '510.1a', quote: 'Each attacking creature and each blocking creature assigns combat damage equal to its power.' },
    ],
    setup: {
      turn: 2, active: 'opp', step: 'attackers',
      you: { battlefield: [{ ref: 'elves', name: 'Llanowar Elves' }], hand: [{ ref: 'growth', name: 'Giant Growth' }] },
      opp: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }] },
      opening: [{ kind: 'attack', ref: 'bears' }],
    },
    steps: [
      { say: 'Their Bears attack. Next: Blockers.', expect: NEXT },
      { say: 'Block the Bears with your Elves.', expect: { kind: 'block', ref: 'elves', on: 'bears' } },
      { say: 'Still untapped! Tap Elves for {G}.', expect: { kind: 'tap', ref: 'elves' } },
      { say: 'Giant Growth on your Elves.', expect: { kind: 'cast', ref: 'growth', target: 'elves' } },
      { say: 'Resolve: Elves are 4/4.', expect: { kind: 'pass' } },
      { say: 'Next: Damage.', expect: NEXT },
    ],
    hints: ['Blocking leaves it untapped.'],
    explain: 'Attacking taps a creature; blocking doesn’t. Your Elves blocked, then tapped for {G} to pay for Giant Growth. A tapped blocker is still blocking and still deals its damage, so the 4/4 Elves killed the Bears.',
    solution: [NEXT, { kind: 'block', ref: 'elves', on: 'bears' }, { kind: 'tap', ref: 'elves' }, { kind: 'cast', ref: 'growth', target: 'elves' }, { kind: 'pass' }, NEXT],
  },
  {
    id: 'combat-tap-too-late', category: 'combat', level: 2, kind: 'locked',
    title: 'Tapping an attacker', teaches: 'Does tapping stop a creature that’s attacking?',
    rules: [
      { cr: '508.1a', quote: 'The active player chooses which creatures that they control, if any, will attack. The chosen creatures must be untapped' },
      { cr: '506.4', quote: 'A permanent is removed from combat if it leaves the battlefield, if its controller or protector changes, if it phases out, if an effect specifically removes it from combat' },
    ],
    setup: {
      turn: 2, active: 'opp', step: 'begin-combat',
      you: {
        battlefield: [{ ref: 'plains-1', name: 'Plains' }, { ref: 'plains-2', name: 'Plains' }, { ref: 'plains-3', name: 'Plains' }, { ref: 'plains-4', name: 'Plains' }],
        hand: [{ ref: 'point-1', name: 'Pressure Point' }, { ref: 'point-2', name: 'Pressure Point' }],
        library: [{ ref: 'draw-1', name: 'Plains' }, { ref: 'draw-2', name: 'Plains' }],
      },
      opp: { battlefield: [{ ref: 'giant', name: 'Hill Giant' }, { ref: 'bears', name: 'Grizzly Bears' }] },
    },
    steps: [
      { say: 'Their combat begins. Tap a Plains.', expect: { kind: 'tap', ref: 'plains-1' } },
      { say: 'Tap a second Plains.', expect: { kind: 'tap', ref: 'plains-2' } },
      { say: 'Pressure Point their Hill Giant.', expect: { kind: 'cast', ref: 'point-1', target: 'giant' } },
      { say: 'Resolve: the Giant taps.', expect: { kind: 'pass' } },
      { say: 'Next: they declare attackers.', expect: NEXT, then: [{ kind: 'attack', ref: 'bears' }] },
      { say: 'Only the Bears attack. Tap a Plains.', expect: { kind: 'tap', ref: 'plains-3' } },
      { say: 'Tap the last Plains.', expect: { kind: 'tap', ref: 'plains-4' } },
      { say: 'Pressure Point the attacking Bears.', expect: { kind: 'cast', ref: 'point-2', target: 'bears' } },
      { say: 'Resolve: the Bears tap.', expect: { kind: 'pass' } },
      { say: 'Tapped, still attacking. Next.', expect: NEXT },
      { say: 'Next: Damage.', expect: NEXT },
    ],
    hints: ['Act in their Begin combat step.'],
    explain: 'The Giant was tapped before attackers were chosen, so it couldn’t attack. The Bears were already attacking: tapping doesn’t remove a creature from combat, so they still hit you for 2. To stop an attack, act before it.',
    solution: [
      { kind: 'tap', ref: 'plains-1' }, { kind: 'tap', ref: 'plains-2' }, { kind: 'cast', ref: 'point-1', target: 'giant' }, { kind: 'pass' }, NEXT,
      { kind: 'tap', ref: 'plains-3' }, { kind: 'tap', ref: 'plains-4' }, { kind: 'cast', ref: 'point-2', target: 'bears' }, { kind: 'pass' }, NEXT, NEXT,
    ],
  },
  // (2026-12-16, Kevin: "continue, ensure quality is up to standard", after Claude's second list of what to teach; ideas 1 to 7)
  {
    id: 'combat-flash-blocker', category: 'combat', level: 2, kind: 'drill',
    title: 'Giant attacks, Bear in hand', aim: 'Survive their attack.', teaches: 'Can a creature arrive in time to block?',
    rules: [
      { cr: '702.8a', quote: 'Flash is a static ability that functions in any zone from which you could play the card it’s on. “Flash” means “You may play this card any time you could cast an instant.”' },
      BLOCKING,
    ],
    setup: {
      turn: 2, active: 'opp', step: 'attackers',
      you: { life: 3, battlefield: [{ ref: 'forest-1', name: 'Forest' }, { ref: 'forest-2', name: 'Forest' }], hand: [{ ref: 'ashcoat', name: 'Ashcoat Bear' }] },
      opp: { battlefield: [{ ref: 'giant', name: 'Hill Giant', tapped: true }] },
      combat: { attacks: { giant: 'you' } },
    },
    goal: (state) => pastDamage(state) && state.you.life > 0,
    fail: (state) => state.step === 'blockers' && !state.you.battlefield.some((card) => card.uid === 'ashcoat'), // (blockers are chosen as the step starts, 509.1: a creature cast then is too late)
    hints: ['Read Ashcoat Bear’s keyword.', 'Cast it now, then block.'],
    explain: 'Flash lets you cast a creature any time you could cast an instant. You cast Ashcoat Bear after they attacked and before blockers, so it was there to block. Summoning sickness stops a creature attacking, not blocking.',
    solution: [{ kind: 'tap', ref: 'forest-1' }, { kind: 'tap', ref: 'forest-2' }, { kind: 'cast', ref: 'ashcoat' }, { kind: 'pass' }, NEXT, { kind: 'block', ref: 'ashcoat', on: 'giant' }, NEXT],
  },
  {
    id: 'combat-attack-planeswalker', category: 'combat', level: 1, kind: 'drill',
    title: 'Liliana on their side', picture: 'Liliana of the Veil', aim: 'Get rid of their Liliana.', teaches: 'How do you get rid of a planeswalker?',
    rules: [
      { cr: '508.1b', quote: 'the active player announces which player, planeswalker, or battle each of the chosen creatures is attacking.' },
      { cr: '120.3c', quote: 'Damage dealt to a planeswalker causes that many loyalty counters to be removed from that planeswalker.' },
      { cr: '704.5i', quote: 'If a planeswalker has loyalty 0, it’s put into its owner’s graveyard.' },
    ],
    setup: {
      turn: 2, step: 'attackers',
      you: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }, { ref: 'giant', name: 'Hill Giant' }] },
      opp: { battlefield: [{ ref: 'liliana', name: 'Liliana of the Veil' }] },
    },
    goal: (state) => gone(state, 'opp', 'liliana'),
    fail: (state) => pastDamage(state) && !gone(state, 'opp', 'liliana'),
    hints: ['Attackers can pick a planeswalker.', 'Send the Giant at Liliana.'],
    explain: 'When you attack, each creature can attack a player or one of that player’s planeswalkers. Damage to a planeswalker removes that many loyalty counters, and at 0 it goes to the graveyard. Liliana had 3, so the Giant’s 3 was enough.',
    solution: [{ kind: 'attack', ref: 'giant', target: 'liliana' }, { kind: 'attack', ref: 'bears', target: 'opp' }, NEXT, NEXT],
  },
  // (2026-12-16: the engine step for ideas 8 to 13)
  {
    id: 'combat-borrowed-giant', category: 'combat', level: 2, kind: 'drill',
    title: 'Their Giant stands guard', picture: 'Control Magic', aim: 'Win this turn.', teaches: 'Can a creature you just took attack?',
    rules: [
      { cr: '302.6', quote: 'A creature can’t attack unless it has been under its controller’s control continuously since their most recent turn began.' },
      BLOCKING,
    ],
    setup: {
      turn: 3, step: 'main1',
      you: { battlefield: [1, 2, 3, 4].map((n) => ({ ref: `island-${n}`, name: 'Island' })).concat([{ ref: 'bears', name: 'Grizzly Bears' }]), hand: [{ ref: 'control-magic', name: 'Control Magic' }] },
      opp: { life: 2, battlefield: [{ ref: 'giant', name: 'Hill Giant' }] },
    },
    // their Giant blocks your first attacker if it is still theirs
    react: (state) => {
      const attacker = Object.keys(state.combat?.attacks ?? {})[0];
      const theirs = state.opp.battlefield.some((card) => card.uid === 'giant' && !card.tapped);
      return state.step === 'blockers' && state.active === 'you' && attacker && theirs && !state.combat.blocks.giant ? [{ kind: 'block', ref: 'giant', on: attacker }] : [];
    },
    goal: (state) => state.opp.life <= 0,
    fail: (state) => ['damage', 'end-combat', 'main2', 'end', 'cleanup'].includes(state.step) && state.opp.life > 0,
    hints: ['Their Giant is their only blocker.', 'Take it: then it can’t block.'],
    explain: 'Control Magic gave you their Giant, but it couldn’t attack: a creature must have been yours since your turn began, unless it has haste. Taking it still won. With their only blocker gone, the Bears hit for the last 2.',
    solution: [1, 2, 3, 4].map((n) => ({ kind: 'tap', ref: `island-${n}` })).concat([{ kind: 'cast', ref: 'control-magic', target: 'giant' }, { kind: 'pass' }, NEXT, NEXT, { kind: 'attack', ref: 'bears' }, NEXT, NEXT]),
  },
  {
    id: 'combat-tapped-blocker-hits', category: 'combat', level: 2, kind: 'drill',
    title: 'The Giant blocks your Bears', picture: 'Pressure Point', aim: 'Keep your Bears alive.', teaches: 'Does tapping a blocker stop its damage?',
    rules: [
      { cr: '506.4b', quote: 'Tapping or untapping a creature that’s already been declared as an attacker or blocker doesn’t remove it from combat and doesn’t prevent its combat damage.' },
    ],
    setup: {
      step: 'blockers',
      you: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears', tapped: true }, { ref: 'plains', name: 'Plains' }, { ref: 'forest', name: 'Forest' }], hand: [{ ref: 'pressure', name: 'Pressure Point' }, { ref: 'growth', name: 'Giant Growth' }] },
      opp: { battlefield: [{ ref: 'giant', name: 'Hill Giant' }] },
      combat: { attacks: { bears: 'opp' }, blocks: { giant: 'bears' } },
    },
    goal: (state) => pastDamage(state) && state.you.battlefield.some((card) => card.uid === 'bears'),
    fail: (state) => gone(state, 'you', 'bears'),
    hints: ['A tapped blocker still deals damage.', 'Giant Growth on the Bears.'],
    explain: 'Tapping the Giant after it blocked changes nothing: it stays in combat and still deals its 3. Giant Growth made the Bears 5/5, so they survived and the Giant died. To stop a blocker, act before blocks.',
    solution: [{ kind: 'tap', ref: 'forest' }, { kind: 'cast', ref: 'growth', target: 'bears' }, { kind: 'pass' }, NEXT],
  },
  {
    id: 'combat-double-strike-blocked', category: 'combat', level: 2, kind: 'locked',
    title: 'Fencing Ace is blocked', picture: 'Fencing Ace', teaches: 'Does double strike’s second hit go through?',
    rules: [
      { cr: '702.4b', quote: 'After that step, instead of proceeding to the end of combat step, the phase gets a second combat damage step.' },
      { cr: '509.1h', quote: 'This remains unchanged until the creature is removed from combat, an effect says that it becomes blocked or unblocked, or the combat phase ends' },
    ],
    setup: {
      step: 'attackers',
      you: { battlefield: [{ ref: 'ace', name: 'Fencing Ace' }] },
      opp: { battlefield: [{ ref: 'elves', name: 'Llanowar Elves' }] },
    },
    steps: [
      { say: 'Attack with Fencing Ace.', expect: { kind: 'attack', ref: 'ace' }, then: [NEXT, { kind: 'block', ref: 'elves', on: 'ace' }] },
      { say: 'The Elves block. Next: First strike.', expect: NEXT },
      { say: 'The Elves died. Next: Damage.', expect: NEXT },
    ],
    hints: ['Watch their life.'],
    explain: 'The first hit killed the Elves. In the second damage step the Ace was still blocked, so with no blocker left and no trample it dealt nothing, and they stayed at 20. Blocked stays blocked.',
    solution: [{ kind: 'attack', ref: 'ace' }, NEXT, NEXT],
  },
];
