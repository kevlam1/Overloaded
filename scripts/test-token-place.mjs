// Tokens and copies made where the menu was opened, and the one-sided power and toughness counters (2026-12-04 feedback). shared/zones.mjs, shared/counter-catalog.mjs.
import { makeGame, seededRandom, createToken, copyAsToken, moveCard, netChange } from '../shared/zones.mjs';
import { makeLookup } from '../shared/card-lookup.mjs';
import { counterLabel } from '../shared/counter-catalog.mjs';

let checks = 0;
const same = (label, got, want) => { checks += 1; if (JSON.stringify(got) !== JSON.stringify(want)) { console.log('FAILED CHECK:', label, JSON.stringify(got), 'expected', JSON.stringify(want)); process.exit(1); } };

const BEAR = '00000000-0000-4000-8000-000000000002';
const lookup = makeLookup([{ n: 'Grizzly Bears', t: 'Creature — Bear', m: '{1}{G}', k: [], i: BEAR, pt: '2/2' }]);
const game = makeGame({ cards: [{ i: BEAR, n: 'Grizzly Bears', qty: 10, section: 'main' }], commander: [] }, lookup, { random: seededRandom(5) });
const spec = { n: 'Soldier', tt: 'Token Creature — Soldier', i: BEAR, pt: '1/1' };
const at = (g, uid) => { const card = g.zones.battlefield.find((c) => c.uid === uid); return card ? [card.px, card.py] : null; };

const made = createToken(game, spec, { near: { col: 40, row: 20 } });
same('a token made with a cell goes to that cell', at(made.game, made.uid), [40, 20]);
const second = createToken(made.game, spec, { near: { col: 41, row: 21 } });
same('a second one let go next to it joins its pile', at(second.game, second.uid), [40, 20]);
same('without a cell a token goes where it always did', at(createToken(game, spec).game, createToken(game, spec).uid) !== null, true);

const bear = game.zones.hand[0].uid;
const played = moveCard(game, bear, 'battlefield', { cell: { col: 10, row: 30 } });
const copy = copyAsToken(played, bear, { printed: '2/2', near: { col: 10, row: 20 } });
same('a copy made with a cell goes there, above the card it copies', at(copy.game, copy.uid), [10, 20]);

same('the one-sided counters are named +1/+0, +0/+1, -1/-0 and -0/-1', ['p10', 'p01', 'm10', 'm01'].map(counterLabel), ['+1/+0', '+0/+1', '-1/-0', '-0/-1']);
same('they change power and toughness on one side only, with +1/+1', netChange({ ct: { p: 1, p10: 2, p01: 1, m10: 1, m01: 3 } }), { power: 2, toughness: -1 });

console.log(`All ${checks} token place checks passed.`);
