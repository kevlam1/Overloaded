// The tutorial's lesson runner (docs/tutorial-plan.md, log entry 532). Plain JavaScript with no browser or network code, so every lesson can be
// played through in Node (scripts/test-tutorial-lessons.mjs). Every action is data ({ kind: 'tap', ref: 'forest' }) and goes through one gate,
// allowed(), so a locked lesson can refuse everything but its next step. Rule numbers are from the Comprehensive Rules effective 2026-11-06.
//
// A lesson: { id, category, level, title, teaches, kind: 'locked' | 'drill' | 'quiz', rules: [{ cr, quote }], cards: { [name]: card spec },
//   setup: { turn, active, step, skipDraw, you: side, opp: side, opp2?: side, opp3?: side, combat: { attacks: { uid: player }, blocks: { uid: uid } } },
//   (opp2 and opp3: a table of three or four players, such as Commander's; the players take turns in that order)
//   steps (locked): [{ say, expect: action, then?: [actions by the dummy] }], goal(state) (drill), fail?(state), react?(state, action) (drill:
//   the dummy's answer), question, choices, answer (quiz), hints, explain, solution: [actions], picture? (the name of the card the lesson list shows) }.
// A side: { name?, life, hand: [cardRef], battlefield: [cardRef], library: [cardRef] (top first), graveyard, command }. A cardRef is a name or
// { ref, name, tapped, sick, ct, eo, att, dm }; ref is the card's id in this lesson (unique), and a name without a ref gets one.
// A card is in the zones of the player who controls it; its owner (card.owner) gets it back when it leaves the battlefield (400.3, 108.4).
import { has, keywordsOf, isCreature, isLand, statsOf, attackProblem, attackTaps, blockProblem, blocksProblem, strikeSteps, strikesIn, damageRoute, assignmentProblem, defaultAssignment, dealDamage, deadCreatures, healAll, hurtCreature, colorsOf, protectedFrom } from './combat.mjs';
import { parseCost, withGeneric, pay, payWithLife, addMana, poolWords } from './effects.mjs';

export const STEPS = ['untap', 'upkeep', 'draw', 'main1', 'begin-combat', 'attackers', 'blockers', 'first-damage', 'damage', 'end-combat', 'main2', 'end', 'cleanup'];
export const STEP_WORDS = { untap: 'Untap', upkeep: 'Upkeep', draw: 'Draw', main1: 'Main 1', 'begin-combat': 'Begin combat', attackers: 'Attackers', blockers: 'Blockers', 'first-damage': 'First strike', damage: 'Damage', 'end-combat': 'End combat', main2: 'Main 2', end: 'End', cleanup: 'Cleanup' };
const MAIN = new Set(['main1', 'main2']);
const ZONES = ['hand', 'battlefield', 'library', 'graveyard', 'exile', 'command', 'stack'];
export const other = (who) => (who === 'you' ? 'opp' : 'you');
// The players at the table, in turn order: you and the opponent, and in a lesson that sets them up, a second and third opponent (2026-12-15, Kevin:
// "re-add the lesson where you can attack more than one player at a commander table"; he chose three practice opponents).
const SEATS = ['you', 'opp', 'opp2', 'opp3'];
export const playersOf = (state) => state.players ?? ['you', 'opp'];
export const opponentsOf = (state, who = 'you') => playersOf(state).filter((each) => each !== who);
const isPlayer = (state, id) => playersOf(state).includes(id);
// What a creature of who's may attack (508.1b): each opponent, and each planeswalker an opponent controls.
export const defendersOf = (state, who = 'you') => opponentsOf(state, who).flatMap((foe) => [foe, ...state[foe].battlefield.filter(isPlaneswalker).map((card) => card.uid)]);
// The player a creature attacks or defends against: the player, or the controller of the planeswalker it attacks
const defendingPlayer = (state, defender) => (isPlayer(state, defender) ? defender : locate(state, defender)?.who ?? null);
// A deep copy of plain data, the same as a trip through JSON (undefined and functions left out of objects, undefined in a list becomes null) but a few
// times faster: the puzzle solver copies the game at every move (shared/puzzles/solver.mjs, 2026-12-19).
function clone(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) { const out = new Array(value.length); for (let i = 0; i < value.length; i++) out[i] = value[i] === undefined || typeof value[i] === 'function' ? null : clone(value[i]); return out; }
  const out = {};
  for (const key of Object.keys(value)) { const item = value[key]; if (item !== undefined && typeof item !== 'function') out[key] = clone(item); }
  return out;
}

// ---- setting up ----
function makeCard(ref, spec, owner, cards, used) {
  const base = typeof ref === 'string' ? { name: ref } : ref;
  const known = cards[base.name];
  if (!known) throw new Error(`Lesson card "${base.name}" is not in the lesson's card table.`);
  let uid = base.ref ?? base.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (used.has(uid)) { let n = 2; while (used.has(`${uid}-${n}`)) n++; uid = `${uid}-${n}`; }
  used.add(uid);
  const { ref: _r, name, ...state } = base;
  return withLoyalty({ uid, owner, n: name, ...clone(known), ...clone(state) });
}
function makeSide(side = {}, owner, cards, used) {
  const out = { life: side.life ?? 20, pool: {}, lands: 0, tax: { ...(side.tax ?? {}) }, casts: {}, ...(side.name ? { name: side.name } : {}), ...(side.poison ? { poison: side.poison } : {}) }; // (poison: counters, 704.5c) // (tax: earlier casts from the command zone, by card id, 903.8)
  for (const zone of ZONES) out[zone] = (side[zone] ?? []).map((ref) => makeCard(ref, null, owner, cards, used));
  delete out.stack;
  return out;
}
export function start(lesson) {
  const used = new Set();
  const setup = lesson.setup ?? {};
  const players = SEATS.filter((who) => who === 'you' || who === 'opp' || setup[who]);
  const state = {
    id: lesson.id, kind: lesson.kind, turn: setup.turn ?? 1, active: setup.active ?? 'you', step: setup.step ?? 'main1', skipDraw: setup.skipDraw === true,
    ...(players.length > 2 ? { players } : {}),
    stack: [], combat: null, at: 0, done: false, lost: null, log: [], said: '', wrong: null,
  };
  for (const who of players) state[who] = makeSide(setup[who], who, lesson.cards ?? {}, used);
  if (setup.combat) state.combat = { attacks: { ...(setup.combat.attacks ?? {}) }, blocks: { ...(setup.combat.blocks ?? {}) }, assign: {}, blocked: [], fs: null };
  for (const action of setup.opening ?? []) perform(state, { by: 'opp', ...action }, lesson); // (what the dummy has done before the lesson starts, such as a spell on the stack)
  state.log = [];
  return finish(state, lesson);
}

