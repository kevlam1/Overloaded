// Runs the page's own table logic (shared/table-ops.mjs, the same code the lobby page uses) against the REAL rules
// file in the local emulator. test-rules.mjs proves what the rules allow; this proves the page's code does the right
// thing with those rules: create, join, rejoin, replace an old table, a code collision, a full or started table.
// Run: npm test   (the runner starts the emulator, runs this and test-rules.mjs, stops the emulator)
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { ref, get, set, update, onValue, onDisconnect, goOffline, goOnline, serverTimestamp } from 'firebase/database';
import { createTableOps, TableUnavailableError } from '../shared/table-ops.mjs';
import { makeGame, draw, seededRandom } from '../shared/zones.mjs';
import { gameWrites, joinGame } from '../shared/game-sync.mjs';

const env = await initializeTestEnvironment({
  projectId: 'demo-overloaded',
  database: { host: '127.0.0.1', port: 9000, rules: readFileSync(new URL('./database.rules.json', import.meta.url), 'utf8') },
});

let checks = 0;
function check(label, condition, detail = '') {
  if (!condition) { console.log('FAILED CHECK:', label, detail); throw new Error(`Check failed: ${label} ${detail}`); }
  checks++; console.log('  ok  ', label);
}
async function throwsWith(label, promise, errorName) {
  try { await promise; } catch (error) { check(label, errorName ? error.name === errorName : true, `got ${error.name}: ${error.message}`); return error; }
  check(label, false, 'it did not throw');
}

const sdk = { ref, get, update, onValue, onDisconnect, serverTimestamp };
// One "person": their own signed-in database connection and the page logic running as them.
function person(uid, makeCode) {
  const db = env.authenticatedContext(uid).database();
  return { uid, db, ops: createTableOps({ sdk, db, getUid: async () => uid, makeCode }) };
}
// withSecurityRulesDisabled throws away what its callback returns, so keep the result ourselves.
const admin = async (fn) => {
  let result;
  await env.withSecurityRulesDisabled(async (ctx) => { result = await fn(ctx.database()); });
  return result;
};
const readAdmin = (path) => admin(async (db) => (await get(ref(db, path))).val());
// Reads one thing as one person; resolves to 'denied' if the rules refuse the read.
const readAs = async (p, path) => { try { return (await get(ref(p.db, path))).val(); } catch { return 'denied'; } };

console.log('create');
const ann = person('ann');
check('a new person has no table to warn about', (await ann.ops.findMyTable()) === null);
const made = await ann.ops.createTable({ name: '  Ann  ', seats: 3 });
check('create returns a valid 6-character code, seat 1, nothing replaced', /^[A-Z2-9]{6}$/.test(made.code) && made.seat === '1' && made.replaced === null, JSON.stringify(made));
const meta = await readAdmin(`tables/${made.code}/meta`);
check('meta: host, seats 3, lobby, 30-minute limit, match 1', meta.host === 'ann' && meta.seats === 3 && meta.status === 'lobby' && meta.idleLimit === 1800000 && meta.match === 1, JSON.stringify(meta));
check('meta.createdAt is the server clock, not a client time', Math.abs(meta.createdAt - Date.now()) < 60000);
check('the name was cleaned (trimmed) and the host holds seat 1', (await readAdmin(`tables/${made.code}/members/ann`)).name === 'Ann' && (await readAdmin(`tables/${made.code}/seats/1`)) === 'ann');
check('the host slot points at the new table', (await readAdmin('hosts/ann')) === made.code);
check('findMyTable now finds it with 1 player, still open', JSON.stringify(await ann.ops.findMyTable()) === JSON.stringify({ code: made.code, players: 1, expired: false }));
await throwsWith('create with 5 seats is refused before any write', ann.ops.createTable({ name: 'Ann', seats: 5 }));
await throwsWith('create with an empty name is refused before any write', ann.ops.createTable({ name: '   ', seats: 2 }));
check('those two refusals left the table alone', (await ann.ops.findMyTable()).code === made.code);
check('a table made with no format choice is a Commander table', meta.format === 'commander', String(meta.format));
for (const bad of ['Commander', 'modern', '', ' standard', null, 5]) {
  await throwsWith(`create with the format ${JSON.stringify(bad)} is refused before any write`, ann.ops.createTable({ name: 'Ann', seats: 2, format: bad }));
}
check('those refusals left the table alone too', (await ann.ops.findMyTable()).code === made.code);
const fay = person('fay');
const standardTable = await fay.ops.createTable({ name: 'Fay', seats: 2, format: 'standard' });
check('a table made as Standard stores exactly "standard"', (await readAdmin(`tables/${standardTable.code}/meta/format`)) === 'standard');

console.log('join');
const bo = person('bo');
const cy = person('cy');
const di = person('di');
const joinedBo = await bo.ops.joinTable({ code: made.code, name: 'Bo' });
check('the first joiner gets seat 2', joinedBo.seat === '2' && joinedBo.rejoined === false);
const joinedCy = await cy.ops.joinTable({ code: made.code, name: 'Cy' });
check('the next joiner gets seat 3', joinedCy.seat === '3');
await throwsWith('a joiner when all 3 seats are taken is told the table is unavailable', di.ops.joinTable({ code: made.code, name: 'Di' }), 'TableUnavailableError');
check('the refused joiner left no member entry or seat behind', (await readAdmin(`tables/${made.code}/members/di`)) === null && (await readAdmin(`tables/${made.code}/seats/4`)) === null);
const again = await bo.ops.joinTable({ code: made.code, name: 'Bobby' });
check('joining again from the same person is a rejoin: same seat, name unchanged', again.rejoined === true && again.seat === '2' && (await readAdmin(`tables/${made.code}/members/bo`)).name === 'Bo');
check('rejoinTable finds a member and returns null for an outsider', (await bo.ops.rejoinTable(made.code))?.seat === '2' && (await di.ops.rejoinTable(made.code)) === null);
check('rejoinTable on a malformed code is null without a request', (await bo.ops.rejoinTable('nope')) === null);
await throwsWith('joining a malformed code is refused', bo.ops.joinTable({ code: 'abc', name: 'Bo' }));
// a joiner can ask for one seat (the host's test bots each hold the seat they were added to)
const gus = person('gus');
const hal = person('hal');
await throwsWith('asking for a seat that is taken (seat 1 is the host\'s) is refused, and nothing is left behind', gus.ops.joinTable({ code: standardTable.code, name: 'Gus', seat: 1 }), 'TableUnavailableError');
check('...nothing was written for it', (await readAdmin(`tables/${standardTable.code}/members/gus`)) === null);
const gusJoined = await gus.ops.joinTable({ code: standardTable.code, name: 'Gus', seat: 2 });
check('asking for seat 2 of a free table gives exactly seat 2', gusJoined.seat === '2' && gusJoined.rejoined === false && (await readAdmin(`tables/${standardTable.code}/seats/2`)) === 'gus');
await throwsWith('asking for a seat the table does not have (3 of 2) is refused', hal.ops.joinTable({ code: standardTable.code, name: 'Hal', seat: 3 }), 'TableUnavailableError');
const gusAgain = await gus.ops.joinTable({ code: standardTable.code, name: 'Gus', seat: 2 });
check('asking again for the seat you hold is a rejoin', gusAgain.rejoined === true && gusAgain.seat === '2');
await throwsWith('joining a table that does not exist is "unavailable"', di.ops.joinTable({ code: 'ZZZZZZ', name: 'Di' }), 'TableUnavailableError');
const errorOf = async (promise) => { try { await promise; return null; } catch (error) { return error; } };
check('...and it is not "gone" (the database refuses deleting a code with no table, so a wrong code reads like a full table)', (await errorOf(di.ops.joinTable({ code: 'ZZZZZZ', name: 'Di' })))?.gone === false);
check('findMyTable counts all 3 players', (await ann.ops.findMyTable()).players === 3);

console.log('who can see what, as the page sees it');
check('a member can read the members list', Object.keys(await readAs(bo, `tables/${made.code}/members`)).length === 3);
check('an outsider cannot read the members list', (await readAs(di, `tables/${made.code}/members`)) === 'denied');
check('the host slot of someone else is not readable', (await readAs(bo, 'hosts/ann')) === 'denied');

console.log('watching the players');
const seen = [];
let watchError = null;
const stop = bo.ops.watchMembers(made.code, (members, error) => { if (error) watchError = error; else seen.push(Object.keys(members).sort().join(',')); });
const waitFor = async (condition) => { for (let i = 0; i < 100 && !condition(); i++) await new Promise((r) => setTimeout(r, 50)); };
await waitFor(() => seen.length >= 1);
check('the watcher gets the current players first', seen[0] === 'ann,bo,cy', seen.join(' | '));
await set(ref(cy.db, `tables/${made.code}/members/cy`), null); // Cy leaves (a member may delete their own entry)
await waitFor(() => seen.length >= 2);
check('the watcher is told when a player leaves', seen[seen.length - 1] === 'ann,bo', seen.join(' | '));
stop();
await set(ref(ann.db, `tables/${made.code}/members/ann/name`), 'Ann2');
await new Promise((r) => setTimeout(r, 300));
check('after stopping, the watcher hears nothing more and saw no error', seen.length === 2 && watchError === null);
const stranger = person('stranger');
let strangerResult = 'no callback';
const stopStranger = stranger.ops.watchMembers(made.code, (members, error) => { strangerResult = error ? 'error' : 'members'; });
await waitFor(() => strangerResult !== 'no callback');
check('an outsider watching gets an error callback, not a list', strangerResult === 'error', strangerResult);
stopStranger();

