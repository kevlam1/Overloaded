// Tests for the fourth batched rules change (2026-12-05, log entries 423, 424 and 426), against the local emulator only: marking a player dead (members/{uid}/dead) and the inbox
// for moving another player's card into one of their piles (tables/{code}/inbox). The new player counters of entry 423 are tested in test-rules-game.mjs.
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

async function seed(code, { status = 'playing', members = [['alice', '1'], ['bob', '2']], age = 2 * MINUTE } = {}) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.database();
    const t = `tables/${code}`;
    await set(ref(db, `${t}/meta`), { host: 'alice', createdAt: Date.now() - age, seats: 4, format: 'commander', status, idleLimit: (status === 'lobby' ? 30 : 60) * MINUTE, match: 1 });
    await set(ref(db, `${t}/activity/lastActive`), Date.now() - MINUTE);
    for (const [uid, seat] of members) { await set(ref(db, `${t}/members/${uid}`), { name: uid, seat }); await set(ref(db, `${t}/seats/${seat}`), uid); }
  });
}
const as = (uid) => env.authenticatedContext(uid).database();
const alice = as('alice'); const bob = as('bob'); const carol = as('carol');

console.log('Mark as dead: anyone at the table, for anyone at it, during a match, this match only');
await seed('DEAD01');
await ok('Bob marks Alice dead', set(ref(bob, 'tables/DEAD01/members/alice/dead'), 1));
await ok('Alice takes the mark away', set(ref(alice, 'tables/DEAD01/members/alice/dead'), null));
await ok('Alice marks herself dead', set(ref(alice, 'tables/DEAD01/members/alice/dead'), 1));
await ok('Bob takes her mark away', set(ref(bob, 'tables/DEAD01/members/alice/dead'), null));
await denied('only this match', set(ref(bob, 'tables/DEAD01/members/alice/dead'), 2));
await denied('a number, not true', set(ref(bob, 'tables/DEAD01/members/alice/dead'), true));
await denied('someone not at the table cannot mark anyone', set(ref(carol, 'tables/DEAD01/members/alice/dead'), 1));
await denied('nor a seat no one has', set(ref(bob, 'tables/DEAD01/members/carol/dead'), 1));
await denied('Bob still cannot change Alice’s name', set(ref(bob, 'tables/DEAD01/members/alice/name'), 'Zed'));
await seed('DEAD02', { status: 'lobby' });
await denied('not in the lobby', set(ref(bob, 'tables/DEAD02/members/alice/dead'), 1));
await seed('DEAD03', { age: 9 * 60 * MINUTE });
await denied('not at a table past its 8 hours', set(ref(bob, 'tables/DEAD03/members/alice/dead'), 1));

console.log('the inbox: a move for another player, read only by them');
await seed('INBX01');
const move = { z: 'graveyard', m: 1 };
await ok('Bob sends Alice a move for her card c5', set(ref(bob, 'tables/INBX01/inbox/alice/bob/c5'), move));
await ok('Alice reads her inbox', get(ref(alice, 'tables/INBX01/inbox/alice')));
await denied('Bob cannot read Alice’s inbox', get(ref(bob, 'tables/INBX01/inbox/alice')));
await denied('...nor even his own move in it', get(ref(bob, 'tables/INBX01/inbox/alice/bob/c5')));
await ok('Alice deletes the move once it is done', set(ref(alice, 'tables/INBX01/inbox/alice/bob/c5'), null));
await denied('Alice cannot write a move into her own inbox', set(ref(alice, 'tables/INBX01/inbox/alice/bob/c6'), move));
await denied('Bob cannot send in Alice’s name', set(ref(bob, 'tables/INBX01/inbox/bob/alice/c5'), move));
await denied('nor send himself a move', set(ref(bob, 'tables/INBX01/inbox/bob/bob/c5'), move));
await denied('someone not at the table cannot send one', set(ref(carol, 'tables/INBX01/inbox/alice/carol/c5'), move));
await denied('nor to someone not at the table', set(ref(bob, 'tables/INBX01/inbox/carol/bob/c5'), move));
await ok('every pile: exile, hand, library, its bottom', update(ref(bob, 'tables/INBX01/inbox/alice/bob'), { c1: { z: 'exile', m: 1 }, c2: { z: 'hand', m: 1 }, c3: { z: 'library', m: 1 }, c4: { z: 'bottom', m: 1 } }));
await denied('not the sideboard', set(ref(bob, 'tables/INBX01/inbox/alice/bob/c7'), { z: 'sideboard', m: 1 }));
await denied('not the battlefield', set(ref(bob, 'tables/INBX01/inbox/alice/bob/c7'), { z: 'battlefield', m: 1 }));
await denied('only this match', set(ref(bob, 'tables/INBX01/inbox/alice/bob/c7'), { z: 'exile', m: 2 }));
await denied('a card is c and a number', set(ref(bob, 'tables/INBX01/inbox/alice/bob/x7'), move));
await denied('nothing else in a move', set(ref(bob, 'tables/INBX01/inbox/alice/bob/c7'), { ...move, note: 'hi' }));
await denied('a move has its pile and match', set(ref(bob, 'tables/INBX01/inbox/alice/bob/c7'), { z: 'exile' }));
await seed('INBX02', { status: 'lobby' });
await denied('not in the lobby', set(ref(bob, 'tables/INBX02/inbox/alice/bob/c5'), move));
await seed('INBX03', { age: 9 * 60 * MINUTE });
await denied('not at a table past its 8 hours', set(ref(bob, 'tables/INBX03/inbox/alice/bob/c5'), move));

