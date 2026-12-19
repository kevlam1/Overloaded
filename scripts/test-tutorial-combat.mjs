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
  Mountain: { t: 'Basic Land — Mountain', m: '', k: [], mn: ['R'] },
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

// Wither (702.80a, 120.3d): its damage to a creature is -1/-1 counters, which stay after cleanup (514.2 removes only damage)
{ const Gang = C('3/3', ['Haste', 'Wither']);
  const L = lesson({ step: 'blockers', you: { battlefield: [{ ref: 'g', name: 'Gang', tapped: true }] }, opp: { battlefield: [{ ref: 'w', name: 'Wall' }] }, combat: { attacks: { g: 'opp' }, blocks: { w: 'g' } } });
  L.cards = { ...cards, Gang };
  const hit = run(L, start(L), { kind: 'next' });
  same('702.80a: wither damage is three -1/-1 counters, no damage marked', [hit.opp.battlefield[0].ct, hit.opp.battlefield[0].dm ?? 0], [{ m: 3 }, 0]);
  const later = run(L, hit, { kind: 'next' }, { kind: 'next' }, { kind: 'next' }, { kind: 'next' }, { kind: 'next' });
  same('120.3d: the counters stay after cleanup: the 0/8 Wall is -3/5', statsNow(later, 'w'), { power: -3, toughness: 5 }); }
// 704.5q: +1/+1 and -1/-1 counters cancel; a 2/2 with two +1/+1 counters blocking a 3/3 wither creature lives as a 1/1
{ const Gang = C('3/3', ['Wither']);
  const L = lesson({ turn: 2, active: 'opp', step: 'blockers', you: { battlefield: [{ ref: 'b', name: 'Bear', ct: { p: 2 } }] }, opp: { battlefield: [{ ref: 'g', name: 'Gang', tapped: true }] }, combat: { attacks: { g: 'you' }, blocks: { b: 'g' } } });
  L.cards = { ...cards, Gang };
  const e = run(L, start(L), { kind: 'next' });
  same('704.5q: two +1/+1 and three -1/-1 leave one -1/-1: a 1/1', [e.you.battlefield[0]?.ct, statsNow(e, 'b')], [{ m: 1 }, { power: 1, toughness: 1 }]); }
// Auras (303.4b, 704.5m): Unholy Strength enchants; when the creature dies the Aura goes too, an Equipment stays (704.5n); Pacifism stops attacks
{ const Strength = { t: 'Enchantment — Aura', m: '', k: ['Enchant'], spell: { target: 'creature' }, aura: { p: 2, t: 1 } };
  const Pacifism = { t: 'Enchantment — Aura', m: '', k: ['Enchant'], spell: { target: 'creature' }, aura: { noAttack: true, noBlock: true } };
  const Collar = { t: 'Artifact — Equipment', m: '', k: [], grant: { k: ['Lifelink'] } };
  const L = lesson({ step: 'main1', you: { battlefield: [{ ref: 'b', name: 'Bear' }, { ref: 'c', name: 'Collar', att: 'b' }], hand: [{ ref: 's', name: 'Strength' }, { ref: 'p', name: 'Pacifism' }] }, opp: { hand: [{ ref: 'sh', name: 'Shock' }] } });
  L.cards = { ...cards, Strength, Pacifism, Collar };
  const on = run(L, start(L), { kind: 'cast', ref: 's', target: 'b' }, { kind: 'pass' });
  same('303.4b: the Aura enters attached: the Bears are 4/3', [on.you.battlefield.find((c) => c.uid === 's')?.att, statsNow(on, 'b')], ['b', { power: 4, toughness: 3 }]);
  const L2 = lesson({ step: 'main1', you: { battlefield: [{ ref: 'b', name: 'Elf' }, { ref: 'c', name: 'Collar', att: 'b' }, { ref: 's', name: 'Strength', att: 'b' }] }, opp: { hand: [{ ref: 'sh', name: 'Shock' }] } });
  L2.cards = L.cards;
  const dead = run(L2, start(L2), { kind: 'cast', by: 'opp', ref: 'sh', target: 'b', free: true }, { kind: 'pass' });
  same('704.5m and 704.5n: the creature dies; the Aura goes to the graveyard, the Equipment stays unattached', [where(dead, 'b'), where(dead, 's'), where(dead, 'c'), dead.you.battlefield.find((c) => c.uid === 'c')?.att ?? null], ['graveyard', 'graveyard', 'battlefield', null]);
  const L3 = lesson({ step: 'attackers', you: { battlefield: [{ ref: 'b', name: 'Bear' }] }, opp: { battlefield: [{ ref: 'p', name: 'Pacifism', att: 'b' }] } });
  L3.cards = L.cards;
  same('Pacifism: the enchanted creature can’t attack', refused(L3, start(L3), { kind: 'attack', ref: 'b' }), 'Its Aura says it can’t attack.'); }
