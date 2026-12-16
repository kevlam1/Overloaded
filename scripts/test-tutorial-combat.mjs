// Tests for the tutorial's combat model (shared/tutorial/combat.mjs) through its runner (shared/tutorial/runner.mjs): one check per rule the
// drills teach, each named with its rule number from the Comprehensive Rules effective 2026-11-06. Run: node scripts/test-tutorial-combat.mjs
import { start, act, allowed, statsNow } from '../shared/tutorial/runner.mjs';
import { parseCost, pay, payWithLife } from '../shared/tutorial/effects.mjs';

let checks = 0;
function same(label, actual, expected) {
  checks++;
  const a = JSON.stringify(actual); const e = JSON.stringify(expected);
  if (a !== e) { console.error(`FAILED: ${label}: expected ${e}, got ${a}`); process.exit(1); }
}

// A test table of plain creatures (no pictures needed). k as in the card list.
const C = (pt, k = [], t = 'Creature — Test') => ({ t, m: '{1}', k, pt });
const cards = {
  Bear: C('2/2'), Giant: C('3/3'), Wurm: C('6/4'), Elf: C('1/1'), Wall: C('0/8', ['Defender']),
  Trampler: C('6/6', ['Trample']), Toucher: C('1/1', ['Deathtouch']), DtTrampler: C('5/5', ['Deathtouch', 'Trample']),
  Striker: C('2/1', ['First strike']), Doubler: C('1/1', ['Double strike']), DoubleTrampler: C('3/3', ['Double strike', 'Trample']),
  Linker: C('2/3', ['Lifelink', 'Flying', 'Deathtouch']), Flyer: C('2/2', ['Flying']), Whiptail: C('3/4', ['Reach']), Brute: C('3/2', ['Menace']),
  Myr: C('0/1', ['Indestructible']), Angel: C('4/4', ['Flying', 'Vigilance']), Goblin: C('1/1', ['Haste']),
  Forest: { t: 'Basic Land — Forest', m: '', k: [], mn: ['G'] },
  Walker: { t: 'Legendary Planeswalker — Test', m: '{3}', k: [], lo: 3 },
  Shock: { t: 'Instant', m: '{R}', k: [], spell: { speed: 'instant', target: 'any', effect: { damage: 2 } } },
  Growth: { t: 'Instant', m: '{G}', k: [], spell: { speed: 'instant', target: 'creature', effect: { pump: [3, 3] } } },
  Shrink: { t: 'Instant', m: '{B}', k: [], spell: { speed: 'instant', target: 'creature', effect: { pump: [-2, -2] } } },
};
const lesson = (setup) => ({ id: 'test', kind: 'drill', cards, setup, goal: () => false });
// Combat from the blockers step: attackers (yours, tapped) and blockers (theirs).
function fight(attackers, blockers, blocks, extra = {}) {
  const L = lesson({ step: 'blockers', you: { battlefield: attackers.map((a) => ({ tapped: true, ...a })), ...extra.you }, opp: { battlefield: blockers, ...extra.opp }, combat: { attacks: Object.fromEntries(attackers.map((a) => [a.ref, 'opp'])), blocks } });
  return { L, s: start(L) };
}
const run = (L, s, ...actions) => actions.reduce((state, action) => act(state, action, L), s);
const where = (s, uid) => { for (const who of ['you', 'opp']) for (const zone of ['battlefield', 'graveyard', 'exile', 'hand']) if (s[who][zone].some((c) => c.uid === uid)) return zone; return null; };
const refused = (L, s, action) => allowed(s, action, L).reason ?? null;

// 510.1b: an unblocked attacker deals its damage to the player
{ const { L, s } = fight([{ ref: 'b', name: 'Bear' }], [], {}); const e = run(L, s, { kind: 'next' });
  same('510.1b: an unblocked Bear takes 2 life', e.opp.life, 18); }
