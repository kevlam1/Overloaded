// Every puzzle, certified (docs/puzzles-plan.md, step 3): its fields and stars fit the format (shared/puzzles/format.mjs), and the solver
// (shared/puzzles/solver.mjs) finds that its solution wins, each bait line leaves no win, and no win skips a key action. Prints each puzzle's numbers.
// Run: node scripts/test-puzzles.mjs [id ...] (or npm run test:puzzles). Takes a while: each puzzle's turn is searched several times.
import { PUZZLES } from '../shared/puzzles/index.mjs';
import { measure, puzzleProblems } from '../shared/puzzles/format.mjs';
import { certify } from '../shared/puzzles/solver.mjs';

const only = process.argv.slice(2);
const list = only.length ? PUZZLES.filter((puzzle) => only.includes(puzzle.id)) : PUZZLES;
let checks = 0;
const failures = [];
const ok = (label, pass, detail = '') => { checks++; if (!pass) failures.push(`${label}${detail ? ` (${detail})` : ''}`); };

const ids = PUZZLES.map((puzzle) => puzzle.id);
ok('every puzzle has its own id', new Set(ids).size === ids.length, ids.join(', '));
for (const puzzle of list) {
  const shape = puzzleProblems(puzzle);
  ok(`${puzzle.id}: fits the format and its ${puzzle.stars} stars`, shape.length === 0, shape.join(' | '));
  if (shape.length) continue;
  const started = Date.now();
  const { problems, nodes } = certify(puzzle);
  ok(`${puzzle.id}: the solution wins, every bait line loses, and no shortcut skips a key action`, problems.length === 0, problems.join(' | ').slice(0, 600));
  const m = measure(puzzle);
  console.log(`      ${puzzle.id}: ${puzzle.stars} stars, ${puzzle.pod} players, ${m.ideas} ideas, ${m.actions} actions, ${m.bait} bait, ${m.answers} answers; ${nodes} states searched in ${((Date.now() - started) / 1000).toFixed(1)} s`);
}

if (failures.length) { for (const line of failures) console.log(`FAILED CHECK: ${line}`); console.log(`FAILED: ${failures.length} of ${checks} puzzle checks.`); process.exit(1); }
console.log(`All ${checks} puzzle checks passed (${list.length} puzzles).`);
