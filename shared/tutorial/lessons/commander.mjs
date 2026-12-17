// Commander lessons (docs/tutorial-plan.md, category 6; 40 life). Lesson format: shared/tutorial/runner.mjs. Card fields i, t, m, k, pt, mn
// come from the card list (shared/tutorial/card-data.mjs).

export const CARDS = {
  Plains: {},
  'Isamaru, Hound of Konda': {},
  Shock: { spell: { speed: 'instant', target: 'any', effect: { damage: 2 } } },
  'Reveka, Wizard Savant': {},
  Island: {},
  'Grizzly Bears': {},
  'Hill Giant': {},
  Counterspell: { spell: { speed: 'instant', target: 'spell', effect: { counter: true } } },
  'Tymna the Weaver': {},
  'Thrasios, Triton Hero': {},
};

const commanderBoard = {
  step: 'main1',
  you: { life: 40, command: [{ ref: 'isamaru', name: 'Isamaru, Hound of Konda' }], battlefield: [{ ref: 'plains', name: 'Plains' }] },
  opp: { life: 40 },
};

// A table of four (Kevin, 2026-12-15: "you should re-add the lesson where you can attack more than one player at a commander table (some players think you
// can only attack one person a combat!)"; he chose three practice opponents, each with their own life, and a player picked for each attacker).
// The page draws the other opponents' homes small, so they hold no cards (scripts/test-tutorial-lessons.mjs checks it).
const pastCombatDamage = (state) => !['attackers', 'blockers'].includes(state.step);
const allHit = (state) => ['opp', 'opp2', 'opp3'].every((who) => state[who].life < 40);

