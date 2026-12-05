// Tests for the third batched rules change (2026-12-02), against the local emulator only: any player may change another's life in every view, up to 9e15,
// and asking to see another player's library or hand (tables/{code}/ask and shown).
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { ref, get, set, update } from 'firebase/database';

const env = await initializeTestEnvironment({
  projectId: 'demo-overloaded',
  database: { host: '127.0.0.1', port: 9000, rules: readFileSync(new URL('./database.rules.json', import.meta.url), 'utf8') },
});
let checks = 0;
const ok = async (label, promise) => { try { await assertSucceeds(promise); } catch (error) { console.log('FAILED CHECK (expected to succeed):', label); throw error; } checks++; console.log('  ok  ', label); };
const denied = async (label, promise) => { try { await assertFails(promise); } catch (error) { console.log('FAILED CHECK (expected to be denied):', label); throw error; } checks++; console.log('  denied', label); };
const MINUTE = 60 * 1000;
const ID = '2cc8a1e2-4b2a-4b1e-9c11-0123456789ab';

async function seed(code, { status = 'lobby', members = [['alice', '1'], ['bob', '2']] } = {}) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.database();
    const t = `tables/${code}`;
    await set(ref(db, `${t}/meta`), { host: 'alice', createdAt: Date.now() - 2 * MINUTE, seats: 4, format: 'commander', status, idleLimit: (status === 'lobby' ? 30 : 60) * MINUTE, match: 1 });
    await set(ref(db, `${t}/activity/lastActive`), Date.now() - MINUTE);
    for (const [uid, seat] of members) { await set(ref(db, `${t}/members/${uid}`), { name: uid, seat }); await set(ref(db, `${t}/seats/${seat}`), uid); }
  });
}
const as = (uid) => env.authenticatedContext(uid).database();
const alice = as('alice'); const bob = as('bob'); const carol = as('carol'); const dave = as('dave');

console.log('life: anyone at the table, in any view, up to 9e15');
await seed('LIFE01', { status: 'playing' });
await env.withSecurityRulesDisabled(async (ctx) => { await set(ref(ctx.database(), 'tables/LIFE01/public/alice'), { life: 40, match: 1 }); });
await ok('Bob drains Alice in Grid view: her life goes down', set(ref(bob, 'tables/LIFE01/public/alice/life'), 38));
await ok('Alice sets her own life to 9e15', set(ref(alice, 'tables/LIFE01/public/alice/life'), 9000000000000000));
await denied('...but not past it', set(ref(alice, 'tables/LIFE01/public/alice/life'), 9000000000000002));
await denied('someone not at the table cannot change it', set(ref(carol, 'tables/LIFE01/public/alice/life'), 1));
await denied('a life total is a whole number', set(ref(bob, 'tables/LIFE01/public/alice/life'), 1.5));
await seed('LIFE02', { status: 'lobby' });
await env.withSecurityRulesDisabled(async (ctx) => { await set(ref(ctx.database(), 'tables/LIFE02/public/alice'), { life: 40, match: 1 }); });
await denied('not in the lobby', set(ref(bob, 'tables/LIFE02/public/alice/life'), 1));

