// The interactions players often get wrong (docs/tutorial-plan.md), in two groups: "Tricky combat" (advanced) and "Rules people get wrong" (rules). Lesson format: shared/tutorial/runner.mjs.

export const CARDS = {
  'Colossal Dreadmaw': {},
  'Basilisk Collar': { grant: { k: ['Deathtouch', 'Lifelink'], cost: '{2}' } },
  'Hill Giant': {},
  'Youthful Knight': {},
  'Typhoid Rats': {},
  Forest: {},
  Mountain: {},
  Plains: {},
  Swamp: {},
  'Grizzly Bears': {},
  'Llanowar Elves': {},
  'Goblin Piker': {},
  'Darksteel Myr': {},
  'Darksteel Gargoyle': {},
  'Gladecover Scout': {},
  'Humble Budoka': {},
  'Blor the Impervious': {},
  'Vampire Nighthawk': {},
  Shock: { spell: { speed: 'instant', target: 'any', effect: { damage: 2 } } },
  'Giant Growth': { spell: { speed: 'instant', target: 'creature', effect: { pump: [3, 3] } } },
  'Diabolic Edict': { spell: { speed: 'instant', target: 'player', effect: { edict: true } } },
  Disfigure: { spell: { speed: 'instant', target: 'creature', effect: { pump: [-2, -2] } } },
  'Swords to Plowshares': { spell: { speed: 'instant', target: 'creature', effect: { exile: true, gainPower: true } } },
  Pyroclasm: { spell: { speed: 'sorcery', target: null, effect: { damageEach: 2 } } },
  'Doomed Traveler': {},
  'Goblin Instigator': {},
  'Sneak Attack': {},
  Island: {},
  Counterspell: { spell: { speed: 'instant', target: 'spell', effect: { counter: true } } },
  'Viscera Seer': {},
  'Act of Treason': {},
  'Prodigal Pyromancer': { ability: { cost: '{T}', target: 'any', effect: { damage: 1 }, label: '1 damage' } },
  'Isamaru, Hound of Konda': {},
  Pacifism: { spell: { target: 'creature' }, aura: { noAttack: true, noBlock: true } },
  'Unholy Strength': { spell: { target: 'creature' }, aura: { p: 2, t: 1 } },
  'Boggart Ram-Gang': {},
  Opt: { spell: { speed: 'instant', target: null, effect: { scry: 1, draw: 1 } } },
  Treasure: { sacMana: true }, // (a token: its fields come from the token list, scripts/make-tutorial-cards.mjs)
};

const gone = (state, who, uid) => state[who].graveyard.some((card) => card.uid === uid);
const exiled = (state, who, uid) => state[who].exile.some((card) => card.uid === uid);
const inHand = (state, uid) => state.you.hand.some((card) => card.uid === uid);
const NEXT = { kind: 'next' };
const mine = (state, uid) => state.you.battlefield.some((card) => card.uid === uid);
const pastDamage = (state) => ['damage', 'end-combat', 'main2', 'end', 'cleanup'].includes(state.step) || state.turn > 2;

