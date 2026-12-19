// The puzzle solver (docs/puzzles-plan.md, step 3): proves a puzzle is what it says. Its solution wins; every bait line leaves no win at all; and no
// winning line skips one of its key actions (a shortcut). It plays only the moves a player could click (the menus' own list, choicesFor), through the
// lesson engine with the puzzle's opponents answering (shared/puzzles/reactions.mjs). Plain JavaScript, no browser code.
//
// The search goes depth first and remembers each state it has seen with the moves it had left, so the order of equal moves (which land first) is
// searched once. Two untapped lands with the same name are the same move: only the first is tried. It gives up after `budget` states.
import { start, act, locate, playersOf } from '../tutorial/runner.mjs';
import { choicesFor } from '../tutorial/choices.mjs';
import { damageRoute, defaultAssignment, isLand } from '../tutorial/combat.mjs';
import { realActions } from './format.mjs';

export const BUDGET = 400000;
const CHOICE_KINDS = new Set(['keep', 'ward', 'scry', 'surveil']);
const keyOf = (state) => { const { log, said, wrong, ...rest } = state; return JSON.stringify(rest); };
const everything = (state) => playersOf(state).flatMap((who) => state[who].battlefield);

// Every move you could make now: each card's menu lines, Next, resolving the top of the stack, a damage split when one is needed, and while a
// choice waits (the legend rule, ward, scry, surveil), only its answers.
export function movesOf(state, puzzle) {
  const out = [];
  if (state.choice) {
    if (state.choice.kind === 'legend') for (const ref of state.choice.options) out.push({ kind: 'keep', ref });
    if (state.choice.kind === 'ward') out.push({ kind: 'ward', pay: true }, { kind: 'ward', pay: false });
    if (state.choice.kind === 'scry') out.push({ kind: 'scry', bottom: [] }, { kind: 'scry', bottom: [...(state.choice.cards ?? [])] });
    if (state.choice.kind === 'surveil') out.push({ kind: 'surveil', grave: [] }, { kind: 'surveil', grave: [...(state.choice.cards ?? [])] });
    if (state.choice.kind !== 'ward') return out;
  }
  const seenLands = new Set();
  for (const card of [...state.you.hand, ...state.you.battlefield, ...state.you.command]) {
    if (isLand(card) && !card.tapped && locate(state, card.uid)?.zone === 'battlefield') {
      if (seenLands.has(card.n)) continue; // (the same land twice: one move)
      seenLands.add(card.n);
    }
    for (const choice of choicesFor(state, card.uid, puzzle.tools ?? [])) if (!state.choice || choice.action.kind === 'tap') out.push(choice.action);
  }
  if (state.choice) return out;
  if (state.stack.length) out.push({ kind: 'pass' });
  else out.push({ kind: 'next' });
  if (['blockers', 'first-damage'].includes(state.step) && state.combat) { // (510.1c: a damage split, the usual one: lethal to each blocker in order, the rest on)
    const all = everything(state);
    for (const uid of Object.keys(state.combat.attacks)) {
      const found = locate(state, uid);
      const blockers = Object.entries(state.combat.blocks).filter(([, on]) => on === uid).map(([blocker]) => locate(state, blocker)?.card).filter(Boolean);
      if (found?.who === 'you' && found.zone === 'battlefield' && blockers.length && !state.combat.assign?.[uid] && damageRoute(found.card, true, blockers, all).kind === 'choose') {
        out.push({ kind: 'assign', ref: uid, to: defaultAssignment(found.card, blockers, all) });
      }
    }
  }
  return out;
}

// Does a move match a key action ({ kind, ref }, and target when the key names one)?
export const matchesKey = (move, key) => move.kind === key.kind && move.ref === key.ref && (key.target === undefined || move.target === key.target);

// Search from `state` for a winning line of at most `depth` moves, never making a move `avoid` refuses. { line, nodes, tooBig }.
export function search(state, puzzle, { depth, avoid = null, budget = BUDGET } = {}) {
  const seen = new Map(); // key -> the most moves left it was searched with
  let nodes = 0;
  let tooBig = false;
  const go = (now, left) => {
    if (now.done) return [];
    if (now.failed || now.lost || left === 0 || tooBig) return null;
    const key = keyOf(now);
    if ((seen.get(key) ?? -1) >= left) return null;
    seen.set(key, left);
    if (++nodes > budget) { tooBig = true; return null; }
    for (const move of movesOf(now, puzzle)) {
      if (avoid?.(move)) continue;
      let next;
      try { next = act(now, move, puzzle); } catch (error) { if (error.refused) continue; throw error; }
      const rest = go(next, left - 1);
      if (rest) return [move, ...rest];
    }
    return null;
  };
  const line = go(state, depth);
  return { line, nodes, tooBig };
}

// Plays a line from the puzzle's start. { state, refused: the move refused, or null }.
export function play(puzzle, line) {
  let state = start(puzzle);
  for (const move of line) {
    try { state = act(state, move, puzzle); } catch (error) { if (error.refused) return { state, refused: { move, reason: error.message } }; throw error; }
  }
  return { state, refused: null };
}

// The key actions: the puzzle's own `key`, or the solution's real actions (kind and card only, so another target for the same card is the same idea).
export const keysOf = (puzzle) => puzzle.key ?? realActions(puzzle).map(({ kind, ref }) => ({ kind, ref }));

// Everything the solver can say about a puzzle: { problems: [short lines], nodes, slack }. `slack`: how many moves past the solution's length a
// shortcut or a bait's win may take.
export function certify(puzzle, { slack = 6, budget = BUDGET } = {}) {
  const problems = [];
  let nodes = 0;
  const depth = (puzzle.solution?.length ?? 0) + slack;
  const solved = play(puzzle, puzzle.solution ?? []);
  if (solved.refused) problems.push(`the solution is refused at ${JSON.stringify(solved.refused.move)}: ${solved.refused.reason}`);
  else if (!solved.state.done) problems.push('the solution does not win');
  for (const [n, bait] of (puzzle.bait ?? []).entries()) {
    const tried = play(puzzle, bait.line);
    if (tried.refused) { problems.push(`bait ${n + 1}: its line is refused at ${JSON.stringify(tried.refused.move)}`); continue; }
    if (tried.state.done) { problems.push(`bait ${n + 1}: its line wins`); continue; }
    const after = search(tried.state, puzzle, { depth, budget });
    nodes += after.nodes;
    if (after.tooBig) problems.push(`bait ${n + 1}: too big to search`);
    else if (after.line) problems.push(`bait ${n + 1}: still wins after it, by ${JSON.stringify(after.line)}`);
  }
  for (const key of keysOf(puzzle)) {
    const without = search(start(puzzle), puzzle, { depth, budget, avoid: (move) => matchesKey(move, key) });
    nodes += without.nodes;
    if (without.tooBig) problems.push(`without ${key.kind} ${key.ref}: too big to search`);
    else if (without.line) problems.push(`a shortcut without ${key.kind} ${key.ref}: ${JSON.stringify(without.line)}`);
  }
  return { problems, nodes };
}
