// Keyword lessons: one short drill per keyword, before the Advanced lessons combine them (docs/tutorial-plan.md, category 4). Lesson format:
// shared/tutorial/runner.mjs. Card fields i, t, m, k, pt, mn come from the card list (shared/tutorial/card-data.mjs); spell
// says what the card does in the tutorial. A card that another lesson file also uses must be described exactly the same way there.

export const CARDS = {
  Forest: {},
  Mountain: {},
  'Grizzly Bears': {},
  'Hill Giant': {},
  'Gray Ogre': {},
  'Goblin Piker': {},
  'Wind Drake': {},
  'Grazing Whiptail': {},
  'Colossal Dreadmaw': {},
  'Typhoid Rats': {},
  'Child of Night': {},
  'Youthful Knight': {},
  'Fencing Ace': {},
  'Vigilant Baloth': {},
  'Raging Goblin': {},
  'Boggart Brute': {},
  'Darksteel Myr': {},
  'Gladecover Scout': {},
  Shock: { spell: { speed: 'instant', target: 'any', effect: { damage: 2 } } },
  'Boggart Ram-Gang': {},
  'Wall of Stone': {},
  'Paladin en-Vec': { protection: ['B', 'R'] }, // (its text: "protection from black and from red"; test-tutorial-cards checks it)
  'Tomakul Honor Guard': { ward: 2 }, // (its text: "Ward {2}")
  'Glistener Elf': {},
  'Giant Growth': { spell: { speed: 'instant', target: 'creature', effect: { pump: [3, 3] } } },
};

const NEXT = { kind: 'next' };
const nexts = (n) => Array.from({ length: n }, () => NEXT);
const gone = (state, who, uid) => state[who].graveyard.some((card) => card.uid === uid);
const inHand = (state, uid) => state.you.hand.some((card) => card.uid === uid);
const pastDamage = (state) => ['damage', 'end-combat', 'main2', 'end', 'cleanup'].includes(state.step) || state.turn > 2;

