// Tests for shared/end-of-turn.mjs: an effect that lasts until the end of the turn it was made in.
import { readEffect, packEffect, liveEffect, withLiveEffect, withLiveEffects, addEffect, effectWords, effectNotes, MAX_EO_KEYWORDS } from '../shared/end-of-turn.mjs';

let checks = 0;
const same = (label, actual, expected) => {
  checks++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) { console.log(`FAILED CHECK: ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); process.exit(1); }
};
const throws = (label, run, pattern) => {
  checks++;
  try { run(); } catch (error) { if (pattern.test(error.message)) return; console.log(`FAILED CHECK: ${label}: wrong message ${error.message}`); process.exit(1); }
  console.log(`FAILED CHECK: ${label}: nothing was refused`); process.exit(1);
};

// reading what came over the network
same('the stored shape, slots read back in order', readEffect({ n: 4, p: 3, t: 3, k: { k1: 'trample', k0: 'flying' }, x: 'Can’t block' }), { n: 4, p: 3, t: 3, k: ['flying', 'trample'], x: 'Can’t block' });
same('the page’s own shape too', readEffect({ n: 4, k: ['haste'] }), { n: 4, k: ['haste'] });
same('a turn alone is no effect', readEffect({ n: 4 }), null);
same('no turn: none', readEffect({ p: 3 }), null);
same('+0 is not stored', readEffect({ n: 4, p: 0 }), null);
same('a slot past k5: none', readEffect({ n: 4, k: { k6: 'flying' } }), null);
same('a keyword twice: none', readEffect({ n: 4, k: ['flying', 'flying'] }), null);
same('a long note: none', readEffect({ n: 4, x: 'x'.repeat(41) }), null);
same('anything else: none', readEffect({ n: 4, p: 1, z: 1 }), null);
same('packed for the database: keywords in slots', packEffect({ n: 4, p: -2, k: ['flying', 'first-strike'] }), { n: 4, p: -2, k: { k0: 'flying', k1: 'first-strike' } });

// this turn only
const card = { uid: 'c1', eo: { n: 4, p: 3, t: 3 } };
same('it counts on its turn', liveEffect(card, 4), { n: 4, p: 3, t: 3 });
same('not on the next', liveEffect(card, 5), null);
same('drawn without it once the turn passed', withLiveEffect(card, 5), { uid: 'c1' });
same('drawn as it is on its turn', withLiveEffect(card, 4), card);

// adding from the Modify window
same('+3/+3 on a card with none', addEffect(null, { p: 3, t: 3 }, 4), { n: 4, p: 3, t: 3 });
same('another +1/+0 adds up', addEffect({ n: 4, p: 3, t: 3 }, { p: 1 }, 4), { n: 4, p: 4, t: 3 });
same('back to +0/+0 with nothing else: no effect left', addEffect({ n: 4, p: 3 }, { p: -3 }, 4), null);
same('one from an earlier turn starts over', addEffect({ n: 3, p: 5, t: 5 }, { p: 1 }, 4), { n: 4, p: 1 });
same('a keyword is given', addEffect({ n: 4, p: 1 }, { k: 'flying' }, 4), { n: 4, p: 1, k: ['flying'] });
same('given again, it is taken back', addEffect({ n: 4, k: ['flying'] }, { k: 'flying' }, 4), null);
throws('seven keywords are refused', () => addEffect({ n: 4, k: ['flying', 'haste', 'reach', 'trample', 'menace', 'lifelink'] }, { k: 'vigilance' }, 4), new RegExp(`At most ${MAX_EO_KEYWORDS}`));
same('a note, spaces tidied', addEffect(null, { x: '  Can’t   block ' }, 4), { n: 4, x: 'Can’t block' });
same('an empty note takes it away', addEffect({ n: 4, p: 1, x: 'Can’t block' }, { x: '' }, 4), { n: 4, p: 1 });
throws('a note over 40 characters is refused', () => addEffect(null, { x: 'x'.repeat(41) }, 4), /at most 40/);
throws('before any turn there is nothing to end', () => addEffect(null, { p: 1 }, 0), /no turn/);

// the words
same('what the preview says', effectWords({ n: 4, p: 3, t: -1, k: ['flying', 'first-strike'], x: 'Can’t block' }), ['+3/-1', 'Flying', 'First strike', 'Can’t block']);
same('+2/+0 says both numbers', effectWords({ n: 4, p: 2 }), ['+2/+0']);
same('no effect: nothing', effectWords(null), []);

same('a note is cleaned like a card note: invisible characters out', addEffect(null, { x: 'Can\u200b\u2019t  block ' }, 3).x, 'Can\u2019t block');

// a list of cards on a new turn
const cards = [{ uid: 'c1', eo: { n: 3, p: 1 } }, { uid: 'c2' }, { uid: 'c3', eo: { n: 4, k: ['haste'] } }];
same('on turn 4 the turn-3 effect is gone, the turn-4 one stays', withLiveEffects(cards, 4).map((card) => Boolean(card.eo)), [false, false, true]);
const kept = cards.slice(1); same('nothing expired: the very same list comes back, so a page can tell nothing changed', withLiveEffects(kept, 4) === kept, true);

// the card preview's rows
const rows = effectNotes({ n: 4, p: 3, t: 3, k: ['flying', 'shadow'], x: 'Can’t block' });
same('the preview: the change, each keyword with its icon, the note', rows.map((row) => [row.name, row.icon]), [['+3/+3', null], ['Flying', 'ability-flying'], ['Shadow', 'ability-shadow'], ['Can’t block', null]]);
same('...each marked as until end of turn', rows.every((row) => row.eot === true && typeof row.text === 'string' && row.text.length > 0), true);
same('...a keyword says what it does', rows[1].text.startsWith('Can be blocked only by creatures with flying'), true);
same('no effect: no rows', effectNotes(null), []);
// on a card in a game (shared/zones.mjs), saved and read back (shared/game-sync.mjs), in the history (shared/live-history.mjs) and the preview (shared/card-notes.mjs)
const { makeGame, seededRandom, moveCard, netChange, changeEffect, setEffect, clearEffect, endEffects, beginTurn, checkGame } = await import('../shared/zones.mjs');
const { splitGame, joinGame, gameWrites, withoutEffects, packCard } = await import('../shared/game-sync.mjs');
const { describeMove } = await import('../shared/live-history.mjs');
const { cardNotes } = await import('../shared/card-notes.mjs');
const id = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const lookup = () => ({ t: 'Creature - Bear', m: '{1}{G}', k: [] });
let game = makeGame({ cards: [{ i: id(1), n: 'Grizzly Bears', qty: 40, section: 'main' }] }, lookup, { random: seededRandom(3) });
const bear = game.zones.hand[0].uid;
game = moveCard(game, bear, 'battlefield');
const onBoard = () => game.zones.battlefield.find((card) => card.uid === bear);
game = changeEffect(game, bear, { p: 3, t: 3 }, 5);
game = changeEffect(game, bear, { k: 'flying' }, 5);
same('a card gets +3/+3 and flying until the end of turn 5', onBoard().eo, { n: 5, p: 3, t: 3, k: ['flying'] });
same('...which counts in its power and toughness', netChange(onBoard()), { power: 3, toughness: 3 });
same('...and the game is still a good one', checkGame(game), []);
same('...the preview lists it under until end of turn', cardNotes(onBoard()).filter((note) => note.eot).map((note) => note.name), ['+3/+3', 'Flying']);
same('a damaged effect is caught', checkGame({ ...game, zones: { ...game.zones, battlefield: game.zones.battlefield.map((card) => (card.uid === bear ? { ...card, eo: { n: 5 } } : card)) } }).some((p) => /effect until end of turn/.test(p)), true);
const stored = splitGame(game).public.battlefield.find((card) => card.u === bear);
same('stored with slot keys (Firebase reads small number keys back as a list)', stored.eo, { n: 5, p: 3, t: 3, k: { k0: 'flying' } });
same('...only on the battlefield: packCard alone (the stack, a ping) leaves it out', 'eo' in packCard(onBoard()), false);
const back = joinGame(splitGame(game).public, splitGame(game).private, lookup);
same('read back, the effect is the same', back.zones.battlefield.find((card) => card.uid === bear).eo, onBoard().eo);
const damaged = { ...splitGame(game).public, battlefield: splitGame(game).public.battlefield.map((card) => (card.u === bear ? { ...card, eo: { n: 5, z: 1 } } : card)) };
same('a damaged stored effect is left out, and the card kept', (() => { const card = joinGame(damaged, null, lookup).zones.battlefield.find((c) => c.uid === bear); return card ? 'eo' in card : 'card lost'; })(), false);
same('saving without effects (the rules refuse them before the paste): the battlefield is written with none', Object.values(gameWrites('u1', null, withoutEffects(game))).some((value) => JSON.stringify(value ?? null).includes('"eo"')), false);
{ const none = withoutEffects(game); same('...and a game with none comes back as it is', withoutEffects(none) === none, true); }
const before = game;
game = changeEffect(game, bear, { p: 1 }, 5);
same('the history says what it gave', describeMove(before, game), 'gave Grizzly Bears +4/+3, Flying until end of turn');
same('when the turn passes, endEffects takes it off', 'eo' in endEffects(game, 6).zones.battlefield.find((card) => card.uid === bear), false);
same('...and gives back the same game when nothing ended', endEffects(game, 5) === game, true);
same('a new turn of my own ends it too (beginTurn)', 'eo' in beginTurn(game, 6).zones.battlefield.find((card) => card.uid === bear), false);
same('a card that leaves the battlefield loses it', 'eo' in moveCard(game, bear, 'graveyard').zones.graveyard.find((card) => card.uid === bear), false);
same('Clear takes it off', 'eo' in clearEffect(game, bear).zones.battlefield.find((card) => card.uid === bear), false);
same('another player\u2019s effect (the fx branch) replaces mine, for this turn', setEffect(game, bear, { n: 5, p: 2, t: 2 }, 5).zones.battlefield.find((card) => card.uid === bear).eo, { n: 5, p: 2, t: 2 });
same('...one for another turn is ignored', setEffect(game, bear, { n: 4, p: 2 }, 5) === game, true);
same('...a card that is gone takes nothing', setEffect(game, 'c999', { n: 5, p: 2 }, 5) === game, true);
same('...an entry with only its turn ends the effect', 'eo' in setEffect(game, bear, { n: 5 }, 5).zones.battlefield.find((card) => card.uid === bear), false);
same('...one with only another turn does not', setEffect(game, bear, { n: 4 }, 5) === game, true);
same('...an entry with no turn does nothing', setEffect(game, bear, { p: 2 }, 5) === game, true);
throws('only a card on the battlefield', () => changeEffect(game, game.zones.library[0].uid, { p: 1 }, 5), /battlefield/);

console.log(`All ${checks} until end of turn checks passed.`);
