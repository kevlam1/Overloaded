// Tests for shared/zones.mjs: the zones of one player's game and every move between them. The important properties:
// no card is ever lost or copied, nothing is changed in place (the games are deep-frozen), the shuffle is fair, and each
// move leaves the cards where the rules of a paper table say. No browser, no network. Run: node scripts/test-zones.mjs
import { ZONES, HAND_SIZE, DEFAULT_LIFE, COMMANDER_LIFE, MAX_DRAW, MAX_LIFE_STEP, MAX_LIFE, secureRandom, seededRandom, shuffled, isLandCard, makeGame, moveCard, draw, shuffleLibrary, mulligan, setTapped, untapAll, adjustLife, nextTurn, battlefieldRows, zoneCounts, checkGame, createEmblem, removeEmblem, isEmblem, emblemCount, mayEnterCommand, NOT_A_COMMANDER, withDeckCommanders, commanderUids, gatherCards } from '../shared/zones.mjs';

let checks = 0;
function check(label, condition, detail = '') {
  checks++;
  if (!condition) { console.error(`FAILED: ${label} ${detail}`); process.exit(1); }
}
const same = (label, actual, expected) => check(label, JSON.stringify(actual) === JSON.stringify(expected), `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
const throws = (label, fn, pattern = /./) => { let message = null; try { fn(); } catch (error) { message = error.message; } check(label, message !== null && pattern.test(message), `message: ${message}`); };
const deepFreeze = (value) => { if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.freeze(value); for (const key of Object.keys(value)) deepFreeze(value[key]); } return value; };
const EM = ' ' + String.fromCharCode(0x2014) + ' ';

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const saved = (name, n, qty, section = 'main') => ({ i: uuid(n), n: name, qty, section });
const types = { Forest: 'Basic Land' + EM + 'Forest', 'Sol Ring': 'Artifact', 'Llanowar Elves': 'Creature' + EM + 'Elf Druid', 'Éowyn': 'Legendary Creature' + EM + 'Human Noble' };
const lookup = (card) => (types[card.n] ? { t: types[card.n], m: card.n === 'Forest' ? '' : '{1}', k: [] } : null);
// 60 cards: 24 Forest, 4 Sol Ring, 32 elves; plus a commander, a sideboard card and a companion.
function deck(over = {}) {
  return { cards: [saved('Éowyn', 1, 1, 'commander'), saved('Forest', 2, 24), saved('Sol Ring', 3, 4), saved('Llanowar Elves', 4, 32), saved('Sol Ring', 3, 1, 'sideboard'), saved('Forest', 2, 1, 'companion')], ...over };
}
const fresh = (seed = 1, over) => makeGame(deck(over), lookup, { random: seededRandom(seed) });
const total = (game) => ZONES.reduce((n, zone) => n + game.zones[zone].length, 0);
const uidsOf = (game) => ZONES.flatMap((zone) => game.zones[zone].map((card) => card.uid)).sort();

// ---- constants ----
check('the zones, in the order the live data model lists them', ZONES.join() === 'library,hand,battlefield,graveyard,exile,command,sideboard');
check('the sizes are what the notes say', HAND_SIZE === 7 && DEFAULT_LIFE === 20 && COMMANDER_LIFE === 40 && MAX_DRAW === 100 && MAX_LIFE_STEP === 9_000_000_000_000_000 && MAX_LIFE === 9_000_000_000_000_000);

// ---- isLandCard ----
check('a basic land is a land', isLandCard({ t: 'Basic Land' + EM + 'Forest' }));
check('an artifact land is a land', isLandCard({ t: 'Artifact Land' }));
check('a land creature is a land', isLandCard({ t: 'Land Creature' + EM + 'Forest Dryad' }));
check('a snow land is a land', isLandCard({ t: 'Basic Snow Land' + EM + 'Island' }));
check('a creature is not a land', !isLandCard({ t: 'Creature' + EM + 'Elf' }));
check('an artifact is not a land', !isLandCard({ t: 'Artifact' }));
check('a card with Land in its subtype only is not a land', !isLandCard({ t: 'Creature' + EM + 'Landwalker Land' }));
check('a two-faced card with a land back and a spell front is NOT a land (the front shows)', !isLandCard({ t: 'Instant // Land' }));
check('a two-faced card with a land front is a land', isLandCard({ t: 'Land // Creature' + EM + 'Elf' }));
check('a card with no type is not a land', !isLandCard({}) && !isLandCard(null) && !isLandCard({ t: '' }) && !isLandCard({ t: null }));
check('a word that only contains Land (Landmark, Landfall) does not count', !isLandCard({ t: 'Landmark' }) && !isLandCard({ t: 'Landfall Creature' }) && !isLandCard({ t: 'Wasteland' }));
check('a word that only contains Land does not count',!isLandCard({ t: 'Creature' + EM + 'Landlord' }) && !isLandCard({ t: 'Planeswalker' }));

// ---- randomness ----
{
  const a = seededRandom(42); const b = seededRandom(42); const c = seededRandom(43);
  const first = Array.from({ length: 5 }, () => a()); const again = Array.from({ length: 5 }, () => b()); const other = Array.from({ length: 5 }, () => c());
  check('the same seed gives the same numbers', JSON.stringify(first) === JSON.stringify(again));
  check('a different seed gives different numbers', JSON.stringify(first) !== JSON.stringify(other));
  const many = Array.from({ length: 20000 }, seededRandom(7));
  check('numbers are from 0 up to but not including 1', many.every((x) => x >= 0 && x < 1));
  const mean = many.reduce((s, x) => s + x, 0) / many.length;
  check('and spread evenly (the mean is near one half)', Math.abs(mean - 0.5) < 0.01, String(mean));
  const real = Array.from({ length: 2000 }, secureRandom);
  check('the secure random source gives numbers in range and not all the same', real.every((x) => x >= 0 && x < 1) && new Set(real).size > 1900);
}

// ---- shuffled ----
{
  const list = [1, 2, 3, 4, 5, 6, 7, 8];
  const frozen = Object.freeze(list.slice());
  const out = shuffled(frozen, seededRandom(5));
  check('a shuffle keeps every item once', [...out].sort().join() === list.join());
  check('and does not change what it was given', frozen.join() === list.join() && out !== frozen);
  check('the same random sequence gives the same order', JSON.stringify(shuffled(list, seededRandom(9))) === JSON.stringify(shuffled(list, seededRandom(9))));
  check('different sequences give different orders (for 8 items, 40,000 times out of 40,320 it differs)', JSON.stringify(shuffled(list, seededRandom(9))) !== JSON.stringify(shuffled(list, seededRandom(10))));
  same('an empty list stays empty', shuffled([], seededRandom(1)), []);
  same('one item stays', shuffled(['x'], seededRandom(1)), ['x']);
  // A fair shuffle of 4 items gives each of the 24 orders about 1/24 of the time: 48,000 shuffles, 2,000 each, sd about 44.
  const counts = new Map();
  const random = seededRandom(2026);
  for (let n = 0; n < 48000; n++) { const key = shuffled([0, 1, 2, 3], random).join(''); counts.set(key, (counts.get(key) ?? 0) + 1); }
  check('all 24 orders of 4 items occur', counts.size === 24, String(counts.size));
  check('and each about equally often (within 5 standard deviations of 2,000)', [...counts.values()].every((c) => Math.abs(c - 2000) < 220), JSON.stringify([...counts.values()].map((c) => c - 2000)));
  // And an item ends in each place equally often, for 10 items.
  const place = Array.from({ length: 10 }, () => new Array(10).fill(0));
  for (let n = 0; n < 30000; n++) shuffled([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], random).forEach((item, spot) => { place[item][spot]++; });
  check('with 10 items, each one lands in each place about 3,000 times', place.every((row) => row.every((c) => Math.abs(c - 3000) < 5 * Math.sqrt(3000 * 0.9))));
  check('a broken random source (always 0) gives one fixed order, not a shuffle', JSON.stringify(shuffled([1, 2, 3, 4], () => 0)) === JSON.stringify(shuffled([1, 2, 3, 4], () => 0)) && JSON.stringify(shuffled([1, 2, 3, 4], () => 0)) !== JSON.stringify([1, 2, 3, 4]));
}

// ---- makeGame ----
{
  const game = fresh();
  deepFreeze(game);
  same('the zones after the opening hand', zoneCounts(game), { library: 53, hand: 7, battlefield: 0, graveyard: 0, exile: 0, command: 1, sideboard: 2 });
  check('the commander is in the command zone and the sideboard holds the sideboard and the companion', game.zones.command[0].n === 'Éowyn' && game.zones.sideboard.map((c) => c.n).sort().join() === 'Forest,Sol Ring');
  check('life is 40 with a commander', game.life === 40);
  check('it is turn 1 with no mulligans', game.turn === 1 && game.mulligans === 0);
  check('every copy has its own uid, none repeated', new Set(uidsOf(game)).size === 63 && total(game) === 63);
  check('the game is consistent', checkGame(game).length === 0);
  check('the card list fills in type, cost and keywords', game.zones.command[0].t.startsWith('Legendary Creature') && game.zones.sideboard.find((c) => c.n === 'Sol Ring').m === '{1}' && Array.isArray(game.zones.command[0].k));
  const all = ZONES.flatMap((z) => game.zones[z]);
  check('copies of one card share its picture id but not its uid', all.filter((c) => c.n === 'Forest').every((c) => c.i === uuid(2)) && new Set(all.filter((c) => c.n === 'Forest').map((c) => c.uid)).size === 25);
  check('nothing starts tapped or on the battlefield', all.every((c) => !c.tapped && c.turnEntered === null));
  const library = [...game.zones.hand, ...game.zones.library].map((c) => c.n);
  check('the library and hand hold exactly the main deck (24 Forest, 4 Sol Ring, 32 Llanowar Elves)', library.filter((n) => n === 'Forest').length === 24 && library.filter((n) => n === 'Sol Ring').length === 4 && library.filter((n) => n === 'Llanowar Elves').length === 32);
  const same2 = fresh(1); const diff = fresh(2);
  check('the same seed deals the same game', JSON.stringify(game) === JSON.stringify(same2));
  check('a different seed deals a different one', JSON.stringify(game.zones.hand) !== JSON.stringify(diff.zones.hand));
  check('the library is shuffled, not in the order of the deck list', game.zones.library.slice(0, 10).map((c) => c.n).join() !== Array(10).fill('Forest').join());
  const noCommander = makeGame({ cards: [saved('Forest', 2, 30)] }, lookup, { random: seededRandom(3) });
  check('without a commander life is 20 and the command zone is empty', noCommander.life === 20 && noCommander.zones.command.length === 0);
  const unknown = makeGame({ cards: [saved('Mystery', 9, 10)] }, lookup, { random: seededRandom(3) });
  check('a card the list does not know still plays, with no type', unknown.zones.hand[0].t === '' && unknown.zones.hand[0].m === '' && unknown.zones.hand[0].k.length === 0 && checkGame(unknown).length === 0);
  const short = makeGame({ cards: [saved('Forest', 2, 3)] }, lookup, { random: seededRandom(3) });
  check('a deck shorter than a hand deals what it has', short.zones.hand.length === 3 && short.zones.library.length === 0);
  check('the hand size can be chosen', makeGame({ cards: [saved('Forest', 2, 30)] }, lookup, { random: seededRandom(3), handSize: 5 }).zones.hand.length === 5);
  throws('no deck is refused', () => makeGame(null), /not a deck/);
  throws('a deck without cards is refused', () => makeGame({}), /not a deck/);
  throws('a section it does not know is refused', () => makeGame({ cards: [saved('Forest', 2, 1, 'maybeboard')] }), /does not know/);
  check('the lookup is optional', makeGame({ cards: [saved('Forest', 2, 10)] }, undefined, { random: seededRandom(1) }).zones.hand.length === 7);
  check('the real random source works too', checkGame(makeGame(deck(), lookup)).length === 0);
  // the library is a fair shuffle of the deck: the top card is each kind about as often as its share of the 60 cards
  let forestOnTop = 0;
  for (let seed = 0; seed < 3000; seed++) if (makeGame({ cards: [saved('Forest', 2, 24), saved('Sol Ring', 3, 36)] }, lookup, { random: seededRandom(seed), handSize: 1 }).zones.hand[0].n === 'Forest') forestOnTop++;
  check('the top card is a Forest about 40% of the time (24 of 60)', Math.abs(forestOnTop / 3000 - 0.4) < 0.04, String(forestOnTop / 3000));
}

// ---- draw ----
{
  const game = deepFreeze(fresh());
  const top3 = game.zones.library.slice(0, 3).map((c) => c.uid);
  const result = draw(game, 3);
  check('drawing takes the top cards, in order, onto the end of the hand', JSON.stringify(result.drawn) === JSON.stringify(top3) && JSON.stringify(result.game.zones.hand.slice(7).map((c) => c.uid)) === JSON.stringify(top3));
  check('the library is shorter by that many and the rest is untouched', result.game.zones.library.length === 50 && result.game.zones.library[0].uid === game.zones.library[3].uid);
  check('it was not short', result.short === false);
  check('the card count is unchanged', total(result.game) === total(game) && checkGame(result.game).length === 0);
  check('drawing one by default', draw(game).drawn.length === 1);
  check('the old game is untouched (it is frozen, and it still has 53 cards in the library)', game.zones.library.length === 53 && game.zones.hand.length === 7);
  const tiny = makeGame({ cards: [saved('Forest', 2, 9)] }, lookup, { random: seededRandom(1) });
  const empty = draw(tiny, 5);
  check('drawing more than is left draws what is there and says it was short', empty.short === true && empty.drawn.length === 2 && empty.game.zones.library.length === 0 && empty.game.zones.hand.length === 9);
  const none = draw(empty.game, 1);
  check('drawing from an empty library draws nothing and says so', none.short === true && none.drawn.length === 0 && none.game.zones.hand.length === 9);
  for (const bad of [0, -1, 1.5, '2', NaN, null, undefined === 1, MAX_DRAW + 1]) throws(`drawing ${String(bad)} is refused`, () => draw(game, bad), /Draw between/);
  check('drawing exactly 100 is allowed', draw(makeGame({ cards: [saved('Forest', 2, 150)] }, lookup, { random: seededRandom(1) }), MAX_DRAW).drawn.length === 100);
}

// ---- moveCard ----
{
  const base = deepFreeze(fresh());
  // put one card in every zone to test every pair of zones
  let game = base;
  const pick = {};
  const take = (zone, n) => game.zones[zone][n];
  for (const zone of ZONES) pick[zone] = take(zone === 'library' ? 'library' : zone, 0)?.uid;
  // the starting game has no card on the battlefield, graveyard or exile: move some there
  for (const zone of ['battlefield', 'graveyard', 'exile']) game = moveCard(game, game.zones.library[0].uid, zone);
  deepFreeze(game);
  const one = Object.fromEntries(ZONES.map((zone) => [zone, game.zones[zone][0].uid]));
  for (const from of ZONES) {
    for (const to of ZONES) {
      if (to === 'command' && from !== 'command' && !mayEnterCommand(game, { uid: one[from] })) { // only the deck's commanders go in the command zone (entry 402)
        let refusal = null; try { moveCard(game, one[from], to); } catch (error) { refusal = error.message; }
        same(`${from} to command: refused, it is not a commander`, refusal, NOT_A_COMMANDER);
        continue;
      }
      const result = moveCard(game, one[from], to);
      const inTo = result.zones[to].some((c) => c.uid === one[from]);
      const inOthers = ZONES.filter((z) => z !== to).some((z) => result.zones[z].some((c) => c.uid === one[from]));
      check(`${from} to ${to}: the card arrives, and is nowhere else`, inTo && !inOthers && total(result) === total(game) && checkGame(result).length === 0);
      check(`${from} to ${to}: only that card moved`, JSON.stringify(uidsOf(result)) === JSON.stringify(uidsOf(game)) && (from === to || result.zones[from].length === game.zones[from].length - 1));
    }
  }
  const a = game.zones.hand[0].uid; const b = game.zones.hand[1].uid;
  check('to the library goes on top by default', moveCard(game, a, 'library').zones.library[0].uid === a);
  check('to the graveyard goes on top by default (the newest first)', moveCard(moveCard(game, a, 'graveyard'), b, 'graveyard').zones.graveyard[0].uid === b);
  check('to the hand goes at the end by default', moveCard(game, game.zones.exile[0].uid, 'hand').zones.hand.at(-1).uid === game.zones.exile[0].uid);
  check('to the battlefield, exile, command and sideboard go at the end by default', ['battlefield', 'exile', 'command', 'sideboard'].every((zone) => moveCard(zone === 'command' ? { ...game, cmd: [...commanderUids(game), a] } : game, a, zone).zones[zone].at(-1).uid === a));
  check('the bottom of the library on request', moveCard(game, a, 'library', { position: 'bottom' }).zones.library.at(-1).uid === a);
  check('the top of the hand on request', moveCard(game, game.zones.exile[0].uid, 'hand', { position: 'top' }).zones.hand[0].uid === game.zones.exile[0].uid);
  check('a card can go from the top of the library to the bottom', moveCard(game, game.zones.library[0].uid, 'library', { position: 'bottom' }).zones.library.at(-1).uid === game.zones.library[0].uid && moveCard(game, game.zones.library[0].uid, 'library', { position: 'bottom' }).zones.library.length === game.zones.library.length);
  throws('a position that is not top or bottom is refused', () => moveCard(game, a, 'hand', { position: 'middle' }), /top.*bottom/);
  throws('a zone that does not exist is refused', () => moveCard(game, a, 'stack'), /no zone called stack/);
  throws('a card that is not in the game is refused', () => moveCard(game, 'c9999', 'hand'), /not in the game/);
  throws('and so is a missing uid', () => moveCard(game, undefined, 'hand'), /not in the game/);
  const onField = game.zones.battlefield[0];
  check('arriving on the battlefield remembers the turn', moveCard(game, a, 'battlefield').zones.battlefield.at(-1).turnEntered === 1);
  const turn3 = { ...game, turn: 3 };
  check('on a later turn it remembers that turn', moveCard(turn3, a, 'battlefield').zones.battlefield.at(-1).turnEntered === 3);
  const tapped = setTapped(game, onField.uid, true);
  check('leaving the battlefield untaps the card and clears its turn', (() => { const c = moveCard(tapped, onField.uid, 'graveyard').zones.graveyard[0]; return c.tapped === false && c.turnEntered === null; })());
  check('moving within the battlefield keeps it tapped and keeps its turn', (() => { const c = moveCard(setTapped({ ...game, turn: 5 }, onField.uid, true), onField.uid, 'battlefield', { position: 'top' }).zones.battlefield[0]; return c.tapped === true && c.turnEntered === 1; })());
  check('a card keeps its name, picture and type whatever zone it goes to', (() => { const c = moveCard(game, a, 'exile').zones.exile.at(-1); const o = game.zones.hand[0]; return c.n === o.n && c.i === o.i && c.t === o.t; })());
}

// ---- tapping ----
{
  const start = fresh();
  let game = moveCard(moveCard(start, start.zones.hand[0].uid, 'battlefield'), start.zones.hand[1].uid, 'battlefield');
  deepFreeze(game);
  const [x, y] = game.zones.battlefield.map((c) => c.uid);
  const t = setTapped(game, x, true);
  check('a card on the battlefield can be tapped', t.zones.battlefield[0].tapped === true && t.zones.battlefield[1].tapped === false);
  const onlySecond = setTapped(game, y, true);
  check('tapping the second card taps only the second card', onlySecond.zones.battlefield[0].tapped === false && onlySecond.zones.battlefield[1].tapped === true);
  check('and untapping the second leaves a tapped first one alone', (() => { const g = setTapped(setTapped(game, x, true), y, true); const u = setTapped(g, y, false); return u.zones.battlefield[0].tapped === true && u.zones.battlefield[1].tapped === false; })());
  check('and untapped', setTapped(t, x, false).zones.battlefield[0].tapped === false);
  check('tapping twice is the same as once', JSON.stringify(setTapped(t, x, true)) === JSON.stringify(t));
  check('a truthy value taps and a falsy value untaps', setTapped(game, x, 1).zones.battlefield[0].tapped === true && setTapped(t, x, 0).zones.battlefield[0].tapped === false);
  throws('a card in the hand cannot be tapped', () => setTapped(game, game.zones.hand[0].uid, true), /battlefield/);
  throws('a card that is not in the game cannot be tapped', () => setTapped(game, 'nope', true), /not in the game/);
  const both = setTapped(t, y, true);
  const un = untapAll(both);
  check('untap all untaps every card on the battlefield', un.zones.battlefield.every((c) => !c.tapped) && both.zones.battlefield.every((c) => c.tapped));
  check('untap all with nothing tapped changes nothing', JSON.stringify(untapAll(game)) === JSON.stringify(game));
  check('untap all does not touch other zones or the counts', zoneCounts(un).hand === 5 && total(un) === total(both));
}

// ---- mulligan ----
{
  const game = deepFreeze(fresh(11));
  const m1 = mulligan(game, { random: seededRandom(3) });
  check('a mulligan draws a new hand of 7', m1.zones.hand.length === 7 && m1.zones.library.length === 53);
  check('and counts itself', m1.mulligans === 1 && mulligan(m1, { random: seededRandom(4) }).mulligans === 2);
  check('and loses no card', JSON.stringify(uidsOf(m1)) === JSON.stringify(uidsOf(game)) && checkGame(m1).length === 0);
  check('and the new hand is different from the old one (with this seed)', JSON.stringify(m1.zones.hand.map((c) => c.uid)) !== JSON.stringify(game.zones.hand.map((c) => c.uid)));
  check('the same seed gives the same new hand', JSON.stringify(mulligan(game, { random: seededRandom(3) })) === JSON.stringify(m1));
  const field = moveCard(game, game.zones.hand[0].uid, 'battlefield');
  check('a mulligan leaves the battlefield and the other zones alone', mulligan(field, { random: seededRandom(3) }).zones.battlefield.length === 1 && mulligan(field, { random: seededRandom(3) }).zones.command.length === 1);
  check('the hand size can be chosen', mulligan(game, { random: seededRandom(3), handSize: 6 }).zones.hand.length === 6);
  check('the old hand really goes back into the library (every old hand card is in the new library or hand)', game.zones.hand.every((c) => [...m1.zones.library, ...m1.zones.hand].some((x) => x.uid === c.uid)));
  const mixed = mulligan(game, { random: seededRandom(99) });
  check('and is mixed in, not left on top', JSON.stringify(mixed.zones.library.slice(0, 7).map((c) => c.uid)) !== JSON.stringify(game.zones.hand.map((c) => c.uid)));
}

// ---- shuffleLibrary ----
{
  const game = deepFreeze(fresh(5));
  const s = shuffleLibrary(game, seededRandom(8));
  check('shuffling the library keeps its cards and changes their order', s.zones.library.length === 53 && JSON.stringify(s.zones.library.map((c) => c.uid).sort()) === JSON.stringify(game.zones.library.map((c) => c.uid).sort()) && JSON.stringify(s.zones.library.map((c) => c.uid)) !== JSON.stringify(game.zones.library.map((c) => c.uid)));
  check('and leaves every other zone alone', JSON.stringify(s.zones.hand) === JSON.stringify(game.zones.hand) && s.life === game.life && s.turn === game.turn);
  check('the real random source works', checkGame(shuffleLibrary(game)).length === 0);
}

// ---- life ----
{
  const game = deepFreeze(fresh());
  check('life goes up and down', adjustLife(game, -3).life === 37 && adjustLife(game, 5).life === 45);
  check('life can go below zero (casual play does not end the game for you)', adjustLife(adjustLife(game, -40), -5).life === -5);
  check('and nothing else changes', JSON.stringify(adjustLife(game, 1).zones) === JSON.stringify(game.zones));
  for (const bad of [1.5, NaN, Infinity, '3', null, MAX_LIFE_STEP + 1, -MAX_LIFE_STEP - 1]) throws(`life change ${String(bad)} is refused`, () => adjustLife(game, bad), /whole number/);
  check('a change of exactly 1000 is allowed', adjustLife(game, 1000).life === 1040 && adjustLife(game, -1000).life === -960);
  check('life stops at the limit in both directions', adjustLife(adjustLife(game, MAX_LIFE_STEP), MAX_LIFE_STEP).life === MAX_LIFE && adjustLife(adjustLife(game, -MAX_LIFE_STEP), -MAX_LIFE_STEP).life === -MAX_LIFE);
  check('a doubler reaches the billions exactly', adjustLife(adjustLife(game, 4_000_000_000), 4_000_000_000).life === 8_000_000_040);
}

// ---- the next turn ----
{
  const start = fresh();
  let game = moveCard(start, start.zones.hand[0].uid, 'battlefield');
  game = setTapped(game, game.zones.battlefield[0].uid, true);
  deepFreeze(game);
  const next = nextTurn(game);
  check('the next turn: the turn number goes up, a card is drawn, everything untaps', next.game.turn === 2 && next.drawn.length === 1 && next.game.zones.hand.length === game.zones.hand.length + 1 && next.game.zones.battlefield.every((c) => !c.tapped));
  check('and it was not short', next.short === false && checkGame(next.game).length === 0);
  check('a card that arrived on turn 1 keeps saying turn 1', next.game.zones.battlefield[0].turnEntered === 1);
  const tiny = makeGame({ cards: [saved('Forest', 2, 1)] }, lookup, { random: seededRandom(1) });
  check('with an empty library the turn still passes, and it says it was short', nextTurn(tiny).game.turn === 2 && nextTurn(tiny).short === true && nextTurn(tiny).drawn.length === 0);
}

// ---- the two battlefield rows ----
{
  const start = fresh(21);
  let game = start;
  for (const card of [...start.zones.library].slice(0, 12)) game = moveCard(game, card.uid, 'battlefield');
  const rows = battlefieldRows(game);
  check('lands go in one row and everything else in the other', rows.lands.every((c) => c.t.includes('Land')) && rows.other.every((c) => !c.t.includes('Land')) && rows.lands.length + rows.other.length === 12);
  check('each row keeps the order the cards came in', (() => { const order = game.zones.battlefield.map((c) => c.uid); return [rows.lands, rows.other].every((row) => row.map((c) => order.indexOf(c.uid)).every((n, i, all) => i === 0 || all[i - 1] < n)); })());
  check('with an empty battlefield both rows are empty', JSON.stringify(battlefieldRows(start)) === JSON.stringify({ lands: [], other: [] }));
  const mdfc = { ...start, zones: { ...start.zones, battlefield: [{ uid: 'x1', i: uuid(50), n: 'Spell // Land', t: 'Instant // Land', m: '', k: [], tapped: false, turnEntered: 1 }, { uid: 'x2', i: uuid(51), n: 'Unknown', t: '', m: '', k: [], tapped: false, turnEntered: 1 }] } };
  check('a spell with a land back goes in the other row, and a card with no type does too', battlefieldRows(mdfc).lands.length === 0 && battlefieldRows(mdfc).other.length === 2);
}

// ---- checkGame: every kind of damage is noticed ----
{
  const game = fresh();
  check('a good game has no problems', checkGame(game).length === 0);
  const clone = () => JSON.parse(JSON.stringify(game));
  const damage = [
    ['a card in two places', (g) => { g.zones.exile.push({ ...g.zones.hand[0] }); }, /two places/],
    ['a card with no uid', (g) => { delete g.zones.hand[0].uid; }, /missing a field/],
    ['a card with no picture id', (g) => { g.zones.hand[0].i = 5; }, /missing a field/],
    ['a card with no name', (g) => { g.zones.hand[0].n = undefined; }, /missing a field/],
    ['a null card', (g) => { g.zones.hand[0] = null; }, /missing a field/],
    ['a tapped card in the hand', (g) => { g.zones.hand[0].tapped = true; }, /tapped or has an entry turn/],
    ['an entry turn on a card in the library', (g) => { g.zones.library[0].turnEntered = 1; }, /tapped or has an entry turn/],
    ['a battlefield card with no entry turn', (g) => { g.zones.battlefield.push({ ...g.zones.hand.pop(), turnEntered: null }); }, /no entry turn/],
    ['a zone that is not a list', (g) => { g.zones.graveyard = {}; }, /not a list/],
    ['a zone that is missing', (g) => { delete g.zones.exile; }, /not a list/],
    ['an extra zone', (g) => { g.zones.stack = []; }, /unknown zone/],
    ['life that is a fraction', (g) => { g.life = 20.5; }, /life/],
    ['life that is text', (g) => { g.life = '20'; }, /life/],
    ['turn 0', (g) => { g.turn = 0; }, /turn/],
    ['a turn that is a fraction', (g) => { g.turn = 1.5; }, /turn/],
    ['mulligans below 0', (g) => { g.mulligans = -1; }, /mulligans/],
  ];
  for (const [label, change, pattern] of damage) { const g = clone(); change(g); const problems = checkGame(g); check(`${label} is noticed`, problems.some((p) => pattern.test(p)), JSON.stringify(problems)); }
  check('not a game at all is noticed', checkGame(null)[0] === 'not a game' && checkGame({})[0] === 'not a game' && checkGame('x')[0] === 'not a game' && checkGame(5)[0] === 'not a game');
  const wreck = clone(); wreck.zones.hand = wreck.zones.hand.map(() => null); wreck.zones.library = wreck.zones.library.map(() => null);
  check('the list of problems is capped at 20', checkGame(wreck).length === 20);
  const battlefield = clone(); battlefield.zones.battlefield.push({ ...battlefield.zones.hand.pop(), turnEntered: 2, tapped: true });
  check('a tapped battlefield card with an entry turn is fine', checkGame(battlefield).length === 0);
}

// ---- a long random game: nothing is ever lost or copied ----
{
  const operations = ['draw', 'move', 'tap', 'untapAll', 'shuffle', 'mulligan', 'life', 'nextTurn'];
  const run = (seed) => {
    const random = seededRandom(seed);
    const pickInt = (n) => Math.floor(random() * n);
    let game = deepFreeze(makeGame(deck(), lookup, { random }));
    const cards = total(game);
    const original = uidsOf(game);
    let moves = 0;
    for (let step = 0; step < 3000; step++) {
      const kind = operations[pickInt(operations.length)];
      const everyone = ZONES.flatMap((zone) => game.zones[zone]);
      const some = everyone[pickInt(everyone.length)];
      try {
        if (kind === 'draw') game = draw(game, 1 + pickInt(3)).game;
        else if (kind === 'move') game = moveCard(game, some.uid, ZONES[pickInt(ZONES.length)], { position: random() < 0.5 ? 'top' : 'bottom' });
        else if (kind === 'tap') game = setTapped(game, some.uid, random() < 0.5);
        else if (kind === 'untapAll') game = untapAll(game);
        else if (kind === 'shuffle') game = shuffleLibrary(game, random);
        else if (kind === 'mulligan') game = mulligan(game, { random });
        else if (kind === 'life') game = adjustLife(game, pickInt(21) - 10);
        else game = nextTurn(game).game;
        moves++;
      } catch (error) {
        if (!/battlefield|commanders go in the command zone/.test(error.message)) throw error; // the refusals here: tapping a card that is not on the battlefield, and a card that is not a commander to the command zone
      }
      deepFreeze(game);
      const problems = checkGame(game);
      if (problems.length || total(game) !== cards) return { ok: false, step, kind, problems };
    }
    return { ok: JSON.stringify(uidsOf(game)) === JSON.stringify(original), moves, json: JSON.stringify(game) };
  };
  for (const seed of [1, 2, 3, 4, 5]) { const r = run(seed); check(`random game ${seed}: 3,000 operations, every card still exactly once, always consistent`, r.ok && r.moves > 2000, JSON.stringify(r).slice(0, 300)); }
  check('the same seed plays out the same way', run(7).json === run(7).json);
  check('a different seed plays out differently', run(7).json !== run(8).json);
}

// ---- the printing of a card (p): only its picture differs ----
{
  const withPrinting = (name, n, qty, p, section = 'main') => ({ ...saved(name, n, qty, section), p });
  const printed = () => deepFreeze({ cards: [saved('Éowyn', 1, 1, 'commander'), withPrinting('Sol Ring', 3, 3, uuid(903)), saved('Sol Ring', 3, 2), withPrinting('Forest', 2, 20, uuid(902)), withPrinting('Forest', 2, 1, uuid(904), 'sideboard')] });
  const game = makeGame(printed(), lookup, { random: seededRandom(5) });
  const cardsOf = (g) => ZONES.flatMap((zone) => g.zones[zone]);
  check('every copy of a card carries the printing its saved card named', cardsOf(game).filter((c) => c.n === 'Sol Ring' && c.p === uuid(903)).length === 3 && cardsOf(game).filter((c) => c.n === 'Forest' && c.p === uuid(902)).length === 20, JSON.stringify(cardsOf(game).filter((c) => c.n === 'Sol Ring').map((c) => c.p ?? null)));
  check('a card with no printing has no p field at all (the shape is what it was)', cardsOf(game).filter((c) => c.n === 'Sol Ring' && !('p' in c)).length === 2 && cardsOf(game).filter((c) => c.n === 'Éowyn').every((c) => !('p' in c)));
  check('the card is still the card in the list: its id, name and type are the same whatever the printing', cardsOf(game).filter((c) => c.n === 'Sol Ring').every((c) => c.i === uuid(3) && c.t === 'Artifact' && c.m === '{1}'));
  check('a sideboard copy keeps its own printing', game.zones.sideboard.length === 1 && game.zones.sideboard[0].p === uuid(904));
  check('the game is consistent', checkGame(game).length === 0, JSON.stringify(checkGame(game)));
  // Moves, draws, shuffles and turns neither lose a printing nor give it to another card.
  const key = (g) => cardsOf(g).map((c) => `${c.uid}:${c.p ?? ''}`).sort().join();
  let g = game;
  const before = key(game);
  for (let step = 0; step < 300; step++) {
    const all = cardsOf(g);
    const card = all[step * 7 % all.length];
    const to = ZONES[(step * 3) % ZONES.length];
    if (to !== 'command' || mayEnterCommand(g, card)) g = moveCard(g, card.uid, to, { position: step % 2 ? 'bottom' : 'top' }); // (only commanders go in the command zone, entry 402)
    if (step % 5 === 0) g = shuffleLibrary(g, seededRandom(step));
    if (step % 11 === 0) g = nextTurn(g).game;
    if (step % 13 === 0) g = untapAll(g);
    if (step % 17 === 0) g = mulligan(g, { random: seededRandom(step) });
  }
  check('after 300 moves, shuffles, turns and mulligans every card still has exactly its own printing', key(g) === before && checkGame(g).length === 0, `${key(g) === before} ${JSON.stringify(checkGame(g))}`);
  const first = game.zones.hand[0];
  check('a moved card keeps its printing in the new zone', moveCard(game, first.uid, 'graveyard').zones.graveyard.find((c) => c.uid === first.uid).p === first.p);
  for (const [label, bad] of [['text that is not an id', 'not-an-id'], ['an uppercase id', 'ABCDEF01-0000-4000-8000-000000000903'], ['a number', 7], ['null', null], ['an empty text', '']]) {
    const broken = JSON.parse(JSON.stringify(game));
    broken.zones.hand[0].p = bad;
    check(`checkGame refuses ${label} as a printing`, checkGame(broken).some((p) => /printing that is not an id/.test(p)), JSON.stringify(checkGame(broken)));
  }
  const noPrinting = JSON.parse(JSON.stringify(game));
  delete noPrinting.zones.hand[0].p;
  check('and accepts a card that has none', checkGame(noPrinting).length === 0);
  check('a saved card whose printing is empty text gets no p', !('p' in makeGame({ cards: [{ ...saved('Forest', 2, 5), p: '' }] }, lookup, { random: seededRandom(3) }).zones.hand[0]));
}

// ---- emblems (Kevin, 2026-11-19): a marker in the command zone that stays, made and removed by hand
{
  const game = deepFreeze(makeGame({ cards: [saved('Forest', 2, 20)] }, lookup, { random: seededRandom(5) }));
  const spec = { n: 'Elspeth Emblem', tt: 'Emblem' + EM + 'Elspeth', i: uuid(900) };
  const made = createEmblem(game, spec);
  const emblem = made.game.zones.command.find((card) => card.uid === made.uid);
  check('an emblem is made in the command zone, marked as one, and the old game is not changed', isEmblem(emblem) && emblem.n === 'Elspeth Emblem' && emblem.tapped === false && emblem.turnEntered === null && game.zones.command.length === 0);
  check('the game with an emblem passes the game check, and no card is lost', checkGame(made.game).length === 0 && zoneCounts(made.game).command === 1);
  throws('an emblem cannot be moved to another zone (hand, battlefield, graveyard, exile, library)', () => { for (const zone of ['hand', 'battlefield', 'graveyard', 'exile', 'library', 'sideboard']) moveCard(made.game, made.uid, zone); }, /stays in the command zone/);
  check('it can be "moved" to the command zone, and it stays', moveCard(made.game, made.uid, 'command').zones.command.some((card) => card.uid === made.uid));
  check('removing it takes it out of the game and nothing else', removeEmblem(made.game, made.uid).zones.command.length === 0 && removeEmblem(made.game, made.uid).zones.hand.length === made.game.zones.hand.length);
  throws('a card that is not an emblem cannot be removed that way', () => removeEmblem(made.game, made.game.zones.hand[0].uid), /not an emblem/);
  throws('the type line must start with Emblem, the id must be a Scryfall id, and the name must be there and short', () => { for (const bad of [{ ...spec, tt: 'Token Creature' }, { ...spec, i: 'nope' }, { ...spec, n: '' }, { ...spec, n: 'x'.repeat(61) }]) createEmblem(game, bad); });
  const two = createEmblem(made.game, spec);
  const three = createEmblem(two.game, spec);
  check('a second emblem of the same name is the same card with a count (ec 2, then 3), and there is still one card', two.uid === made.uid && three.game.zones.command.length === 1 && emblemCount(made.game.zones.command[0]) === 1 && emblemCount(two.game.zones.command[0]) === 2 && three.game.zones.command[0].ec === 3 && checkGame(three.game).length === 0);
  check('an emblem of another name is another card', createEmblem(made.game, { ...spec, n: 'Other Emblem' }).game.zones.command.length === 2);
  check('removing one of three leaves two, then one (no count stored), then none', (() => { const a = removeEmblem(three.game, made.uid); const b = removeEmblem(a, made.uid); return a.zones.command[0].ec === 2 && b.zones.command.length === 1 && !('ec' in b.zones.command[0]) && removeEmblem(b, made.uid).zones.command.length === 0; })());
  check('remove all takes every one at once', removeEmblem(three.game, made.uid, { all: true }).zones.command.length === 0);
  throws('at most 99 of one emblem', () => { let g = made.game; for (let n = 0; n < 99; n++) g = createEmblem(g, spec).game; }, /at most 99/);
  check('a real card in the command zone is not an emblem', isEmblem(makeGame({ cards: [saved('Forest', 2, 20), saved('Éowyn', 3, 1, 'commander')] }, lookup, { random: seededRandom(5) }).zones.command[0]) === false && makeGame({ cards: [saved('Forest', 2, 20), saved('Éowyn', 3, 1, 'commander')] }, lookup, { random: seededRandom(5) }).zones.command.length === 1);
}

// ---- only the deck's commanders go in the command zone (List 9, entry 402) ----
{
  const game = deepFreeze(fresh(3));
  const commander = game.zones.command[0];
  const land = game.zones.hand.find((card) => isLandCard(card)) ?? game.zones.hand[0];
  const refused = (run) => { try { run(); return 'moved'; } catch (error) { return error.message; } };
  check('the dealt game knows its commander', commanderUids(game).includes(commander.uid) && mayEnterCommand(game, commander) && !mayEnterCommand(game, land));
  same('a card of the hand is refused, with the reason', refused(() => moveCard(game, land.uid, 'command')), NOT_A_COMMANDER);
  const onField = moveCard(moveCard(game, land.uid, 'battlefield'), commander.uid, 'battlefield');
  same('a card of the battlefield that is not a commander is refused', refused(() => moveCard(onField, land.uid, 'command')), NOT_A_COMMANDER);
  const back = moveCard(onField, commander.uid, 'command');
  check('the commander goes back from the battlefield', back.zones.command.some((card) => card.uid === commander.uid) && checkGame(back).length === 0);
  const graveyard = moveCard(onField, commander.uid, 'graveyard');
  check('...and from the graveyard', moveCard(graveyard, commander.uid, 'command').zones.command.some((card) => card.uid === commander.uid));
  // (an emblem moved to the command zone stays: the emblem checks further down)
  const noCommander = deepFreeze(makeGame({ cards: game.zones.library.slice(0, 1).map((card) => ({ i: card.i, n: card.n, qty: 10, section: 'main' })) }, lookup, { random: seededRandom(1) }));
  same('a game with no commander refuses every card', refused(() => moveCard(noCommander, noCommander.zones.library[0].uid, 'command')), NOT_A_COMMANDER);
  // a live game read back after a refresh (shared/game-sync.mjs joinGame) knows only the cards in the command zone: the commander out on the battlefield was forgotten
  const forgotten = { ...onField, cmd: [] };
  const restored = withDeckCommanders(forgotten, fresh(9));
  same('the deck dealt again gives the commanders back (the same card numbers)', restored.cmd, game.cmd);
  check('...so the commander can go back after a refresh', moveCard(restored, commander.uid, 'command').zones.command.some((card) => card.uid === commander.uid));
  const dealt = fresh(9); const otherDeck = { ...dealt, zones: { ...dealt.zones, command: dealt.zones.command.map((card) => ({ ...card, i: 'another-card' })) } }; // (the saved deck was changed after the game began)
  check('a deck whose commander is a different card now is not used', withDeckCommanders(forgotten, otherDeck) === forgotten);
  check('no deck: the game as it was', withDeckCommanders(forgotten, null) === forgotten);
}

// a note's shape and text size (log entry 419), kept in its type line so the database rules need no change
{
  const { noteLook, noteType, createNotepad, editNotepad } = await import('../shared/zones.mjs');
  same('a plain note is a card-sized note with the middle size, and its type line stays "Note"', [noteLook({ t: 'Note' }), noteType({})], [{ shape: 'card', size: 3 }, 'Note']);
  same('half and quarter notes and sizes 1 to 5 go into the type line and come back out', ['half', 'quarter'].flatMap((shape) => [1, 5].map((size) => noteLook({ t: noteType({ shape, size }) }))), [{ shape: 'half', size: 1 }, { shape: 'half', size: 5 }, { shape: 'quarter', size: 1 }, { shape: 'quarter', size: 5 }]);
  same('...a shape or size that does not exist falls back to the card and the middle size', [noteType({ shape: 'round', size: 9 }), noteLook({ t: 'Note big 7' })], ['Note', { shape: 'card', size: 3 }]);
  same('...and the longest type line fits what the database takes for a token (60 characters)', noteType({ shape: 'quarter', size: 5 }).length <= 60, true);
  const base = { life: 40, turn: 1, nextUid: 5, zones: Object.fromEntries(ZONES.map((zone) => [zone, []])) };
  const made = createNotepad(base, 'Hi', { look: { shape: 'half', size: 4 } });
  const madeCard = made.game.zones.battlefield[0];
  same('createNotepad keeps the shape and size chosen', noteLook(madeCard), { shape: 'half', size: 4 });
  same('editNotepad changes the words and the shape, and keeps the size when only the shape is given', noteLook(editNotepad(made.game, made.uid, 'Bye', { shape: 'quarter' }).zones.battlefield[0]), { shape: 'quarter', size: 4 });
  same('...and with no look given it keeps both', noteLook(editNotepad(made.game, made.uid, 'Bye').zones.battlefield[0]), { shape: 'half', size: 4 });
}
// G: the picked cards on one spot, exactly over each other (List 9, 2026-12-05, log entries 407 and 415)
{
  const card = (uid, px, py, extra = {}) => ({ uid, i: 'x', n: uid, t: 'Creature', m: '', k: [], tapped: false, turnEntered: 1, px, py, ...extra });
  const base = { life: 40, zones: Object.fromEntries(ZONES.map((zone) => [zone, []])) };
  const withField = (cards) => ({ ...base, zones: { ...base.zones, battlefield: cards } });
  const at = (game) => Object.fromEntries([...game.zones.battlefield].sort((x, y) => x.uid.localeCompare(y.uid)).map((c) => [c.uid, [c.px, c.py]]));
  const order = (game) => game.zones.battlefield.map((c) => c.uid);
  const spread = withField([card('c1', 50, 30), card('c2', 7, 0), card('c3', 70, 10), card('c4', 14, 0)]);
  const gathered = gatherCards(spread, ['c1', 'c2', 'c3']);
  same('picked cards all go to the cell of the first in reading order, a card not picked stays', at(gathered), { c1: [7, 0], c2: [7, 0], c3: [7, 0], c4: [14, 0] });
  same('...drawn last, in reading order with the first on top (last in the list)', order(gathered), ['c4', 'c3', 'c1', 'c2']);
  const under = gatherCards(spread, ['c1', 'c2'], 'c1');
  same('...the picked card under the pointer is the spot, and on top', [at(under), order(under)], [{ c1: [50, 30], c2: [50, 30], c3: [70, 10], c4: [14, 0] }, ['c3', 'c4', 'c2', 'c1']]);
  same('...a tapped card goes on the spot too, still tapped', gatherCards(withField([card('c1', 0, 0), card('c2', 40, 20, { tapped: true })]), ['c1', 'c2']).zones.battlefield.map((c) => [c.uid, c.px, c.py, c.tapped]), [['c2', 0, 0, true], ['c1', 0, 0, false]]);
  const one = withField([card('c1', 50, 30), card('c2', 7, 0)]);
  same('one picked card, or none on the battlefield, changes nothing', [at(gatherCards(one, ['c1'])), at(gatherCards(one, ['h5', 'h6']))], [at(one), at(one)]);
  // the Shared view's table (entry 412): its cells run far past the board's, so nothing is put back on the board
  const wide = withField([card('c1', 300, 40), card('c2', 420, 90), card('c3', 500, 40)]);
  same('on the shared table, cells past the board are kept and the spot is the first card', at(gatherCards(wide, ['c2', 'c3'], null, { settle: false })), { c1: [300, 40], c2: [500, 40], c3: [500, 40] });
}

// Notepads (List 9, 2026-12-05, log entry 411)
{
  const { createNotepad, editNotepad, isNotepad, NOTEPAD_ID, MAX_NOTEPAD_TEXT } = await import('../shared/zones.mjs');
  const start = fresh(3);
  const made = createNotepad(start, '  Blockers:   the  2 bears ');
  const pad = made.game.zones.battlefield.find((card) => card.uid === made.uid);
  check('a notepad is a token on the battlefield with its text as its name, cleaned, type Note, and no picture of a real card', isNotepad(pad) && pad.n === 'Blockers: the 2 bears' && pad.t === 'Note' && pad.i === NOTEPAD_ID && pad.tok === true && !pad.sick, JSON.stringify(pad));
  check('...200 characters fit, 201 do not, and an empty one is refused', createNotepad(start, 'a'.repeat(MAX_NOTEPAD_TEXT)).game.zones.battlefield.length === start.zones.battlefield.length + 1 && MAX_NOTEPAD_TEXT === 200);
  throws('...201 characters', () => createNotepad(start, 'a'.repeat(201)), /at most 200/);
  throws('...only spaces', () => createNotepad(start, '   '), /Type the note/);
  check('editing a notepad changes its words and nothing else', JSON.stringify({ ...editNotepad(made.game, made.uid, 'Done').zones.battlefield.find((card) => card.uid === made.uid), n: pad.n }) === JSON.stringify(pad) && editNotepad(made.game, made.uid, 'Done').zones.battlefield.find((card) => card.uid === made.uid).n === 'Done');
  throws('...a card that is not a notepad cannot be edited as one', () => editNotepad(made.game, start.zones.library[0].uid, 'x'), /not a note/);
  check('a notepad that leaves the battlefield is gone, like a token', !Object.values(moveCard(made.game, made.uid, 'graveyard').zones).flat().some((card) => card.uid === made.uid));
  const { packCard, unpackCard } = await import('../shared/game-sync.mjs');
  const long = createNotepad(start, 'b'.repeat(200));
  const back = unpackCard(packCard(long.game.zones.battlefield.find((card) => card.uid === long.uid)));
  check('a 200-character notepad goes through the live table (packed and read back) as a notepad', isNotepad(back) && back.n === 'b'.repeat(200) && back.t === 'Note', JSON.stringify(back));
}

{ // (log entry 491) in a game with no commander list, an emblem in the command zone is not a commander (it took a slot with a tax pill)
  const bare = { ...makeGame({ cards: [], commander: [] }, () => null, { random: seededRandom(1) }), cmd: undefined };
  same('an emblem is never counted as a commander', commanderUids(createEmblem(bare, { n: 'The Ring', tt: 'Emblem', i: '00000000-0000-4000-8000-000000000072' }).game), []);
}
console.log(`All ${checks} zone checks passed.`);
