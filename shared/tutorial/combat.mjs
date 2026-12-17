// The tutorial's combat model (docs/tutorial-plan.md, log entry 532). Plain JavaScript with no browser or network code, tested rule by rule in
// scripts/test-tutorial-combat.mjs. It is NOT a rules engine: it knows only what the tutorial's drills teach, and it is kept apart from the live
// table's shared/combat.mjs so the table cannot change. Rule numbers are from the Comprehensive Rules effective 2026-11-06.
//
// A card here has the game card's shape (shared/zones.mjs) plus the tutorial's own fields: { uid, owner: 'you' | 'opp', n, t, k, pt: "2/2",
// tapped, sick, ct (counters), mp/mt (a change), eo (until end of turn: { p, t, k }), att (the uid of the creature an Equipment is attached to),
// dm (damage marked), dt (dealt damage by a source with deathtouch since the last check), grant (an Equipment's bonus: { p, t, k }), aura (an Aura's: { p, t, k,
// noAttack, noBlock, control }, att is the creature it enchants), ctl (on a creature someone took control of: the uid of the Aura that took it) }.
import { netChange } from '../zones.mjs';
import { KEYWORD_COUNTERS } from '../counter-catalog.mjs';

const word = (text) => String(text).toLowerCase();
export const isCreature = (card) => /\bCreature\b/.test(String(card?.t ?? '').split('—')[0]);
export const isLand = (card) => /\bLand\b/.test(String(card?.t ?? '').split('—')[0]);

// A card's colors (202.2: from the mana symbols in its cost; hybrid and Phyrexian symbols count their colors), or the colors kept on an ability's stack object
// (an ability has its source's colors, 113.7a: the tutorial keeps them as it is activated).
const COLOR_WORDS = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' };
export function colorsOf(card) {
  if (Array.isArray(card?.colors)) return card.colors;
  const found = new Set();
  for (const [, symbol] of String(card?.m ?? '').matchAll(/\{([^}]+)\}/g)) for (const part of symbol.split('/')) if (COLOR_WORDS[part]) found.add(part);
  return Object.keys(COLOR_WORDS).filter((color) => found.has(color));
}
// Protection (702.16): a card spec protection: ['B', 'R'] (from black and from red). The first color of source it is protected from, as a word, or null.
export const protectedFrom = (card, source) => { const color = colorsOf(source).find((each) => (card?.protection ?? []).includes(each)); return color ? COLOR_WORDS[color] : null; };

// The Equipment and Auras attached to a card (cards: every card on the battlefield), and what one of them gives it.
export const attachedTo = (card, cards) => (cards ?? []).filter((each) => each.att === card.uid && (each.grant || each.aura));
const bonusOf = (gear) => gear.grant ?? gear.aura ?? {};
const stopped = (card, cards, what) => attachedTo(card, cards).some((gear) => gear.aura?.[what]); // (Pacifism: "Enchanted creature can't attack or block.")

// Every keyword a card has now, lowercased: printed (k), keyword counters (rule 122.1b), until end of turn (eo.k), and from its Equipment.
export function keywordsOf(card, cards = []) {
  const out = new Set((card?.k ?? []).map(word));
  for (const [key, count] of Object.entries(card?.ct ?? {})) if (KEYWORD_COUNTERS.includes(key) && count > 0) out.add(word(key).replace(/-/g, ' '));
  for (const key of card?.eo?.k ?? []) out.add(word(key).replace(/-/g, ' '));
  for (const gear of attachedTo(card, cards)) for (const key of bonusOf(gear).k ?? []) out.add(word(key));
  return out;
}
export const has = (card, keyword, cards = []) => keywordsOf(card, cards).has(word(keyword));

// Power and toughness now: printed, plus counters and changes (netChange), plus Equipment.
export function statsOf(card, cards = []) {
  const [p, t] = String(card?.pt ?? '0/0').split('/').map((part) => Number.parseInt(part, 10) || 0);
  const net = netChange(card);
  let power = p + net.power;
  let toughness = t + net.toughness;
  for (const gear of attachedTo(card, cards)) { power += bonusOf(gear).p ?? 0; toughness += bonusOf(gear).t ?? 0; }
  return { power, toughness };
}

