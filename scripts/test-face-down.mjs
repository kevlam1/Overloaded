// Playing a card face down from the hand, and flipping a card in the hand (2026-12-03 feedback: morph, manifest, disguise).
// shared/zones.mjs, shared/card-menu.mjs, shared/marks.mjs, shared/live-history.mjs. One check per behavior.
import { makeGame, seededRandom, checkGame, isLandCard, moveCard, setFaceDown } from '../shared/zones.mjs';
import { packCard, unpackCard } from '../shared/game-sync.mjs';
import { menuItems, menuAction } from '../shared/card-menu.mjs';
import { printedOf } from '../shared/marks.mjs';
import { describeMove } from '../shared/live-history.mjs';
import { makeLookup } from '../shared/card-lookup.mjs';

let checks = 0;
const same = (label, got, want) => { checks += 1; if (JSON.stringify(got) !== JSON.stringify(want)) { console.log('FAILED CHECK:', label, JSON.stringify(got), 'expected', JSON.stringify(want)); process.exit(1); } };

const FOREST = '00000000-0000-4000-8000-000000000001';
const BEAR = '00000000-0000-4000-8000-000000000002';
const lookup = makeLookup([
  { n: 'Forest', t: 'Basic Land — Forest', m: '', k: [], i: FOREST },
  { n: 'Raging Goblin', t: 'Creature — Goblin', m: '{R}', k: ['Haste'], i: BEAR, pt: '1/1' },
]);
const game = makeGame({ cards: [{ i: FOREST, n: 'Forest', qty: 20, section: 'main' }, { i: BEAR, n: 'Raging Goblin', qty: 20, section: 'main' }], commander: [] }, lookup, { random: seededRandom(3) });
const goblin = game.zones.hand.find((card) => card.n === 'Raging Goblin');
const forest = game.zones.hand.find((card) => card.n === 'Forest');
const run = (id, card, from = game) => menuAction(id, card).run(from);
const onField = (g, uid) => g.zones.battlefield.find((card) => card.uid === uid);

same('the hand menu offers Play face down and Flip face down', menuItems(goblin, 'hand').filter((item) => ['playdown', 'flip'].includes(item.id)).map((item) => item.label), ['Play face down', 'Flip face down']);
same('Play face down lists the ways to play it as a 2/2', menuItems(goblin, 'hand').find((item) => item.id === 'playdown').items.map((item) => item.label), ['Morph', 'Megamorph', 'Disguise', 'Manifest', 'Cloak']);
const down = run('playdown', goblin);
same('Play face down puts it on the battlefield face down', onField(down, goblin.uid)?.faceDown, true);
same('played only face down, it has no power and toughness', printedOf(onField(down, goblin.uid), lookup), null);
same('played only face down, it is not summoning sick (that would say it is a creature)', onField(down, goblin.uid)?.sick, undefined);
const morph = run('playdown:disguise', goblin);
same('played face down as Disguise, it is a 2/2', [onField(morph, goblin.uid)?.fk, printedOf(onField(morph, goblin.uid), lookup)], ['disguise', '2/2']);
same('a face-down 2/2 is summoning sick even with printed haste', onField(morph, goblin.uid)?.sick, true);
same('turned face up, it is no longer a 2/2', onField(setFaceDown(morph, goblin.uid, false), goblin.uid)?.fk, undefined);
same('flipping a face-up card face down on the battlefield gives no 2/2', printedOf(onField(setFaceDown(moveCard(game, goblin.uid, 'battlefield'), goblin.uid, true), goblin.uid), lookup), null);
same('the kind is stored and read back', unpackCard(packCard(onField(morph, goblin.uid)), lookup)?.fk, 'disguise');
same('a stored kind that is not one of them drops the card', unpackCard({ ...packCard(onField(morph, goblin.uid)), fk: 'hidden' }, lookup), null);
same('it leaves its kind behind when it leaves the battlefield', moveCard(morph, goblin.uid, 'graveyard').zones.graveyard[0].fk, undefined);
same('a face-down land goes where any creature goes, not to the lands', isLandCard(onField(run('playdown', forest), forest.uid)), false);
same('the history does not name it', describeMove(game, down, {}).includes('Goblin'), false);

const flipped = run('flip', goblin);
same('Flip face down keeps it in the hand, face down, and the game is sound', [flipped.zones.hand.find((c) => c.uid === goblin.uid)?.faceDown, checkGame(flipped)], [true, []]);
same('a flipped hand card offers Play face down in place of Play, and Flip face up', menuItems(flipped.zones.hand.find((c) => c.uid === goblin.uid), 'hand').filter((item) => ['move:battlefield', 'playdown', 'flip'].includes(item.id)).map((item) => [item.id, item.label]), [['playdown', 'Play face down'], ['flip', 'Flip face up']]);
same('played, it stays face down', onField(run('playdown', flipped.zones.hand.find((c) => c.uid === goblin.uid), flipped), goblin.uid)?.faceDown, true);
same('played as Morph, it stays face down as a 2/2', onField(run('playdown:morph', flipped.zones.hand.find((c) => c.uid === goblin.uid), flipped), goblin.uid)?.fk, 'morph');
same('discarded, it is face up in the graveyard', moveCard(flipped, goblin.uid, 'graveyard').zones.graveyard[0].faceDown, undefined);

console.log(`All ${checks} face-down checks passed.`);
