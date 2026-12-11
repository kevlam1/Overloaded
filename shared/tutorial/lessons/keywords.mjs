// Keyword lessons: one short drill per keyword, before the Advanced lessons combine them (docs/tutorial-plan.md, category 4). Lesson format:
// shared/tutorial/runner.mjs. Card fields i, t, m, k, pt, mn are copied from the card list (scripts/test-tutorial-cards.mjs compares them); spell
// says what the card does in the tutorial. A card that another lesson file also uses must be described exactly the same way there.

export const CARDS = {
  Forest: { i: '2e781bfd-f8cb-4d20-b977-4359f3a21311', t: 'Basic Land — Forest', m: '', k: [], mn: ['G'] },
  Mountain: { i: '85177bd7-6c50-48da-b692-ae5fe7bd357c', t: 'Basic Land — Mountain', m: '', k: [], mn: ['R'] },
  'Grizzly Bears': { i: '409f9b88-f03e-40b6-9883-68c14c37c0de', t: 'Creature — Bear', m: '{1}{G}', k: [], pt: '2/2' },
  'Hill Giant': { i: '14c2be6a-9ca6-4d3a-8dd0-db4ea40799f8', t: 'Creature — Giant', m: '{3}{R}', k: [], pt: '3/3' },
  'Gray Ogre': { i: '11bf2cc0-799f-4eb8-b338-ed7543f469e7', t: 'Creature — Ogre', m: '{2}{R}', k: [], pt: '2/2' },
  'Goblin Piker': { i: '083ec3e7-950c-4e9d-aba5-02ed13d723f0', t: 'Creature — Goblin Warrior', m: '{1}{R}', k: [], pt: '2/1' },
  'Wind Drake': { i: '5e227a63-abea-494e-9d66-6ff0a3da14ca', t: 'Creature — Drake', m: '{2}{U}', k: ['Flying'], pt: '2/2' },
  'Giant Spider': { i: '213c9202-b6f4-43ab-b57f-b97a1da5e263', t: 'Creature — Spider', m: '{3}{G}', k: ['Reach'], pt: '2/4' },
  'Colossal Dreadmaw': { i: 'bee08d2f-e875-473c-adc6-8dc286792ab5', t: 'Creature — Dinosaur', m: '{4}{G}{G}', k: ['Trample'], pt: '6/6' },
  'Typhoid Rats': { i: '6c37f680-770b-4d0e-8bf7-44ba3449d419', t: 'Creature — Rat', m: '{B}', k: ['Deathtouch'], pt: '1/1' },
  'Child of Night': { i: '3887af00-a87d-4396-b82b-38b88c084e8e', t: 'Creature — Vampire', m: '{1}{B}', k: ['Lifelink'], pt: '2/1' },
  'Youthful Knight': { i: '3d1a3fec-39de-4223-9da2-22749a58cd62', t: 'Creature — Human Knight', m: '{1}{W}', k: ['First strike'], pt: '2/1' },
  'Fencing Ace': { i: '1ddc3ccf-797d-45b2-a791-83d22481920c', t: 'Creature — Human Soldier', m: '{1}{W}', k: ['Double strike'], pt: '1/1' },
  'Vigilant Baloth': { i: '34ad8e5d-0c26-4588-8161-b22197715d63', t: 'Creature — Beast', m: '{3}{G}{G}', k: ['Vigilance'], pt: '5/5' },
  'Raging Goblin': { i: '3480927c-10da-4817-9954-10aea2bc7100', t: 'Creature — Goblin Berserker', m: '{R}', k: ['Haste'], pt: '1/1' },
  'Boggart Brute': { i: '9d0b52b3-2845-449c-a3af-fa471724b7ef', t: 'Creature — Goblin Warrior', m: '{2}{R}', k: ['Menace'], pt: '3/2' },
  'Darksteel Myr': { i: '0f5712cf-c6a9-4a2e-90db-8ca17c621724', t: 'Artifact Creature — Myr', m: '{3}', k: ['Indestructible'], pt: '0/1' },
  'Gladecover Scout': { i: 'e112d77d-f019-4709-b31a-b02952df0e35', t: 'Creature — Elf Scout', m: '{G}', k: ['Hexproof'], pt: '1/1' },
  Shock: { i: 'b23900fb-efe9-43ab-9f67-4545dd01fb9c', t: 'Instant', m: '{R}', k: [], spell: { speed: 'instant', target: 'any', effect: { damage: 2 } } },
};

