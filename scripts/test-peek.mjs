// Checks of shared/peek.mjs (asking to see another player's library or hand). Run: node scripts/test-peek.mjs
import { makeAsk, readAsks, makeShown, makeRefusal, readShown, MAX_SHOWN } from '../shared/peek.mjs';

let checks = 0;
const fail = (label, detail) => { console.log(`FAILED CHECK: ${label}: ${detail}`); process.exit(1); };
const same = (label, got, want) => { checks++; if (JSON.stringify(got) !== JSON.stringify(want)) fail(label, `expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`); };
const ID = '2cc8a1e2-4b2a-4b1e-9c11-0123456789ab';

same('a request names the zone, the match and a number', makeAsk('hand', 2, 1234.7), { z: 'hand', m: 2, k: 1234 });
checks++; try { makeAsk('sideboard', 1); fail('a sideboard request', 'was made'); } catch { /* refused */ }
same('requests of this match only, oldest first', readAsks({ bob: { z: 'library', m: 1, k: 9 }, carol: { z: 'hand', m: 1, k: 3 }, dave: { z: 'hand', m: 0, k: 1 }, eve: { z: 'deck', m: 1, k: 2 } }, 1), [{ from: 'carol', z: 'hand', k: 3 }, { from: 'bob', z: 'library', k: 9 }]);
same('nothing stored is no requests', [readAsks(null, 1), readAsks('x', 1)], [[], []]);
const shown = makeShown({ z: 'library', k: 5 }, 1, [{ n: 'Island', i: ID }, { n: 'Sol Ring', i: ID, p: ID, t: 'Artifact', tapped: true }, { n: 'Odd', i: 'not-an-id' }]);
same('a shown zone keeps only names and real ids, in order', shown, { z: 'library', m: 1, k: 5, cards: [{ n: 'Island', i: ID }, { n: 'Sol Ring', i: ID, p: ID }, { n: 'Odd' }] });
same('an empty zone is shown with no cards', makeShown({ z: 'hand', k: 5 }, 1, []), { z: 'hand', m: 1, k: 5 });
same('at most 250 cards', makeShown({ z: 'library', k: 1 }, 1, Array.from({ length: 300 }, () => ({ n: 'Island' }))).cards.length, MAX_SHOWN);
same('a refusal', makeRefusal({ z: 'hand', k: 4 }, 1), { z: 'hand', m: 1, k: 4, no: true });
same('what was shown to me, newest first, as lists (the database may give an object)', readShown({ alice: { z: 'library', m: 1, k: 5, cards: { 0: { n: 'Island' }, 1: { n: 'Forest' } } }, bob: { z: 'hand', m: 1, k: 8, no: true }, old: { z: 'hand', m: 0, k: 9 } }, 1),
  [{ from: 'bob', z: 'hand', k: 8, no: true, cards: [] }, { from: 'alice', z: 'library', k: 5, no: false, cards: [{ n: 'Island' }, { n: 'Forest' }] }]);
console.log(`All ${checks} peek checks passed.`);
