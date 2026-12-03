// Tests for shared/precons.mjs: the reader of /precons/commander.json, the search, and a precon as a deck card. No browser, no network.
import { readPrecons, searchPrecons, preconEntry, pairCollectors, filterPreconColors, togglePreconColor } from '../shared/precons.mjs';
import { mainDeckCount } from '../shared/deck-preview.mjs';

let checks = 0;
const same = (label, actual, expected) => { checks++; if (JSON.stringify(actual) !== JSON.stringify(expected)) { console.log(`FAILED CHECK: ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); process.exit(1); } };

const P = '45851394-b8f3-4713-8239-afcb387d47c5';
const good = { id: 'VirtueAndValor_WOC', name: 'Virtue and Valor', set: 'WOC', date: '2023-09-08', commanders: [{ n: 'Ellivère of the Wild Court', p: P }], size: 100, text: 'COMMANDER:\n1 Ellivere of the Wild Court (WOC) 2 *F*' };
const decks = readPrecons({ decks: [good, { ...good, id: 'Bad', commanders: [{ n: 'X', p: 'not-an-id' }] }, { ...good }, { ...good, id: 'NoSize', size: 0 }] });
same('a good deck is kept; a bad id, a repeated id and a bad size are left out', decks.map((d) => d.id), ['VirtueAndValor_WOC']);
same('a file that is not the list reads as nothing', [readPrecons(null), readPrecons({ decks: 3 })], [null, null]);
same('search by name, commander (accents do not matter), set and year', ['valor', 'ellivere', 'woc 2023', 'woc 2024'].map((q) => searchPrecons(decks, q).length), [1, 1, 1, 0]);
const entry = preconEntry(decks[0]);
same('as a deck card: a Commander deck of 100 with its commander and printing', [entry.format, mainDeckCount(entry.deck), entry.deck.cards[0].p, entry.deck.cards[0].section], ['commander', 100, P, 'commander']);
console.log(`All ${checks} precon checks passed.`);

// Collector's Editions ride on their normal deck
{
  const base = { ...good, id: 'Limit_FIC', name: 'Limit Break (FINAL FANTASY VII)', set: 'FIC' };
  const ce = { ...base, id: 'LimitCE_FIC', name: "Limit Break Collector's Edition (FINAL FANTASY VII)" };
  const lone = { ...base, id: 'Lone_FIC', name: "Lone Collector's Edition" };
  const other = { ...ce, id: 'OtherSet', set: 'XYZ' };
  const list = pairCollectors(readPrecons({ decks: [base, ce, lone, other] }));
  same("a Collector's Edition is carried by its normal deck (same set and commander), not listed alone; one with no normal deck stays", list.map((d) => [d.id, d.collector?.id ?? null]), [['Limit_FIC', 'LimitCE_FIC'], ['Lone_FIC', null], ['OtherSet', null]]);
  console.log("All Collector's Edition checks passed.");
}

// The color filter (2026-12-03 feedback)
{
  const decks = [{ id: 'w' }, { id: 'wu' }, { id: 'wub' }, { id: 'none' }, { id: 'g' }];
  const colorsOf = (deck) => ({ w: 'W', wu: 'WU', wub: 'WUB', none: '', g: 'G' })[deck.id];
  const ids = (picked) => filterPreconColors(decks, new Set(picked), colorsOf).map((d) => d.id);
  same('nothing picked shows every precon', ids([]), ['w', 'wu', 'wub', 'none', 'g']);
  same('W shows every deck with white in it', ids(['W']), ['w', 'wu', 'wub']);
  same('W and U show the decks with both', ids(['W', 'U']), ['wu', 'wub']);
  same('C shows the colorless decks', ids(['C']), ['none']);
  same('picking C clears the colors', [...togglePreconColor(new Set(['W', 'U']), 'C')], ['C']);
  same('picking a color clears C', [...togglePreconColor(new Set(['C']), 'R')], ['R']);
  same('picking a picked color unpicks it', [...togglePreconColor(new Set(['W', 'U']), 'W')], ['U']);
  console.log('All precon color filter checks passed.');
}
