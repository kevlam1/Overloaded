// The puzzle solver (docs/puzzles-plan.md, step 3): proves a puzzle is what it says. Its solution wins; every bait line leaves no win at all; and no
// winning line skips one of its key actions (a shortcut). It plays only the moves a player could click (the menus' own list, choicesFor), through the
// lesson engine with the puzzle's opponents answering (shared/puzzles/reactions.mjs). Plain JavaScript, no browser code.
//
// The search goes depth first and remembers each state it has seen with the moves it had left, so the order of equal moves is searched once. A land is
// never a move of its own (tapping one early gains nothing, and mana empties between steps): a spell, an ability or an equip is tried with each smallest
// set of your untapped lands that pays for it (two Mountains are the same, so only which names and how many). A creature or an artifact that makes mana
// stays a move of its own (tapping it has a cost: it can't attack). Spells and abilities are tried only where they can make a difference: a main phase,
// the blockers and first-strike damage steps, a step an opponent's answer waits for, or with something on the stack. (The attackers step only declares
// attackers: a spell there does what it would have done at the end of the first main phase, since nobody acts in between and blocks come after.) (In the other steps
// nothing happens between that moment and the next window, so a spell there does what it would have done a step earlier or later.) There is no move
// limit: a puzzle's turn ends (its fail), so each state is searched once. It gives up after `budget` states.
// Two kinds of moves are never tried, because in this engine they can't help you win (so a puzzle must never need one): aiming something harmful at
// your own side (damage, -X/-X, exile, bounce, tapping, an edict, a Pacifism or a Control Magic on your own creature or on you) or something helpful
// at an opponent's creature (a pump, an Aura that makes it bigger); and casting more while your own spell or ability is on top of the stack (only
// passing: answering an opponent's spell is tried).
import { start, act, locate, playersOf } from '../tutorial/runner.mjs';
import { choicesFor } from '../tutorial/choices.mjs';
import { damageRoute, defaultAssignment, isLand, isCreature, has, statsOf } from '../tutorial/combat.mjs';
import { parseCost, payWithLife } from '../tutorial/effects.mjs';
import { realActions } from './format.mjs';

export const BUDGET = 1000000; // (the 5-star 'Every mana counts' searches about 445,000 positions, about 100 s)
const CHOICE_KINDS = new Set(['keep', 'ward', 'scry', 'surveil']);
// A card's printed data never changes for its uid (2026-12-19: the engine writes only uid-level state such as tapped, dm, eo, ct and att), so the key leaves
// it out of every card object (one with a uid) and is several times shorter. Fields of the same name elsewhere (eo.t, a power change) stay.
const PRINTED = new Set(['i', 'n', 't', 'm', 'ci', 'mn', 'k', 'pt', 'lo', 'spell', 'ability', 'aura', 'grant']);
function leavePrinted(key, value) { return this && this.uid !== undefined && PRINTED.has(key) ? undefined : value; }
const keyOf = (state) => { const { log, said, wrong, ...rest } = state; return JSON.stringify(rest, leavePrinted); };
const everything = (state) => playersOf(state).flatMap((who) => state[who].battlefield);