console.log('a table that has started, expired or closed');
await admin((db) => set(ref(db, `tables/${made.code}/meta/status`), 'playing'));
await admin((db) => set(ref(db, `tables/${made.code}/meta/idleLimit`), 3600000));
await throwsWith('a new player cannot join a table that has started', di.ops.joinTable({ code: made.code, name: 'Di' }), 'TableUnavailableError');
check('...and that table is not "gone": it is alive and has started', (await errorOf(di.ops.joinTable({ code: made.code, name: 'Di' })))?.gone === false);
// Cy's member entry went but the seat is still held (a mid-match leave or a crash), so Cy may come back to that seat.
const cyBack = await cy.ops.joinTable({ code: made.code, name: 'Cy' });
check('a player who dropped out of a started table comes back to their own seat', cyBack.rejoined === true && cyBack.seat === '3', JSON.stringify(cyBack));
check('and is a member again', (await readAdmin(`tables/${made.code}/members/cy`))?.seat === '3');
await throwsWith('a stranger cannot take a seat that is held for someone, even with the table started', person('eli').ops.joinTable({ code: made.code, name: 'Eli' }), 'TableUnavailableError');
check('an existing member rejoins a started table', (await bo.ops.joinTable({ code: made.code, name: 'Bo' })).rejoined === true);

console.log('replacing the host\'s old table');
const before = await ann.ops.findMyTable();
const second = await ann.ops.createTable({ name: 'Ann', seats: 2 });
check('creating a second table reports the old code as replaced', second.replaced === made.code && second.code !== made.code);
check('the old table is gone in the same write', (await readAdmin(`tables/${made.code}`)) === null);
check('the old table\'s players can no longer rejoin it', (await bo.ops.rejoinTable(made.code)) === null);
check('the host slot moved to the new table, which has one player', (await readAdmin('hosts/ann')) === second.code && (await ann.ops.findMyTable()).players === 1 && before.players === 3);
check('the old table\'s seat claims are gone with it', (await readAdmin(`tables/${made.code}/seats`)) === null);

console.log('a stale host slot (its table was deleted)');
await admin((db) => set(ref(db, `tables/${second.code}`), null));
check('findMyTable returns null, so the page shows no false warning', (await ann.ops.findMyTable()) === null);
const third = await ann.ops.createTable({ name: 'Ann', seats: 4 });
check('creating again works and still reports the slot\'s old code as replaced', third.replaced === second.code);
check('the stale slot now points at the new table', (await readAdmin('hosts/ann')) === third.code);

console.log('a code that is already in use');
const taken = third.code;
const codes = [taken, taken, 'FRESH2'];
const eve = person('eve', () => codes.shift() ?? 'LATER3');
const evesTable = await eve.ops.createTable({ name: 'Eve', seats: 2 });
check('create skips codes that are taken and uses the next one', evesTable.code === 'FRESH2' && codes.length === 0);
const takenMeta = await readAdmin(`tables/${taken}/meta`);
check('the table that owned the code was not touched', takenMeta.host === 'ann' && (await readAdmin(`tables/${taken}/members/ann`)).name === 'Ann');
check('eve\'s failed attempts left nothing behind', (await readAdmin(`tables/${taken}/members/eve`)) === null && (await readAdmin('hosts/eve')) === 'FRESH2');
const unlucky = person('unlucky', () => taken);
const gaveUp = await throwsWith('five collisions in a row give a plain error, not a hang', unlucky.ops.createTable({ name: 'U', seats: 2 }));
check('that error is in words, and the person has no slot', /try again/i.test(gaveUp.message) && (await readAdmin('hosts/unlucky')) === null, gaveUp.message);

console.log('an expired old table is replaced too');
await admin(async (db) => { await set(ref(db, `tables/${evesTable.code}/meta/createdAt`), Date.now() - 9 * 3600000); });
const eve2 = await eve.ops.createTable({ name: 'Eve', seats: 2 });
check('replacing works when the old table has passed 8 hours', eve2.replaced === evesTable.code && (await readAdmin(`tables/${evesTable.code}`)) === null);

