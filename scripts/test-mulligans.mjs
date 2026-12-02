// Tests for shared/mulligans.mjs: the kinds of mulligan and what each one does to a game.
import { MULLIGANS, MULLIGAN_IDS, DEFAULT_MULLIGAN, readMulligan, mulliganLabel, takeMulligan, bottomOwed, canMulligan, keepHand } from '../shared/mulligans.mjs';
import { makeGame, checkGame, seededRandom } from '../shared/zones.mjs';

let checks = 0;
const fail = (label, detail) => { console.log(`FAILED CHECK: ${label}: ${detail}`); process.exit(1); };
const same = (label, actual, expected) => { checks++; if (JSON.stringify(actual) !== JSON.stringify(expected)) fail(label, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); };
const refused = (label, run, pattern) => { checks++; try { run(); } catch (error) { if (pattern.test(error.message)) return; fail(label, `wrong message: ${error.message}`); } fail(label, 'it did not throw'); };

same('the kinds, Commander first and the default', [MULLIGAN_IDS, DEFAULT_MULLIGAN], [['commander', 'london', 'paris', 'drawthree', 'unlimited'], 'commander']);
same('every kind has a short tip', MULLIGANS.every((m) => m.tip.length > 10 && m.tip.length <= 80), true);
same('an unknown or missing kind reads as Commander', [readMulligan('x'), readMulligan(undefined), readMulligan('constructor'), readMulligan('paris')], ['commander', 'commander', 'commander', 'paris']);
same('labels', ['drawthree', 'nope'].map(mulliganLabel), ['Houston', 'Commander']);

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const deck = { cards: Array.from({ length: 40 }, (_, i) => ({ i: id(i + 1), n: `Card ${i + 1}`, qty: 1, section: 'main' })), commander: [] };
const fresh = (seed = 1) => makeGame(deck, () => ({ t: 'Creature', m: '', k: [] }), { random: seededRandom(seed) });
const run = (kind, times) => { let game = fresh(); const out = []; for (let i = 0; i < times; i++) { const r = takeMulligan(game, kind, { random: seededRandom(10 + i) }); game = r.game; out.push([game.zones.hand.length, r.bottom]); if (checkGame(game).length) fail(`${kind} keeps the game whole`, checkGame(game).join('; ')); } return out; };

same('Commander: the first is free, then 1, 2 to the bottom', run('commander', 3), [[7, 0], [7, 1], [7, 2]]);
same('London: a new 7 and 1, 2, 3 to the bottom', run('london', 3), [[7, 1], [7, 2], [7, 3]]);
same('Paris: 6, 5, 4 cards and nothing to the bottom', run('paris', 3), [[6, 0], [5, 0], [4, 0]]);
same('Unlimited: always 7, nothing to the bottom', run('unlimited', 4), [[7, 0], [7, 0], [7, 0], [7, 0]]);
same('the count of mulligans goes up each time', (() => { let g = fresh(); for (let i = 0; i < 3; i++) g = takeMulligan(g, 'london').game; return g.mulligans; })(), 3);
refused('Paris stops when no smaller hand is left', () => { let g = fresh(); for (let i = 0; i < 7; i++) g = takeMulligan(g, 'paris').game; }, /No smaller hand/);
{
  const before = fresh();
  const r = takeMulligan(before, 'drawthree');
  same('Houston: the first 7 stay, 3 are drawn (a hand of 10) and the player owes 3', [r.game.zones.hand.length, before.zones.hand.every((c) => r.game.zones.hand.some((h) => h.uid === c.uid)), r.bottom, r.kept, checkGame(r.game).length], [10, true, 3, true, 0]);
  same('...it says what to do', r.message, 'Houston: drew 3. Put 3 cards on the bottom.');
  refused('Houston is once only', () => takeMulligan(r.game, 'drawthree'), /once/);
  const picked = r.game.zones.hand.slice(2, 5).map((c) => c.uid);
  const orders = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const kept = keepHand(r.game, 'drawthree', picked, { random: seededRandom(seed) });
    const bottom = kept.zones.library.slice(-3).map((c) => c.uid);
    if (kept.zones.hand.length !== 7 || checkGame(kept).length || [...bottom].sort().join() !== [...picked].sort().join()) fail('Houston keep', JSON.stringify(bottom));
    orders.add(bottom.join());
  }
  same('...keeping puts exactly the 3 picked on the bottom, leaving 7, in a random order (all 6 orders seen in 40 keeps)', orders.size, 6);
}
same('the Commander message says the first is free and later ones say how many to put on the bottom', (() => { const a = takeMulligan(fresh(), 'commander'); return [a.message, takeMulligan(a.game, 'commander').message]; })(), ['Mulligan 1 (free): a new hand of 7 cards.', 'Mulligan 2: a new hand of 7 cards. Put 1 card on the bottom.']);
console.log(`All ${checks} mulligan checks passed.`);

// the opening-hand screen's rules
{
  let checks2 = 0;
  const ok2 = (label, actual, expected) => { checks2++; if (JSON.stringify(actual) !== JSON.stringify(expected)) { console.log(`FAILED CHECK: ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); process.exit(1); } };
  ok2('cards owed after 0 to 3 mulligans: Commander, London, Paris, Houston, Unlimited', ['commander', 'london', 'paris', 'drawthree', 'unlimited'].map((k) => [0, 1, 2, 3].map((m) => bottomOwed(k, m))), [[0, 0, 1, 2], [0, 1, 2, 3], [0, 0, 0, 0], [0, 3, 3, 3], [0, 0, 0, 0]]);
  const g0 = fresh(3);
  const g1 = takeMulligan(g0, 'drawthree').game;
  ok2('Houston can be taken at the start and not after', [canMulligan(g0, 'drawthree'), canMulligan(g1, 'drawthree')], [true, false]);
  let paris = g0; for (let i = 0; i < 6; i++) paris = takeMulligan(paris, 'paris').game;
  ok2('Paris stops at a hand of 1, London never stops', [canMulligan(paris, 'paris'), canMulligan(paris, 'london')], [false, true]);
  const london2 = takeMulligan(takeMulligan(g0, 'london').game, 'london').game;
  const two = london2.zones.hand.slice(0, 2).map((c) => c.uid);
  const kept = keepHand(london2, 'london', two);
  ok2('keeping after 2 London mulligans puts the 2 picked cards on the bottom, in the order picked', [kept.zones.hand.length, kept.zones.library.slice(-2).map((c) => c.uid), checkGame(kept).length], [5, two, 0]);
  ok2('keeping a hand with no mulligan moves nothing', keepHand(g0, 'london').zones.hand.length, 7);
  for (const [label, run, pattern] of [
    ['too few picked is refused', () => keepHand(london2, 'london', two.slice(0, 1)), /Pick 2 cards/],
    ['a card that is not in the hand is refused', () => keepHand(london2, 'london', [two[0], london2.zones.library[0].uid]), /Only cards in your hand/],
    ['picking a card when nothing is owed is refused', () => keepHand(g0, 'unlimited', [g0.zones.hand[0].uid]), /Nothing goes/],
  ]) { checks2++; let msg = null; try { run(); } catch (e) { msg = e.message; } if (!msg || !pattern.test(msg)) { console.log(`FAILED CHECK: ${label}: ${msg}`); process.exit(1); } }
  console.log(`All ${checks2} opening-hand checks passed.`);
}
