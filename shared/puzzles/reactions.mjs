// What the opponents do in a puzzle (docs/puzzles-plan.md, step 2): their scripted answers (their "traps", shown before you start), and their blocks,
// the best they have. Builds a drill's react(state, action) for the lesson engine (shared/tutorial/runner.mjs), which plays the returned actions
// for them after each of yours. Plain JavaScript, no browser code.
//
// A reaction: { who: 'opp' (or 'opp2', 'opp3'), when, times: 1, do: [actions] }. `when` is one of:
//   { kind: 'cast', type?: /regex on the type line/ as a string, name?, ref?, target? }  you cast a spell (matching all that is given)
//   { kind: 'activate', ref?, name? }                                                        you activate an ability
//   { kind: 'play', ref?, name? }                                                            you play a land
//   { kind: 'attacks', min: 1 }                                                              your attackers are declared (Next into Blockers), at least `min`
//   { kind: 'step', step }                                                                   the game moves into that step (by Next)
// In `do`, '$spell' is the spell or ability you just put on the stack, and '$card' the card your action named. A reaction that can't be done when it
// comes (their mana is gone, its target has left) is skipped: they simply don't, and your action still stands. Each fires at most `times` times.
//
// Blocks (`blocks: 'best'`, the default; 'none' for a puzzle whose opponents never block): when you move into Blockers, each defending player tries
// every way to block the creatures attacking them, plays combat out with no more spells, and keeps the way that leaves them the most life (fewest
// poison counters first); then the one that loses them the fewest creatures, kills the most of yours, and uses the fewest blockers (Magic puzzle
// columns' convention: "they block to lose the least, chump blocks included"). A table with too many ways (more than MAX_BLOCK_WAYS) doesn't block.
import { act, opponentsOf, playersOf, locate } from '../tutorial/runner.mjs';
import { isCreature, isLand, blockProblem, damageRoute, defaultAssignment } from '../tutorial/combat.mjs';

export const MAX_BLOCK_WAYS = 4096;
const COMBAT_STEPS = ['blockers', 'first-damage', 'damage'];
const everything = (state) => playersOf(state).flatMap((who) => state[who].battlefield);

// The engine with no one answering and no goal: for trying things on a copy of the game.
const bareOf = (puzzle) => ({ ...puzzle, kind: 'drill', react: undefined, goal: () => false, fail: () => false });
function tryAll(state, actions, bare) {
  let now = state;
  try { for (const action of actions) { now = act(now, action, bare); now.log = []; } } catch (error) { if (error.refused) return null; throw error; } // (a copy to try things on: its log is never shown)
  return now;
}

// Does this reaction's `when` match the action you just did (state: after it)? (Next always moves one step, so a step reached by Next was not the step before.)
export function matches(when, state, action) {
  const card = (ref) => locate(state, ref)?.card ?? null;
  const named = (ref) => (!when.ref || when.ref === ref) && (!when.name || card(ref)?.n === when.name);
  if (when.kind === 'cast') {
    if (action.kind !== 'cast') return false;
    const spell = state.stack[0]?.card;
    if (!spell || spell.uid !== action.ref) return false;
    return named(action.ref) && (!when.type || new RegExp(when.type).test(spell.t ?? '')) && (!when.target || when.target === action.target);
  }
  if (when.kind === 'activate') return action.kind === 'activate' && named(action.ref);
  if (when.kind === 'play') return action.kind === 'play' && named(action.ref);
  if (when.kind === 'attacks') return action.kind === 'next' && state.step === 'blockers' && Object.keys(state.combat?.attacks ?? {}).length >= (when.min ?? 1);
  if (when.kind === 'step') return action.kind === 'next' && state.step === when.step;
  return false;
}
const fill = (value, names) => (typeof value === 'string' && value in names ? names[value] : value);
const filled = (action, names) => Object.fromEntries(Object.entries(action).map(([key, value]) => [key, fill(value, names)]));

// The best blocks depend only on combat: every permanent but the lands (creatures, what is attached to them, planeswalkers that can be attacked), the
// attacks, and life. They are kept by those, per puzzle, so two moments that differ only in a hand or in lands (the solver meets many) work them out once.
const blockCache = new WeakMap();
const inCombat = (card) => isCreature(card) || !isLand(card); // (an animated land is a creature, and stays)
const combatKey = (state, defender) => JSON.stringify([defender, state.step, state.combat, state.stack, playersOf(state).map((who) => [who, state[who].life, state[who].poison ?? 0,
  state[who].battlefield.filter(inCombat)])]);