// Control Magic (302.6): the creature changes sides and can't attack this turn; it stays yours through combat damage; it goes back when the Aura leaves
{ const Control = { t: 'Enchantment — Aura', m: '', k: ['Enchant'], spell: { target: 'creature' }, aura: { control: true } };
  const L = lesson({ step: 'main1', you: { battlefield: [{ ref: 'b', name: 'Bear' }], hand: [{ ref: 'mc', name: 'Control' }] }, opp: { battlefield: [{ ref: 'g', name: 'Giant' }] } });
  L.cards = { ...cards, Control };
  const taken = run(L, start(L), { kind: 'cast', ref: 'mc', target: 'g' }, { kind: 'pass' });
  same('the Giant is on your side now, still owned by them', [taken.you.battlefield.some((c) => c.uid === 'g'), taken.you.battlefield.find((c) => c.uid === 'g')?.owner], [true, 'opp']);
  const attacking = run(L, taken, { kind: 'next' }, { kind: 'next' });
  same('302.6: the taken Giant can’t attack this turn', refused(L, attacking, { kind: 'attack', ref: 'g' }), 'Just taken: can’t attack yet.');
  const fought = run(L, attacking, { kind: 'attack', ref: 'b' }, { kind: 'next' }, { kind: 'next' });
  same('after combat damage the Giant stays on your side, and the Bears hit for 2', [fought.you.battlefield.some((c) => c.uid === 'g'), fought.opp.life], [true, 18]);
  const back = run(L, taken, { kind: 'move', ref: 'mc', to: 'graveyard' });
  same('when the Aura leaves, the Giant goes back to its owner', [back.opp.battlefield.some((c) => c.uid === 'g'), back.you.battlefield.some((c) => c.uid === 'g')], [true, false]); }
// 704.5j: the legend rule; you choose which to keep, and nothing else happens until you do
{ const Legend = C('2/2', [], 'Legendary Creature — Dog');
  const L = lesson({ step: 'main1', you: { battlefield: [{ ref: 'old', name: 'Legend' }], hand: [{ ref: 'new', name: 'Legend' }] } });
  L.cards = { ...cards, Legend };
  const two = run(L, start(L), { kind: 'cast', ref: 'new', free: true }, { kind: 'pass' });
  same('704.5j: a second one with the same name asks which to keep', two.choice, { kind: 'legend', who: 'you', options: ['old', 'new'] });
  same('704.5j: nothing else is allowed until you choose', refused(L, two, { kind: 'next' }), 'Choose which to keep.');
  const kept = run(L, two, { kind: 'keep', ref: 'new' });
  same('704.5j: the one kept stays; the other goes to the graveyard', [where(kept, 'new'), where(kept, 'old'), kept.choice ?? null], ['battlefield', 'graveyard', null]);
  const Pacifism = { t: 'Enchantment — Aura', m: '', k: ['Enchant'], spell: { target: 'creature' }, aura: { noAttack: true, noBlock: true } };
  const L2 = lesson({ step: 'main1', you: { battlefield: [{ ref: 'old', name: 'Legend' }], hand: [{ ref: 'new', name: 'Legend' }] }, opp: { battlefield: [{ ref: 'pac', name: 'Pacifism', att: 'old' }] } });
  L2.cards = { ...L.cards, Pacifism };
  const freed = run(L2, start(L2), { kind: 'cast', ref: 'new', free: true }, { kind: 'pass' }, { kind: 'keep', ref: 'new' });
  same('704.5m: the Pacifism on the one that left goes to its owner’s graveyard', where(freed, 'pac'), 'graveyard'); }
