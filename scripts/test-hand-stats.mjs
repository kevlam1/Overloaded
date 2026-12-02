// The opening-hand numbers (shared/hand-stats.mjs). One check per behavior.
import { handStats, manaValueOf } from '../shared/hand-stats.mjs';
let checks = 0;
const same = (label, got, want) => { checks += 1; if (JSON.stringify(got) !== JSON.stringify(want)) { console.log('FAILED CHECK:', label, JSON.stringify(got), 'expected', JSON.stringify(want)); process.exit(1); } };
same('mana value: numbers, colors, X as 0, {2/W} as 2', [manaValueOf('{2}{G}{G}'), manaValueOf('{X}{R}'), manaValueOf('{2/W}{U}'), manaValueOf('')], [4, 1, 3, 0]);
const hand = [
  { t: 'Basic Land — Forest', m: '' }, { t: 'Basic Land — Island', m: '' },
  { t: 'Creature — Elf', m: '{G}' }, { t: 'Instant', m: '{1}{U}' }, { t: 'Sorcery', m: '{2}{W}{G}' },
];
same('a hand: 2 lands, the average of the other three, and their colors in WUBRG order', handStats(hand), { lands: 2, spells: 3, early: 2, average: 2.3, colors: ['W', 'U', 'G'] });
same('an empty hand is all zeros', handStats([]), { lands: 0, spells: 0, early: 0, average: 0, colors: [] });
console.log(`All ${checks} hand stats checks passed.`);
