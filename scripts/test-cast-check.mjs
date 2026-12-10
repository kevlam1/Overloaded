// Tests for shared/cast-check.mjs: "Can I cast this?" (log entry 508): reading a mana cost, the plain "spells cost {N} more/less" lines (texts copied from Scryfall's
// Oracle file, 2026-11-05), and whether my untapped sources and mana box pay a cost. Run: node scripts/test-cast-check.mjs
import { parseCost, readCostLine, costLinesOf, costChange, canPay, costColors } from '../shared/cast-check.mjs';

let checks = 0;
const same = (label, actual, expected) => {
  checks++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) { console.log(`FAILED CHECK: ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); process.exit(1); }
};
const pay = (cost, sources, more = {}) => canPay(parseCost(cost), { sources, ...more });

// costs
same('a cost: generic and colored', [parseCost('{2}{G}{G}').generic, parseCost('{2}{G}{G}').need.G], [2, 2]);
same('X counts as 0, Phyrexian is paid with life', [parseCost('{X}{R}').generic, parseCost('{B/P}').need.B], [0, 0]);
same('a hybrid pip has two options', parseCost('{G/W}').hybrid, [['G', 'W']]);
same('an unknown symbol: null', parseCost('{Q}'), null);
same('colors from the cost', [...costColors('{1}{W}{U/B}')], ['W', 'U', 'B']);

// paying
same('two Forests pay {1}{G}', pay('{1}{G}', [['G'], ['G']]), true);
same('one Forest does not pay {1}{G}', pay('{1}{G}', [['G']]), false);
same('Islands do not pay {G}', pay('{G}', [['U'], ['U']]), false);
same('a dual land is used for the color it is needed for', pay('{U}{G}', [['G', 'U'], ['G']]), true);
same('Sol Ring pays {2} alone', pay('{2}', [['CC']]), true);
same('{C} needs colorless mana', [pay('{C}', [['G']]), pay('{C}', [['C']])], [false, true]);
same('the mana box counts', pay('{1}{R}', [['G']], { pool: { R: 1 } }), true);
same('a hybrid pip takes either color', [pay('{G/W}', [['W']]), pay('{G/W}', [['U']])], [true, false]);
same('{2/U} can be paid with two of anything', pay('{2/U}', [['G'], ['G']]), true);
same('a land with no sources: a free spell still glows', pay('{0}', []), true);

// cost lines
same('Thalia: noncreature spells cost 1 more, for everyone', readCostLine('Noncreature spells cost {1} more to cast.'), { who: 'all', amount: 1, groups: [['Noncreature']] });
same('Sphere: every spell', readCostLine('Spells cost {1} more to cast.'), { who: 'all', amount: 1, groups: [[]] });
same('a Medallion: only my own spells', readCostLine('Green spells you cast cost {1} less to cast.'), { who: 'you', amount: -1, groups: [['Green']] });
same('Grand Arbiter: my opponents\' spells', readCostLine('Spells your opponents cast cost {1} more to cast.').who, 'opponents');
same('a condition is not read', [readCostLine('The first creature spell you cast each turn costs {1} less to cast.'), readCostLine('Creature spells with flying you cast cost {1} less to cast.')], [null, null]);
same('reminder text is skipped', costLinesOf('Affinity for artifacts (This spell costs {1} less to cast for each artifact you control.)'), []);
{
  const thalia = { line: readCostLine('Noncreature spells cost {1} more to cast.'), mine: false };
  const medallion = { line: readCostLine('Green spells you cast cost {1} less to cast.'), mine: true };
  const theirMedallion = { line: medallion.line, mine: false };
  const arbiter = { line: readCostLine('Spells your opponents cast cost {1} more to cast.'), mine: false };
  same('their Thalia taxes my sorcery, not my creature', [costChange([thalia], 'Sorcery', new Set(['G'])), costChange([thalia], 'Creature — Elf', new Set(['G']))], [1, 0]);
  same('my Medallion helps my green spell; theirs does not', [costChange([medallion], 'Creature — Elf', new Set(['G'])), costChange([theirMedallion], 'Creature — Elf', new Set(['G']))], [-1, 0]);
  same('their Grand Arbiter taxes me', costChange([arbiter], 'Instant', new Set(['U'])), 1);
  same('a tax makes {1}{G} need three sources', [pay('{1}{G}', [['G'], ['G']], { extra: 1 }), pay('{1}{G}', [['G'], ['G'], ['G']], { extra: 1 })], [false, true]);
  same('a reduction lowers only generic mana', [pay('{1}{G}', [['G']], { extra: -1 }), pay('{G}{G}', [['G']], { extra: -1 })], [true, false]);
}
same('a kind made of two words: White creature spells', costChange([{ line: readCostLine('White creature spells you cast cost {1} less to cast.'), mine: true }], 'Creature — Human', new Set(['W'])), -1);
same('either kind: Instant and sorcery spells', [['Instant'], ['Sorcery'], ['Creature']].map(([type]) => costChange([{ line: readCostLine('Instant and sorcery spells you cast cost {1} less to cast.'), mine: true }], type, new Set())), [-1, -1, 0]);
console.log(`All ${checks} cast check checks passed.`);
