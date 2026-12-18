// Damage marked on a creature (Kevin, 2026-12-17, from the tutorial to the tables): the toughness left shows in red, with an "N damage" tag, and it is gone
// when the turn ends (rule 514.2). Plain JavaScript with no browser code, so Node tests can load it (scripts/test-damage.mjs).
//
// Stored as a counter whose key names the table's turn it was dealt in: ct.dmg57 = 2 is 2 damage dealt in turn 57. The database rules already take any counter
// slug, so nothing there changes, and every page stops drawing it once the table's turn is no longer 57, even while its owner is away (the way an effect "until end
// of turn" ends, shared/end-of-turn.mjs). The owner's page drops an old one the next time it starts a turn or marks damage.
import { changeCounter, NUMBER_LIMIT } from './zones.mjs';

const KEY = /^dmg([0-9]{1,6})$/;
export const DAMAGE_ASK = { max: 999, unit: 'damage', title: 'Mark how much damage?', hint: 'Gone when the turn ends.' };

export const isDamageKey = (key) => typeof key === 'string' && KEY.test(key);
export const damageKey = (turn) => `dmg${turn}`;

// The damage on a card in this turn (0 when none, or when it was dealt in an earlier turn).
export function damageOn(card, turn) {
  const count = card?.ct?.[damageKey(turn)];
  return Number.isInteger(count) && count > 0 ? count : 0;
}

// The card as it is drawn: dm is this turn's damage, and no damage counter of any turn is left in ct (so it is never drawn as a counter).
export function withDamage(card, turn) {
  if (!card?.ct || !Object.keys(card.ct).some(isDamageKey)) return card;
  const counts = Object.fromEntries(Object.entries(card.ct).filter(([key]) => !isDamageKey(key)));
  const { ct: _old, dm: _dm, ...rest } = card;
  const dm = damageOn(card, turn);
  return { ...rest, ...(Object.keys(counts).length ? { ct: counts } : {}), ...(dm ? { dm } : {}) };
}

// The game with the damage counters of other turns taken off every battlefield card (a turn starts: shared/zones.mjs beginTurn).
export function dropOldDamage(game, turn) {
  const old = (card) => card.ct && Object.keys(card.ct).some((key) => isDamageKey(key) && key !== damageKey(turn));
  if (!game.zones.battlefield.some(old)) return game;
  const battlefield = game.zones.battlefield.map((card) => {
    if (!old(card)) return card;
    const counts = Object.fromEntries(Object.entries(card.ct).filter(([key]) => !isDamageKey(key) || key === damageKey(turn)));
    const { ct: _old, ...rest } = card;
    return Object.keys(counts).length ? { ...rest, ct: counts } : rest;
  });
  return { ...game, zones: { ...game.zones, battlefield } };
}

// Marks delta more damage on a card this turn (a negative delta takes some off, never below 0). Older damage on it goes first.
export function markDamage(game, uid, delta, turn) {
  if (!Number.isInteger(turn) || turn < 1) throw new Error('There is no turn to mark damage in yet.');
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > NUMBER_LIMIT) throw new Error('Mark damage by a whole number.');
  const card = game.zones.battlefield.find((each) => each.uid === uid);
  if (!card) throw new Error('Only a card on the battlefield can be dealt damage.');
  const cleared = dropOldDamage(game, turn);
  if (delta < 0 && damageOn(card, turn) === 0) return cleared;
  return changeCounter(cleared, uid, damageKey(turn), delta);
}