// The best blocks of one defending player (state: just moved into Blockers). Returns block actions, maybe [].
export function bestBlocks(state, defender, puzzle) {
  if (!blockCache.has(puzzle)) blockCache.set(puzzle, new Map());
  const cache = blockCache.get(puzzle);
  const key = combatKey(state, defender);
  if (!cache.has(key)) cache.set(key, workOutBlocks(state, defender, puzzle));
  return cache.get(key);
}
// The game cut down to what combat with no more spells reads: every permanent but the lands, life, the stack. Each way to block is played out on it, so
// each copy the engine makes is small.
const lean = (state) => {
  const out = { ...state, log: [] };
  for (const who of playersOf(state)) out[who] = { ...state[who], hand: [], library: [], graveyard: [], exile: [], command: [], battlefield: state[who].battlefield.filter(inCombat) };
  return out;
};
function workOutBlocks(whole, defender, puzzle) {
  const bare = bareOf(puzzle);
  const state = lean(whole);
  const attacking = Object.entries(state.combat?.attacks ?? {}).filter(([uid, at]) => (at === defender || locate(state, at)?.who === defender) && locate(state, uid)?.zone === 'battlefield').map(([uid]) => uid); // (an attacker killed before blocks, by an answer to the attack, is gone)
  if (attacking.length === 0) return [];
  const all = everything(state);
  const blockers = state[defender].battlefield.filter((card) => isCreature(card) && !card.tapped && !state.combat.blocks[card.uid]);
  const options = blockers.map((card) => [null, ...attacking.filter((uid) => !blockProblem(card, locate(state, uid).card, all))]);
  const ways = options.reduce((n, list) => n * list.length, 1);
  if (blockers.length === 0 || ways > MAX_BLOCK_WAYS) return [];
  const mine = (now) => opponentsOf(now, defender).reduce((n, who) => n + now[who].battlefield.filter(isCreature).length, 0);
  let best = null;
  for (let index = 0; index < ways; index++) {
    let rest = index;
    const blocks = [];
    for (const [n, list] of options.entries()) { const pick = list[rest % list.length]; rest = Math.floor(rest / list.length); if (pick) blocks.push({ kind: 'block', by: defender, ref: blockers[n].uid, on: pick }); }
    const after = playOut(state, blocks, bare);
    if (!after) continue; // (not a legal way to block, menace for one)
    const score = [-(after[defender].poison ?? 0), after[defender].life, after[defender].battlefield.filter(isCreature).length, -mine(after), -blocks.length];
    if (!best || better(score, best.score)) best = { score, blocks };
  }
  return best?.blocks ?? [];
}
const better = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i]; return false; };
// The usual damage split for each attacker that needs one (two blockers, or a blocked trampler), set before a damage step: the engine clears it after
// each one (runner.mjs, combatDamage), so with first strike in the fight it is set again before the regular step. Blockers that died don't count.
function splitAsUsual(now, bare) {
  if (!['blockers', 'first-damage'].includes(now.step)) return now;
  const all = everything(now);
  for (const uid of Object.keys(now.combat?.attacks ?? {})) {
    const found = locate(now, uid);
    const blockers = Object.entries(now.combat.blocks).filter(([blocker, on]) => on === uid && locate(now, blocker)?.zone === 'battlefield').map(([blocker]) => locate(now, blocker).card);
    if (found?.zone === 'battlefield' && blockers.length && damageRoute(found.card, true, blockers, all).kind === 'choose') {
      now = tryAll(now, [{ kind: 'assign', by: found.who, ref: uid, to: defaultAssignment(found.card, blockers, all) }], bare);
      if (!now) return null;
    }
  }
  return now;
}
// Combat played out after these blocks, with no more spells: damage split the usual way (defaultAssignment) before each damage step. null when the
// blocks aren't legal.
function playOut(state, blocks, bare) {
  let now = tryAll(state, blocks, bare); // (act copies the game: the state given is never changed)
  if (!now) return null;
  for (let guard = 0; guard < 4 && COMBAT_STEPS.includes(now.step) && !now.lost; guard++) {
    for (let n = 0; n < 8 && now.stack?.length; n++) { const resolved = tryAll(now, [{ kind: 'pass' }], bare); if (!resolved) break; now = resolved; } // (an answer made as the attack began, still on the stack, resolves first: Next waits for it)
    const split = splitAsUsual(now, bare);
    if (!split) return guard === 0 ? null : now;
    now = split;
    const next = tryAll(now, [{ kind: 'next' }], bare);
    if (!next) return guard === 0 ? null : now; // (the first Next checks the blocks: refused means not legal)
    now = next;
  }
  return now;
}

// The puzzle's react(state, action): its scripted answers first, then the defenders' best blocks.
export function buildReact(puzzle) {
  const reactions = puzzle.reactions ?? [];
  const blocking = (puzzle.blocks ?? 'best') === 'best';
  const bare = bareOf(puzzle);
  return (state, action) => {
    const replies = [];
    let now = state;
    for (const [index, reaction] of reactions.entries()) {
      const fired = state.fired?.[index] ?? 0;
      if ((state.left ?? []).includes(reaction.who ?? 'opp')) continue; // (a player who left the game answers nothing, 800.4a)
      if (fired >= (reaction.times ?? 1) || !matches(reaction.when, state, action)) continue;
      const names = { $spell: state.stack[0]?.card.uid ?? null, $card: action.ref ?? null };
      const actions = reaction.do.map((each) => ({ by: reaction.who ?? 'opp', ...filled(each, names) }));
      const after = tryAll(now, actions, bare);
      state.fired = { ...(state.fired ?? {}), [index]: fired + 1 }; // (fired, done or not: a missed chance is not taken later)
      if (!after) continue;
      replies.push(...actions);
      now = after;
    }
    // Blocks come first in the blockers step (509.1), and the step before ends only with the stack empty (500.2): an answer made as your attack was
    // declared resolves, or is answered, before anyone blocks. So they block once the stack is empty, once a turn (state.blocksDone: the turn they blocked in).
    if (blocking && now.step === 'blockers' && now.active === 'you' && !now.stack?.length && state.blocksDone !== now.turn) {
      state.blocksDone = now.turn;
      for (const defender of opponentsOf(now, 'you')) {
        const blocks = bestBlocks(now, defender, puzzle);
        const after = blocks.length ? tryAll(now, blocks, bare) : null;
        if (after) { replies.push(...blocks); now = after; }
      }
    }
    return replies;
  };
}

// A puzzle ready for the engine: its react built from its reactions and blocks.
export const withReactions = (puzzle) => ({ ...puzzle, react: buildReact(puzzle) });
