// What a click on a card in the tutorial can do (docs/tutorial-plan.md, log entry 532): a list of { label, action } for the page's card menu.
// Plain JavaScript with no browser code, so the page and the tests share it. It lists every action the card could take; the runner's gate
// (allowed) still decides, so a locked lesson refuses the ones that aren't its next step and says why.
import { locate, battlefield, playersOf, opponentsOf, defendersOf, isPlaneswalker } from './runner.mjs';
import { isCreature, isLand, statsOf, damageRoute, lethalFor } from './combat.mjs';

// Your attackers whose damage you divide yourself now (510.1c, 702.19b): blocked by two or more, or by one with trample. For the page's
// assignment panel: [{ uid, n, power, trample, blockers: [{ uid, n, lethal }], done }].
export function assignNeeds(state) {
  if (!state.combat || !['blockers', 'first-damage'].includes(state.step)) return [];
  const all = battlefield(state);
  const out = [];
  for (const [uid, defender] of Object.entries(state.combat.attacks)) {
    const found = locate(state, uid);
    if (!found || found.who !== 'you' || defender === 'you' || found.zone !== 'battlefield') continue;
    const blockers = Object.entries(state.combat.blocks).filter(([, on]) => on === uid).map(([blocker]) => locate(state, blocker)).filter((b) => b?.zone === 'battlefield').map((b) => b.card);
    const route = damageRoute(found.card, blockers.length > 0 || state.combat.blocked.includes(uid), blockers, all);
    if (route.kind !== 'choose') continue;
    out.push({ uid, n: found.card.n, power: statsOf(found.card, all).power, trample: route.trample, blockers: blockers.map((b) => ({ uid: b.uid, n: cardName(state, b.uid), lethal: lethalFor(b, found.card, all) })), done: Boolean(state.combat.assign[uid]) });
  }
  return out;
}

// A card's name, numbered when another card on the battlefield has the same name ("Hill Giant 2"), so a menu or the damage panel can tell them
// apart; the page shows the same number on the card. twinNumber is 0 for a card whose name is its own.
export function twinNumber(state, uid) {
  const card = locate(state, uid)?.card;
  if (!card) return 0;
  const same = battlefield(state).filter((other) => other.n === card.n);
  return same.length > 1 ? same.findIndex((other) => other.uid === uid) + 1 : 0;
}
export const cardName = (state, uid) => { const card = locate(state, uid)?.card; if (!card) return uid; const n = twinNumber(state, uid); return n ? `${card.n} ${n}` : card.n; };

const manaWords = (symbols) => [...symbols].map((symbol) => `{${symbol}}`).join('');

function targetsOf(state, card, want = card.spell?.target) {
  if (!want) return [null];
  if (want === 'player') return [...opponentsOf(state), 'you'];
  if (want === 'spell') return state.stack.filter((item) => item.card.uid !== card.uid && !item.card.ability).map((item) => item.card.uid);
  const creatures = battlefield(state).filter(isCreature).map((c) => c.uid);
  const walkers = battlefield(state).filter(isPlaneswalker).map((c) => c.uid); // (any target includes a planeswalker, 115.4)
  return want === 'any' ? [...creatures, ...walkers, ...opponentsOf(state), 'you'] : creatures;
}
const targetName = (state, uid) => (uid === 'you' ? 'yourself' : playersOf(state).includes(uid) ? state[uid].name ?? 'the opponent' : cardName(state, uid));