// 510.2 and 704.5g: damage is dealt at once; both Bears die
{ const { L, s } = fight([{ ref: 'a', name: 'Bear' }], [{ ref: 'b', name: 'Bear' }], { b: 'a' }); const e = run(L, s, { kind: 'next' });
  same('510.2, 704.5g: Bear blocks Bear: both die', [where(e, 'a'), where(e, 'b')], ['graveyard', 'graveyard']); }
// 120.6: damage stays marked; a Giant blocked by a Bear survives with 2 damage
{ const { L, s } = fight([{ ref: 'g', name: 'Giant' }], [{ ref: 'b', name: 'Bear' }], { b: 'g' }); const e = run(L, s, { kind: 'next' });
  same('120.6: the Giant survives with 2 damage marked', [where(e, 'g'), e.you.battlefield[0].dm], ['battlefield', 2]);
  // 514.2: the damage is removed in cleanup
  const c = run(L, e, { kind: 'next' }, { kind: 'next' }, { kind: 'next' }, { kind: 'next' });
  same('514.2: in cleanup the damage is gone', [c.step, c.you.battlefield[0].dm ?? 0], ['cleanup', 0]); }
// 702.2c, 704.5h: deathtouch kills with 1 damage; a 1/1 deathtouch blocker kills the Wurm
{ const { L, s } = fight([{ ref: 'w', name: 'Wurm' }], [{ ref: 't', name: 'Toucher' }], { t: 'w' }); const e = run(L, s, { kind: 'next' });
  same('704.5h: a deathtouch blocker kills the Wurm', [where(e, 'w'), where(e, 't')], ['graveyard', 'graveyard']); }
// 702.19b: trample: lethal to the blocker first, the rest to the player
{ const { L, s } = fight([{ ref: 't', name: 'Trampler' }], [{ ref: 'b', name: 'Bear' }], { b: 't' });
  same('702.19b: trample may not hit the player before the blocker has lethal', refused(L, s, { kind: 'assign', ref: 't', to: { b: 1, player: 5 } }), 'Lethal to each blocker first.');
  same('...and the next step waits for the choice', refused(L, s, { kind: 'next' }), 'Assign damage first.');
  const e = run(L, s, { kind: 'assign', ref: 't', to: { b: 2, player: 4 } }, { kind: 'next' });
  same('702.19b: 2 to the Bear, 4 tramples over', [e.opp.life, where(e, 'b')], [16, 'graveyard']); }
// 702.2c with 702.19b: deathtouch makes 1 lethal, so the rest tramples over
{ const { L, s } = fight([{ ref: 'd', name: 'DtTrampler' }], [{ ref: 'g', name: 'Giant' }], { g: 'd' }); const e = run(L, s, { kind: 'assign', ref: 'd', to: { g: 1, player: 4 } }, { kind: 'next' });
  same('702.2c: deathtouch + trample: 1 to the Giant, 4 to the player, the Giant dies', [e.opp.life, where(e, 'g')], [16, 'graveyard']); }
// 702.19b: lethal looks at toughness, so trample over an indestructible 0/1 needs only 1
{ const { L, s } = fight([{ ref: 't', name: 'Trampler' }], [{ ref: 'm', name: 'Myr' }], { m: 't' }); const e = run(L, s, { kind: 'assign', ref: 't', to: { m: 1, player: 5 } }, { kind: 'next' });
  same('702.19b, 702.12b: 1 to the indestructible Myr, 5 through; the Myr survives', [e.opp.life, where(e, 'm')], [15, 'battlefield']); }
// 510.1c: two blockers: damage divided as its controller chooses (no damage order)
{ const { L, s } = fight([{ ref: 'g', name: 'Giant' }], [{ ref: 'b', name: 'Bear' }, { ref: 'e', name: 'Elf' }], { b: 'g', e: 'g' });
  same('510.1c: the whole power must be assigned', refused(L, s, { kind: 'assign', ref: 'g', to: { b: 2 } }), 'Assign all 3.');
  same('510.1c: and not to the player without trample', refused(L, s, { kind: 'assign', ref: 'g', to: { b: 2, player: 1 } }), 'Only trample hits the player.');
  same('510.1c: 3 to the Elf alone is allowed (no damage order)', allowed(s, { kind: 'assign', ref: 'g', to: { e: 3 } }, L).ok, true);
  const e = run(L, s, { kind: 'assign', ref: 'g', to: { b: 2, e: 1 } }, { kind: 'next' });
  same('510.1c: 2 to the Bear and 1 to the Elf: all three die', [where(e, 'g'), where(e, 'b'), where(e, 'e')], ['graveyard', 'graveyard', 'graveyard']); }