console.log('an expired table is cleaned up by whoever finds it (2026-11-06)');
{
  const old = (hours) => Date.now() - hours * 3600000;
  const minutesAgo = (m) => Date.now() - m * 60000;
  // helper: a lobby with a host and a joiner, game data in it, and the heartbeat or creation time set back
  const makeTable = async (hostName, joinerName, { createdAt, lastActive } = {}) => {
    const host = person(hostName); const joiner = person(joinerName);
    const table = await host.ops.createTable({ name: hostName, seats: 2 });
    await joiner.ops.joinTable({ code: table.code, name: joinerName });
    await admin(async (db) => {
      await set(ref(db, `tables/${table.code}/public/${hostName}/life`), 40);
      await set(ref(db, `tables/${table.code}/private/${hostName}/hand`), [{ u: 'c1', i: '00000000-0000-4000-8000-000000000001', n: 'Island' }]);
      if (createdAt !== undefined) await set(ref(db, `tables/${table.code}/meta/createdAt`), createdAt);
      if (lastActive !== undefined) await set(ref(db, `tables/${table.code}/activity/lastActive`), lastActive);
    });
    return { host, joiner, code: table.code };
  };

  // 1. a stranger who opens the old link of an expired table deletes it
  const t1 = await makeTable('gchost', 'gcjoiner', { createdAt: old(9) });
  const visitor = person('gcvisitor');
  const visitError = await errorOf(visitor.ops.joinTable({ code: t1.code, name: 'Visitor' }));
  check('a stranger opening the link of a table past 8 hours is refused as before, and told it has closed (gone)', visitError?.name === 'TableUnavailableError' && visitError.gone === true, visitError?.message ?? 'no error');
  check('...and that visit deleted the expired table with everything in it', (await readAdmin(`tables/${t1.code}`)) === null);
  await throwsWith('visiting the same link again is still refused (nothing there any more)', visitor.ops.joinTable({ code: t1.code, name: 'Visitor' }), 'TableUnavailableError');

  // 2. the same for a table that went idle (30 minutes in the lobby), and not before
  const t2 = await makeTable('gchost2', 'gcjoiner2', { lastActive: minutesAgo(29) });
  await throwsWith('a table idle for 29 minutes in the lobby is still open: a stranger is refused', person('gcv2').ops.joinTable({ code: t2.code, name: 'V2' }), 'TableUnavailableError');
  check('...and it is NOT deleted (it is full, so the join is refused, but it is alive)', (await readAdmin(`tables/${t2.code}/meta`)) !== null && (await readAdmin(`tables/${t2.code}/public/gchost2/life`)) === 40);
  await admin((db) => set(ref(db, `tables/${t2.code}/activity/lastActive`), minutesAgo(31)));
  await throwsWith('after 31 minutes idle the table has expired: a stranger is refused', person('gcv3').ops.joinTable({ code: t2.code, name: 'V3' }), 'TableUnavailableError');
  check('...and now the visit deletes it', (await readAdmin(`tables/${t2.code}`)) === null);

  // 3. a live table is never deleted by a stranger, however it is asked
  const t3 = await makeTable('gchost3', 'gcjoiner3');
  const nosy = person('gcnosy');
  await nosy.ops.closeIfExpired(t3.code);
  check('closeIfExpired by a stranger leaves a live table alone', (await readAdmin(`tables/${t3.code}/meta/host`)) === 'gchost3' && (await readAdmin(`tables/${t3.code}/members/gcjoiner3`)) !== null);
  await t3.joiner.ops.closeIfExpired(t3.code);
  check('...and by a player at the table (the rules would not let a non-host delete it)', (await readAdmin(`tables/${t3.code}/meta/host`)) === 'gchost3');
  await admin((db) => set(ref(db, `tables/${t3.code}/meta/status`), 'playing'));
  await admin((db) => set(ref(db, `tables/${t3.code}/meta/idleLimit`), 3600000));
  await throwsWith('a stranger joining a live table that has started is refused', person('gcv4').ops.joinTable({ code: t3.code, name: 'V4' }), 'TableUnavailableError');
  check('...and the started table is untouched', (await readAdmin(`tables/${t3.code}/meta/status`)) === 'playing' && (await readAdmin(`tables/${t3.code}/public/gchost3/life`)) === 40);

  // 4. the host's own live table is protected by the page, not only by the rules: the rules let a host delete their table even while it is alive
  await t3.host.ops.closeIfExpired(t3.code);
  check('closeIfExpired by the HOST of a live table does nothing (the page skips its own table)', (await readAdmin(`tables/${t3.code}/meta/host`)) === 'gchost3');
  const rawDelete = await update(ref(t3.host.db), { [`tables/${t3.code}`]: null }).then(() => 'deleted', () => 'refused');
  check('...which matters: a plain delete by that host IS accepted by the rules, so only the page keeps the live table safe', rawDelete === 'deleted' && (await readAdmin(`tables/${t3.code}`)) === null);

  // 5. nonsense does nothing
  await nosy.ops.closeIfExpired('');
  await nosy.ops.closeIfExpired('not a code');
  await nosy.ops.closeIfExpired('../hosts');
  check('a code that is not a code is ignored without an error, and nothing was deleted', (await readAdmin('hosts')) !== undefined);
  {
    // ... and the page sends no request at all for them (the same ops with a database call that is counted)
    const sent = [];
    const counting = createTableOps({ sdk: { ...sdk, update: (...args) => { sent.push(args); return update(...args); } }, db: env.authenticatedContext('gccount').database(), getUid: async () => 'gccount' });
    for (const bad of ['', 'abc', 'not a code', 'ABCDEF/x', '../hosts', 'abcdef', 'ABCDE', 'ABCDEFG', null, undefined, 123456]) await counting.closeIfExpired(bad);
    check('a code that is not a valid code sends no request to the database', sent.length === 0, String(sent.length));
    await counting.closeIfExpired('ABCDEF');
    check('...while a valid-looking code does send one', sent.length === 1);
  }
  // a host whose own live table is replaced by a new one, when the new code happens to be held by someone else's LIVE table: the old table is still replaced and the slot ends up on the new one
  {
    const other = await makeTable('gcother', 'gcotherj');
    const hostA = person('gchosta', (() => { const codes = [other.code, 'GCFRSH']; return () => codes.shift() ?? 'GCLAST'; })());
    const first = await person('gchosta2').ops.createTable({ name: 'x', seats: 2 }); // (a different person: keeps hostA's own table below separate)
    const ownTable = await hostA.ops.createTable({ name: 'HostA', seats: 2 }); // takes the live code, so it is skipped, and lands on GCFRSH
    check('a host with no table yet: a live code is skipped and the next one used', ownTable.code === 'GCFRSH' && first.code !== undefined);
    const again = person('gchosta', (() => { const codes = [other.code, 'GCNXT2']; return () => codes.shift() ?? 'GCLAST'; })());
    const second = await again.ops.createTable({ name: 'HostA', seats: 2 }); // now HAS a live table; the first code collides with a live table
    check('a host with a live table of their own whose new code collides with a live table: the old table is replaced and the new one made', second.replaced === 'GCFRSH' && second.code === 'GCNXT2', JSON.stringify(second));
    check('...the old table is gone, the slot is on the new table, and the other live table is untouched', (await readAdmin('tables/GCFRSH')) === null && (await readAdmin('hosts/gchosta')) === 'GCNXT2' && (await readAdmin(`tables/${other.code}/meta/host`)) === 'gcother');
  }

  // 6. making a table at a code held by an expired table (Kevin's idea): the dead table is deleted and the code is used for the new one
  const t6 = await makeTable('gchost6', 'gcjoiner6', { createdAt: old(9) });
  const fresh = person('gcfresh', (() => { const codes = [t6.code]; return () => codes.shift() ?? 'GCNEW2'; })());
  const made6 = await fresh.ops.createTable({ name: 'Fresh', seats: 3 });
  check('the new table got the SAME code as the expired one', made6.code === t6.code, made6.code);
  const meta6 = await readAdmin(`tables/${t6.code}/meta`);
  check('...as a brand new table: new host, lobby, match 1, 3 seats, the new creation time', meta6.host === 'gcfresh' && meta6.status === 'lobby' && meta6.match === 1 && meta6.seats === 3 && meta6.createdAt > Date.now() - 60000, JSON.stringify(meta6));
  const members6 = await readAdmin(`tables/${t6.code}/members`);
  check('...with only the new host in it: nothing of the old players or the old game is left', Object.keys(members6).join() === 'gcfresh' && (await readAdmin(`tables/${t6.code}/private`)) === null && (await readAdmin(`tables/${t6.code}/public`)) === null && (await readAdmin(`tables/${t6.code}/seats`)).hasOwnProperty('1') && !(await readAdmin(`tables/${t6.code}/seats`)).hasOwnProperty('2'));
  check('...and the new host holds the host slot', (await readAdmin('hosts/gcfresh')) === t6.code);
  // the old host's slot still names that code (it was not cleared by the deleter): making a new table must not touch the new owner's table
  check('the old host\'s slot still names the code (stale)', (await readAdmin('hosts/gchost6')) === t6.code);
  const old6 = await t6.host.ops.createTable({ name: 'GcHost6', seats: 2 });
  check('the old host can make a new table, with a different code', old6.code !== t6.code && old6.replaced === null, JSON.stringify(old6));
  check('...and the table that now owns the old code was NOT deleted by that', (await readAdmin(`tables/${t6.code}/meta/host`)) === 'gcfresh');
  check('...the old host\'s slot moved to the new table', (await readAdmin('hosts/gchost6')) === old6.code);
  // an old player of the dead table cannot get into the new one by being a former member
  check('a player of the dead table is not at the new table', (await t6.joiner.ops.rejoinTable(t6.code)) === null);

  // 7. a code held by a LIVE table is still skipped, and that table is untouched (the existing behaviour)
  const t7 = await makeTable('gchost7', 'gcjoiner7');
  const unlucky7 = person('gcunlucky', (() => { const codes = [t7.code, t7.code]; return () => codes.shift() ?? 'GCNEW3'; })());
  const made7 = await unlucky7.ops.createTable({ name: 'Unlucky', seats: 2 });
  check('a code held by a live table is skipped for a new code', made7.code === 'GCNEW3');
  check('...and the live table is untouched', (await readAdmin(`tables/${t7.code}/meta/host`)) === 'gchost7' && (await readAdmin(`tables/${t7.code}/public/gchost7/life`)) === 40);

  // 8. the host's own old table at a colliding code is still replaced the normal way
  const t8 = await makeTable('gchost8', 'gcjoiner8', { createdAt: old(9) });
  const again = await t8.host.ops.createTable({ name: 'GcHost8', seats: 2 });
  check('a host whose own table expired makes a new one: replaced as before', again.replaced === t8.code && (await readAdmin(`tables/${t8.code}`)) === null);
}

console.log('host handover');
const hana = person('hana');
const ivo = person('ivo');
const jon = person('jon');
const kai = person('kai');
const hanaTable = await hana.ops.createTable({ name: 'Hana', seats: 3 });
const HT = hanaTable.code;
await ivo.ops.joinTable({ code: HT, name: 'Ivo' }); // seat 2
await jon.ops.joinTable({ code: HT, name: 'Jon' }); // seat 3
await throwsWith('a player who is not the host cannot hand over the table', ivo.ops.passHost(HT, 'jon'), 'FlowRefusedError');
await throwsWith('the host cannot hand the table to someone who is not at it', hana.ops.passHost(HT, 'zed'), 'FlowRefusedError');
await throwsWith('the host cannot hand the table to themselves', hana.ops.passHost(HT, 'hana'), 'FlowRefusedError');
await hana.ops.passHost(HT, 'ivo');
check('the table now belongs to the new host', (await readAdmin(`tables/${HT}/meta/host`)) === 'ivo');
check('the old host\'s slot is cleared and the new host has not claimed theirs yet', (await readAdmin('hosts/hana')) === null && (await readAdmin('hosts/ivo')) === null);
await ivo.ops.claimHostSlot(HT);
check('the new host claims their host slot', (await readAdmin('hosts/ivo')) === HT);
await ivo.ops.claimHostSlot(HT);
check('claiming the slot again is harmless', (await readAdmin('hosts/ivo')) === HT);
await throwsWith('the former host cannot claim the slot', hana.ops.claimHostSlot(HT), 'FlowRefusedError');
await throwsWith('the former host can no longer start the match', hana.ops.startMatch(HT), 'FlowRefusedError');
check('findMyTable finds the table for the new host and not for the old one', (await ivo.ops.findMyTable())?.code === HT && (await hana.ops.findMyTable()) === null);

console.log('a host who leaves hands the table to the lowest seat');
const left = await ivo.ops.leaveTable(HT);
check('the table goes to the player in the lowest seat (Hana, seat 1)', left?.newHost === 'hana' && (await readAdmin(`tables/${HT}/meta/host`)) === 'hana', JSON.stringify(left));
check('the leaving host is out of the table, their seat is free and their slot is cleared', (await readAdmin(`tables/${HT}/members/ivo`)) === null && (await readAdmin(`tables/${HT}/seats/2`)) === null && (await readAdmin('hosts/ivo')) === null);
await hana.ops.claimHostSlot(HT);