console.log('other players change my counters (log entry 425)');
await seed('PCNT01');
await env.withSecurityRulesDisabled(async (ctx) => { await set(ref(ctx.database(), 'tables/PCNT01/public/alice'), { life: 40, match: 1, pc: { poison: 2 } }); });
await ok('Bob gives Alice a poison counter', set(ref(bob, 'tables/PCNT01/public/alice/pc/poison'), 3));
await ok('...and the monarch', set(ref(bob, 'tables/PCNT01/public/alice/pc/monarch'), 1));
await ok('...and takes them all away', set(ref(bob, 'tables/PCNT01/public/alice/pc'), null));
await denied('not a counter no one has', set(ref(bob, 'tables/PCNT01/public/alice/pc/storm'), 1));
await denied('not a fraction', set(ref(bob, 'tables/PCNT01/public/alice/pc/poison'), 1.5));
await denied('someone not at the table cannot', set(ref(carol, 'tables/PCNT01/public/alice/pc/poison'), 1));
await denied('Bob still cannot change her commander damage outside the Shared view', set(ref(bob, 'tables/PCNT01/public/alice/cd/2'), 3));
await seed('PCNT02', { status: 'lobby' });
await env.withSecurityRulesDisabled(async (ctx) => { await set(ref(ctx.database(), 'tables/PCNT02/public/alice'), { life: 40, match: 1 }); });
await denied('not in the lobby', set(ref(bob, 'tables/PCNT02/public/alice/pc/poison'), 1));

console.log('poke (log entry 427)');
await seed('POKE01');
await ok('Bob pokes Alice', set(ref(bob, 'tables/POKE01/poke/alice/bob'), Date.now()));
await ok('Alice reads her pokes', get(ref(alice, 'tables/POKE01/poke/alice')));
await denied('Bob cannot read them', get(ref(bob, 'tables/POKE01/poke/alice')));
await denied('Bob cannot poke in Alice’s name', set(ref(bob, 'tables/POKE01/poke/bob/alice'), Date.now()));
await denied('nor poke himself', set(ref(bob, 'tables/POKE01/poke/bob/bob'), Date.now()));
await denied('nor someone not at the table', set(ref(bob, 'tables/POKE01/poke/carol/bob'), Date.now()));
await denied('someone not at the table cannot poke', set(ref(carol, 'tables/POKE01/poke/alice/carol'), Date.now()));
await denied('a time, not text', set(ref(bob, 'tables/POKE01/poke/alice/bob'), 'now'));
await denied('not far in the future', set(ref(bob, 'tables/POKE01/poke/alice/bob'), Date.now() + 60 * MINUTE));
await seed('POKE02', { status: 'lobby' });
await denied('not in the lobby', set(ref(bob, 'tables/POKE02/poke/alice/bob'), Date.now()));

console.log('target arrows (log entry 428)');
await seed('ARRW01');
await env.withSecurityRulesDisabled(async (ctx) => { await set(ref(ctx.database(), 'tables/ARRW01/public/bob'), { life: 40, match: 1 }); });
await ok('Bob aims his c3 at Alice', set(ref(bob, 'tables/ARRW01/public/bob/ar/a0'), { f: 'c3', t: 'alice', k: 't' }));
await ok('...and blocks her c7 with his c4', set(ref(bob, 'tables/ARRW01/public/bob/ar/a11'), { f: 'c4', t: 'alice:c7', k: 'b' }));
await ok('Alice sees his arrows', get(ref(alice, 'tables/ARRW01/public/bob/ar')));
await denied('Alice cannot write his arrows', set(ref(alice, 'tables/ARRW01/public/bob/ar/a1'), { f: 'c3', t: 'alice', k: 't' }));
await denied('twelve slots: a12 is not one', set(ref(bob, 'tables/ARRW01/public/bob/ar/a12'), { f: 'c3', t: 'alice', k: 't' }));
await denied('only Target or Block', set(ref(bob, 'tables/ARRW01/public/bob/ar/a1'), { f: 'c3', t: 'alice', k: 'x' }));
await denied('from a card', set(ref(bob, 'tables/ARRW01/public/bob/ar/a1'), { f: 'alice', t: 'alice', k: 't' }));
await denied('at a player or a card of one', set(ref(bob, 'tables/ARRW01/public/bob/ar/a1'), { f: 'c3', t: 'alice:x', k: 't' }));
await denied('nothing else in an arrow', set(ref(bob, 'tables/ARRW01/public/bob/ar/a1'), { f: 'c3', t: 'alice', k: 't', note: 'hi' }));
await ok('Bob clears his arrows', set(ref(bob, 'tables/ARRW01/public/bob/ar'), null));

await env.cleanup();
console.log(`All ${checks} batch-4 rule checks passed.`);
