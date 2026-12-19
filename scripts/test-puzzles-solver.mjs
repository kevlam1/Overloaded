// Unit tests of the puzzle solver (shared/puzzles/solver.mjs), on the "Win this turn" lesson made a puzzle. Run: node scripts/test-puzzles-solver.mjs
// (or npm run test:puzzles). Takes some seconds: each check searches the turn.
import { start } from '../shared/tutorial/runner.mjs';
import { lessonById } from '../shared/tutorial/lessons/index.mjs';
import { withReactions } from '../shared/puzzles/reactions.mjs';
import { certify, movesOf, search } from '../shared/puzzles/solver.mjs';

let checks = 0;
const failures = [];
const ok = (label, pass, detail = '') => { checks++; if (!pass) failures.push(`${label}${detail ? ` (${detail})` : ''}`); };
const lesson = lessonById('combat-win-this-turn');
const base = { ...lesson, stars: 1, pod: 2, ideas: ['Haste attacks at once'], answers: [], bait: [] };
const make = (extra = {}, opp = null) => withReactions({ ...base, ...extra, setup: { ...base.setup, ...(opp ? { opp } : {}) } });
const has = (result, pattern) => result.problems.some((line) => pattern.test(line));

const exact = certify(make());
ok('"Win this turn" (8 life) certifies: its solution wins and every key action is needed', exact.problems.length === 0, exact.problems.join(' | '));
const seven = certify(make({}, { life: 7 }));
ok('at 7 life the solver finds a shortcut: winning without the Goblin', has(seven, /a shortcut without cast goblin/), seven.problems.join(' | ').slice(0, 300));

const shockBears = [{ kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'shock', target: 'bears' }, { kind: 'pass' }];
const baited = certify(make({ bait: [{ ref: 'shock', why: 'Clear the way.', line: shockBears }] }));
ok('a bait line after which no win is left (Shock your own Bears) is accepted', baited.problems.length === 0, baited.problems.join(' | '));
const notBait = certify(make({ bait: [{ ref: 'mountain-2', why: 'A land.', line: [{ kind: 'play', ref: 'mountain-2' }] }] }));
ok('a "bait" after which a win is still there is reported', has(notBait, /bait 1: still wins after it/), notBait.problems.join(' | '));
const refusedBait = certify(make({ bait: [{ ref: 'growth', why: 'Pump it.', line: [{ kind: 'cast', ref: 'growth', target: 'bears' }] }] }));
ok('a bait line the game refuses (no mana) is reported', has(refusedBait, /bait 1: its line is refused/), refusedBait.problems.join(' | '));

const short = certify(make({ solution: base.solution.slice(0, 4) }));
ok('a solution that does not win is reported', has(short, /the solution does not win/), short.problems.join(' | '));
const tiny = certify(make(), { budget: 50 });
ok('a search over its budget says the puzzle is too big to search', has(tiny, /too big to search/), tiny.problems.join(' | '));

// the opponents answer in the search too: a Counterspell waiting for your first creature leaves no win at all
const guarded = make({ reactions: [{ when: { kind: 'cast', type: 'Creature' }, do: [{ kind: 'tap', ref: 'island-1' }, { kind: 'tap', ref: 'island-2' }, { kind: 'cast', ref: 'counter', target: '$spell' }] }] },
  { life: 8, battlefield: [{ ref: 'island-1', name: 'Island' }, { ref: 'island-2', name: 'Island' }], hand: [{ ref: 'counter', name: 'Counterspell' }] });
const nowin = search(start(guarded), guarded, { depth: base.solution.length + 6 });
ok('with their Counterspell waiting for a creature, the solver finds no win (it plays their answer)', nowin.line === null && !nowin.tooBig, JSON.stringify(nowin.line));

// two untapped Mountains are one move
const lands = movesOf(start(make({ setup: { ...base.setup, you: { battlefield: [{ ref: 'm1', name: 'Mountain' }, { ref: 'm2', name: 'Mountain' }, { ref: 'f', name: 'Forest' }] } } })), base);
ok('two untapped lands with the same name are one move (the Forest is another)', lands.filter((move) => move.kind === 'tap').length === 2, JSON.stringify(lands));

if (failures.length) { for (const line of failures) console.log(`FAILED CHECK: ${line}`); console.log(`FAILED: ${failures.length} of ${checks} puzzle solver checks.`); process.exit(1); }
console.log(`All ${checks} puzzle solver checks passed.`);
