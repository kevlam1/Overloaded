// Do the rules that are PUBLISHED on the real Firebase project behave like backend/database.rules.json?
// Firebase does not let us read the published rules back (that needs an admin secret), so this checks behavior:
// it plays a short game's worth of requests against the real database with throwaway anonymous accounts and
// compares each answer (200 allowed, 401 refused) with what the rules file promises. It uses only HTTPS requests,
// no browser. Everything it writes goes to one throwaway table, which it deletes, and it deletes its accounts.
// Run from the repo root:  node --env-file=.env scripts/check-live-rules.mjs
// Exit codes: 0 all matched, 1 a difference (the published rules may be out of date: paste the file again),
// 2 the rules are locked (nothing could be written).
import { makeTableCode } from '../shared/table-code.mjs';

const DB = (process.env.FIREBASE_DATABASE_URL ?? '').replace(/\/$/, '');
const API_KEY = process.env.FIREBASE_API_KEY ?? '';
if (!DB || !API_KEY) { console.log('The Firebase settings are not in the environment. Run: node --env-file=.env scripts/check-live-rules.mjs'); process.exit(1); }

const SERVER_TIME = { '.sv': 'timestamp' };
const LOBBY_IDLE = 1800000, PLAYING_IDLE = 3600000;
const accounts = [];
let checks = 0;
const failures = [];

async function newAccount() {
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${API_KEY}`, { method: 'POST', headers: { 'content-type': 'application/json', Referer: 'https://overloaded-spell.vercel.app/' }, body: JSON.stringify({ returnSecureToken: true }) });
  const json = await response.json();
  if (!json.idToken) throw new Error('could not create a throwaway account');
  const account = { uid: json.localId, token: json.idToken };
  accounts.push(account);
  return account;
}
const deleteAccount = (token) => fetch(`https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${API_KEY}`, { method: 'POST', headers: { 'content-type': 'application/json', Referer: 'https://overloaded-spell.vercel.app/' }, body: JSON.stringify({ idToken: token }) }).catch(() => {});

async function call(who, method, path, body) {
  const response = await fetch(`${DB}/${path}.json?auth=${encodeURIComponent(who.token)}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  let json = null; try { json = await response.json(); } catch {}
  return { status: response.status, json };
}
const update = (who, writes) => call(who, 'PATCH', '', writes);

// expect(label, request, 'allowed' | 'refused')
async function expect(label, request, outcome) {
  const answer = await request;
  const pass = outcome === 'allowed' ? answer.status === 200 : answer.status === 401;
  checks++;
  if (!pass) { failures.push(label); console.log(`DIFFERENT  ${label}  (expected ${outcome}, got HTTP ${answer.status})`); }
  return answer;
}

const newTable = (host, code, over = {}) => ({
  [`tables/${code}/meta`]: { host: host.uid, createdAt: SERVER_TIME, seats: 3, format: 'commander', status: 'lobby', idleLimit: LOBBY_IDLE, match: 1, ...over },
  [`tables/${code}/activity/lastActive`]: SERVER_TIME,
  [`tables/${code}/members/${host.uid}`]: { name: 'Host', seat: '1' },
  [`tables/${code}/seats/1`]: host.uid,
  [`hosts/${host.uid}`]: code,
});

