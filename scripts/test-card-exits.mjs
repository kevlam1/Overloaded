// Tests for shared/card-exits.mjs: which battlefield cards went to a graveyard or exile, and which tokens stopped existing, between two snapshots of a player's zones.
import { cardExits } from '../shared/card-exits.mjs';

let checks = 0;
const same = (label, actual, expected) => {
  checks++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) { console.log(`FAILED CHECK: ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); process.exit(1); }
};
const card = (uid, extra = {}) => ({ uid, n: uid, ...extra });
const before = { battlefield: [card('c1'), card('c2'), card('c3'), card('t1', { tok: true })], graveyard: [card('c9')], exile: [] };

same('a creature died', cardExits(before, { battlefield: [card('c2'), card('c3'), before.battlefield[3]], graveyard: [card('c1'), card('c9')], exile: [] }), [{ uid: 'c1', to: 'graveyard' }]);
same('a card was exiled', cardExits(before, { battlefield: [card('c1'), card('c3'), before.battlefield[3]], graveyard: [card('c9')], exile: [card('c2')] }), [{ uid: 'c2', to: 'exile' }]);
same('a token left: it is gone, wherever it went', cardExits(before, { battlefield: [card('c1'), card('c2'), card('c3')], graveyard: [card('c9')], exile: [] }), [{ uid: 't1', to: 'gone' }]);
same('a board wipe: every card, in battlefield order', cardExits(before, { battlefield: [], graveyard: [card('c3'), card('c1'), card('c2'), card('c9')], exile: [] }).map((e) => `${e.uid}:${e.to}`), ['c1:graveyard', 'c2:graveyard', 'c3:graveyard', 't1:gone']);
same('a card returned to the hand (or a library): not one', cardExits(before, { battlefield: [card('c2'), card('c3'), before.battlefield[3]], graveyard: [card('c9')], exile: [] }), []);
same('a card that was already in the graveyard: not one', cardExits(before, { ...before, graveyard: [card('c9')] }), []);
same('a card from the graveyard to exile: not one (it was not on the battlefield)', cardExits(before, { ...before, graveyard: [], exile: [card('c9')] }), []);
same('nothing moved: none', cardExits(before, before), []);
same('the first snapshot (the page has just loaded): none', [cardExits(null, before), cardExits(before, null)], [[], []]);
same('zones missing from a snapshot count as empty', cardExits({ battlefield: [card('c1')] }, { graveyard: [card('c1')] }), [{ uid: 'c1', to: 'graveyard' }]);

console.log(`All ${checks} card exit checks passed.`);
