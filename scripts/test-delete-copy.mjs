// Checks Delete and Exact copy in shared/zones.mjs (Kevin, 2026-12-02). Run: node scripts/test-delete-copy.mjs
import { makeGame, moveCard, exactCopy, deleteCard, canDelete, createToken, addCard, changeCounter, setTapped } from '../shared/zones.mjs';

let failed = 0;
const check = (label, pass) => { if (!pass) { failed++; console.log(`FAIL  ${label}`); } };
const ID = '0000579f-7b35-4ed3-b44c-db2a538066fe';
const deck = { cards: [{ section: 'main', n: 'Grizzly Bears', i: ID, qty: 10 }] };
const lookup = () => ({ t: 'Creature — Bear', m: '{1}{G}', k: [], pt: '2/2' });
let game = makeGame(deck, lookup);
const END = game.nextUid;
const bear = game.zones.hand[0].uid;
game = moveCard(game, bear, 'battlefield');
game = setTapped(changeCounter(game, bear, 'p', 2), bear, true);
check('a deck card cannot be deleted', !canDelete(game.zones.battlefield[0], END) && (() => { try { deleteCard(game, bear, END); return false; } catch { return true; } })());
const made = exactCopy(game, bear, { printed: '2/2' });
const copy = made.game.zones.battlefield.find((card) => card.uid === made.uid);
check('an exact copy is a token with the counters and tapped', copy.tok === true && copy.ct?.p === 2 && copy.tapped === true && copy.n === 'Grizzly Bears' && copy.pt === '2/2');
check('a copy can be deleted, and is gone', canDelete(copy, END) && !deleteCard(made.game, made.uid, END).zones.battlefield.some((card) => card.uid === made.uid));
const added = addCard(game, { i: ID, n: 'Grizzly Bears' }, lookup);
check('a card added from the card list can be deleted', canDelete(added.game.zones.battlefield.find((card) => card.uid === added.uid), END));
const token = createToken(game, { n: 'Soldier', tt: 'Token Creature — Soldier', i: ID, pt: '1/1' });
check('a token can be deleted', deleteCard(token.game, token.uid).zones.battlefield.length === 1);

if (failed) { console.log(`${failed} delete and copy checks FAILED.`); process.exit(1); }
console.log('All delete and copy checks passed.');