// 509.1h, 510.1c: the blocker is gone: a blocked creature without trample deals no damage
{ const L0 = { ...lesson({ step: 'blockers', you: { battlefield: [{ ref: 'g', name: 'Giant', tapped: true }, { ref: 'm', name: 'Forest' }], hand: ['Shock'] }, opp: { battlefield: [{ ref: 'b', name: 'Bear' }] }, combat: { attacks: { g: 'opp' }, blocks: { b: 'g' } } }) };
  L0.cards = { ...cards, Shock: { ...cards.Shock, m: '{G}' } };
  const e = run(L0, start(L0), { kind: 'tap', ref: 'm' }, { kind: 'cast', ref: 'shock', target: 'b' }, { kind: 'pass' }, { kind: 'next' });
  same('509.1h, 510.1c: Shock the blocker: the Giant stays blocked and deals 0', [where(e, 'b'), e.opp.life], ['graveyard', 20]); }
// 702.19d: the same with trample: all its damage goes to the player
{ const L0 = { ...lesson({ step: 'blockers', you: { battlefield: [{ ref: 't', name: 'Trampler', tapped: true }, { ref: 'm', name: 'Forest' }], hand: ['Shock'] }, opp: { battlefield: [{ ref: 'b', name: 'Bear' }] }, combat: { attacks: { t: 'opp' }, blocks: { b: 't' } } }) };
  L0.cards = { ...cards, Shock: { ...cards.Shock, m: '{G}' } };
  const e = run(L0, start(L0), { kind: 'tap', ref: 'm' }, { kind: 'cast', ref: 'shock', target: 'b' }, { kind: 'pass' }, { kind: 'next' });
  same('702.19d: Shock the blocker of a trampler: all 6 to the player', e.opp.life, 14); }
// 702.7b: first strike kills a deathtouch blocker before it deals damage
{ const { L, s } = fight([{ ref: 'k', name: 'Striker' }], [{ ref: 't', name: 'Toucher' }], { t: 'k' }); const e1 = run(L, s, { kind: 'next' });
  same('702.7b: a first strike step comes first', e1.step, 'first-damage');
  const e = run(L, e1, { kind: 'next' });
  same('702.7b: the deathtouch blocker died first; the Knight lives', [where(e, 'k'), where(e, 't')], ['battlefield', 'graveyard']); }
// 702.4b: double strike deals damage in both steps (unblocked: 1 + 1)
{ const { L, s } = fight([{ ref: 'd', name: 'Doubler' }], [], {}); const e = run(L, s, { kind: 'next' }, { kind: 'next' });
  same('702.4b: unblocked double strike hits twice', e.opp.life, 18); }
// 702.4b, 509.1h: double strike kills its blocker in the first step, then deals nothing (no trample)
{ const { L, s } = fight([{ ref: 'd', name: 'Doubler' }], [{ ref: 'e', name: 'Elf' }], { e: 'd' }); const e = run(L, s, { kind: 'next' }, { kind: 'next' });
  same('702.4b, 509.1h: blocker dead after first strike, nothing reaches the player', [where(e, 'e'), e.opp.life], ['graveyard', 20]); }
// 702.4b, 702.19d: double strike + trample: blocker dead, the second hit all goes to the player
{ const { L, s } = fight([{ ref: 'd', name: 'DoubleTrampler' }], [{ ref: 'e', name: 'Elf' }], { e: 'd' }); const e = run(L, s, { kind: 'assign', ref: 'd', to: { e: 1, player: 2 } }, { kind: 'next' }, { kind: 'next' });
  same('702.19d: double strike + trample: 2 then 3 to the player', [where(e, 'e'), e.opp.life], ['graveyard', 15]); }
