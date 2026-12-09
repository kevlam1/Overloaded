// Tests for shared/monarch.mjs: the Monarch token, who holds it, and when a page sets or clears its own Monarch mark.
import { isMonarchToken, monarchTokens, monarchHolder, monarchMarkChange } from '../shared/monarch.mjs';
import { homeOf } from '../shared/plane.mjs';

let checks = 0;
const same = (label, actual, expected) => {
  checks++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) { console.log(`FAILED CHECK: ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); process.exit(1); }
};

same('the token is one', isMonarchToken({ tok: true, n: 'The Monarch' }), true);
same('its name in other letters is too', isMonarchToken({ tok: true, n: ' the monarch ' }), true);
same('a real card named like it is not (only a token)', isMonarchToken({ n: 'The Monarch' }), false);
same('another token is not', isMonarchToken({ tok: true, n: 'Treasure' }), false);
same('every token on the table, with its owner', monarchTokens({ a: [{ uid: 'c1', n: 'Forest' }, { uid: 'c9', tok: true, n: 'The Monarch' }], b: [] }), [{ owner: 'a', uid: 'c9' }]);
same('two at once (a race): both are found, the first counts', monarchTokens({ a: [{ uid: 'c9', tok: true, n: 'The Monarch' }], b: [{ uid: 'c4', tok: true, n: 'The Monarch' }] }).length, 2);
same('no battlefields: none', monarchTokens(null), []);

same('Seats and Grid: the owner of the battlefield it is on', monarchHolder({ owner: 'a' }), 'a');
same('no token: nobody', monarchHolder(null), null);
const homes = { a: homeOf('1', ['1', '2']), b: homeOf('2', ['1', '2']) };
same("the Shared view: over Bob's home it is Bob's, whoever made it", monarchHolder({ owner: 'a', cell: { col: homes.b.x + 10, row: homes.b.y + 5 } }, homes), 'b');
same("over Alice's own home: Alice's", monarchHolder({ owner: 'a', cell: { col: homes.a.x + 50, row: homes.a.y + 20 } }, homes), 'a');
same('half over a home edge: that home', monarchHolder({ owner: 'a', cell: { col: homes.b.x - 2, row: homes.b.y + 5 } }, homes), 'b');
same("(Kevin, 2026-12-08) its middle past Bob's edge but one cell still on his home: Bob's, not its maker's", monarchHolder({ owner: 'a', cell: { col: homes.b.x + homes.b.w - 1, row: homes.b.y + 5 } }, homes), 'b');
same('just past the edge, touching no home: nobody (the Monarch stays where it was)', monarchHolder({ owner: 'a', cell: { col: homes.b.x + homes.b.w, row: homes.b.y + 5 } }, homes), null);
same('over no home (the middle of the table): nobody', monarchHolder({ owner: 'b', cell: { col: 0, row: 0 } }, homes), null);
same('the Shared view with no place known: its owner', monarchHolder({ owner: 'b' }, homes), 'b');

same('the first look, the token is mine: set my mark', monarchMarkChange(undefined, 'me', 'me'), true);
same("the first look, it is Bob's: clear mine", monarchMarkChange(undefined, 'bob', 'me'), false);
same('it moves to me: set', monarchMarkChange('bob', 'me', 'me'), true);
same('it moves from me to Bob: clear', monarchMarkChange('me', 'bob', 'me'), false);
same('the same holder again: leave my mark alone (a mark set by hand stays)', monarchMarkChange('bob', 'bob', 'me'), null);
same('the token is gone: nobody changes', [monarchMarkChange('me', null, 'me'), monarchMarkChange(undefined, null, 'me')], [null, null]);

console.log(`All ${checks} Monarch checks passed.`);
