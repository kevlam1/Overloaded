// Tests for shared/damage.mjs: damage marked on a creature, shown only in the turn it was dealt, and its menu lines and clicks (one check per player action).
import { markDamage, damageOn, withDamage, dropOldDamage, isDamageKey, damageKey } from '../shared/damage.mjs';
import { beginTurn } from '../shared/zones.mjs';
import { counterChips, marksSentence, markClick, markToast } from '../shared/marks.mjs';
import { menuItems, menuAction } from '../shared/card-menu.mjs';
import { countersText } from '../shared/board-summary.mjs';
import { packCard, unpackCard } from '../shared/game-sync.mjs';

let checks = 0;
const same = (label, actual, expected) => {
  checks++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) { console.log(`FAILED CHECK: ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); process.exit(1); }
};
const throws = (label, run) => { checks++; try { run(); } catch { return; } console.log(`FAILED CHECK: ${label}: did not throw`); process.exit(1); };
const ID = '0000579f-7b35-4ed3-b44c-db2a538066fe';
const giant = { uid: 'c1', i: ID, n: 'Hill Giant' };
const game = (cards = [giant], turn = 5) => ({ turn, zones: { battlefield: cards, hand: [], library: [], graveyard: [], exile: [], command: [], sideboard: [] } });
const on = (g) => g.zones.battlefield[0];

const hit = markDamage(game(), 'c1', 2, 5);
same('marking 2 damage stores it under the turn', on(hit).ct, { dmg5: 2 });
same('it shows in that turn', damageOn(on(hit), 5), 2);
same('it is gone in the next turn', damageOn(on(hit), 6), 0);
same('marking more adds to it', on(markDamage(hit, 'c1', 1, 5)).ct, { dmg5: 3 });
same('taking it all off leaves no counters', 'ct' in on(markDamage(hit, 'c1', -2, 5)), false);
same('taking off more than is there stops at none', 'ct' in on(markDamage(hit, 'c1', -9, 5)), false);
same('marking in a later turn drops the old damage first', on(markDamage(hit, 'c1', 1, 6)).ct, { dmg6: 1 });
throws('a card not on the battlefield is refused', () => markDamage(game([]), 'c1', 1, 5));
throws('no turn yet is refused', () => markDamage(game(), 'c1', 1, 0));

const withPlus = markDamage(game([{ ...giant, ct: { p: 1 } }]), 'c1', 2, 5);
same('drawn: dm is this turn\'s damage, the counters stay', withDamage(on(withPlus), 5), { ...giant, ct: { p: 1 }, dm: 2 });
same('drawn next turn: no damage and no damage counter', withDamage(on(withPlus), 6), { ...giant, ct: { p: 1 } });
same('damage is never a counter chip', counterChips(on(withPlus)).map((chip) => chip.kind), ['p']);
same('nor in the board summary', countersText(on(withPlus).ct), '+1/+1 ×1');
same('the card\'s words say the damage', marksSentence(withDamage(on(hit), 5), '3/3'), '2 damage.');
same('a new turn takes old damage off', 'ct' in on(beginTurn(hit, 6)), false);
same('dropOldDamage keeps this turn\'s', on(dropOldDamage(hit, 5)).ct, { dmg5: 2 });
same('the damage counter goes over the network and back', unpackCard(packCard(on(hit)))?.ct, { dmg5: 2 });

const labels = (items) => items.map((item) => item.label);
same('the menu offers Mark damage for a creature', labels(menuItems(giant, 'battlefield', { damage: { marked: 0 } })).includes('Mark damage...'), true);
same('and Remove damage once it has some', labels(menuItems(giant, 'battlefield', { damage: { marked: 2 } })).includes('Remove damage'), true);
same('no damage lines without the page saying so (a land)', labels(menuItems(giant, 'battlefield', {})).some((label) => /damage/.test(label)), false);
same('Mark damage... asks for the amount', menuItems(giant, 'battlefield', { damage: { marked: 0 } }).find((item) => item.id === 'damage').ask.unit, 'damage');
const marked = menuAction('damage', giant, 3, { turn: 5 });
same('Mark damage 3 from the menu', on(marked.run(game())).ct, { dmg5: 3 });
same('its message', marked.message, 'Marked 3 damage on Hill Giant.');
same('Remove damage from the menu', 'ct' in on(menuAction('damage-clear', on(hit), 1, { turn: 5 }).run(hit)), false);
same('a click on the damage tag adds 1', on(markClick({ mark: 'chip', kind: damageKey(5) }).run(hit, 'c1')).ct, { dmg5: 3 });
same('a right-click takes 1 off', on(markClick({ mark: 'chip', kind: damageKey(5), remove: true }).run(hit, 'c1')).ct, { dmg5: 1 });
same('the tag\'s floating text', markToast({ mark: 'chip', kind: damageKey(5) }), { text: '+1 damage', tone: 'down' });
same('a damage key is told from a counter', [isDamageKey('dmg5'), isDamageKey('lore'), isDamageKey('dmg')], [true, false, false]);

console.log(`All ${checks} damage checks passed.`);