// ---- finding cards ----
export function locate(state, uid) {
  for (const who of playersOf(state)) for (const zone of ZONES.filter((z) => z !== 'stack')) {
    const at = state[who][zone].findIndex((card) => card.uid === uid);
    if (at >= 0) return { who, zone, at, card: state[who][zone][at] };
  }
  const at = state.stack.findIndex((item) => item.card.uid === uid);
  return at >= 0 ? { who: state.stack[at].by, zone: 'stack', at, card: state.stack[at].card } : null;
}
export const battlefield = (state) => playersOf(state).flatMap((who) => state[who].battlefield);
export const statsNow = (state, uid) => { const found = locate(state, uid); return found ? statsOf(found.card, battlefield(state)) : null; };
const fail = (reason) => { const error = new Error(reason); error.refused = true; throw error; };
function take(state, uid) { // removes a card from wherever it is; returns it
  const found = locate(state, uid);
  if (!found) fail('No such card.');
  if (found.zone === 'stack') { state.stack.splice(found.at, 1); return found.card; }
  state[found.who][found.zone].splice(found.at, 1);
  return found.card;
}
// 306.5b: a planeswalker has loyalty counters equal to its printed loyalty (lo, from the card list) as it enters; 306.5c: its loyalty is that number.
export const isPlaneswalker = (card) => /\bPlaneswalker\b/.test(card?.t ?? '');
const withLoyalty = (card) => (isPlaneswalker(card) && Number.isInteger(card.lo) && card.ct?.loyalty === undefined ? { ...card, ct: { ...(card.ct ?? {}), loyalty: card.lo } } : card);
export const loyaltyOf = (card) => card?.ct?.loyalty ?? 0;
export const isLegendary = (card) => /\bLegendary\b/.test(card?.t ?? '');
function hurtWalker(card, amount) { card.ct = { ...(card.ct ?? {}), loyalty: Math.max(0, loyaltyOf(card) - amount) }; } // 120.3c: damage to a planeswalker removes that many loyalty counters
const cleanLeaving = ({ tapped, sick, dm, dt, eo, att, ct, ...card }) => card; // (400.7: a card that changes zones forgets what happened to it)
function put(state, card, zone, { top = true } = {}) {
  if (card.token && zone !== 'battlefield') return; // (704.5d, 111.8: a token that leaves the battlefield ceases to exist)
  const next = zone === 'battlefield' ? card : cleanLeaving(card);
  if (top) state[card.owner][zone].unshift(next); else state[card.owner][zone].push(next);
}