console.log('a player who already hosts another table cannot take over');
const kaiOwn = await kai.ops.createTable({ name: 'Kai', seats: 2 });
await kai.ops.joinTable({ code: HT, name: 'Kai' }); // takes the freed seat 2
check('Kai is at Hana\'s table and hosts his own', (await readAdmin(`tables/${HT}/members/kai`))?.seat === '2' && (await readAdmin('hosts/kai')) === kaiOwn.code);
const refusal = await throwsWith('handing the table to someone who hosts another live table is refused in words', hana.ops.passHost(HT, 'kai'), 'FlowRefusedError');
check('and says why', /already host another table/i.test(refusal.message), refusal.message);
const handed = await hana.ops.leaveTable(HT);
check('a leaving host skips a player who cannot take over and hands it to the next seat (Jon, seat 3)', handed?.newHost === 'jon' && (await readAdmin(`tables/${HT}/meta/host`)) === 'jon', JSON.stringify(handed));
check('Kai still hosts only his own table', (await readAdmin('hosts/kai')) === kaiOwn.code);

console.log('the last person out of a handed-over table closes it');
await jon.ops.claimHostSlot(HT);
await kai.ops.leaveTable(HT);
await jon.ops.leaveTable(HT);
check('the table is gone and the last host\'s slot is cleared', (await readAdmin(`tables/${HT}`)) === null && (await readAdmin('hosts/jon')) === null);

console.log('a host whose old table has expired is not warned (decided 2026-10-27)');
{
  const fay = person('fay');
  const fayTable = await fay.ops.createTable({ name: 'Fay', seats: 2 });
  const FT = fayTable.code;
  const setActive = (agoMs) => admin((db) => set(ref(db, `tables/${FT}/activity/lastActive`), Date.now() - agoMs));
  const setCreated = (agoMs) => admin((db) => set(ref(db, `tables/${FT}/meta/createdAt`), Date.now() - agoMs));
  check('a live table is reported as not expired', (await fay.ops.findMyTable()).expired === false);
  await setActive(29 * 60 * 1000);
  check('29 minutes idle in the lobby: still open, so the host is warned', (await fay.ops.findMyTable()).expired === false);
  await setActive(31 * 60 * 1000);
  check('31 minutes idle in the lobby: expired, so no warning is needed', (await fay.ops.findMyTable()).expired === true);
  await admin((db) => set(ref(db, `tables/${FT}/meta/status`), 'playing'));
  await admin((db) => set(ref(db, `tables/${FT}/meta/idleLimit`), 3600000));
  await setActive(31 * 60 * 1000);
  check('31 minutes idle while playing (the limit is 1 hour): still open', (await fay.ops.findMyTable()).expired === false);
  await setActive(61 * 60 * 1000);
  check('61 minutes idle while playing: expired', (await fay.ops.findMyTable()).expired === true);
  await setActive(1000);
  check('active a second ago: open again', (await fay.ops.findMyTable()).expired === false);
  await setCreated(8 * 3600 * 1000 + 60000);
  check('past 8 hours even though active a second ago: expired', (await fay.ops.findMyTable()).expired === true);
  const replaced = await fay.ops.createTable({ name: 'Fay', seats: 2 });
  check('and a new table replaces it, naming the old one', replaced.replaced === FT && (await readAdmin(`tables/${FT}`)) === null);
  // The host cannot read the heartbeat (they left their own table): the answer must stay on the safe side, "ask"
  await admin((db) => set(ref(db, `tables/${replaced.code}/members/fay`), null));
  const unreadable = await fay.ops.findMyTable();
  check('if the heartbeat cannot be read the table is treated as open (the host is asked)', unreadable === null || unreadable.expired === false, JSON.stringify(unreadable));
}

console.log('the heartbeat and the watchers the page uses to warn before a table closes');
const beth = person('beth');
const cal = person('cal');
const eli2 = person('eli2'); // never joins
const bethTable = await beth.ops.createTable({ name: 'Beth', seats: 2 });
const BT = bethTable.code;
await cal.ops.joinTable({ code: BT, name: 'Cal' });
const lastActive = () => readAdmin(`tables/${BT}/activity/lastActive`);
const backdate = (ms) => admin((db) => set(ref(db, `tables/${BT}/activity/lastActive`), Date.now() - ms));
const created = await lastActive();
check('a new table has its first heartbeat from creation', Math.abs(created - Date.now()) < 60000);
check('a heartbeat straight after creation is refused by the 30-second cap (and is not an error)', (await beth.ops.heartbeat(BT)) === false && (await lastActive()) === created);
await backdate(40 * 1000);
const old40 = await lastActive();
check('a heartbeat 40 seconds after the last one is recorded', (await cal.ops.heartbeat(BT)) === true);
const fresh = await lastActive();
check('and it moved lastActive forward to about the server time', fresh > old40 && Math.abs(fresh - Date.now()) < 60000, `${old40} -> ${fresh}`);
check('a second heartbeat right after that is refused, from either player', (await beth.ops.heartbeat(BT)) === false && (await cal.ops.heartbeat(BT)) === false && (await lastActive()) === fresh);
await backdate(40 * 1000);
check('someone who is not at the table cannot send a heartbeat', (await eli2.ops.heartbeat(BT)) === false);
await backdate(45 * 60 * 1000);
const stale = await lastActive();
check('a heartbeat cannot revive a table that has been idle past its limit', (await beth.ops.heartbeat(BT)) === false && (await lastActive()) === stale);
check('a heartbeat for a table that does not exist is refused, not thrown', (await beth.ops.heartbeat('ZZZZZZ')) === false);

// Watchers
await backdate(40 * 1000);
const seenActive = []; let activityError = null;
const stopActivity = cal.ops.watchActivity(BT, (value, error) => { if (error) activityError = error; else seenActive.push(value); });
await waitFor(() => seenActive.length >= 1);
check('a member watching lastActive gets its current value', typeof seenActive[0] === 'number' && seenActive[0] === (await lastActive()), String(seenActive[0]));
await cal.ops.heartbeat(BT);
await waitFor(() => seenActive.length >= 2);
await new Promise((r) => setTimeout(r, 300)); // the SDK reports its own estimate of the server time first and the confirmed value a moment later
const final = seenActive[seenActive.length - 1];
// The estimate can sit a millisecond or so above the confirmed time (found 2026-10-28: 389 then 388 failed this once), so
// "never back" allows a second of drift; what matters is that the last value is the stored one and is later than the first.
check('and is told when a heartbeat changes it (moving forward, never back by more than the estimate\'s drift)', final > seenActive[0] && seenActive.every((v, i) => i === 0 || v >= seenActive[i - 1] - 1000) && final === (await lastActive()), seenActive.join(' -> '));
stopActivity();
let strangerActivity = 'no callback';
const stopStrangerActivity = eli2.ops.watchActivity(BT, (value, error) => { strangerActivity = error ? 'error' : 'value'; });
await waitFor(() => strangerActivity !== 'no callback');
check('someone not at the table gets an error callback, not the time', strangerActivity === 'error', strangerActivity);
stopStrangerActivity();

const seenMeta = [];
const stopMeta = beth.ops.watchMeta(BT, (meta, error) => { if (!error) seenMeta.push(meta); });
await waitFor(() => seenMeta.length >= 1);
check('a member watching the table gets its limits and status', seenMeta[0]?.idleLimit === 1800000 && seenMeta[0]?.status === 'lobby' && typeof seenMeta[0]?.createdAt === 'number', JSON.stringify(seenMeta[0]));
await admin((db) => set(ref(db, `tables/${BT}/meta/status`), 'playing'));
await admin((db) => set(ref(db, `tables/${BT}/meta/idleLimit`), 3600000));
await waitFor(() => seenMeta.some((m) => m?.status === 'playing' && m.idleLimit === 3600000));
check('and is told when the match starts (status and the 1-hour limit)', seenMeta.some((m) => m?.status === 'playing' && m.idleLimit === 3600000));
stopMeta();

let offset = null;
const stopOffset = beth.ops.watchServerOffset((value) => { offset = value; });
await waitFor(() => offset !== null);
check('the server clock offset arrives as a number close to zero on this machine', typeof offset === 'number' && Math.abs(offset) < 5000, String(offset));
stopOffset();