// 702.15b, 510.2: lifelink at the same moment as the damage: at 3 life, a 2/3 deathtouch lifelinker blocks a 6/6 trampler; the dummy assigns 3 to it and 3 to you
{ const L = lesson({ step: 'blockers', active: 'opp', you: { life: 3, battlefield: [{ ref: 'l', name: 'Linker' }] }, opp: { battlefield: [{ ref: 't', name: 'Trampler', tapped: true }] }, combat: { attacks: { t: 'you' }, blocks: { l: 't' } } });
  const e = run(L, start(L), { kind: 'next' });
  same('702.15b, 510.2: at 3, the lifelinker blocks a 6/6 trampler: 3 to it, 3 to you, you gain 2: 2 life, both die', [e.you.life, e.lost, where(e, 'l'), where(e, 't')], [2, null, 'graveyard', 'graveyard']); }
// 702.12b: indestructible survives lethal damage and deathtouch; 704.5f: not toughness 0
{ const { L, s } = fight([{ ref: 't', name: 'Toucher' }], [{ ref: 'm', name: 'Myr' }], { m: 't' }); const e = run(L, s, { kind: 'next' });
  same('702.12b: deathtouch damage does not destroy the indestructible Myr', where(e, 'm'), 'battlefield'); }
{ const L = lesson({ step: 'main1', you: { battlefield: [{ ref: 's', name: 'Forest' }], hand: ['Shrink'] }, opp: { battlefield: [{ ref: 'm', name: 'Myr' }] } }); L.cards = { ...cards, Shrink: { ...cards.Shrink, m: '{G}' } };
  const e = run(L, start(L), { kind: 'tap', ref: 's' }, { kind: 'cast', ref: 'shrink', target: 'm' }, { kind: 'pass' });
  same('704.5f: -2/-2 puts the indestructible Myr at toughness -1: it dies', where(e, 'm'), 'graveyard'); }
// 702.111b: menace can't be blocked by one creature
{ const L = lesson({ step: 'blockers', active: 'opp', you: { battlefield: [{ ref: 'b', name: 'Bear' }, { ref: 'e', name: 'Elf' }] }, opp: { battlefield: [{ ref: 'r', name: 'Brute', tapped: true }] }, combat: { attacks: { r: 'you' } } });
  const one = run(L, start(L), { kind: 'block', ref: 'b', on: 'r' });
  same('702.111b: one blocker on menace is refused at the next step', refused(L, one, { kind: 'next' }), 'Menace needs two blockers.');
  const e = run(L, one, { kind: 'block', ref: 'e', on: 'r' }, { kind: 'next' });
  same('702.111b: two blockers: the Brute dies, the dummy splits 2 and 1, both blockers die', [where(e, 'r'), where(e, 'b'), where(e, 'e'), e.you.life], ['graveyard', 'graveyard', 'graveyard', 20]); }
// 702.9b, 702.17b: a flyer can't be blocked by a Bear, but can by reach
{ const L = lesson({ step: 'blockers', active: 'opp', you: { battlefield: [{ ref: 'b', name: 'Bear' }, { ref: 's', name: 'Whiptail' }] }, opp: { battlefield: [{ ref: 'f', name: 'Flyer', tapped: true }] }, combat: { attacks: { f: 'you' } } });
  same('702.9b: a Bear can’t block a flyer', refused(L, start(L), { kind: 'block', ref: 'b', on: 'f' }), 'Needs flying or reach.');
  same('702.17b: a reach Whiptail can', allowed(start(L), { kind: 'block', ref: 's', on: 'f' }, L).ok, true); }
