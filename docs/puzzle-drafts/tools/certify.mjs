// Checks the draft puzzles with the Overloaded project's own code (read only): the format and star rules (shared/puzzles/format.mjs) and the
// solver (shared/puzzles/solver.mjs), the same way scripts/test-puzzles.mjs does. The drafts are prepared as shared/puzzles/index.mjs prepares
// the real ones: kind 'drill', the lessons' card table, and their react built from `reactions`.
//
// Run from puzzle-drafts:
//   node tools/certify.mjs [id ...]          certify every draft (or only these ids)
//   node tools/certify.mjs --play id         play the solution and print the log and the end state
//   node tools/certify.mjs --line id         play the solution, then print the moves the page offers (debugging)
//   node tools/certify.mjs --find id         search for any winning line from the start
//   node tools/certify.mjs --bait id n       play bait n's line, then search for a win from there
//   node tools/certify.mjs --strict id       for each real action of the solution, look for a win without that exact move (looseness)
//   node tools/certify.mjs --project [id ...] certify the project's own puzzles instead (to try a change to the project's code on a copy)
//   add --budget N to any of these to search at most N positions (the project's BUDGET is 1,000,000)
//   add --shared DIR to any of these to load the project's shared/ code from DIR, a copy, instead of the repo's own shared/ (never edit the project)
// A 6-star draft (a tier proposed in handoff.md) is checked against the proposed row SIX below, and against everything else as a 5-star one.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as duels from '../drafts/duels-new.mjs';
import * as pods from '../drafts/pods-new.mjs';
import * as survive from '../drafts/survive.mjs';
import * as master from '../drafts/master.mjs';

// The flags (--budget N, --shared DIR, --project), taken out of the arguments; what is left is the mode and its ids.
const raw = process.argv.slice(2);
const flag = (name) => { const at = raw.indexOf(name); if (at < 0) return null; const value = raw[at + 1]; raw.splice(at, 2); return value; };
const budgetText = flag('--budget');
const sharedDir = flag('--shared');
const projectAt = raw.indexOf('--project');
const projectMode = projectAt >= 0;
if (projectMode) raw.splice(projectAt, 1);
const args = raw;
const ROOT = sharedDir ? `${pathToFileURL(resolve(sharedDir)).href}/` : new URL('../../../shared/', import.meta.url).href;
const { CARDS } = await import(`${ROOT}tutorial/lessons/index.mjs`);
const { withReactions } = await import(`${ROOT}puzzles/reactions.mjs`);
const { measure, puzzleProblems, STAR_RULES } = await import(`${ROOT}puzzles/format.mjs`);
const { certify, play, search, BUDGET } = await import(`${ROOT}puzzles/solver.mjs`);
const { PUZZLES: EXISTING } = await import(`${ROOT}puzzles/index.mjs`);
const { start } = await import(`${ROOT}tutorial/runner.mjs`);
const { choicesFor } = await import(`${ROOT}tutorial/choices.mjs`);
const budget = budgetText ? Number(budgetText) : BUDGET;
if (sharedDir) console.log(`(shared code from ${ROOT})`);

// The proposed sixth row (handoff.md): more of everything than 5 stars.
export const SIX = { ideas: [4, 9], actions: [10, 80], bait: [4, 9], answers: [3, 9] };
const MEASURES = { ideas: 'key ideas', actions: 'actions', bait: 'bait cards', answers: 'answers' };

const prepare = (puzzle) => withReactions({ ...puzzle, kind: 'drill', cards: CARDS });
const DRAFTS = [duels, pods, survive, master].flatMap((file) => file.PUZZLES).map(prepare);
const byId = (id) => DRAFTS.find((puzzle) => puzzle.id === id) ?? (() => { throw new Error(`No draft ${id}`); })();

// Every rule quote must be one the lessons or puzzles already use (tools/rules-quotes.txt, printed by tools/reference.mjs rules): the same rule number,
// and each part of the quote (parts split at an ellipsis) found in one of that rule's quotes. No quote is typed from memory.
const VERIFIED = readFileSync(new URL('./rules-quotes.txt', import.meta.url), 'utf8').split(/\r?\n/).filter(Boolean).map((line) => line.split(' :: '));
export const quoteProblems = (puzzle) => (puzzle.rules ?? []).filter((rule) => {
  const known = VERIFIED.filter(([cr]) => cr === rule.cr).map(([, quote]) => quote);
  return !known.includes(rule.quote) && !rule.quote.split('…').map((part) => part.trim()).every((part) => known.some((quote) => quote.includes(part)));
}).map((rule) => `rule ${rule.cr}: quote not in tools/rules-quotes.txt`);

function shapeProblems(puzzle) {
  if (puzzle.stars !== 6) return [...puzzleProblems(puzzle), ...quoteProblems(puzzle)];
  const problems = puzzleProblems({ ...puzzle, stars: 5 }).filter((line) => !line.startsWith('5 stars'));
  const has = measure(puzzle);
  for (const [key, [least, most]] of Object.entries(SIX)) if (has[key] < least || has[key] > most) problems.push(`6 stars: ${least} to ${most} ${MEASURES[key]}, has ${has[key]}`);
  return [...problems, ...quoteProblems(puzzle)];
}