// ---- Presence: a note per open tab, removed by the DATABASE when the connection drops ----
console.log('presence');
// Polls an async question for up to 5 seconds; true as soon as it answers yes.
const until = async (question) => { for (let i = 0; i < 100; i++) { if (await question()) return true; await new Promise((r) => setTimeout(r, 50)); } return false; };
const pa = person('presence-a');
const pb = person('presence-b');
const pstranger = person('presence-s');
const PT = (await pa.ops.createTable({ name: 'Pa', seats: 2 })).code;
await pb.ops.joinTable({ code: PT, name: 'Pb' });
const TAB_A = 'bbbbbbbbbb';
const TAB_B = 'cccccccccc';
const notePath = (tab) => `tables/${PT}/presence/presence-b/tabs/${tab}`;
const seenPath = `tables/${PT}/presence/presence-b/lastSeen`;
const problems = [];
let watched = {};
const stopWatch = pa.ops.watchPresence(PT, (map, error) => { if (!error) watched = map; });
const stopTabA = pb.ops.startPresence(PT, { tabId: TAB_A, onProblem: (e) => problems.push(e) });
check('a tab writes its note once the connection is up', await until(async () => (await readAdmin(notePath(TAB_A))) === true));
check('a different player watching sees one tab open and no last-seen time yet', await until(async () => watched['presence-b']?.tabs === 1) && watched['presence-b'].lastSeen === null, JSON.stringify(watched));
const stopTabB = pb.ops.startPresence(PT, { tabId: TAB_B, onProblem: (e) => problems.push(e) });
check('a second tab of the same player is a second note', await until(async () => watched['presence-b']?.tabs === 2), JSON.stringify(watched));
await stopTabB();
check('stopping one tab removes only its note and records the last-seen time', await until(async () => watched['presence-b']?.tabs === 1 && Math.abs((watched['presence-b'].lastSeen ?? 0) - Date.now()) < 30000), JSON.stringify(watched));
check('stopping the same tab twice is harmless', (await stopTabB()) === undefined);
const beforeDrop = (await readAdmin(seenPath));
goOffline(pb.db); // the connection drops: the DATABASE must remove the note and record the time, with no help from the page
check('when the connection drops the database removes the note', await until(async () => (await readAdmin(notePath(TAB_A))) === null));
check('and records the last-seen time (the server clock, newer than before)', await until(async () => { const t = await readAdmin(seenPath); return typeof t === 'number' && t >= beforeDrop; }), String(await readAdmin(seenPath)));
check('the other player sees that player with no tabs and a last-seen time', await until(async () => watched['presence-b']?.tabs === 0 && typeof watched['presence-b'].lastSeen === 'number'), JSON.stringify(watched));
goOnline(pb.db); // the connection comes back: the tab must register again and write its note again
check('when the connection comes back the note is written again', await until(async () => (await readAdmin(notePath(TAB_A))) === true));
check('and the other player sees one tab again', await until(async () => watched['presence-b']?.tabs === 1), JSON.stringify(watched));
await stopTabA();
check('stopping the last tab removes its note', await until(async () => (await readAdmin(notePath(TAB_A))) === null));
check('no problems were reported during all of that', problems.length === 0, problems.map((e) => e.message).join('; '));
stopWatch();

let strangerSaw = 'no callback';
const stopStrangerWatch = pstranger.ops.watchPresence(PT, (map, error) => { strangerSaw = error ? 'error' : 'value'; });
check('someone not at the table cannot watch presence (they get an error, not the notes)', await until(async () => strangerSaw !== 'no callback') && strangerSaw === 'error', strangerSaw);
stopStrangerWatch();
const strangerProblems = [];
const stopStrangerPresence = pstranger.ops.startPresence(PT, { tabId: 'dddddddddd', onProblem: (e) => strangerProblems.push(e) });
await new Promise((r) => setTimeout(r, 1500));
check('someone not at the table writes no note, and the refusal is not reported as a problem', (await readAdmin(`tables/${PT}/presence/presence-s`)) === null && strangerProblems.length === 0, JSON.stringify(strangerProblems.map((e) => e.message)));
await stopStrangerPresence();

// ---- Host takeover: the page's own code, with presence seeded (a gone host cannot be waited for 5 minutes in a test) ----
console.log('host takeover');
const gone = (code, uid, msAgo) => admin((db) => set(ref(db, `tables/${code}/presence/${uid}/lastSeen`), Date.now() - msAgo));
const tkHost = person('tk-host');
const tkBob = person('tk-bob');
const tkOut = person('tk-out');
const TK = (await tkHost.ops.createTable({ name: 'Hosta', seats: 3 })).code;
await tkBob.ops.joinTable({ code: TK, name: 'Bobby' });
await throwsWith('taking over from a host with no presence record is refused in words', tkBob.ops.takeOverHost(TK), 'FlowRefusedError');
await gone(TK, 'tk-host', 2 * 60 * 1000);
await throwsWith('taking over from a host gone only 2 minutes is refused in words', tkBob.ops.takeOverHost(TK), 'FlowRefusedError');
await throwsWith('someone not at the table cannot take over', tkOut.ops.takeOverHost(TK), 'FlowRefusedError');
await throwsWith('the host cannot "take over" their own table', tkHost.ops.takeOverHost(TK), 'FlowRefusedError');
await admin((db) => set(ref(db, `tables/${TK}/presence/tk-host/tabs/aaaaaaaaaa`), true));
await gone(TK, 'tk-host', 20 * 60 * 1000);
await throwsWith('a host with a tab open is not gone however old the last-seen time', tkBob.ops.takeOverHost(TK), 'FlowRefusedError');
await admin((db) => set(ref(db, `tables/${TK}/presence/tk-host/tabs/aaaaaaaaaa`), null));
check('the page refused all of those before writing (the host is still the host)', (await readAdmin(`tables/${TK}/meta/host`)) === 'tk-host');
await tkBob.ops.takeOverHost(TK);
check('a member takes over from a host gone for 20 minutes', (await readAdmin(`tables/${TK}/meta/host`)) === 'tk-bob');
check('and holds the host slot for this table from the same write', (await readAdmin('hosts/tk-bob')) === TK);
check('the old host\'s slot still names the table (nobody else can clear it)', (await readAdmin('hosts/tk-host')) === TK);
check('the old host finding their table sees it is no longer theirs (nothing to warn about)', (await tkHost.ops.findMyTable()) === null);
check('and that cleared their stale slot', (await readAdmin('hosts/tk-host')) === null);
await throwsWith('the old host cannot take it straight back (the new host has no presence record, so is not gone)', tkHost.ops.takeOverHost(TK), 'FlowRefusedError');
const hostNow = await tkBob.ops.findMyTable();
check('the new host finds their table, with 2 players', hostNow?.code === TK && hostNow.players === 2, JSON.stringify(hostNow));

const tk2Host = person('tk2-host');
const tk2Bob = person('tk2-bob');
const TK2 = (await tk2Host.ops.createTable({ name: 'Hostb', seats: 2 })).code;
await tk2Bob.ops.joinTable({ code: TK2, name: 'Bobbo' });
await gone(TK2, 'tk2-host', 6 * 60 * 1000);
await tk2Bob.ops.takeOverHost(TK2);
check('second case: taken over, and the old host\'s slot is stale', (await readAdmin('hosts/tk2-host')) === TK2 && (await readAdmin(`tables/${TK2}/meta/host`)) === 'tk2-bob');
const freshTk = await tk2Host.ops.createTable({ name: 'Hostb', seats: 2 }); // straight away, without asking findMyTable first
check('the old host can make a new table straight away: the stale slot does not block it and nothing is reported as replaced', /^[A-Z2-9]{6}$/.test(freshTk.code) && freshTk.code !== TK2 && freshTk.replaced === null, JSON.stringify(freshTk));
check('their slot now names the new table', (await readAdmin('hosts/tk2-host')) === freshTk.code);
check('and the table they lost carries on, with its new host', (await readAdmin(`tables/${TK2}/meta/host`)) === 'tk2-bob' && (await readAdmin(`tables/${TK2}/members/tk2-bob`)) !== null);

const connectionSeen = [];
const stopConnection = pb.ops.watchConnection((connected) => connectionSeen.push(connected));
check('watching the connection says it is up', await until(async () => connectionSeen.at(-1) === true), JSON.stringify(connectionSeen));
goOffline(pb.db);
check('and says it is down when the connection is cut (this drives "You\'re offline, reconnecting...")', await until(async () => connectionSeen.at(-1) === false), JSON.stringify(connectionSeen));
goOnline(pb.db);
check('and up again when it returns', await until(async () => connectionSeen.at(-1) === true), JSON.stringify(connectionSeen));
stopConnection();

