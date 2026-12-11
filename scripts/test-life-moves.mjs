// Checks of shared/life-moves.mjs (the life options of the battlefield menu). Run: node scripts/test-life-moves.mjs
import { lifeChanges, lifeText, lifeMenuItems, needsX, NOTATION_FROM } from '../shared/life-moves.mjs';
import { MAX_LIFE } from '../shared/zones.mjs';

let checks = 0;
const fail = (label, detail) => { console.log(`FAILED CHECK: ${label}: ${detail}`); process.exit(1); };
const same = (label, got, want) => { checks++; if (JSON.stringify(got) !== JSON.stringify(want)) fail(label, `expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`); };

const lives = { me: 40, a: 30, b: 20 };
const at = (id, x = 0) => lifeChanges(id, { me: 'me', lives, opponents: ['a', 'b'], x });
same('Gain X', at('life:gain', 5), { me: 45 });
same('Lose X', at('life:lose', 5), { me: 35 });
same('Double my life', at('life:double'), { me: 80 });
same('Half my life, an odd total rounded up and down', [lifeChanges('life:half-up', { me: 'me', lives: { me: 7 } }), lifeChanges('life:half-down', { me: 'me', lives: { me: 7 } })], [{ me: 4 }, { me: 3 }]);
same('Everyone lose X includes me', at('life:everyone', 3), { me: 37, a: 27, b: 17 });
same('Opponents lose X leaves me alone', at('life:opponents', 3), { a: 27, b: 17 });
same('Drain X: they lose X, I gain X', at('life:drain', 2), { a: 28, b: 18, me: 42 });
same('Exsanguinate X: I gain all they lost', at('life:exsanguinate', 2), { a: 28, b: 18, me: 44 });
same('Exchange life swaps the two totals', at('life:exchange:b'), { me: 20, b: 40 });
same('Exchange with myself or an unknown player does nothing', [at('life:exchange:me'), at('life:exchange:zz')], [null, null]);
same('a line that needs X refuses a missing or bad X', [at('life:gain', 0), at('life:drain', 1.5), at('life:lose', -2)], [null, null, null]);
same('life stops at the limit', lifeChanges('life:double', { me: 'me', lives: { me: MAX_LIFE - 1 } }), { me: MAX_LIFE });
same('life can go below 0', at('life:lose', 50), { me: -10 });
same('the number shows plainly below 1e15', [lifeText(40), lifeText(-3), lifeText(NOTATION_FROM - 1)], ['40', '-3', '999999999999999']);
same('from 1e15 it shows in notation', [lifeText(1e15), lifeText(1.5e15), lifeText(-2.25e15), lifeText(MAX_LIFE)], ['1e15', '1.5e15', '-2.25e15', '9e15']);
same('the solo table has only my own lines', lifeMenuItems()[0].items.map((i) => i.id), ['life:gain', 'life:lose', 'life:double', 'life:half-up', 'life:half-down']);
// (log entry 526: a line in the Life submenu can't open a list, so every line does something itself)
same('no Life line has a list of its own', lifeMenuItems({ live: true, players: [{ uid: 'a', name: 'Alice' }] })[0].items.some((i) => i.items), false);
same('the live table has a line per other player for Exchange', lifeMenuItems({ live: true, players: [{ uid: 'a', name: 'Alice' }] })[0].items.filter((i) => i.id.startsWith('life:exchange')).map(({ id, label, tip }) => ({ id, label, tip })), [{ id: 'life:exchange:a', label: 'Exchange life with Alice', tip: 'Swap life totals with Alice.' }]);
same('every line says what it does, and the box asks a question', lifeMenuItems({ live: true })[0].items.filter((i) => i.ask).map((i) => [Boolean(i.tip), i.ask.title.endsWith('?')]).every(([tip, question]) => tip && question), true);
same('which lines ask for X', ['life:gain', 'life:double', 'life:exsanguinate', 'life:half-up'].map(needsX), [true, false, true, false]);
console.log(`All ${checks} life move checks passed.`);
