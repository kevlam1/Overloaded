// Tests for shared/life-fx.mjs (what a changed life total shows) and the watcher in shared/life-moves.mjs `showLife` that tells the page about the change.
import { lifeChange, rollValue, BIG_LOSS } from '../shared/life-fx.mjs';
import { showLife, watchLifeShown, forgetLifeShown } from '../shared/life-moves.mjs';

let checks = 0;
const same = (label, actual, expected) => {
  checks++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) { console.log(`FAILED CHECK: ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); process.exit(1); }
};
const MINUS = String.fromCharCode(0x2212);

same('a gain', lifeChange(20, 23), { kind: 'gain', amount: 3, big: false, text: '+3' });
same('a small loss', lifeChange(20, 16), { kind: 'loss', amount: 4, big: false, text: `${MINUS}4` });
same(`a loss of ${BIG_LOSS} is a big hit`, lifeChange(20, 15).big, true);
same('a gain of 10 is never a big hit', lifeChange(20, 30).big, false);
same('below zero', lifeChange(2, -5), { kind: 'loss', amount: 7, big: true, text: `${MINUS}7` });
same('the same total: no change', lifeChange(20, 20), null);
same('no number: no change', [lifeChange(undefined, 20), lifeChange(20, NaN), lifeChange(null, 3)], [null, null, null]);
same('a huge change is written in notation', lifeChange(0, 2e15).text, '+2e15');

same('the roll starts at the old total', rollValue(20, 13, 0), 20);
same('and ends exactly at the new one', rollValue(20, 13, 1), 13);
same('a huge change ends exactly too', rollValue(40, 123456789012, 1), 123456789012);
same('part way: a whole number between the two', (() => { const v = rollValue(20, 13, 0.5); return Number.isInteger(v) && v < 20 && v > 13; })(), true);
same('quick at first: past halfway at 30%', rollValue(0, 100, 0.3) > 50, true);
same('it never goes past the new total', [0.1, 0.5, 0.9, 0.99].every((t) => rollValue(40, 30, t) >= 30), true);
same('a progress out of range is kept in range', [rollValue(5, 9, -1), rollValue(5, 9, 7), rollValue(5, 9, NaN)], [5, 9, 9]);

// the watcher: a stand-in for an element (the text, data-exact, the tip)
const fake = () => ({ textContent: '', dataset: {}, title: '', removeAttribute() { this.title = ''; } });
const seen = [];
watchLifeShown((element, before, after) => seen.push([element.id, before, after]));
const a = Object.assign(fake(), { id: 'a' });
showLife(a, 40);
same('the first total written is not a change', seen, []);
showLife(a, 40);
same('the same total again is not a change', seen, []);
showLife(a, 33);
same('a new total is: the element, the old total and the new one', seen, [['a', 40, 33]]);
same('the text is the new total when the watcher hears of it', a.textContent, '33');
const b = Object.assign(fake(), { id: 'b' });
showLife(b, 20);
showLife(b, 24);
same('each element on its own', seen.at(-1), ['b', 20, 24]);
forgetLifeShown(a);
showLife(a, 40);
same('a forgotten total: the next one is not a change (a new game)', seen.length, 2);
showLife(a, 1e16);
same('a total in notation is still heard as a number', seen.at(-1), ['a', 40, 1e16]);
watchLifeShown(null);
showLife(a, 5);
same('with no watcher nothing is called', seen.length, 3);

console.log(`All ${checks} life effect checks passed.`);