// Every move you could make now: each card's menu lines, Next, resolving the top of the stack, a damage split when one is needed, and while a
// choice waits (the legend rule, ward, scry, surveil), only its answers.
export function movesOf(state, puzzle) {
  const out = [];
  if (state.choice) {
    if (state.choice.kind === 'legend') for (const ref of state.choice.options) out.push({ kind: 'keep', ref });
    if (state.choice.kind === 'ward') out.push({ kind: 'ward', pay: true }, { kind: 'ward', pay: false });
    if (state.choice.kind === 'scry') out.push({ kind: 'scry', bottom: [] }, { kind: 'scry', bottom: [...(state.choice.cards ?? [])] });
    if (state.choice.kind === 'surveil') out.push({ kind: 'surveil', grave: [] }, { kind: 'surveil', grave: [...(state.choice.cards ?? [])] });
    if (state.choice.kind !== 'ward') return out;
  }
  if (!state.choice && state.stack[0]?.by === 'you') return [{ kind: 'pass' }]; // (your own spell on top: let it resolve)
  for (const card of [...state.you.hand, ...state.you.battlefield, ...state.you.command]) {
    const land = isLand(card) && locate(state, card.uid)?.zone === 'battlefield';
    for (const choice of choicesFor(state, card.uid, puzzle.tools ?? [])) {
      if (land && choice.action.kind === 'tap') continue; // (lands pay for what they are tapped for: waysToDo)
      if (selfDefeating(state, card, choice.action)) continue;
      if (!state.choice || choice.action.kind === 'tap') out.push(choice.action);
    }
  }
  if (state.choice) return out;
  if (!state.stack.length && state.step === 'attackers' && state.active === 'you' && !windowsOf(puzzle).has('attackers')) { // (only declaring attackers)
    // In board order only: an attacker after the last one declared. Nothing answers a single declaration (answers wait for Next into Blockers), so the
    // order can't matter, and each set of attackers is reached once instead of once per order.
    const declared = new Set(Object.keys(state.combat?.attacks ?? {}));
    const last = Math.max(-1, ...state.you.battlefield.map((card, index) => (declared.has(card.uid) ? index : -1)));
    return [...state.you.battlefield.slice(last + 1).flatMap((card) => choicesFor(state, card.uid, puzzle.tools ?? []).filter((choice) => choice.action.kind === 'attack').map((choice) => choice.action)), { kind: 'next' }];
  }
  if (!state.stack.length && !windowsOf(puzzle).has(state.step)) return [{ kind: 'next' }]; // (a quiet step: only moving on)
  if (state.stack.length) out.push({ kind: 'pass' });
  else out.push({ kind: 'next' });
  if (['blockers', 'first-damage'].includes(state.step) && state.combat) { // (510.1c: a damage split, the usual one: lethal to each blocker in order, the rest on)
    const all = everything(state);
    for (const uid of Object.keys(state.combat.attacks)) {
      const found = locate(state, uid);
      const blockers = Object.entries(state.combat.blocks).filter(([, on]) => on === uid).map(([blocker]) => locate(state, blocker)?.card).filter(Boolean);
      if (found?.who === 'you' && found.zone === 'battlefield' && blockers.length && !state.combat.assign?.[uid] && damageRoute(found.card, true, blockers, all).kind === 'choose') {
        out.push({ kind: 'assign', ref: uid, to: defaultAssignment(found.card, blockers, all) });
      }
    }
  }
  return out;
}

// Is this a move that can only hurt you (see the top of this file)? Harmful at your side, or helpful at an opponent's creature.
function selfDefeating(state, card, move) {
  if (!['cast', 'activate'].includes(move.kind) || !move.target) return false;
  const effect = move.kind === 'activate' ? card.ability?.effect : card.spell?.effect;
  const aura = move.kind === 'cast' ? card.aura : null;
  const harmful = Boolean((effect && (effect.damage || effect.exile || effect.bounce || effect.destroy || effect.tap || effect.edict || effect.damageEach || (effect.pump && effect.pump[0] + effect.pump[1] < 0)))
    || (aura && (aura.control || aura.noAttack || aura.noBlock || (aura.p ?? 0) + (aura.t ?? 0) < 0)));
  const helpful = Boolean((effect && effect.pump && effect.pump[0] + effect.pump[1] > 0) || effect?.grant || (aura && ((aura.p ?? 0) + (aura.t ?? 0) > 0)));
  const ours = move.target === 'you' || locate(state, move.target)?.who === 'you';
  const theirs = move.target !== 'you' && !ours && (playersOf(state).includes(move.target) || Boolean(locate(state, move.target)));
  return (harmful && !helpful && ours) || (helpful && !harmful && theirs && !playersOf(state).includes(move.target));
}