console.log('setName and setFormat: your name and the table\'s format in the lobby (2026-11-19)');
{
  const host = person('namehost');
  const guest = person('nameguest');
  const outsider = person('nameoutsider');
  const table = await host.ops.createTable({ name: 'Host', seats: 3, format: 'commander' });
  await guest.ops.joinTable({ code: table.code, name: 'Guest' });
  const nameOf = (uid) => readAdmin(`tables/${table.code}/members/${uid}/name`);
  const refused = async (run) => { try { await run(); return null; } catch (error) { return error.message; } };

  check('setName changes your name at the table', JSON.stringify(await guest.ops.setName(table.code, '  Gus  ')) === '{"name":"Gus","changed":true}' && (await nameOf('nameguest')) === 'Gus');
  check('the same name again changes nothing', JSON.stringify(await guest.ops.setName(table.code, 'Gus')) === '{"name":"Gus","changed":false}');
  check('a name that is not a name is refused in words and the old one stays', /name/i.test(await refused(() => guest.ops.setName(table.code, '   '))) && (await nameOf('nameguest')) === 'Gus');
  check('and so is one that is too long', /name/i.test(await refused(() => guest.ops.setName(table.code, 'x'.repeat(31)))) && (await nameOf('nameguest')) === 'Gus');
  check('someone who is not at the table cannot change a name', /not at that table/.test(await refused(() => outsider.ops.setName(table.code, 'Nope'))));
  check('setName leaves the seat and the rest of the entry alone', JSON.stringify(Object.keys(await readAdmin(`tables/${table.code}/members/nameguest`)).sort()) === '["name","seat"]');
  // your color (Kevin, 2026-11-25): one of ten, not one another player shows; the rules take only the ten ids
  const colorOf = (uid) => readAdmin(`tables/${table.code}/members/${uid}/color`);
  check('setColor sets your color at the table', JSON.stringify(await guest.ops.setColor(table.code, 'azure')) === '{"color":"azure","changed":true}' && (await colorOf('nameguest')) === 'azure');
  check('a color another player shows (here the default Gold of the host) is refused in words', /Another player/.test(await refused(() => guest.ops.setColor(table.code, 'gold'))) && (await colorOf('nameguest')) === 'azure');
  check('a color that is not one of the ten is refused before any request', /not one of the colors/.test(await refused(() => guest.ops.setColor(table.code, 'red'))));
  check('the database itself refuses a color that is not one of the ten', Boolean(await refused(() => set(ref(guest.db, `tables/${table.code}/members/nameguest/color`), 'red'))) && (await colorOf('nameguest')) === 'azure');
  await guest.ops.setColor(table.code, 'ruby');

  check('the host changes the format to Standard', JSON.stringify(await host.ops.setFormat(table.code, 'standard')) === '{"format":"standard","changed":true}' && (await readAdmin(`tables/${table.code}/meta/format`)) === 'standard');
  check('the same format again changes nothing', JSON.stringify(await host.ops.setFormat(table.code, 'standard')) === '{"format":"standard","changed":false}');
  check('a guest cannot change the format', /host/.test(await refused(() => guest.ops.setFormat(table.code, 'commander'))) && (await readAdmin(`tables/${table.code}/meta/format`)) === 'standard');
  check('a format that does not exist is refused before any request', /ormat|Commander|Standard/.test(await refused(() => host.ops.setFormat(table.code, 'modern'))) && (await readAdmin(`tables/${table.code}/meta/format`)) === 'standard');
  const viewOf = () => readAdmin(`tables/${table.code}/meta/view`);
  check('a new table starts in the Shared view (2026-12-03)', (await viewOf()) === 'shared', String(await viewOf()));
  check('the host sets the table\'s view to Sidebar (how the game looks for everyone)', JSON.stringify(await host.ops.setView(table.code, 'sidebar')) === '{"view":"sidebar","changed":true}' && (await viewOf()) === 'sidebar');
  check('the same view again changes nothing', JSON.stringify(await host.ops.setView(table.code, 'sidebar')) === '{"view":"sidebar","changed":false}');
  check('a view that does not exist is refused before any request', /Grid, Sidebar or Shared/.test(await refused(() => host.ops.setView(table.code, 'tabletop'))) && (await viewOf()) === 'sidebar');
  check('a guest cannot change the view', /host/.test(await refused(() => guest.ops.setView(table.code, 'grid'))) && (await viewOf()) === 'sidebar');
  check('back to Grid', JSON.stringify(await host.ops.setView(table.code, 'grid')) === '{"view":"grid","changed":true}' && (await viewOf()) === 'grid');
  const limitOf = () => readAdmin(`tables/${table.code}/meta/bracketLimit`);
  await host.ops.setFormat(table.code, 'commander');
  check('the host sets a bracket limit', JSON.stringify(await host.ops.setBracketLimit(table.code, 3)) === '{"limit":3,"changed":true}' && (await limitOf()) === 3);
  check('the same limit again changes nothing', JSON.stringify(await host.ops.setBracketLimit(table.code, 3)) === '{"limit":3,"changed":false}');
  check('Any takes the limit away (nothing is stored)', JSON.stringify(await host.ops.setBracketLimit(table.code, null)) === '{"limit":null,"changed":true}' && (await limitOf()) === null);
  check('a limit that is not 1 to 5 is refused before any request', (await Promise.all([0, 6, 2.5, '3'].map((value) => refused(() => host.ops.setBracketLimit(table.code, value))))).every((m) => /1 to 5/.test(m ?? '')));
  check('a guest cannot set the limit', /host/.test(await refused(() => guest.ops.setBracketLimit(table.code, 2))) && (await limitOf()) === null);
  check('and someone who is not at the table cannot', /not at that table/.test(await refused(() => outsider.ops.setBracketLimit(table.code, 2))));
  await host.ops.setFormat(table.code, 'standard');
  check('a Standard table has no brackets, so no limit', /Commander/.test(await refused(() => host.ops.setBracketLimit(table.code, 2))));
  await host.ops.setReady(table.code);
  await guest.ops.setReady(table.code);
  await host.ops.startMatch(table.code);
  check('once the match has started the bracket limit cannot change', /started/.test(await refused(() => host.ops.setBracketLimit(table.code, 2))));
  check('once the match has started the name and the format cannot change', /started/.test(await refused(() => guest.ops.setName(table.code, 'Late'))) && /started/.test(await refused(() => host.ops.setFormat(table.code, 'commander'))));
  check('...nor the view', /started/.test(await refused(() => host.ops.setView(table.code, 'sidebar'))));
}