// Treasure (111.10a, 605.1a): sacrificed for one mana of any color, no stack; the token then ceases to exist (111.7)
{ const Treasure = { t: 'Token Artifact — Treasure', m: '', k: [], token: true, sacMana: true };
  const L = lesson({ step: 'main1', you: { battlefield: [{ ref: 't', name: 'Treasure' }] } });
  L.cards = { ...cards, Treasure };
  const e = run(L, start(L), { kind: 'tap', ref: 't', mana: 'U' });
  same('605.1a: the Treasure gives {U} at once and is gone, in no graveyard', [e.you.pool, e.stack.length, where(e, 't')], [{ U: 1 }, 0, null]); }

// Protection (702.16): a card spec protection: ['R'] stops red targeting it (702.16b), red damage to it (702.16e, even without a target) and red
// creatures blocking it (702.16f); a spell that doesn't target it, damage or block it still works (an edict)
{ const Paladin = { t: 'Creature — Knight', m: '{1}{W}{W}', k: ['Protection'], pt: '2/2', protection: ['B', 'R'] };
  const Red = { t: 'Creature — Goblin', m: '{R}', k: [], pt: '1/1' };
  const Green = { t: 'Creature — Bear', m: '{1}{G}', k: [], pt: '2/2' };
  const RedShock = { ...cards.Shock, m: '{R}' };
  const Clasm = { t: 'Sorcery', m: '{1}{R}', k: [], spell: { speed: 'sorcery', target: null, effect: { damageEach: 2 } } };
  const Edict = { t: 'Instant', m: '{B}', k: [], spell: { speed: 'instant', target: 'player', effect: { edict: true } } };
  const L = lesson({ step: 'main1', you: { battlefield: [{ ref: 'red', name: 'Red' }], hand: [{ ref: 'shock', name: 'RedShock' }, { ref: 'clasm', name: 'Clasm' }, { ref: 'edict', name: 'Edict' }] }, opp: { battlefield: [{ ref: 'pal', name: 'Paladin' }] } });
  L.cards = { ...cards, Paladin, Red, Green, RedShock, Clasm, Edict };
  same('702.16b: a red spell can’t target it', refused(L, start(L), { kind: 'cast', ref: 'shock', target: 'pal', free: true }), 'Protection from red.');
  const swept = run(L, start(L), { kind: 'cast', ref: 'clasm', free: true }, { kind: 'pass' });
  same('702.16e: red damage to each creature is prevented on it, and not on the Goblin', [where(swept, 'pal'), swept.opp.battlefield[0].dm ?? 0, where(swept, 'red')], ['battlefield', 0, 'graveyard']);
  const edicted = run(L, start(L), { kind: 'cast', ref: 'edict', target: 'opp', free: true }, { kind: 'pass' });
  same('701.21a: an edict gets past protection (it targets the player; no damage)', where(edicted, 'pal'), 'graveyard');
  const A = lesson({ turn: 2, active: 'opp', step: 'blockers', you: { battlefield: [{ ref: 'red', name: 'Red' }, { ref: 'green', name: 'Green' }] }, opp: { battlefield: [{ ref: 'pal', name: 'Paladin', tapped: true }] }, combat: { attacks: { pal: 'you' } } });
  A.cards = L.cards;
  same('702.16f: a red creature can’t block it', refused(A, start(A), { kind: 'block', ref: 'red', on: 'pal' }), 'Protection from red: can’t block it.');
  same('702.16f: a green one can', allowed(start(A), { kind: 'block', ref: 'green', on: 'pal' }, A).ok, true); }