// 302.6 and 702.10b: a creature attacks only if untapped and not summoning sick, unless it has haste. 702.3b: defender can't attack.
export function attackProblem(card, cards = []) {
  if (!isCreature(card)) return 'Only creatures attack.';
  if (card.tapped) return 'Tapped creatures can’t attack.';
  if (has(card, 'defender', cards)) return 'Defender can’t attack.';
  if (stopped(card, cards, 'noAttack')) return 'Its Aura says it can’t attack.';
  if (card.sick && !has(card, 'haste', cards)) return 'Summoning sick.';
  return null;
}
// 508.1f and 702.20b: attacking taps the creature unless it has vigilance.
export const attackTaps = (card, cards = []) => !has(card, 'vigilance', cards);

// 509.1a: a blocker must be an untapped creature. 702.9b and 702.17b: a flyer can be blocked only by flying or reach.
export function blockProblem(blocker, attacker, cards = []) {
  if (!isCreature(blocker)) return 'Only creatures block.';
  if (blocker.tapped) return 'Tapped creatures can’t block.';
  if (stopped(blocker, cards, 'noBlock')) return 'Its Aura says it can’t block.';
  if (protectedFrom(attacker, blocker)) return `Protection from ${protectedFrom(attacker, blocker)}: can’t block it.`; // 702.16f
  if (has(attacker, 'flying', cards) && !has(blocker, 'flying', cards) && !has(blocker, 'reach', cards)) return 'Needs flying or reach.';
  return null;
}
// 702.111b: menace can't be blocked except by two or more creatures. blocks: { blockerUid: attackerUid }.
export function blocksProblem(blocks, cardOf, cards = []) {
  const count = new Map();
  for (const attacker of Object.values(blocks)) count.set(attacker, (count.get(attacker) ?? 0) + 1);
  for (const [uid, n] of count) if (n === 1 && has(cardOf(uid), 'menace', cards)) return 'Menace needs two blockers.';
  return null;
}

// 702.7b and 702.4b: when a creature in combat has first strike or double strike, there are two combat damage steps.
export function strikeSteps(inCombat, cards = []) {
  return inCombat.some((card) => has(card, 'first strike', cards) || has(card, 'double strike', cards)) ? ['first', 'regular'] : ['regular'];
}
// Whether a creature deals combat damage in a step. first: the uids that had first or double strike as the first damage step began (702.4b).
export function strikesIn(card, step, first, cards = []) {
  const double = has(card, 'double strike', cards);
  if (step === 'first') return double || has(card, 'first strike', cards);
  if (step === 'regular' && first) return !first.has(card.uid) || double;
  return true;
}

// Lethal damage for a blocker from this source: its toughness minus the damage already marked (120.6), at least 0; any damage from deathtouch is
// lethal (702.2c), so 1 when the blocker still needs some.
export function lethalFor(blocker, source, cards = []) {
  const need = Math.max(0, statsOf(blocker, cards).toughness - (blocker.dm ?? 0));
  return need > 0 && has(source, 'deathtouch', cards) ? 1 : need;
}

// How an attacker's damage may go. blockers: the creatures still blocking it (in combat). Returns { kind, ... }:
//   'player': unblocked (510.1b): all to the player.  'none': blocked, no blockers left, no trample (509.1h, 510.1c).
//   'trample-gone': blocked, no blockers left, trample: all to the player (702.19d).  'one': one blocker, no trample: all to it (510.1c).
//   'choose': two or more blockers, or trample: the controller divides it (510.1c, 702.19b).
export function damageRoute(attacker, blocked, blockers, cards = []) {
  if (!blocked) return { kind: 'player' };
  const trample = has(attacker, 'trample', cards);
  if (blockers.length === 0) return { kind: trample ? 'trample-gone' : 'none' };
  if (blockers.length === 1 && !trample) return { kind: 'one', to: blockers[0].uid };
  return { kind: 'choose', trample };
}

// Is a division of an attacker's damage legal? to: { [uid or 'player']: amount }. 510.1c: divided as its controller chooses among the blockers.
// 702.19b: with trample, the player gets damage only once every blocker has been assigned lethal damage. Returns a reason, or null.
export function assignmentProblem(attacker, blockers, to, cards = []) {
  const power = Math.max(0, statsOf(attacker, cards).power);
  const keys = Object.keys(to ?? {});
  const allowed = new Set([...blockers.map((card) => card.uid), 'player']);
  if (keys.some((key) => !allowed.has(key))) return 'Assign only to its blockers.';
  if (keys.some((key) => !Number.isInteger(to[key]) || to[key] < 0)) return 'Whole numbers only.';
  const total = keys.reduce((sum, key) => sum + to[key], 0);
  if (total !== power) return `Assign all ${power}.`;
  const toPlayer = to.player ?? 0;
  if (toPlayer > 0) {
    if (!has(attacker, 'trample', cards)) return 'Only trample hits the player.';
    if (blockers.some((card) => (to[card.uid] ?? 0) < lethalFor(card, attacker, cards))) return 'Lethal to each blocker first.';
  }
  return null;
}

