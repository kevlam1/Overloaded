// A planeswalker's loyalty (2026-12-03 feedback): the card list's lo is copied onto the game card, and the card comes onto the battlefield with that many loyalty counters.
// shared/zones.mjs, shared/card-lookup.mjs, shared/game-sync.mjs. One check per behavior.
import { makeGame, seededRandom, checkGame, moveCard, changeCounter } from '../shared/zones.mjs';
import { makeLookup } from '../shared/card-lookup.mjs';
import { splitGame, joinGame } from '../shared/game-sync.mjs';

let checks = 0;
const same = (label, got, want) => { checks += 1; if (JSON.stringify(got) !== JSON.stringify(want)) { console.log('FAILED CHECK:', label, JSON.stringify(got), 'expected', JSON.stringify(want)); process.exit(1); } };

const JACE = '00000000-0000-4000-8000-000000000003';
const ISLAND = '00000000-0000-4000-8000-000000000004';
const lookup = makeLookup([
  { n: 'Jace, the Mind Sculptor', t: 'Legendary Planeswalker — Jace', m: '{2}{U}{U}', k: [], i: JACE, lo: 3 },
  { n: 'Island', t: 'Basic Land — Island', m: '', k: [], i: ISLAND },
]);
const game = makeGame({ cards: [{ i: JACE, n: 'Jace, the Mind Sculptor', qty: 20, section: 'main' }, { i: ISLAND, n: 'Island', qty: 20, section: 'main' }], commander: [] }, lookup, { random: seededRandom(4) });
const jace = game.zones.hand.find((card) => card.lo === 3);
const onField = (g) => g.zones.battlefield.find((card) => card.uid === jace.uid);

same('the game card has the printed loyalty, and the Island has none', [jace?.lo, game.zones.hand.find((card) => card.n === 'Island')?.lo], [3, undefined]);
const played = moveCard(game, jace.uid, 'battlefield');
same('played, it has that many loyalty counters, and the game is sound', [onField(played).ct, checkGame(played)], [{ l: 3 }, []]);
same('played face down, it has none', onField(moveCard(game, jace.uid, 'battlefield', { faceDown: true })).ct, undefined);
const back = moveCard(moveCard(changeCounter(played, jace.uid, 'l', 2), jace.uid, 'hand'), jace.uid, 'battlefield');
same('back on the battlefield, it starts again from its printed loyalty', onField(back).ct, { l: 3 });
const sides = splitGame(played);
same('read back from the database, it has its loyalty from the list, which is never stored', onField(joinGame(sides.public, sides.private, lookup)).lo, 3);

console.log(`All ${checks} loyalty checks passed.`);