// The steps where a spell or an ability can change what happens (see the top of this file), with the puzzle's own answer steps.
const WINDOWS = ['main1', 'blockers', 'first-damage', 'main2'];
const windowCache = new WeakMap();
function windowsOf(puzzle) {
  if (!windowCache.has(puzzle)) windowCache.set(puzzle, new Set([...WINDOWS, ...(puzzle.reactions ?? []).filter((each) => each.when?.kind === 'step').map((each) => each.when.step)]));
  return windowCache.get(puzzle);
}

// ---- paying with lands ----
const COSTED = new Set(['cast', 'activate', 'equip', 'ward']);
// Your untapped lands by name: their uids and the mana each can make (null: its only one).
function landGroups(state) {
  const groups = new Map();
  for (const card of state.you.battlefield) {
    if (!isLand(card) || card.tapped) continue;
    if (!groups.has(card.n)) groups.set(card.n, { name: card.n, uids: [], options: Array.isArray(card.mn) && card.mn.length > 1 ? card.mn : [null] });
    groups.get(card.n).uids.push(card.uid);
  }
  return [...groups.values()];
}
// The ways to pick k mana from these options, order not counting (k of a single option: one way).
function picks(options, k, from = 0) {
  if (k === 0) return [[]];
  const out = [];
  for (let i = from; i < options.length; i++) for (const rest of picks(options, k - 1, i)) out.push([options[i], ...rest]);
  return out;
}
// Every set of land taps, fewest first: { taps, sig } (sig: how many of each name and mana).
function tapSets(state) {
  let sets = [{ taps: [], sig: {} }];
  for (const group of landGroups(state)) {
    const choices = [];
    for (let k = 0; k <= group.uids.length; k++) for (const pick of picks(group.options, k)) choices.push(pick);
    sets = sets.flatMap((set) => choices.map((pick) => {
      const sig = { ...set.sig };
      for (const mana of pick) sig[`${group.name}|${mana}`] = (sig[`${group.name}|${mana}`] ?? 0) + 1;
      return { taps: [...set.taps, ...pick.map((mana, i) => ({ kind: 'tap', ref: group.uids[i], ...(mana ? { mana } : {}) }))], sig };
    }));
  }
  return sets.sort((a, b) => a.taps.length - b.taps.length);
}
// What a move costs in mana ({ generic, R, ... }), or null when the move has none we know of.
function costOf(state, move) {
  const found = locate(state, move.ref);
  const card = found?.card;
  if (!card) return null;
  try {
    if (move.kind === 'cast') return found.zone === 'command' ? null : parseCost(card.m);
    if (move.kind === 'activate') return card.ability ? parseCost(String(card.ability.cost).replace(/\{T\}/g, '').replace(/,/g, '')) : null;
    if (move.kind === 'equip') return card.grant ? parseCost(card.grant.cost) : null;
  } catch { return null; }
  return null;
}
// The pool after these taps (each land's mana: the one chosen, or its only one).
function poolAfter(state, taps) {
  const pool = { ...state.you.pool };
  for (const tap of taps) { const mana = tap.mana ?? locate(state, tap.ref)?.card.mn?.[0]; if (mana) pool[mana] = (pool[mana] ?? 0) + 1; }
  return pool;
}
const within = (small, big) => Object.entries(small).every(([key, n]) => (big[key] ?? 0) >= n);
function tryLine(state, line, puzzle) {
  let now = state;
  try { for (const move of line) { now = act(now, move, puzzle); now.log = []; } } catch (error) { if (error.refused) return null; throw error; } // (the rules never read the log: kept short, it is quicker to copy)
  return now;
}
// The ways to make this move: [{ line, state }]. A move with a cost: once with each smallest set of land taps that pays for it.
export function waysToDo(state, move, puzzle) {
  if (!COSTED.has(move.kind)) { const after = tryLine(state, [move], puzzle); return after ? [{ line: [move], state: after }] : []; }
  const sets = tapSets(state);
  const cost = costOf(state, move);
  if (cost) { // (the cost is known: only the smallest sets of lands that pay it are played)
    const out = [];
    const paid = [];
    for (const { taps, sig } of sets) {
      if (paid.some((smaller) => within(smaller, sig)) || !payWithLife(poolAfter(state, taps), cost, state.you.life)) continue;
      paid.push(sig);
      const after = tryLine(state, [...taps, move], puzzle);
      if (after) out.push({ line: [...taps, move], state: after });
    }
    return out;
  }
  const plain = landGroups(state).every((group) => group.options.length === 1);
  if (plain && sets.length > 1 && !tryLine(state, [...sets[sets.length - 1].taps, move], puzzle)) return []; // (not even with every land: not a move now)
  const out = [];
  const paid = [];
  for (const { taps, sig } of sets) {
    if (paid.some((smaller) => within(smaller, sig))) continue; // (more lands than it needs)
    const after = tryLine(state, [...taps, move], puzzle);
    if (after) { out.push({ line: [...taps, move], state: after }); paid.push(sig); }
  }
  return out;
}