// ---- the actions ----
// Each takes a copy of the state and changes it, or throws a refusal with a few words. by: whose action it is ('you' unless the dummy's).
const ACTIONS = {
  draw(state, { by }) { // 504.1: once, in your own draw step (Next into the draw step draws by itself; a lesson that starts in the draw step lets you do it)
    if (state.active !== by || state.step !== 'draw' || state.drawn) fail('You draw once, in your draw step.');
    const card = state[by].library.shift();
    if (!card) fail('Your library is empty.');
    state[by].hand.push(card);
    state.drawn = true;
    return `Drew ${card.n}.`;
  },
  play(state, { by, ref }) { // 305.1, 305.2, 116.2a: one land in your main phase, stack empty; a special action, no stack
    const found = locate(state, ref);
    if (!found || found.who !== by || found.zone !== 'hand') fail('Not in your hand.');
    if (!isLand(found.card)) fail('Cast spells instead.');
    if (state.active !== by || !MAIN.has(state.step) || state.stack.length) fail('Lands: your main phase only.');
    if (state[by].lands >= 1) fail('One land per turn.');
    state[by].lands += 1;
    const card = take(state, ref);
    state[by].battlefield.push({ ...card, tapped: false });
    return `Played ${card.n}.`;
  },
  tap(state, { by, ref, mana }) {
    const found = locate(state, ref);
    if (!found || found.who !== by || found.zone !== 'battlefield') fail('Not on your battlefield.');
    const card = found.card;
    if (card.tapped) fail('Already tapped.');
    const makes = card.sacMana ? ['W', 'U', 'B', 'R', 'G'] : Array.isArray(card.mn) ? card.mn : null; // (sacMana: a Treasure, one mana of any color)
    if (isCreature(card) && card.sick && !has(card, 'haste', battlefield(state))) fail('Summoning sick.'); // 302.6: a creature's {T} abilities wait too (on the table, tapping a creature stands for one)
    card.tapped = true;
    if (!makes) return `Tapped ${card.n}.`;
    const symbols = makes.length === 1 ? makes[0] : makes.includes(mana) ? mana : fail('Pick a color.');
    state[by].pool = addMana(state[by].pool, symbols); // 605.3b: a mana ability doesn't use the stack
    if (card.sacMana) { put(state, take(state, ref), 'graveyard'); return `Sacrificed ${card.n}: ${poolWords(addMana({}, symbols))}.`; } // (a Treasure: "{T}, Sacrifice this token: Add one mana of any color", 111.10a; a token then ceases to exist, 111.7)
    return `Tapped ${card.n}: ${poolWords(addMana({}, symbols))}.`;
  },
  untap(state, { by, ref }) {
    const found = locate(state, ref);
    if (!found || found.who !== by || found.zone !== 'battlefield') fail('Not on your battlefield.');
    if (!found.card.tapped) fail('Already untapped.');
    found.card.tapped = false;
    return `Untapped ${found.card.n}.`;
  },
  cast(state, { by, ref, target, free }) {
    const found = locate(state, ref);
    if (!found || found.who !== by || !['hand', 'command'].includes(found.zone)) fail('Not in your hand.');
    const card = found.card;
    if (isLand(card)) fail('Play lands instead.');
    const quick = card.spell?.speed === 'instant' || has(card, 'flash');
    if (!quick && (state.active !== by || !MAIN.has(state.step) || state.stack.length)) fail('Main phase, empty stack.'); // 307.1, 117.1a
    if (card.spell?.target) targetProblem(state, card.spell.target, by, target, true, card);
    let lifePaid = 0;
    if (!free) {
      const tax = found.zone === 'command' ? 2 * (state[by].tax[ref] ?? 0) : 0; // 903.8: {2} more for each earlier cast from the command zone
      const paid = payWithLife(state[by].pool, withGeneric(parseCost(card.m), tax), state[by].life); // ({G/P}: its mana, or 2 life, 107.4f)
      if (!paid) fail('Not enough mana.');
      state[by].pool = paid.pool;
      state[by].life -= paid.life;
      lifePaid = paid.life;
    }
    if (found.zone === 'command') state[by].tax[ref] = (state[by].tax[ref] ?? 0) + 1;
    take(state, ref);
    state.stack.unshift({ by, card, target: target ?? null }); // 405.2: on top of everything already there
    const warded = wardTrigger(state, by, card.uid, target);
    return `Cast ${card.n}${target ? ` at ${nameOf(state, target)}` : ''}${lifePaid ? `, paying ${lifePaid} life` : ''}.${warded}`;
  },
  // An activated ability ("{T}: This creature deals 1 damage to any target", 602.1): its card spec says ability: { cost, target, effect, label }.
  // It goes on the stack as an object that is not a card (113.7a: on its own, apart from its source); a creature's {T} ability waits for
  // summoning sickness unless it has haste (602.5a), and a tapped permanent can't pay {T} (118.3).
  activate(state, { by, ref, target }) {
    const found = locate(state, ref);
    if (!found || found.who !== by || found.zone !== 'battlefield') fail('Not on your battlefield.');
    const card = found.card;
    const ability = card.ability ?? fail('No ability to use.');
    const taps = /\{T\}/.test(ability.cost);
    if (taps && card.tapped) fail('Already tapped.');
    if (taps && isCreature(card) && card.sick && !has(card, 'haste', battlefield(state))) fail('Summoning sick.');
    if (ability.target) targetProblem(state, ability.target, by, target, true, card);
    const left = pay(state[by].pool, parseCost(ability.cost.replace(/\{T\}/g, '')));
    if (!left) fail('Not enough mana.');
    state[by].pool = left;
    if (taps) card.tapped = true;
    state.abilities = (state.abilities ?? 0) + 1;
    // what the source is now, kept for when it resolves: if the source has left by then, its last known information is used (113.7a)
    const known = { k: [...keywordsOf(card, battlefield(state))] };
    const uid = `${ref}-ability-${state.abilities}`;
    state.stack.unshift({ by, card: { uid, n: `${card.n}’s ability`, i: card.i, t: 'Ability', owner: by, source: ref, known, colors: colorsOf(card), ability }, target: target ?? null }); // (colors: its source's, for protection, 702.16b)
    return `${card.n}: ${ability.label}${target ? ` at ${nameOf(state, target)}` : ''}.${wardTrigger(state, by, uid, target)}`;
  },
  pass(state) { // 405.5: both players pass, so the top of the stack resolves
    const item = state.stack.shift();
    if (!item) fail('The stack is empty.');
    return resolve(state, item);
  },
  attack(state, { by, ref, target }) { // target: the player attacked; needed only at a table of three or more (802.1, 506.2)
    if (state.step !== 'attackers' || state.active !== by) fail('Attack in your attack step.');
    const found = locate(state, ref);
    if (!found || found.who !== by || found.zone !== 'battlefield') fail('Not on your battlefield.');
    state.combat ??= { attacks: {}, blocks: {}, assign: {}, blocked: [], fs: null };
    if (state.combat.attacks[ref]) fail('Already attacking.');
    const problem = attackProblem(found.card, battlefield(state));
    if (problem) fail(problem === 'Summoning sick.' && found.card.owner !== by ? 'Just taken: can’t attack yet.' : problem); // (302.6: not under your control since your turn began)
    const foes = opponentsOf(state, by);
    const choices = defendersOf(state, by);
    const defender = target ?? (choices.length === 1 ? choices[0] : fail(foes.length > 1 ? 'Pick a player to attack.' : 'Pick what it attacks.'));
    if (!choices.includes(defender)) fail('Attack an opponent.');
    state.combat.attacks[ref] = defender;
    if (attackTaps(found.card, battlefield(state))) found.card.tapped = true;
    return `${found.card.n} attacks${choices.length > 1 ? ` ${nameOf(state, defender)}` : ''}${attackTaps(found.card, battlefield(state)) ? '' : ' (vigilance: stays untapped)'}.`;
  },
  block(state, { by, ref, on }) {
    if (state.step !== 'blockers' || state.active === by) fail('Block in their attack.');
    const found = locate(state, ref);
    if (!found || found.who !== by || found.zone !== 'battlefield') fail('Not on your battlefield.');
    if (!state.combat?.attacks[on]) fail('That isn’t attacking.');
    if (defendingPlayer(state, state.combat.attacks[on]) !== by) fail('It isn’t attacking you.'); // (509.1a: a defending player blocks the creatures attacking them or their planeswalkers)
    if (state.combat.blocks[ref]) fail('Already blocking.');
    const problem = blockProblem(found.card, locate(state, on).card, battlefield(state));
    if (problem) fail(problem);
    state.combat.blocks[ref] = on;
    return `${found.card.n} blocks ${nameOf(state, on)}.`;
  },
  assign(state, { by, ref, to }) { // 510.1c, 702.19b: the attacker's controller divides its damage
    if (!['blockers', 'first-damage'].includes(state.step)) fail('Assign before damage.');
    const found = locate(state, ref);
    if (!found || found.who !== by || !state.combat?.attacks[ref]) fail('Not your attacker.');
    const blockers = blockersOf(state, ref);
    const route = damageRoute(found.card, blockedNow(state, ref), blockers, battlefield(state));
    if (route.kind !== 'choose') fail('Nothing to choose.');
    const problem = assignmentProblem(found.card, blockers, to, battlefield(state));
    if (problem) fail(problem);
    state.combat.assign[ref] = { ...to };
    return `${found.card.n}: ${Object.entries(to).filter(([, n]) => n > 0).map(([key, n]) => `${n} to ${key === 'player' ? 'the player' : nameOf(state, key)}`).join(', ')}.`;
  },
  next(state) {
    if (state.stack.length) fail('Resolve the stack first.');
    return advance(state);
  },
  move(state, { by, ref, to, bottom = false }) {
    const found = locate(state, ref);
    if (!found || found.who !== by) fail('Not your card.');
    if (!['hand', 'battlefield', 'graveyard', 'exile', 'library', 'command'].includes(to)) fail('Not a zone.');
    if (to === 'command' && !found.card.commander) fail('Only your commander.'); // (903.9a/b: a commander may go back to the command zone)
    if (found.zone === to) fail(`Already in ${to === 'library' ? 'your library' : `the ${to}`}.`);
    if (to === 'battlefield' && /Instant|Sorcery/.test(found.card.t ?? '')) fail('Only permanents go there.'); // (304.4, 307.4)
    const card = take(state, ref);
    put(state, card, to, { top: !bottom }); // (bottom: the table's "Bottom of library")
    return `Moved ${card.n} to ${to === 'library' ? `the ${bottom ? 'bottom' : 'top'} of your library` : to}.`;
  },
  // The table's own tools (the "Using the table" lessons, 2026-12-17): on a real table a player does these by hand, from the menus. Only a lesson whose
  // tools list names them allows them (TOOL_OF, in allowed); the other lessons keep their menus to real moves of the game.
  counter(state, { by, ref }) { // the card menu's "+1/+1 counter" (122.1a)
    const found = locate(state, ref);
    if (!found || found.who !== by || found.zone !== 'battlefield' || !isCreature(found.card)) fail('Your creature only.');
    found.card.ct = { ...(found.card.ct ?? {}), p: (found.card.ct?.p ?? 0) + 1 };
    return `A +1/+1 counter on ${found.card.n}.`;
  },
  copy(state, { by, ref }) { // the card menu's "Exact copy": a token copy of it on your battlefield (111.1, 707.2)
    const found = locate(state, ref);
    if (!found || found.who !== by || found.zone !== 'battlefield') fail('Not on your battlefield.');
    state.copies = (state.copies ?? 0) + 1;
    const { att: _att, dm: _dm, dt: _dt, eo: _eo, ct: _ct, tapped: _tapped, ...card } = clone(found.card);
    state[by].battlefield.push({ ...card, uid: `${ref}-copy-${state.copies}`, owner: by, token: true, tapped: false, ...(isCreature(card) ? { sick: true } : {}) });
    return `Made a token copy of ${found.card.n}.`;
  },
  token(state, { by, name }, lesson) { // the battlefield menu's "Create token" (111.1), from the lesson's own list
    if (!(lesson.tokens ?? []).includes(name)) fail('Not a token here.');
    state.copies = (state.copies ?? 0) + 1;
    const known = clone(lesson.cards[name]);
    state[by].battlefield.push({ ...known, n: name, uid: `token-${state.copies}`, owner: by, token: true, tapped: false, ...(isCreature(known) ? { sick: true } : {}) });
    return `Created a ${name} token.`;
  },
  library(state, { by, what, count = 1 }) { // the library menu's Scry, Surveil, and "Move top X cards" > Graveyard (mill)
    const library = state[by].library;
    if (!library.length) fail('Your library is empty.');
    if (!Number.isInteger(count) || count < 1) fail('A whole number.');
    if (what === 'mill') { const milled = library.splice(0, count); for (const card of milled) put(state, card, 'graveyard'); return `Milled ${milled.map((card) => card.n).join(', ')}.`; } // (701.17a)
    if (what !== 'scry' && what !== 'surveil') fail('Not a library action.');
    if (count > 1) fail('One card at a time here.'); // (the panel shows one card; the table's window sorts several)
    state.choice = { kind: what, who: by, cards: library.slice(0, count).map((card) => card.uid), draw: 0 };
    return `${what === 'scry' ? 'Scry' : 'Surveil'} ${count}.`;
  },
  surveil(state, { by, grave = [] }) { // 701.25a: any number of the cards looked at go to the graveyard, the rest stay on top
    const choice = state.choice;
    if (choice?.kind !== 'surveil' || choice.who !== by) fail('Nothing to surveil.');
    if (!grave.every((uid) => choice.cards.includes(uid))) fail('Only the cards you looked at.');
    for (const uid of grave) put(state, take(state, uid), 'graveyard');
    delete state.choice;
    return `Surveil: ${grave.length ? 'to the graveyard' : 'kept on top'}.`;
  },
  sacrifice(state, { by, ref }) { // 701.21a: not destroyed, so indestructible doesn't help
    const found = locate(state, ref);
    if (!found || found.who !== by || found.zone !== 'battlefield') fail('Not on your battlefield.');
    put(state, take(state, ref), 'graveyard');
    return `Sacrificed ${found.card.n}.`;
  },
  equip(state, { by, ref, on, free }) { // 702.6a: sorcery speed, your creature
    const gear = locate(state, ref);
    const body = locate(state, on);
    if (!gear || gear.who !== by || gear.zone !== 'battlefield' || !gear.card.grant) fail('Not your Equipment.');
    if (!body || body.who !== by || body.zone !== 'battlefield' || !isCreature(body.card)) fail('Your creature only.');
    if (state.active !== by || !MAIN.has(state.step) || state.stack.length) fail('Main phase, empty stack.');
    if (!free) { const left = pay(state[by].pool, parseCost(gear.card.grant.cost ?? '{0}')); if (!left) fail('Not enough mana.'); state[by].pool = left; }
    gear.card.att = on;
    return `Equipped ${body.card.n}.`;
  },
  keep(state, { by, ref }) { // 704.5j: the legend rule; its controller chooses one, and the rest go to their owners' graveyards (no one can respond: it is a state-based action)
    const choice = state.choice;
    if (choice?.kind !== 'legend' || choice.who !== by) fail('Nothing to choose.');
    if (!choice.options.includes(ref)) fail('Pick one of them.');
    const name = locate(state, ref).card.n;
    for (const uid of choice.options.filter((each) => each !== ref)) put(state, take(state, uid), 'graveyard');
    delete state.choice;
    return `Kept one ${name}; the other goes to the graveyard.`;
  },
  ward(state, { by, pay: paying }) { // 702.21a: pay the ward cost, or the spell or ability is countered (mana abilities may be activated meanwhile, 605.3a)
    const choice = state.choice;
    if (choice?.kind !== 'ward' || choice.who !== by) fail('Nothing to pay.');
    if (paying) {
      const left = pay(state[by].pool, parseCost(`{${choice.cost}}`));
      if (!left) fail(`Tap for {${choice.cost}} first.`);
      state[by].pool = left;
      delete state.choice;
      return `Paid {${choice.cost}} for ward.`;
    }
    delete state.choice;
    return counterForWard(state, choice.spell);
  },
  scry(state, { by, bottom = [] }) { // 701.22a: any number of the cards looked at go to the bottom, the rest stay on top; then the spell's draw (Opt: "Scry 1. Draw a card.")
    const choice = state.choice;
    if (choice?.kind !== 'scry' || choice.who !== by) fail('Nothing to scry.');
    if (!bottom.every((uid) => choice.cards.includes(uid))) fail('Only the cards you looked at.');
    for (const uid of bottom) { const at = state[by].library.findIndex((card) => card.uid === uid); state[by].library.push(...state[by].library.splice(at, 1)); }
    delete state.choice;
    const drawn = [];
    for (let n = 0; n < choice.draw; n++) { const top = state[by].library.shift(); if (top) { state[by].hand.push(top); drawn.push(top.n); } }
    return `Scry: ${bottom.length ? 'to the bottom' : 'kept on top'}.${drawn.length ? ` Drew ${drawn.join(', ')}.` : ''}`;
  },
  life(state, { by, who = by, delta }) {
    if (!Number.isInteger(delta) || delta === 0) fail('A whole number.');
    state[who].life += delta;
    return `${who === 'you' ? 'You' : state[who].name ?? 'They'}: ${state[who].life} life.`;
  },
  look(state, { part }, lesson) { // a study lesson (Read a card): a click on one part of the card shown large; nothing in the game changes
    const found = lesson.study?.parts.find((each) => each.id === part) ?? fail('Nothing to look at here.');
    if ((state.looked ?? []).includes(part)) fail('Already found.');
    state.looked = [...(state.looked ?? []), part];
    return `${found.tag}.`;
  },
  answer(state, { pick }, lesson) {
    if (lesson.kind !== 'quiz') fail('No question here.');
    if (pick === lesson.answer) { state.wrong = null; state.answered = true; return 'Right.'; }
    state.wrong = pick;
    return 'Not quite.';
  },
};