let exitCode = 0;
const code = makeTableCode();
try {
  const host = await newAccount();
  const member = await newAccount();
  const stranger = await newAccount();
  const T = `tables/${code}`;

  // Creating a table: the first one tells us whether the rules are published at all
  const created = await update(host, newTable(host, code));
  if (created.status === 401) { console.log('The database refused the first write: the rules are locked or not published yet.'); exitCode = 2; throw new Error('stop'); }
  checks++;
  if (created.status !== 200) { failures.push('the host creates a table'); console.log(`DIFFERENT  the host creates a table  (HTTP ${created.status})`); }

  // Bad tables, each by a fresh account so nothing else can be the reason for the refusal
  for (const [label, over] of [['createdAt is a client time', { createdAt: Date.now() - 5000 }], ['five seats', { seats: 5 }], ['one seat', { seats: 1 }], ['created already playing', { status: 'playing', idleLimit: PLAYING_IDLE }], ['a match number other than 1', { match: 2 }], ['an unknown meta field', { junk: 1 }], ['a lobby with the playing idle limit', { idleLimit: PLAYING_IDLE }]]) {
    const other = await newAccount();
    await expect(`creating a table with ${label}`, update(other, newTable(other, makeTableCode(), over)), 'refused');
  }
  const slotThief = await newAccount();
  await expect('creating a table at a code that is in use', update(slotThief, newTable(slotThief, code)), 'refused');
  const noSlot = await newAccount();
  const withoutSlot = newTable(noSlot, makeTableCode()); delete withoutSlot[`hosts/${noSlot.uid}`];
  await expect('creating a table without claiming the host slot', update(noSlot, withoutSlot), 'refused');

  // Joining: seats are create-only, limited to the seat count, one per person
  await expect('a member takes seat 2 and joins', update(member, { [`${T}/members/${member.uid}`]: { name: 'Member', seat: '2' }, [`${T}/seats/2`]: member.uid }), 'allowed');
  await expect('a stranger takes a seat that is already taken', update(stranger, { [`${T}/members/${stranger.uid}`]: { name: 'S', seat: '2' }, [`${T}/seats/2`]: stranger.uid }), 'refused');
  // Seat squatting (closed 2026-10-28): claiming a free seat WITHOUT a member entry. The OLD rules allowed it.
  await expect('a stranger claims free seat 3 without joining (squatting)', call(stranger, 'PUT', `${T}/seats/3`, stranger.uid), 'refused');
  await expect('a stranger claims seat 3 with a member entry that names another seat', update(stranger, { [`${T}/members/${stranger.uid}`]: { name: 'S', seat: '2' }, [`${T}/seats/3`]: stranger.uid }), 'refused');
  await expect('a stranger takes seat 4 on a 3-seat table', update(stranger, { [`${T}/members/${stranger.uid}`]: { name: 'S', seat: '4' }, [`${T}/seats/4`]: stranger.uid }), 'refused');
  await expect('a stranger deletes a live table', call(stranger, 'DELETE', T), 'refused');
  await expect('a member takes a second seat', call(member, 'PUT', `${T}/seats/3`, member.uid), 'refused');

  // Ready is a number: the match you are ready for
  await expect('ready for the current match (1)', call(member, 'PUT', `${T}/members/${member.uid}/ready`, 1), 'allowed');
  await expect('ready for another match (2)', call(member, 'PUT', `${T}/members/${member.uid}/ready`, 2), 'refused');
  await expect('ready as a boolean', call(member, 'PUT', `${T}/members/${member.uid}/ready`, true), 'refused');

  // The heartbeat cap (the table is only seconds old) and who may start a match
  await expect('a heartbeat straight after creation (30 second cap)', call(member, 'PUT', `${T}/activity/lastActive`, SERVER_TIME), 'refused');
  // Reading the heartbeat (added 2026-10-28): members only. The OLD rules refused a member too.
  await expect('a member reads lastActive', call(member, 'GET', `${T}/activity/lastActive`), 'allowed');
  await expect('a stranger cannot read lastActive', call(stranger, 'GET', `${T}/activity/lastActive`), 'refused');
  // Presence (added 2026-10-28): a note per open tab and a last-seen time. The OLD rules refused all of these.
  await expect('a member writes a presence note for a tab', call(member, 'PUT', `${T}/presence/${member.uid}/tabs/abcdefghij`, true), 'allowed');
  await expect('a member writes their last-seen time from the server clock', call(member, 'PUT', `${T}/presence/${member.uid}/lastSeen`, SERVER_TIME), 'allowed');
  await expect('a member reads everyone\'s presence', call(member, 'GET', `${T}/presence`), 'allowed');
  await expect('a stranger cannot read presence', call(stranger, 'GET', `${T}/presence`), 'refused');
  await expect('a stranger cannot write a presence note', call(stranger, 'PUT', `${T}/presence/${stranger.uid}/tabs/abcdefghij`, true), 'refused');
  await expect('a member cannot write a note under someone else', call(member, 'PUT', `${T}/presence/${host.uid}/tabs/abcdefghij`, true), 'refused');
  await expect('a last-seen time from the client clock is refused', call(member, 'PUT', `${T}/presence/${member.uid}/lastSeen`, Date.now() - 5000), 'refused');
  await expect('a tab name that is not 10 letters and digits is refused', call(member, 'PUT', `${T}/presence/${member.uid}/tabs/ABC`, true), 'refused');
  await expect('a member removes their own note', call(member, 'DELETE', `${T}/presence/${member.uid}/tabs/abcdefghij`), 'allowed');
  await expect('a member who is not the host starts the match', call(member, 'PATCH', `${T}/meta`, { status: 'playing', idleLimit: PLAYING_IDLE }), 'refused');
  await expect('the host starts the match', call(host, 'PATCH', `${T}/meta`, { status: 'playing', idleLimit: PLAYING_IDLE }), 'allowed');
  await expect('the host changes the seat count after creation', call(host, 'PUT', `${T}/meta/seats`, 2), 'refused');
  await expect('a stranger takes the free seat 3 after the match started', update(stranger, { [`${T}/members/${stranger.uid}`]: { name: 'S', seat: '3' }, [`${T}/seats/3`]: stranger.uid }), 'refused');

  // Conceding, during the match
  await expect('the member concedes for match 1', call(member, 'PUT', `${T}/members/${member.uid}/conceded`, 1), 'allowed');
  await expect('the member takes it back by writing 0', call(member, 'PUT', `${T}/members/${member.uid}/conceded`, 0), 'refused');
  await expect('the member takes it back by deleting it', call(member, 'DELETE', `${T}/members/${member.uid}/conceded`), 'refused');
  await expect('the member concedes for someone else', call(member, 'PUT', `${T}/members/${host.uid}/conceded`, 1), 'refused');

  // Ending the match: only the host, back to the lobby, and the match number goes up by exactly one
  await expect('a member ends the match', call(member, 'PATCH', `${T}/meta`, { status: 'lobby', idleLimit: LOBBY_IDLE, match: 2 }), 'refused');
  await expect('the host ends the match without raising the match number', call(host, 'PATCH', `${T}/meta`, { status: 'lobby', idleLimit: LOBBY_IDLE }), 'refused');
  await expect('the host ends the match and raises the number by 2', call(host, 'PATCH', `${T}/meta`, { status: 'lobby', idleLimit: LOBBY_IDLE, match: 3 }), 'refused');
  await expect('the host ends the match with the playing idle limit', call(host, 'PATCH', `${T}/meta`, { status: 'lobby', match: 2 }), 'refused');
  await expect('the host ends the match properly (back to the lobby, match 2)', call(host, 'PATCH', `${T}/meta`, { status: 'lobby', idleLimit: LOBBY_IDLE, match: 2 }), 'allowed');

  // Back in the lobby: marks from match 1 no longer count
  await expect('the member concedes in the lobby', call(member, 'PUT', `${T}/members/${member.uid}/conceded`, 2), 'refused');
  await expect('the member removes the old concession', call(member, 'DELETE', `${T}/members/${member.uid}/conceded`), 'allowed');
  await expect('the member is ready for the old match (1)', call(member, 'PUT', `${T}/members/${member.uid}/ready`, 1), 'refused');
  await expect('the member is ready for the new match (2)', call(member, 'PUT', `${T}/members/${member.uid}/ready`, 2), 'allowed');
  // Sleeves (rules batch 5, 2026-12-08, docs/rules-batch5-plan.md): a WebP or JPEG picture as text, set only in the lobby. The OLD rules refused every write to look/.
  const look = `${T}/look/${member.uid}`;
  const picture = (type, length) => { const head = `data:image/${type};base64,`; return head + 'A'.repeat(length - head.length); };
  await expect('a member sets a WebP sleeve in the lobby (batch 5)', call(member, 'PUT', `${look}/sl`, picture('webp', 4000)), 'allowed');
  await expect('a JPEG sleeve of exactly 60,000 characters is allowed (batch 5)', call(member, 'PUT', `${look}/sl`, picture('jpeg', 60000)), 'allowed');
  await expect('a sleeve of 60,001 characters is refused', call(member, 'PUT', `${look}/sl`, picture('webp', 60001)), 'refused');
  await expect('a PNG sleeve is refused (WebP or JPEG only)', call(member, 'PUT', `${look}/sl`, picture('png', 4000)), 'refused');
  await expect('a sleeve that is not base64 is refused', call(member, 'PUT', `${look}/sl`, 'data:image/webp;base64,AA"A'), 'refused');
  await expect("the host cannot set another player's sleeve", call(host, 'PUT', `${look}/sl`, picture('webp', 4000)), 'refused');
  await expect('a member reads the pictures of the table (batch 5)', call(host, 'GET', `${T}/look`), 'allowed');
  await expect('a stranger cannot read the pictures of the table', call(stranger, 'GET', `${T}/look`), 'refused');

  // Deck fields (added 2026-10-30): commander, bracket and bracketGuess on your own member entry, and a change to any of them
  // must take your ready mark back. The OLD rules refuse every "allowed" write below (the entry took no other fields), so these
  // pass only once the new file is published. The member is ready for match 2 right now.
  const mine = `${T}/members/${member.uid}`;
  await expect('a commander written while ready (the change must clear ready too) is refused', call(member, 'PUT', `${mine}/commander`, 'Krenko, Mob Boss'), 'refused');
  await expect('a bracket written while ready is refused', call(member, 'PUT', `${mine}/bracket`, 3), 'refused');
  await expect('a commander written together with clearing ready is allowed', update(member, { [`${mine}/commander`]: 'Krenko, Mob Boss', [`${mine}/ready`]: null }), 'allowed');
  await expect('the member is ready again for match 2, with a deck set', call(member, 'PUT', `${mine}/ready`, 2), 'allowed');
  await expect('writing the same commander again while ready is allowed (nothing changed)', call(member, 'PUT', `${mine}/commander`, 'Krenko, Mob Boss'), 'allowed');
  await expect('changing the commander while ready is refused', call(member, 'PUT', `${mine}/commander`, 'Someone else'), 'refused');
  await expect('removing the commander while ready is refused', call(member, 'DELETE', `${mine}/commander`), 'refused');
  await expect('changing the commander and clearing ready in one write is allowed', update(member, { [`${mine}/commander`]: 'Thrasios, Triton Hero & Tymna the Weaver', [`${mine}/ready`]: null }), 'allowed');
  // Not ready any more: the shape of each field. 220 is the limit (UTF-16 units, as the page counts them).
  await expect('a commander of exactly 220 characters is allowed', call(member, 'PUT', `${mine}/commander`, 'x'.repeat(220)), 'allowed');
  await expect('a commander of 221 characters is refused', call(member, 'PUT', `${mine}/commander`, 'x'.repeat(221)), 'refused');
  await expect('a commander of 110 emoji (220 UTF-16 units) is allowed', call(member, 'PUT', `${mine}/commander`, '\u{1F409}'.repeat(110)), 'allowed');
  await expect('a commander of 111 emoji (222 UTF-16 units) is refused', call(member, 'PUT', `${mine}/commander`, '\u{1F409}'.repeat(111)), 'refused');
  await expect('an empty commander is refused', call(member, 'PUT', `${mine}/commander`, ''), 'refused');
  await expect('a commander that is a number is refused', call(member, 'PUT', `${mine}/commander`, 5), 'refused');
  await expect('a bracket of 3 is allowed', call(member, 'PUT', `${mine}/bracket`, 3), 'allowed');
  for (const [label, value] of [['0', 0], ['6', 6], ['2.5', 2.5], ['"3" as text', '3'], ['true', true]]) {
    await expect(`a bracket of ${label} is refused`, call(member, 'PUT', `${mine}/bracket`, value), 'refused');
  }
  await expect('a bracket guess of true next to a bracket is allowed', call(member, 'PUT', `${mine}/bracketGuess`, true), 'allowed');
  await expect('a bracket guess of false is refused', call(member, 'PUT', `${mine}/bracketGuess`, false), 'refused');
  await expect('deleting the bracket while a guess stays is refused', call(member, 'DELETE', `${mine}/bracket`), 'refused');
  await expect('deleting the bracket and the guess together is allowed', update(member, { [`${mine}/bracket`]: null, [`${mine}/bracketGuess`]: null }), 'allowed');
  await expect('a bracket guess with no bracket is refused', call(member, 'PUT', `${mine}/bracketGuess`, true), 'refused');
  await expect('another member cannot write my commander', call(host, 'PUT', `${mine}/commander`, 'Someone else'), 'refused');
  await expect('a stranger cannot write my commander', call(stranger, 'PUT', `${mine}/commander`, 'Someone else'), 'refused');
  await expect('a field the entry does not have is refused', call(member, 'PUT', `${mine}/deckName`, 'My deck'), 'refused');
  await expect('the host starts the next match (the number stays 2)', call(host, 'PATCH', `${T}/meta`, { status: 'playing', idleLimit: PLAYING_IDLE }), 'allowed');
  await expect('the member concedes for match 2', call(member, 'PUT', `${T}/members/${member.uid}/conceded`, 2), 'allowed');

  // Shape and size limits on a player's game (added 2026-11-06, docs/rules-batch-plan.md). The OLD rules accepted every one of the
  // refused writes below, so these pass only once the new file has been published. The table is playing at match 2 here.
  const pub = `${T}/public/${member.uid}`;
  const prv = `${T}/private/${member.uid}`;
  const card = { u: 'c1', i: '00000000-0000-4000-8000-000000000001', n: 'Island' };
  await expect('a good card list is saved to the public branch', call(member, 'PUT', `${pub}/battlefield`, [card]), 'allowed');
  await expect('a good card list is saved to the private branch', call(member, 'PUT', `${prv}/hand`, [card]), 'allowed');
  await expect('a card with an empty name is refused', call(member, 'PUT', `${pub}/battlefield`, [{ ...card, n: '' }]), 'refused');
  await expect('a card with an id that is not a Scryfall id is refused', call(member, 'PUT', `${prv}/hand`, [{ ...card, i: 'x' }]), 'refused');
  await expect('a phased-out card (ph: 1) is allowed (batch 7, log entry 522)', call(member, 'PUT', `${pub}/battlefield`, [{ ...card, ph: 1 }]), 'allowed');
  await expect('ph other than 1 is refused', call(member, 'PUT', `${pub}/battlefield`, [{ ...card, ph: 2 }]), 'refused');
  await expect('a card with named counters (flying, stun) is allowed (2026-11-29)', call(member, 'PUT', `${pub}/battlefield`, [{ ...card, ct: { flying: 1, stun: 2 } }]), 'allowed');
  await expect('a counter name with capitals and a space is refused', call(member, 'PUT', `${pub}/battlefield`, [{ ...card, ct: { 'Big One': 1 } }]), 'refused');
  await expect('a face-down card played as a Morph (fk) is allowed (2026-12-04)', call(member, 'PUT', `${pub}/battlefield`, [{ ...card, f: 1, fk: 'morph' }]), 'allowed');
  await expect('a Morph kind on a card that is not face down is refused', call(member, 'PUT', `${pub}/battlefield`, [{ ...card, fk: 'morph' }]), 'refused');
  await expect('a tag on a graveyard card is allowed', call(member, 'PUT', `${pub}/graveyard`, [{ ...card, nt: 'Exiled by Banisher Priest' }]), 'allowed');
  await expect('a card with an unknown field is refused', call(member, 'PUT', `${pub}/battlefield/0`, { ...card, zz: 1 }), 'refused');
  await expect('a 251st card position is refused', call(member, 'PUT', `${pub}/battlefield/250`, card), 'refused');
  await expect('the 250th card position is allowed', call(member, 'PUT', `${pub}/battlefield/249`, card), 'allowed');
  await expect('a list written as plain text is refused', call(member, 'PUT', `${pub}/exile`, 'a very long text'), 'refused');
  await expect('a hand under the public branch is refused', call(member, 'PUT', `${pub}/hand`, [card]), 'refused');
  await expect('a battlefield under the private branch is refused', call(member, 'PUT', `${prv}/battlefield`, [card]), 'refused');
  await expect('a life total with a fraction is refused', call(member, 'PUT', `${pub}/life`, 1.5), 'refused');
  await expect('a life total of 40 is allowed', call(member, 'PUT', `${pub}/life`, 40), 'allowed');
  // The third rules batch (2026-12-02): life up to 9e15, any player changes another's life in any view, and asking to see a library or hand. The OLD rules refuse the
  // ones marked allowed here, so these pass only once the new file is published.
  await expect('a life total of 9e15 is allowed (batch 3)', call(member, 'PUT', `${pub}/life`, 9000000000000000), 'allowed');
  await expect('a life total past 9e15 is refused', call(member, 'PUT', `${pub}/life`, 9000000000000002), 'refused');
  await expect('the host drains the other player in Grid view: their life changes (batch 3)', call(host, 'PUT', `${pub}/life`, 38), 'allowed');
  const askPath = `${T}/ask/${host.uid}/${member.uid}`;
  await expect("a player asks to see the host's library (batch 3)", call(member, 'PUT', askPath, { z: 'library', m: 2, k: 1 }), 'allowed');
  await expect('the host reads the requests made to them (batch 3)', call(host, 'GET', `${T}/ask/${host.uid}`), 'allowed');
  const shownPath = `${T}/shown/${member.uid}/${host.uid}`;
  await expect('the host shows it (batch 3)', call(host, 'PUT', shownPath, { z: 'library', m: 2, k: 1, cards: [{ n: 'Island' }] }), 'allowed');
  await expect('the asker reads what was shown to them (batch 3)', call(member, 'GET', `${T}/shown/${member.uid}`), 'allowed');
  await expect('the host cannot read what is shown to the other player', call(host, 'GET', `${T}/shown/${member.uid}`), 'refused');
  await expect('the asker closes it (batch 3)', call(member, 'DELETE', shownPath), 'allowed');
  await expect('a match number that is not the table\'s (1, the table is at 2) is refused', call(member, 'PUT', `${pub}/match`, 1), 'refused');
  await expect('the table\'s match number (2) is allowed', call(member, 'PUT', `${pub}/match`, 2), 'allowed');
  await expect('a pass record for turn 2 is allowed', call(member, 'PUT', `${pub}/pass`, { n: 2, to: '1' }), 'allowed');
  await expect('a pass record for turn 1 is refused', call(member, 'PUT', `${pub}/pass`, { n: 1, to: '1' }), 'refused');
  // The time of a pass (2026-11-20): the database clock, so every page shows the same turn time. The OLD rules refused the key, so these pass only once the new file is published.
  await expect('a pass record with the server time is allowed', call(member, 'PUT', `${pub}/pass`, { n: 2, to: '1', at: { '.sv': 'timestamp' } }), 'allowed');
  await expect('a pass record with a past time is allowed', call(member, 'PUT', `${pub}/pass`, { n: 2, to: '1', at: 1700000000000 }), 'allowed');
  await expect('a pass record with a time in the future is refused', call(member, 'PUT', `${pub}/pass`, { n: 2, to: '1', at: 9e15 }), 'refused');
  await expect('a pass record with a time that is not a number is refused', call(member, 'PUT', `${pub}/pass`, { n: 2, to: '1', at: 'now' }), 'refused');
  // Emblems (2026-11-20): a card with a type line and a count (em), in the command zone. The OLD rules refused the key, so these pass only once the new file is published.
  const emblemCard = { u: 'c1', i: '00000000-0000-4000-8000-000000000001', n: 'Elspeth Emblem', em: 2, tt: 'Emblem - Elspeth' };
  await expect('an emblem card with its type line and a count is allowed in the command zone', call(member, 'PUT', `${pub}/command/0`, emblemCard), 'allowed');
  await expect('an emblem with 100 of them is refused', call(member, 'PUT', `${pub}/command/0`, { ...emblemCard, em: 100 }), 'refused');
  await expect('the step of the turn (turn 3, Combat) is allowed', call(member, 'PUT', `${pub}/phase`, { n: 3, s: 4 }), 'allowed');
  await expect('a step 7 is refused', call(member, 'PUT', `${pub}/phase`, { n: 3, s: 7 }), 'refused');
  await expect('an emblem that is also a token is refused', call(member, 'PUT', `${pub}/command/0`, { ...emblemCard, tok: 1 }), 'refused');
  await expect('an emblem whose type line is not Emblem is refused', call(member, 'PUT', `${pub}/command/0`, { ...emblemCard, tt: 'Token Creature' }), 'refused');
  // The table's bracket limit (2026-11-20): the host sets 1 to 5, or none for Any.
  await expect('the host sets a bracket limit of 3', call(host, 'PUT', `${T}/meta/bracketLimit`, 3), 'allowed');
  await expect('a bracket limit of 6 is refused', call(host, 'PUT', `${T}/meta/bracketLimit`, 6), 'refused');
  await expect('a member who is not the host cannot set a bracket limit', call(member, 'PUT', `${T}/meta/bracketLimit`, 2), 'refused');
  await expect('the host takes the limit away (Any)', call(host, 'DELETE', `${T}/meta/bracketLimit`), 'allowed');
  // a player's color (2026-11-25) and the step of the turn (2026-11-25): new in the rules
  await expect('a member picks the color Azure', call(member, 'PUT', `${T}/members/${member.uid}/color`, 'azure'), 'allowed');
  await expect('a color that is not one of the ten is refused', call(member, 'PUT', `${T}/members/${member.uid}/color`, 'red'), 'refused');
  await expect('the host picks Sidebar view', call(host, 'PUT', `${T}/meta/view`, 'sidebar'), 'allowed');
  await expect('a view other than grid or sidebar is refused', call(host, 'PUT', `${T}/meta/view`, 'tiles'), 'refused');
  await expect('a member who is not the host cannot pick the view', call(member, 'PUT', `${T}/meta/view`, 'grid'), 'refused');
  await expect('an unknown key in the public branch is refused', call(member, 'PUT', `${pub}/foo`, 1), 'refused');
  // A ping (added 2026-11-06, shared/ping.mjs): { k, card } on the player's own public branch. The OLD rules refused the key, so these pass only once the new file is published.
  await expect('a ping (a number and a card) is allowed', call(member, 'PUT', `${pub}/ping`, { k: 1800000000, card }), 'allowed');
  await expect('a ping with the number 0 is refused', call(member, 'PUT', `${pub}/ping`, { k: 0, card }), 'refused');
  await expect('a ping with a card that has an empty name is refused', call(member, 'PUT', `${pub}/ping`, { k: 5, card: { ...card, n: '' } }), 'refused');
  await expect('a ping with no card is refused', call(member, 'PUT', `${pub}/ping`, { k: 5 }), 'refused');
  await expect('a ping with an extra key is refused', call(member, 'PUT', `${pub}/ping`, { k: 5, card, extra: 1 }), 'refused');
  await expect('a ping written by another player on my branch is refused', call(host, 'PUT', `${pub}/ping`, { k: 5, card }), 'refused');
  await expect('a ping can be deleted', call(member, 'DELETE', `${pub}/ping`), 'allowed');
  // Rules batch 5 (2026-12-08, docs/rules-batch5-plan.md): until end of turn, quick chat, priority, combat lanes, sleeves and playmats. The OLD rules refused every write
  // marked allowed here (unknown keys, and no rules at all for fx/ and look/), so these pass only once the new file is published. The table is playing at match 2.
  await expect('a battlefield card with an effect until end of turn is allowed (batch 5)', call(member, 'PUT', `${pub}/battlefield`, [{ ...card, eo: { n: 2, p: 3, t: 3, k: { k0: 'flying' }, x: "Can't block" } }]), 'allowed');
  await expect('an effect with no change in it is refused', call(member, 'PUT', `${pub}/battlefield`, [{ ...card, eo: { n: 2 } }]), 'refused');
  await expect('an effect note of 41 characters is refused', call(member, 'PUT', `${pub}/battlefield`, [{ ...card, eo: { n: 2, x: 'x'.repeat(41) } }]), 'refused');
  const fxPath = `${T}/fx/${member.uid}/${host.uid}/c1`;
  await expect("the host sends +2/+0 until end of turn to the member's card (batch 5)", call(host, 'PUT', fxPath, { eo: { n: 2, p: 2 }, m: 2 }), 'allowed');
  await expect('the host sends only the turn number, which ends the effect (batch 5)', call(host, 'PUT', fxPath, { eo: { n: 2 }, m: 2 }), 'allowed');
  await expect('a player cannot send an effect to their own card through fx', call(member, 'PUT', `${T}/fx/${member.uid}/${member.uid}/c1`, { eo: { n: 2, p: 2 }, m: 2 }), 'refused');
  await expect('the sender cannot read what was sent to the member', call(host, 'GET', `${T}/fx/${member.uid}`), 'refused');
  await expect('the member reads the effects sent to them (batch 5)', call(member, 'GET', `${T}/fx/${member.uid}`), 'allowed');
  await expect('the member deletes the effect once it is on the card (batch 5)', call(member, 'DELETE', fxPath), 'allowed');
  await expect('attackers this turn (a player, and a planeswalker) are allowed (batch 5)', call(member, 'PUT', `${pub}/atk`, { n: 2, a: { c1: host.uid, c2: `${host.uid}:c7` } }), 'allowed');
  await expect('an attacker that is not a card id is refused', call(member, 'PUT', `${pub}/atk`, { n: 2, a: { x1: host.uid } }), 'refused');
  await expect('attacks with an extra key are refused', call(member, 'PUT', `${pub}/atk`, { n: 2, a: { c1: host.uid }, z: 1 }), 'refused');
  await expect("the host cannot write the member's attacks", call(host, 'PUT', `${pub}/atk`, { n: 2, a: { c1: host.uid } }), 'refused');
  await expect('a quick chat preset with the server time is allowed (batch 5)', call(member, 'PUT', `${pub}/say`, { i: 'gg', at: SERVER_TIME }), 'allowed');
  await expect('a quick chat with a time from the page is refused', call(member, 'PUT', `${pub}/say`, { i: 'gg', at: 1700000000000 }), 'refused');
  await expect('a quick chat that is free text is refused', call(member, 'PUT', `${pub}/say`, { i: 'Hello there!', at: SERVER_TIME }), 'refused');
  await expect('a pass on stack item s3 is allowed (batch 5)', call(member, 'PUT', `${pub}/pr`, { s: 's3', r: 'p' }), 'allowed');
  await expect('a priority answer other than pass or hold is refused', call(member, 'PUT', `${pub}/pr`, { s: 's3', r: 'x' }), 'refused');
  await expect('a playmat during the match is allowed (batch 5)', call(member, 'PUT', `${look}/mat`, picture('webp', 200000)), 'allowed');
  await expect('a playmat of 280,001 characters is refused', call(member, 'PUT', `${look}/mat`, picture('webp', 280001)), 'refused');
  await expect('changing the sleeve during the match is refused (lobby only)', call(member, 'PUT', `${look}/sl`, picture('webp', 3000)), 'refused');
  // Rules batch 6 (2026-12-09, log entry 485): a player's dungeon, dungeons completed and Ring-bearer. The OLD rules refused every write to tr.
  await expect('a dungeon room, dungeons completed and a Ring-bearer are allowed (batch 6)', call(member, 'PUT', `${pub}/tr`, { dg: 'under:3', dgc: 2, rb: 'c12' }), 'allowed');
  await expect('a dungeon this site does not know is refused', call(member, 'PUT', `${pub}/tr`, { dg: 'moria:1' }), 'refused');
  await expect("the host cannot write the member's dungeon", call(host, 'PUT', `${pub}/tr`, { dg: 'lmp:1' }), 'refused');
  await expect('the member cannot delete their own last-seen time', call(member, 'DELETE', `${T}/presence/${member.uid}/lastSeen`), 'refused');

  // Coming back to your own seat mid-match, and the host freeing a seat nobody sits in (added 2026-10-28). The OLD
  // rules refused both of these, so these checks pass only once the new file has been published.
  await expect('a member drops out of the match (their entry goes, their seat stays held)', call(member, 'DELETE', `${T}/members/${member.uid}`), 'allowed');
  await expect('a stranger adds an entry for the seat held for the member', update(stranger, { [`${T}/members/${stranger.uid}`]: { name: 'S', seat: '2' } }), 'refused');
  await expect('the member comes back to their own seat mid-match', call(member, 'PUT', `${T}/members/${member.uid}`, { name: 'Member', seat: '2' }), 'allowed');
  await expect('the member drops out again', call(member, 'DELETE', `${T}/members/${member.uid}`), 'allowed');
  await expect('the host cannot free the held seat during the match', call(host, 'DELETE', `${T}/seats/2`), 'refused');
  await expect('the host ends the match (back to the lobby, match 3)', call(host, 'PATCH', `${T}/meta`, { status: 'lobby', idleLimit: LOBBY_IDLE, match: 3 }), 'allowed');
  await expect('a stranger frees the empty seat', call(stranger, 'DELETE', `${T}/seats/2`), 'refused');
  await expect('the host frees the seat nobody sits in', call(host, 'DELETE', `${T}/seats/2`), 'allowed');
  await expect('the member joins the lobby again and takes seat 2', update(member, { [`${T}/members/${member.uid}`]: { name: 'Member', seat: '2' }, [`${T}/seats/2`]: member.uid }), 'allowed');

  // Host handover (added 2026-10-28). The OLD rules refused all of these: the host was fixed for the life of the table.
  await expect('a member who is not the host makes themselves host', call(member, 'PUT', `${T}/meta/host`, member.uid), 'refused');
  await expect('the host hands the table to someone who is not at it', call(host, 'PUT', `${T}/meta/host`, stranger.uid), 'refused');
  await expect('the host hands the table to a member and clears their own host slot', update(host, { [`${T}/meta/host`]: member.uid, [`hosts/${host.uid}`]: null }), 'allowed');
  await expect('the former host can no longer start a match', call(host, 'PATCH', `${T}/meta`, { status: 'playing', idleLimit: PLAYING_IDLE }), 'refused');
  await expect('the new host claims their own host slot', call(member, 'PUT', `hosts/${member.uid}`, code), 'allowed');
  await expect('the former host cannot claim the host slot back', call(host, 'PUT', `hosts/${host.uid}`, code), 'refused');
  await expect('the new host hands the table back and clears their slot', update(member, { [`${T}/meta/host`]: host.uid, [`hosts/${member.uid}`]: null }), 'allowed');
  await expect('the original host claims their host slot again', call(host, 'PUT', `hosts/${host.uid}`, code), 'allowed');

  // The last player standing may end the table
  await expect('a member ends the table while the host is still in it', call(member, 'DELETE', T), 'refused');
  await expect('the host leaves (deletes their member entry)', call(host, 'DELETE', `${T}/members/${host.uid}`), 'allowed');
  await expect('the last member remaining ends the table', call(member, 'DELETE', T), 'allowed');
  const gone = await call(member, 'GET', `${T}/meta`);
  checks++;
  if (!(gone.status === 401 || gone.json === null)) { failures.push('the table is gone after the last member ended it'); console.log('DIFFERENT  the table is gone after the last member ended it'); }

  // Tidy the host slot (the table is gone, the slot is the host's own)
  await expect('the host clears their own host slot', call(host, 'DELETE', `hosts/${host.uid}`), 'allowed');
} catch (error) {
  if (error.message !== 'stop') { failures.push('the check script itself ran without an error: ' + error.message); console.log('DIFFERENT  the check script itself ran without an error:', error.message); exitCode = 1; }
} finally {
  try { await call(accounts[0] ?? { token: '' }, 'DELETE', `tables/${code}`); } catch {}
  for (const account of accounts) await deleteAccount(account.token);
}

if (exitCode === 2) { console.log('RESULT: the rules are locked, so nothing could be compared.'); process.exit(2); }
if (failures.length) { console.log(`\n${checks - failures.length} of ${checks} matched. RESULT: DIFFERENT from the rules file: ${failures.join('; ')}\nThe published rules may be out of date: paste backend/database.rules.json into the console again.`); process.exit(1); }
console.log(`All ${checks} live rule checks matched the rules file.`);