// Does a move match a key action ({ kind, ref }, and target when the key names one)?
export const matchesKey = (move, key) => move.kind === key.kind && move.ref === key.ref && (key.target === undefined || move.target === key.target);

// Search from `state` for a winning line of at most `depth` moves, never making a move `avoid` refuses. { line, nodes, tooBig }.
export function search(state, puzzle, { depth = Infinity, avoid = null, budget = BUDGET } = {}) {
  const seen = new Map(); // key -> the most moves left it was searched with
  let nodes = 0;
  let tooBig = false;
  const go = (now, left) => {
    if (now.done) return [];
    if (now.failed || now.lost || left === 0 || tooBig) return null;
    if (hopeless(now, puzzle)) return null;
    const key = hash53(keyOf(now));
    if ((seen.get(key) ?? -1) >= left) return null;
    seen.set(key, left);
    if (++nodes > budget) { tooBig = true; return null; }
    for (const move of movesOf(now, puzzle)) {
      if (avoid?.(move)) continue;
      for (const way of waysToDo(now, move, puzzle)) {
        const rest = go(way.state, left - 1);
        if (rest) return [...way.line, ...rest];
      }
    }
    return null;
  };
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 0; // (a refused move throws: without a stack trace that is quick, and the search refuses moves all the time)
  try { return { line: go(state, depth), nodes, tooBig }; } finally { Error.stackTraceLimit = limit; }
}

// ---- the optimistic damage count (a puzzle with lethal: ['opp', ...]) ----
// The most damage you could still deal this turn: the burn spells, pings, pumps and hasty creatures you could still pay for, and the power of every
// creature that could still hit a player (before combat: each one that can attack; during combat: each unblocked attacker, or every attacker when
// trample is possible), with every pump on one of them, twice when double strike is possible. Blockers, colors and the opponents' answers are left out,
// and every mana source counts as any color, so it is never too low: a line that can't reach the opponents' life is cut. null when one of your cards
// could do something it doesn't count (then nothing is cut).
const KNOWN = new Set(['pump', 'grant', 'damage', 'destroy', 'exile', 'counter', 'edict', 'tap', 'damageEach', 'bounce', 'gainPower', 'scry']);
// The mana a cost takes: {2} is 2, {R} and {R/G} are 1; {T}, {X} and a Phyrexian {G/P} (2 life pays it) take none.
export const manaValue = (cost) => (String(cost ?? '').match(/\{[^}]*\}/g) ?? []).reduce((sum, symbol) => {
  const inner = symbol.slice(1, -1).toUpperCase();
  if (/^\d+$/.test(inner)) return sum + Number(inner);
  return ['T', 'Q', 'X'].includes(inner) || inner.endsWith('/P') ? sum : sum + 1;
}, 0);
// The mana you could still make: the pool, each untapped land and mana creature (summoning sick ones only when haste is possible), and your land drop.
const manaLeft = (state, all, haste) => Object.values(state.you.pool ?? {}).reduce((sum, each) => sum + each, 0)
  + state.you.battlefield.filter((card) => !card.tapped && (Array.isArray(card.mn) || card.sacMana) && !(isCreature(card) && card.sick && !haste && !has(card, 'haste', all))).length
  + ((state.you.lands ?? 0) < 1 && state.you.hand.some((card) => isLand(card) && Array.isArray(card.mn)) ? 1 : 0);
