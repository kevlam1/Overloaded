// Advanced lessons: the interactions players often get wrong (docs/tutorial-plan.md, category 5). Lesson format: shared/tutorial/runner.mjs.

export const CARDS = {
  'Colossal Dreadmaw': { i: 'bee08d2f-e875-473c-adc6-8dc286792ab5', t: 'Creature — Dinosaur', m: '{4}{G}{G}', k: ['Trample'], pt: '6/6' },
  'Basilisk Collar': { i: '7b36fba7-71f7-4b7f-bde5-b3a9752ad21c', t: 'Artifact — Equipment', m: '{1}', k: ['Equip'], grant: { k: ['Deathtouch', 'Lifelink'], cost: '{2}' } },
  'Hill Giant': { i: '14c2be6a-9ca6-4d3a-8dd0-db4ea40799f8', t: 'Creature — Giant', m: '{3}{R}', k: [], pt: '3/3' },
  'Youthful Knight': { i: '3d1a3fec-39de-4223-9da2-22749a58cd62', t: 'Creature — Human Knight', m: '{1}{W}', k: ['First strike'], pt: '2/1' },
  'Typhoid Rats': { i: '6c37f680-770b-4d0e-8bf7-44ba3449d419', t: 'Creature — Rat', m: '{B}', k: ['Deathtouch'], pt: '1/1' },
};

const gone = (state, who, uid) => state[who].graveyard.some((card) => card.uid === uid);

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
    explain: 'The Collar gives deathtouch, so 1 damage is lethal to the Giant and 5 trample over. Lifelink gains you all 6.',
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
];