const show = (state) => {
  const side = (who) => state[who] ? `${who}: life ${state[who].life}${state[who].poison ? ` poison ${state[who].poison}` : ''}; field ${state[who].battlefield.map((c) => `${c.uid}${c.tapped ? '(T)' : ''}`).join(' ')}; hand ${state[who].hand.map((c) => c.uid).join(' ')}` : '';
  return ['you', 'opp', 'opp2', 'opp3'].map(side).filter(Boolean).join('\n  ');
};
if (args[0] === '--play' || args[0] === '--line') {
  const puzzle = byId(args[1]);
  const { state, refused } = play(puzzle, puzzle.solution);
  console.log(state.log.join('\n'));
  console.log(`refused: ${JSON.stringify(refused)}\ndone: ${state.done} failed: ${state.failed} turn ${state.turn} step ${state.step}\n  ${show(state)}`);
  if (args[0] === '--line') for (const card of [...state.you.hand, ...state.you.battlefield]) console.log(card.uid, choicesFor(state, card.uid).map((c) => c.label).join(' | '));
} else if (args[0] === '--find') {
  const puzzle = byId(args[1]);
  const started = Date.now();
  const found = search(start(puzzle), puzzle, { budget });
  console.log(`line: ${JSON.stringify(found.line)}\nnodes ${found.nodes} tooBig ${found.tooBig} in ${((Date.now() - started) / 1000).toFixed(1)} s`);
} else if (args[0] === '--strict') {
  // How tight is it? For each real action of the solution, with its exact target (or blocked attacker), look for a win that never makes that exact
  // move. certify ignores targets; this shows the other answers a player could find (not a failure, just looseness).
  const puzzle = byId(args[1]);
  const real = puzzle.solution.filter((move) => !['next', 'pass', 'assign'].includes(move.kind) && !(move.kind === 'tap' && /forest|island|mountain|plains|swamp/.test(move.ref)));
  const same = (a, b) => a.kind === b.kind && a.ref === b.ref && a.target === b.target && a.on === b.on;
  for (const move of real) {
    const found = search(start(puzzle), puzzle, { budget, avoid: (each) => same(each, move) });
    console.log(`${JSON.stringify(move)}: ${found.line ? `another win: ${JSON.stringify(found.line.filter((each) => !['next', 'pass'].includes(each.kind) && each.kind !== 'tap'))}` : (found.tooBig ? 'too big' : 'needed')}`);
  }
} else if (args[0] === '--bait') {
  const puzzle = byId(args[1]);
  const bait = puzzle.bait[Number(args[2]) - 1];
  const tried = play(puzzle, bait.line);
  console.log(`after bait: refused ${JSON.stringify(tried.refused)} done ${tried.state.done}\n  ${show(tried.state)}`);
  const found = search(tried.state, puzzle, { budget });
  console.log(`a win from there: ${JSON.stringify(found.line)} (nodes ${found.nodes}, tooBig ${found.tooBig})`);
} else if (projectMode) {
  // The project's own puzzles, certified as scripts/test-puzzles.mjs does (they are already in the project, so no id check).
  const ids = new Set(args);
  const list = ids.size ? EXISTING.filter((puzzle) => ids.has(puzzle.id)) : EXISTING;
  let failed = 0;
  for (const puzzle of list) {
    const problems = puzzleProblems(puzzle);
    const started = Date.now();
    let nodes = 0;
    if (!problems.length) { const result = certify(puzzle, { budget }); problems.push(...result.problems); nodes = result.nodes; }
    if (!problems.length) { const found = search(start(puzzle), puzzle, { budget }); if (!found.line) problems.push('the search finds no win from the start, so the certificate is empty'); }
    const head = `${puzzle.id}: ${puzzle.stars} stars; ${nodes} states in ${((Date.now() - started) / 1000).toFixed(1)} s`;
    if (problems.length) { failed++; console.log(`FAILED ${head}\n    ${problems.join('\n    ').slice(0, 1500)}`); } else console.log(`ok     ${head}`);
  }
  console.log(failed ? `FAILED: ${failed} of ${list.length} project puzzles.` : `All ${list.length} project puzzles certified.`);
  process.exitCode = failed ? 1 : 0;
} else {
  const ids = new Set(args);
  const list = ids.size ? DRAFTS.filter((puzzle) => ids.has(puzzle.id)) : DRAFTS;
  const taken = new Set(EXISTING.map((puzzle) => puzzle.id));
  const allIds = DRAFTS.map((puzzle) => puzzle.id);
  let failed = 0;
  if (new Set(allIds).size !== allIds.length) { console.log('FAILED: two drafts share an id'); failed++; }
  const titles = [...EXISTING, ...DRAFTS].map((puzzle) => puzzle.title);
  if (new Set(titles).size !== titles.length) { console.log('FAILED: two puzzles share a title'); failed++; }
  for (const puzzle of list) {
    const problems = [...(taken.has(puzzle.id) ? ['id already used by a puzzle in the project'] : []), ...shapeProblems(puzzle)];
    const started = Date.now();
    let nodes = 0;
    if (!problems.length) { const result = certify(puzzle, { budget }); problems.push(...result.problems); nodes = result.nodes; }
    // Not empty: certify finds no shortcut and no bait win when the search finds no win at all (a solution that acts in a step the solver never
    // searches, for one), so the search itself must find a win from the start.
    if (!problems.length) { const found = search(start(puzzle), puzzle, { budget }); if (!found.line) problems.push('the search finds no win from the start, so the certificate is empty'); }
    const m = measure(puzzle);
    const head = `${puzzle.id}: ${puzzle.stars} stars, ${puzzle.pod} players, ${m.ideas} ideas, ${m.actions} actions, ${m.bait} bait, ${m.answers} answers; ${nodes} states in ${((Date.now() - started) / 1000).toFixed(1)} s`;
    if (problems.length) { failed++; console.log(`FAILED ${head}\n    ${problems.join('\n    ').slice(0, 1500)}`); } else console.log(`ok     ${head}`);
  }
  console.log(failed ? `FAILED: ${failed} of ${list.length} drafts.` : `All ${list.length} drafts certified.`);
  process.exitCode = failed ? 1 : 0;
}