const MAX_ITEMS = 12; // (more than this and mana is left out: 2^12 sets is the most it tries)
export function damageBound(state) {
  const all = everything(state);
  let doubled = false; let trample = false; let haste = false; let fixed = 0;
  const items = []; // { cost, burn, pump, creature }: what mana could still buy
  const flags = (bonus) => { const k = (bonus?.k ?? []).map((each) => String(each).toLowerCase()); doubled ||= k.includes('double strike'); trample ||= k.includes('trample'); haste ||= k.includes('haste'); };
  const waiting = new Set(state.stack.filter((item) => item.by === 'you').map((item) => item.card.uid)); // (your spells and abilities on the stack: paid already)
  for (const card of [...state.you.hand, ...state.you.command, ...state.stack.filter((item) => item.by === 'you').map((item) => item.card)]) {
    if (isLand(card) || card.ward) continue;
    const cost = waiting.has(card.uid) ? 0 : manaValue(card.m);
    if (card.t === 'Ability') {
      const effect = card.ability?.effect ?? {};
      if (Object.keys(effect).some((key) => !KNOWN.has(key))) return null;
      fixed += effect.damage ?? 0;
      continue;
    }
    const effect = card.spell?.effect;
    if (card.aura) { if (card.aura.control) return null; flags(card.aura); items.push({ cost, pump: Math.max(0, card.aura.p ?? 0) }); continue; }
    if (card.grant) { flags(card.grant); items.push({ cost: cost + manaValue(card.grant.cost), pump: Math.max(0, card.grant.p ?? 0) }); continue; }
    if (effect) {
      if (card.spell.target === 'spell' && !effect.counter) return null; // (a spell that does something to a spell, such as copying it)
      if (Object.keys(effect).some((key) => key === 'draw' ? state.you.library.length > 0 : !KNOWN.has(key))) return null;
      if (effect.grant) flags(effect.grant);
      items.push({ cost, burn: effect.damage && ['any', 'player'].includes(card.spell.target) ? effect.damage : 0, pump: Math.max(0, effect.pump?.[0] ?? 0) + Math.max(0, effect.grant?.p ?? 0) });
      continue;
    }
    if (isCreature(card)) { items.push({ cost, creature: card }); continue; }
    if (card.ability || card.spell?.target === 'spell') return null;
  }
  for (const card of state.you.battlefield) {
    if (card.grant && !card.att) { flags(card.grant); items.push({ cost: manaValue(card.grant.cost), pump: Math.max(0, card.grant.p ?? 0) }); }
    if (card.ability) {
      const effect = card.ability.effect ?? {};
      if (Object.keys(effect).some((key) => !KNOWN.has(key))) return null;
      if (!effect.damage || !['any', 'player'].includes(card.ability.target)) continue;
      if (!/\{T\}/.test(card.ability.cost)) return null; // (an ability without {T} could be used again and again)
      if (!card.tapped) items.push({ cost: manaValue(card.ability.cost), burn: effect.damage });
    }
  }
  for (const card of all) { if (has(card, 'double strike', all)) doubled = true; }
  const strikes = (card) => (doubled || has(card, 'double strike', all) ? 2 : 1);
  const power = (card) => Math.max(0, statsOf(card, all).power);
  let combat = 0; let hitters = 0;
  const pre = state.active === 'you' && ['upkeep', 'draw', 'main1', 'begin-combat', 'attackers'].includes(state.step);
  const during = state.active === 'you' && ['blockers', 'first-damage'].includes(state.step) && state.combat;
  if (pre) {
    const attacking = new Set(Object.keys(state.combat?.attacks ?? {}));
    for (const card of state.you.battlefield.filter(isCreature)) {
      if (!attacking.has(card.uid) && (card.tapped || has(card, 'defender', all) || (card.sick && !has(card, 'haste', all) && !haste))) continue;
      combat += power(card) * strikes(card); hitters++;
    }
  } else if (during) {
    const blocked = new Set([...(state.combat.blocked ?? []), ...Object.values(state.combat.blocks ?? {})]);
    for (const uid of Object.keys(state.combat.attacks ?? {})) {
      const card = locate(state, uid);
      if (card?.zone !== 'battlefield' || card.who !== 'you') continue;
      if (blocked.has(uid) && !trample && !has(card.card, 'trample', all)) continue;
      combat += power(card.card) * (state.step === 'first-damage' ? 1 : strikes(card.card)); hitters++;
    }
  }
  // A creature in your hand adds its power only before combat, and only with haste.
  for (const item of items) if (item.creature) item.attack = pre && (haste || has(item.creature, 'haste', all)) ? Math.max(0, statsOf(item.creature, []).power) * strikes(item.creature) : 0;
  const mult = doubled ? 2 : 1;
  const valueOf = (chosen) => {
    let burn = 0; let pump = 0; let attack = 0; let more = 0;
    for (const item of chosen) { burn += item.burn ?? 0; pump += item.pump ?? 0; if (item.attack) { attack += item.attack; more++; } }
    return burn + attack + (hitters + more ? pump * mult : 0);
  };
  const useful = items.filter((item) => item.burn || item.pump || item.attack);
  if (useful.length > MAX_ITEMS) return fixed + combat + valueOf(useful);
  const mana = manaLeft(state, all, haste);
  let best = 0;
  for (let mask = 0; mask < 1 << useful.length; mask++) {
    let cost = 0;
    const chosen = [];
    for (let i = 0; i < useful.length; i++) if (mask & (1 << i)) { cost += useful[i].cost; chosen.push(useful[i]); }
    if (cost <= mana) best = Math.max(best, valueOf(chosen));
  }
  return fixed + combat + best;
}
const lethalNeed = (state, puzzle) => (puzzle.lethal ?? []).reduce((sum, who) => sum + Math.max(0, state[who]?.life ?? 0), 0);
const hopeless = (state, puzzle) => { if (!puzzle.lethal?.length) return false; const bound = damageBound(state); return bound !== null && bound < lethalNeed(state, puzzle); };