export const LESSONS = [
  {
    id: 'trick-deathtouch-trample', category: 'advanced', level: 2, kind: 'drill',
    title: 'Deathtouch + trample', aim: 'Kill the Hill Giant and deal them 5.', teaches: 'With deathtouch, 1 damage is lethal.',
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
    title: 'Divide damage freely', aim: 'Destroy both Hill Giants.', teaches: 'Split damage among blockers any way you like.',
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
      { say: 'Resolve the Shock.', expect: { kind: 'pass' } },
      { say: 'Tap the other Mountain.', expect: { kind: 'tap', ref: 'mountain-2' } },
      { say: 'Shock the Goblin Piker.', expect: { kind: 'cast', ref: 'shock-2', target: 'piker' } },
      { say: 'Resolve the Shock.', expect: { kind: 'pass' } },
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
    title: 'Trample over indestructible', aim: 'Deal them 5 damage.', teaches: 'Lethal damage counts, even if it can’t die.',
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
    id: 'trick-hexproof-vs-shroud', category: 'rules', level: 1, kind: 'quiz',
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
    id: 'trick-edict', category: 'rules', level: 2, kind: 'drill',
    title: 'Edict vs hexproof', aim: 'Get rid of Blor the Impervious.', teaches: 'Sacrifice gets past hexproof and indestructible.',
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
    id: 'trick-indestructible-answers', category: 'rules', level: 2, kind: 'drill',
    title: 'Answers to indestructible', aim: 'Remove both of their creatures.', teaches: 'Shrink it to 0 toughness, or exile it.',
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
  {
    id: 'trick-each-not-target', category: 'rules', level: 2, kind: 'drill',
    title: 'Past hexproof', aim: 'Destroy the hexproof Scout.', teaches: 'Get rid of a creature you can’t target.',
    rules: [
      { cr: '115.10a', quote: 'Unless that object or player is identified by the word “target” in the text of that spell or ability, or the rule for that keyword ability, it’s not a target.' },
      { cr: '702.11b', quote: 'This permanent can’t be the target of spells or abilities your opponents control.' },
    ],
    setup: {
      step: 'main1',
      you: { battlefield: [{ ref: 'mountain-1', name: 'Mountain' }, { ref: 'mountain-2', name: 'Mountain' }, { ref: 'giant', name: 'Hill Giant' }], hand: [{ ref: 'shock', name: 'Shock' }, { ref: 'shock-2', name: 'Shock' }, { ref: 'pyroclasm', name: 'Pyroclasm' }] }, // (two Shocks: 4 damage looks like the plan; Kevin, 2026-12-15, "gotta make them consider whether to do the actual wrong or right answer")
      opp: { battlefield: [{ ref: 'scout', name: 'Gladecover Scout' }, { ref: 'piker', name: 'Goblin Piker' }] },
    },
    goal: (state) => gone(state, 'opp', 'scout'),
    fail: (state) => !state.stack.length && (!inHand(state, 'pyroclasm') || state.step !== 'main1' || state.you.battlefield.filter((card) => card.n === 'Mountain' && !card.tapped).length + (state.you.pool.R ?? 0) < 2),
    hints: ['Shock targets. Pyroclasm doesn’t.', 'Read: “each creature”.'],
    explain: 'Shock says “target”, so hexproof stops it. Pyroclasm deals 2 damage to each creature and targets nothing, so the Scout and the Piker died. Your 3/3 Giant took 2 as well and lived: “each” means yours too.',
    solution: [{ kind: 'tap', ref: 'mountain-1' }, { kind: 'tap', ref: 'mountain-2' }, { kind: 'cast', ref: 'pyroclasm' }, { kind: 'pass' }],
  },
  {
    id: 'trick-exile-not-dies', category: 'rules', level: 1, kind: 'quiz',
    title: 'Doomed Traveler exiled', teaches: 'Does exile count as dying?',
    rules: [
      { cr: '700.4', quote: 'The term dies means “is put into a graveyard from the battlefield.”' },
    ],
    setup: {
      step: 'main1',
      you: { battlefield: [{ ref: 'plains', name: 'Plains' }], hand: [{ ref: 'swords', name: 'Swords to Plowshares' }] },
      opp: { battlefield: [{ ref: 'traveler', name: 'Doomed Traveler' }] },
    },
    question: 'You exile Doomed Traveler. Do they get its Spirit?', choices: ['Yes, it died', 'No, exile isn’t dying'], answer: 1,
    hints: ['Where does it go?'],
    explain: 'Doomed Traveler makes a Spirit “when this creature dies”, and dies means put into a graveyard from the battlefield. Swords to Plowshares exiles it, so it never dies. Destroying or sacrificing it would have.',
    solution: [{ kind: 'answer', pick: 1 }],
  },
  {
    id: 'trick-tokens-die', category: 'rules', level: 1, kind: 'quiz',
    title: 'A token destroyed', teaches: 'Does a token die like a card?',
    rules: [
      { cr: '111.7', quote: 'A token that’s in a zone other than the battlefield ceases to exist.' },
      { cr: '111.7', quote: 'Note that if a token changes zones, applicable triggered abilities will trigger before the token ceases to exist.' },
      { cr: '700.4', quote: 'The term dies means “is put into a graveyard from the battlefield.”' },
    ],
    setup: { step: 'main1', you: { battlefield: [{ ref: 'instigator', name: 'Goblin Instigator' }] } },
    question: 'Your Goblin token is destroyed. Did it die?', choices: ['Yes, then it vanishes', 'No, tokens can’t die', 'Yes, and it stays there'], answer: 0,
    hints: ['Where does a destroyed creature go?'],
    explain: 'A destroyed token goes to the graveyard like any creature, so it dies and “dies” abilities see it. Then it ceases to exist. It isn’t a card, so nothing can bring it back.',
    solution: [{ kind: 'answer', pick: 0 }],
  },
  {
    id: 'trick-put-not-cast', category: 'rules', level: 2, kind: 'quiz',
    title: 'Sneaking it in', teaches: 'Can a creature put onto the battlefield be countered?',
    rules: [
      { cr: '601.2', quote: 'To cast a spell is to take it from where it is (usually the hand), put it on the stack, and pay its costs' },
      { cr: '701.6a', quote: 'To counter a spell or ability means to cancel it, removing it from the stack.' },
    ],
    setup: {
      step: 'main1',
      you: { battlefield: [{ ref: 'sneak', name: 'Sneak Attack' }, { ref: 'mountain', name: 'Mountain' }], hand: [{ ref: 'dreadmaw', name: 'Colossal Dreadmaw' }] },
      opp: { battlefield: [{ ref: 'island-1', name: 'Island' }, { ref: 'island-2', name: 'Island' }], hand: [{ ref: 'counter', name: 'Counterspell' }] },
    },
    question: 'Sneak Attack puts in Dreadmaw. Can they Counterspell it?', choices: ['Yes, in response', 'No, it was never cast'], answer: 1,
    hints: ['Was the Dreadmaw ever on the stack?'],
    explain: 'Counterspell counters a spell, and a spell is a card on the stack. Sneak Attack puts the Dreadmaw straight onto the battlefield, so it never was one. Its “enters” abilities still happen; “when you cast” ones don’t.',
    solution: [{ kind: 'answer', pick: 1 }],
  },
  {
    id: 'trick-costs-no-response', category: 'rules', level: 2, kind: 'quiz',
    title: 'Sacrifice in response', teaches: 'Can anyone answer a sacrifice?',
    rules: [
      { cr: '602.2', quote: 'To activate an ability is to put it onto the stack and pay its costs, so that it will eventually resolve and have its effect.' },
      { cr: '117.3c', quote: 'If a player has priority when they cast a spell, activate an ability, or take a special action, that player receives priority afterward.' },
    ],
    setup: {
      step: 'main1',
      you: { battlefield: [{ ref: 'seer', name: 'Viscera Seer' }, { ref: 'bears', name: 'Grizzly Bears' }] },
      opp: { battlefield: [{ ref: 'mountain', name: 'Mountain' }], hand: [{ ref: 'shock', name: 'Shock' }] },
    },
    question: 'You sacrifice Bears to the Seer. Can they Shock Bears first?', choices: ['Yes, in response', 'No, it’s already gone'], answer: 1,
    hints: ['When is a cost paid?'],
    explain: 'Sacrificing a creature is the Seer’s cost, and costs are paid while you activate, before anyone can respond. By the time they could cast Shock, the Bears are in your graveyard. They can still respond to the scry.',
    solution: [{ kind: 'answer', pick: 1 }],
  },
  {
    id: 'trick-owner-graveyard', category: 'rules', level: 2, kind: 'quiz',
    title: 'A stolen creature dies', teaches: 'Whose graveyard does it go to?',
    rules: [
      { cr: '400.3', quote: 'If an object would go to any library, graveyard, or hand other than its owner’s, it goes to its owner’s corresponding zone.' },
      { cr: '108.3', quote: 'The owner of a card in the game is the player who started the game with it in their deck.' },
    ],
    setup: {
      step: 'main1',
      you: { battlefield: [{ ref: 'mountain-1', name: 'Mountain' }, { ref: 'mountain-2', name: 'Mountain' }, { ref: 'mountain-3', name: 'Mountain' }], hand: [{ ref: 'treason', name: 'Act of Treason' }] },
      opp: { battlefield: [{ ref: 'giant', name: 'Hill Giant' }] },
    },
    question: 'You take their Giant. It dies. Whose graveyard?', choices: ['Yours: you control it', 'Theirs: they own it'], answer: 1,
    hints: ['Whose deck did it start in?'],
    explain: 'Act of Treason gives you control of the Giant for a turn, but it started in their deck, so they own it. A card that goes to a graveyard, hand or library always goes to its owner’s.',
    solution: [{ kind: 'answer', pick: 1 }],
  },
  {
    id: 'trick-deathtouch-ping', category: 'advanced', level: 2, kind: 'locked',
    title: 'A deathtouch ping', teaches: 'What can 1 damage do with deathtouch?',
    rules: [
      { cr: '702.2b', quote: 'A creature with toughness greater than 0 that’s been dealt damage by a source with deathtouch since the last time state-based actions were checked is destroyed' },
      { cr: '702.15b', quote: 'Damage dealt by a source with lifelink causes that source’s controller, or its owner if it has no controller, to gain that much life' },
    ],
    setup: {
      step: 'main1',
      you: { life: 10, battlefield: [{ ref: 'pyromancer', name: 'Prodigal Pyromancer' }, { ref: 'collar', name: 'Basilisk Collar' }, { ref: 'mountain-1', name: 'Mountain' }, { ref: 'mountain-2', name: 'Mountain' }] },
      opp: { battlefield: [{ ref: 'dreadmaw', name: 'Colossal Dreadmaw' }] },
    },
    steps: [
      { say: 'Tap a Mountain.', expect: { kind: 'tap', ref: 'mountain-1' } },
      { say: 'Tap the other Mountain.', expect: { kind: 'tap', ref: 'mountain-2' } },
      { say: 'Equip the Collar to the Pyromancer.', expect: { kind: 'equip', ref: 'collar', on: 'pyromancer' } },
      { say: 'Pyromancer: ping the Dreadmaw.', expect: { kind: 'activate', ref: 'pyromancer', target: 'dreadmaw' } },
      { say: 'Resolve the ping.', expect: { kind: 'pass' } },
    ],
    hints: ['The Collar gives deathtouch.'],
    explain: 'The Collar gave the Pyromancer deathtouch and lifelink. Its ability dealt just 1 damage, but from a deathtouch source that destroys any creature, and lifelink gained you 1. Neither keyword cares whether it’s combat.',
    solution: [{ kind: 'tap', ref: 'mountain-1' }, { kind: 'tap', ref: 'mountain-2' }, { kind: 'equip', ref: 'collar', on: 'pyromancer' }, { kind: 'activate', ref: 'pyromancer', target: 'dreadmaw' }, { kind: 'pass' }],
  },
  // (2026-12-16, Kevin: "continue, ensure quality is up to standard", after Claude's second list of what to teach; ideas 1 to 7)
  {
    id: 'trick-equipment-stays', category: 'rules', level: 1, kind: 'drill',
    title: 'The Collar’s wearer dies', picture: 'Basilisk Collar', aim: 'Give your Elves deathtouch.', teaches: 'What happens to Equipment when its creature dies?',
    rules: [
      { cr: '704.5n', quote: 'If an Equipment or Fortification is attached to an illegal permanent or to a player, it becomes unattached from that permanent or player. It remains on the battlefield.' },
      { cr: '702.6a', quote: '“Equip [cost]” means “[Cost]: Attach this permanent to target creature you control. Activate only as a sorcery.”' },
    ],
    setup: {
      step: 'main1',
      you: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }, { ref: 'collar', name: 'Basilisk Collar', att: 'bears' }, { ref: 'elves', name: 'Llanowar Elves' }, { ref: 'forest-1', name: 'Forest' }, { ref: 'forest-2', name: 'Forest' }] },
      opp: { hand: [{ ref: 'shock', name: 'Shock' }] },
      opening: [{ kind: 'cast', ref: 'shock', target: 'bears', free: true }], // (their Shock at the Bears is on the stack as the lesson starts)
    },
    goal: (state) => state.you.battlefield.some((card) => card.uid === 'collar' && card.att === 'elves'),
    hints: ['Let the Shock resolve first.', 'The Collar stays. Equip it again.'],
    explain: 'The Bears died, but the Collar didn’t. Equipment stays on the battlefield when its creature leaves, just unattached, and you can pay its equip cost again to move it onto another of your creatures, as a sorcery.',
    solution: [{ kind: 'pass' }, { kind: 'tap', ref: 'forest-1' }, { kind: 'tap', ref: 'forest-2' }, { kind: 'equip', ref: 'collar', on: 'elves' }],
  },
  // (2026-12-16, Kevin: "continue", the engine step Claude planned for ideas 8 to 13: the legend rule, Auras, wither, counters cancelling, a borrowed creature, Treasure)
  {
    id: 'trick-legend-rule', category: 'rules', level: 2, kind: 'drill',
    title: 'A second Isamaru', picture: 'Isamaru, Hound of Konda', aim: 'Get an Isamaru that can attack.', teaches: 'Two of the same legend: what happens?',
    rules: [
      { cr: '704.5j', quote: 'If two or more legendary permanents with the same name are controlled by the same player, that player chooses one of them, and the rest are put into their owners’ graveyards.' },
      { cr: '704.5m', quote: 'If an Aura is attached to an illegal object or player, or is not attached to an object or player, that Aura is put into its owner’s graveyard.' },
    ],
    setup: {
      turn: 2, step: 'main1',
      you: { battlefield: [{ ref: 'plains', name: 'Plains' }, { ref: 'isamaru-old', name: 'Isamaru, Hound of Konda' }], hand: [{ ref: 'isamaru-new', name: 'Isamaru, Hound of Konda' }] },
      opp: { battlefield: [{ ref: 'pacifism', name: 'Pacifism', att: 'isamaru-old' }] },
    },
    goal: (state) => mine(state, 'isamaru-new') && gone(state, 'opp', 'pacifism'),
    fail: (state) => gone(state, 'you', 'isamaru-new'),
    hints: ['Read Isamaru’s type line.', 'Cast the second one, then keep it.'],
    explain: 'You can’t control two legendary permanents with the same name. You chose which one stayed, at once, with no chance to respond, and the other went to the graveyard. Pacifism was on the old one, so it went too: an Aura on nothing goes to the graveyard.',
    solution: [{ kind: 'tap', ref: 'plains' }, { kind: 'cast', ref: 'isamaru-new' }, { kind: 'pass' }, { kind: 'keep', ref: 'isamaru-new' }],
  },
  {
    id: 'trick-aura-leaves', category: 'rules', level: 1, kind: 'locked',
    title: 'Unholy Strength and a Collar', picture: 'Unholy Strength', teaches: 'Its creature dies: what stays?',
    rules: [
      { cr: '704.5m', quote: 'If an Aura is attached to an illegal object or player, or is not attached to an object or player, that Aura is put into its owner’s graveyard.' },
      { cr: '704.5n', quote: 'If an Equipment or Fortification is attached to an illegal permanent or to a player, it becomes unattached from that permanent or player. It remains on the battlefield.' },
    ],
    setup: {
      turn: 2, step: 'attackers',
      you: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }, { ref: 'strength', name: 'Unholy Strength', att: 'bears' }, { ref: 'collar', name: 'Basilisk Collar', att: 'bears' }] },
      opp: { battlefield: [{ ref: 'giant', name: 'Hill Giant' }] },
    },
    steps: [
      { say: 'Attack with the Bears.', expect: { kind: 'attack', ref: 'bears' }, then: [NEXT, { kind: 'block', ref: 'giant', on: 'bears' }] },
      { say: 'The Giant blocks. Next: Damage.', expect: NEXT },
    ],
    hints: ['Watch both attachments.'],
    explain: 'Both creatures died. Unholy Strength went to the graveyard with the Bears, because an Aura with nothing to enchant goes too. Basilisk Collar stayed on the battlefield, unattached, ready to equip again. Auras leave with their creature; Equipment stays.',
    solution: [{ kind: 'attack', ref: 'bears' }, NEXT],
  },
  {
    id: 'extras-counters-cancel', category: 'extras', level: 2, kind: 'drill',
    title: 'Ram-Gang swings at you', picture: 'Boggart Ram-Gang', aim: 'Survive, and lose no creature.', teaches: 'What do +1/+1 and -1/-1 counters do together?',
    rules: [
      { cr: '702.80a', quote: 'Damage dealt to a creature by a source with wither isn’t marked on that creature. Rather, it causes that source’s controller to put that many -1/-1 counters on that creature.' },
      { cr: '704.5q', quote: 'If a permanent has both a +1/+1 counter and a -1/-1 counter on it, N +1/+1 and N -1/-1 counters are removed from it' },
    ],
    setup: {
      turn: 2, active: 'opp', step: 'attackers',
      you: { life: 3, battlefield: [{ ref: 'bears', name: 'Grizzly Bears', ct: { p: 2 } }, { ref: 'giant', name: 'Hill Giant' }] },
      opp: { battlefield: [{ ref: 'ram-gang', name: 'Boggart Ram-Gang', tapped: true }] },
      combat: { attacks: { 'ram-gang': 'you' } },
    },
    goal: (state) => pastDamage(state) && mine(state, 'bears') && mine(state, 'giant'),
    fail: (state) => gone(state, 'you', 'bears') || gone(state, 'you', 'giant'),
    hints: ['Wither’s damage is -1/-1 counters.', 'Block with the 4/4 Bears.'],
    explain: 'Wither put three -1/-1 counters on your Bears. They already had two +1/+1 counters, so two of each came off, leaving one -1/-1: a 1/1. The 3/3 Giant would have died, since three -1/-1 counters make it 0/0.',
    solution: [NEXT, { kind: 'block', ref: 'bears', on: 'ram-gang' }, NEXT],
  },
  {
    id: 'extras-treasure', category: 'extras', level: 2, kind: 'drill',
    title: 'Their Shock, your last 2 life', picture: 'Treasure', aim: 'Stay alive.', teaches: 'What can a Treasure pay for, and when?',
    rules: [
      { cr: '111.10a', quote: 'A Treasure token is a colorless Treasure artifact token with “{T}, Sacrifice this token: Add one mana of any color.”' },
      { cr: '605.3b', quote: 'An activated mana ability doesn’t go on the stack, so it can’t be targeted, countered, or otherwise responded to.' },
    ],
    setup: {
      turn: 2, active: 'opp', step: 'main1',
      you: { life: 2, battlefield: [{ ref: 'island', name: 'Island' }, { ref: 'treasure', name: 'Treasure' }], hand: [{ ref: 'counterspell', name: 'Counterspell' }] },
      opp: { hand: [{ ref: 'shock', name: 'Shock' }] },
      opening: [{ kind: 'cast', ref: 'shock', target: 'you', free: true }], // (their Shock at you is on the stack as the lesson starts)
    },
    goal: (state) => gone(state, 'opp', 'shock') && state.you.life > 0,
    hints: ['Counterspell costs two blue.', 'The Treasure makes any color.'],
    explain: 'A Treasure is an artifact token: tap and sacrifice it for one mana of any color. That’s a mana ability, so it doesn’t use the stack and works any time you can pay, even in a response. It paid Counterspell’s second blue.',
    solution: [{ kind: 'tap', ref: 'island' }, { kind: 'tap', ref: 'treasure', mana: 'U' }, { kind: 'cast', ref: 'counterspell', target: 'shock' }, { kind: 'pass' }],
  },
  {
    id: 'extras-scry', category: 'extras', level: 1, kind: 'drill',
    title: 'Two to go, one Opt', picture: 'Opt', aim: 'Deal the last 2.', teaches: 'What does scry let you do?',
    rules: [
      { cr: '701.22a', quote: 'To “scry N” means to look at the top N cards of your library, then put any number of them on the bottom of your library in any order and the rest on top of your library in any order.' },
    ],
    setup: {
      step: 'main1',
      you: { battlefield: [{ ref: 'island', name: 'Island' }, { ref: 'mountain', name: 'Mountain' }], hand: [{ ref: 'opt', name: 'Opt' }], library: [{ ref: 'forest', name: 'Forest' }, { ref: 'shock', name: 'Shock' }, { ref: 'island-2', name: 'Island' }] },
      opp: { life: 2 },
    },
    goal: (state) => state.opp.life <= 0,
    fail: (state) => inHand(state, 'forest') || state.step !== 'main1',
    hints: ['Can a Forest deal 2?', 'Put the Forest on the bottom.'],
    explain: 'Scry 1 showed you the top card before you drew. The Forest couldn’t win, so it went to the bottom, and Opt drew the Shock under it. Opt’s text says scry, then draw, so you choose before you draw.',
    solution: [{ kind: 'tap', ref: 'island' }, { kind: 'cast', ref: 'opt' }, { kind: 'pass' }, { kind: 'scry', bottom: ['forest'] }, { kind: 'tap', ref: 'mountain' }, { kind: 'cast', ref: 'shock', target: 'opp' }, { kind: 'pass' }],
  },
];
