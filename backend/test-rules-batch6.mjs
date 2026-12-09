// Tests for the sixth rules change (2026-12-09, log entry 485), against the local emulator only: a player's dungeon, dungeons completed and Ring-bearer (public/{uid}/tr,
// shared/trackers.mjs). Only the player writes their own; everyone at the table can read it with the rest of the public branch.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { ref, set } from 'firebase/database';

const env = await initializeTestEnvironment({
  projectId: 'demo-overloaded',
  database: { host: '127.0.0.1', port: 9000, rules: readFileSync(new URL('./database.rules.json', import.meta.url), 'utf8') },
});
let checks = 0;
const ok = async (label, promise) => { try { await assertSucceeds(promise); } catch (error) { console.log('FAILED CHECK (expected to succeed):', label); throw error; } checks++; console.log('  ok  ', label); };
const denied = async (label, promise) => { try { await assertFails(promise); } catch (error) { console.log('FAILED CHECK (expected to be denied):', label); throw error; } checks++; console.log('  denied', label); };
const MINUTE = 60 * 1000;

async function seed(code) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.database();
    const t = `tables/${code}`;
    await set(ref(db, `${t}/meta`), { host: 'alice', createdAt: Date.now() - 2 * MINUTE, seats: 4, format: 'commander', status: 'playing', idleLimit: 60 * MINUTE, match: 1 });
    await set(ref(db, `${t}/activity/lastActive`), Date.now() - MINUTE);
    for (const [uid, seat] of [['alice', '1'], ['bob', '2']]) { await set(ref(db, `${t}/members/${uid}`), { name: uid, seat }); await set(ref(db, `${t}/seats/${seat}`), uid); }
  });
}
const as = (uid) => env.authenticatedContext(uid).database();
const alice = as('alice'); const bob = as('bob');
const tr = (code, who = 'alice') => `tables/${code}/public/${who}/tr`;

console.log('A player\'s dungeon and Ring-bearer (public/{uid}/tr)');
await seed('TRAK01');
await ok('Alice enters Lost Mine of Phandelver, room 1', set(ref(alice, tr('TRAK01')), { dg: 'lmp:1' }));
await ok('...is in room 3 of Undercity, has completed 2, and her Ring-bearer is c12', set(ref(alice, tr('TRAK01')), { dg: 'under:3', dgc: 2, rb: 'c12' }));
await ok('...and takes it all away', set(ref(alice, tr('TRAK01')), null));
await denied('not a dungeon this site knows', set(ref(alice, tr('TRAK01')), { dg: 'moria:1' }));
await denied('not room 0', set(ref(alice, tr('TRAK01')), { dg: 'lmp:0' }));
await denied('dungeons completed is a whole number from 1', set(ref(alice, tr('TRAK01')), { dgc: 0 }));
await denied('a Ring-bearer is a card', set(ref(alice, tr('TRAK01')), { rb: 'bob' }));
await denied('nothing else under tr', set(ref(alice, tr('TRAK01')), { dg: 'lmp:1', x: 1 }));
await denied('Bob cannot set Alice\'s dungeon', set(ref(bob, tr('TRAK01')), { dg: 'lmp:1' }));

await env.cleanup();
console.log(`All ${checks} rules batch 6 checks passed.`);
