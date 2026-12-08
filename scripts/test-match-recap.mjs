// Tests for shared/match-recap.mjs: when the game is over and who won, and what the end-of-game recap gathers and shows.
import { gameOverState, newRecap, noteRecap, endRecap, reopenRecap, recapView, readRecap, RECAP_KEY, MAX_POINTS, lifeByTurn, gameOverWords } from '../shared/match-recap.mjs';

let checks = 0;
const same = (label, actual, expected) => {
  checks++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) { console.log(`FAILED CHECK: ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); process.exit(1); }
};

// ---- game over ----
const meta = { status: 'playing', match: 3 };
const table = (extra = {}) => ({ a: { seat: '1', name: 'Alice' }, b: { seat: '2', name: 'Bob' }, c: { seat: '3', name: 'Cy' }, ...extra });
same('three players in: not over', gameOverState(table(), meta), { over: false, winner: null });
same('one conceded, two still in: not over', gameOverState(table({ c: { seat: '3', conceded: 3 } }), meta), { over: false, winner: null });
same('one conceded and one marked dead: over, the last one wins', gameOverState(table({ b: { seat: '2', dead: 3 }, c: { seat: '3', conceded: 3 } }), meta), { over: true, winner: 'a' });
same('a concede from an earlier match does not count', gameOverState(table({ b: { seat: '2', conceded: 2 }, c: { seat: '3', dead: 1 } }), meta), { over: false, winner: null });
same('everyone out: over, with no winner', gameOverState({ a: { seat: '1', conceded: 3 }, b: { seat: '2', dead: 3 } }, meta), { over: true, winner: null });
same('in the lobby: never over', gameOverState(table({ b: { seat: '2', dead: 3 }, c: { seat: '3', dead: 3 } }), { status: 'lobby', match: 3 }), { over: false, winner: null });
same('a table of one: never over', gameOverState({ a: { seat: '1' } }, meta), { over: false, winner: null });
same('someone with no seat does not count', gameOverState({ a: { seat: '1' }, b: { seat: '2', dead: 3 }, x: { name: 'Watcher' } }, meta), { over: true, winner: 'a' });

// ---- gathering ----
let recap = newRecap(3, 1000);
const look = (turn, alice, bob) => ({ turn, players: [{ uid: 'a', name: 'Alice', ...alice }, { uid: 'b', name: 'Bob', ...bob }] });
recap = noteRecap(recap, look(1, { life: 40, battlefield: [], cd: 0 }, { life: 40, battlefield: [], cd: 0 }));
recap = noteRecap(recap, look(1, { life: 40, battlefield: ['c1'] }, { life: 40, battlefield: [] }));
recap = noteRecap(recap, look(2, { life: 40, battlefield: ['c1', 'c2'] }, { life: 33, battlefield: ['c1'] }));
recap = noteRecap(recap, look(3, { life: 38, battlefield: ['c2'] }, { life: 34, battlefield: ['c1', 'c5'], cd: 6 }));
recap = noteRecap(recap, look(4, { life: 38, battlefield: ['c2', 'c1'] }, { life: 21, battlefield: [], out: 'conceded' }));
same('the life changes are kept with their turn, the first total too', recap.players.b.life, [[1, 40], [2, 33], [3, 34], [4, 21]]);
same('the same total twice is kept once', recap.players.a.life, [[1, 40], [3, 38]]);
same('the biggest single loss and its turn', recap.players.b.hit, { amount: 13, turn: 4 });
same('the lowest total', [recap.players.a.low, recap.players.b.low], [38, 21]);
same('cards put onto the battlefield (one that left and came back counts again)', [recap.players.a.played, recap.players.b.played], [3, 2]);
same('commander damage taken: the last total seen, 0 when none', [recap.players.a.cd, recap.players.b.cd], [0, 6]);
same('who conceded, and on which turn', recap.players.b.out, { how: 'conceded', turn: 4 });
same('the most turns seen', recap.turns, 4);
same('a damaged look changes nothing', noteRecap(recap, null), recap);

// ---- the end ----
const ended = endRecap(recap, 1000 + 25 * 60000, 'a');
same('ended: the time and the winner', [ended.endedAt, ended.winner], [1000 + 25 * 60000, 'a']);
same('once ended, nothing more is noted', noteRecap(ended, look(5, { life: 1 }, { life: 1 })), ended);
same('ending twice keeps the first end', endRecap(ended, 999999, 'b').winner, 'a');
same('reopened (a player was unmarked): noting goes on', noteRecap(reopenRecap(ended), look(5, { life: 30 }, {})).players.a.life.at(-1), [5, 30]);
same('the life list is capped at the newest', (() => { let r = newRecap(1, 0); for (let i = 0; i < MAX_POINTS + 20; i++) r = noteRecap(r, { turn: 1, players: [{ uid: 'a', life: i }] }); return [r.players.a.life.length, r.players.a.life.at(-1)[1]]; })(), [MAX_POINTS, MAX_POINTS + 19]);

// ---- the card ----
const view = recapView(ended, ['a', 'b']);
same('the card: winner, turns and minutes', [view.winner, view.turns, view.minutes], ['a', 4, 25]);
same('the card: a row per player in seat order', view.rows.map((row) => [row.name, row.life, row.hit?.amount ?? null, row.cd, row.played, row.out?.how ?? null]), [['Alice', 38, 2, 0, 3, null], ['Bob', 21, 13, 6, 2, 'conceded']]);
same('the chart: turns, the life range (the lowest to the highest seen), a line per player', [view.chart.maxTurn, view.chart.minLife, view.chart.maxLife, view.chart.lines.length], [4, 21, 40, 2]);
same('a total below 0 lowers the chart', recapView(noteRecap(newRecap(1, 0), { turn: 1, players: [{ uid: 'a', life: -4 }] })).chart.minLife, -4);
same('a match not ended yet runs to now', recapView(recap, [], 1000 + 10 * 60000).minutes, 10);
same('no recap: no card', recapView(null), null);

// ---- kept in the tab ----
same('the key', RECAP_KEY('ABCD', 3), 'overloaded.recap.ABCD.3');
same('written and read back', readRecap(JSON.stringify(ended)), ended);
same('damaged text: null', [readRecap('{nope'), readRecap(null), readRecap('{"v":2,"players":{},"startedAt":1}'), readRecap('{"v":1,"players":null,"startedAt":1}')], [null, null, null, null]);

// ---- life at the end of each turn (the small charts) ----
same('carried forward, null before the first change', lifeByTurn([[2, 40], [2, 37], [4, 30]], 5), [null, 37, 37, 30, 30]);
same('the last change of a turn wins', lifeByTurn([[1, 20], [1, 15], [1, 18]], 1), [18]);
same('no changes: all null', lifeByTurn([], 3), [null, null, null]);

// ---- the banner words ----
same('not over: no banner', gameOverWords({ over: false, winner: null }), null);
same('I won', gameOverWords({ over: true, winner: 'a' }, { a: 'Alice' }, 'a').title, 'You win!');
same('someone else won, said to a player', gameOverWords({ over: true, winner: 'b' }, { b: 'Bob' }, 'a'), { title: 'Bob wins', line: 'The host ends the match.' });
same('said to the host', gameOverWords({ over: true, winner: 'b' }, { b: 'Bob' }, 'a', true).line, 'End the match to go back to the lobby.');
same('nobody left', gameOverWords({ over: true, winner: null }, {}, 'a').title, 'Nobody is left');
same('a winner with no name', gameOverWords({ over: true, winner: 'z' }, {}, 'a').title, 'A player wins');

// ---- colors ----
const tinted = noteRecap(newRecap(1, 0), { turn: 1, players: [{ uid: 'a', name: 'Alice', color: '#d9b45f', life: 20 }, { uid: 'b', name: 'Bob', color: 'red; background: url(x)', life: 20 }] });
same('a color is kept; anything that is not #rrggbb is not', [tinted.players.a.color, tinted.players.b.color], ['#d9b45f', null]);
same('a later look with no color keeps the one kept', noteRecap(tinted, { turn: 2, players: [{ uid: 'a', life: 18 }] }).players.a.color, '#d9b45f');
same('the card rows carry the color and the per-turn life', recapView(noteRecap(tinted, { turn: 3, players: [{ uid: 'a', life: 18 }] }), ['a', 'b'], 0).rows.map((r) => [r.color, r.byTurn]), [['#d9b45f', [20, 20, 18]], [null, [20, 20, 20]]]);

console.log(`All ${checks} match recap checks passed.`);