// ---- one pass over the whole turn ----
// A 53-bit hash of a text (cyrb53), so the seen states take little memory.
function hash53(text) {
  let h1 = 0xdeadbeef; let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const ch = text.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}
// Every state reachable this turn, searched once: for each, whether a win is reachable from it, and which key actions some win from it can do without
// (a bit for each key). analyze() returns { at(state): { win, avoidable }, nodes, tooBig }: at() answers for any state (a bait's), searching what is new.
export function analyze(puzzle, { budget = BUDGET } = {}) {
  const keys = keysOf(puzzle);
  const all = (1 << keys.length) - 1;
  const bitOf = (move) => keys.reduce((bits, key, i) => bits | (matchesKey(move, key) ? 1 << i : 0), 0);
  const memo = new Map(); // hash -> (win ? avoidable | 2^30 : 0)
  const WIN = 2 ** 30;
  let nodes = 0;
  let tooBig = false;
  const go = (state) => {
    if (state.done) return WIN + all;
    if (state.failed || state.lost || tooBig || hopeless(state, puzzle)) return 0;
    const key = hash53(keyOf(state));
    const known = memo.get(key);
    if (known !== undefined) return known;
    if (++nodes > budget) { tooBig = true; return 0; }
    memo.set(key, 0);
    let win = false; let avoidable = 0;
    for (const move of movesOf(state, puzzle)) {
      const bit = bitOf(move);
      for (const way of waysToDo(state, move, puzzle)) {
        const got = go(way.state);
        if (got >= WIN) { win = true; avoidable |= (got - WIN) & ~bit; }
      }
      if (win && avoidable === all) break; // (nothing more to learn here)
    }
    const value = win ? WIN + avoidable : 0;
    memo.set(key, value);
    return value;
  };
  const limit = Error.stackTraceLimit;
  const at = (state) => {
    Error.stackTraceLimit = 0;
    try { const value = go(state); return { win: value >= WIN, avoidable: value >= WIN ? value - WIN : 0 }; } finally { Error.stackTraceLimit = limit; }
  };
  return { at, keys, get nodes() { return nodes; }, get tooBig() { return tooBig; } };
}