// Ward (702.21a): targeting their warded creature puts a ward trigger on top; when it resolves you pay, or the spell is countered
{ const Guard = { t: 'Creature — Warrior', m: '{1}{G}', k: ['Ward'], pt: '3/1', ward: 2 };
  const Mountain = { t: 'Basic Land — Mountain', m: '', k: [], mn: ['R'] };
  const RedShock = { ...cards.Shock, m: '{R}' };
  const L = lesson({ step: 'main1', you: { battlefield: [{ ref: 'm1', name: 'Mountain' }, { ref: 'm2', name: 'Mountain' }, { ref: 'm3', name: 'Mountain' }], hand: [{ ref: 'shock', name: 'RedShock' }] }, opp: { battlefield: [{ ref: 'guard', name: 'Guard' }] } });
  L.cards = { ...cards, Guard, Mountain, RedShock };
  const cast = run(L, start(L), { kind: 'tap', ref: 'm1' }, { kind: 'cast', ref: 'shock', target: 'guard' });
  same('702.21a: ward triggers on top of the Shock', cast.stack.map((item) => item.card.n), ['Guard’s ward', 'RedShock']);
  const asked = run(L, cast, { kind: 'pass' });
  same('702.21a: when it resolves, you are asked to pay {2}', [asked.choice?.kind, asked.choice?.cost], ['ward', 2]);
  same('while paying, nothing else is allowed', refused(L, asked, { kind: 'next' }), 'Pay for ward, or don’t.');
  same('605.3a: tapping for mana is allowed while paying', allowed(asked, { kind: 'tap', ref: 'm2' }, L).ok, true);
  same('paying needs the mana in your pool first', refused(L, asked, { kind: 'ward', pay: true }), 'Tap for {2} first.');
  const paid = run(L, asked, { kind: 'tap', ref: 'm2' }, { kind: 'tap', ref: 'm3' }, { kind: 'ward', pay: true }, { kind: 'pass' });
  same('paid: the Shock resolves and the Guard dies', where(paid, 'guard'), 'graveyard');
  const declined = run(L, asked, { kind: 'ward', pay: false });
  same('not paid: the Shock is countered and the Guard lives', [where(declined, 'shock'), where(declined, 'guard'), declined.stack.length], ['graveyard', 'battlefield', 0]);
  const own = lesson({ step: 'main1', you: { battlefield: [{ ref: 'm1', name: 'Mountain' }, { ref: 'guard', name: 'Guard' }], hand: [{ ref: 'shock', name: 'RedShock' }] } });
  own.cards = L.cards;
  same('702.21a: your own spell at your own warded creature doesn’t trigger it', run(own, start(own), { kind: 'tap', ref: 'm1' }, { kind: 'cast', ref: 'shock', target: 'guard' }).stack.length, 1); }
// Scry (701.22a): Opt looks at the top card; you keep it on top or put it on the bottom, then draw
{ const Opt = { t: 'Instant', m: '{U}', k: ['Scry'], spell: { speed: 'instant', target: null, effect: { scry: 1, draw: 1 } } };
  const L = lesson({ step: 'main1', you: { hand: [{ ref: 'opt', name: 'Opt' }], library: [{ ref: 'top', name: 'Forest' }, { ref: 'next', name: 'Bear' }] } });
  L.cards = { ...cards, Opt };
  const looking = run(L, start(L), { kind: 'cast', ref: 'opt', free: true }, { kind: 'pass' });
  same('701.22a: Opt shows you the top card and waits', [looking.choice?.kind, looking.choice?.cards, looking.you.hand.length], ['scry', ['top'], 0]);
  same('while you look, nothing else is allowed', refused(L, looking, { kind: 'next' }), 'Top or bottom?');
  const bottomed = run(L, looking, { kind: 'scry', bottom: ['top'] });
  same('701.22a: to the bottom, then you draw the next card', [bottomed.you.hand.map((c) => c.uid), bottomed.you.library.map((c) => c.uid)], [['next'], ['top']]);
  const kept = run(L, looking, { kind: 'scry', bottom: [] });
  same('701.22a: kept on top, so you draw it', kept.you.hand.map((c) => c.uid), ['top']); }
