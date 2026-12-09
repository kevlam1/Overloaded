// Mutation check for database.rules.json: break one rule at a time and require the tests to fail.
// A mutation that the tests do not catch ("SURVIVED") is a rule with no test, or a redundant rule.
// Run: npm run mutate   (about 15 seconds per mutation; it rewrites the rules file and always restores it)
import { readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const rulesUrl = new URL('./database.rules.json', import.meta.url);
// A copy of the correct rules is kept on disk while mutations run (the name starts with "scratch", so git ignores it).
// If this script is killed, its `finally` block never runs and the rules file is left broken; the next start
// then restores it from this copy before doing anything else.
const backupUrl = new URL('./scratch-rules-original.json', import.meta.url);
if (existsSync(backupUrl)) {
  writeFileSync(rulesUrl, readFileSync(backupUrl, 'utf8'));
  unlinkSync(backupUrl);
  console.log('A previous run was interrupted: restored database.rules.json from its backup first.');
}
const original = readFileSync(rulesUrl, 'utf8');
const T = "root.child('tables').child($code)";
const A = `${T}.child('meta').child('createdAt').val() + 28800000 > now`;
const B = `${T}.child('activity').child('lastActive').val() + ${T}.child('meta').child('idleLimit').val() > now`;
const MEMBER = `${T}.child('members').child(auth.uid).exists()`;
const HP = `${T}.child('presence').child(data.child('host').val())`; // the current host's presence, as the takeover rule reads it

const code = ['rules', 'tables', '$code'];
const at = (...p) => [...code, ...p];
// [name, path to the rule string, exact text to find, replacement]. The text must occur in the rule.
const M = [
  ['root read open', ['rules', '.read'], 'false', 'true'],
  ['root write open', ['rules', '.write'], 'false', 'true'],
  ['delete: any write allowed on expired tables (not just deletes)', at('.write'), '!newData.exists() && ', ''],
  ['delete: alive tables can be deleted by anyone', at('.write'), '|| !(', '|| ('],
  ['delete: anyone can delete (host check removed)', at('.write'), "data.child('meta').child('host').val() === auth.uid || ", 'true || '],
  ['host slot: readable by anyone', ['rules', 'hosts', '$uid', '.read'], 'auth.uid === $uid', 'true'],
  ['host slot: writable for another uid', ['rules', 'hosts', '$uid', '.write'], ' && auth.uid === $uid', ''],
  ['host slot: may name a table someone else hosts', ['rules', 'hosts', '$uid', '.write'], "newData.parent().parent().child('tables').child(newData.val()).child('meta').child('host').val() === auth.uid && ", ''],
  ['host slot: may move without deleting the old table', ['rules', 'hosts', '$uid', '.write'], "(!data.exists() || !newData.parent().parent().child('tables').child(data.val()).exists())", 'true'],
  ['host slot: any length', ['rules', 'hosts', '$uid', '.validate'], ' && newData.val().length <= 20', ''],
  ['host slot: may contain a slash', ['rules', 'hosts', '$uid', '.validate'], " && !newData.val().contains('/')", ''],
  ['host slot: need not be a string', ['rules', 'hosts', '$uid', '.validate'], 'newData.isString() && ', ''],
  ['meta write: table creation does not require the host slot', at('meta', '.write'), " && newData.parent().parent().parent().child('hosts').child(auth.uid).val() === $code", ''],
  ['delete: signed-out users', at('.write'), 'auth != null && ', ''],
  ['delete: 8-hour limit ignored', at('.write'), `${A} && `, ''],
  ['delete: idle limit ignored', at('.write'), ` && ${B}`, ''],
];
// The "alive" test (A and B) is repeated in several rules; drop each half in each rule.
for (const [label, path] of [
  ['members write', at('members', '$uid', '.write')],
  ['public write', at('public', '$uid', '.write')],
  ['private write', at('private', '$uid', '.write')],
  ['meta write', at('meta', '.write')],
]) {
  M.push([`${label}: 8-hour limit ignored`, path, `${A} && `, '']);
  M.push([`${label}: idle limit ignored`, path, ` && ${B}`, '']);
  M.push([`${label}: 8-hour limit is 80 hours`, path, '28800000', '288000000']);
}
M.push(
  ['members read: any signed-in user', at('members', '.read'), `auth != null && ${MEMBER}`, 'auth != null'],
  // Reading the heartbeat (2026-10-28): members only.
  ['activity read: any signed-in user', at('activity', '.read'), `auth != null && ${MEMBER}`, 'auth != null'],
  ['activity read: anyone, even signed out', at('activity', '.read'), `auth != null && ${MEMBER}`, 'true'],
  ['activity read: no sign-in needed', at('activity', '.read'), 'auth != null && ', ''],
  ['members write: any uid', at('members', '$uid', '.write'), ' && auth.uid === $uid', ''],
  ['members write: table-creation branch needs no host check', at('members', '$uid', '.write'), "newData.parent().parent().child('meta').child('host').val() === auth.uid", 'true'],
  ['members write: table-creation branch without "no meta yet"', at('members', '$uid', '.write'), `!${T}.child('meta').exists() && `, ''],
  ['members: name required removed', at('members', '$uid', '.validate'), "['name', 'seat']", "['seat']"],
  ['members: seat required removed', at('members', '$uid', '.validate'), "['name', 'seat']", "['name']"],
  ['members: a seat need not be held by the joiner', at('members', '$uid', '.validate'), "newData.parent().parent().child('seats').child(newData.child('seat').val()).val() === $uid", 'true'],
  ['members: seat number may change', at('members', '$uid', '.validate'), "newData.child('seat').val() === data.child('seat').val()", 'true'],
  ['members: seat value any string', at('members', '$uid', 'seat', '.validate'), "newData.isString() && (newData.val() === '1' || newData.val() === '2' || newData.val() === '3' || newData.val() === '4')", 'true'],
  // (Removed 2026-10-28: "new entries need the lobby status". A returning player's entry is now allowed during a match.)
  ['members write (new entries): 8-hour limit ignored', at('members', '$uid', '.write'), `${A} && `, '', 2],
  ['members write (new entries): idle limit ignored', at('members', '$uid', '.write'), ` && ${B}`, '', 2],
  // Presence (2026-10-28): a note per open tab and a last-seen time, written only by the player, read by members.
  ['presence read: any signed-in user', at('presence', '.read'), `auth != null && ${MEMBER}`, 'auth != null'],
  ['presence read: anyone, even signed out', at('presence', '.read'), `auth != null && ${MEMBER}`, 'true'],
  ['presence read: no sign-in needed', at('presence', '.read'), 'auth != null && ', ''],
  ['presence tab write: any uid', at('presence', '$uid', 'tabs', '$tabId', '.write'), ' && auth.uid === $uid', ''],
  ['presence tab write: non-members', at('presence', '$uid', 'tabs', '$tabId', '.write'), ` && ${MEMBER}`, ''],
  ['presence tab write: no sign-in needed', at('presence', '$uid', 'tabs', '$tabId', '.write'), 'auth != null && ', ''],
  ['presence tab write: alive test removed for new notes', at('presence', '$uid', 'tabs', '$tabId', '.write'), `(!newData.exists() || (${A} && ${B}))`, 'true'],
  ['presence tab write: 8-hour limit ignored for new notes', at('presence', '$uid', 'tabs', '$tabId', '.write'), `${A} && `, ''],
  ['presence tab write: idle limit ignored for new notes', at('presence', '$uid', 'tabs', '$tabId', '.write'), ` && ${B}`, ''],
  ['presence tab write: removing a note needs the table alive', at('presence', '$uid', 'tabs', '$tabId', '.write'), '!newData.exists() || ', ''],
  ['presence tab name: any text', at('presence', '$uid', 'tabs', '$tabId', '.validate'), '$tabId.matches(/^[a-z2-7]{10}$/) && ', ''],
  ['presence tab name: not anchored at the start', at('presence', '$uid', 'tabs', '$tabId', '.validate'), '/^[a-z2-7]{10}$/', '/[a-z2-7]{10}$/'],
  ['presence tab name: not anchored at the end', at('presence', '$uid', 'tabs', '$tabId', '.validate'), '/^[a-z2-7]{10}$/', '/^[a-z2-7]{10}/'],
  ['presence tab name: any length from 1 to 20', at('presence', '$uid', 'tabs', '$tabId', '.validate'), '{10}', '{1,20}'],
  ['presence tab name: digits 0 to 9 allowed', at('presence', '$uid', 'tabs', '$tabId', '.validate'), '[a-z2-7]', '[a-z0-9]'],
  ['presence tab name: capitals allowed', at('presence', '$uid', 'tabs', '$tabId', '.validate'), '[a-z2-7]', '[a-zA-Z2-7]'],
  ['presence tab note: may hold anything', at('presence', '$uid', 'tabs', '$tabId', '.validate'), ' && newData.val() === true', ''],
  ['presence last seen: any uid', at('presence', '$uid', 'lastSeen', '.write'), ' && auth.uid === $uid', ''],
  ['presence last seen: non-members', at('presence', '$uid', 'lastSeen', '.write'), ` && ${MEMBER}`, ''],
  ['presence last seen: no sign-in needed', at('presence', '$uid', 'lastSeen', '.write'), 'auth != null && ', ''],
  ['presence last seen: any number', at('presence', '$uid', 'lastSeen', '.validate'), 'newData.val() === now', 'newData.isNumber()'],
  ['presence last seen: anything', at('presence', '$uid', 'lastSeen', '.validate'), 'newData.val() === now', 'true'],
  ['presence: unknown fields in a player\'s entry', at('presence', '$uid', '$other', '.validate'), 'false', 'true'],
  // Host takeover (2026-10-28): a member becomes host only when the host has no open tab and was last seen 5+ minutes ago.
  ['takeover: the new host need not be the writer', at('meta', '.write'), `newData.child('host').val() === auth.uid && ${MEMBER} && ${A}`, `${MEMBER} && ${A}`],
  ['takeover: non-members may take over', at('meta', '.write'), `newData.child('host').val() === auth.uid && ${MEMBER} && ${A}`, `newData.child('host').val() === auth.uid && ${A}`],
  ['takeover: 8-hour limit ignored', at('meta', '.write'), `${A} && ${B} && !${HP}.child('tabs')`, `${B} && !${HP}.child('tabs')`],
  ['takeover: idle limit ignored', at('meta', '.write'), `${A} && ${B} && !${HP}.child('tabs')`, `${A} && !${HP}.child('tabs')`],
  ['takeover: a host with a tab open counts as gone', at('meta', '.write'), `!${HP}.child('tabs').exists() && `, ''],
  ['takeover: a host with no last-seen time counts as gone', at('meta', '.write'), `${HP}.child('lastSeen').exists() && `, ''],
  ['takeover: no waiting time (gone the moment they were last seen)', at('meta', '.write'), `${HP}.child('lastSeen').val() + 300000 <= now`, `${HP}.child('lastSeen').val() + 0 <= now`],
  ['takeover: waiting time is 30 seconds', at('meta', '.write'), `${HP}.child('lastSeen').val() + 300000 <= now`, `${HP}.child('lastSeen').val() + 30000 <= now`],
  ['takeover: may also change the status', at('meta', '.write'), " && newData.child('status').val() === data.child('status').val()", ''],
  ['takeover: may also change the format', at('meta', '.write'), " && newData.child('format').val() === data.child('format').val()", ''],
  ['takeover: may also change the seat count', at('meta', '.write'), " && newData.child('seats').val() === data.child('seats').val()", ''],
  ['takeover: may also change the creation time', at('meta', '.write'), " && newData.child('createdAt').val() === data.child('createdAt').val()", ''],
  ['takeover: may also change the idle limit', at('meta', '.write'), " && newData.child('idleLimit').val() === data.child('idleLimit').val()", ''],
  ['takeover: may also change the match number', at('meta', '.write'), " && newData.child('match').val() === data.child('match').val()", ''],
  ['seats read: any signed-in user', at('seats', '.read'), `auth != null && ${MEMBER}`, 'auth != null'],
  ['meta: seat count may change', at('meta', 'seats', '.validate'), 'newData.val() === data.val() : (', 'true : ('],
  ['seats: unknown seat numbers allowed', at('seats', '$other', '.validate'), 'false', 'true'],
  ['members: name length limit removed', at('members', '$uid', 'name', '.validate'), ' && newData.val().length <= 30', ''],
  ['members: name non-empty removed', at('members', '$uid', 'name', '.validate'), 'newData.val().length > 0 && ', ''],
  ['members: name string check removed', at('members', '$uid', 'name', '.validate'), 'newData.isString() && ', ''],
  ['members: ready need not be a number', at('members', '$uid', 'ready', '.validate'), 'newData.isNumber() && ', ''],
  ['members: ready for any match number', at('members', '$uid', 'ready', '.validate'), ` && newData.val() === ${T}.child('meta').child('match').val()`, ''],
  ['members: unknown fields allowed', at('members', '$uid', '$other', '.validate'), 'false', 'true'],
  ['public read: any signed-in user', at('public', '.read'), `auth != null && ${MEMBER}`, 'auth != null'],
  ['public write: any member', at('public', '$uid', '.write'), 'auth.uid === $uid && ', ''],
  ['public write: membership check removed', at('public', '$uid', '.write'), ` && ${MEMBER}`, ''],
  ['private read: any signed-in user', at('private', '$uid', '.read'), 'auth != null && auth.uid === $uid', 'auth != null'],
  ['private write: any member', at('private', '$uid', '.write'), 'auth.uid === $uid && ', ''],
  ['private write: membership check removed', at('private', '$uid', '.write'), ` && ${MEMBER}`, ''],
  ['meta read: any signed-in user', at('meta', '.read'), `auth != null && ${MEMBER}`, 'auth != null'],
  ['meta write: anyone may create (no host check)', at('meta', '.write'), "newData.child('host').val() === auth.uid", 'true'],
  ['meta write: anyone may update', at('meta', '.write'), "data.child('host').val() === auth.uid", 'true'],
  ['meta validate: status and idle limit not tied', at('meta', '.validate'), " && (newData.child('status').val() === 'lobby' ? newData.child('idleLimit').val() === 1800000 : newData.child('idleLimit').val() === 3600000)", ''],
  ['meta validate: format not required', at('meta', '.validate'), ", 'format'", ''],
  ['meta validate: seats not required', at('meta', '.validate'), ", 'seats'", ''],
  // Host handover (2026-10-28): the host may change only to a current member who does not host another live table.
  ['meta: host may change to anyone', at('meta', 'host', '.validate'), `(newData.val() === data.val() || (${T}.child('members')`, `(true || (${T}.child('members')`],
  ['meta: host may change to someone who is not at the table', at('meta', 'host', '.validate'), `${T}.child('members').child(newData.val()).exists() && (!root.child('hosts')`, `(!root.child('hosts')`],
  ['meta: host may change to someone who hosts another live table', at('meta', 'host', '.validate'), "(!root.child('hosts').child(newData.val()).exists() || !root.child('tables').child(root.child('hosts').child(newData.val()).val()).exists())", 'true'],
  ['meta: a stale host slot blocks a hand-over', at('meta', 'host', '.validate'), " || !root.child('tables').child(root.child('hosts').child(newData.val()).val()).exists()", ''],
  ['meta: an unchanged host is not accepted', at('meta', 'host', '.validate'), 'newData.val() === data.val() || ', ''],
  ['meta: host need not be a string', at('meta', 'host', '.validate'), 'newData.isString() && ', ''],
  ['meta: host on creation not checked', at('meta', 'host', '.validate'), 'auth.uid', 'newData.val()'],
  ['meta: createdAt not server time', at('meta', 'createdAt', '.validate'), 'newData.val() === (data.exists() ? data.val() : now)', 'true'],
  ['meta: createdAt may change', at('meta', 'createdAt', '.validate'), 'data.exists() ? data.val() : now', 'now'],
  ['meta: any seat count', at('meta', 'seats', '.validate'), 'newData.val() === 2 || newData.val() === 3 || newData.val() === 4', 'true'],
  ['meta: status any value', at('meta', 'status', '.validate'), 'newData.isString() && (', 'true || ('],
  ['meta: status accepts any other value', at('meta', 'status', '.validate'), "(newData.val() === 'lobby' || newData.val() === 'playing')", 'true'],
  ['meta: may be created already playing', at('meta', 'status', '.validate'), "!data.exists() ? newData.val() === 'lobby'", '!data.exists() ? true'],
  ['meta: idle limit any value', at('meta', 'idleLimit', '.validate'), 'newData.val() === 1800000 || newData.val() === 3600000', 'true'],
  ['meta: format any value', at('meta', 'format', '.validate'), 'newData.isString() && newData.val().length > 0 && newData.val().length <= 20', 'true'],
  ['meta: format may be 21 or more characters', at('meta', 'format', '.validate'), ' && newData.val().length <= 20', ''],
  ['meta: unknown fields allowed', at('meta', '$other', '.validate'), 'false', 'true'],
  ['meta write: meta can be deleted', at('meta', '.write'), 'newData.exists() && ', ''],
  ['heartbeat: lastActive can be deleted', at('activity', 'lastActive', '.write'), 'newData.exists() && ', ''],
  ['heartbeat: no rate cap', at('activity', 'lastActive', '.write'), '(!data.exists() || now >= data.val() + 30000) && ', ''],
  ['heartbeat: creation needs no host check', at('activity', 'lastActive', '.write'), "newData.parent().parent().child('meta').child('host').val() === auth.uid", 'true'],
  ['heartbeat: members check removed', at('activity', 'lastActive', '.write'), `${MEMBER} && `, ''],
  ['heartbeat: 8-hour limit ignored', at('activity', 'lastActive', '.write'), `${A} && `, ''],
  ['heartbeat: idle limit ignored (revival)', at('activity', 'lastActive', '.write'), ` && data.val() + ${T}.child('meta').child('idleLimit').val() > now`, ''],
  ['heartbeat: client time accepted', at('activity', 'lastActive', '.validate'), 'newData.val() === now', 'true'],
  ['activity: unknown fields allowed', at('activity', '$other', '.validate'), 'false', 'true'],
);

// Mutations the tests cannot catch because the rule is redundant: another rule already blocks the
// same writes. Each reason was checked by reading the rules (and, for the first, by a test run).
// A mutation listed here that survives is reported as "equivalent"; any other survivor fails the run.
const EQUIVALENT = {
  'batch4 dead: for a seat no one has': 'a member entry must have a name and a seat (members/$uid .validate), so a dead mark alone for someone not at the table is refused anyway',
  'batch4 poke: any text': 'the rest of the rule does arithmetic on the value (% 1, >= 1), which fails for text, so text is refused anyway',
  'batch2 seat: the host changes a seat that does not exist yet': 'a seat written for someone not at the table makes a member entry with no name, and a member entry needs both a name and a seat (the test for Dave is refused with it)',
  'batch2 ack: may be text': 'the arithmetic checks after it fail on text, so text is still refused',
  'batch2 shared life: may be text': 'the arithmetic checks after it fail on text, so text is still refused',
  'batch2 shared tap: a card that is not there': 'a tap at an empty place makes a card with no u, i and n, which the card rule refuses',
  'game ping: k need not be a number': 'the next checks use % 1 and comparisons, which a text or a boolean cannot satisfy in the rules language, so the write is refused anyway (the tests for "5" and true pass with the check removed)',
  'game public: life need not be a number': 'the next checks use % 1 and comparisons, which a text or a boolean cannot satisfy in the rules language, so the write is refused anyway (the tests for "40" and true pass with the check removed)',
  'game public: pass seat need not be text': 'the seat is then compared with the strings 1 to 4 using strict equality, which a number or boolean never satisfies (the test for a numeric seat passes with the check removed)',
  'deck: bracket need not be a number': 'the rule also compares the value with 1, 2, 3, 4 and 5 using strict equality, which a text, a boolean or an object never satisfies (the tests for "3", true and an object stay denied without this check)',
  'deck: commander need not be a string': 'the next checks read .length, which a number, a boolean or an object does not have in the rules language, so the write is refused anyway (the tests for a number, true and an object stay denied without this check)',
  'members: name string check removed': 'a number has no .length in the rules language, so a number name is still denied',
  'meta write: anyone may create (no host check)': 'the host child validate still requires host === auth.uid when the table is created',
  'meta: idle limit any value': 'the status/idle-limit coupling at meta level already allows only the two exact values',
  'activity: unknown fields allowed': 'paths under activity other than lastActive have no write rule, so they are denied anyway',
  'takeover: non-members may take over': 'the validate rule on meta/host already requires the new host to be a member of the table, so a non-member naming themselves is refused there (the signed-out and stranger tests are still denied without this check)',
  'takeover: a host with no last-seen time counts as gone': 'a missing last-seen time reads as null, and null + 300000 is an error in the rules language, so the write is refused anyway (checked by this run: the no-presence test is still denied without the explicit check, which stays so the rule does not depend on that)',
  'takeover: may also change the status': 'the status and the idle limit are held equal by two checks that cover each other: the validate rule ties the idle limit to the status (lobby 30 minutes, playing 1 hour), so a status change without an idle-limit change is refused there, and with one is refused by the idle-limit check',
  'takeover: may also change the seat count': 'the validate rule on meta/seats already requires the seat count to equal its stored value once the table exists, so the change is refused there',
  'takeover: may also change the creation time': 'the validate rule on meta/createdAt already requires it to equal its stored value, so the change is refused there',
  'takeover: may also change the idle limit': 'the validate rule on meta already ties the idle limit to the status (lobby 30 minutes, playing 1 hour), and the status is held equal by the takeover rule, so the limit cannot change on its own',
  'takeover: may also change the match number': 'the validate rule on meta already requires the match number to stay the same unless a playing table returns to the lobby, and the status is held equal, so the number cannot change',
  'presence read: no sign-in needed': 'for a signed-out user auth is null, so auth.uid in the member check raises an error and the read is denied anyway (the signed-out read test is still denied without this check)',
  'presence tab write: no sign-in needed': 'for a signed-out user auth is null, so auth.uid in the owner check raises an error and the write is denied anyway (the signed-out write test is still denied without this check)',
  'presence last seen: no sign-in needed': 'for a signed-out user auth is null, so auth.uid in the owner check raises an error and the write is denied anyway',
  "presence: unknown fields in a player's entry": 'no rule grants a write to any child of a player\'s presence entry except tabs and lastSeen, so an unknown field is already denied for lack of a write rule; the validate never decides it',
  'activity read: no sign-in needed': 'for a signed-out user auth is null, so auth.uid in the member check raises an error and the read is denied anyway (the signed-out read test is still denied without this check)',
  'meta: host need not be a string': 'a host that is not a string cannot be the key of a member entry, so the "is a current member" check already denies it (the test with a number as the new host is still denied without this check)',
  'members: seat required removed': 'a member entry with no seat fails the seat-held check (a missing seat is not a held seat)',
  'members: seat value any string': 'a seat key that is not 1 to 4 is not held by anyone, so the seat-held check already denies it',
  'seats: unknown seat numbers allowed': 'seat numbers other than 1 to 4 have no write rule, so they are denied anyway',
  'meta: host on creation not checked': 'the meta write rule also requires host === auth.uid on creation',
  'members: ready need not be a number': 'the rule also requires newData.val() === the current match number, and strict equality already refuses a string or a boolean',
  'conceded: need not be a number': 'the rule also requires newData.val() === the current match number, and strict equality already refuses a string or a boolean',
  'match: need not be a number': 'the meta-level check compares match to a number (1, or the old value plus one), so a string fails it',
  'match: not required on a table': 'the meta-level match check compares newData match to a number, so a missing match fails it',
  'conceded lock: applies outside a match': 'by reading: the lock needs the stored concession to equal the current match number, which only happens while playing because the number rises when a match ends',
  'host slot: need not be a string': 'a number has no .length in the rules language, so a numeric slot is still denied (seen: it survived once the flaky test was fixed)',
  'delete: signed-out users': 'for a signed-out user the host check reads auth.uid, which raises an error, and an error denies the whole rule (seen: it survived)',
  'host slot: may contain a slash': 'by reading, not by a test: the slot rule needs tables/<value>/meta/host to be the writer, and a value with a slash names a path no table can hold (table children have fixed names)',
  'members write: table-creation branch needs no host check': 'a member entry needs a seat taken in the same write, and a stranger cannot take a seat on a table that has no meta',
  'seat 1: table-creation branch needs no host check': 'the member entry that must accompany a seat claim cannot be created on a table that has no meta unless the writer is its host, so the seat rule own host check is redundant (since the 2026-10-28 seat-claim change)',
  'seat 2: table-creation branch needs no host check': 'the member entry that must accompany a seat claim cannot be created on a table that has no meta unless the writer is its host, so the seat rule own host check is redundant (since the 2026-10-28 seat-claim change)',
  'seat 3: table-creation branch needs no host check': 'the seat-count check reads the new meta, which does not exist, so a stranger cannot reach this branch',
  'seat 4: table-creation branch needs no host check': 'the seat-count check reads the new meta, which does not exist, so a stranger cannot reach this branch',
};

// The start of the free-a-seat branch: the owner, or the host when the holder has no member entry (changed 2026-10-28).
// (2026-11-29: the seat rule reads the members after the write since the second batched rules change, so a move or a kick and the freed seat can be one write)
const NEW_MEMBERS = "newData.parent().parent().child('members')";
const OWNER_OR_HOST_FREES = `!newData.exists() && (data.val() === auth.uid || (${T}.child('meta').child('host').val() === auth.uid && !${NEW_MEMBERS}.child(data.val()).exists())`;
// The four seat rules differ only in the seat number and the other seats they check.
for (const n of ['1', '2', '3', '4']) {
  const path = at('seats', n, '.write');
  const label = `seat ${n}`;
  M.push(
    [`${label}: a taken seat can be overwritten`, path, 'newData.exists() && !data.exists() && ', 'newData.exists() && '],
    [`${label}: another uid can be put in the seat`, path, 'newData.val() === auth.uid && ', ''],
    // 2026-10-28: a seat can only be claimed together with the claimant's own member entry for it (no squatting).
    [`${label}: a seat can be claimed without a member entry (squatting)`, path, `newData.parent().parent().child('members').child(auth.uid).child('seat').val() === '${n}' && `, ''],
    [`${label}: the member entry may name any seat`, path, `child('seat').val() === '${n}' && `, `child('seat').val() !== '' && `],
    [`${label}: taking a seat allowed after the game starts`, path, `${T}.child('meta').child('status').val() === 'lobby' && `, ''],
    [`${label}: freeing a seat allowed after the game starts`, path, `${OWNER_OR_HOST_FREES}) && ${T}.child('meta').child('status').val() === 'lobby' && `, `${OWNER_OR_HOST_FREES}) && `],
    [`${label}: anyone can free anyone's seat`, path, OWNER_OR_HOST_FREES, '(true'],
    [`${label}: the owner cannot free their own seat`, path, 'data.val() === auth.uid || ', ''],
    [`${label}: the host can free the seat of someone still at the table`, path, ` && !${NEW_MEMBERS}.child(data.val()).exists())`, ')'],
    [`${label}: anyone can free the seat of someone who left`, path, `${T}.child('meta').child('host').val() === auth.uid && !${NEW_MEMBERS}`, `!${NEW_MEMBERS}`],
    [`${label}: taking a seat ignores the 8-hour limit`, path, `${A} && `, ''],
    [`${label}: taking a seat ignores the idle limit`, path, ` && ${B}`, ''],
    [`${label}: table-creation branch needs no host check`, path, "newData.parent().parent().child('meta').child('host').val() === auth.uid", 'true'],
    [`${label}: table-creation branch without "no meta yet"`, path, `!${T}.child('meta').exists() && `, ''],
  );
  for (const k of ['1', '2', '3', '4'].filter((x) => x !== n)) {
    M.push([`${label}: may also hold seat ${k}`, path, `newData.parent().child('${k}').val() !== auth.uid && `, '']);
  }
  if (n === '3' || n === '4') {
    M.push([`${label}: seat count ignored`, path, `>= ${n}`, '>= 1']);
  }
}

// The match counter: meta.match starts at 1 and goes up by exactly 1 only when a match ends.
{
  const path = at('meta', '.validate');
  M.push(
    ['match: ending a match need not raise it', path, "newData.child('match').val() === data.child('match').val() + 1", 'true'],
    ['match: it may change at other times', path, " : newData.child('match').val() === (data.exists() ? data.child('match').val() : 1))", ' : true)'],
    ['match: a new table may start at any number', path, "data.child('match').val() : 1)", "data.child('match').val() : newData.child('match').val())"],
    ['match: raising it needs no playing-to-lobby change', path, "data.child('status').val() === 'playing' && ", ''],
    ['match: not required on a table', path, ", 'match']", ']'],
    ['match: need not be a number', at('meta', 'match', '.validate'), 'newData.isNumber()', 'true'],
  );
}
// Conceding: a match number on your own member entry, only for the current match and only while playing.
// Once it holds for the current match it cannot be changed or deleted, which is checked at member level because
// a validate rule on the conceded field itself does not run when the field is deleted.
{
  const path = at('members', '$uid', 'conceded', '.validate');
  const lock = at('members', '$uid', '.validate');
  const S = `${T}.child('meta').child('status').val()`;
  const MATCH = `${T}.child('meta').child('match').val()`;
  M.push(
    ['conceded: need not be a number', path, 'newData.isNumber() && ', ''],
    ['conceded: for any match number', path, ` && newData.val() === ${MATCH}`, ''],
    ['conceded: may be set outside a match', path, ` && ${S} === 'playing'`, ''],
    ['conceded: can be changed or deleted mid-match (lock removed)', lock, ` && (data.child('conceded').val() === ${MATCH} && ${S} === 'playing' ? newData.child('conceded').val() === data.child('conceded').val() : true)`, ''],
    ['conceded lock: an old concession also locks', lock, `data.child('conceded').val() === ${MATCH} && ${S}`, `${S}`],
    ['conceded lock: applies outside a match', lock, `${S} === 'playing' ? newData.child('conceded')`, 'true ? newData.child(\'conceded\')'],
  );
}
// Deck fields on the member entry (2026-10-30): commander (text, 1 to 220), bracket (1 to 5), bracketGuess (true, only with
// a bracket), and a change to any of them cannot leave the player ready for the current match. Run alone with: node mutate-rules.mjs deck
{
  const lock = at('members', '$uid', '.validate');
  const commander = at('members', '$uid', 'commander', '.validate');
  const bracket = at('members', '$uid', 'bracket', '.validate');
  const guess = at('members', '$uid', 'bracketGuess', '.validate');
  const MATCH = `${T}.child('meta').child('match').val()`;
  const LEVELS = '(newData.val() === 1 || newData.val() === 2 || newData.val() === 3 || newData.val() === 4 || newData.val() === 5)';
  M.push(
    ['deck: no un-ready rule at all', lock, ` && ((data.exists() && (newData.child('commander').val() !== data.child('commander').val() || newData.child('bracket').val() !== data.child('bracket').val() || newData.child('bracketGuess').val() !== data.child('bracketGuess').val())) ? newData.child('ready').val() !== ${MATCH} : true)`, ''],
    ['deck: a commander change does not un-ready', lock, "newData.child('commander').val() !== data.child('commander').val() || ", ''],
    ['deck: a bracket change does not un-ready', lock, "newData.child('bracket').val() !== data.child('bracket').val() || ", ''],
    ['deck: a guess change does not un-ready', lock, " || newData.child('bracketGuess').val() !== data.child('bracketGuess').val()", ''],
    ['deck: any ready mark blocks a change (not only the current match)', lock, `newData.child('ready').val() !== ${MATCH} : true)`, "!newData.child('ready').exists() : true)"],
    ['deck: the un-ready rule also applies when the entry is created', lock, '((data.exists() && (', '((('],
    ['deck: a guess does not need a bracket (entry rule)', lock, " && (newData.child('bracketGuess').exists() ? newData.child('bracket').exists() : true)", ''],
    ['deck: commander need not be a string', commander, 'newData.isString() && ', ''],
    ['deck: an empty commander is allowed', commander, ' && newData.val().length > 0', ''],
    ['deck: commander limit is 2200', commander, '<= 220', '<= 2200'],
    ['deck: commander limit is 221', commander, '<= 220', '<= 221'],
    ['deck: commander limit is 219', commander, '<= 220', '<= 219'],
    ['deck: commander length unchecked', commander, ' && newData.val().length <= 220', ''],
    ['deck: bracket need not be a number', bracket, 'newData.isNumber() && ', ''],
    ['deck: any number is a bracket', bracket, LEVELS, 'true'],
    ['deck: bracket 0 allowed', bracket, '(newData.val() === 1 || ', '(newData.val() === 0 || newData.val() === 1 || '],
    ['deck: bracket 6 allowed', bracket, ' || newData.val() === 5', ' || newData.val() === 5 || newData.val() === 6'],
    ['deck: bracket 1 refused', bracket, '(newData.val() === 1 || ', '('],
    ...[2, 3, 4, 5].map((k) => [`deck: bracket ${k} refused`, bracket, ` || newData.val() === ${k}`, '']),
    ['deck: guess may be false', guess, 'newData.val() === true', 'newData.val() === true || newData.val() === false'],
    ['deck: guess may be any value', guess, 'newData.val() === true', 'true'],
  );
}
// The last player standing may delete the table. The check is repeated for each of the four seats.
{
  const path = at('.write');
  M.push(['last standing: need not be a member', path, "data.child('members').child(auth.uid).exists() && ", '']);
  for (const n of ['1', '2', '3', '4']) {
    const seat = `data.child('seats').child('${n}')`;
    M.push(
      [`last standing: seat ${n} holder ignored`, path, `(!${seat}.exists() || ${seat}.val() === auth.uid || !data.child('members').child(${seat}.val()).exists())`, 'true'],
      [`last standing: seat ${n} held by the caller blocks them`, path, `${seat}.val() === auth.uid || `, ''],
      [`last standing: an empty seat ${n} blocks it`, path, `!${seat}.exists() || `, ''],
    );
  }
}

// Shape and size limits on a player's game (2026-11-06, docs/rules-batch-plan.md). Run alone with: node mutate-rules.mjs game:
// the card fields are broken in one public list (battlefield) and one private list (hand); the test file tries every field in all seven lists
// and checks that the seven rule blocks are identical, so a break in any one list is caught the same way.
{
  const whole = (low, high) => `newData.isNumber() && newData.val() % 1 === 0 && newData.val() >= ${low} && newData.val() <= ${high}`;
  const cardPath = (branch, zone, ...rest) => ['rules', 'tables', '$code', branch, '$uid', zone, '$i', ...rest];
  const K = 1000000000000;
  const LIFE = 9000000000000000; // (rules: life from -9e15 to 9e15)
  const on = (branch, zone) => {
    const tag = `${zone}`;
    const f = (field) => cardPath(branch, zone, field, '.validate');
    const block = cardPath(branch, zone, '.validate');
    const g = (label, path, from, to, nth) => M.push([`game ${tag}: ${label}`, path, from, to, ...(nth ? [nth] : [])]);
    // the entry itself: the key decides the length, and three fields are required
    g('key rule removed (a list of any length)', block, '$i.matches(/^([0-9]|[1-9][0-9]|1[0-9][0-9]|2[0-4][0-9])$/) && ', '');
    g('key rule allows 250 to 259', block, '2[0-4][0-9]', '2[0-5][0-9]');
    g('any other field allowed', cardPath(branch, zone, '$other', '.validate'), 'false', 'true');
    if (!['battlefield', 'hand'].includes(zone)) return; // the other five lists: only these three list-level breaks
    g('key rule allows leading zeros', block, '[1-9][0-9]|1', '[0-9][0-9]|1');
    g('key rule has no start anchor', block, '/^(', '/(');
    g('key rule has no end anchor', block, ')$/)', ')/)');
    g('u is not required', block, "['u', 'i', 'n']", "['i', 'n']");
    g('i is not required', block, "['u', 'i', 'n']", "['u', 'n']");
    g('n is not required', block, "['u', 'i', 'n']", "['u', 'i']");
    if (zone !== 'battlefield') return; // the field rules below are broken in one list only
    g('u need not be text', f('u'), 'newData.isString() && ', '');
    g('u: first digit may be 0', f('u'), '[1-9]', '[0-9]');
    g('u: seven digits allowed', f('u'), '{0,5}', '{0,6}');
    g('u: no start anchor', f('u'), '/^c', '/c');
    g('u: no end anchor', f('u'), '{0,5}$/', '{0,5}/');
    g('i: no start anchor', f('i'), '/^[0-9a-f]{8}', '/[0-9a-f]{8}');
    g('i: no end anchor', f('i'), '{12}$/', '{12}/');
    g('i: capital letters allowed', f('i'), '[0-9a-f]{8}', '[0-9a-fA-F]{8}');
    g('i need not be text', f('i'), 'newData.isString() && ', '');
    g('p: no start anchor', f('p'), '/^[0-9a-f]{8}', '/[0-9a-f]{8}');
    g('p: no end anchor', f('p'), '{12}$/', '{12}/');
    g('p: capital letters allowed', f('p'), '[0-9a-f]{8}', '[0-9a-fA-F]{8}');
    g('n need not be text', f('n'), 'newData.isString() && ', '');
    g('n may be empty', f('n'), '>= 1', '>= 0');
    g('n limit is 201', f('n'), '<= 200', '<= 201');
    for (const field of ['x', 'f', 'bk', 'sk', 'nu']) g(`${field} may be any value`, f(field), 'newData.val() === 1', 'true');
    g('e may be a fraction', f('e'), '% 1 === 0', '% 1 >= 0');
    g('e may be -1', f('e'), '>= 0', '>= -1');
    g('e limit is 100001', f('e'), '<= 100000', '<= 100001');
    g('e need not be a number', f('e'), 'newData.isNumber() && ', '');
    g('tok does not need tt', f('tok'), " && newData.parent().child('tt').exists()", '');
    g('tok may be any value', f('tok'), 'newData.val() === 1 &&', 'true &&');
    g('tt may be empty', f('tt'), '>= 1', '>= 0');
    g('tt limit is 61', f('tt'), '<= 60', '<= 61');
    g('tt allowed on a card that is not a token', f('tt'), " && (newData.parent().child('tok').val() === 1 || ", ' && (true || '); // (2026-11-29: an emblem may carry one too since log entry 250)
    g('pt: no start anchor', f('pt'), '/^[0-9*+-]', '/[0-9*+-]');
    g('pt: no end anchor', f('pt'), '{1,3}$/', '{1,3}/');
    g('pt: four characters before the slash', f('pt'), '{1,3}', '{1,4}');
    g('pt: letters allowed', f('pt'), '[0-9*+-]', '[0-9a-z*+-]');
    g('pt allowed on a card that is not a token', f('pt'), " && newData.parent().child('tok').val() === 1", '');
    g('cl: no start anchor', f('cl'), '/^[WUBRG]', '/[WUBRG]');
    g('cl: no end anchor', f('cl'), '{1,5}$/', '{1,5}/');
    g('cl: six colors allowed', f('cl'), '{1,5}', '{1,6}');
    g('cl: another letter allowed', f('cl'), '[WUBRG]', '[WUBRGX]');
    g('cl allowed on a card that is not a token', f('cl'), " && newData.parent().child('tok').val() === 1", '');
    g('ct may be empty or a number', cardPath(branch, zone, 'ct', '.validate'), 'newData.hasChildren() && ', '');
    g('ct may have +1/+1 and -1/-1 together', cardPath(branch, zone, 'ct', '.validate'), " && !(newData.hasChild('p') && newData.hasChild('m'))", '');
    g('ct: +1/+1 may be zero', cardPath(branch, zone, 'ct', 'p', '.validate'), '>= 1', '>= 0');
    g('ct: +1/+1 over the limit', cardPath(branch, zone, 'ct', 'p', '.validate'), `<= ${K}`, `<= ${K + 1}`);
    g('ct: +1/+1 may be a fraction', cardPath(branch, zone, 'ct', 'p', '.validate'), '% 1 === 0', '% 1 >= 0');
    g('ct: -1/-1 over the limit', cardPath(branch, zone, 'ct', 'm', '.validate'), `<= ${K}`, `<= ${K + 1}`);
    g('ct: loyalty may be zero', cardPath(branch, zone, 'ct', 'l', '.validate'), '>= 1', '>= 0');
    g('ct: loyalty over the limit', cardPath(branch, zone, 'ct', 'l', '.validate'), `<= ${K}`, `<= ${K + 1}`);
    g('ct: charge may be zero', cardPath(branch, zone, 'ct', 'c', '.validate'), '>= 1', '>= 0');
    g('ct: time may be zero', cardPath(branch, zone, 'ct', 't', '.validate'), '>= 1', '>= 0');
    g('ct: other over the limit', cardPath(branch, zone, 'ct', 'o', '.validate'), `<= ${K}`, `<= ${K + 1}`);
    g('ct: a named kind need not be a name', cardPath(branch, zone, 'ct', '$other', '.validate'), "$other.matches(/^[a-z0-9][a-z0-9'-]{1,23}$/) && ", ''); // (named counters since 2026-11-29)
    g('ct: a named kind may be 0', cardPath(branch, zone, 'ct', '$other', '.validate'), '>= 1', '>= 0');
    g('mp may be zero', f('mp'), ' && newData.val() !== 0', '');
    g('mp over the limit', f('mp'), `<= ${K}`, `<= ${K + 1}`);
    g('mp under minus the limit', f('mp'), `>= -${K}`, `>= -${K + 1}`);
    g('mp may be a fraction', f('mp'), '% 1 === 0', '% 1 >= 0');
    g('mt may be zero', f('mt'), ' && newData.val() !== 0', '');
    g('mt over the limit', f('mt'), `<= ${K}`, `<= ${K + 1}`);
    g('mt under minus the limit', f('mt'), `>= -${K}`, `>= -${K + 1}`);
    g('nt may be empty', f('nt'), '>= 1', '>= 0');
    g('nt limit is 41', f('nt'), '<= 40', '<= 41');
    g('nt need not be text', f('nt'), 'newData.isString() && ', '');
    g('px over 4000', f('px'), '<= 4000', '<= 4001');
    g('px may be -1', f('px'), '>= 0', '>= -1');
    g('py over 4000', f('py'), '<= 4000', '<= 4001');
    g('py may be a fraction', f('py'), '% 1 === 0', '% 1 >= 0');
  };
  on('public', 'battlefield');
  on('private', 'hand');
  // the other five lists: only their own list-level rules (the test tries every field in every list)
  for (const [branch, zone] of [['public', 'graveyard'], ['public', 'exile'], ['public', 'command'], ['private', 'library'], ['private', 'sideboard']]) on(branch, zone);
  for (const [branch, zone] of [['public', 'battlefield'], ['public', 'graveyard'], ['public', 'exile'], ['public', 'command'], ['private', 'library'], ['private', 'hand'], ['private', 'sideboard']]) {
    M.push([`game ${zone}: a list may be a single value`, ['rules', 'tables', '$code', branch, '$uid', zone, '.validate'], 'newData.hasChildren()', 'true']);
  }
  // the two branches
  const pub = (...rest) => ['rules', 'tables', '$code', 'public', '$uid', ...rest, '.validate'];
  const prv = (...rest) => ['rules', 'tables', '$code', 'private', '$uid', ...rest, '.validate'];
  M.push(
    ['game public: the branch may be a single value', pub(), 'newData.hasChildren()', 'true'],
    ['game public: any other key allowed', pub('$other'), 'false', 'true'],
    ['game private: the branch may be a single value', prv(), 'newData.hasChildren()', 'true'],
    ['game private: any other key allowed', prv('$other'), 'false', 'true'],
    ['game public: life may be a fraction', pub('life'), '% 1 === 0', '% 1 >= 0'],
    // (life's limit is 9e15 since rules batch 3, commit 6112fa3; these two still used the counters' limit and stopped the whole run)
    ['game public: life over the limit', pub('life'), `<= ${LIFE}`, `<= ${LIFE + 1}`],
    ['game public: life under minus the limit', pub('life'), `>= -${LIFE}`, `>= -${LIFE + 1}`],
    ['game public: life need not be a number', pub('life'), 'newData.isNumber() && ', ''],
    ['game public: turn may be 0', pub('turn'), '>= 1', '>= 0'],
    ['game public: turn over 100000', pub('turn'), '<= 100000', '<= 100001'],
    ['game public: mulligans may be -1', pub('mulligans'), '>= 0', '>= -1'],
    ['game public: mulligans over 1000', pub('mulligans'), '<= 1000', '<= 1001'],
    ['game public: next may be 0', pub('next'), '>= 1', '>= 0'],
    ['game public: next over a billion', pub('next'), '<= 1000000000', '<= 1000000001'],
    ['game public: match may be any number', pub('match'), "newData.val() === root.child('tables').child($code).child('meta').child('match').val()", 'newData.isNumber()'],
    ['game public: counts may be a single value', pub('counts'), 'newData.hasChildren()', 'true'],
    ['game public: counts.library over 250', pub('counts', 'library'), '<= 250', '<= 251'],
    ['game public: counts.hand over 250', pub('counts', 'hand'), '<= 250', '<= 251'],
    ['game public: counts.sideboard over 250', pub('counts', 'sideboard'), '<= 250', '<= 251'],
    ['game public: counts.library may be -1', pub('counts', 'library'), '>= 0', '>= -1'],
    ['game public: counts.hand may be a fraction', pub('counts', 'hand'), '% 1 === 0', '% 1 >= 0'],
    ['game public: another count allowed', pub('counts', '$other'), 'false', 'true'],
    ['game public: pc may be a single value', pub('pc'), 'newData.hasChildren()', 'true'],
    ['game public: poison may be zero', pub('pc', 'poison'), '>= 1', '>= 0'],
    ['game public: poison over the limit', pub('pc', 'poison'), `<= ${K}`, `<= ${K + 1}`],
    ['game public: energy over the limit', pub('pc', 'energy'), `<= ${K}`, `<= ${K + 1}`],
    ['game public: experience may be zero', pub('pc', 'experience'), '>= 1', '>= 0'],
    ['game public: another player counter allowed', pub('pc', '$other'), 'false', 'true'],
    ['game public: cd may be a single value', pub('cd'), 'newData.hasChildren()', 'true'],
    ['game public: cd seat 1 may be zero', pub('cd', '1'), '>= 1', '>= 0'],
    ['game public: cd seat 2 may be zero', pub('cd', '2'), '>= 1', '>= 0'],
    ['game public: cd seat 3 over the limit', pub('cd', '3'), `<= ${K}`, `<= ${K + 1}`],
    ['game public: cd seat 4 over the limit', pub('cd', '4'), `<= ${K}`, `<= ${K + 1}`],
    ['game public: a fifth seat allowed in cd', pub('cd', '$other'), 'false', 'true'],
    ['game public: pass needs no seat', pub('pass'), "['n', 'to']", "['n']"],
    ['game public: pass needs no turn', pub('pass'), "['n', 'to']", "['to']"],
    ['game public: pass turn may be 1', pub('pass', 'n'), '>= 2', '>= 1'],
    ['game public: pass turn over 100000', pub('pass', 'n'), '<= 100000', '<= 100001'],
    ['game public: pass seat need not be text', pub('pass', 'to'), 'newData.isString() && ', ''],
    ['game public: pass seat 1 refused', pub('pass', 'to'), "(newData.val() === '1' || ", '('],
    ['game public: pass seat 4 refused', pub('pass', 'to'), " || newData.val() === '4'", ''],
    ['game public: pass seat 5 allowed', pub('pass', 'to'), " || newData.val() === '4'", " || newData.val() === '4' || newData.val() === '5'"],
    ['game public: pass from may be a later turn', pub('pass', 'from', 'n'), " && newData.val() < newData.parent().parent().child('n').val()", ''],
    ['game public: pass from may be the same turn', pub('pass', 'from', 'n'), 'newData.val() < newData', 'newData.val() <= newData'],
    ['game public: pass from may be turn 1', pub('pass', 'from', 'n'), '>= 2', '>= 1'],
    ['game public: pass from needs no seat', pub('pass', 'from'), "['n', 'to']", "['n']"],
    ['game public: pass from may hold another key', pub('pass', 'from', '$other'), 'false', 'true'],
    ['game public: pass may hold another key', pub('pass', '$other'), 'false', 'true'],
    // a ping (2026-11-06): { k, card }, the card with the same validator as a card in a list
    ['game ping: no number needed', pub('ping'), "['k', 'card']", "['card']"],
    ['game ping: no card needed', pub('ping'), "['k', 'card']", "['k']"],
    ['game ping: k may be 0', pub('ping', 'k'), '>= 1', '>= 0'],
    ['game ping: k over the limit', pub('ping', 'k'), `<= ${K}`, `<= ${K + 1}`],
    ['game ping: k may be a fraction', pub('ping', 'k'), '% 1 === 0', '% 1 >= 0'],
    ['game ping: k need not be a number', pub('ping', 'k'), 'newData.isNumber() && ', ''],
    ['game ping: any other key allowed', pub('ping', '$other'), 'false', 'true'],
    ['game ping: the card needs no copy number', ['rules', 'tables', '$code', 'public', '$uid', 'ping', 'card', '.validate'], "['u', 'i', 'n']", "['i', 'n']"],
    ['game ping: the card needs no id', ['rules', 'tables', '$code', 'public', '$uid', 'ping', 'card', '.validate'], "['u', 'i', 'n']", "['u', 'n']"],
    ['game ping: the card needs no name', ['rules', 'tables', '$code', 'public', '$uid', 'ping', 'card', '.validate'], "['u', 'i', 'n']", "['u', 'i']"],
    ['game ping: any other card field allowed', ['rules', 'tables', '$code', 'public', '$uid', 'ping', 'card', '$other', '.validate'], 'false', 'true'],
    ['game ping: card id no end anchor', ['rules', 'tables', '$code', 'public', '$uid', 'ping', 'card', 'i', '.validate'], '{12}$/', '{12}/'],
    ['game ping: card name limit 201', ['rules', 'tables', '$code', 'public', '$uid', 'ping', 'card', 'n', '.validate'], '<= 200', '<= 201'],
    ['game ping: card x may be any value', ['rules', 'tables', '$code', 'public', '$uid', 'ping', 'card', 'x', '.validate'], 'newData.val() === 1', 'true'],
    ['game ping: card tok needs no tt', ['rules', 'tables', '$code', 'public', '$uid', 'ping', 'card', 'tok', '.validate'], " && newData.parent().child('tt').exists()", ''],
    ['game ping: card counters may mix +1/+1 and -1/-1', ['rules', 'tables', '$code', 'public', '$uid', 'ping', 'card', 'ct', '.validate'], " && !(newData.hasChild('p') && newData.hasChild('m'))", ''],
    ['game ping: card mp may be zero', ['rules', 'tables', '$code', 'public', '$uid', 'ping', 'card', 'mp', '.validate'], ' && newData.val() !== 0', ''],
    ['game ping: card note limit 41', ['rules', 'tables', '$code', 'public', '$uid', 'ping', 'card', 'nt', '.validate'], '<= 40', '<= 41'],
    // a host cannot delete their last-seen time (the takeover rule needs it)
    ['game presence: lastSeen may be deleted', ['rules', 'tables', '$code', 'presence', '$uid', 'lastSeen', '.write'], 'newData.exists() && ', ''],
  );
}

// The second batched rules change (2026-11-27, log entries 303 and 304) and the Shared view's writes to other players (log entries 311 to 315): each one broken on its own.
// Run them alone, against their own tests: ONLY_TESTS=test-rules-batch2.mjs node mutate-rules.mjs batch2
{
  const card = (...p) => at('public', '$uid', 'battlefield', '$i', ...p);
  const member = "root.child('tables').child($code).child('members').child(auth.uid).exists() && ";
  M.push(
    ['batch2 card: foil may be true', card('fo', '.validate'), 'newData.val() === 1', 'true'],
    ['batch2 card: foil kind may be any text', card('lk', '.validate'), "newData.isString() && newData.val().matches(/^[a-z][a-z-]{0,23}$/)", 'newData.isString()'],
    ['batch2 card: rotation may be 4', card('rt', '.validate'), '|| newData.val() === 3', '|| newData.val() === 3 || newData.val() === 4'],
    ['batch2 ping: closed may be any value', at('public', '$uid', 'ping', 'x', '.validate'), 'newData.val() === 1', 'true'],
    ['batch2 ack: for someone not at the table', at('public', '$uid', 'ack', '$pinger', '.validate'), " && root.child('tables').child($code).child('members').child($pinger).exists()", ''],
    ['batch2 ack: may be text', at('public', '$uid', 'ack', '$pinger', '.validate'), 'newData.isNumber() && ', ''],
    ['batch2 first: Random refused', at('meta', 'first', '.validate'), "newData.val() === 'random' || ", ''],
    ['batch2 opener: may be Random', at('meta', 'opener', '.validate'), "(newData.val() === '1'", "(newData.val() === 'random' || newData.val() === '1'"],
    ['batch2 seat: the host changes a seat that does not exist yet', at('members', '$uid', 'seat', '.write'), ' && data.exists()', ''],
    ['batch2 seat: the host changes seats during a match', at('members', '$uid', 'seat', '.write'), "=== 'lobby'", "!== 'none'"],
    ['batch2 kick: anyone may remove a player', at('kicked', '$uid', '.write'), "root.child('tables').child($code).child('meta').child('host').val() === auth.uid && ", ''],
    ['batch2 kick: the host may mark himself', at('kicked', '$uid', '.write'), ' && $uid !== auth.uid', ''],
    ['batch2 kick: during a match', at('kicked', '$uid', '.write'), "=== 'lobby'", "!== 'none'"],
    ['batch2 kick: the mark may be any value', at('kicked', '$uid', '.validate'), 'newData.val() === true', 'true'],
    ['batch2 kick: a removed player cannot read his own mark', at('kicked', '$uid', '.read'), 'auth.uid === $uid', 'false'],
    ["batch2 kick: anyone signed in reads another's mark", at('kicked', '$uid', '.read'), 'auth.uid === $uid', 'true'],
    ['batch2 nudge: anyone may ask', at('nudge', '$uid', '.write'), "root.child('tables').child($code).child('meta').child('host').val() === auth.uid && ", ''],
    ['batch2 nudge: for someone not at the table', at('nudge', '$uid', '.write'), " && root.child('tables').child($code).child('members').child($uid).exists()", ''],
    ['batch2 nudge: a stranger reads it', at('nudge', '.read'), member.slice(0, -4), 'true'],
    ['batch3 life: another player changes it outside a match', at('public', '$uid', 'life', '.write'), "=== 'playing'", "!== 'none'"], // (was 'in any view': batch 3 lets any view change another's life)
    ['batch2 shared life: a stranger may change it', at('public', '$uid', 'life', '.write'), member, ''],
    ['batch2 shared life: may be text', at('public', '$uid', 'life', '.validate'), 'newData.isNumber() && ', ''],
    ['batch2 shared tap: in any view', card('x', '.write'), "=== 'shared'", "!== 'none'"],
    ['batch2 shared tap: a card that is not there', card('x', '.write'), ' && data.parent().exists()', ''],
    ['batch2 shared tap: a stranger may tap', card('x', '.write'), member, ''],
    ['batch2 shared tap: any value', card('x', '.validate'), 'newData.val() === 1', 'true'],
    ['batch2 shared damage: in any view', at('public', '$uid', 'cd', '2', '.write'), "=== 'shared'", "!== 'none'"],
    ['batch2 shared damage: a stranger may change it', at('public', '$uid', 'cd', '2', '.write'), member, ''],
    ['batch2 plane: the wider table refused', at('plane', '$seat', '$card', 'x', '.validate'), '<= 400', '<= 228'],
  );
}

const getRule = (rules, path) => path.slice(0, -1).reduce((o, k) => o[k], rules);
function mutate([name, path, from, to, nth = 1]) {
  const rules = JSON.parse(original);
  const holder = getRule(rules, path);
  const key = path[path.length - 1];
  const text = holder[key];
  if (typeof text !== 'string' && typeof text !== 'boolean') throw new Error(`${name}: no rule at ${path.join('.')}`);
  const asString = String(text);
  let index = -1;
  for (let i = 0; i < nth; i++) index = asString.indexOf(from, index + 1);
  if (index < 0) throw new Error(`${name}: occurrence ${nth} of the text not found in ${path.join('.')}: ${from}`);
  const replaced = asString.slice(0, index) + to + asString.slice(index + from.length);
  holder[key] = text === true || text === false ? replaced === 'true' : replaced;
  return JSON.stringify(rules, null, 2) + '\n';
}

for (const m of M) mutate(m); // dry run: every mutation must apply, before the slow part starts
console.log(`${M.length} mutations apply cleanly`);
// The fourth batched rules change (2026-12-05, log entries 423 to 428): the dead mark, the inbox, other players' counters, Poke and target arrows, each condition broken on its own.
// Run them alone, against their own tests: ONLY_TESTS=test-rules-batch4.mjs node mutate-rules.mjs batch4
{
  const member = "root.child('tables').child($code).child('members').child(auth.uid).exists() && ";
  const match = "newData.val() === root.child('tables').child($code).child('meta').child('match').val()";
  const move = (...p) => at('inbox', '$owner', '$from', '$card', ...p);
  const arrow = (...p) => at('public', '$uid', 'ar', '$slot', ...p);
  M.push(
    ['batch4 dead: in the lobby too', at('members', '$uid', 'dead', '.write'), "=== 'playing'", "!== 'none'"],
    ['batch4 dead: by a stranger', at('members', '$uid', 'dead', '.write'), member, ''],
    ['batch4 dead: for a seat no one has', at('members', '$uid', 'dead', '.write'), "root.child('tables').child($code).child('members').child($uid).exists() && ", ''],
    ['batch4 dead: any match', at('members', '$uid', 'dead', '.validate'), match, 'true'],
    ['batch4 dead: past the 8 hours', at('members', '$uid', 'dead', '.write'), '+ 28800000 > now', '+ 288000000 > now'],
    ['batch4 inbox: anyone reads it', at('inbox', '$owner', '.read'), 'auth.uid === $owner && ', ''],
    ['batch4 inbox: in another name', move('.write'), 'auth.uid === $from && ', ''],
    ['batch4 inbox: to yourself', move('.write'), '$from !== $owner && ', ''],
    ['batch4 inbox: the owner writes moves', move('.write'), '(auth.uid === $owner && !newData.exists())', '(auth.uid === $owner)'],
    ['batch4 inbox: to someone not there', move('.write'), "root.child('tables').child($code).child('members').child($owner).exists() && ", ''],
    ['batch4 inbox: in the lobby too', move('.write'), "=== 'playing'", "!== 'none'"],
    ['batch4 inbox: the sideboard too', move('z', '.validate'), "|| newData.val() === 'bottom')", "|| newData.val() === 'bottom' || newData.val() === 'sideboard')"],
    ['batch4 inbox: any match', move('m', '.validate'), match, 'true'],
    ['batch4 inbox: any card name', move('.validate'), '$card.matches(/^c[1-9][0-9]{0,5}$/) && ', ''],
    ['batch4 inbox: a move without its match', move('.validate'), "newData.hasChildren(['z', 'm'])", "newData.hasChildren(['z'])"],
    ['batch4 counters: another player in the lobby', at('public', '$uid', 'pc', '.write'), "=== 'playing'", "!== 'none'"],
    ['batch4 counters: a stranger', at('public', '$uid', 'pc', '.write'), member, ''],
    ['batch4 poke: anyone reads them', at('poke', '$owner', '.read'), 'auth.uid === $owner && ', ''],
    ['batch4 poke: in another name', at('poke', '$owner', '$from', '.write'), 'auth.uid === $from && ', ''],
    ['batch4 poke: yourself', at('poke', '$owner', '$from', '.write'), '$from !== $owner && ', ''],
    ['batch4 poke: someone not there', at('poke', '$owner', '$from', '.write'), "root.child('tables').child($code).child('members').child($owner).exists() && ", ''],
    ['batch4 poke: a stranger pokes', at('poke', '$owner', '$from', '.write'), member, ''],
    ['batch4 poke: in the lobby too', at('poke', '$owner', '$from', '.write'), "=== 'playing'", "!== 'none'"],
    ['batch4 poke: any text', at('poke', '$owner', '$from', '.validate'), 'newData.isNumber() && ', ''],
    ['batch4 poke: far in the future', at('poke', '$owner', '$from', '.validate'), '<= now + 600000', '<= now + 600000000'],
    ['batch4 arrows: slot a12', arrow('.validate'), '1[01]', '1[0-9]'],
    ['batch4 arrows: any kind', arrow('k', '.validate'), "|| newData.val() === 'b')", "|| newData.val() === 'b' || newData.val() === 'x')"],
    ['batch4 arrows: from anything', arrow('f', '.validate'), "newData.val().matches(/^c[1-9][0-9]{0,5}$/)", 'true'],
    ['batch4 arrows: at anything', arrow('t', '.validate'), "newData.val().matches(/^[A-Za-z0-9]{1,128}(:c[1-9][0-9]{0,5})?$/)", 'true'],
  );
}
// The fifth batched rules change (2026-12-08, log entry 469, docs/rules-batch5-plan.md): until end of turn on a card (eo) and on another player's (fx), combat lanes (atk),
// quick chat (say), priority (pr), sleeves and playmats (look), each condition broken on its own. Run them alone: ONLY_TESTS=test-rules-batch5.mjs node mutate-rules.mjs batch5
{
  const match = "newData.val() === root.child('tables').child($code).child('meta').child('match').val()";
  const eo = (...p) => at('public', '$uid', 'battlefield', '$i', 'eo', ...p);
  const fx = (...p) => at('fx', '$owner', '$from', '$card', ...p);
  const any = "(newData.hasChild('p') || newData.hasChild('t') || newData.hasChild('k') || newData.hasChild('x'))";
  const key = "newData.val().matches(/^[a-z0-9][a-z0-9'-]{1,23}$/)";
  M.push(
    ['batch5 eo: without its turn', eo('.validate'), "newData.hasChildren(['n'])", 'true'],
    ['batch5 eo: a turn and no effect', eo('.validate'), any, 'true'],
    ['batch5 eo: turn 0', eo('n', '.validate'), '>= 1', '>= 0'],
    ['batch5 eo: +0', eo('p', '.validate'), ' && newData.val() !== 0', ''],
    ['batch5 eo: fractions', eo('t', '.validate'), 'newData.val() % 1 === 0 && ', ''],
    ['batch5 eo: slot k6', eo('k', '$s', '.validate'), '[0-5]', '[0-6]'],
    ['batch5 eo: number keys', eo('k', '$s', '.validate'), '$s.matches(/^k[0-5]$/) && ', ''],
    ['batch5 eo: any keyword text', eo('k', '$s', '.validate'), key, 'true'],
    ['batch5 eo: a long note', eo('x', '.validate'), '<= 40', '<= 41'],
    ['batch5 eo: anything else', eo('$other', '.validate'), 'false', 'true'],
    ['batch5 fx: anyone reads it', at('fx', '$owner', '.read'), 'auth.uid === $owner && ', ''],
    ['batch5 fx: by a stranger', fx('.write'), "root.child('tables').child($code).child('members').child(auth.uid).exists() && ", ''],
    ['batch5 fx: in another name', fx('.write'), 'auth.uid === $from && ', ''],
    ['batch5 fx: to yourself', fx('.write'), '$from !== $owner && ', ''],
    ['batch5 fx: to someone not there', fx('.write'), "root.child('tables').child($code).child('members').child($owner).exists() && ", ''],
    ['batch5 fx: the owner writes effects', fx('.write'), '(auth.uid === $owner && !newData.exists())', '(auth.uid === $owner)'],
    ['batch5 fx: in the lobby too', fx('.write'), "=== 'playing'", "!== 'none'"],
    ['batch5 fx: past the 8 hours', fx('.write'), '+ 28800000 > now', '+ 288000000 > now'],
    ['batch5 fx: any card name', fx('.validate'), '$card.matches(/^c[1-9][0-9]{0,5}$/) && ', ''],
    ['batch5 fx: no effect', fx('.validate'), "newData.hasChildren(['eo', 'm'])", "newData.hasChildren(['m'])"],
    ['batch5 fx: any match', fx('m', '.validate'), match, 'true'],
    ['batch5 fx: an effect without its turn', fx('eo', '.validate'), "newData.hasChildren(['n'])", 'true'],
    ['batch5 fx: anything else', fx('$other', '.validate'), 'false', 'true'],
    ['batch5 atk: without its turn', at('public', '$uid', 'atk', '.validate'), "newData.hasChildren(['n', 'a'])", "newData.hasChildren(['a'])"],
    ['batch5 atk: any attacker', at('public', '$uid', 'atk', 'a', '$c', '.validate'), '$c.matches(/^c[1-9][0-9]{0,5}$/) && ', ''],
    ['batch5 atk: at anything', at('public', '$uid', 'atk', 'a', '$c', '.validate'), 'newData.val().matches(/^[A-Za-z0-9]{1,128}(:c[1-9][0-9]{0,5})?$/)', 'true'],
    ['batch5 atk: anything else', at('public', '$uid', 'atk', '$other', '.validate'), 'false', 'true'],
    ['batch5 say: without its time', at('public', '$uid', 'say', '.validate'), "newData.hasChildren(['i', 'at'])", "newData.hasChildren(['i'])"],
    ['batch5 say: any time', at('public', '$uid', 'say', 'at', '.validate'), 'newData.val() === now', 'newData.val() > 0'],
    ['batch5 say: any text', at('public', '$uid', 'say', 'i', '.validate'), 'newData.val().matches(/^[a-z0-9-]{1,24}$/)', 'true'],
    ['batch5 say: anything else', at('public', '$uid', 'say', '$other', '.validate'), 'false', 'true'],
    ['batch5 pr: without its item', at('public', '$uid', 'pr', '.validate'), "newData.hasChildren(['s', 'r'])", "newData.hasChildren(['r'])"],
    ['batch5 pr: any item', at('public', '$uid', 'pr', 's', '.validate'), 'newData.val().matches(/^s[1-9][0-9]{0,8}$/)', 'true'],
    ['batch5 pr: any answer', at('public', '$uid', 'pr', 'r', '.validate'), "(newData.val() === 'p' || newData.val() === 'h')", 'true'],
    ['batch5 pr: anything else', at('public', '$uid', 'pr', '$other', '.validate'), 'false', 'true'],
    ['batch5 look: anyone reads it', at('look', '.read'), "root.child('tables').child($code).child('members').child(auth.uid).exists()", 'true'],
    ['batch5 look: in another name', at('look', '$uid', '.write'), 'auth.uid === $uid && ', ''],
    ['batch5 look: by a stranger', at('look', '$uid', '.write'), "root.child('tables').child($code).child('members').child(auth.uid).exists() && ", ''],
    ['batch5 look: past the 8 hours', at('look', '$uid', '.write'), '+ 28800000 > now', '+ 288000000 > now'],
    ['batch5 look: the sleeve in a match', at('look', '$uid', '.write'), "=== 'lobby'", "!== 'none'"],
    ['batch5 look: a big sleeve', at('look', '$uid', 'sl', '.validate'), '<= 60000', '<= 60100'],
    ['batch5 look: a big playmat', at('look', '$uid', 'mat', '.validate'), '<= 280000', '<= 280100'],
    ['batch5 look: PNG too', at('look', '$uid', 'mat', '.validate'), '(webp|jpeg)', '(webp|jpeg|png)'],
    ['batch5 look: not base64', at('look', '$uid', 'mat', '.validate'), '[A-Za-z0-9+\\/]+={0,2}$', '.+$'],
    ['batch5 look: anything else', at('look', '$uid', '$other', '.validate'), 'false', 'true'],
  );
}

const only = process.argv[2]; // optional: run only mutations whose name contains this text (an empty text means all)
const skip = Number(process.argv[3] ?? 0); // optional: skip this many mutations from the start of the list, to finish a run that was stopped (the log says how far it got)
let position = 0;
let survived = 0, killed = 0, suspicious = 0, equivalent = 0;
const restore = () => { writeFileSync(rulesUrl, original); if (existsSync(backupUrl)) unlinkSync(backupUrl); };
writeFileSync(backupUrl, original);
process.on('SIGINT', () => { restore(); process.exit(130); });
try {
  for (const m of M) {
    if (position++ < skip) continue;
    if (only && !m[0].includes(only)) continue;
    const text = mutate(m); // throws if the mutation does not apply, so nothing here can pass by accident
    if (text === original) throw new Error(`${m[0]}: mutation changed nothing`);
    writeFileSync(rulesUrl, text);
    const r = spawnSync(process.execPath, ['run-tests.mjs'], { cwd: new URL('.', import.meta.url), encoding: 'utf8', windowsHide: true, env: { ...process.env, MUTATION_RUN: '1' } }); // MUTATION_RUN: run-tests.mjs must not refuse because of our own backup file
    const out = `${r.stdout}\n${r.stderr}`;
    if (r.status === 0 && EQUIVALENT[m[0]]) { console.log('equivalent', m[0], '(' + EQUIVALENT[m[0]] + ')'); equivalent++; }
    else if (r.status === 0) { console.log('SURVIVED  ', m[0]); survived++; }
    else if (/Expected request to (fail|succeed)|PERMISSION_DENIED|Check failed|FAILED CHECK/.test(out)) {
      // The failing check names itself; a kill with no named check, or one that looks unrelated, is worth a second look.
      const failed = /FAILED CHECK[^\n]*?: ([^\n]*)/.exec(out);
      console.log('killed    ', m[0], failed ? `  <- ${failed[1].trim()}` : '  <- (no named check)'); killed++;
    }
    else {
      console.log('FAILED, NOT BY AN ASSERTION (check)', m[0]); suspicious++;
      // Show what actually failed (the last lines that are not Firebase warnings), so it can be judged.
      const tail = out.split('\n').filter((l) => l.trim() && !/FIREBASE WARNING/.test(l)).slice(-4).map((l) => `      ${l.trim().slice(0, 200)}`);
      console.log(tail.join('\n'));
    }
  }
} finally {
  restore();
}
console.log(`done: ${killed} killed, ${equivalent} equivalent, ${survived} survived, ${suspicious} suspicious; rules restored: ${readFileSync(rulesUrl, 'utf8') === original}`);
process.exit(survived || suspicious ? 1 : 0);