const nameOf = (state, uid) => (uid === 'you' ? 'you' : isPlayer(state, uid) ? state[uid].name ?? 'them' : locate(state, uid)?.card.n ?? uid);
const blockersOf = (state, attacker) => Object.entries(state.combat?.blocks ?? {}).filter(([blocker, on]) => on === attacker && locate(state, blocker)?.zone === 'battlefield').map(([blocker]) => locate(state, blocker).card);
const blockedNow = (state, attacker) => state.combat?.blocked.includes(attacker) || Object.values(state.combat?.blocks ?? {}).includes(attacker);

// 702.11b: hexproof stops the opponents' spells; 702.18a: shroud stops everyone's. A target must still be there (608.2b).
// want: what the spell or ability targets ('creature', 'player', 'any', 'spell'). Counterspell's "target spell" can't pick an ability (701.6a counters
// spells and abilities, but the card says spell).
function targetProblem(state, want, by, target, refuse, source = null) {
  const reason = (() => {
    if (want === 'player') return isPlayer(state, target) ? null : 'Pick a player.';
    if (want === 'spell') return state.stack.some((item) => item.card.uid === target && !item.card.ability) ? null : 'Pick a spell.';
    if (want === 'any' && isPlayer(state, target)) return null;
    const found = locate(state, target);
    const walker = want === 'any' && found?.zone === 'battlefield' && isPlaneswalker(found.card); // (115.4: any target is a creature, player, planeswalker or battle)
    if (!found || found.zone !== 'battlefield' || !(isCreature(found.card) || walker)) return 'Pick a creature.';
    if (has(found.card, 'shroud', battlefield(state))) return 'Shroud: can’t be targeted.';
    if (found.who !== by && has(found.card, 'hexproof', battlefield(state))) return 'Hexproof: not by you.';
    if (source && protectedFrom(found.card, source)) return `Protection from ${protectedFrom(found.card, source)}.`; // 702.16b
    return null;
  })();
  if (reason && refuse) fail(reason);
  return reason;
}

