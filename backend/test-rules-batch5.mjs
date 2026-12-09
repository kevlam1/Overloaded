// Tests for the fifth batched rules change (2026-12-08, log entry 469; docs/rules-batch5-plan.md), against the local emulator only: until end of turn on a card (eo) and on
// another player's card (fx), combat lanes (atk), quick chat (say), priority (pr), and sleeves and playmats (look).
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { ref, get, set, update, serverTimestamp } from 'firebase/database';

const env = await initializeTestEnvironment({
  projectId: 'demo-overloaded',
  database: { host: '127.0.0.1', port: 9000, rules: readFileSync(new URL('./database.rules.json', import.meta.url), 'utf8') },
});
let checks = 0;
const ok = async (label, promise) => { try { await assertSucceeds(promise); } catch (error) { console.log('FAILED CHECK (expected to succeed):', label); throw error; } checks++; console.log('  ok  ', label); };
const denied = async (label, promise) => { try { await assertFails(promise); } catch (error) { console.log('FAILED CHECK (expected to be denied):', label); throw error; } checks++; console.log('  denied', label); };
const MINUTE = 60 * 1000;
const CARD = { u: 'c1', i: '00000000-0000-4000-8000-000000000001', n: 'Grizzly Bears' };

async function seed(code, { status = 'playing', members = [['alice', '1'], ['bob', '2']], age = 2 * MINUTE, look = null } = {}) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.database();
    const t = `tables/${code}`;
    await set(ref(db, `${t}/meta`), { host: 'alice', createdAt: Date.now() - age, seats: 4, format: 'commander', status, idleLimit: (status === 'lobby' ? 30 : 60) * MINUTE, match: 1 });
    await set(ref(db, `${t}/activity/lastActive`), Date.now() - MINUTE);
    for (const [uid, seat] of members) { await set(ref(db, `${t}/members/${uid}`), { name: uid, seat }); await set(ref(db, `${t}/seats/${seat}`), uid); }
    await set(ref(db, `${t}/public/alice/battlefield/0`), CARD);
    if (look) await set(ref(db, `${t}/look/alice`), look);
  });
}
const as = (uid) => env.authenticatedContext(uid).database();
const alice = as('alice'); const bob = as('bob'); const carol = as('carol');

console.log('until end of turn on my own card: eo = { n, p?, t?, k?, x? }');
await seed('EOT01');
const eo = (value) => set(ref(alice, 'tables/EOT01/public/alice/battlefield/0/eo'), value);
await ok('Alice gives her card +3/+3 until end of turn 4', eo({ n: 4, p: 3, t: 3 }));
await ok('...or flying and first strike', eo({ n: 4, k: { k0: 'flying', k1: 'first-strike' } }));
await ok('...or a note', eo({ n: 4, x: 'Can’t block' }));
await ok('...and takes it off', eo(null));
await denied('the turn it is for', eo({ p: 3 }));
await denied('and an effect, not just a turn', eo({ n: 4 }));
await denied('turn 0 is no turn', eo({ n: 0, p: 1 }));
await denied('no +0', eo({ n: 4, p: 0 }));
await denied('whole numbers', eo({ n: 4, t: 1.5 }));
await denied('six keyword slots: k6 is not one', eo({ n: 4, k: { k6: 'flying' } }));
await denied('slots, not numbers (Firebase would read them back as a list)', eo({ n: 4, k: { 0: 'flying' } }));
await denied('a keyword is a counter key', eo({ n: 4, k: { k0: 'Flying!' } }));
await denied('a note is at most 40 characters', eo({ n: 4, x: 'x'.repeat(41) }));
await denied('nothing else', eo({ n: 4, p: 1, z: 1 }));
await denied('Bob cannot write it on Alice’s card', set(ref(bob, 'tables/EOT01/public/alice/battlefield/0/eo'), { n: 4, p: 3 }));