console.log('asking to see a library or hand');
await seed('PEEK01', { status: 'playing' });
const ask = { z: 'library', m: 1, k: 7 };
await ok('Bob asks to see Alice’s library', set(ref(bob, 'tables/PEEK01/ask/alice/bob'), ask));
await ok('Alice reads the requests made to her', get(ref(alice, 'tables/PEEK01/ask/alice')));
await denied('Bob cannot read all of Alice’s requests', get(ref(bob, 'tables/PEEK01/ask/alice')));
await ok('...only his own', get(ref(bob, 'tables/PEEK01/ask/alice/bob')));
await denied('Bob cannot ask in Alice’s name', set(ref(bob, 'tables/PEEK01/ask/bob/alice'), ask));
await denied('nor ask to see his own', set(ref(bob, 'tables/PEEK01/ask/bob/bob'), ask));
await denied('only a library or a hand', set(ref(bob, 'tables/PEEK01/ask/alice/bob'), { ...ask, z: 'sideboard' }));
await denied('only for this match', set(ref(bob, 'tables/PEEK01/ask/alice/bob'), { ...ask, m: 2 }));
await denied('nothing else in it', set(ref(bob, 'tables/PEEK01/ask/alice/bob'), { ...ask, extra: 1 }));
await denied('someone not at the table cannot ask', set(ref(carol, 'tables/PEEK01/ask/alice/carol'), ask));
const shown = { z: 'library', m: 1, k: 7, cards: [{ n: 'Island', i: ID }, { n: 'Sol Ring', i: ID, p: ID }] };
await ok('Alice shows Bob her library', set(ref(alice, 'tables/PEEK01/shown/bob/alice'), shown));
await ok('Bob reads what was shown to him', get(ref(bob, 'tables/PEEK01/shown/bob')));
await denied('Alice cannot read what is shown to Bob', get(ref(alice, 'tables/PEEK01/shown/bob')));
await denied('Bob cannot write what Alice shows', set(ref(bob, 'tables/PEEK01/shown/bob/alice'), shown));
await denied('a card needs its name', set(ref(alice, 'tables/PEEK01/shown/bob/alice'), { ...shown, cards: [{ i: ID }] }));
await denied('a card id is a Scryfall id', set(ref(alice, 'tables/PEEK01/shown/bob/alice'), { ...shown, cards: [{ n: 'Island', i: 'x' }] }));
await denied('a card has nothing else', set(ref(alice, 'tables/PEEK01/shown/bob/alice'), { ...shown, cards: [{ n: 'Island', t: 'Land' }] }));
await ok('Alice says no instead', set(ref(alice, 'tables/PEEK01/shown/bob/alice'), { z: 'hand', m: 1, k: 8, no: true }));
await ok('Bob closes it', set(ref(bob, 'tables/PEEK01/shown/bob/alice'), null));
await ok('Alice clears Bob’s request once she has answered', set(ref(alice, 'tables/PEEK01/ask/alice/bob'), null));
await denied('Alice cannot write a request herself', set(ref(alice, 'tables/PEEK01/ask/alice/bob'), ask));

console.log('a card played face down as a 2/2 (fk, Kevin 2026-12-04)');
await seed('FACE01', { status: 'playing' });
const faceCard = (extra) => ({ u: 'c1', i: ID, n: 'Island', ...extra });
await ok('a face-down Morph is stored', set(ref(alice, 'tables/FACE01/public/alice/battlefield'), [faceCard({ f: 1, fk: 'morph' })]));
await ok('so is a plain face-down card', set(ref(alice, 'tables/FACE01/public/alice/battlefield'), [faceCard({ f: 1 })]));
await denied('a kind needs the card face down', set(ref(alice, 'tables/FACE01/public/alice/battlefield'), [faceCard({ fk: 'morph' })]));
await denied('a kind is one of the five', set(ref(alice, 'tables/FACE01/public/alice/battlefield'), [faceCard({ f: 1, fk: 'hidden' })]));

console.log("a member's commander art (art, Kevin 2026-12-04)");
await seed('ART001');
await env.withSecurityRulesDisabled(async (ctx) => { await set(ref(ctx.database(), 'tables/ART001/members/bob/commander'), 'Trostani Discordant'); });
await ok('Bob stores the printing of his commander', set(ref(bob, 'tables/ART001/members/bob/art'), ID));
await denied('an art is a printing id', set(ref(bob, 'tables/ART001/members/bob/art'), 'https://example.com/x.jpg'));
await denied('Alice has no commander, so no art', set(ref(alice, 'tables/ART001/members/alice/art'), ID));
await denied("Alice cannot set Bob's art", set(ref(alice, 'tables/ART001/members/bob/art'), ID));

await env.cleanup();
console.log(`All ${checks} batch-3 rule checks passed.`);