function resolve(state, { by, card, target }) {
  if (card.ward) return resolveWard(state, card);
  if (card.ability) return resolveAbility(state, { by, card, target });
  const spell = card.spell;
  if (card.aura) return resolveAura(state, { by, card, target });
  if (!spell) { // a permanent spell: onto the battlefield under its caster's control (a creature is summoning sick, 302.6)
    state[by].battlefield.push(withLoyalty({ ...card, tapped: false, ...(isCreature(card) ? { sick: true } : {}) }));
    return `${card.n} resolves.`;
  }
  if (spell.target && targetProblem(state, spell.target, by, target, false, card)) { // 608.2b: every target illegal: it doesn't resolve
    put(state, card, 'graveyard');
    return `${card.n} has no legal target.`;
  }
  const effect = spell.effect ?? {};
  const victim = target && !isPlayer(state, target) ? locate(state, target)?.card : null;
  let words = `${card.n} resolves.`;
  if (effect.pump || effect.grant) {
    const eo = victim.eo ?? {};
    if (effect.pump) { eo.p = (eo.p ?? 0) + effect.pump[0]; eo.t = (eo.t ?? 0) + effect.pump[1]; }
    if (effect.grant) eo.k = [...new Set([...(eo.k ?? []), ...effect.grant])];
    victim.eo = eo;
  }
  if (Number.isInteger(effect.damage)) {
    if (isPlayer(state, target)) hurtPlayer(state, target, effect.damage, keywordsOf(card));
    else if (isPlaneswalker(victim)) hurtWalker(victim, effect.damage);
    else if (!protectedFrom(victim, card)) hurtCreature(victim, effect.damage, keywordsOf(card)); // (protection prevents it, 702.16e)
  }
  if (Number.isInteger(effect.damageEach)) { // (no target: every creature on the battlefield, each player's own included, 115.10a)
    for (const each of battlefield(state).filter(isCreature)) if (!protectedFrom(each, card)) hurtCreature(each, effect.damageEach, keywordsOf(card)); // (no target, but protection still prevents the damage, 702.16e)
    words = `${card.n}: ${effect.damageEach} damage to each creature.`;
  }
  if (effect.tap && victim) { victim.tapped = true; words = `${card.n} taps ${victim.n}.`; } // (a tapped attacker stays attacking, 506.4)
  if (effect.destroy && !has(victim, 'indestructible', battlefield(state))) put(state, take(state, victim.uid), 'graveyard');
  if (effect.bounce && victim) { put(state, take(state, victim.uid), 'hand'); words = victim.token ? `${victim.n} is a token: it ceases to exist.` : `${victim.n} goes back to its owner’s hand.`; } // (Unsummon; a token that leaves the battlefield ceases to exist, 704.5d, 111.8)
  if (effect.exile) {
    const power = statsOf(victim, battlefield(state)).power;
    const owner = victim.owner;
    put(state, take(state, victim.uid), 'exile');
    if (effect.gainPower) state[owner].life += Math.max(0, power);
  }
  if (effect.counter) { const countered = state.stack.find((item) => item.card.uid === target); if (countered) { take(state, target); put(state, countered.card, 'graveyard'); words = `${countered.card.n} is countered.`; } }
  if (effect.edict) { // the dummy, or the player named by the lesson, sacrifices its first creature
    const pick = state[target].battlefield.find((each) => isCreature(each));
    if (pick) { put(state, take(state, pick.uid), 'graveyard'); words = `${target === 'you' ? 'You' : state[target].name ?? 'They'} sacrificed ${pick.n}.`; }
  }
  if (Number.isInteger(effect.scry)) { // (the draw waits for the scry: state.choice, then the scry action draws)
    const cards = state[by].library.slice(0, effect.scry).map((each) => each.uid);
    put(state, card, 'graveyard');
    if (by === 'you' && cards.length) { state.choice = { kind: 'scry', who: by, cards, draw: effect.draw ?? 0 }; return `${card.n}: scry ${effect.scry}.`; }
    for (let n = 0; n < (effect.draw ?? 0); n++) { const top = state[by].library.shift(); if (top) state[by].hand.push(top); } // (a practice opponent keeps them on top)
    return `${card.n} resolves.`;
  }
  if (Number.isInteger(effect.draw)) for (let n = 0; n < effect.draw; n++) { const top = state[by].library.shift(); if (top) state[by].hand.push(top); }
  put(state, card, 'graveyard');
  return words;
}