// Infect (702.90): damage to a player is poison counters, not life (702.90b); to a creature, -1/-1 counters (702.90c); ten poison loses (704.5c)
{ const Elf = { t: 'Creature — Elf', m: '{G}', k: ['Infect'], pt: '1/1' };
  const { L, s } = fight([{ ref: 'elf', name: 'Elf' }], [], {}, { opp: { poison: 8 } });
  L.cards = { ...cards, Elf };
  const hit = run(L, start(L), { kind: 'next' });
  same('702.90b: the Elf gives 1 poison and takes no life', [hit.opp.poison, hit.opp.life], [9, 20]);
  const { L: L2 } = fight([{ ref: 'elf', name: 'Elf' }], [{ ref: 'g', name: 'Giant' }], { g: 'elf' });
  L2.cards = { ...cards, Elf };
  const blocked = run(L2, start(L2), { kind: 'next' });
  same('702.90c: on a creature it is -1/-1 counters, not damage', [blocked.opp.battlefield[0].ct, blocked.opp.battlefield[0].dm ?? 0], [{ m: 1 }, 0]);
  const { L: L3 } = fight([{ ref: 'elf', name: 'Elf' }], [], {}, { opp: { poison: 9 } });
  L3.cards = { ...cards, Elf };
  same('704.5c: ten poison counters lose the game', run(L3, start(L3), { kind: 'next' }).lost, 'opp'); }

// 601.2h: the player chooses how to pay; the tutorial pays generic mana with the spell's own colors first, then from the biggest pile
same('601.2h: {G}{G}{R} pays {1}{G} with green and keeps the red', pay({ G: 2, R: 1 }, parseCost('{1}{G}')), { R: 1 });
same('601.2h: {W}{R}{R} pays {1}{W} with red from the bigger pile', pay({ W: 1, R: 2 }, parseCost('{1}{W}')), { R: 1 });
// Unsummon: a creature goes to its owner's hand; a token ceases to exist (704.5d, 111.8)
{ const Bounce = { t: 'Instant', m: '{U}', k: [], spell: { speed: 'instant', target: 'creature', effect: { bounce: true } } };
  const Token = { t: 'Token Creature — Elephant', k: [], pt: '3/3', token: true };
  const L = lesson({ step: 'main1', you: { hand: [{ ref: 'u1', name: 'Bounce' }, { ref: 'u2', name: 'Bounce' }] }, opp: { battlefield: [{ ref: 'g', name: 'Giant' }, { ref: 't', name: 'Token' }] } });
  L.cards = { ...cards, Bounce, Token };
  const e = run(L, start(L), { kind: 'cast', ref: 'u1', target: 'g', free: true }, { kind: 'pass' }, { kind: 'cast', ref: 'u2', target: 't', free: true }, { kind: 'pass' });
  same('the Giant goes back to its owner’s hand; the token is in no zone', [where(e, 'g'), where(e, 't')], ['hand', null]); }