// 509.1a: a tapped creature can't block
{ const L = lesson({ step: 'blockers', active: 'opp', you: { battlefield: [{ ref: 'b', name: 'Bear', tapped: true }] }, opp: { battlefield: [{ ref: 'g', name: 'Giant', tapped: true }] }, combat: { attacks: { g: 'you' } } });
  same('509.1a: a tapped Bear can’t block', refused(L, start(L), { kind: 'block', ref: 'b', on: 'g' }), 'Tapped creatures can’t block.'); }
// 302.6, 702.10b: summoning sick creatures can't attack, haste can; 702.20b: vigilance doesn't tap; 508.1f: attacking taps
{ const L = lesson({ step: 'attackers', you: { battlefield: [{ ref: 'b', name: 'Bear', sick: true }, { ref: 'g', name: 'Goblin', sick: true }, { ref: 'a', name: 'Angel' }, { ref: 'w', name: 'Wall' }, { ref: 'z', name: 'Giant' }] } });
  const s = start(L);
  same('302.6: a summoning sick Bear can’t attack', refused(L, s, { kind: 'attack', ref: 'b' }), 'Summoning sick.');
  same('702.10b: a hasty Goblin can', allowed(s, { kind: 'attack', ref: 'g' }, L).ok, true);
  same('702.3b: defender can’t attack', refused(L, s, { kind: 'attack', ref: 'w' }), 'Defender can’t attack.');
  const e = run(L, s, { kind: 'attack', ref: 'a' }, { kind: 'attack', ref: 'z' });
  same('702.20b, 508.1f: the vigilant Angel stays untapped, the Giant taps', [e.you.battlefield.find((c) => c.uid === 'a').tapped === true, e.you.battlefield.find((c) => c.uid === 'z').tapped === true], [false, true]); }
// 506.1: no attackers: straight to end of combat
{ const L = lesson({ step: 'attackers' }); same('506.1: no attackers skips blockers and damage', run(L, start(L), { kind: 'next' }).step, 'end-combat'); }
// 302.6: a sick mana creature can't tap for mana; lands can
{ const L = lesson({ step: 'main1', you: { battlefield: [{ ref: 'e', name: 'Elf', sick: true, mn: ['G'] }, { ref: 'f', name: 'Forest' }] } }); L.cards = { ...cards, Elf: { ...cards.Elf, mn: ['G'] } };
  const s = start(L);
  same('302.6: a summoning sick Elf can’t tap for {G}', refused(L, s, { kind: 'tap', ref: 'e' }), 'Summoning sick.');
  same('...a Forest can, and the mana is in the pool', run(L, s, { kind: 'tap', ref: 'f' }).you.pool, { G: 1 }); }
{ const L = lesson({ step: 'main1', you: { battlefield: [{ ref: 'b', name: 'Bear', sick: true }, { ref: 'g', name: 'Goblin', sick: true }] } });
  same('302.6: a summoning sick Bear can’t tap (its {T} abilities wait)', refused(L, start(L), { kind: 'tap', ref: 'b' }), 'Summoning sick.');
  same('702.10c: a hasty Goblin can', allowed(start(L), { kind: 'tap', ref: 'g' }, L).ok, true); }
// 106.4: mana empties at the end of a step
{ const L = lesson({ step: 'main1', you: { battlefield: [{ ref: 'f', name: 'Forest' }] } });
  same('106.4: the {G} is gone after the next step', run(L, start(L), { kind: 'tap', ref: 'f' }, { kind: 'next' }).you.pool, {}); }
// 305.2: one land a turn; 307.1: sorcery-speed spells need your main phase and an empty stack
{ const L = lesson({ step: 'main1', you: { hand: [{ ref: 'a', name: 'Forest' }, { ref: 'b', name: 'Forest' }] } });
  same('305.2: a second land is refused', refused(L, run(L, start(L), { kind: 'play', ref: 'a' }), { kind: 'play', ref: 'b' }), 'One land per turn.'); }
