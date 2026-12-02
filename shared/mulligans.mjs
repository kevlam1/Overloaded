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
