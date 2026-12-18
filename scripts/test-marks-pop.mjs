// Tests for shared/marks-pop.mjs: what springs out beside a card under the pointer (one check per kind of mark).
import { popLines } from '../shared/marks-pop.mjs';

let checks = 0;
const same = (label, actual, expected) => {
  checks++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) { console.log(`FAILED CHECK: ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); process.exit(1); }
};
const giant = { uid: 'c1', n: 'Hill Giant' };
const texts = (card, printed = '3/3') => popLines(card, printed).map((line) => line.text);

same('a card with no marks pops nothing', popLines(giant, '3/3'), []);
same('its printed P/T alone is not a mark', texts({ ...giant, tapped: true }), []);
same('+1/+1 counters: the P/T now and the counters', popLines({ ...giant, ct: { p: 2 } }, '3/3'), [{ text: '5/5', tone: 'up' }, { text: '+1/+1 ×2', tone: 'up' }]);
same('-1/-1 counters are down', popLines({ ...giant, ct: { m: 1 } }, '3/3').map((line) => line.tone), ['down', 'down']);
same('damage: the toughness left and the damage', popLines({ ...giant, dm: 2 }, '3/3'), [{ text: '3/1', tone: 'hurt' }, { text: '2 damage', tone: 'hurt' }]);
same('every counter, past the four the card shows', texts({ ...giant, ct: { lore: 1, oil: 2, stun: 1, shield: 1, flying: 1 } }).length, 5);
same('a counter with an icon keeps it', popLines({ ...giant, ct: { lore: 2 } }, null)[0], { text: 'Lore ×2', tone: 'count', icon: 'counter-lore' });
same('loyalty', texts({ ...giant, ct: { l: 4 } }, null), ['Loyalty 4']);
same('an effect until end of turn', popLines({ ...giant, eo: { n: 3, p: 2, k: ['flying'] } }, '3/3'), [{ text: '5/3', tone: 'up' }, { text: '+2/+0 this turn', tone: 'eot' }, { text: 'Flying this turn', tone: 'eot' }]);
same('the state marks', texts({ ...giant, sick: true, noUntap: true, phased: true }), ['Summoning sick', "Doesn't untap", 'Phased out']);
same('a change with no printed P/T shows the change', texts({ ...giant, mp: 2, mt: 1 }, null), ['+2/+1']);
same('a face-down card with nothing on it pops nothing', popLines({ ...giant, faceDown: true, sick: true }, '2/2'), []);

console.log(`All ${checks} marks pop-out checks passed.`);
