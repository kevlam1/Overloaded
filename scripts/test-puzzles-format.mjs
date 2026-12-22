// Unit tests of the puzzle format and the star rules (shared/puzzles/format.mjs). Run: node scripts/test-puzzles-format.mjs (or npm run test:puzzles)
import { STAR_RULES, measure, puzzleProblems, goalOf } from '../shared/puzzles/format.mjs';
import { PUZZLES } from '../shared/puzzles/index.mjs';
import { lessonById } from '../shared/tutorial/lessons/index.mjs';

let checks = 0;
const failures = [];
const same = (label, got, want) => { checks++; if (JSON.stringify(got) !== JSON.stringify(want)) failures.push(`${label}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`); };
const ok = (label, pass, detail = '') => { checks++; if (!pass) failures.push(`${label}${detail ? ` (${detail})` : ''}`); };

// The "Win this turn" lesson, as a 1-star puzzle: about as hard as a 1-star puzzle should be
const lesson = lessonById('combat-win-this-turn');
const one = { ...lesson, stars: 1, pod: 2, ideas: ['Haste attacks at once'], answers: [], bait: [] };
same('the "Win this turn" lesson as a 1-star puzzle has nothing wrong', puzzleProblems(one), []);
same('its measure: one idea, 6 actions (tapping lands, Next and passing do not count), no bait, no answers', measure(one), { ideas: 1, actions: 6, bait: 0, answers: 0 });

// the stars
ok('1 and 2 stars have no bait cards', STAR_RULES[1].bait[1] === 0 && STAR_RULES[2].bait[1] === 0);
ok('from 3 stars on, each star asks for more bait than the one below', [3, 4, 5].every((n) => STAR_RULES[n].bait[0] > STAR_RULES[n - 1].bait[0]));
ok('each star asks for at least the actions of the one below', [2, 3, 4, 5].every((n) => STAR_RULES[n].actions[0] >= STAR_RULES[n - 1].actions[0]));
ok('1 and 2 stars have no answers from the opponent; 3 stars and up have some', [1, 2].every((n) => STAR_RULES[n].answers[1] === 0) && [3, 4, 5].every((n) => STAR_RULES[n].answers[0] >= 1));

// what a puzzle must not be
const growth = one.setup.you.hand.find((card) => card.ref === 'growth').ref;
const withBait = { ...one, bait: [{ ref: growth, why: 'Looks like the finisher.', line: [{ kind: 'cast', ref: growth }] }] };
ok('a 1-star puzzle with a bait card is refused', puzzleProblems(withBait).some((line) => /bait/.test(line)), puzzleProblems(withBait).join(' | '));
ok('a 3-star puzzle with no bait and no answers is refused', puzzleProblems({ ...one, stars: 3 }).some((line) => /bait cards/.test(line)) && puzzleProblems({ ...one, stars: 3 }).some((line) => /answers/.test(line)));
ok('bait must be one of your cards', puzzleProblems({ ...withBait, stars: 3, bait: [{ ...withBait.bait[0], ref: 'nobody' }] }).some((line) => /ref must be one of your cards/.test(line)));
ok('a pod of 4 needs three opponents in its setup', puzzleProblems({ ...one, pod: 4 }).some((line) => /pod: 4 players, the setup seats 2/.test(line)));
ok('an id must be lowercase words joined by -', puzzleProblems({ ...one, id: 'Win This' }).some((line) => /^id:/.test(line)));
ok('stars must be 1 to 6 (6 is Master, Kevin 2026-12-21): 7 and 0 are refused', [7, 0].every((stars) => puzzleProblems({ ...one, stars }).some((line) => /^stars:/.test(line))) && !puzzleProblems({ ...one, stars: 6 }).some((line) => /^stars:/.test(line)));
ok('Master (6 stars) asks for more than 5 stars of ideas, bait and answers, but no more moves', STAR_RULES[6].ideas[0] > STAR_RULES[5].ideas[0] && STAR_RULES[6].bait[0] > STAR_RULES[5].bait[0] && STAR_RULES[6].answers[0] > STAR_RULES[5].answers[0] && STAR_RULES[6].actions[0] === STAR_RULES[5].actions[0]);
ok('a puzzle needs a goal and a way to fail', ['goal', 'fail'].every((key) => puzzleProblems({ ...one, [key]: undefined }).some((line) => line.startsWith(`${key}:`))));
ok('a puzzle is a drill', puzzleProblems({ ...one, kind: 'locked' }).some((line) => /^kind:/.test(line)));
ok('a mana creature tapped counts as an action, a land does not', measure({ ...one, setup: { you: { battlefield: [{ ref: 'elves', name: 'Llanowar Elves' }, { ref: 'f', name: 'Forest' }] } }, solution: [{ kind: 'tap', ref: 'elves' }, { kind: 'tap', ref: 'f' }] }).actions === 1);

// what each puzzle asks (Kevin, 2026-12-21: "the goal of each puzzle should be clear. whether its to win that round or survive the round")
same('a puzzle in your turn is to win it: Take them from 8 to 0.', goalOf(one), { kind: 'win', words: 'Win this turn', aim: 'Take them from 8 to 0.' });
same('a board set in their turn is to survive it', goalOf({ ...one, setup: { ...one.setup, active: 'opp', you: { ...one.setup.you, life: 3 } } }), { kind: 'survive', words: 'Survive their attack', aim: 'They attack. You have 3 life.' });
same('poison counts to 10', goalOf({ ...one, setup: { ...one.setup, opp: { ...one.setup.opp, poison: 4 } } }).aim, 'Take them from 4 to 10 poison.');
same('at a table of four, only the players in lethal: Take out Cy this turn', goalOf({ ...one, pod: 4, lethal: ['opp3'], setup: { ...one.setup, opp2: { name: 'Bo' }, opp3: { name: 'Cy', life: 8 } } }), { kind: 'out', words: 'Take out Cy this turn', aim: 'Take Cy from 8 to 0.' });
same('your own life is in the aim when it is not 20', goalOf({ ...one, setup: { ...one.setup, you: { ...one.setup.you, life: 1 } } }).aim, 'Take them from 8 to 0. You have 1 life.');
ok('an aim that doesn’t match the board is refused', puzzleProblems({ ...one, aim: 'Take them from 9 to 0.' }).some((line) => /^aim: "Take them from 8 to 0\."/.test(line)));
ok('every puzzle’s aim says what goalOf says', PUZZLES.every((puzzle) => puzzle.aim === goalOf(puzzle).aim), PUZZLES.filter((puzzle) => puzzle.aim !== goalOf(puzzle).aim).map((puzzle) => puzzle.id).join(', '));
ok('the puzzles have both goals: to win and to survive', ['win', 'survive'].every((kind) => PUZZLES.some((puzzle) => goalOf(puzzle).kind === kind)));

if (failures.length) { for (const line of failures) console.log(`FAILED CHECK: ${line}`); console.log(`FAILED: ${failures.length} of ${checks} puzzle format checks.`); process.exit(1); }
console.log(`All ${checks} puzzle format checks passed.`);