// An ability resolves like a spell but goes to no graveyard (it isn't a card). Its source deals the damage: the source as it is now, or as it last was
// if it has left the battlefield (113.7a), so deathtouch (702.2b) and lifelink (702.15b) count on damage from an ability as they do in combat.
function resolveAbility(state, { by, card, target }) {
  const { effect = {}, target: want } = card.ability;
  if (want && targetProblem(state, want, by, target, false, card)) return `${card.n} has no legal target.`; // 608.2b
  const source = locate(state, card.source);
  const keywords = source?.zone === 'battlefield' ? keywordsOf(source.card, battlefield(state)) : new Set(card.known.k);
  let words = `${card.n} resolves.`;
  if (Number.isInteger(effect.damage)) {
    if (isPlayer(state, target)) hurtPlayer(state, target, effect.damage, keywords);
    else if (isPlaneswalker(locate(state, target).card)) hurtWalker(locate(state, target).card, effect.damage);
    else if (!protectedFrom(locate(state, target).card, card)) hurtCreature(locate(state, target).card, effect.damage, keywords); // (wither from an ability too, using last known information, 702.80b)
    if (keywords.has('lifelink')) state[by].life += effect.damage;
    words = `${card.n}: ${effect.damage} damage to ${nameOf(state, target)}${keywords.has('lifelink') ? `, you gain ${effect.damage}` : ''}.`;
  }
  return words;
}

// An Aura spell (303.4a: its target is what it will enchant) enters attached to that creature (303.4b); with every target illegal it doesn't resolve
// (608.3b). Control Magic ("You control enchanted creature"): the creature moves to the Aura's controller, who hasn't controlled it since their turn
// began, so it can't attack or use {T} this turn (302.6). ctl remembers which Aura took it, so it goes back when that Aura leaves.
function resolveAura(state, { by, card, target }) {
  if (targetProblem(state, card.spell?.target ?? 'creature', by, target, false)) { put(state, card, 'graveyard'); return `${card.n} has no legal target.`; }
  const victim = locate(state, target);
  state[by].battlefield.push({ ...card, tapped: false, att: target });
  if (card.aura.control && victim.who !== by) {
    const taken = take(state, target);
    state[by].battlefield.push({ ...taken, sick: true, ctl: card.uid });
    return `${card.n}: you control ${taken.n} now.`;
  }
  return `${card.n} enchants ${victim.card.n}.`;
}

// Damage to a player: life lost, or with infect poison counters (120.3a, 120.3b, 702.90b).
function hurtPlayer(state, who, amount, keywords) {
  if (keywords.has('infect')) state[who].poison = (state[who].poison ?? 0) + amount;
  else state[who].life -= amount;
}

// Ward (702.21a, a card spec ward: N for Ward {N}): a spell or ability that targets a permanent with ward, controlled by the spell's opponent, gets a
// trigger on top of it. Returns the words for the log (' Ward triggers.' or ''). The trigger is an object on the stack that isn't a card (an ability, 113.1).
function wardTrigger(state, by, spell, target) {
  const found = target && !isPlayer(state, target) ? locate(state, target) : null;
  if (found?.zone !== 'battlefield' || !Number.isInteger(found.card.ward) || found.who === by) return '';
  state.wards = (state.wards ?? 0) + 1;
  state.stack.unshift({ by: found.who, card: { uid: `${target}-ward-${state.wards}`, n: `${found.card.n}’s ward`, i: found.card.i, t: 'Ability', owner: found.who, source: target, ward: { cost: found.card.ward, spell, payer: by } }, target: null });
  return ' Ward triggers.';
}
// The ward trigger resolves: you choose to pay or not (state.choice); a practice opponent pays when its pool can. A spell already gone is left alone.
function resolveWard(state, card) {
  const { cost, spell, payer } = card.ward;
  if (!state.stack.some((item) => item.card.uid === spell)) return `${card.n}: nothing to counter.`;
  if (payer === 'you') { state.choice = { kind: 'ward', who: 'you', cost, spell }; return `${card.n}: pay {${cost}}?`; }
  const left = pay(state[payer].pool, parseCost(`{${cost}}`));
  if (left) { state[payer].pool = left; return `${card.n}: they paid {${cost}}.`; }
  return counterForWard(state, spell);
}
function counterForWard(state, spell) {
  const item = state.stack.find((each) => each.card.uid === spell);
  if (!item) return 'Nothing to counter.';
  take(state, spell);
  if (!item.card.ability) put(state, item.card, 'graveyard'); // (an ability countered just ceases to exist)
  return `${item.card.n} is countered by ward.`;
}

// ---- steps of the turn ----
function nextStepOf(state) {
  const at = STEPS.indexOf(state.step);
  if (state.step === 'cleanup') return null; // a new turn
  if (state.step === 'attackers' && !Object.keys(state.combat?.attacks ?? {}).length) return 'end-combat'; // 506.1: no attackers, no blockers or damage steps
  if (state.step === 'blockers') return strikeSteps(inCombat(state), battlefield(state)).length === 2 ? 'first-damage' : 'damage';
  return STEPS[at + 1];
}
const inCombat = (state) => [...Object.keys(state.combat?.attacks ?? {}), ...Object.keys(state.combat?.blocks ?? {})].map((uid) => locate(state, uid)).filter((found) => found?.zone === 'battlefield').map((found) => found.card);

function advance(state) {
  const to = nextStepOf(state);
  if (state.step === 'blockers') {
    const problem = blocksProblem(state.combat?.blocks ?? {}, (uid) => locate(state, uid).card, battlefield(state));
    if (problem) fail(problem);
    state.combat.blocked = Object.keys(state.combat.attacks).filter((uid) => Object.values(state.combat.blocks).includes(uid)); // 509.1h
  }
  if (to === 'first-damage' || to === 'damage') needAssignments(state, to === 'first-damage' ? 'first' : 'regular');
  for (const who of playersOf(state)) state[who].pool = {}; // 106.4: mana empties at the end of each step and phase
  if (to === null) return newTurn(state);
  state.step = to;
  if (to === 'draw' && !state.skipDraw) { const top = state[state.active].library.shift(); if (top) state[state.active].hand.push(top); else state.lost = state.active; } // 504.1; drawing from an empty library loses (704.5b)
  if (to === 'draw') state.skipDraw = false;
  state.drawn = to === 'draw'; // (the draw of this step is done, or skipped on the first turn)
  if (to === 'first-damage') { state.combat.fs = inCombat(state).filter((card) => strikesIn(card, 'first', null, battlefield(state))).map((card) => card.uid); return combatDamage(state, 'first'); }
  if (to === 'damage') return combatDamage(state, state.combat?.fs ? 'regular' : 'only');
  if (to === 'main2') state.combat = null;
  if (to === 'cleanup') { // 514.2: damage is removed and "until end of turn" ends
    for (const who of playersOf(state)) state[who].battlefield = healAll(state[who].battlefield).map(({ eo, ...card }) => card);
  }
  return `${STEP_WORDS[to]}.`;
}
function needAssignments(state, step) {
  const first = state.combat?.fs ? new Set(state.combat.fs) : null;
  for (const uid of Object.keys(state.combat?.attacks ?? {})) {
    const found = locate(state, uid);
    if (found?.zone !== 'battlefield' || found.who !== 'you' || !strikesIn(found.card, step, first, battlefield(state))) continue;
    if (damageRoute(found.card, blockedNow(state, uid), blockersOf(state, uid), battlefield(state)).kind === 'choose' && !state.combat.assign[uid]) fail('Assign damage first.');
  }
}
function newTurn(state) { // 502.3: the new active player untaps; their creatures are no longer summoning sick
  state.turn += 1;
  const seats = playersOf(state);
  state.active = seats[(seats.indexOf(state.active) + 1) % seats.length]; // (the next player in turn order, 101.4)
  state.step = 'untap';
  state.combat = null;
  state[state.active].lands = 0;
  state[state.active].battlefield = state[state.active].battlefield.map(({ sick, ...card }) => ({ ...card, tapped: false }));
  return `Turn ${state.turn}: ${state.active === 'you' ? 'yours' : state[state.active].name ?? 'theirs'}.`;
}

