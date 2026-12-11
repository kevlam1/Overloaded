// Advanced lessons: the interactions players often get wrong (docs/tutorial-plan.md, category 5). Lesson format: shared/tutorial/runner.mjs.

export const CARDS = {
  'Colossal Dreadmaw': { i: 'bee08d2f-e875-473c-adc6-8dc286792ab5', t: 'Creature — Dinosaur', m: '{4}{G}{G}', k: ['Trample'], pt: '6/6' },
  'Basilisk Collar': { i: '7b36fba7-71f7-4b7f-bde5-b3a9752ad21c', t: 'Artifact — Equipment', m: '{1}', k: ['Equip'], grant: { k: ['Deathtouch', 'Lifelink'], cost: '{2}' } },
  'Hill Giant': { i: '14c2be6a-9ca6-4d3a-8dd0-db4ea40799f8', t: 'Creature — Giant', m: '{3}{R}', k: [], pt: '3/3' },
  'Youthful Knight': { i: '3d1a3fec-39de-4223-9da2-22749a58cd62', t: 'Creature — Human Knight', m: '{1}{W}', k: ['First strike'], pt: '2/1' },
  'Typhoid Rats': { i: '6c37f680-770b-4d0e-8bf7-44ba3449d419', t: 'Creature — Rat', m: '{B}', k: ['Deathtouch'], pt: '1/1' },
  Forest: { i: '2e781bfd-f8cb-4d20-b977-4359f3a21311', t: 'Basic Land — Forest', m: '', k: [], mn: ['G'] },
  Mountain: { i: '85177bd7-6c50-48da-b692-ae5fe7bd357c', t: 'Basic Land — Mountain', m: '', k: [], mn: ['R'] },
  Plains: { i: '09ac862f-0a51-44dd-b86f-9412b8218b13', t: 'Basic Land — Plains', m: '', k: [], mn: ['W'] },
  Swamp: { i: 'b233b117-9369-45c1-80c5-cc857386b6be', t: 'Basic Land — Swamp', m: '', k: [], mn: ['B'] },
  'Grizzly Bears': { i: '409f9b88-f03e-40b6-9883-68c14c37c0de', t: 'Creature — Bear', m: '{1}{G}', k: [], pt: '2/2' },
  'Goblin Piker': { i: '083ec3e7-950c-4e9d-aba5-02ed13d723f0', t: 'Creature — Goblin Warrior', m: '{1}{R}', k: [], pt: '2/1' },
  'Darksteel Myr': { i: '0f5712cf-c6a9-4a2e-90db-8ca17c621724', t: 'Artifact Creature — Myr', m: '{3}', k: ['Indestructible'], pt: '0/1' },
  'Darksteel Gargoyle': { i: 'cc3218ae-376e-4f46-ad3b-b71bce0b73b1', t: 'Artifact Creature — Gargoyle', m: '{7}', k: ['Flying', 'Indestructible'], pt: '3/3' },
  'Gladecover Scout': { i: 'e112d77d-f019-4709-b31a-b02952df0e35', t: 'Creature — Elf Scout', m: '{G}', k: ['Hexproof'], pt: '1/1' },
  'Humble Budoka': { i: 'f31bbc89-d5ee-4813-9ebe-ac5b998b076b', t: 'Creature — Human Monk', m: '{1}{G}', k: ['Shroud'], pt: '2/2' },
  'Blor the Impervious': { i: '9c2239e5-cdbd-4d3d-81a1-5e18174f1209', t: 'Legendary Creature — Frog Warrior', m: '{3}{G}{G}', k: ['Indestructible', 'Hexproof', 'Trample'], pt: '3/3' },
  'Vampire Nighthawk': { i: '7aff07f9-9528-4149-9af0-f4e3c66c9dc5', t: 'Creature — Vampire Shaman', m: '{1}{B}{B}', k: ['Deathtouch', 'Flying', 'Lifelink'], pt: '2/3' },
  Shock: { i: 'b23900fb-efe9-43ab-9f67-4545dd01fb9c', t: 'Instant', m: '{R}', k: [], spell: { speed: 'instant', target: 'any', effect: { damage: 2 } } },
  'Giant Growth': { i: 'fd1f95bf-48ea-455a-8a6c-0249b11c8900', t: 'Instant', m: '{G}', k: [], spell: { speed: 'instant', target: 'creature', effect: { pump: [3, 3] } } },
  'Diabolic Edict': { i: '4eabbed2-1399-4cf1-9eba-b53c56caced4', t: 'Instant', m: '{1}{B}', k: [], spell: { speed: 'instant', target: 'player', effect: { edict: true } } },
  Disfigure: { i: 'fea6aa2b-d466-4844-b174-796adab9cce3', t: 'Instant', m: '{B}', k: [], spell: { speed: 'instant', target: 'creature', effect: { pump: [-2, -2] } } },
  'Swords to Plowshares': { i: '4645eebf-c9fc-4ee7-b646-61dc1205b4b0', t: 'Instant', m: '{W}', k: [], spell: { speed: 'instant', target: 'creature', effect: { exile: true, gainPower: true } } },
};