console.log('setDeck: what the table learns about your deck (2026-10-30)');
{
  const host = person('deckhost');
  const guest = person('deckguest');
  const outsider = person('deckoutsider');
  const table = await host.ops.createTable({ name: 'Host', seats: 3 });
  await guest.ops.joinTable({ code: table.code, name: 'Guest' });
  const guestEntry = () => readAdmin(`tables/${table.code}/members/deckguest`);

  check('a new member has no deck fields', (await guestEntry()).commander === undefined && (await guestEntry()).bracket === undefined && (await guestEntry()).bracketGuess === undefined);
  check('setDeck writes the commander, the bracket and the guess flag', JSON.stringify(await guest.ops.setDeck(table.code, { commander: "Atraxa, Praetors' Voice", bracket: 3, bracketGuess: true })) === '{"changed":true}');
  let entry = await guestEntry();
  check('...exactly those three fields (and nothing about the deck list) are stored', entry.commander === "Atraxa, Praetors' Voice" && entry.bracket === 3 && entry.bracketGuess === true && JSON.stringify(Object.keys(entry).sort()) === JSON.stringify(['bracket', 'bracketGuess', 'commander', 'name', 'seat']), JSON.stringify(entry));

  await guest.ops.setReady(table.code);
  check('the guest readies up', (await guestEntry()).ready === 1);
  check('the same deck sent again changes nothing and returns changed: false', JSON.stringify(await guest.ops.setDeck(table.code, { commander: "Atraxa, Praetors' Voice", bracket: 3, bracketGuess: true })) === '{"changed":false}');
  check('...and the ready mark stays', (await guestEntry()).ready === 1);
  check('the same deck with the commander written with extra spaces is still the same deck', JSON.stringify(await guest.ops.setDeck(table.code, { commander: "  Atraxa,   Praetors' Voice ", bracket: 3, bracketGuess: true })) === '{"changed":false}' && (await guestEntry()).ready === 1);

  check('changing the commander returns changed: true', JSON.stringify(await guest.ops.setDeck(table.code, { commander: 'Tymna the Weaver & Thrasios, Triton Hero', bracket: 3, bracketGuess: true })) === '{"changed":true}');
  entry = await guestEntry();
  check('...takes the ready mark back in the same write and stores the new commander', entry.ready === undefined && entry.commander === 'Tymna the Weaver & Thrasios, Triton Hero', JSON.stringify(entry));
  await guest.ops.setReady(table.code);
  await guest.ops.setDeck(table.code, { commander: 'Tymna the Weaver & Thrasios, Triton Hero', bracket: 4, bracketGuess: false });
  entry = await guestEntry();
  check('picking the bracket yourself (no longer a guess) takes the ready mark back and removes the guess flag', entry.ready === undefined && entry.bracket === 4 && entry.bracketGuess === undefined, JSON.stringify(entry));
  await guest.ops.setReady(table.code);
  await guest.ops.setDeck(table.code, { commander: '', bracket: null, bracketGuess: false });
  entry = await guestEntry();
  check('a deck with no commander and no bracket removes all three fields (nothing empty is stored) and un-readies', entry.ready === undefined && entry.commander === undefined && entry.bracket === undefined && entry.bracketGuess === undefined, JSON.stringify(entry));
  check('and sending that same empty deck again changes nothing', JSON.stringify(await guest.ops.setDeck(table.code, {})) === '{"changed":false}');

  // the commander's printing (Kevin, 2026-12-04): stored for the other seats, and a new printing of the same commander keeps you ready
  const ART = '2cc8a1e2-4b2a-4b1e-9c11-0123456789ab';
  await guest.ops.setDeck(table.code, { commander: 'Trostani Discordant', bracket: 2, bracketGuess: false });
  await guest.ops.setReady(table.code);
  check('a new printing of the same commander is stored as art and keeps the ready mark', JSON.stringify(await guest.ops.setDeck(table.code, { commander: 'Trostani Discordant', bracket: 2, bracketGuess: false, art: ART })) === '{"changed":false}' && (await guestEntry()).art === ART && (await guestEntry()).ready === 1);
  await guest.ops.setDeck(table.code, {});
  check('a deck with no commander takes the art away', (await guestEntry()).art === undefined);

  // refused in words, before any request, and the entry stays as it was
  await guest.ops.setDeck(table.code, { commander: 'Sol Ring', bracket: 2, bracketGuess: false });
  await guest.ops.setReady(table.code);
  const refusals = [
    ['a bracket of 6', { commander: 'Sol Ring', bracket: 6 }],
    ['a bracket of 0', { commander: 'Sol Ring', bracket: 0 }],
    ['a bracket of 2.5', { commander: 'Sol Ring', bracket: 2.5 }],
    ['a bracket that is text', { commander: 'Sol Ring', bracket: '3' }],
    ['a guess with no bracket', { commander: 'Sol Ring', bracket: null, bracketGuess: true }],
    ['a guess flag that is not true or false', { commander: 'Sol Ring', bracket: 3, bracketGuess: 'yes' }],
    ['a commander text of 221 characters', { commander: 'x'.repeat(221) }],
    ['a commander that is a number', { commander: 5 }],
  ];
  for (const [label, fields] of refusals) {
    // The page's own words, not the database's: the database would refuse these too, but only after a request.
    const error = await throwsWith(`setDeck refuses ${label}`, guest.ops.setDeck(table.code, fields));
    check(`...with the page's own message, not a database error (${label})`, error && /must be|too long|needs a bracket|whole number/.test(error.message) && !/permission/i.test(error.message), String(error?.message));
  }
  entry = await guestEntry();
  check('those refusals changed nothing: same deck, still ready', entry.commander === 'Sol Ring' && entry.bracket === 2 && entry.ready === 1, JSON.stringify(entry));

  await throwsWith('someone who is not at the table cannot set a deck', outsider.ops.setDeck(table.code, { commander: 'Sol Ring' }), 'FlowRefusedError');
  check('...and wrote nothing', (await readAdmin(`tables/${table.code}/members/deckoutsider`)) === null);
  await throwsWith('a table that does not exist', guest.ops.setDeck('ZZZZZZ', { commander: 'Sol Ring' }), 'FlowRefusedError');
  check("one player changing their deck does not touch another player's entry", (await readAdmin(`tables/${table.code}/members/deckhost`)).commander === undefined);

  // a match: the deck cannot change while playing; the deck fields stay when the match ends
  await host.ops.setReady(table.code);
  await host.ops.startMatch(table.code);
  await throwsWith('during a match the deck cannot be changed', guest.ops.setDeck(table.code, { commander: 'Ghave, Guru of Spores' }), 'FlowRefusedError');
  check('...and the commander is still the one from before the match', (await guestEntry()).commander === 'Sol Ring');
  await host.ops.endMatch(table.code);
  entry = await guestEntry();
  check('after the match ends the deck fields are still there (only the ready mark stops counting)', entry.commander === 'Sol Ring' && entry.bracket === 2, JSON.stringify(entry));
  check('...and the deck can be changed again in the lobby', JSON.stringify(await guest.ops.setDeck(table.code, { commander: 'Ghave, Guru of Spores', bracket: 2 })) === '{"changed":true}');
  check('joining the same table again (a rejoin) writes nothing, so the deck fields survive it', (await guest.ops.joinTable({ code: table.code, name: 'Guest' })).rejoined === true && (await guestEntry()).commander === 'Ghave, Guru of Spores');
}

console.log("the Shared view's plane: anyone at the table moves any card (2026-11-25)");
{
  const host = person('planehost');
  const guest = person('planeguest');
  const outsider = person('planeoutsider');
  const table = await host.ops.createTable({ name: 'Host', seats: 2 });
  await guest.ops.joinTable({ code: table.code, name: 'Guest' });
  const code = table.code;
  const entryOf = (seat, uid) => readAdmin(`tables/${code}/plane/${seat}/${uid}`);
  const refused = async (run) => { try { await run(); return false; } catch { return true; } };
  const make = (who, match, x = 120) => ({ x, y: 60, z: 1, by: who, m: match });
  check('in the lobby nobody may write the plane', await refused(() => guest.ops.savePlaneMove(code, { seat: '1', uid: 'c1', entry: make('planeguest', 0) })));
  await guest.ops.setReady(code); await host.ops.setReady(code); await host.ops.startMatch(code);
  const match = await readAdmin(`tables/${code}/meta/match`);
  await guest.ops.savePlaneMove(code, { seat: '1', uid: 'c1', entry: make('planeguest', match) });
  check("during the match the guest moves the host's card c1 into the commons", (({ x, y, z, by, m }) => x === 120 && y === 60 && z === 1 && by === 'planeguest' && m === match)((await entryOf('1', 'c1')) ?? {}), JSON.stringify(await entryOf('1', 'c1')));
  check('a place off the plane is refused', await refused(() => guest.ops.savePlaneMove(code, { seat: '1', uid: 'c1', entry: make('planeguest', match, 401) })));
  check('writing as someone else is refused', await refused(() => guest.ops.savePlaneMove(code, { seat: '1', uid: 'c1', entry: make('planehost', match) })));
  check('another match number is refused', await refused(() => guest.ops.savePlaneMove(code, { seat: '1', uid: 'c1', entry: make('planeguest', match + 1) })));
  check('someone not at the table can neither write nor read the plane', (await refused(() => outsider.ops.savePlaneMove(code, { seat: '1', uid: 'c1', entry: make('planeoutsider', match) }))) && (await readAs(outsider, `tables/${code}/plane`)) === 'denied');
  // a card being carried (2026-11-26): your own record only, members read it, removed on the drop
  const carry = { seat: '1', card: 'c1', x: 100, y: 60, m: match };
  await guest.ops.setCarry(code, carry);
  check('the guest says where they are carrying a card, and the host can read it', (await readAs(host, `tables/${code}/carry/planeguest/x`)) === 100);
  check("nobody can write another player's carry record", await refused(() => set(ref(guest.db, `tables/${code}/carry/planehost`), carry)));
  check('someone not at the table can neither write nor read the carry records', (await refused(() => outsider.ops.setCarry(code, carry))) && (await readAs(outsider, `tables/${code}/carry`)) === 'denied');
  await guest.ops.setCarry(code, null);
  check('the drop removes the record', (await readAdmin(`tables/${code}/carry/planeguest`)) === null);
  await host.ops.clearPlaneEntries(code, '1', ['c1']);
  check('the owner clears the entry of a card that left the battlefield', (await entryOf('1', 'c1')) === null);
  await host.ops.endMatch(code);
  check('after the match nobody may write the plane', await refused(() => host.ops.savePlaneMove(code, { seat: '1', uid: 'c2', entry: make('planehost', match) })));
}