// The division the dummy opponent uses, and the one used when there is no choice: lethal to each blocker in order, then the rest to the
// player with trample, or to the last blocker without it.
export function defaultAssignment(attacker, blockers, cards = []) {
  let left = Math.max(0, statsOf(attacker, cards).power);
  const to = {};
  for (const card of blockers) { const n = Math.min(left, lethalFor(card, attacker, cards)); if (n) to[card.uid] = n; left -= n; }
  if (left > 0) {
    if (has(attacker, 'trample', cards) || blockers.length === 0) to.player = (to.player ?? 0) + left;
    else { const last = blockers[blockers.length - 1].uid; to[last] = (to[last] ?? 0) + left; }
  }
  return to;
}

// Damage to a creature (120.3): marked on it (120.6), or with wither or infect as that many -1/-1 counters, which don't wear off (702.80a, 702.90c,
// 120.3d); deathtouch flags it (702.2b). Changes the card it is given.
export function hurtCreature(target, amount, keywords) {
  if (keywords.has('wither') || keywords.has('infect')) target.ct = { ...(target.ct ?? {}), m: (target.ct?.m ?? 0) + amount };
  else target.dm = (target.dm ?? 0) + amount;
  if (keywords.has('deathtouch')) target.dt = true;
}

// 510.2: all combat damage in a step is dealt at once. hits: [{ source, to: { [uid or 'player']: n }, player: 'you' | 'opp' (the player the source
// would hit), by: the source's controller }]. Damage to a creature is marked on it (hurtCreature), damage to a player takes life, or with infect gives
// poison counters (702.90b), damage from a color a creature has protection from is prevented (702.16e), and lifelink gives the source's controller the
// damage dealt at the same moment (702.15b). Returns { cards (new copies), life: { you, opp } changes, poison: { player: counters added } }.
export function dealDamage(cards, hits) {
  const byUid = new Map(cards.map((card) => [card.uid, { ...card }]));
  const life = {}; // (by player: you, opp, and at a bigger table opp2 and opp3)
  const poison = {};
  for (const { source, to, player, by = source.owner } of hits) {
    let dealt = 0;
    for (const [key, amount] of Object.entries(to)) {
      if (!(amount > 0)) continue;
      if (key === 'player') { if (has(source, 'infect', cards) && !byUid.has(player)) poison[player] = (poison[player] ?? 0) + amount; else life[player] = (life[player] ?? 0) - amount; dealt += amount; continue; } // (a planeswalker attacked is keyed by its uid: infect still removes loyalty from it, 120.3c)
      const target = byUid.get(key);
      if (!target || protectedFrom(target, source)) continue; // (prevented: no damage, so no lifelink either)
      hurtCreature(target, amount, keywordsOf(source, cards));
      dealt += amount;
    }
    if (dealt > 0 && has(source, 'lifelink', cards)) life[by] = (life[by] ?? 0) + dealt;
  }
  return { cards: cards.map((card) => byUid.get(card.uid)), life, poison };
}

// The creatures state-based actions put into a graveyard (704.5f: toughness 0 or less, even indestructible; 704.5g: lethal damage; 704.5h:
// deathtouch damage; 702.12b: indestructible isn't destroyed by either). Returns their uids.
export function deadCreatures(cards) {
  const out = [];
  for (const card of cards) {
    if (!isCreature(card)) continue;
    const { toughness } = statsOf(card, cards);
    if (toughness <= 0) { out.push(card.uid); continue; }
    if (has(card, 'indestructible', cards)) continue;
    if ((card.dm ?? 0) >= toughness || card.dt) out.push(card.uid); // (dt is set only by deathtouch damage dealt, marked or as wither's counters)
  }
  return out;
}

// 514.2: in the cleanup step all damage marked on permanents is removed.
export const healAll = (cards) => cards.map((card) => (card.dm || card.dt ? (({ dm, dt, ...rest }) => rest)(card) : card));