export const LESSONS = [
  {
    id: 'kw-flying', category: 'keywords', level: 1, kind: 'drill',
    title: 'Flying and reach', aim: 'Destroy their Wind Drake.', teaches: 'Only flying or reach can block a flyer.',
    rules: [
      { cr: '702.9b', quote: 'A creature with flying can’t be blocked except by creatures with flying and/or reach.' },
      { cr: '702.17a', quote: 'Reach is a static ability.' },
    ],
    setup: {
      turn: 2, active: 'opp', step: 'blockers',
      you: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }, { ref: 'whiptail', name: 'Grazing Whiptail' }] },
      opp: { battlefield: [{ ref: 'drake', name: 'Wind Drake', tapped: true }] },
      combat: { attacks: { drake: 'you' } },
    },
    goal: (state) => gone(state, 'opp', 'drake'),
    fail: (state) => state.step !== 'blockers',
    hints: ['Bears can’t reach a flyer.', 'Block with the Whiptail.'],
    explain: 'Flying means only creatures with flying or reach can block it. Your Bears stay on the ground, but the Whiptail has reach, so it blocked the Drake and killed it. A flyer can still block ground creatures.',
    solution: [{ kind: 'block', ref: 'whiptail', on: 'drake' }, NEXT],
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
      { say: 'Click Resolve.', expect: { kind: 'pass' } },
      { say: 'Next: on to Attackers.', expect: NEXT, then: [NEXT] },
      { say: 'Haste: attack right away.', expect: { kind: 'attack', ref: 'goblin' }, then: nexts(2) },
    ],
    hints: ['Haste skips the wait.'],
    explain: 'A new creature normally has to wait until your next turn to attack. Raging Goblin has haste, so it attacked the turn you cast it and dealt 1 damage.',
    solution: [{ kind: 'tap', ref: 'mountain' }, { kind: 'cast', ref: 'goblin' }, { kind: 'pass' }, NEXT, { kind: 'attack', ref: 'goblin' }],
  },
  {
    id: 'kw-menace', category: 'keywords', level: 1, kind: 'drill',
    title: 'Menace', aim: 'Destroy their Boggart Brute.', teaches: 'It takes two or more blockers.',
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
      { say: 'Resolve: 2 damage, it lives.', expect: { kind: 'pass' } },
    ],
    hints: ['Damage won’t do it.'],
    explain: 'Shock dealt 2 damage to a 0/1, more than enough to kill it, but indestructible means damage and “destroy” effects don’t. Exile, sacrifice or toughness 0 still work.',
    solution: [{ kind: 'tap', ref: 'mountain' }, { kind: 'cast', ref: 'shock', target: 'myr' }, { kind: 'pass' }],
  },
  {
    id: 'kw-hexproof', category: 'keywords', level: 1, kind: 'drill',
    title: 'Hexproof', aim: 'Destroy one of their creatures.', teaches: 'Your foes’ spells can’t target it.',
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
  // (2026-12-16, Kevin: "continue, ensure quality is up to standard", after Claude's second list of what to teach; ideas 1 to 7)
  {
    id: 'kw-flyer-blocks', category: 'keywords', level: 1, kind: 'drill',
    title: 'Wind Drake on defense', aim: 'Take no damage.', teaches: 'Can a flyer block a creature without flying?',
    rules: [
      { cr: '702.9b', quote: 'A creature with flying can’t be blocked except by creatures with flying and/or reach. A creature with flying can block a creature with or without flying.' },
    ],
    setup: { turn: 2, active: 'opp', step: 'blockers', you: { life: 2, battlefield: [{ ref: 'drake', name: 'Wind Drake' }] }, opp: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears', tapped: true }] }, combat: { attacks: { bears: 'you' } } },
    goal: (state) => state.step !== 'blockers' && state.you.life === 2,
    fail: (state) => state.you.life < 2,
    hints: ['Flying limits blockers, not blocking.', 'Block with the Drake.'],
    explain: 'Flying only limits what can block the flyer. A flyer can block any creature, with or without flying, so your Drake stopped the Bears. Both were 2/2, so both died, and you kept your 2 life.',
    solution: [{ kind: 'block', ref: 'drake', on: 'bears' }, NEXT],
  },
  // (2026-12-16: the engine step for ideas 8 to 13; this one follows "Damage wears off")
  {
    id: 'kw-wither', category: 'keywords', level: 2, kind: 'locked',
    title: 'Ram-Gang meets a Wall', picture: 'Boggart Ram-Gang', teaches: 'Does wither’s damage wear off?',
    rules: [
      { cr: '702.80a', quote: 'Damage dealt to a creature by a source with wither isn’t marked on that creature. Rather, it causes that source’s controller to put that many -1/-1 counters on that creature.' },
      { cr: '514.2', quote: 'all damage marked on permanents (including phased-out permanents) is removed and all “until end of turn” and “this turn” effects end.' },
    ],
    setup: {
      turn: 2, step: 'attackers',
      you: { battlefield: [{ ref: 'ram-gang', name: 'Boggart Ram-Gang' }] },
      opp: { battlefield: [{ ref: 'wall', name: 'Wall of Stone' }] },
    },
    steps: [
      { say: 'Attack with Ram-Gang.', expect: { kind: 'attack', ref: 'ram-gang' }, then: [NEXT, { kind: 'block', ref: 'wall', on: 'ram-gang' }] },
      { say: 'The Wall blocks. Next: Damage.', expect: NEXT },
      { say: 'Next: end your turn.', expect: NEXT, then: nexts(5) },
    ],
    hints: ['Cleanup removes damage.'],
    explain: 'Wither’s 3 damage became three -1/-1 counters on the Wall. Cleanup removes damage, not counters, so on their turn the 0/8 Wall is still -3/5. Wither shrinks a creature for good.',
    solution: [{ kind: 'attack', ref: 'ram-gang' }, NEXT, NEXT],
  },
  {
    id: 'kw-protection', category: 'keywords', level: 2, kind: 'drill',
    title: 'Their Paladin en-Vec', picture: 'Paladin en-Vec', aim: 'Survive the attack.', teaches: 'What does protection stop?',
    rules: [
      { cr: '702.16b', quote: 'A permanent or player with protection can’t be targeted by spells with the stated quality and can’t be targeted by abilities from a source with the stated quality.' },
      { cr: '702.16f', quote: 'Attacking creatures with protection can’t be blocked by creatures that have the stated quality.' },
    ],
    setup: {
      turn: 2, active: 'opp', step: 'attackers',
      you: { life: 2, battlefield: [{ ref: 'goblin', name: 'Raging Goblin' }, { ref: 'bears', name: 'Grizzly Bears' }, { ref: 'mountain', name: 'Mountain' }], hand: [{ ref: 'shock', name: 'Shock' }] },
      opp: { battlefield: [{ ref: 'paladin', name: 'Paladin en-Vec', tapped: true }] },
      combat: { attacks: { paladin: 'you' } },
    },
    goal: (state) => pastDamage(state) && state.you.life > 0,
    hints: ['Read its protection colors.', 'Block with the green Bears.'],
    explain: 'Paladin en-Vec has protection from black and from red. Nothing red can target it (your Shock), block it (your Goblin) or damage it. Your green Bears could block. Protection stops Damage, Enchanting or Equipping, Blocking and Targeting: DEBT.',
    solution: [NEXT, { kind: 'block', ref: 'bears', on: 'paladin' }, NEXT, NEXT], // (first strike: two damage steps, 510.4)
  },
  {
    id: 'kw-ward', category: 'keywords', level: 2, kind: 'drill',
    title: 'Their Honor Guard', picture: 'Tomakul Honor Guard', aim: 'Get rid of their Honor Guard.', teaches: 'What does ward ask of you?',
    rules: [
      { cr: '702.21a', quote: 'Ward [cost] means “Whenever this permanent becomes the target of a spell or ability an opponent controls, counter that spell or ability unless that player pays [cost].”' },
      { cr: '605.3a', quote: 'A player may activate an activated mana ability ... whenever a rule or effect asks for a mana payment' },
    ],
    setup: {
      step: 'main1',
      you: { battlefield: [1, 2, 3].map((n) => ({ ref: `mountain-${n}`, name: 'Mountain' })), hand: [{ ref: 'goblin', name: 'Raging Goblin' }, { ref: 'shock', name: 'Shock' }] },
      opp: { battlefield: [{ ref: 'guard', name: 'Tomakul Honor Guard' }] },
    },
    goal: (state) => gone(state, 'opp', 'guard'),
    fail: (state) => !gone(state, 'opp', 'guard') && (gone(state, 'you', 'shock') || state.step !== 'main1'),
    hints: ['Ward {2}: pay, or it’s countered.', 'Keep two Mountains for ward.'],
    explain: 'Ward {2} triggered when your Shock targeted the Guard: pay {2}, or the Shock is countered. Three Mountains were enough, as long as none went to the Goblin first. Against ward, keep its cost open.',
    solution: [{ kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'shock', target: 'guard' }, { kind: 'pass' }, { kind: 'tap', ref: 'mountain-2' }, { kind: 'tap', ref: 'mountain-3' }, { kind: 'ward', pay: true }, { kind: 'pass' }],
  },
  {
    id: 'kw-infect', category: 'keywords', level: 2, kind: 'drill',
    title: 'Eight poison counters', picture: 'Glistener Elf', aim: 'Win this turn.', teaches: 'What does infect do to a player?',
    rules: [
      { cr: '702.90b', quote: 'Damage dealt to a player by a source with infect doesn’t cause that player to lose life. Rather, it causes that source’s controller to give the player that many poison counters.' },
      { cr: '704.5c', quote: 'If a player has ten or more poison counters, that player loses the game.' },
    ],
    setup: {
      turn: 2, step: 'attackers',
      you: { battlefield: [{ ref: 'elf', name: 'Glistener Elf' }, { ref: 'giant', name: 'Hill Giant' }, { ref: 'forest', name: 'Forest' }], hand: [{ ref: 'growth', name: 'Giant Growth' }] },
      opp: { poison: 8 },
    },
    goal: (state) => state.lost === 'opp',
    fail: (state) => pastDamage(state) && state.lost !== 'opp',
    hints: ['Poison counts to ten, not life.', 'Giant Growth on the Elf.'],
    explain: 'Infect damage to a player is poison counters, not lost life, and ten poison counters lose the game whatever the life. Giant Growth on the Elf made 4 poison: 12. On the Giant it was only 6 life off 20.',
    solution: [{ kind: 'attack', ref: 'elf' }, { kind: 'attack', ref: 'giant' }, NEXT, { kind: 'tap', ref: 'forest' }, { kind: 'cast', ref: 'growth', target: 'elf' }, { kind: 'pass' }, NEXT],
  },
  {
    id: 'kw-defender', category: 'keywords', level: 1, kind: 'drill',
    title: 'Wall of Stone and the Bears', picture: 'Wall of Stone', aim: 'Deal the last 2.', teaches: 'Can a creature with defender attack?',
    rules: [
      { cr: '702.3b', quote: 'A creature with defender can’t attack.' },
    ],
    setup: {
      turn: 2, step: 'attackers',
      you: { battlefield: [{ ref: 'wall', name: 'Wall of Stone' }, { ref: 'bears', name: 'Grizzly Bears' }] },
      opp: { life: 2 },
    },
    goal: (state) => state.opp.life <= 0,
    fail: (state) => pastDamage(state) && state.opp.life > 0,
    hints: ['Defender: it only blocks.', 'Attack with the Bears.'],
    explain: 'Defender means it can’t attack, however big it is. Wall of Stone can still block, which is what a wall is for. Your Bears did the attacking.',
    solution: [{ kind: 'attack', ref: 'bears' }, NEXT, NEXT],
  },
];