export const LESSONS = [
  {
    id: 'cmd-cast-commander', category: 'commander', level: 1, kind: 'locked',
    title: 'Cast your commander', teaches: 'Your commander waits in the command zone.',
    rules: [
      { cr: '903.6', quote: 'At the start of the game, each player puts their commander from their deck face up into the command zone.' },
      { cr: '903.8', quote: 'A player may cast a commander they own from the command zone.' },
      { cr: '302.6', quote: 'A creature can’t attack unless it has been under its controller’s control continuously since their most recent turn began.' },
    ],
    setup: commanderBoard,
    steps: [
      { say: 'Tap your Plains for {W}.', expect: { kind: 'tap', ref: 'plains' } },
      { say: 'Cast Isamaru from the command zone.', expect: { kind: 'cast', ref: 'isamaru' } },
      { say: 'Resolve Isamaru.', expect: { kind: 'pass' } },
    ],
    hints: ['Isamaru costs {W}.'],
    explain: 'Your commander starts the game in the command zone, and you can cast it from there like a card in hand. It arrives summoning sick, so it attacks next turn.',
    solution: [{ kind: 'tap', ref: 'plains' }, { kind: 'cast', ref: 'isamaru' }, { kind: 'pass' }],
  },
  {
    id: 'cmd-tax', category: 'commander', level: 2, kind: 'quiz',
    title: 'Commander tax', teaches: 'Each recast costs {2} more.',
    rules: [
      { cr: '903.8', quote: 'A commander cast from the command zone costs an additional {2} for each previous time the player casting it has cast it from the command zone that game.' },
    ],
    setup: commanderBoard,
    question: 'You cast Isamaru twice before. What does it cost now?', choices: ['{W}', '{2}{W}', '{4}{W}'], answer: 2,
    hints: ['{2} more per earlier cast.'],
    explain: 'Two earlier casts from the command zone add {2} each, so {W} becomes {4}{W}. Casts from your hand don’t count.',
    solution: [{ kind: 'answer', pick: 2 }],
  },
  {
    id: 'cmd-zone-choice', category: 'commander', level: 2, kind: 'quiz',
    title: 'When your commander dies', teaches: 'It dies first, then may go to the command zone.',
    rules: [
      { cr: '903.9a', quote: 'If a commander is in a graveyard or in exile and that object was put into that zone since the last time state-based actions were checked, its owner may put it into the command zone.' },
      { cr: '903.9b', quote: 'If a commander would be put into its owner’s hand or library from anywhere, its owner may put it into the command zone instead.' },
    ],
    setup: commanderBoard,
    question: 'Your commander dies. Where does it go first?', choices: ['The graveyard', 'The command zone', 'Your hand'], answer: 0,
    hints: ['Dying means the graveyard.'],
    explain: 'It goes to the graveyard, so it really died. Then you may move it to the command zone. Going to your hand or library is replaced instead: it can go straight to the command zone.',
    solution: [{ kind: 'answer', pick: 0 }],
  },
  {
    id: 'cmd-commander-damage', category: 'commander', level: 2, kind: 'quiz',
    title: 'Commander damage', teaches: '21 combat damage from one commander loses.',
    rules: [
      { cr: '903.10a', quote: 'A player who’s been dealt 21 or more combat damage by the same commander over the course of the game loses the game.' },
    ],
    setup: { step: 'main1', you: { life: 19, battlefield: [{ ref: 'plains', name: 'Plains' }] }, opp: { life: 40, battlefield: [{ ref: 'isamaru', name: 'Isamaru, Hound of Konda' }] } },
    question: 'Their Isamaru has dealt you 21 in total. Now?', choices: ['You lose the game', 'Nothing: you have 19 life', 'Only if in one turn'], answer: 0,
    hints: ['Count the commander’s damage.'],
    explain: 'Combat damage from one commander adds up over the whole game. At 21 you lose, whatever your life. Damage from different commanders is counted apart.',
    solution: [{ kind: 'answer', pick: 0 }],
  },
  {
    id: 'cmd-color-identity', category: 'commander', level: 1, kind: 'quiz',
    title: 'Color identity', teaches: 'Your deck uses only your commander’s colors.',
    rules: [
      { cr: '903.5c', quote: 'A card can be included in a Commander deck only if every color in its color identity is also found in the color identity of the deck’s commander.' },
      { cr: '903.4', quote: 'The color identity of a card is the color or colors of any mana symbols in that card’s mana cost or rules text' },
    ],
    setup: { step: 'main1', you: { life: 40, command: [{ ref: 'isamaru', name: 'Isamaru, Hound of Konda' }], battlefield: [{ ref: 'plains', name: 'Plains' }], hand: [{ ref: 'shock', name: 'Shock' }] }, opp: { life: 40 } },
    question: 'Isamaru is your commander. Can Shock be in your deck?', choices: ['Yes', 'No, Shock is red', 'Only one copy'], answer: 1,
    hints: ['Isamaru is white.'],
    explain: 'Isamaru’s identity is white ({W}), and Shock costs {R}, so it can’t be in the deck. Colorless cards like Sol Ring fit any commander.',
    solution: [{ kind: 'answer', pick: 1 }],
  },
  {
    id: 'cmd-multiplayer-start', category: 'commander', level: 1, kind: 'quiz',
    title: 'Who draws first', teaches: 'With three or more players, nobody skips a draw.',
    rules: [
      { cr: '103.8a', quote: 'In a two-player game, the player who plays first skips the draw step (see rule 504, “Draw Step”) of their first turn.' },
      { cr: '103.8c', quote: 'In all other multiplayer games, no player skips the draw step of their first turn.' },
    ],
    setup: commanderBoard,
    question: 'Four players. Does the first player draw?', choices: ['Yes, on their first turn', 'No, they skip it'], answer: 0,
    hints: ['Skipping is for two players.'],
    explain: 'Only a two-player game makes the first player skip their first draw. With three or more players, everyone draws on their first turn.',
    solution: [{ kind: 'answer', pick: 0 }],
  },
  {
    id: 'cmd-damage-combat-only', category: 'commander', level: 2, kind: 'quiz',
    title: 'Reveka’s 2 damage', teaches: 'Which damage counts as commander damage?',
    rules: [
      { cr: '903.10a', quote: 'A player who’s been dealt 21 or more combat damage by the same commander over the course of the game loses the game.' },
    ],
    setup: { step: 'main1', you: { life: 40, battlefield: [{ ref: 'plains', name: 'Plains' }] }, opp: { life: 40, battlefield: [{ ref: 'reveka', name: 'Reveka, Wizard Savant' }, { ref: 'island', name: 'Island' }] } },
    question: 'Their commander Reveka taps to deal you 2. Commander damage?', choices: ['Yes, it’s from a commander', 'No, it isn’t combat damage'], answer: 1,
    hints: ['Was it combat?'],
    explain: 'Only combat damage from a commander adds up toward 21. Reveka’s ability deals damage outside combat, so you lose 2 life but no commander damage. If Reveka attacked you, that would count.',
    solution: [{ kind: 'answer', pick: 1 }],
  },
  {
    id: 'cmd-attack-everyone', category: 'commander', level: 1, kind: 'drill',
    title: 'Three opponents', aim: 'Hit all three opponents this combat.', teaches: 'How many players can one combat hit?',
    rules: [
      { cr: '903.2', quote: 'The default multiplayer setup is the Free-for-All variant with the attack multiple players option and without the limited range of influence option.' },
      { cr: '802.1', quote: 'Some multiplayer games allow the active player to attack multiple other players. If this option is used, a player can also choose to attack only one player during a particular combat.' },
    ],
    setup: {
      turn: 5, step: 'attackers',
      you: { life: 40, battlefield: [{ ref: 'isamaru', name: 'Isamaru, Hound of Konda' }, { ref: 'bears', name: 'Grizzly Bears' }, { ref: 'giant', name: 'Hill Giant' }] },
      opp: { name: 'Ana', life: 40 }, opp2: { name: 'Bo', life: 40 }, opp3: { name: 'Cy', life: 40 },
    },
    goal: (state) => pastCombatDamage(state) && allHit(state),
    fail: (state) => pastCombatDamage(state) && !allHit(state),
    hints: ['Each attacker picks its own player.', 'One creature at each opponent.'],
    explain: 'In Commander, each creature you attack with picks its own player. You can spread your attackers over every opponent, or send them all at one. Each player blocks only the creatures attacking them.',
    solution: [{ kind: 'attack', ref: 'isamaru', target: 'opp' }, { kind: 'attack', ref: 'bears', target: 'opp2' }, { kind: 'attack', ref: 'giant', target: 'opp3' }, { kind: 'next' }, { kind: 'next' }],
  },
  // (2026-12-16, Kevin: "continue, ensure quality is up to standard", after Claude's second list of what to teach; ideas 1 to 7)
  {
    id: 'cmd-counter-commander', category: 'commander', level: 1, kind: 'drill',
    title: 'Their commander is cast', picture: 'Isamaru, Hound of Konda', aim: 'Keep Isamaru off the battlefield.', teaches: 'Can you counter a commander?',
    rules: [
      { cr: '903.8', quote: 'A player may cast a commander they own from the command zone.' },
      { cr: '701.6a', quote: 'To counter a spell or ability means to cancel it, removing it from the stack. It doesn’t resolve and none of its effects occur. A countered spell is put into its owner’s graveyard.' },
    ],
    setup: {
      turn: 2, active: 'opp', step: 'main1',
      you: { life: 40, battlefield: [{ ref: 'island-1', name: 'Island' }, { ref: 'island-2', name: 'Island' }], hand: [{ ref: 'counter', name: 'Counterspell' }] },
      opp: { life: 40, command: [{ ref: 'isamaru', name: 'Isamaru, Hound of Konda' }] },
      opening: [{ kind: 'cast', ref: 'isamaru', free: true }], // (they cast their commander from the command zone as the lesson starts)
    },
    goal: (state) => state.opp.graveyard.some((card) => card.uid === 'isamaru'),
    fail: (state) => state.opp.battlefield.some((card) => card.uid === 'isamaru'),
    hints: ['A commander is cast like any spell.', 'Counterspell it.'],
    explain: 'A commander cast from the command zone is a spell like any other, so it can be countered. Isamaru went to the graveyard, and its owner may move it back to the command zone. Casting it again will cost {2} more.',
    solution: [{ kind: 'tap', ref: 'island-1' }, { kind: 'tap', ref: 'island-2' }, { kind: 'cast', ref: 'counter', target: 'isamaru' }, { kind: 'pass' }],
  },
  {
    id: 'cmd-damage-no-reset', category: 'commander', level: 2, kind: 'quiz',
    title: 'Commander damage, round two', teaches: 'Does commander damage start over?',
    rules: [
      { cr: '903.10a', quote: 'A player who’s been dealt 21 or more combat damage by the same commander over the course of the game loses the game.' },
    ],
    setup: { step: 'main1', you: { life: 25 }, opp: { life: 40, battlefield: [{ ref: 'isamaru', name: 'Isamaru, Hound of Konda' }] } },
    question: 'Isamaru dealt you 15, died, came back, and hits for 6.', choices: ['You lose: 21 from Isamaru', 'You live: it started over'], answer: 0,
    hints: ['Over the course of the game.'],
    explain: 'Commander damage counts all the combat damage a commander deals you over the whole game. It doesn’t start over when the commander dies or goes back to the command zone, and gaining life doesn’t lower it. 15 and 6 make 21, so you lose.',
    solution: [{ kind: 'answer', pick: 0 }],
  },
  {
    id: 'cmd-partner', category: 'commander', level: 2, kind: 'quiz',
    title: 'Tymna and Thrasios', picture: 'Tymna the Weaver', teaches: 'How does the tax work with two commanders?',
    rules: [
      { cr: '702.124a', quote: 'Each partner ability allows you to designate two legendary cards as your commander rather than one.' },
      { cr: '903.8', quote: 'A commander cast from the command zone costs an additional {2} for each previous time the player casting it has cast it from the command zone that game.' },
    ],
    setup: {
      step: 'main1',
      you: { life: 40, command: [{ ref: 'tymna', name: 'Tymna the Weaver' }, { ref: 'thrasios', name: 'Thrasios, Triton Hero' }], tax: { tymna: 2 } },
      opp: { life: 40 },
    },
    question: 'You cast Tymna twice before. What does Thrasios cost now?', choices: ['{G}{U}', '{2}{G}{U}', '{4}{G}{U}'], answer: 0,
    hints: ['Whose casts count?'],
    explain: 'With partner, each commander keeps its own tax: it counts the times you cast that one from the command zone. Tymna now costs {5}{W}{B}, but Thrasios has never been cast, so it’s still {G}{U}.',
    solution: [{ kind: 'answer', pick: 0 }],
  },
];