// 510.2: every creature that deals damage in this step deals it at once. step: 'first', 'regular' (after a first strike step) or 'only'.
function combatDamage(state, step) {
  const all = battlefield(state);
  const first = state.combat.fs ? new Set(state.combat.fs) : null;
  const kind = step === 'only' ? 'regular' : step;
  const hits = [];
  for (const [uid, defender] of Object.entries(state.combat.attacks)) {
    const found = locate(state, uid);
    if (found?.zone !== 'battlefield' || !strikesIn(found.card, kind, first, all)) continue;
    const power = statsOf(found.card, all).power;
    if (power <= 0) continue; // 510.1a
    const blockers = blockersOf(state, uid);
    const route = damageRoute(found.card, blockedNow(state, uid), blockers, all);
    let to = {};
    if (route.kind === 'player' || route.kind === 'trample-gone') to = { player: power };
    else if (route.kind === 'one') to = { [route.to]: power };
    else if (route.kind === 'choose') to = state.combat.assign[uid] ?? defaultAssignment(found.card, blockers, all);
    if (to.player && (state.left ?? []).includes(defendingPlayer(state, defender) ?? defender)) { const { player, ...rest } = to; to = rest; } // (800.4e: damage to a player who left isn't assigned)
    hits.push({ source: found.card, to, player: defender, by: found.who });
  }
  for (const [blocker, attacker] of Object.entries(state.combat.blocks)) {
    const found = locate(state, blocker);
    const target = locate(state, attacker);
    if (found?.zone !== 'battlefield' || target?.zone !== 'battlefield' || !strikesIn(found.card, kind, first, all)) continue;
    const power = statsOf(found.card, all).power;
    if (power > 0) hits.push({ source: found.card, to: { [attacker]: power }, player: target.who, by: found.who });
  }
  const side = new Map(all.map((card) => [card.uid, locate(state, card.uid).who])); // (each card stays with the player who controls it, which isn't its owner after Control Magic)
  const { cards, life, poison } = dealDamage(all, hits);
  for (const [who, count] of Object.entries(poison)) state[who].poison = (state[who].poison ?? 0) + count; // (infect, 702.90b)
  for (const [key, change] of Object.entries(life)) if (!isPlayer(state, key) && change < 0) { const walker = cards.find((card) => card.uid === key); if (walker) hurtWalker(walker, -change); } // (an attacked planeswalker, 120.3c)
  for (const who of playersOf(state)) { state[who].battlefield = cards.filter((card) => side.get(card.uid) === who); state[who].life += life[who] ?? 0; }
  state.combat.assign = {};
  return `${step === 'first' ? 'First strike damage' : 'Combat damage'}.`;
}

// 704.3: after each action, state-based actions, checked again until none happens (704.3): +1/+1 and -1/-1 counters cancel (704.5q), dead creatures to
// the graveyard (704.5f-h), a planeswalker at 0 loyalty (704.5i), the legend rule (704.5j, a choice for you), an Aura on nothing to the graveyard
// (704.5m), unattached Equipment stays (704.5n), a creature taken by an Aura that left goes back; a player at 0 loses (704.5a).
const attachedOk = (state, card) => locate(state, card.att)?.zone === 'battlefield';
function stateBased(state) {
  for (let loop = 0; loop < 10; loop++) {
    let changed = false;
    const gone = (card) => { put(state, take(state, card.uid), 'graveyard'); changed = true; };
    for (const card of battlefield(state)) if (card.ct?.p > 0 && card.ct?.m > 0) { const n = Math.min(card.ct.p, card.ct.m); card.ct = { ...card.ct, p: card.ct.p - n, m: card.ct.m - n }; for (const key of ['p', 'm']) if (!card.ct[key]) delete card.ct[key]; changed = true; }
    for (const uid of deadCreatures(battlefield(state))) gone(locate(state, uid).card);
    for (const card of battlefield(state).filter((each) => isPlaneswalker(each) && loyaltyOf(each) <= 0)) gone(card);
    if (!state.choice) for (const who of playersOf(state)) {
      const legends = state[who].battlefield.filter(isLegendary);
      const twins = legends.filter((card) => legends.some((other) => other !== card && other.n === card.n));
      if (!twins.length) continue;
      const options = twins.filter((card) => card.n === twins[0].n).map((card) => card.uid);
      if (who === 'you') { state.choice = { kind: 'legend', who, options }; break; }
      for (const uid of options.slice(1)) gone(locate(state, uid).card); // (a practice opponent keeps the one it had first)
    }
    for (const card of battlefield(state).filter((each) => each.aura && !(each.att && attachedOk(state, each)))) gone(card);
    for (const card of battlefield(state)) if (card.att && !card.aura && !attachedOk(state, card)) delete card.att;
    for (const card of battlefield(state).filter((each) => each.ctl && locate(state, each.ctl)?.card.att !== each.uid)) {
      const found = locate(state, card.uid);
      if (found.who === card.owner) { delete card.ctl; continue; }
      const { ctl, ...back } = take(state, card.uid);
      state[card.owner].battlefield.push({ ...back, sick: true });
      changed = true;
    }
    if (!changed) break;
  }
  const out = (who) => state[who].life <= 0 || (state[who].poison ?? 0) >= 10; // (704.5a; 704.5c: ten or more poison counters)
  const pod = playersOf(state).length > 2 || (state.left ?? []).length > 0; // (a table that began with three or more)
  if (out('you')) state.lost = 'you';
  else if (!pod && out('opp')) state.lost = 'opp';
  else if (pod) {
    const losers = opponentsOf(state, 'you').filter(out);
    for (const who of losers) leaveGame(state, who); // (104.5: a player who loses leaves the game; at a bigger table the game goes on, 800.4)
    if (losers.length) stateBased(state); // (what left can leave an Aura with nothing to enchant, or end a Control Magic)
  }
}
// 800.4a: "When a player leaves the game, all objects (see rule 109) owned by that player leave the game and any effects which give that player control of
// any objects or players end. Then, if that player controlled any objects on the stack not represented by cards, those objects cease to exist. Then, if there
// are any objects still controlled by that player, those objects are exiled." Their cards leave from every zone; a card of someone else's they control goes
// back to its owner when the Aura that took it was theirs (it left), else to its owner's exile. Attacks at them stay, but deal them nothing (800.4e).
function leaveGame(state, who) {
  state.players = playersOf(state).filter((each) => each !== who);
  state.left = [...(state.left ?? []), who];
  const theirs = (card, holder) => (card.owner ?? holder) === who;
  const kept = state[who].battlefield.filter((card) => !theirs(card, who));
  for (const zone of ZONES.filter((each) => each !== 'stack')) state[who][zone] = [];
  for (const each of playersOf(state)) for (const zone of ZONES.filter((one) => one !== 'stack')) state[each][zone] = state[each][zone].filter((card) => !theirs(card, each));
  state.stack = state.stack.filter((item) => item.by !== who && !theirs(item.card, item.by));
  for (const card of kept) {
    const owner = card.owner;
    if (!owner || !state[owner] || state.left.includes(owner)) continue;
    const { ctl, ...back } = card;
    if (ctl) state[owner].battlefield.push({ ...back, sick: true }); else state[owner].exile.push(back);
  }
  if (state.combat) for (const blocker of Object.keys(state.combat.blocks)) if (!locate(state, blocker)) delete state.combat.blocks[blocker];
  if (state.choice?.who === who) state.choice = null;
}