console.log('until end of turn on another player’s card: fx/{owner}/{from}/{card} = { eo, m }, read and deleted by the owner');
await seed('EOT02');
const fx = { eo: { n: 2, p: 2, t: 2 }, m: 1 };
await ok('Bob gives Alice’s c1 +2/+2', set(ref(bob, 'tables/EOT02/fx/alice/bob/c1'), fx));
await ok('Alice reads it', get(ref(alice, 'tables/EOT02/fx/alice')));
await denied('Bob cannot read Alice’s', get(ref(bob, 'tables/EOT02/fx/alice')));
await ok('Alice deletes it once applied', set(ref(alice, 'tables/EOT02/fx/alice/bob/c1'), null));
await denied('Alice cannot write into her own', set(ref(alice, 'tables/EOT02/fx/alice/bob/c1'), fx));
await denied('Bob cannot send in Carol’s name', set(ref(bob, 'tables/EOT02/fx/alice/carol/c1'), fx));
await denied('nor to himself', set(ref(bob, 'tables/EOT02/fx/bob/bob/c1'), fx));
await denied('nor to someone not at the table', set(ref(bob, 'tables/EOT02/fx/carol/bob/c1'), fx));
await denied('someone not at the table cannot send one', set(ref(carol, 'tables/EOT02/fx/alice/carol/c1'), fx));
await denied('only this match', set(ref(bob, 'tables/EOT02/fx/alice/bob/c1'), { ...fx, m: 2 }));
await denied('a card key', set(ref(bob, 'tables/EOT02/fx/alice/bob/x1'), fx));
await denied('with its effect', set(ref(bob, 'tables/EOT02/fx/alice/bob/c1'), { m: 1 }));
await ok('an effect with only its turn ends the card’s effect', set(ref(bob, 'tables/EOT02/fx/alice/bob/c1'), { eo: { n: 2 }, m: 1 }));
await denied('an effect without its turn', set(ref(bob, 'tables/EOT02/fx/alice/bob/c1'), { eo: { p: 2 }, m: 1 }));
await denied('an effect as on a card', set(ref(bob, 'tables/EOT02/fx/alice/bob/c1'), { eo: { n: 2, p: 0 }, m: 1 }));
await denied('nothing else', set(ref(bob, 'tables/EOT02/fx/alice/bob/c1'), { ...fx, z: 'exile' }));
await seed('EOT03', { status: 'lobby' });
await denied('not in the lobby', set(ref(bob, 'tables/EOT03/fx/alice/bob/c1'), fx));
await seed('EOT04', { age: 9 * 60 * MINUTE });
await denied('not at a table past its 8 hours', set(ref(bob, 'tables/EOT04/fx/alice/bob/c1'), fx));

console.log('combat lanes: public/{uid}/atk = { n, a: { cN: target } }');
await seed('ATK01');
const atk = (who, value) => set(ref(who, 'tables/ATK01/public/alice/atk'), value);
await ok('Alice attacks Bob with c1 and Bob’s planeswalker c7 with c2', atk(alice, { n: 3, a: { c1: 'bob', c2: 'bob:c7' } }));
await ok('Bob sees it', get(ref(bob, 'tables/ATK01/public/alice/atk')));
await ok('Alice ends combat', atk(alice, null));
await denied('the turn', atk(alice, { a: { c1: 'bob' } }));
await denied('an attacker is a card', atk(alice, { n: 3, a: { x1: 'bob' } }));
await denied('a player or a card of one', atk(alice, { n: 3, a: { c1: 'bob:x7' } }));
await denied('nothing else', atk(alice, { n: 3, a: { c1: 'bob' }, z: 1 }));
await denied('Bob cannot write Alice’s', atk(bob, { n: 3, a: { c1: 'bob' } }));

console.log('quick chat: public/{uid}/say = { i, at: now }');
await seed('SAY01');
const say = (who, value) => set(ref(who, 'tables/SAY01/public/alice/say'), value);
await ok('Alice says GG', say(alice, { i: 'gg', at: serverTimestamp() }));
await denied('at the server’s time, not an old one', say(alice, { i: 'gg', at: Date.now() - MINUTE }));
await denied('a preset id', say(alice, { i: 'GG!', at: serverTimestamp() }));
await denied('with its time', say(alice, { i: 'gg' }));
await denied('nothing else (no free text)', say(alice, { i: 'gg', at: serverTimestamp(), text: 'hi' }));
await denied('Bob cannot speak for Alice', say(bob, { i: 'gg', at: serverTimestamp() }));