const gone = (state, who, uid) => state[who].graveyard.some((card) => card.uid === uid);
const exiled = (state, who, uid) => state[who].exile.some((card) => card.uid === uid);
const inHand = (state, uid) => state.you.hand.some((card) => card.uid === uid);

export const LESSONS = [
  {
    id: 'trick-deathtouch-trample', category: 'advanced', level: 2, kind: 'drill',
    title: 'Deathtouch + trample', teaches: 'With deathtouch, 1 damage is lethal.',
    rules: [
      { cr: '702.2c', quote: 'Any nonzero amount of combat damage assigned to a creature by a source with deathtouch is considered to be lethal damage' },
      { cr: '702.19b', quote: 'Once all those blocking creatures are assigned lethal damage, any excess damage is assigned as its controller chooses' },
    ],
    setup: {
      step: 'blockers',
      you: { battlefield: [{ ref: 'dreadmaw', name: 'Colossal Dreadmaw', tapped: true }, { ref: 'collar', name: 'Basilisk Collar', att: 'dreadmaw' }] },
      opp: { battlefield: [{ ref: 'giant', name: 'Hill Giant' }] },
      combat: { attacks: { dreadmaw: 'opp' }, blocks: { giant: 'dreadmaw' } },
    },
    goal: (state) => state.opp.life === 15 && gone(state, 'opp', 'giant'),
    fail: (state) => state.step !== 'blockers',
    hints: ['Lethal is just 1.', 'The rest tramples over.'],
    explain: 'The Collar gives deathtouch, so 1 damage is lethal to the Giant. Trample sends the rest, 5, to the player. Lifelink gains you all 6.',
    solution: [{ kind: 'assign', ref: 'dreadmaw', to: { giant: 1, player: 5 } }, { kind: 'next' }],
  },
  {
    id: 'trick-first-strike-vs-deathtouch', category: 'advanced', level: 2, kind: 'quiz',
    title: 'First strike vs deathtouch', teaches: 'First strike hits before deathtouch can.',
    rules: [
      { cr: '702.7b', quote: 'the only creatures that assign combat damage in that step are those with first strike or double strike' },
      { cr: '704.5h', quote: 'it’s been dealt damage by a source with deathtouch since the last time state-based actions were checked' },
    ],
    setup: {
      step: 'blockers',
      you: { battlefield: [{ ref: 'knight', name: 'Youthful Knight', tapped: true }] },
      opp: { battlefield: [{ ref: 'rats', name: 'Typhoid Rats' }] },
      combat: { attacks: { knight: 'opp' }, blocks: { rats: 'knight' } },
    },
    question: 'Who dies?', choices: ['Both', 'Only the Rats', 'Only the Knight', 'Neither'], answer: 1,
    hints: ['Which one hits first?'],
    explain: 'First strike deals its damage in a step of its own. The Rats die there and never deal damage, so deathtouch never happens.',
    solution: [{ kind: 'answer', pick: 1 }],
  },
  {
    id: 'trick-divide-damage', category: 'advanced', level: 2, kind: 'drill',
    title: 'Divide damage freely', teaches: 'Split damage among blockers any way you like.',
    rules: [
      { cr: '510.1c', quote: 'If two or more creatures are blocking it, it assigns its combat damage to those creatures divided as its controller chooses among them.' },
      { cr: '120.6', quote: 'Damage marked on a creature remains until the cleanup step' },
    ],
    setup: {
      step: 'blockers',
      you: {
        battlefield: [{ ref: 'bears', name: 'Grizzly Bears', tapped: true }, { ref: 'mountain-1', name: 'Mountain' }, { ref: 'mountain-2', name: 'Mountain' }],
        hand: [{ ref: 'shock-1', name: 'Shock' }, { ref: 'shock-2', name: 'Shock' }],
      },
      opp: { battlefield: [{ ref: 'giant-1', name: 'Hill Giant' }, { ref: 'giant-2', name: 'Hill Giant' }] },
      combat: { attacks: { bears: 'opp' }, blocks: { 'giant-1': 'bears', 'giant-2': 'bears' } },
    },
    goal: (state) => gone(state, 'opp', 'giant-1') && gone(state, 'opp', 'giant-2'),
    fail: (state) => state.turn > 1 || state.step === 'cleanup' || (state.step !== 'blockers' && !inHand(state, 'shock-1') && !inHand(state, 'shock-2') && !state.stack.length),
    hints: ['No order: try 1 and 1.', 'Then Shock each Giant.'],
    explain: 'One damage on each Giant, then a Shock each makes 3. Your Bears die too. There is no damage assignment order any more: you split an attacker’s damage among its blockers as you like, without giving one lethal damage first.',
    solution: [
      { kind: 'assign', ref: 'bears', to: { 'giant-1': 1, 'giant-2': 1 } }, { kind: 'next' },
      { kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'shock-1', target: 'giant-1' }, { kind: 'pass' },
      { kind: 'tap', ref: 'mountain-2' }, { kind: 'cast', ref: 'shock-2', target: 'giant-2' }, { kind: 'pass' },
    ],
  },
  {
    id: 'trick-blocked-stays-blocked', category: 'advanced', level: 2, kind: 'locked',
    title: 'Kill the blocker', teaches: 'A blocked attacker stays blocked.',
    rules: [
      { cr: '509.1h', quote: 'A creature remains blocked even if all the creatures blocking it are removed from combat.' },
      { cr: '510.1c', quote: 'If no creatures are currently blocking it (if, for example, they were destroyed or removed from combat), it assigns no combat damage.' },
      { cr: '702.19d', quote: 'If an attacking creature with trample or trample over planeswalkers is blocked, but there are no creatures blocking it when damage is assigned, its damage is assigned to the defending player' },
    ],
    setup: {
      step: 'blockers',
      you: {
        battlefield: [
          { ref: 'giant', name: 'Hill Giant', tapped: true }, { ref: 'dreadmaw', name: 'Colossal Dreadmaw', tapped: true },
          { ref: 'mountain-1', name: 'Mountain' }, { ref: 'mountain-2', name: 'Mountain' },
        ],
        hand: [{ ref: 'shock-1', name: 'Shock' }, { ref: 'shock-2', name: 'Shock' }],
      },
      opp: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }, { ref: 'piker', name: 'Goblin Piker' }] },
      combat: { attacks: { giant: 'opp', dreadmaw: 'opp' }, blocks: { bears: 'giant', piker: 'dreadmaw' } },
    },
    steps: [
      { say: 'Tap a Mountain.', expect: { kind: 'tap', ref: 'mountain-1' } },
      { say: 'Shock the Bears.', expect: { kind: 'cast', ref: 'shock-1', target: 'bears' } },
      { say: 'Pass: Shock resolves.', expect: { kind: 'pass' } },
      { say: 'Tap the other Mountain.', expect: { kind: 'tap', ref: 'mountain-2' } },
      { say: 'Shock the Goblin Piker.', expect: { kind: 'cast', ref: 'shock-2', target: 'piker' } },
      { say: 'Pass: Shock resolves.', expect: { kind: 'pass' } },
      { say: 'Next: combat damage.', expect: { kind: 'next' } },
    ],
    hints: ['Blocked stays blocked.'],
    explain: 'The Bears died, but the Giant stayed blocked, so it dealt no damage at all. The Dreadmaw has trample: with no blocker left, all 6 went to the player.',
    solution: [
      { kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'shock-1', target: 'bears' }, { kind: 'pass' },
      { kind: 'tap', ref: 'mountain-2' }, { kind: 'cast', ref: 'shock-2', target: 'piker' }, { kind: 'pass' }, { kind: 'next' },
    ],
  },
  {
    id: 'trick-trample-indestructible', category: 'advanced', level: 2, kind: 'drill',
    title: 'Trample over indestructible', teaches: 'Lethal damage counts, even if it can’t die.',
    rules: [
      { cr: '702.19b', quote: 'Once all those blocking creatures are assigned lethal damage, any excess damage is assigned as its controller chooses' },
      { cr: '702.12b', quote: 'A permanent with indestructible can’t be destroyed. Such permanents aren’t destroyed by lethal damage' },
    ],
    setup: {
      step: 'blockers',
      you: { battlefield: [{ ref: 'dreadmaw', name: 'Colossal Dreadmaw', tapped: true }] },
      opp: { battlefield: [{ ref: 'myr', name: 'Darksteel Myr' }] },
      combat: { attacks: { dreadmaw: 'opp' }, blocks: { myr: 'dreadmaw' } },
    },
    goal: (state) => state.opp.life === 15,
    fail: (state) => state.step !== 'blockers',
    hints: ['Lethal for a 0/1 is 1.', 'Indestructible doesn’t change that.'],
    explain: 'Lethal damage is damage equal to toughness: 1 for the Myr. Indestructible stops it dying, not the count, so 1 is enough and 5 trample over. The Myr survives.',
    solution: [{ kind: 'assign', ref: 'dreadmaw', to: { myr: 1, player: 5 } }, { kind: 'next' }],
  },
  {
    id: 'trick-hexproof-vs-shroud', category: 'advanced', level: 1, kind: 'quiz',
    title: 'Hexproof vs shroud', teaches: 'Hexproof stops foes; shroud stops everyone.',
    rules: [
      { cr: '702.11b', quote: '“Hexproof” on a permanent means “This permanent can’t be the target of spells or abilities your opponents control.”' },
      { cr: '702.18a', quote: '“Shroud” means “This permanent or player can’t be the target of spells or abilities.”' },
    ],
    setup: {
      step: 'main1',
      you: {
        battlefield: [{ ref: 'scout', name: 'Gladecover Scout' }, { ref: 'budoka', name: 'Humble Budoka' }, { ref: 'forest', name: 'Forest' }],
        hand: [{ ref: 'growth', name: 'Giant Growth' }],
      },
    },
    question: 'Your Giant Growth: which can it target?', choices: ['Only the Scout (hexproof)', 'Only the Budoka (shroud)', 'Both', 'Neither'], answer: 0,
    hints: ['Who does hexproof stop?'],
    explain: 'Hexproof only stops your opponents’ spells, so you can pump your own Scout. Shroud stops everyone’s, yours too, so nothing can target the Budoka.',
    solution: [{ kind: 'answer', pick: 0 }],
  },
  {
    id: 'trick-edict', category: 'advanced', level: 2, kind: 'drill',
    title: 'Edict vs hexproof', teaches: 'Sacrifice gets past hexproof and indestructible.',
    rules: [
      { cr: '701.21a', quote: 'Sacrificing a permanent doesn’t destroy it, so regeneration or other effects that replace destruction can’t affect this action.' },
      { cr: '702.11b', quote: 'This permanent can’t be the target of spells or abilities your opponents control.' },
    ],
    setup: {
      step: 'main1',
      you: {
        battlefield: [{ ref: 'swamp-1', name: 'Swamp' }, { ref: 'swamp-2', name: 'Swamp' }, { ref: 'mountain', name: 'Mountain' }],
        hand: [{ ref: 'edict', name: 'Diabolic Edict' }, { ref: 'shock', name: 'Shock' }],
      },
      opp: { battlefield: [{ ref: 'blor', name: 'Blor the Impervious' }] },
    },
    goal: (state) => gone(state, 'opp', 'blor'),
    fail: (state) => !inHand(state, 'edict') && !state.stack.length,
    hints: ['Target the player, not Blor.', 'Sacrifice isn’t destroy.'],
    explain: 'Blor can’t be targeted by your spells (hexproof) or destroyed (indestructible). Diabolic Edict targets the player instead, and sacrificing isn’t destroying, so Blor goes to the graveyard.',
    solution: [{ kind: 'tap', ref: 'swamp-1' }, { kind: 'tap', ref: 'swamp-2' }, { kind: 'cast', ref: 'edict', target: 'opp' }, { kind: 'pass' }],
  },
  {
    id: 'trick-indestructible-answers', category: 'advanced', level: 2, kind: 'drill',
    title: 'Answers to indestructible', teaches: 'Shrink it to 0 toughness, or exile it.',
    rules: [
      { cr: '704.5f', quote: 'If a creature has toughness 0 or less, it’s put into its owner’s graveyard.' },
      { cr: '702.12b', quote: 'Such permanents aren’t destroyed by lethal damage, and they ignore the state-based action that checks for lethal damage' },
      { cr: '701.13a', quote: 'To exile an object, move it to the exile zone from wherever it is.' },
    ],
    setup: {
      step: 'main1',
      you: {
        battlefield: [{ ref: 'swamp', name: 'Swamp' }, { ref: 'plains', name: 'Plains' }],
        hand: [{ ref: 'disfigure', name: 'Disfigure' }, { ref: 'swords', name: 'Swords to Plowshares' }],
      },
      opp: { battlefield: [{ ref: 'myr', name: 'Darksteel Myr' }, { ref: 'gargoyle', name: 'Darksteel Gargoyle' }] },
    },
    goal: (state) => gone(state, 'opp', 'myr') && exiled(state, 'opp', 'gargoyle'),
    fail: (state) => !inHand(state, 'disfigure') && !inHand(state, 'swords') && !state.stack.length,
    hints: ['Disfigure is -2/-2.', 'Exile isn’t destroy.'],
    explain: 'Disfigure makes the Myr -2/-1, and toughness 0 or less kills even indestructible. It would leave the 3/3 Gargoyle alive, so Swords exiles that one: exile isn’t destroy. Its controller gains 3 life.',
    solution: [
      { kind: 'tap', ref: 'swamp' }, { kind: 'cast', ref: 'disfigure', target: 'myr' }, { kind: 'pass' },
      { kind: 'tap', ref: 'plains' }, { kind: 'cast', ref: 'swords', target: 'gargoyle' }, { kind: 'pass' },
    ],
  },
  {
    id: 'trick-lifelink-simultaneous', category: 'advanced', level: 2, kind: 'locked',
    title: 'Lifelink at 3 life', teaches: 'Lifelink gains life as the damage is dealt.',
    rules: [
      { cr: '510.2', quote: 'all combat damage that’s been assigned is dealt simultaneously' },
      { cr: '702.15b', quote: 'Damage dealt by a source with lifelink causes that source’s controller, or its owner if it has no controller, to gain that much life' },
      { cr: '704.5a', quote: 'If a player has 0 or less life, that player loses the game.' },
    ],
    setup: {
      active: 'opp', step: 'blockers',
      you: { life: 3, battlefield: [{ ref: 'nighthawk', name: 'Vampire Nighthawk' }] },
      opp: { battlefield: [{ ref: 'dreadmaw', name: 'Colossal Dreadmaw', tapped: true }] },
      combat: { attacks: { dreadmaw: 'you' } },
    },
    steps: [
      { say: 'Block the Dreadmaw with Nighthawk.', expect: { kind: 'block', ref: 'nighthawk', on: 'dreadmaw' } },
      { say: 'Next: combat damage.', expect: { kind: 'next' } },
    ],
    hints: ['Damage and lifelink land together.'],
    explain: 'The Dreadmaw put 3 on Nighthawk and trampled 3 over. Nighthawk’s 2 lifelink came at the same moment, so you went from 3 to 2 and never hit 0. Deathtouch killed the Dreadmaw too.',
    solution: [{ kind: 'block', ref: 'nighthawk', on: 'dreadmaw' }, { kind: 'next' }],
  },
];