const NEXT = { kind: 'next' };
const nexts = (n) => Array.from({ length: n }, () => NEXT);
const gone = (state, who, uid) => state[who].graveyard.some((card) => card.uid === uid);
const inHand = (state, uid) => state.you.hand.some((card) => card.uid === uid);

export const LESSONS = [
  {
    id: 'kw-flying', category: 'keywords', level: 1, kind: 'drill',
    title: 'Flying and reach', teaches: 'Only flying or reach can block a flyer.',
    rules: [
      { cr: '702.9b', quote: 'A creature with flying can’t be blocked except by creatures with flying and/or reach.' },
      { cr: '702.17a', quote: 'Reach is a static ability.' },
    ],
    setup: {
      turn: 2, active: 'opp', step: 'blockers',
      you: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }, { ref: 'spider', name: 'Giant Spider' }] },
      opp: { battlefield: [{ ref: 'drake', name: 'Wind Drake', tapped: true }] },
      combat: { attacks: { drake: 'you' } },
    },
    goal: (state) => gone(state, 'opp', 'drake'),
    fail: (state) => state.step !== 'blockers',
    hints: ['Bears can’t reach a flyer.', 'Block with the Spider.'],
    explain: 'Flying means only creatures with flying or reach can block it. Your Bears stay on the ground, but the Spider has reach, so it blocked the Drake and killed it. A flyer can still block ground creatures.',
    solution: [{ kind: 'block', ref: 'spider', on: 'drake' }, NEXT],
  },
  {
    id: 'kw-trample', category: 'keywords', level: 1, kind: 'locked',
    title: 'Trample', teaches: 'Extra damage goes past the blocker.',
    rules: [
      { cr: '702.19b', quote: 'Once all those blocking creatures are assigned lethal damage, any excess damage is assigned as its controller chooses' },
      { cr: '510.1c', quote: 'A blocked creature assigns its combat damage to the creatures blocking it.' },
    ],
    setup: {
      step: 'attackers',
      you: { battlefield: [{ ref: 'dreadmaw', name: 'Colossal Dreadmaw' }] },
      opp: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }] },
    },
    steps: [
      { say: 'Attack with the Dreadmaw.', expect: { kind: 'attack', ref: 'dreadmaw' }, then: [NEXT, { kind: 'block', ref: 'bears', on: 'dreadmaw' }] },
      { say: 'Bears blocks. Assign 2, then 4 over.', expect: { kind: 'assign', ref: 'dreadmaw', to: { bears: 2, player: 4 } } },
      { say: 'Next: Damage.', expect: NEXT },
    ],
    hints: ['2 kills the Bears.'],
    explain: 'Without trample, all 6 damage would go to the blocking Bears. With trample you give the blocker just enough to kill it, 2 here, and the other 4 go to the player.',
    solution: [{ kind: 'attack', ref: 'dreadmaw' }, { kind: 'assign', ref: 'dreadmaw', to: { bears: 2, player: 4 } }, NEXT],
  },
  {
    id: 'kw-deathtouch', category: 'keywords', level: 1, kind: 'locked',
    title: 'Deathtouch', teaches: 'Any damage from it kills a creature.',
    rules: [
      { cr: '702.2b', quote: 'A creature with toughness greater than 0 that’s been dealt damage by a source with deathtouch since the last time state-based actions were checked is destroyed' },
    ],
    setup: {
      turn: 2, active: 'opp', step: 'attackers',
      you: { battlefield: [{ ref: 'rats', name: 'Typhoid Rats' }] },
      opp: { battlefield: [{ ref: 'giant', name: 'Hill Giant' }] },
      opening: [{ kind: 'attack', ref: 'giant' }],
    },
    steps: [
      { say: 'Their Giant attacks. Next: Blockers.', expect: NEXT },
      { say: 'Block the Giant with the Rats.', expect: { kind: 'block', ref: 'rats', on: 'giant' } },
      { say: 'Next: Damage.', expect: NEXT },
    ],
    hints: ['1 damage is enough.'],
    explain: 'The Rats deal only 1 damage, but it comes from deathtouch, so the 3/3 Giant is destroyed. The Rats die too. A tiny deathtouch creature trades with anything it blocks.',
    solution: [NEXT, { kind: 'block', ref: 'rats', on: 'giant' }, NEXT],
  },
  {
    id: 'kw-lifelink', category: 'keywords', level: 1, kind: 'locked',
    title: 'Lifelink', teaches: 'Its damage also gains you that much life.',
    rules: [
      { cr: '702.15b', quote: 'Damage dealt by a source with lifelink causes that source’s controller, or its owner if it has no controller, to gain that much life' },
    ],
    setup: {
      step: 'attackers',
      you: { life: 15, battlefield: [{ ref: 'child', name: 'Child of Night' }] },
    },
    steps: [
      { say: 'Attack with Child of Night.', expect: { kind: 'attack', ref: 'child' } },
      { say: 'Next: Blockers (they have none).', expect: NEXT },
      { say: 'Next: Damage.', expect: NEXT },
    ],
    hints: ['Watch both life totals.'],
    explain: 'Child of Night dealt 2 damage, so they went to 18, and lifelink gave you 2 life at the same moment: 15 up to 17. It works on any damage it deals, to a player or a creature.',
    solution: [{ kind: 'attack', ref: 'child' }, NEXT, NEXT],
  },
  {
    id: 'kw-first-strike', category: 'keywords', level: 1, kind: 'locked',
    title: 'First strike', teaches: 'It deals its damage before the others.',
    rules: [
      { cr: '702.7b', quote: 'the only creatures that assign combat damage in that step are those with first strike or double strike' },
      { cr: '702.7b', quote: 'After that step, instead of proceeding to the end of combat step, the phase gets a second combat damage step.' },
    ],
    setup: {
      step: 'attackers',
      you: { battlefield: [{ ref: 'knight', name: 'Youthful Knight' }] },
      opp: { battlefield: [{ ref: 'piker', name: 'Goblin Piker' }] },
    },
    steps: [
      { say: 'Attack with the Knight.', expect: { kind: 'attack', ref: 'knight' }, then: [NEXT, { kind: 'block', ref: 'piker', on: 'knight' }] },
      { say: 'Piker blocks. Next: First strike.', expect: NEXT },
      { say: 'Next: regular Damage.', expect: NEXT },
    ],
    hints: ['Who hits first?'],
    explain: 'Both are 2/1, but the Knight has first strike, so it deals its damage in a step of its own. The Piker died there and never dealt its damage, so your Knight lived.',
    solution: [{ kind: 'attack', ref: 'knight' }, NEXT, NEXT],
  },
  {
    id: 'kw-double-strike', category: 'keywords', level: 1, kind: 'locked',
    title: 'Double strike', teaches: 'It deals damage twice in one combat.',
    rules: [
      { cr: '702.4b', quote: 'After that step, instead of proceeding to the end of combat step, the phase gets a second combat damage step.' },
      { cr: '702.4b', quote: '… as well as the remaining attackers and blockers that currently have double strike.' },
    ],
    setup: {
      step: 'attackers',
      you: { battlefield: [{ ref: 'ace', name: 'Fencing Ace' }] },
    },
    steps: [
      { say: 'Attack with Fencing Ace.', expect: { kind: 'attack', ref: 'ace' } },
      { say: 'Next: Blockers (they have none).', expect: NEXT },
      { say: 'Next: First strike, 1 damage.', expect: NEXT },
      { say: 'Next: Damage, 1 more.', expect: NEXT },
    ],
    hints: ['Count the damage steps.'],
    explain: 'Double strike gives the Ace two hits: one in the first strike step and one in the regular damage step. A 1/1 with double strike dealt 2, so they went from 20 to 18.',
    solution: [{ kind: 'attack', ref: 'ace' }, NEXT, NEXT, NEXT],
  },
  {
    id: 'kw-vigilance', category: 'keywords', level: 1, kind: 'locked',
    title: 'Vigilance', teaches: 'Attacking doesn’t tap it, so it can still block.',
    rules: [
      { cr: '702.20b', quote: 'Attacking doesn’t cause creatures with vigilance to tap.' },
      { cr: '508.1f', quote: 'The active player taps the chosen creatures.' },
    ],
    setup: {
      step: 'attackers',
      you: { battlefield: [{ ref: 'baloth', name: 'Vigilant Baloth' }] },
      opp: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }], library: ['Forest'] }, // (a card for their draw: drawing from an empty library loses, 704.5b)
    },
    steps: [
      { say: 'Attack with the Baloth.', expect: { kind: 'attack', ref: 'baloth' }, then: nexts(2) },
      { say: 'It stayed untapped. Next: their turn.', expect: NEXT, then: [...nexts(9), { kind: 'attack', ref: 'bears' }, NEXT] },
      { say: 'Block the Bears with the Baloth.', expect: { kind: 'block', ref: 'baloth', on: 'bears' } },
      { say: 'Next: Damage.', expect: NEXT },
    ],
    hints: ['Untapped creatures can block.'],
    explain: 'Attacking taps a creature, and it stays tapped through their turn. The Baloth has vigilance, so it attacked without tapping and was ready to block their Bears.',
    solution: [{ kind: 'attack', ref: 'baloth' }, NEXT, { kind: 'block', ref: 'baloth', on: 'bears' }, NEXT],
  },
  {
    id: 'kw-haste', category: 'keywords', level: 1, kind: 'locked',
    title: 'Haste', teaches: 'It can attack the turn it arrives.',
    rules: [
      { cr: '702.10b', quote: 'If a creature has haste, it can attack even if it hasn’t been controlled by its controller continuously since their most recent turn began.' },
      { cr: '302.6', quote: 'A creature can’t attack unless it has been under its controller’s control continuously since their most recent turn began.' },
    ],
    setup: { step: 'main1', you: { battlefield: [{ ref: 'mountain', name: 'Mountain' }], hand: [{ ref: 'goblin', name: 'Raging Goblin' }] } },
    steps: [
      { say: 'Tap the Mountain for {R}.', expect: { kind: 'tap', ref: 'mountain' } },
      { say: 'Cast Raging Goblin.', expect: { kind: 'cast', ref: 'goblin' } },
      { say: 'Pass: it resolves.', expect: { kind: 'pass' } },
      { say: 'Next: on to Attackers.', expect: NEXT, then: [NEXT] },
      { say: 'Haste: attack right away.', expect: { kind: 'attack', ref: 'goblin' }, then: nexts(2) },
    ],
    hints: ['Haste skips the wait.'],
    explain: 'A new creature normally has to wait until your next turn to attack. Raging Goblin has haste, so it attacked the turn you cast it and dealt 1 damage.',
    solution: [{ kind: 'tap', ref: 'mountain' }, { kind: 'cast', ref: 'goblin' }, { kind: 'pass' }, NEXT, { kind: 'attack', ref: 'goblin' }],
  },
  {
    id: 'kw-menace', category: 'keywords', level: 1, kind: 'drill',
    title: 'Menace', teaches: 'It takes two or more blockers.',
    rules: [
      { cr: '702.111b', quote: 'A creature with menace can’t be blocked except by two or more creatures.' },
    ],
    setup: {
      turn: 2, active: 'opp', step: 'blockers',
      you: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }, { ref: 'ogre', name: 'Gray Ogre' }] },
      opp: { battlefield: [{ ref: 'brute', name: 'Boggart Brute', tapped: true }] },
      combat: { attacks: { brute: 'you' } },
    },
    goal: (state) => gone(state, 'opp', 'brute'),
    fail: (state) => state.step !== 'blockers',
    hints: ['One blocker isn’t enough.', 'Block with both.'],
    explain: 'Menace means one blocker isn’t allowed: it takes two or more. Your Bears and Ogre blocked together and dealt 4 damage, enough to kill the 3/2 Brute. Its 3 damage took your Bears with it.',
    solution: [{ kind: 'block', ref: 'bears', on: 'brute' }, { kind: 'block', ref: 'ogre', on: 'brute' }, NEXT],
  },
  {
    id: 'kw-indestructible', category: 'keywords', level: 1, kind: 'locked',
    title: 'Indestructible', teaches: 'Damage and destroy effects don’t kill it.',
    rules: [
      { cr: '702.12b', quote: 'A permanent with indestructible can’t be destroyed. Such permanents aren’t destroyed by lethal damage' },
    ],
    setup: {
      step: 'main1',
      you: { battlefield: [{ ref: 'mountain', name: 'Mountain' }], hand: [{ ref: 'shock', name: 'Shock' }] },
      opp: { battlefield: [{ ref: 'myr', name: 'Darksteel Myr' }] },
    },
    steps: [
      { say: 'Tap the Mountain for {R}.', expect: { kind: 'tap', ref: 'mountain' } },
      { say: 'Shock the Darksteel Myr.', expect: { kind: 'cast', ref: 'shock', target: 'myr' } },
      { say: 'Pass: 2 damage, it lives.', expect: { kind: 'pass' } },
    ],
    hints: ['Damage won’t do it.'],
    explain: 'Shock dealt 2 damage to a 0/1, more than enough to kill it, but indestructible means damage and “destroy” effects don’t. Exile, sacrifice or toughness 0 still work.',
    solution: [{ kind: 'tap', ref: 'mountain' }, { kind: 'cast', ref: 'shock', target: 'myr' }, { kind: 'pass' }],
  },
  {
    id: 'kw-hexproof', category: 'keywords', level: 1, kind: 'drill',
    title: 'Hexproof', teaches: 'Your foes’ spells can’t target it.',
    rules: [
      { cr: '702.11b', quote: '“Hexproof” on a permanent means “This permanent can’t be the target of spells or abilities your opponents control.”' },
    ],
    setup: {
      step: 'main1',
      you: { battlefield: [{ ref: 'mountain', name: 'Mountain' }], hand: [{ ref: 'shock', name: 'Shock' }] },
      opp: { battlefield: [{ ref: 'scout', name: 'Gladecover Scout' }, { ref: 'piker', name: 'Goblin Piker' }] },
    },
    goal: (state) => gone(state, 'opp', 'scout') || gone(state, 'opp', 'piker'),
    fail: (state) => !inHand(state, 'shock') && !state.stack.length,
    hints: ['Try to Shock the Scout.', 'Hexproof: Shock the Piker.'],
    explain: 'The Scout has hexproof, so your spells can’t target it: Shock could only hit the Piker. Hexproof stops only opponents. Its owner can still target it with their own spells.',
    solution: [{ kind: 'tap', ref: 'mountain' }, { kind: 'cast', ref: 'shock', target: 'piker' }, { kind: 'pass' }],
  },
];