// 405.5: last in, first out: Growth in response to Shock saves the Bear
{ const L = lesson({ step: 'main1', active: 'opp', you: { battlefield: [{ ref: 'b', name: 'Bear' }, { ref: 'f', name: 'Forest' }], hand: ['Growth'] }, opp: { hand: ['Shock'] } });
  const s = run(L, start(L), { by: 'opp', kind: 'cast', ref: 'shock', target: 'b', free: true });
  const e = run(L, s, { kind: 'tap', ref: 'f' }, { kind: 'cast', ref: 'growth', target: 'b' }, { kind: 'pass' }, { kind: 'pass' });
  same('405.5: Growth resolves first, so the 5/5 Bear survives Shock', [where(e, 'b'), statsNow(e, 'b').toughness], ['battlefield', 5]); }
// 608.2b: a spell whose only target is gone doesn't resolve
{ const L = lesson({ step: 'main1', active: 'opp', you: { battlefield: [{ ref: 'b', name: 'Bear' }, { ref: 'f', name: 'Forest' }], hand: ['Growth'] }, opp: { hand: ['Shock'] } });
  const s = run(L, start(L), { kind: 'tap', ref: 'f' }, { kind: 'cast', ref: 'growth', target: 'b' }, { by: 'opp', kind: 'cast', ref: 'shock', target: 'b', free: true });
  const e = run(L, s, { kind: 'pass' }, { kind: 'pass' });
  same('608.2b: Shock kills the Bear first; Growth has no target and goes to the graveyard', [where(e, 'b'), e.you.graveyard.map((c) => c.uid).sort()], ['graveyard', ['b', 'growth']]); }
// 601.2h: costs are paid from the pool, colored first
same('601.2h: {1}{G} from {G}{G} leaves nothing', pay({ G: 2 }, parseCost('{1}{G}')), {});
same('601.2h: {1}{G} from {R}{R} can’t be paid', pay({ R: 2 }, parseCost('{1}{G}')), null);
// 107.4f: a Phyrexian symbol takes one mana of its color, or 2 life; 119.4: not more life than you have
same('107.4f: {G/P} with {G} in the pool costs no life', payWithLife({ G: 1 }, parseCost('{G/P}'), 20), { pool: {}, life: 0 });
same('107.4f: {G/P} with no mana costs 2 life', payWithLife({}, parseCost('{G/P}'), 20), { pool: {}, life: 2 });
same('119.4: {G/P} can’t be paid at 1 life with no mana', payWithLife({}, parseCost('{G/P}'), 1), null);
{ const L = lesson({ step: 'main1', you: { life: 10, battlefield: [{ ref: 'b', name: 'Bear' }], hand: [{ ref: 'm', name: 'Mutagen' }] } });
  L.cards = { ...cards, Mutagen: { t: 'Instant', m: '{G/P}', k: [], spell: { speed: 'instant', target: 'creature', effect: { pump: [2, 2] } } } };
  const e = run(L, start(L), { kind: 'cast', ref: 'm', target: 'b' }, { kind: 'pass' });
  same('107.4f: cast with no mana, the caster pays 2 life and the spell resolves', [e.you.life, statsNow(e, 'b')], [8, { power: 4, toughness: 4 }]); }
// 115.10a: "each creature" targets nothing, so hexproof doesn't stop it, and it hits the caster's creatures too
{ const L = lesson({ step: 'main1', you: { battlefield: [{ ref: 'g', name: 'Giant' }], hand: [{ ref: 'p', name: 'Clasm' }] }, opp: { battlefield: [{ ref: 'h', name: 'Hexer' }, { ref: 'b', name: 'Bear' }] } });
  L.cards = { ...cards, Hexer: C('1/1', ['Hexproof']), Clasm: { t: 'Sorcery', m: '', k: [], spell: { speed: 'sorcery', target: null, effect: { damageEach: 2 } } } };
  const e = run(L, start(L), { kind: 'cast', ref: 'p' }, { kind: 'pass' });
  same('115.10a: 2 to each creature kills the hexproof 1/1 and the 2/2; the 3/3 lives with 2 damage', [where(e, 'h'), where(e, 'b'), where(e, 'g'), e.you.battlefield[0].dm], ['graveyard', 'graveyard', 'battlefield', 2]); }
