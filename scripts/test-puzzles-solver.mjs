// Unit tests of the puzzle solver (shared/puzzles/solver.mjs), on the "Win this turn" lesson made a puzzle. Run: node scripts/test-puzzles-solver.mjs
// (or npm run test:puzzles). Takes some seconds: each check searches the turn.
import { start } from '../shared/tutorial/runner.mjs';
import { lessonById } from '../shared/tutorial/lessons/index.mjs';
import { withReactions } from '../shared/puzzles/reactions.mjs';
import { certify, movesOf, search, waysToDo, damageBound, manaValue } from '../shared/puzzles/solver.mjs';
import { act } from '../shared/tutorial/runner.mjs';
import { PUZZLES } from '../shared/puzzles/index.mjs';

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

// a win only through a move the solver never tries (Shock at yourself): nothing to find shortcuts or bait wins in, so it must be reported
const selfShock = certify(make({ goal: (state) => state.you.life <= 18, solution: [{ kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'shock', target: 'you' }, { kind: 'pass' }] }));
ok('a solution the search never finds (Shock yourself to 18) is reported, not passed as an empty certificate', has(selfShock, /the search finds no win/), selfShock.problems.join(' | '));
const short = certify(make({ solution: base.solution.slice(0, 4) }));
ok('a solution that does not win is reported', has(short, /the solution does not win/), short.problems.join(' | '));
const tiny = certify(make(), { budget: 50 });
ok('a search over its budget says the puzzle is too big to search', has(tiny, /too big to search/), tiny.problems.join(' | '));

// the opponents answer in the search too: a Counterspell waiting for your first creature leaves no win at all
const guarded = make({ reactions: [{ when: { kind: 'cast', type: 'Creature' }, do: [{ kind: 'tap', ref: 'island-1' }, { kind: 'tap', ref: 'island-2' }, { kind: 'cast', ref: 'counter', target: '$spell' }] }] },
  { life: 8, battlefield: [{ ref: 'island-1', name: 'Island' }, { ref: 'island-2', name: 'Island' }], hand: [{ ref: 'counter', name: 'Counterspell' }] });
const nowin = search(start(guarded), guarded, { depth: base.solution.length + 6 });
ok('with their Counterspell waiting for a creature, the solver finds no win (it plays their answer)', nowin.line === null && !nowin.tooBig, JSON.stringify(nowin.line));

// lands are not moves of their own: they pay for a spell, each smallest way once (two Mountains are the same)
const lands = withReactions({ ...base, setup: { ...base.setup, you: { battlefield: [{ ref: 'm1', name: 'Mountain' }, { ref: 'm2', name: 'Mountain' }, { ref: 'f', name: 'Forest' }], hand: [{ ref: 'shock', name: 'Shock' }, { ref: 'hammer', name: 'Volcanic Hammer' }] } } }); // (not make(): it keeps the base board)
const landStart = start(lands);
ok('no land tap is a move of its own', !movesOf(landStart, lands).some((move) => move.kind === 'tap'), JSON.stringify(movesOf(landStart, lands)));
const ways = (move) => waysToDo(landStart, move, lands).map((way) => way.line.filter((each) => each.kind === 'tap').map((each) => each.ref).join('+'));
ok('Shock ({R}) is paid one way: a Mountain', JSON.stringify(ways({ kind: 'cast', ref: 'shock', target: 'opp' })) === JSON.stringify(['m1']), JSON.stringify(ways({ kind: 'cast', ref: 'shock', target: 'opp' })));
ok('Volcanic Hammer ({1}{R}) two ways: two Mountains, or a Mountain and the Forest', JSON.stringify(ways({ kind: 'cast', ref: 'hammer', target: 'opp' }).sort()) === JSON.stringify(['m1+f', 'm1+m2']), JSON.stringify(ways({ kind: 'cast', ref: 'hammer', target: 'opp' })));

