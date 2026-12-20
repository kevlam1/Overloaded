// Shows a bug in the project's best-blocks search (shared/puzzles/reactions.mjs, playOut), read only: with first strike or double strike in combat,
// a way to block that needs a damage split (two blockers on one attacker, or a blocked trampler) is scored after the first-strike damage step only,
// because the engine clears the split after each damage step (runner.mjs, combatDamage: state.combat.assign = {}) and playOut assigns it once.
// Run from puzzle-drafts: node tools/bug-first-strike-blocks.mjs
import { CARDS } from '../../../shared/tutorial/lessons/index.mjs';
import { start, act } from '../../../shared/tutorial/runner.mjs';
import { bestBlocks } from '../../../shared/puzzles/reactions.mjs';
import { defaultAssignment, damageRoute } from '../../../shared/tutorial/combat.mjs';
import { locate, battlefield } from '../../../shared/tutorial/runner.mjs';

const NEXT = { kind: 'next' };
const lesson = {
  id: 'bug', kind: 'drill', cards: CARDS, goal: () => false, fail: () => false,
  setup: {
    turn: 3, step: 'main1',
    you: { battlefield: [{ ref: 'ace', name: 'Fencing Ace' }, { ref: 'baloth', name: 'Vigilant Baloth' }, { ref: 'giant', name: 'Hill Giant' }] },
    opp: { life: 15, battlefield: [{ ref: 'wall', name: 'Wall of Stone' }, { ref: 'myr', name: 'Darksteel Myr' }] },
  },
};
let state = start(lesson);
for (const move of [NEXT, NEXT, { kind: 'attack', ref: 'ace' }, { kind: 'attack', ref: 'baloth' }, { kind: 'attack', ref: 'giant' }, NEXT]) state = act(state, move, lesson);
const picked = bestBlocks(state, 'opp', lesson);
console.log('bestBlocks picks:', JSON.stringify(picked.map((b) => [b.ref, b.on])));

// Play combat out to the end for a way to block, assigning the usual split before EACH damage step.
function lifeAfter(blocks) {
  let now = state;
  for (const block of blocks) now = act(now, { by: 'opp', ...block }, lesson);
  for (let guard = 0; guard < 4 && ['blockers', 'first-damage', 'damage'].includes(now.step); guard++) {
    for (const uid of Object.keys(now.combat.attacks)) {
      const found = locate(now, uid);
      const blockers = Object.entries(now.combat.blocks).filter(([, on]) => on === uid).map(([b]) => locate(now, b)?.card).filter(Boolean);
      if (found?.zone === 'battlefield' && blockers.length && !now.combat.assign?.[uid] && damageRoute(found.card, true, blockers, battlefield(now)).kind === 'choose') {
        try { now = act(now, { kind: 'assign', ref: uid, to: defaultAssignment(found.card, blockers, battlefield(now)) }, lesson); } catch { /* a step that doesn't divide */ }
      }
    }
    now = act(now, NEXT, lesson);
  }
  return now.opp.life;
}
const ways = [
  [{ kind: 'block', ref: 'wall', on: 'baloth' }, { kind: 'block', ref: 'myr', on: 'giant' }],
  picked,
];
for (const blocks of ways) console.log(JSON.stringify(blocks.map((b) => [b.ref, b.on])), '-> their life after the whole combat:', lifeAfter(blocks));