// The table's tools (the "Using the table" lessons, 2026-12-17): each only in a lesson whose tools list names it
{ const Elephant = { t: 'Token Creature — Elephant', k: [], pt: '3/3', token: true };
  const plain = lesson({ step: 'main1', you: { battlefield: [{ ref: 'b', name: 'Bear' }], library: [{ ref: 'l1', name: 'Elf' }, { ref: 'l2', name: 'Giant' }, { ref: 'l3', name: 'Wurm' }] } });
  const L = { ...plain, cards: { ...cards, Elephant }, tools: ['life', 'counters', 'tokens', 'library', 'move'], tokens: ['Elephant'] };
  const s = start(L);
  same('a lesson without tools refuses a +1/+1 counter, a token and a scry', [refused(plain, start(plain), { kind: 'counter', ref: 'b' }), refused(plain, start(plain), { kind: 'token', name: 'Elephant' }), refused(plain, start(plain), { kind: 'library', what: 'scry' })], ['Not in this lesson.', 'Not in this lesson.', 'Not in this lesson.']);
  same('122.1a: a +1/+1 counter makes the Bear 3/3', statsNow(run(L, s, { kind: 'counter', ref: 'b' }), 'b'), { power: 3, toughness: 3 });
  const copied = run(L, s, { kind: 'copy', ref: 'b' });
  same('707.2: Exact copy is a second Bear, a token', copied.you.battlefield.map((card) => [card.n, Boolean(card.token)]), [['Bear', false], ['Bear', true]]);
  same('111.1: Create token puts an Elephant on the battlefield', run(L, s, { kind: 'token', name: 'Elephant' }).you.battlefield.map((card) => card.n), ['Bear', 'Elephant']);
  same('a token not in the lesson’s list is refused', refused(L, s, { kind: 'token', name: 'Bear' }), 'Not a token here.');
  same('119.3: the life buttons', run(L, s, { kind: 'life', delta: -1 }, { kind: 'life', delta: -1 }, { kind: 'life', delta: 1 }).you.life, 19);
  const scried = run(L, s, { kind: 'library', what: 'scry', count: 1 }, { kind: 'scry', bottom: ['l1'] });
  same('701.22a: scry 1 to the bottom', scried.you.library.map((card) => card.uid), ['l2', 'l3', 'l1']);
  const surveiled = run(L, s, { kind: 'library', what: 'surveil', count: 1 }, { kind: 'surveil', grave: ['l1'] });
  same('701.25a: surveil 1 to the graveyard', [surveiled.you.library.map((card) => card.uid), where(surveiled, 'l1')], [['l2', 'l3'], 'graveyard']);
  same('while surveil waits, only its answer', refused(L, run(L, s, { kind: 'library', what: 'surveil', count: 1 }), { kind: 'counter', ref: 'b' }), 'Top or graveyard?');
  const milled = run(L, s, { kind: 'library', what: 'mill', count: 2 });
  same('701.17a: mill 2 (one at a time, so the second lands on top of the first)', [milled.you.library.map((card) => card.uid), milled.you.graveyard.map((card) => card.uid)], [['l3'], ['l2', 'l1']]);
  same('Move to: the top and the bottom of the library', [run(L, s, { kind: 'move', ref: 'b', to: 'library', bottom: false }).you.library[0].uid, run(L, s, { kind: 'move', ref: 'b', to: 'library', bottom: true }).you.library.at(-1).uid], ['b', 'b']);
  same('Move to the zone it is in is refused', refused(L, s, { kind: 'move', ref: 'b', to: 'battlefield' }), 'Already in the battlefield.');
  const withShock = { ...L, setup: { ...L.setup, you: { ...L.setup.you, hand: [{ ref: 'sh', name: 'Shock' }] } } };
  same('304.4: an instant can’t be moved onto the battlefield', refused(withShock, start(withShock), { kind: 'move', ref: 'sh', to: 'battlefield' }), 'Only permanents go there.'); }

// 104.5 and 800.4a: at a table of four a player who loses leaves the game, and the game goes on; everything they own leaves with them.
{ const L = lesson({ step: 'attackers', you: { battlefield: [{ ref: 'm', name: 'Mountain' }, { ref: 'l', name: 'Linker' }, { ref: 'g', name: 'Bear' }], hand: [{ ref: 'sh', name: 'Shock' }] },
    opp: {}, opp2: { life: 2, battlefield: [{ ref: 'w', name: 'Whiptail' }] }, opp3: {} });
  const anywhere = (s, uid) => ['you', 'opp', 'opp2', 'opp3'].some((who) => Object.values(s[who]).some((zone) => Array.isArray(zone) && zone.some((card) => card.uid === uid)));
  const out = run(L, start(L), { kind: 'tap', ref: 'm' }, { kind: 'cast', ref: 'sh', target: 'opp2' }, { kind: 'pass' });
  same('104.5: a player at 0 at a table of four leaves the game, and the game goes on', [out.players, out.left, out.lost], [['you', 'opp', 'opp3'], ['opp2'], null]);
  same('800.4a: the permanents they own leave the game', anywhere(out, 'w'), false);
  same('800.4a: a player who left can’t be attacked', allowed(out, { kind: 'attack', ref: 'g', target: 'opp2' }, L).ok, false);
  const midCombat = run(L, start(L), { kind: 'attack', ref: 'l', target: 'opp2' }, { kind: 'attack', ref: 'g', target: 'opp3' }, { kind: 'next' },
    { kind: 'tap', ref: 'm' }, { kind: 'cast', ref: 'sh', target: 'opp2' }, { kind: 'pass' }, { kind: 'next' });
  same('800.4e: damage to a player who left isn’t assigned (no lifelink); the others still take theirs', [midCombat.you.life, midCombat.opp3.life], [20, 18]); }

console.log(`All ${checks} tutorial combat checks passed.`);