// 506.4: tapping an attacker doesn't remove it from combat; 508.1a: a tapped creature can't be declared as an attacker
{ const Tapper = { t: 'Instant', m: '', k: [], spell: { speed: 'instant', target: 'creature', effect: { tap: true } } };
  const L = lesson({ turn: 2, active: 'opp', step: 'begin-combat', you: { hand: [{ ref: 't1', name: 'Tapper' }, { ref: 't2', name: 'Tapper' }] }, opp: { battlefield: [{ ref: 'g', name: 'Giant' }, { ref: 'b', name: 'Bear' }] } });
  L.cards = { ...cards, Tapper };
  const early = run(L, start(L), { kind: 'cast', ref: 't1', target: 'g' }, { kind: 'pass' }, { kind: 'next' });
  same('508.1a: the Giant tapped before attacks can’t attack', refused(L, early, { kind: 'attack', ref: 'g', by: 'opp' }), 'Tapped creatures can’t attack.');
  const late = run(L, early, { kind: 'attack', ref: 'b', by: 'opp' }, { kind: 'cast', ref: 't2', target: 'b' }, { kind: 'pass' }, { kind: 'next' }, { kind: 'next' });
  same('506.4: the Bears tapped while attacking still deal 2', late.you.life, 18); }
// 113.7a: an activated ability on the stack resolves without its source, using the source's last known keywords; 602.5a: a sick creature's {T}
// ability waits; Counterspell's "target spell" can't pick an ability
{ const Pinger = { ...C('1/1'), ability: { cost: '{T}', target: 'any', effect: { damage: 1 }, label: '1 damage' } };
  const Collared = { ...C('1/1', ['Deathtouch', 'Lifelink']), ability: Pinger.ability };
  const Counter = { t: 'Instant', m: '', k: [], spell: { speed: 'instant', target: 'spell', effect: { counter: true } } };
  const L = lesson({ step: 'main1', you: { life: 10, battlefield: [{ ref: 'p', name: 'Pinger' }, { ref: 'd', name: 'Collared' }, { ref: 's', name: 'Pinger', sick: true }], hand: [{ ref: 'shock', name: 'Shock' }, { ref: 'cs', name: 'Counter' }] }, opp: { battlefield: [{ ref: 'w', name: 'Wurm' }, { ref: 'e', name: 'Elf' }] } });
  L.cards = { ...cards, Pinger, Collared, Counter };
  const s = start(L);
  same('602.5a: a summoning-sick creature can’t use its {T} ability', refused(L, s, { kind: 'activate', ref: 's', target: 'e' }), 'Summoning sick.');
  const pinged = run(L, s, { kind: 'activate', ref: 'p', target: 'e' });
  same('602.2: activating taps the source and puts the ability on the stack', [pinged.you.battlefield[0].tapped, pinged.stack.length, pinged.stack[0].card.ability !== undefined], [true, 1, true]);
  same('Counterspell can’t target an ability', refused(L, pinged, { kind: 'cast', ref: 'cs', target: pinged.stack[0].card.uid }), 'Pick a spell.');
  const e = run(L, pinged, { kind: 'cast', ref: 'shock', target: 'p', free: true }, { kind: 'pass' }, { kind: 'pass' });
  same('113.7a: the Pinger dies first, and its ability still kills the Elf', [where(e, 'p'), where(e, 'e')], ['graveyard', 'graveyard']);
  const dt = run(L, s, { kind: 'activate', ref: 'd', target: 'w' }, { kind: 'pass' });
  same('702.2b and 702.15b: 1 damage from a deathtouch, lifelink ability kills the 6/4 and gains 1', [where(dt, 'w'), dt.you.life], ['graveyard', 11]); }