// ---- the gate ----
const sorted = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, sorted(value[key])])) : value);
const same = (want, got) => Object.entries(want).every(([key, value]) => (value && typeof value === 'object' ? JSON.stringify(sorted(value)) === JSON.stringify(sorted(got[key] ?? null)) : got[key] === value)); // (key order doesn't matter: the page builds { player, giant } in its own order)
export const expected = (state, lesson) => (lesson.kind === 'locked' && !state.done ? lesson.steps[state.at]?.expect ?? null : null);

// While a choice is open, only its own actions (and, while paying for ward, tapping for mana: 605.3a).
const CHOICE_ACTIONS = { legend: ['keep'], ward: ['ward', 'tap'], scry: ['scry'], surveil: ['surveil'] };
const CHOICE_WORDS = { legend: 'Choose which to keep.', ward: 'Pay for ward, or don’t.', scry: 'Top or bottom?', surveil: 'Top or graveyard?' };
// The table's tools and the lesson tools that allow them (lesson.tools); life is a tool too, as the pill's − and + buttons
export const TOOL_OF = { counter: 'counters', copy: 'tokens', token: 'tokens', library: 'library', life: 'life' };
// Would this action be allowed? { ok: true } or { ok: false, reason }. Never changes the state.
export function allowed(state, action, lesson) {
  const check = gate(state, action, lesson);
  if (!check.ok) return check;
  try { perform(clone(state), action, lesson); return { ok: true }; } catch (error) { if (error.refused) return { ok: false, reason: error.message }; throw error; }
}
// The checks before trying the action itself: the lesson's state, its tools, a choice that waits, a guided lesson's next step.
function gate(state, action, lesson) {
  if (state.done) return { ok: false, reason: 'Lesson done.' };
  if (state.lost) return { ok: false, reason: 'Game over. Reset.' };
  if (lesson.kind === 'quiz' && action.kind !== 'answer') return { ok: false, reason: 'Pick an answer.' };
  if (TOOL_OF[action.kind] && !(lesson.tools ?? []).includes(TOOL_OF[action.kind])) return { ok: false, reason: 'Not in this lesson.' };
  if (state.choice && !CHOICE_ACTIONS[state.choice.kind].includes(action.kind)) return { ok: false, reason: CHOICE_WORDS[state.choice.kind] }; // (704.5j: a state-based action, nothing waits; ward and scry: a payment or a choice inside a resolution)
  const want = expected(state, lesson);
  if (want && !same(want, action)) return { ok: false, reason: lesson.steps[state.at].say };
  return { ok: true };
}

function perform(state, action, lesson) {
  const run = ACTIONS[action.kind];
  if (!run) fail('Not an action.');
  const said = run(state, { by: 'you', ...action }, lesson);
  stateBased(state);
  state.said = said;
  state.log.push(said);
  return state;
}

// Does the action and the dummy's answers; returns the new state (the old one is left as it was). Throws a refusal when it isn't allowed.
export function act(state, action, lesson) {
  const check = gate(state, action, lesson);
  if (!check.ok) fail(check.reason);
  let next = perform(clone(state), action, lesson); // (a refused action throws here, with the same reason allowed() gives; done once, not tried first: 2026-12-19)
  const replies = lesson.kind === 'locked' ? lesson.steps[state.at]?.then ?? [] : lesson.react?.(next, action) ?? [];
  for (const reply of replies) next = perform(next, { by: 'opp', ...reply }, lesson);
  if (lesson.kind === 'locked') next.at += 1;
  return finish(next, lesson);
}
function finish(state, lesson) {
  if (lesson.kind === 'locked') state.done = state.at >= (lesson.steps?.length ?? 0);
  else if (lesson.kind === 'quiz') state.done = state.answered === true;
  else state.done = state.lost !== 'you' && Boolean(lesson.goal?.(state)); // (the opponent at 0 life is a drill won, combat-win-this-turn)
  if (state.done && state.lost === 'opp') state.lost = null;
  state.failed = !state.done && Boolean(state.lost || lesson.fail?.(state));
  return state;
}
export const progress = (state, lesson) => ({ step: Math.min(state.at + 1, lesson.steps?.length ?? 1), of: lesson.steps?.length ?? 1, done: state.done });

// Some actions to try that differ from the expected one (the lesson test uses them to prove a locked lesson refuses wrong moves).
export function candidates(state) {
  const out = [...(state.choice?.kind === 'surveil' ? [{ kind: 'surveil', grave: [] }, { kind: 'surveil', grave: state.choice.cards }] : []),
    ...['scry', 'surveil', 'mill'].map((what) => ({ kind: 'library', what })), { kind: 'life', delta: 1 }, { kind: 'life', delta: -1 },{ kind: 'next' }, { kind: 'pass' }, { kind: 'draw' }, ...(state.choice?.options ?? []).map((ref) => ({ kind: 'keep', ref })), ...(state.choice?.kind === 'ward' ? [{ kind: 'ward', pay: true }, { kind: 'ward', pay: false }] : []), ...(state.choice?.kind === 'scry' ? [{ kind: 'scry', bottom: [] }, { kind: 'scry', bottom: state.choice.cards }] : [])];
  for (const card of [...state.you.battlefield, ...state.you.hand, ...state.you.command]) {
    out.push({ kind: 'counter', ref: card.uid }, { kind: 'copy', ref: card.uid }, { kind: 'tap', ref: card.uid }, { kind: 'play', ref: card.uid }, { kind: 'cast', ref: card.uid }, { kind: 'attack', ref: card.uid }, { kind: 'activate', ref: card.uid, target: 'opp' });
    if (opponentsOf(state).length > 1) for (const foe of opponentsOf(state)) out.push({ kind: 'attack', ref: card.uid, target: foe }); // (each player it could attack)
  }
  return out;
}
