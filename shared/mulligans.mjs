// Kinds of mulligan (Kevin, 2026-12-01). The host picks one in the lobby (meta/mulligan); the solo table has its own choice in Settings.
// Plain logic with no browser code (scripts/test-mulligans.mjs). Cards a player must put on the bottom by choice are left to the player
// (as before, with the card buttons); only Draw 3 puts cards on the bottom by itself, because it picks them at random.
import { mulligan, draw, moveCard, HAND_SIZE } from './zones.mjs';

import { MULLIGANS, readMulligan } from './mulligan-kinds.mjs';
export * from './mulligan-kinds.mjs';

const DRAW_THREE = 3;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// Takes the next mulligan of this kind. Returns { game, bottom, message, kept }:
//   bottom: how many cards the player must now put on the bottom themselves (0 when none),
//   kept: true when the hand was kept and cards were only added (Draw 3), so the page does not show the hand going back into the library.
// Throws, in words, when this kind allows no more mulligans. random: () => [0, 1), for the shuffle and Draw 3's pick.
export function takeMulligan(game, kind, { random } = {}) {
  const type = readMulligan(kind);
  const n = game.mulligans + 1; // the number of this mulligan
  if (type === 'drawthree') {
    if (game.mulligans > 0) throw new Error('Draw 3 can be used once.');
    const { game: drawn, drawn: uids } = draw(game, DRAW_THREE);
    const pick = random ?? Math.random;
    const hand = [...drawn.zones.hand];
    const chosen = [];
    for (let i = 0; i < uids.length && hand.length; i++) chosen.push(hand.splice(Math.min(hand.length - 1, Math.floor(pick() * hand.length)), 1)[0].uid);
    let next = drawn;
    for (const uid of chosen) next = moveCard(next, uid, 'library', { position: 'bottom' });
    next = { ...next, mulligans: n };
    return { game: next, bottom: 0, kept: true, message: `Drew ${plural(uids.length, 'card', 'cards')} and put ${plural(chosen.length, 'random card', 'random cards')} on the bottom.` };
  }
  const handSize = type === 'paris' ? HAND_SIZE - n : HAND_SIZE;
  if (handSize < 1) throw new Error('No smaller hand is left to take.');
  const next = mulligan(game, { handSize, ...(random ? { random } : {}) });
  const bottom = type === 'london' ? n : type === 'commander' ? n - 1 : 0;
  const hand = `a new hand of ${plural(next.zones.hand.length, 'card', 'cards')}`;
  const free = type === 'commander' && n === 1 ? ' (free)' : '';
  const message = bottom > 0 ? `Mulligan ${n}${free}: ${hand}. Put ${plural(bottom, 'card', 'cards')} on the bottom.` : `Mulligan ${n}${free}: ${hand}.`;
  return { game: next, bottom, kept: false, message };
}

// How many cards a player owes to the bottom of the library after `mulligans` mulligans of this kind (Draw 3 bottoms its own).
export function bottomOwed(kind, mulligans) {
  const type = readMulligan(kind);
  if (type === 'london') return mulligans;
  if (type === 'commander') return Math.max(0, mulligans - 1);
  return 0;
}

// Whether one more mulligan of this kind is allowed now (Draw 3 is once, Paris stops at a hand of 1).
export function canMulligan(game, kind) {
  try { takeMulligan(game, kind, { random: () => 0 }); return true; } catch { return false; }
}

// Keeps the opening hand (the opening-hand screen, 2026-12-01): the cards picked go to the bottom of the library in the order picked.
// Refuses, in words, a pick that is not exactly the number owed or holds a card that is not in the hand.
export function keepHand(game, kind, uids = []) {
  const owed = bottomOwed(kind, game.mulligans);
  const picked = [...new Set(uids)];
  if (picked.length !== owed) throw new Error(owed ? `Pick ${plural(owed, 'card', 'cards')} for the bottom.` : 'Nothing goes to the bottom.');
  if (!picked.every((uid) => game.zones.hand.some((card) => card.uid === uid))) throw new Error('Only cards in your hand can go to the bottom.');
  return picked.reduce((next, uid) => moveCard(next, uid, 'library', { position: 'bottom' }), game);
}