// A table of four (802.1, 506.2: the attacking player picks a player for each attacker). Three practice opponents, each with their own life.
{ const L = lesson({ step: 'attackers', you: { battlefield: [{ ref: 'a', name: 'Bear' }, { ref: 'b', name: 'Giant' }, { ref: 'c', name: 'Elf' }] }, opp: { name: 'Ana' }, opp2: { name: 'Bo' }, opp3: { name: 'Cy', battlefield: [{ ref: 'w', name: 'Wall' }] } });
  const s = start(L);
  same('802.1: four players are at the table', s.players, ['you', 'opp', 'opp2', 'opp3']);
  same('506.2: an attack with no player picked is refused', allowed(s, { kind: 'attack', ref: 'a' }, L), { ok: false, reason: 'Pick a player to attack.' });
  same('506.2: you can’t attack yourself', allowed(s, { kind: 'attack', ref: 'a', target: 'you' }, L).ok, false);
  const split = run(L, s, { kind: 'attack', ref: 'a', target: 'opp' }, { kind: 'attack', ref: 'b', target: 'opp2' }, { kind: 'attack', ref: 'c', target: 'opp3' }, { kind: 'next' }, { kind: 'next' });
  same('802.2a: each creature attacks the player picked for it', split.combat.attacks, { a: 'opp', b: 'opp2', c: 'opp3' });
  same('510.1: each player attacked takes its damage', [split.opp.life, split.opp2.life, split.opp3.life], [18, 17, 19]);
  const blocked = run(L, s, { kind: 'attack', ref: 'a', target: 'opp' }, { kind: 'next' });
  same('509.1a: a player blocks only creatures attacking them', allowed(blocked, { kind: 'block', by: 'opp3', ref: 'w', on: 'a' }, L).ok, false);
  same('101.4: turns pass to the next player in turn order', run(L, s, { kind: 'next' }, { kind: 'next' }, { kind: 'next' }, { kind: 'next' }, { kind: 'next' }, { kind: 'next' }, { kind: 'next' }).active, 'opp'); }

// Planeswalkers (306.5b, 508.1b, 120.3c, 704.5i): attacked like a player, damage removes loyalty, at 0 it goes to the graveyard.
{ const L = lesson({ step: 'attackers', you: { battlefield: [{ ref: 'g', name: 'Giant' }, { ref: 'b', name: 'Bear' }] }, opp: { battlefield: [{ ref: 'pw', name: 'Walker' }, { ref: 'e', name: 'Elf' }] } });
  const s = start(L);
  same('306.5b: a planeswalker starts with its printed loyalty', s.opp.battlefield[0].ct, { loyalty: 3 });
  same('508.1b: with a planeswalker to attack, the attacker must pick', allowed(s, { kind: 'attack', ref: 'g' }, L), { ok: false, reason: 'Pick what it attacks.' });
  const hit = run(L, s, { kind: 'attack', ref: 'b', target: 'pw' }, { kind: 'next' }, { kind: 'next' });
  same('120.3c: combat damage to a planeswalker removes loyalty, not life', [hit.opp.battlefield.find((c) => c.uid === 'pw').ct.loyalty, hit.opp.life], [1, 20]);
  const dead = run(L, s, { kind: 'attack', ref: 'g', target: 'pw' }, { kind: 'next' }, { kind: 'next' });
  same('704.5i: at 0 loyalty it goes to the graveyard', where(dead, 'pw'), 'graveyard');
  const blocking = run(L, s, { kind: 'attack', ref: 'g', target: 'pw' }, { kind: 'next' });
  same('509.1a: its controller can block a creature attacking their planeswalker', allowed(blocking, { kind: 'block', by: 'opp', ref: 'e', on: 'g' }, L).ok, true); }
{ const L = lesson({ step: 'main1', you: { battlefield: [{ ref: 'f', name: 'Forest' }], hand: [{ ref: 'sh', name: 'Shock' }] }, opp: { battlefield: [{ ref: 'pw', name: 'Walker' }] } });
  const shot = run(L, start(L), { kind: 'cast', ref: 'sh', target: 'pw', free: true }, { kind: 'pass' });
  same('115.4, 120.3c: a spell that deals damage to any target can hit a planeswalker', shot.opp.battlefield[0].ct.loyalty, 1); }

console.log(`All ${checks} tutorial combat checks passed.`);