// Plays a line from the puzzle's start. { state, refused: the move refused, or null }.
export function play(puzzle, line) {
  let state = start(puzzle);
  for (const move of line) {
    try { state = act(state, move, puzzle); } catch (error) { if (error.refused) return { state, refused: { move, reason: error.message } }; throw error; }
  }
  return { state, refused: null };
}

// The key actions: the puzzle's own `key`, or the solution's real actions (kind and card only, so another target for the same card is the same idea).
export const keysOf = (puzzle) => puzzle.key ?? realActions(puzzle).map(({ kind, ref }) => ({ kind, ref }));

// Everything the solver can say about a puzzle: { problems: [short lines], nodes }.
export function certify(puzzle, { budget = BUDGET } = {}) {
  const problems = [];
  const solved = play(puzzle, puzzle.solution ?? []);
  if (solved.refused) problems.push(`the solution is refused at ${JSON.stringify(solved.refused.move)}: ${solved.refused.reason}`);
  else if (!solved.state.done) problems.push('the solution does not win');
  else if (puzzle.lethal?.some((who) => solved.state[who].life > 0)) problems.push('the solution wins with a lethal player still alive (goal and lethal disagree)');
  const run = analyze(puzzle, { budget });
  const root = run.at(start(puzzle));
  if (!run.tooBig && !root.win) problems.push('the search finds no win: the solution uses a move the solver never tries'); // (else nothing below could fail: an empty certificate)
  for (const [n, bait] of (puzzle.bait ?? []).entries()) {
    const tried = play(puzzle, bait.line);
    if (tried.refused) { problems.push(`bait ${n + 1}: its line is refused at ${JSON.stringify(tried.refused.move)}`); continue; }
    if (tried.state.done) { problems.push(`bait ${n + 1}: its line wins`); continue; }
    if (tried.state.step === 'attackers' && Object.keys(tried.state.combat?.attacks ?? {}).length) { problems.push(`bait ${n + 1}: its line stops while attackers are declared (end it before or after; the search declares them in board order)`); continue; }
    if (run.at(tried.state).win && !run.tooBig) problems.push(`bait ${n + 1}: still wins after it, by ${JSON.stringify(search(tried.state, puzzle, { budget }).line)}`);
  }
  if (run.tooBig) problems.push(`too big to search (more than ${budget} states)`);
  else run.keys.forEach((key, i) => {
    if (root.avoidable & (1 << i)) problems.push(`a shortcut without ${key.kind} ${key.ref}: ${JSON.stringify(search(start(puzzle), puzzle, { budget, avoid: (move) => matchesKey(move, key) }).line)}`);
  });
  return { problems, nodes: run.nodes };
}