// the damage count (lethal): never below what a winning line still deals, so it never cuts a win
const low = [];
for (const puzzle of PUZZLES.filter((each) => each.lethal?.length)) {
  let state = start(puzzle);
  for (const move of [null, ...puzzle.solution]) {
    if (move) state = act(state, move, puzzle);
    const need = puzzle.lethal.reduce((sum, who) => sum + Math.max(0, state[who].life), 0);
    const bound = damageBound(state);
    if (bound !== null && bound < need) low.push(`${puzzle.id} after ${JSON.stringify(move)}: ${bound} < ${need}`);
  }
}
ok('at every step of every puzzle\'s solution, the damage count is at least their life', low.length === 0 && PUZZLES.some((each) => each.lethal), low.slice(0, 3).join(' | '));
const sevenLethal = certify(make({ lethal: ['opp'] }, { life: 7 }));
ok('with the damage count on, the solver still finds the 7-life shortcut (without the Goblin)', has(sevenLethal, /a shortcut without cast goblin/), sevenLethal.problems.join(' | ').slice(0, 300));
const spent = start(withReactions({ ...base, setup: { ...base.setup, step: 'main2', you: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }] } } }));
ok('after combat with nothing in hand, the damage count is 0', damageBound(spent) === 0, String(damageBound(spent)));
const twin = start(withReactions({ ...base, setup: { ...base.setup, you: { hand: [{ ref: 'twin', name: 'Twincast' }] } } }));
ok('a card the count doesn\'t know (Twincast copies a spell) turns it off', damageBound(twin) === null, String(damageBound(twin)));

ok('a cost\'s mana: {1}{R} is 2, {R/G}{R/G}{R/G} is 3, {G/P} and {T} are 0', [manaValue('{1}{R}'), manaValue('{R/G}{R/G}{R/G}'), manaValue('{G/P}'), manaValue('{T}')].join() === '2,3,0,0');
const broke = (tapped) => start(withReactions({ ...base, setup: { ...base.setup, step: 'main2', you: { battlefield: [{ ref: 'm1', name: 'Mountain', tapped }], hand: [{ ref: 'bolt', name: 'Lightning Bolt' }, { ref: 'shock', name: 'Shock' }] } } }));
ok('with one Mountain, Bolt and Shock count 3 (one of them); with it tapped, 0', damageBound(broke(false)) === 3 && damageBound(broke(true)) === 0, `${damageBound(broke(false))}, ${damageBound(broke(true))}`);

const halfway = certify({ ...make({}, { life: 7 }), bait: [{ ref: 'bears', line: [{ kind: 'next' }, { kind: 'next' }, { kind: 'attack', ref: 'bears' }] }] });
ok('a bait line that stops while attackers are declared is refused', has(halfway, /stops while attackers are declared/), halfway.problems.join(' | ').slice(0, 200));

// the damage count, sampled: along random legal lines (a fixed seed), wherever it says no win is left, a search without it finds none either
let seed = 12345;
const random = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 4294967296; };
const cutWins = [];
let cutsChecked = 0;
for (const puzzle of PUZZLES.filter((each) => each.lethal?.length)) {
  const plain = { ...puzzle, lethal: undefined };
  for (let walk = 0; walk < 12; walk++) {
    let state = start(puzzle);
    for (let step = 0; step < 40 && !state.done && !state.failed && !state.lost; step++) {
      const need = puzzle.lethal.reduce((sum, who) => sum + Math.max(0, state[who].life), 0);
      const bound = damageBound(state);
      if (bound !== null && bound < need) {
        const found = search(state, plain, { budget: 20000 });
        if (!found.tooBig) { cutsChecked++; if (found.line) cutWins.push(`${puzzle.id}: count ${bound} < ${need}, but ${JSON.stringify(found.line).slice(0, 160)}`); }
        break;
      }
      const ways = movesOf(state, puzzle).flatMap((move) => waysToDo(state, move, puzzle));
      if (!ways.length) break;
      state = ways[Math.floor(random() * ways.length)].state;
    }
  }
}
console.log(`      the damage count was checked at ${cutsChecked} cut places along random lines`);
ok('along random lines, every place the damage count cuts has no win (a search without it agrees)', cutWins.length === 0 && cutsChecked >= 10, `${cutsChecked} cuts checked; ${cutWins.slice(0, 2).join(' | ')}`);

if (failures.length) { for (const line of failures) console.log(`FAILED CHECK: ${line}`); console.log(`FAILED: ${failures.length} of ${checks} puzzle solver checks.`); process.exit(1); }
console.log(`All ${checks} puzzle solver checks passed.`);