console.log('priority: public/{uid}/pr = { s, r }');
await seed('PRI01');
const pr = (who, value) => set(ref(who, 'tables/PRI01/public/alice/pr'), value);
await ok('Alice passes on s12', pr(alice, { s: 's12', r: 'p' }));
await ok('...or holds', pr(alice, { s: 's12', r: 'h' }));
await denied('pass or hold only', pr(alice, { s: 's12', r: 'x' }));
await denied('a stack item id', pr(alice, { s: '12', r: 'p' }));
await denied('with its item', pr(alice, { r: 'p' }));
await denied('nothing else', pr(alice, { s: 's12', r: 'p', z: 1 }));
await denied('Bob cannot pass for Alice', pr(bob, { s: 's12', r: 'p' }));

console.log('sleeves and playmats: look/{uid} = { sl?, mat? }; the sleeve changes only in the lobby');
const picture = (n, kind = 'webp') => `data:image/${kind};base64,${'A'.repeat(n)}`;
await seed('LOOK01', { status: 'lobby' });
await ok('in the lobby Alice sets a sleeve and a playmat', set(ref(alice, 'tables/LOOK01/look/alice'), { sl: picture(1000), mat: picture(5000, 'jpeg') }));
await ok('...and changes her sleeve', set(ref(alice, 'tables/LOOK01/look/alice/sl'), picture(2000)));
await ok('Bob sees them', get(ref(bob, 'tables/LOOK01/look/alice')));
await denied('someone not at the table does not', get(ref(carol, 'tables/LOOK01/look/alice')));
await denied('Bob cannot set Alice’s', set(ref(bob, 'tables/LOOK01/look/alice/mat'), picture(10)));
await denied('someone not at the table cannot set one', set(ref(carol, 'tables/LOOK01/look/carol'), { mat: picture(10) }));
await denied('a sleeve is at most 60,000 characters', set(ref(alice, 'tables/LOOK01/look/alice/sl'), picture(60000)));
await ok('a playmat up to 280,000', set(ref(alice, 'tables/LOOK01/look/alice/mat'), picture(279000)));
await denied('...not more', set(ref(alice, 'tables/LOOK01/look/alice/mat'), picture(280000)));
await denied('WebP or JPEG only', set(ref(alice, 'tables/LOOK01/look/alice/mat'), picture(100, 'png')));
await denied('base64 only', set(ref(alice, 'tables/LOOK01/look/alice/mat'), 'data:image/webp;base64,<b>'));
await denied('nothing else', set(ref(alice, 'tables/LOOK01/look/alice/back'), picture(100)));
await seed('LOOK02', { look: { sl: picture(1000), mat: picture(1000) } });
await ok('in a match Alice changes her playmat', set(ref(alice, 'tables/LOOK02/look/alice/mat'), picture(3000)));
await ok('...or takes it away', set(ref(alice, 'tables/LOOK02/look/alice/mat'), null));
await denied('...but not her sleeve', set(ref(alice, 'tables/LOOK02/look/alice/sl'), picture(2000)));
await denied('...nor takes it away', set(ref(alice, 'tables/LOOK02/look/alice/sl'), null));
await denied('...nor takes both away', set(ref(alice, 'tables/LOOK02/look/alice'), null));
await ok('a write of both that keeps the sleeve is fine', update(ref(alice, 'tables/LOOK02/look/alice'), { sl: picture(1000), mat: picture(4000) }));
await seed('LOOK03', { status: 'lobby', age: 9 * 60 * MINUTE });
await denied('not at a table past its 8 hours', set(ref(alice, 'tables/LOOK03/look/alice/mat'), picture(10)));

await env.cleanup();
console.log(`All ${checks} batch-5 rule checks passed.`);
