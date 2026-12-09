// Combat lanes (Kevin, 2026-12-08: "Do combat lanes, curious how that would look."): a player's attackers are public/{uid}/atk = { n: the table's turn, a: { cN: target } }
// (rules batch 5). A target is a player ('uid') or one of their permanents, a planeswalker or a battle ('uid:cN', the same text as an arrow's target, shared/target-arrows.mjs).
// Attacks count only in turn n, so they are gone when the turn passes, and End combat deletes them. Every page draws them from what is stored. Plain logic (scripts/test-combat.mjs).
import { readTarget, targetKey } from './target-arrows.mjs';

export const MAX_ATTACKERS = 250;
const CARD = /^c[1-9][0-9]{0,5}$/;

// What is stored, for this turn: a Map of card id -> target text, in card-number order (empty for another turn, or when it is damaged).
export function readAttacks(raw, turn) {
  const attacks = new Map();
  if (!raw || typeof raw !== 'object' || raw.n !== turn || !raw.a || typeof raw.a !== 'object') return attacks;
  const cards = Object.keys(raw.a).filter((card) => CARD.test(card) && readTarget(raw.a[card])).sort((x, y) => Number(x.slice(1)) - Number(y.slice(1)));
  for (const card of cards.slice(0, MAX_ATTACKERS)) attacks.set(card, raw.a[card]);
  return attacks;
}

// A Map back to what is stored, or null when nothing attacks (the path is deleted).
export function packAttacks(attacks, turn) {
  if (!attacks || attacks.size === 0) return null;
  return { n: turn, a: Object.fromEntries([...attacks].slice(0, MAX_ATTACKERS)) };
}

// The cards (my card ids) attack the target ({ owner, card? }); when every one of them already attacks it, they stop instead (pressing it again takes it back).
// Returns { attacks, stopped }: a new Map, and whether it was taken back.
export function declareAttack(attacks, cards, target) {
  const text = targetKey(target);
  const next = new Map(attacks);
  const mine = cards.filter((card) => CARD.test(card));
  if (!readTarget(text) || mine.length === 0) return { attacks: next, stopped: false };
  const stopped = mine.every((card) => next.get(card) === text);
  for (const card of mine) { if (stopped) next.delete(card); else next.set(card, text); }
  return { attacks: next, stopped };
}

// Cards that left the battlefield stop attacking (onBattlefield: a Set of my card ids on the battlefield). The same Map when nothing changed.
export function stillAttacking(attacks, onBattlefield) {
  const gone = [...attacks.keys()].filter((card) => !onBattlefield.has(card));
  if (gone.length === 0) return attacks;
  const next = new Map(attacks);
  for (const card of gone) next.delete(card);
  return next;
}

// Every player's attackers this turn, from their public branches, grouped into lanes: one per attacker and target,
// [{ owner, target: { owner, card? }, text, cards: [card ids] }]. players: the uids still in the game (an attack by or on anyone else is not drawn).
export function combatLanes(branches, turn, players) {
  const inGame = new Set(players ?? []);
  const lanes = new Map();
  for (const owner of players ?? []) {
    for (const [card, text] of readAttacks(branches?.[owner]?.atk, turn)) {
      const target = readTarget(text);
      if (target.owner === owner || !inGame.has(target.owner)) continue;
      const key = `${owner}>${text}`;
      if (!lanes.has(key)) lanes.set(key, { owner, target, text, cards: [] });
      lanes.get(key).cards.push(card);
    }
  }
  return [...lanes.values()];
}

// The power coming at each target: a Map of target text -> { power, open, blocked }. power adds up the attackers nobody blocks (a blocked creature deals its damage to the
// blocker, not the player: 2026-12-08, the first screenshot said "Attacked by 2 power" with the only attacker blocked); open and blocked count the attackers.
// powerOf(owner, card) gives a card's power now, or null (a card with none, or a negative power, counts 0); blocked: a Set of 'owner:cN' for the attackers a Block arrow points at.
// Trample is not counted: the table applies no rules.
export function powerAt(lanes, powerOf, blocked = new Set()) {
  const totals = new Map();
  for (const lane of lanes) {
    const entry = totals.get(lane.text) ?? { power: 0, open: 0, blocked: 0 };
    for (const card of lane.cards) {
      if (blocked.has(`${lane.owner}:${card}`)) { entry.blocked++; continue; }
      entry.open++;
      entry.power += Math.max(0, Number(powerOf(lane.owner, card)) || 0);
    }
    totals.set(lane.text, entry);
  }
  return totals;
}

// The words on a target: "Attacked by 9 power"; "Attacked" when the attackers nobody blocks have no power; "Attacked, all blocked" when every attacker is blocked.
export const attackWords = ({ power = 0, open = 0, blocked = 0 } = {}) => (open === 0 && blocked > 0 ? 'Attacked, all blocked' : power > 0 ? `Attacked by ${power} power` : 'Attacked');
