// Combat lanes (Kevin, 2026-12-08: "Do combat lanes, curious how that would look."): a player's attackers are public/{uid}/atk = { n: the table's turn, a: { cN: target } }
// (rules batch 5). A target is a player ('uid') or one of their permanents, a planeswalker or a battle ('uid:cN', the same text as an arrow's target, shared/target-arrows.mjs).
// Attacks count only in turn n, so they are gone when the turn passes, and End combat deletes them. Every page draws them from what is stored. Plain logic (scripts/test-combat.mjs).
import { readTarget, targetKey } from './target-arrows.mjs';
import { ribbonOf } from './ribbon.mjs';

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

// The arrow of one attacking card (Kevin, 2026-12-08: "the arrows seem far too thick ... keep them fairly thin but the arrow point larger", "the tail point should be thinner and
// more pointier", "the arrow points off to the side", one arrow per attacker). From the middle of the card's box to the edge of the target's box, as a curve built backwards from
// the target, so the head always points at the target's middle; several arrows at one target (index of count) fan out round it. Everything is sized from the card's width on
// screen, so the arrows grow and shrink with the cards (zoomed far out they are thin). Returns the ribbon (shared/ribbon.mjs: { body, marks, origin }) with tip and aim
// (the point the head points at), or null.
export const ATTACK_ARROW = { tail: 0, neck: 9, headLength: 36, headWidth: 40, chevronGap: 26, taper: 70, card: 120, fan: 16, single: 10, maxFan: 40, gap: 4 };
const box = (r) => r && [r.left, r.top, r.width, r.height].every(Number.isFinite) && r.width >= 0 && r.height >= 0;
// The ways in for every arrow at one target (2026-12-09, log entry 483: turning by place in the list let two arrows meet when their cards lay at different angles): each card's
// own direction from the target's middle, kept in the order the cards lie round it and spread at least ATTACK_ARROW.fan degrees apart, about their middle; one arrow alone is
// turned ATTACK_ARROW.single degrees. points: the middles of the cards; middle: the target's. Returns one angle (radians) for each point, or null for a point on the middle.
export function wayIn(points, middle) {
  const natural = points.map((p) => (p && Math.hypot(p.x - middle.x, p.y - middle.y) >= 1 ? Math.atan2(p.y - middle.y, p.x - middle.x) : null));
  const known = natural.map((angle, i) => ({ angle, i })).filter((one) => one.angle !== null);
  const out = natural.map(() => null);
  if (known.length === 1) out[known[0].i] = known[0].angle + (ATTACK_ARROW.single * Math.PI) / 180;
  if (known.length < 2) return out;
  const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
  const centre = Math.atan2(known.reduce((s, one) => s + Math.sin(one.angle), 0), known.reduce((s, one) => s + Math.cos(one.angle), 0));
  const sorted = known.map((one) => ({ ...one, rel: wrap(one.angle - centre) })).sort((p, q) => p.rel - q.rel || p.i - q.i);
  const step = (ATTACK_ARROW.fan * Math.PI) / 180;
  const spread = sorted.map((one) => one.rel);
  for (let n = 1; n < spread.length; n += 1) spread[n] = Math.max(spread[n], spread[n - 1] + step);
  const shift = (spread[0] + spread.at(-1)) / 2 - (sorted[0].rel + sorted.at(-1).rel) / 2; // (keeps the fan about the cards' own middle)
  sorted.forEach((one, n) => { out[one.i] = centre + spread[n] - shift; });
  return out;
}
// angle (radians, from the target's middle) is the way the head comes in from, worked out by wayIn for every arrow at one target; without it, the way toward the card turned
// by the arrow's place in the fan (index of count).
export function attackArrowPath(fromBox, toBox, { index = 0, count = 1, phase = 0, angle = null } = {}) {
  if (!box(fromBox) || !box(toBox)) return null;
  const a = { x: fromBox.left + fromBox.width / 2, y: fromBox.top + fromBox.height / 2 };
  const middle = { x: toBox.left + toBox.width / 2, y: toBox.top + toBox.height / 2 };
  const away = Math.hypot(a.x - middle.x, a.y - middle.y);
  if (away < 1) return null;
  // the way the head comes in from: toward the card, turned a little (a fan when several come to one target)
  const turn = (count > 1 ? Math.max(-ATTACK_ARROW.maxFan, Math.min(ATTACK_ARROW.maxFan, (index - (count - 1) / 2) * ATTACK_ARROW.fan)) : ATTACK_ARROW.single) * Math.PI / 180;
  const ux = (a.x - middle.x) / away; const uy = (a.y - middle.y) / away;
  const d = Number.isFinite(angle) ? { x: Math.cos(angle), y: Math.sin(angle) } : { x: ux * Math.cos(turn) - uy * Math.sin(turn), y: ux * Math.sin(turn) + uy * Math.cos(turn) };
  // the tip: where that way leaves the target's box, a few pixels out
  const reach = Math.min(d.x === 0 ? Infinity : (toBox.width / 2 + ATTACK_ARROW.gap) / Math.abs(d.x), d.y === 0 ? Infinity : (toBox.height / 2 + ATTACK_ARROW.gap) / Math.abs(d.y));
  const b = { x: middle.x + d.x * reach, y: middle.y + d.y * reach };
  const length = Math.hypot(a.x - b.x, a.y - b.y);
  if (length < 1) return null;
  const c = { x: b.x + d.x * length * 0.45, y: b.y + d.y * length * 0.45 }; // (on the line from the target's middle through the tip: the curve arrives along it)
  const points = Array.from({ length: 49 }, (_, i) => { const t = i / 48; const v = 1 - t; return { x: v * v * a.x + 2 * v * t * c.x + t * t * b.x, y: v * v * a.y + 2 * v * t * c.y + t * t * b.y }; });
  const k = Math.max(0.35, Math.min(1.1, fromBox.width / ATTACK_ARROW.card));
  const { tail, neck, headLength, headWidth, chevronGap, taper } = ATTACK_ARROW;
  const ribbon = ribbonOf(points, { kind: 'solid', phase, dims: { tail: tail * k, neck: neck * k, headLength: headLength * k, headWidth: headWidth * k, chevronGap: chevronGap * k }, taper: taper * k });
  return ribbon && { ...ribbon, tip: b, aim: middle, route: points, scale: k };
}