export function choicesFor(state, uid, tools = []) {
  const found = locate(state, uid);
  if (!found || found.who !== 'you' || (state.choice && state.choice.kind !== 'ward')) return []; // (while the legend rule waits for your pick, the page shows only that, 704.5j; while you pay for ward, tapping for mana stays, 605.3a)
  const { card, zone } = found;
  const out = [];
  if (zone === 'hand' && isLand(card)) out.push({ label: 'Play', action: { kind: 'play', ref: uid } });
  if (zone === 'hand' && state.step === 'cleanup' && state.you.hand.length > 7) out.push({ label: 'Discard', action: { kind: 'move', ref: uid, to: 'graveyard' } }); // (514.1: down to seven at cleanup)
  if ((zone === 'hand' || zone === 'command') && !isLand(card)) {
    for (const target of targetsOf(state, card)) {
      out.push({ label: target ? `Cast at ${targetName(state, target)}` : 'Cast', action: target ? { kind: 'cast', ref: uid, target } : { kind: 'cast', ref: uid } });
    }
  }
  if (zone === 'battlefield') {
    // (no Untap: permanents untap in their controller's untap step, 502.3; the draw lesson once had one, and it stayed after the lesson stopped using it)
    if (card.tapped) { /* nothing to tap */ } else if (card.sacMana) for (const mana of ['W', 'U', 'B', 'R', 'G']) out.push({ label: `Sacrifice for ${manaWords(mana)}`, action: { kind: 'tap', ref: uid, mana } }); // (a Treasure, 111.10a)
    else if (Array.isArray(card.mn) && card.mn.length > 1) for (const mana of card.mn) out.push({ label: `Tap for ${manaWords(mana)}`, action: { kind: 'tap', ref: uid, mana } });
    else if (Array.isArray(card.mn)) out.push({ label: `Tap for ${manaWords(card.mn[0])}`, action: { kind: 'tap', ref: uid } }); // (no bare Tap: tapping a card that makes no mana is not a move of the game; attacking taps by itself, 508.1f)
    if (isCreature(card)) {
      if (state.step === 'attackers' && state.active === 'you') { // (with a choice, at a table of three or more or with a planeswalker to attack: one line for each, chosen with the arrow on the page)
        const choices = defendersOf(state);
        if (choices.length === 1) out.push({ label: 'Attack', action: { kind: 'attack', ref: uid } });
        else for (const defender of choices) out.push({ label: `Attack ${targetName(state, defender)}`, action: { kind: 'attack', ref: uid, target: defender } });
      }
      if (state.step === 'blockers' && state.active !== 'you') {
        for (const attacker of Object.keys(state.combat?.attacks ?? {}).filter((each) => { const on = state.combat.attacks[each]; return on === 'you' || locate(state, on)?.who === 'you'; })) out.push({ label: `Block ${targetName(state, attacker)}`, action: { kind: 'block', ref: uid, on: attacker } });
      }
    }
    // an activated ability (runner.mjs activate): "{T}: 1 damage at Hill Giant" for each target; the page aims it with the arrow, as a spell
    if (card.ability && !(card.tapped && /\{T\}/.test(card.ability.cost))) {
      for (const target of targetsOf(state, card, card.ability.target)) {
        out.push({ label: `${card.ability.cost}: ${card.ability.label}${target ? ` at ${targetName(state, target)}` : ''}`, action: target ? { kind: 'activate', ref: uid, target } : { kind: 'activate', ref: uid } });
      }
    }
    if (card.grant) for (const body of state.you.battlefield.filter((each) => isCreature(each) && each.uid !== card.att)) out.push({ label: `Equip ${body.n}`, action: { kind: 'equip', ref: uid, on: body.uid } });
    // the table's own tools, in a lesson that teaches them (lesson.tools; the "Using the table" lessons, 2026-12-17), with the table's words (shared/card-menu.mjs)
    if (tools.includes('counters') && isCreature(card)) out.push({ label: '+1/+1 counter', action: { kind: 'counter', ref: uid } });
    if (tools.includes('tokens')) out.push({ label: 'Exact copy', action: { kind: 'copy', ref: uid } });
    // (no free Sacrifice: a player sacrifices only when a cost or an effect says so, 701.21a; it was offered on every permanent, Kevin 2026-12-11)
  }
  // the table's Move to, from your battlefield or hand (lesson.tools; the card's own zone left out, as on the table)
  if (tools.includes('move') && (zone === 'battlefield' || zone === 'hand')) for (const [label, to, bottom] of [...(/Instant|Sorcery/.test(card.t ?? '') ? [] : [['Battlefield', 'battlefield']]), ['Hand', 'hand'], ['Graveyard', 'graveyard'], ['Exile', 'exile'], ['Top of library', 'library', false], ['Bottom of library', 'library', true]]) if (to !== zone) out.push({ under: 'Move to', label, action: { kind: 'move', ref: uid, to, ...(bottom === undefined ? {} : { bottom }) } });
  return out;
}