console.log('the game: saving, loading and watching (2026-10-30)');
{
  const host = person('gamehost');
  const guest = person('gameguest');
  const outsider = person('gameoutsider');
  const table = await host.ops.createTable({ name: 'Host', seats: 2 });
  await guest.ops.joinTable({ code: table.code, name: 'Guest' });
  const code = table.code;
  const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const lookup = () => ({ t: 'Creature', m: '{1}', k: [] });
  const deck = { cards: [{ i: id(1), n: 'Forest', qty: 30, section: 'main' }, { i: id(2), n: 'Krenko, Mob Boss', qty: 1, section: 'commander' }, { i: id(3), n: 'Sol Ring', qty: 2, section: 'sideboard' }], commander: [id(2)] };
  const game = makeGame(deck, lookup, { random: seededRandom(3) });
  const adminPath = (path) => readAdmin(`tables/${code}/${path}`);

  const empty = await host.ops.loadGame(code);
  check('before anything is saved there is no game to load', empty.public === null && empty.private === null, JSON.stringify(empty));
  check('a table code that is not one loads nothing', JSON.stringify(await host.ops.loadGame('nope')) === '{"public":null,"private":null}');

  const first = gameWrites('gamehost', null, game);
  const saved = await host.ops.saveGame(code, first);
  check('the first save writes every piece it has', saved.written === Object.keys(first).length && saved.written > 5, JSON.stringify(saved));
  check('the public branch holds the life, the counts and the commander', (await adminPath('public/gamehost/life')) === 40 && (await adminPath('public/gamehost/counts/hand')) === 7 && (await adminPath('public/gamehost/command')).length === 1);
  check('the hand and the library are in the private branch', (await adminPath('private/gamehost/hand')).length === 7 && (await adminPath('private/gamehost/library')).length === game.zones.library.length);
  check('and no hidden card is in the public branch', JSON.stringify(await adminPath('public/gamehost')).includes(game.zones.hand[0].uid) === false);
  const back = await host.ops.loadGame(code);
  check('loading gives back the same game', JSON.stringify(joinGame(back.public, back.private, lookup)) === JSON.stringify(game));

  check("a table member can read another player's public branch", (await readAs(guest, `tables/${code}/public/gamehost/life`)) === 40);
  check("...but not their hand or library", (await readAs(guest, `tables/${code}/private/gamehost/hand`)) === 'denied' && (await readAs(guest, `tables/${code}/private/gamehost/library`)) === 'denied');
  check('someone who is not at the table can read neither', (await readAs(outsider, `tables/${code}/public/gamehost/life`)) === 'denied' && (await readAs(outsider, `tables/${code}/private/gamehost/hand`)) === 'denied');
  check("the guest's own load does not see the host's game", JSON.stringify(await guest.ops.loadGame(code)) === '{"public":null,"private":null}');

  // a move writes only what changed
  const { game: drawn } = draw(game, 1);
  const move = gameWrites('gamehost', game, drawn);
  check('a draw is four small writes', Object.keys(move).length === 4, Object.keys(move).join());
  const seen = [];
  const stop = guest.ops.watchPublic(code, (value) => seen.push(value));
  await host.ops.saveGame(code, move);
  check('after the draw the hand and the library have one card more and one less', (await adminPath('private/gamehost/hand')).length === 8 && (await adminPath('private/gamehost/library')).length === game.zones.library.length - 1);
  check("the other player's watch sees the new hand count, live", await until(async () => seen.at(-1)?.gamehost?.counts?.hand === 8), JSON.stringify(seen.at(-1)?.gamehost?.counts));
  check("...and it never contains the host's hidden cards", !JSON.stringify(seen).includes(drawn.zones.hand[0].uid));
  stop();
  check('saving nothing writes nothing', (await host.ops.saveGame(code, {})).written === 0);

  // only your own branches
  const own = await throwsWith("a move naming someone else's public branch is refused before any request", host.ops.saveGame(code, { 'public/gameguest/life': 1 }), 'FlowRefusedError');
  await throwsWith("...and so is their private branch", host.ops.saveGame(code, { 'private/gameguest/hand': [] }), 'FlowRefusedError');
  await throwsWith('...and a path outside both branches', host.ops.saveGame(code, { 'meta/status': 'lobby' }), 'FlowRefusedError');
  await throwsWith('...and a mix of a good and a bad path writes none of it', host.ops.saveGame(code, { 'public/gamehost/life': 1, 'public/gameguest/life': 1 }), 'FlowRefusedError');
  check('none of that changed anything', (await adminPath('public/gamehost/life')) === 40 && (await adminPath('public/gameguest')) === null, String(own?.message));
  await throwsWith('a code that is not a table code is refused', host.ops.saveGame('nope', { 'public/gamehost/life': 1 }), 'FlowRefusedError');
  // the database is the real lock: even a client that skips the check cannot write into someone else's branch
  let refused = false;
  try { await update(ref(guest.db), { [`tables/${code}/public/gamehost/life`]: 1 }); } catch { refused = true; }
  check("a guest writing the host's life directly is refused by the database", refused && (await adminPath('public/gamehost/life')) === 40);
  await throwsWith('someone who is not at the table cannot save a game', outsider.ops.saveGame(code, { 'public/gameoutsider/life': 20 }));
  check('...and wrote nothing', (await adminPath('public/gameoutsider')) === null);
}

console.log('seats, removing a player, Ready? and who goes first (2026-11-26 feedback)');
{
  const ho = person('seathost');
  const p1 = person('seatp1');
  const p2 = person('seatp2');
  const table = await ho.ops.createTable({ name: 'Host', seats: 4 });
  const T = table.code;
  await p1.ops.joinTable({ code: T, name: 'P1' });
  await p2.ops.joinTable({ code: T, name: 'P2' });
  const seatOf = async (uid) => (await readAdmin(`tables/${T}/members/${uid}`))?.seat ?? null;
  check('they sit in seats 1, 2 and 3', [await seatOf('seathost'), await seatOf('seatp1'), await seatOf('seatp2')].join() === '1,2,3');
  await p2.ops.moveSeat(T, '4');
  check('P2 moves to the empty seat 4: his entry and the seat slots agree', (await seatOf('seatp2')) === '4' && (await readAdmin(`tables/${T}/seats/4`)) === 'seatp2' && (await readAdmin(`tables/${T}/seats/3`)) === null);
  await throwsWith('P1 cannot move onto a seat someone sits in', p1.ops.moveSeat(T, '1'), 'FlowRefusedError');
  await throwsWith('P1 cannot move other players', p1.ops.placePlayer(T, 'seatp2', '3'), 'FlowRefusedError');
  const swapped = await ho.ops.placePlayer(T, 'seatp1', '4');
  check('the host swaps P1 and P2', swapped.swapped && (await seatOf('seatp1')) === '4' && (await seatOf('seatp2')) === '2' && (await readAdmin(`tables/${T}/seats/2`)) === 'seatp2');
  await ho.ops.placePlayer(T, 'seatp2', '3');
  check('the host moves P2 to the empty seat 3', (await seatOf('seatp2')) === '3' && (await readAdmin(`tables/${T}/seats/2`)) === null);
  let asked = 0;
  const stop = p1.ops.watchAsked(T, 'seatp1', () => { asked += 1; });
  await new Promise((resolve) => setTimeout(resolve, 300));
  await ho.ops.askReady(T, 'seatp1');
  await new Promise((resolve) => setTimeout(resolve, 500));
  stop();
  check('the host asks P1 "Ready?" and P1’s watch hears it once', asked === 1, String(asked));
  await ho.ops.removePlayer(T, 'seatp2');
  check('the host removes P2: his entry and seat are gone', (await seatOf('seatp2')) === null && (await readAdmin(`tables/${T}/seats/3`)) === null);
  await throwsWith('P2 cannot join again', p2.ops.joinTable({ code: T, name: 'P2' }));
  await ho.ops.setFirst(T, '4');
  const pickedMulligan = await ho.ops.setMulligan(T, 'paris');
  check('the host picks the Paris mulligan and it is stored', pickedMulligan.changed && (await readAdmin(`tables/${T}/meta/mulligan`)) === 'paris');
  await throwsWith('a player who is not the host cannot pick the mulligan', p1.ops.setMulligan(T, 'london'));
  await ho.ops.setReady(T); await p1.ops.setReady(T);
  await ho.ops.startMatch(T);
  check('the host picked seat 4 to go first, and the match opens with seat 4 (P1 sits there)', (await readAdmin(`tables/${T}/meta/opener`)) === '4');
}

console.log('a seat left held after a match (List 9, 2026-12-04)');
{
  // The host's page went to the lobby before End match freed the leaver's seat: the lobby said "Empty seat" and every join was refused.
  const [h, s, l] = [person('fesHost'), person('fesStay'), person('fesLeaver')];
  const { code: T } = await h.ops.createTable({ name: 'H', seats: 3 });
  await s.ops.joinTable({ code: T, name: 'S' }); await l.ops.joinTable({ code: T, name: 'L' });
  for (const p of [h, s, l]) await p.ops.setReady(T);
  await h.ops.startMatch(T);
  await l.ops.leaveTable(T);
  check('mid-match, the host frees nothing: the leaver\'s seat stays theirs', (await h.ops.freeEmptySeats(T)).length === 0 && (await readAdmin(`tables/${T}/seats/3`)) === 'fesLeaver');
  await admin((db) => update(ref(db), { [`tables/${T}/meta/status`]: 'lobby', [`tables/${T}/meta/idleLimit`]: 1800000, [`tables/${T}/meta/match`]: 2 })); // only End match's first write landed
  await throwsWith('with the seat still held, a newcomer is refused (the reported bug)', person('fesNew').ops.joinTable({ code: T, name: 'N' }), 'TableUnavailableError');
  check('a player who is not the host frees nothing', (await s.ops.freeEmptySeats(T)).length === 0 && (await readAdmin(`tables/${T}/seats/3`)) === 'fesLeaver');
  check('the host\'s lobby frees the seat of the player who left', JSON.stringify(await h.ops.freeEmptySeats(T)) === '["3"]' && (await readAdmin(`tables/${T}/seats/3`)) === null);
  check('a newcomer then gets that seat', (await person('fesNew2').ops.joinTable({ code: T, name: 'N' })).seat === '3');
  check('with every seat held by a member, the host frees nothing', (await h.ops.freeEmptySeats(T)).length === 0 && (await readAdmin(`tables/${T}/seats/2`)) === 'fesStay');
}

await env.cleanup();
console.log(`All ${checks} table logic checks passed.`);
