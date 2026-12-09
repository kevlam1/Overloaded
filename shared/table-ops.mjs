// What the page does with a table: find your table, create one, join one, rejoin, watch the players.
// The database functions are PASSED IN (`sdk`), so this file imports no Firebase code. That keeps the logic in one place
// for the page and for the tests that run it against the local emulator, and means changing the database service
// means rewriting only the wiring in frontend/src/db.js.
//
// What the rules (backend/database.rules.json) allow shapes the code here:
// - a table is created in ONE write: meta, the first heartbeat, your member entry, seat 1 and your host slot;
// - joining is one write that takes a free seat and creates your member entry (a taken seat refuses the whole write);
// - a person who is not at the table cannot read it, so joining tries seats one at a time;
// - a host holds one table at a time: making a new one deletes the old one in the same write.
// No browser-only or server-only code here, so Node tests can load it.
import { FIRST_CHOICES, pickOpener } from './first-player.mjs';
import { MULLIGAN_IDS, readMulligan } from './mulligan-kinds.mjs';
import { isColorId, takenColors } from './player-colors.mjs';
import { makeTableCode, isValidCode } from './table-code.mjs';
import { cleanPlayerName } from './player-name.mjs';
import { isPermissionDenied } from './permission-error.mjs';
import { limitsAt } from './table-limits.mjs';
import { makeTabId, summarize, hostIsGone } from './presence.mjs';
import { readFormat, DEFAULT_FORMAT } from './formats.mjs';
import { packEffect } from './end-of-turn.mjs';
import { goodPicture, lookWrites } from './look.mjs';
import { cleanDeckFields, deckFieldsChanged, deckArtChanged } from './deck-fields.mjs';

export const LOBBY_IDLE_MS = 30 * 60 * 1000; // must equal the lobby idle limit in the rules
export const PLAYING_IDLE_MS = 60 * 60 * 1000; // must equal the playing idle limit in the rules
export const DEFAULT_VIEW = 'shared'; // the view of a new table (Kevin, 2026-12-03)
export const SEAT_COUNTS = [2, 3, 4];
export const MAX_SEATS = 4;
const CREATE_ATTEMPTS = 5;

// gone: true when the table had expired and this join's clean-up deleted it. false otherwise: the table is full or has started, or there never was a table at that
// code (the database refuses deleting a code with no table, so the page cannot tell a wrong code from a full table).
export class TableUnavailableError extends Error {
  constructor({ gone = false } = {}) {
    super(gone ? 'That table has closed.' : 'That table is full, has started, or does not exist.');
    this.name = 'TableUnavailableError';
    this.gone = gone;
  }
}

// The page's own "no" (as opposed to the database's): who may do this, and when, in words a player can read.
export class FlowRefusedError extends Error {
  constructor(message) {
    super(message);
    this.name = 'FlowRefusedError';
  }
}

// sdk:    { ref, get, update, onValue, serverTimestamp } from the database library (plus onDisconnect, only for presence)
// db:     the database to use
// getUid: () => Promise<string>, the signed-in person's id
// makeCode: replaceable in tests
export function createTableOps({ sdk, db, getUid, makeCode = makeTableCode }) {
  const { ref, get, update, onValue, serverTimestamp } = sdk;

  // The database's clock right now: this computer's clock plus the offset the database reports. The limits are judged
  // on the database's time. Falls back to this computer's clock if the offset cannot be read.
  const serverNow = () => new Promise((resolve) => {
    let stop = null; let settled = false;
    const finish = (offset) => { if (settled) return; settled = true; if (stop) stop(); resolve(Date.now() + (typeof offset === 'number' ? offset : 0)); };
    stop = onValue(ref(db, '.info/serverTimeOffset'), (snapshot) => finish(snapshot.val()), () => finish(0));
    if (settled) stop(); // finish ran before `stop` existed
  });

  // The host's current table, if it still exists: { code, players, expired }. A host holds one table at a time.
  async function findMyTable() {
    const uid = await getUid();
    const code = (await get(ref(db, `hosts/${uid}`))).val();
    if (!code) return null;
    try {
      // Read the parts a member may read. Reading the whole table at once is refused for everyone on purpose (it
      // would include other players' private cards), so asking for it here always failed and no one was ever
      // warned before their old table was closed (found by the spike on 2026-10-28).
      const [meta, members, lastActive, now] = await Promise.all([
        get(ref(db, `tables/${code}/meta`)),
        get(ref(db, `tables/${code}/members`)),
        get(ref(db, `tables/${code}/activity/lastActive`)).then((snapshot) => snapshot.val(), () => null), // unreadable: treat as unknown
        serverNow(),
      ]);
      // The host slot can outlive its table (the table closed or was deleted). Then there is nothing to warn about.
      if (!meta.exists()) return null;
      const info = meta.val();
      // The slot can also name a table someone else took over from us (the host left for good, or was gone for 5
      // minutes). It is not our table, so there is nothing to warn about and nothing to close; clear the stale slot so
      // it cannot block making a new table.
      if (info.host !== uid) {
        await update(ref(db), { [`hosts/${uid}`]: null }).catch(() => {});
        return null;
      }
      // A table past its idle or 8-hour limit is already closed to its players and is replaced without a warning
      // (decided 2026-10-27). If anything needed to judge that is missing, assume it is still open: asking once too
      // often is better than silently closing a live table.
      const expired = typeof lastActive === 'number' && typeof info.createdAt === 'number' && typeof info.idleLimit === 'number'
        && limitsAt(now, { createdAt: info.createdAt, lastActive, idleLimit: info.idleLimit }).closed;
      return { code, players: Object.keys(members.val() ?? {}).length, expired };
    } catch (error) {
      if (isPermissionDenied(error)) return null; // not readable: the table is gone or is not ours any more
      throw error;
    }
  }

  // Creates a table and takes seat 1. If the host already holds a table, it is deleted in the same write.
  // The page should warn first (findMyTable); this function does what it is told.
  // Deletes the table at this code IF IT HAS EXPIRED, so dead tables do not pile up in the database (nothing runs on a timer, so whoever finds one cleans it). The rules
  // accept a delete from a stranger only for a table past its idle or 8-hour limit and refuse it for a live one, so this is safe to try on any code. It is best effort:
  // any failure is ignored. It is NOT used on a table you belong to: the rules let a host (or the last player standing) delete their table even while it is alive, so a page
  // that wrongly believed its own table had closed could destroy a live one. A code that is your own host slot is skipped for the same reason.
  // Returns true when the delete went through, which the rules allow only for a table that has expired.
  async function closeIfExpired(code) {
    if (!isValidCode(code)) return false;
    try {
      const uid = await getUid();
      if ((await get(ref(db, `hosts/${uid}`))).val() === code) return false; // your own table
      await update(ref(db), { [`tables/${code}`]: null });
      return true;
    } catch { return false; /* best effort: a live table refuses the delete, and nothing here needs to succeed */ }
  }

  // A new table starts in the Shared view (Kevin, 2026-12-03: "we are now pushing Shared view as the default"); a table with no view stored (made before) is Grid.
  async function createTable({ name, seats = 4, format = DEFAULT_FORMAT }) {
    const playerName = cleanPlayerName(name);
    if (!SEAT_COUNTS.includes(seats)) throw new Error('A table has 2, 3 or 4 seats.');
    readFormat(format); // Commander or Standard; refused before any request
    const uid = await getUid();
    let oldCode = (await get(ref(db, `hosts/${uid}`))).val();
    if (oldCode) {
      // A slot naming a table that someone else now hosts is stale (the table was handed over or taken over). We cannot
      // delete that table, and the rules refuse a new slot while the old one names a live table, so clear it first.
      // If we cannot read the table at all we cannot tell, and the ways below handle that as before.
      const host = await get(ref(db, `tables/${oldCode}/meta/host`)).then((snapshot) => snapshot.val(), () => undefined);
      if (typeof host === 'string' && host !== uid) {
        await update(ref(db), { [`hosts/${uid}`]: null });
        oldCode = null;
      }
    }

    let slotChecked = false; // the check of a stale host slot below is made once
    for (let attempt = 0; attempt < CREATE_ATTEMPTS; attempt++) {
      const code = makeCode();
      const table = `tables/${code}`;
      const writes = {
        [`${table}/meta`]: { host: uid, createdAt: serverTimestamp(), seats, format, status: 'lobby', idleLimit: LOBBY_IDLE_MS, match: 1, view: DEFAULT_VIEW },
        [`${table}/activity/lastActive`]: serverTimestamp(),
        [`${table}/members/${uid}`]: { name: playerName, seat: '1' },
        [`${table}/seats/1`]: uid,
        [`hosts/${uid}`]: code,
      };
      // With an old slot there are two writes to try. First one that also deletes the old table. If the old table is
      // already gone (it expired and was cleaned up) the rules refuse that delete, but accept the same write without
      // it, so try that second (found by the table logic test on 2026-10-28: a stale slot made every attempt fail).
      const variants = oldCode ? [{ ...writes, [`tables/${oldCode}`]: null }, writes] : [writes];
      // Two passes: if every way is refused the code is in use. If the table that holds it has EXPIRED it is dead data: it is deleted and the code is used (Kevin's idea,
      // 2026-11-06). A live table refuses the delete, so the second pass fails the same way and the next attempt tries a new code.
      for (let pass = 0; pass < 2; pass++) {
        for (const variant of variants) {
          try {
            await update(ref(db), variant);
            return { code, uid, seat: '1', replaced: oldCode || null };
          } catch (error) {
            // A refused write is a code already in use or an old table that is gone; try the next way, then a new code.
            if (!isPermissionDenied(error)) throw error;
          }
        }
        if (pass === 0) await closeIfExpired(code);
      }
      // Every way failed. Besides a code that is in use there is one more cause: the host slot names a table that someone ELSE owns now (a dead table's code was reused,
      // see closeIfExpired), which the rules will not let this person replace. A host can always read their own table, so if the slot's table cannot be read it is not
      // theirs: clear the slot and try this code once more. (Not done when the table can be read and is theirs: that slot is right and the failure was the code.)
      if (oldCode && !slotChecked) {
        slotChecked = true;
        const ownsIt = await get(ref(db, `tables/${oldCode}/meta/host`)).then((snapshot) => snapshot.val() === uid, (error) => { if (isPermissionDenied(error)) return false; throw error; });
        if (!ownsIt) {
          await update(ref(db), { [`hosts/${uid}`]: null });
          oldCode = null;
          try {
            await update(ref(db), writes);
            return { code, uid, seat: '1', replaced: null };
          } catch (error) {
            if (!isPermissionDenied(error)) throw error;
          }
        }
      }
    }
    throw new Error('Could not create a table. Please try again in a moment.');
  }

  // Already at this table (for example after a refresh)? Returns { code, uid, seat } or null.
  async function rejoinTable(code) {
    if (!isValidCode(code)) return null;
    const uid = await getUid();
    try {
      const mine = (await get(ref(db, `tables/${code}/members/${uid}`))).val();
      return mine ? { code, uid, seat: mine.seat } : null;
    } catch (error) {
      if (isPermissionDenied(error)) return null; // not a member (or the table is gone)
      throw error;
    }
  }

  // Joins a table by code: takes the first free seat. Returns { code, uid, seat, rejoined }.
  // seat (optional): take only that seat (the host's test bots each hold the seat they were added to); with none, the first free one.
  async function joinTable({ code, name, seat: onlySeat }) {
    if (!isValidCode(code)) throw new Error('That does not look like a table code.');
    const playerName = cleanPlayerName(name);
    const existing = await rejoinTable(code);
    if (existing) return { ...existing, rejoined: true };
    const uid = await getUid();
    for (let n = 1; n <= MAX_SEATS; n++) {
      const seat = String(n);
      if (onlySeat !== undefined && String(onlySeat) !== seat) continue;
      try {
        await update(ref(db), {
          [`tables/${code}/members/${uid}`]: { name: playerName, seat },
          [`tables/${code}/seats/${seat}`]: uid,
        });
        return { code, uid, seat, rejoined: false };
      } catch (error) {
        if (!isPermissionDenied(error)) throw error; // that seat is taken (or the join is not allowed): try the next
      }
    }
    // No free seat to take. Maybe this is a player coming back to the seat they still hold: someone who left or
    // crashed mid-match keeps their seat reserved. The rules accept a member entry only for a seat the person holds.
    for (let n = 1; n <= MAX_SEATS; n++) {
      const seat = String(n);
      if (onlySeat !== undefined && String(onlySeat) !== seat) continue;
      try {
        await update(ref(db), { [`tables/${code}/members/${uid}`]: { name: playerName, seat } });
        return { code, uid, seat, rejoined: true };
      } catch (error) {
        if (!isPermissionDenied(error)) throw error;
      }
    }
    const gone = await closeIfExpired(code); // a stranger opening an old link to a table that has expired deletes it (a live table, full or started, refuses the delete)
    throw new TableUnavailableError({ gone });
  }

  // Calls onChange with the table's members ({ uid: { name, seat } }) now and whenever they change.
  // onChange(null, error) if the list can no longer be read. Returns a function that stops watching.
  function watchMembers(code, onChange) {
    return onValue(
      ref(db, `tables/${code}/members`),
      (snapshot) => onChange(snapshot.val() ?? {}),
      (error) => onChange(null, error),
    );
  }

  // ---- The rest of the lobby flow: ready, start, concede, end the match, leave, end the table. ----
  // Each of these checks the flow's own rules first (who may do it, and when) and refuses in plain words before any
  // write; the database rules stay the real lock. Where the rules are looser than the flow (for example they let a host
  // start with nobody ready), the page enforces the stricter flow, and docs/game-flow.md says so.

  // What a member of this table needs to know before acting: their entry, the table's meta, and everyone's entries.
  // Returns null for each piece that cannot be read (not a member, or the table is gone).
  async function look(code) {
    const uid = await getUid();
    const read = async (path) => {
      try { return (await get(ref(db, `tables/${code}/${path}`))).val(); } catch (error) {
        if (isPermissionDenied(error)) return null;
        throw error;
      }
    };
    const [meta, members] = await Promise.all([read('meta'), read('members')]);
    return { uid, meta, members: members ?? {}, mine: members?.[uid] ?? null };
  }
  const refuse = (message) => { throw new FlowRefusedError(message); };

  // Marks you ready for the current match. Only while the table is in the lobby.
  async function setReady(code) {
    const { uid, meta, mine } = await look(code);
    if (!meta || !mine) refuse('You are not at that table.');
    if (meta.status !== 'lobby') refuse('The match has started, so there is nothing to ready up for.');
    await update(ref(db), { [`tables/${code}/members/${uid}/ready`]: meta.match });
  }

  // Takes the ready mark back. Only while the table is in the lobby.
  async function clearReady(code) {
    const { uid, meta, mine } = await look(code);
    if (!meta || !mine) refuse('You are not at that table.');
    if (meta.status !== 'lobby') refuse('The match has started.');
    await update(ref(db), { [`tables/${code}/members/${uid}/ready`]: null });
  }

  // Changes your name at the table (Kevin, 2026-11-19). Only in the lobby. The name is cleaned like the one you joined with (refused in words before any request). Returns { name, changed }.
  async function setName(code, name) {
    const clean = cleanPlayerName(name);
    const { uid, meta, mine } = await look(code);
    if (!meta || !mine) refuse('You are not at that table.');
    if (meta.status !== 'lobby') refuse('The match has started, so names can no longer change.');
    if (mine.name === clean) return { name: clean, changed: false };
    await update(ref(db), { [`tables/${code}/members/${uid}/name`]: clean });
    return { name: clean, changed: true };
  }

  // Your color at the table (Kevin, 2026-11-25; shared/player-colors.mjs): one of the ten ids. Refused in words when it is not one, or when another player shows it.
  // Any time (it is only a look). Returns { color, changed }.
  async function setColor(code, color) {
    if (!isColorId(color)) refuse('That is not one of the colors.');
    const { uid, meta, mine, members } = await look(code);
    if (!meta || !mine) refuse('You are not at that table.');
    if (mine.color === color) return { color, changed: false };
    if (takenColors(members ?? {}, uid).has(color)) refuse('Another player has that color.');
    await update(ref(db), { [`tables/${code}/members/${uid}/color`]: color });
    return { color, changed: true };
  }

  // My sleeve and playmat (rules batch 5, shared/look.mjs; Kevin, 2026-12-08: "my own sleeves and playmats that the other players see"). pictures: { sl, mat },
  // each a data URL or null, checked against the rules' limits before any request. In the lobby the whole entry is written; in a match only the playmat, because the
  // sleeve is fixed once the match starts (the rules refuse a change). Returns { inLobby }.
  async function setLook(code, pictures) {
    for (const key of ['sl', 'mat']) if (pictures?.[key] && !goodPicture(key, pictures[key])) refuse('That picture can\'t be used.');
    const { uid, meta, mine } = await look(code);
    if (!meta || !mine) refuse('You are not at that table.');
    const inLobby = meta.status === 'lobby';
    await update(ref(db), Object.fromEntries(lookWrites(uid, pictures ?? {}, { inLobby }).map(([path, value]) => [`tables/${code}/${path}`, value])));
    return { inLobby };
  }

  // The host changes the table's format (Commander or Standard). Only in the lobby. Everyone's pages see the change and take their own deck and ready mark back (a player can only write their own entry).
  async function setFormat(code, format) {
    const next = readFormat(format); // refused before any request
    const { uid, meta, mine } = await look(code);
    if (!meta || !mine) refuse('You are not at that table.');
    if (meta.host !== uid) refuse('Only the host can change the format.');
    if (meta.status !== 'lobby') refuse('The match has started, so the format can no longer change.');
    if (meta.format === next) return { format: next, changed: false };
    await update(ref(db), { [`tables/${code}/meta/format`]: next });
    return { format: next, changed: true };
  }

  // The host sets how the game looks for everyone at the table (Kevin, 2026-11-20): 'grid' (every player's area at once) or 'sidebar' (one area large, the others small in a column). Only in the lobby.
  // Nothing stored is Grid. Returns { view, changed }.
  async function setView(code, view) {
    if (view !== 'grid' && view !== 'sidebar' && view !== 'shared') refuse('The view is Grid, Sidebar or Shared.');
    const { uid, meta, mine } = await look(code);
    if (!meta || !mine) refuse('You are not at that table.');
    if (meta.host !== uid) refuse('Only the host can change the view.');
    if (meta.status !== 'lobby') refuse('The match has started, so the view can no longer change.');
    if ((meta.view ?? 'grid') === view) return { view, changed: false };
    await update(ref(db), { [`tables/${code}/meta/view`]: view });
    return { view, changed: true };
  }

  // The host sets the table's bracket limit (1 to 5, or null for Any). Only in the lobby, and only for a Commander table. It only WARNS next to the name of a player whose deck is above it. Returns { limit, changed }.
  async function setBracketLimit(code, limit) {
    if (limit !== null && !(Number.isInteger(limit) && limit >= 1 && limit <= 5)) refuse('A bracket limit is 1 to 5, or Any.');
    const { uid, meta, mine } = await look(code);
    if (!meta || !mine) refuse('You are not at that table.');
    if (meta.host !== uid) refuse('Only the host can set the bracket limit.');
    if (meta.status !== 'lobby') refuse('The match has started, so the bracket limit can no longer change.');
    if (meta.format !== 'commander') refuse('Only a Commander table has brackets.');
    if ((meta.bracketLimit ?? null) === limit) return { limit, changed: false };
    await update(ref(db), { [`tables/${code}/meta/bracketLimit`]: limit });
    return { limit, changed: true };
  }

  // Tells the table what it may know about your deck: the commander(s) by card name, the bracket and whether the bracket is
  // a guess (see shared/deck-fields.mjs; the list itself is never sent). Only in the lobby. If anything changed, your ready
  // mark is taken back in the SAME write (the rules refuse a change that leaves you ready), so a table never shows a
  // player ready for a deck that is not the one they readied with. Nothing is written when nothing changed: that
  // does not un-ready you. Returns { changed }.
  async function setDeck(code, fields) {
    const next = cleanDeckFields(fields); // refused in words before any request
    const { uid, meta, mine } = await look(code);
    if (!meta || !mine) refuse('You are not at that table.');
    if (meta.status !== 'lobby') refuse('The match has started, so your deck can no longer change.');
    const member = `tables/${code}/members/${uid}`;
    const changed = deckFieldsChanged(mine, next);
    if (changed) {
      await update(ref(db), {
        [`${member}/commander`]: next.commander,
        [`${member}/bracket`]: next.bracket,
        [`${member}/bracketGuess`]: next.bracketGuess,
        [`${member}/ready`]: null,
      });
    }
    // The commander's art (Kevin, 2026-12-04) is its OWN write, so rules that do not know it yet refuse only the art: the seat then shows the default art.
    if (deckArtChanged(mine, next)) {
      try { await update(ref(db), { [`${member}/art`]: next.art }); } catch (error) { if (!isPermissionDenied(error)) throw error; }
    }
    return { changed };
  }

  // The host starts the match: at least two players, and everyone ready for this match.
  async function startMatch(code) {
    const { uid, meta, members } = await look(code);
    if (!meta) refuse('That table is not available.');
    if (meta.host !== uid) refuse('Only the host can start the match.');
    if (meta.status !== 'lobby') refuse('The match has already started.');
    const players = Object.values(members);
    if (players.length < 2) refuse('You need at least two players to start.');
    if (!players.every((p) => p.ready === meta.match)) refuse('Everyone needs to be ready first.');
    // who goes first (2026-11-26 feedback): the seat is picked once, here, and stored with the start so every page agrees. Rules published before that change refuse
    // meta/opener: then the match starts without it, as before (the lowest seat goes first).
    const opener = pickOpener(meta.first, players.map((p) => p.seat));
    const start = { [`tables/${code}/meta/status`]: 'playing', [`tables/${code}/meta/idleLimit`]: PLAYING_IDLE_MS };
    try { await update(ref(db), opener ? { ...start, [`tables/${code}/meta/opener`]: opener } : start); } catch (error) { if (!opener || !isPermissionDenied(error)) throw error; await update(ref(db), start); }
  }

  // ---- seats, removing a player and "Ready?" (2026-11-26 feedback) ----
  const seatsOf = (meta) => ['1', '2', '3', '4'].slice(0, Math.min(4, Math.max(2, Number(meta?.seats) || 4)));
  // You move to an empty seat (only in the lobby): one write frees your old seat, takes the new one and changes your seat.
  async function moveSeat(code, to) {
    const { uid, meta, members, mine } = await look(code);
    if (!meta || !mine) refuse('You are not at that table.');
    if (meta.status !== 'lobby') refuse('Seats can only change in the lobby.');
    if (!seatsOf(meta).includes(to)) refuse('That seat is not at this table.');
    if (mine.seat === to) return { changed: false };
    if (Object.values(members).some((member) => member.seat === to)) refuse('Someone sits there.');
    await update(ref(db), { [`tables/${code}/seats/${mine.seat}`]: null, [`tables/${code}/seats/${to}`]: uid, [`tables/${code}/members/${uid}/seat`]: to });
    return { changed: true };
  }
  // The host puts a player in a seat (only in the lobby): an empty seat is a move, a seat someone sits in is a swap of the two.
  async function placePlayer(code, who, to) {
    const { uid, meta, members } = await look(code);
    if (!meta) refuse('That table is not available.');
    if (meta.host !== uid) refuse('Only the host can move other players.');
    if (meta.status !== 'lobby') refuse('Seats can only change in the lobby.');
    const player = members[who];
    if (!player) refuse('That player is not at the table.');
    if (!seatsOf(meta).includes(to)) refuse('That seat is not at this table.');
    if (player.seat === to) return { changed: false };
    const other = Object.entries(members).find(([, member]) => member.seat === to)?.[0] ?? null;
    const at = (path) => `tables/${code}/${path}`;
    await update(ref(db), other
      ? { [at(`seats/${to}`)]: who, [at(`seats/${player.seat}`)]: other, [at(`members/${who}/seat`)]: to, [at(`members/${other}/seat`)]: player.seat }
      : { [at(`seats/${player.seat}`)]: null, [at(`seats/${to}`)]: who, [at(`members/${who}/seat`)]: to });
    return { changed: true, swapped: Boolean(other) };
  }
  // The host removes a player (only in the lobby): their entry and seat go, and they cannot join this table again.
  async function removePlayer(code, who) {
    const { uid, meta, members } = await look(code);
    if (!meta) refuse('That table is not available.');
    if (meta.host !== uid) refuse('Only the host can remove a player.');
    if (meta.status !== 'lobby') refuse('Players can only be removed in the lobby.');
    if (who === uid) refuse('You cannot remove yourself; leave instead.');
    const player = members[who];
    if (!player) return { changed: false };
    await update(ref(db), { [`tables/${code}/members/${who}`]: null, [`tables/${code}/seats/${player.seat}`]: null, [`tables/${code}/kicked/${who}`]: true });
    return { changed: true };
  }
  // The host asks a player "Ready?" (only in the lobby): a new number under nudge/{uid}; that player's page shows a popup.
  async function askReady(code, who) {
    const { uid, meta, members } = await look(code);
    if (!meta) refuse('That table is not available.');
    if (meta.host !== uid) refuse('Only the host can ask.');
    if (meta.status !== 'lobby') refuse('The match has started.');
    if (!members[who]) refuse('That player is not at the table.');
    await update(ref(db), { [`tables/${code}/nudge/${who}`]: Date.now() });
  }
  // Whether this player was removed from a table by its host (their own mark is the one thing about the table they can still read).
  async function wasRemoved(code) {
    const uid = await getUid();
    try { return (await get(ref(db, `tables/${code}/kicked/${uid}`))).val() === true; } catch { return false; }
  }
  // Calls onAsk(number) each time the host asks this player "Ready?" after the watch began (the number that was there before is only remembered).
  // Asking to see another player's library or hand (shared/peek.mjs, 2026-12-02): the request, the requests made to me, the answer, and what was shown to me.
  async function askToSee(code, owner, ask) {
    const uid = await getUid();
    if (!uid || owner === uid) refuse('Ask another player.');
    await update(ref(db), { [`tables/${code}/ask/${owner}/${uid}`]: ask });
  }
  // Moving another player's card into one of their piles (List 9; Kevin's decision of 2026-12-05, log entry 392, design B; built in log entry 426): the mover writes a small move,
  // inbox/{owner}/{mover}/{card} = { z: the pile, m: the match }, that only the owner reads; the owner's page carries it out and deletes it. Only the owner's page ever writes their zones.
  const INBOX_ZONES = ['graveyard', 'exile', 'hand', 'library', 'bottom'];
  async function sendMove(code, owner, card, zone) {
    const { uid, meta, mine } = await look(code);
    if (!meta || !mine) refuse('You are not at that table.');
    if (meta.status !== 'playing') refuse('There is no match now.');
    if (owner === uid) refuse('That card is yours.');
    if (!INBOX_ZONES.includes(zone) || !/^c[1-9][0-9]{0,5}$/.test(String(card))) refuse('That move cannot be sent.');
    await update(ref(db), { [`tables/${code}/inbox/${owner}/${uid}/${card}`]: { z: zone, m: meta.match } });
  }
  // Poke a player who is not paying attention (List 9, log entry 427): poke/{them}/{me} = the time; their page plays negative.wav and says who. Any player, during a match.
  async function poke(code, who) {
    const { uid, meta, mine } = await look(code);
    if (!meta || !mine) refuse('You are not at that table.');
    if (meta.status !== 'playing') refuse('There is no match now.');
    if (who === uid) refuse('Poke another player.');
    await update(ref(db), { [`tables/${code}/poke/${who}/${uid}`]: Date.now() });
  }
  // onPoke(from) for each NEW poke (not those already there when the page opened)
  function watchPokes(code, uid, onPoke) {
    let seen = null;
    return onValue(ref(db, `tables/${code}/poke/${uid}`), (snapshot) => {
      const value = snapshot.val() && typeof snapshot.val() === 'object' ? snapshot.val() : {};
      if (seen) for (const [from, at] of Object.entries(value)) if (Number.isInteger(at) && at !== seen[from]) onPoke(from);
      seen = value;
    }, () => {});
  }
  const watchInbox = (code, uid, onChange) => onValue(ref(db, `tables/${code}/inbox/${uid}`), (snapshot) => onChange(snapshot.val()), () => {});
  async function clearMove(code, from, card) { const uid = await getUid(); await update(ref(db), { [`tables/${code}/inbox/${uid}/${from}/${card}`]: null }); }
  // An effect until end of turn on another player's card (Kevin, 2026-12-08: anyone may put one on any card; rules batch 5): fx/{owner}/{me}/{card} = { eo: the card's whole effect, m: the match },
  // read only by the owner, whose page puts it on the card and deletes it, as with the inbox. Its own branch: an inbox entry for the same card would be overwritten.
  // effect null ends the card's effect, which sends only the turn ({ n }).
  async function sendEffect(code, owner, card, effect, turn) {
    const { uid, meta, mine } = await look(code);
    if (!meta || !mine) refuse('You are not at that table.');
    if (meta.status !== 'playing') refuse('There is no match now.');
    if (owner === uid) refuse('That card is yours.');
    const eo = effect ? packEffect(effect) : Number.isInteger(turn) && turn >= 1 && turn <= 100000 ? { n: turn } : null;
    if (!eo || !/^c[1-9][0-9]{0,5}$/.test(String(card))) refuse('That effect cannot be sent.');
    await update(ref(db), { [`tables/${code}/fx/${owner}/${uid}/${card}`]: { eo, m: meta.match } });
  }
  const watchEffects = (code, uid, onChange) => onValue(ref(db, `tables/${code}/fx/${uid}`), (snapshot) => onChange(snapshot.val()), () => {});
  async function clearSentEffect(code, from, card) { const uid = await getUid(); await update(ref(db), { [`tables/${code}/fx/${uid}/${from}/${card}`]: null }); }
  const watchAsks = (code, uid, onChange) => onValue(ref(db, `tables/${code}/ask/${uid}`), (snapshot) => onChange(snapshot.val()), () => {});
  async function answerAsk(code, asker, record) {
    const uid = await getUid();
    await update(ref(db), { [`tables/${code}/shown/${asker}/${uid}`]: record, [`tables/${code}/ask/${uid}/${asker}`]: null });
  }
  const watchShown = (code, uid, onChange) => onValue(ref(db, `tables/${code}/shown/${uid}`), (snapshot) => onChange(snapshot.val()), () => {});
  async function closeShown(code, owner) { const uid = await getUid(); await update(ref(db), { [`tables/${code}/shown/${uid}/${owner}`]: null }); }

  function watchAsked(code, uid, onAsk) {
    let first = true; let last = null;
    return onValue(ref(db, `tables/${code}/nudge/${uid}`), (snapshot) => {
      const value = snapshot.val();
      if (first) { first = false; last = value; return; }
      if (Number.isInteger(value) && value !== last) { last = value; onAsk(value); }
    }, () => {});
  }

  // The host picks who goes first (2026-11-26 feedback): 'random' or a seat '1' to '4'. Only in the lobby. Returns { first, changed }.
  async function setFirst(code, first) {
    if (!FIRST_CHOICES.includes(first)) refuse('Who goes first is Random or a seat.');
    const { uid, meta, mine } = await look(code);
    if (!meta || !mine) refuse('You are not at that table.');
    if (meta.host !== uid) refuse('Only the host can choose who goes first.');
    if (meta.status !== 'lobby') refuse('The match has started.');
    if ((meta.first ?? 'random') === first) return { first, changed: false };
    await update(ref(db), { [`tables/${code}/meta/first`]: first });
    return { first, changed: true };
  }

  // The host picks the kind of mulligan everyone at the table uses (Kevin, 2026-12-01; shared/mulligans.mjs). Only in the lobby. Nothing stored is Commander. Returns { mulligan, changed }.
  async function setMulligan(code, kind) {
    if (!MULLIGAN_IDS.includes(kind)) refuse('That is not a kind of mulligan.');
    const { uid, meta, mine } = await look(code);
    if (!meta || !mine) refuse('You are not at that table.');
    if (meta.host !== uid) refuse('Only the host can choose the mulligan.');
    if (meta.status !== 'lobby') refuse('The match has started.');
    if (readMulligan(meta.mulligan) === kind) return { mulligan: kind, changed: false };
    await update(ref(db), { [`tables/${code}/meta/mulligan`]: kind });
    return { mulligan: kind, changed: true };
  }

  // You give up the current match. It cannot be taken back during the match.
  async function concede(code) {
    const { uid, meta, mine } = await look(code);
    if (!meta || !mine) refuse('You are not at that table.');
    if (meta.status !== 'playing') refuse('There is no match to concede.');
    await update(ref(db), { [`tables/${code}/members/${uid}/conceded`]: meta.match });
  }

  // Any player marks a player at the table dead for this match, themselves included, or takes the mark away (log entry 424). The rules let any member write members/{uid}/dead
  // during a match, and only as this match's number.
  async function markDead(code, who, dead) {
    const { meta, mine } = await look(code);
    if (!meta || !mine) refuse('You are not at that table.');
    if (meta.status !== 'playing') refuse('There is no match now.');
    await update(ref(db), { [`tables/${code}/members/${who}/dead`]: dead ? meta.match : null });
  }

  // The host ends the match for everyone and the table goes back to the lobby for another one.
  async function endMatch(code) {
    const { uid, meta, members } = await look(code);
    if (!meta) refuse('That table is not available.');
    if (meta.host !== uid) refuse('Only the host can end the match.');
    if (meta.status !== 'playing') refuse('There is no match to end.');
    await update(ref(db), {
      [`tables/${code}/meta/status`]: 'lobby',
      [`tables/${code}/meta/idleLimit`]: LOBBY_IDLE_MS,
      [`tables/${code}/meta/match`]: meta.match + 1,
    });
    // Seats held for players who left during the match are released now, so the lobby has them free again. (The rules
    // let the host free a seat only in the lobby, which is why this is a second write.) The host's lobby also does this
    // whenever the members change, because a page that leaves before this write is sent left the seat held (List 9, 2026-12-04).
    await freeEmptySeats(code, members);
  }

  // The host frees every seat held by someone who is not at the table (a player who left mid-match). Only in the lobby; the
  // rules refuse it for a seat whose holder is a member. members (optional): the members already read. Returns the seats freed.
  async function freeEmptySeats(code, members = null) {
    const uid = await getUid();
    let seats = null;
    try {
      const meta = (await get(ref(db, `tables/${code}/meta`))).val();
      if (!meta || meta.host !== uid || meta.status !== 'lobby') return [];
      seats = (await get(ref(db, `tables/${code}/seats`))).val();
      members ??= (await get(ref(db, `tables/${code}/members`))).val() ?? {};
    } catch (error) { if (isPermissionDenied(error)) return []; throw error; }
    const empty = Object.entries(seats ?? {}).filter(([, holder]) => holder && !members[holder]).map(([seat]) => seat);
    if (empty.length) await update(ref(db), Object.fromEntries(empty.map((seat) => [`tables/${code}/seats/${seat}`, null])));
    return empty;
  }

  // The host closes the table for everyone (and gives up their one-table slot).
  async function endTable(code) {
    const { uid, meta } = await look(code);
    if (!meta) refuse('That table is not available.');
    if (meta.host !== uid) refuse('Only the host can close the table.');
    const writes = { [`tables/${code}`]: null };
    if ((await get(ref(db, `hosts/${uid}`))).val() === code) writes[`hosts/${uid}`] = null;
    await update(ref(db), writes);
  }

  // You leave. In the lobby your seat is freed. Mid-match your entry goes and your seat stays RESERVED for you, so you
  // can come back to it (joinTable with the same code, from the same browser) until the host ends the match, which
  // releases it. If you are the only one left, the table closes. If you are the host and others are at the table, the
  // table is handed to the player in the lowest seat as you leave (the next one if the rules refuse that player, for
  // example because they already host another table).
  async function leaveTable(code) {
    const { uid, meta, members, mine } = await look(code);
    if (!meta || !mine) refuse('You are not at that table.');
    const others = Object.keys(members).filter((id) => id !== uid);
    const isHost = meta.host === uid;
    const ownSlotIsThisTable = isHost && (await get(ref(db, `hosts/${uid}`))).val() === code;
    if (others.length === 0) {
      const writes = { [`tables/${code}`]: null };
      if (ownSlotIsThisTable) writes[`hosts/${uid}`] = null;
      return update(ref(db), writes);
    }
    // (my sleeve and playmat go with me from a lobby; in its own write, so a refusal there can never stop the leave. In a match they stay until the table is deleted.)
    if (meta.status === 'lobby') await update(ref(db), { [`tables/${code}/look/${uid}`]: null }).catch(() => {});
    const writes = { [`tables/${code}/members/${uid}`]: null };
    if (meta.status === 'lobby') writes[`tables/${code}/seats/${mine.seat}`] = null;
    if (!isHost) return update(ref(db), writes);
    if (ownSlotIsThisTable) writes[`hosts/${uid}`] = null;
    const bySeat = others.sort((a, b) => Number(members[a].seat) - Number(members[b].seat));
    for (const next of bySeat) {
      try {
        await update(ref(db), { ...writes, [`tables/${code}/meta/host`]: next });
        return { newHost: next };
      } catch (error) {
        if (!isPermissionDenied(error)) throw error; // that player cannot take over: offer it to the next one
      }
    }
    refuse('Nobody at the table can take it over right now. Close the table instead.');
  }

  // The host hands the table to another player at it. Your host slot is cleared in the same write; the new host claims
  // theirs afterwards with claimHostSlot (only they can write it).
  async function passHost(code, newHost) {
    const { uid, meta, members } = await look(code);
    if (!meta) refuse('That table is not available.');
    if (meta.host !== uid) refuse('Only the host can hand over the table.');
    if (newHost === uid) refuse('You are already the host.');
    if (!members[newHost]) refuse('That player is not at the table.');
    const writes = { [`tables/${code}/meta/host`]: newHost };
    if ((await get(ref(db, `hosts/${uid}`))).val() === code) writes[`hosts/${uid}`] = null;
    try {
      await update(ref(db), writes);
    } catch (error) {
      if (isPermissionDenied(error)) refuse('That player cannot take over the table right now. They may already host another table.');
      throw error;
    }
  }

  // Takes the table over from a host who has been gone for 5 minutes (no open tab, last seen 5 or more minutes ago on the
  // database's clock; see shared/presence.mjs and the takeover rule). You become the host and take the host slot in one
  // write. Refuses, in words, if the host is still around or you are not at the table. The rules are the real lock.
  async function takeOverHost(code) {
    const { uid, meta, mine } = await look(code);
    if (!meta || !mine) refuse('You are not at that table.');
    if (meta.host === uid) refuse('You are already the host.');
    const [hostPresence, now] = await Promise.all([
      get(ref(db, `tables/${code}/presence/${meta.host}`)).then((snapshot) => summarize(snapshot.val())),
      serverNow(),
    ]);
    if (!hostIsGone(hostPresence, now)) refuse('The host has not been gone for 5 minutes, so the table cannot be taken over yet.');
    try {
      await update(ref(db), { [`tables/${code}/meta/host`]: uid, [`hosts/${uid}`]: code });
    } catch (error) {
      if (isPermissionDenied(error)) refuse('You cannot take over this table right now. The host may have come back, or you may already host another table.');
      throw error;
    }
  }

  // The new host (after a hand-over) takes the one-table-per-host slot. Safe to call again.
  async function claimHostSlot(code) {
    const { uid, meta } = await look(code);
    if (!meta) refuse('That table is not available.');
    if (meta.host !== uid) refuse('You are not the host of this table.');
    if ((await get(ref(db, `hosts/${uid}`))).val() === code) return;
    await update(ref(db), { [`hosts/${uid}`]: code });
  }

  // ---- Keeping a table alive, and knowing when it will close ----

  // Tells the database the table is still in use (activity/lastActive, the server's time). Returns true if it was
  // recorded and false if the database refused: that is either another player's heartbeat landing less than 30 seconds
  // ago (it already kept the table alive) or the table is closed. A refusal is not an error; the page's listeners tell
  // it if the table closed. Other failures (offline) are thrown.
  async function heartbeat(code) {
    try {
      await update(ref(db), { [`tables/${code}/activity/lastActive`]: serverTimestamp() });
      return true;
    } catch (error) {
      if (isPermissionDenied(error)) return false;
      throw error;
    }
  }

  // Each watcher calls onChange(value) now and on every change, and onChange(null, error) if it can no longer be read
  // (the table closed or you left it). Each returns a function that stops watching.
  const watch = (path, onChange) => onValue(ref(db, path), (snapshot) => onChange(snapshot.val()), (error) => onChange(null, error));
  const watchActivity = (code, onChange) => watch(`tables/${code}/activity/lastActive`, onChange); // a time in ms
  const watchMeta = (code, onChange) => watch(`tables/${code}/meta`, onChange); // { createdAt, idleLimit, status, match, ... }
  const watchLooks = (code, onChange) => watch(`tables/${code}/look`, onChange); // { uid: { sl?, mat? } }, every member's sleeve and playmat (read safely with shared/look.mjs looksOf)
  // true while this computer is connected to the database, false when the connection is lost (then it retries by itself).
  const watchConnection = (onChange) => watch('.info/connected', (connected) => onChange(connected === true));

  // ---- the game: your own public and private branches, and everyone's public one (shared/game-sync.mjs) ----
  // Writes the pieces of your game that a move changed (gameWrites): a map from a path such as "public/UID/life" to its new
  // value (null deletes). Only your own two branches may be named, and the database rules refuse anything else. One update,
  // so a move is all there or not at all. Returns { written }.
  async function saveGame(code, writes) {
    if (!isValidCode(code)) throw new FlowRefusedError('That does not look like a table code.');
    const uid = await getUid();
    const paths = Object.keys(writes ?? {});
    for (const path of paths) {
      if (!path.startsWith(`public/${uid}/`) && !path.startsWith(`private/${uid}/`)) throw new FlowRefusedError('A move may only change your own cards.');
    }
    if (paths.length === 0) return { written: 0 };
    await update(ref(db), Object.fromEntries(paths.map((path) => [`tables/${code}/${path}`, writes[path]])));
    return { written: paths.length };
  }

  // The Shared view (2026-11-26 feedback): another player's life, or the tapped mark of a card on their battlefield. Only those two paths, nothing of your own and
  // nothing hidden; the rules allow them only in the Shared view during a match.
  const SHARED_PATH = /^public\/[^/]+\/(life|battlefield\/(\d{1,3})\/x|cd\/[1-4]|pc)$/; // (and commander damage taken from a seat: Kevin, 2026-11-28; and their counters, all at once: log entry 425)
  async function writeShared(code, writes) {
    if (!isValidCode(code)) throw new FlowRefusedError('That does not look like a table code.');
    const paths = Object.keys(writes ?? {});
    if (!paths.length || !paths.every((path) => SHARED_PATH.test(path))) throw new FlowRefusedError('Only a life total, a tapped card, commander damage or counters can be changed for another player.');
    await update(ref(db), Object.fromEntries(paths.map((path) => [`tables/${code}/${path}`, writes[path]])));
  }

  // Your own game as stored: { public, private } (each null when nothing was saved), for coming back after a refresh.
  async function loadGame(code) {
    if (!isValidCode(code)) return { public: null, private: null };
    const uid = await getUid();
    const read = async (path) => {
      try { return (await get(ref(db, `tables/${code}/${path}/${uid}`))).val(); } catch (error) {
        if (isPermissionDenied(error)) return null;
        throw error;
      }
    };
    const [pub, priv] = await Promise.all([read('public'), read('private')]);
    return { public: pub, private: priv };
  }

  // Everyone's public branch, { uid: stored }, now and on every change (read it with readPublic, never as it is).
  const watchPublic = (code, onChange) => watch(`tables/${code}/public`, onChange);
  // The table's one stack (shared/stack-sync.mjs): written whole by any player at the table (null clears it), watched by everyone (read it with readStack, never as it is).
  async function saveStack(code, stored) {
    if (!isValidCode(code)) throw new FlowRefusedError('That does not look like a table code.');
    await update(ref(db, `tables/${code}`), { stack: stored ?? null }); // (the whole stack is replaced: one write)
  }
  const watchStack = (code, onChange) => watch(`tables/${code}/stack`, onChange);
  // The Shared view's plane (shared/plane.mjs; Kevin, 2026-11-25): where each battlefield card is on the one plane. ANY member may move ANY card while the match is on
  // (the rules check the writer and the match number). One small write per card moved; the owner clears the entries of its cards that left the battlefield.
  async function savePlaneMove(code, { seat, uid, entry }) {
    if (!isValidCode(code)) throw new FlowRefusedError('That does not look like a table code.');
    await update(ref(db, `tables/${code}/plane/${seat}`), { [uid]: entry });
  }
  async function clearPlaneEntries(code, seat, uids) {
    if (!isValidCode(code) || !uids.length) return;
    await update(ref(db, `tables/${code}/plane/${seat}`), Object.fromEntries(uids.map((uid) => [uid, null])));
  }
  const watchPlane = (code, onChange) => watch(`tables/${code}/plane`, onChange);
  // A card being carried on the plane, shown to the other players while it moves (Kevin, 2026-11-26): ONE small record per player, tables/{code}/carry/{uid}
  // { seat, card, x, y, m }, written a few times a second while dragging and removed on the drop; armCarry makes the database remove it if this page disconnects.
  async function setCarry(code, value) {
    if (!isValidCode(code)) return;
    const uid = await getUid();
    await update(ref(db, `tables/${code}/carry`), { [uid]: value ?? null });
  }
  async function armCarry(code) {
    if (!isValidCode(code) || !sdk.onDisconnect) return;
    const uid = await getUid();
    await sdk.onDisconnect(ref(db, `tables/${code}/carry/${uid}`)).remove();
  }
  const watchCarry = (code, onChange) => watch(`tables/${code}/carry`, onChange);
  // How far this computer's clock is from the database's (ms): the server's time is Date.now() + offset. The limits are
  // judged on the server's time, so the page must not trust its own clock.
  const watchServerOffset = (onChange) => watch('.info/serverTimeOffset', (offset) => onChange(typeof offset === 'number' ? offset : 0));

  // ---- Presence: who has the table open right now ----
  // Every open tab keeps a small note at tables/<code>/presence/<you>/tabs/<tabId>. Each time the connection to the database
  // comes up (the first time, and after every drop) the tab FIRST asks the database to remove its note and record the
  // time as "last seen" if the connection is lost, and only then writes the note, so a drop right after the write still
  // cleans up. A refresh opens a new tab id and the old note goes with the old connection. Returns a function that
  // stops presence (removes the note and records the last-seen time now). Refusals (the table closed, you left it) are
  // not errors; other failures go to onProblem. Needs sdk.onDisconnect.
  function startPresence(code, { onProblem = () => {}, tabId = makeTabId() } = {}) {
    const { onDisconnect } = sdk;
    let stopped = false;
    let notePath = null; let seenPath = null;
    const stopWatching = onValue(ref(db, '.info/connected'), (snapshot) => {
      if (snapshot.val() !== true || stopped) return;
      (async () => {
        const uid = await getUid();
        if (stopped) return;
        notePath = `tables/${code}/presence/${uid}/tabs/${tabId}`;
        seenPath = `tables/${code}/presence/${uid}/lastSeen`;
        await onDisconnect(ref(db, notePath)).remove();
        await onDisconnect(ref(db, seenPath)).set(serverTimestamp());
        if (stopped) return;
        await update(ref(db), { [notePath]: true });
      })().catch((error) => { if (!isPermissionDenied(error)) onProblem(error); });
    });
    return async function stopPresence() {
      if (stopped) return;
      stopped = true;
      stopWatching();
      if (!notePath) return;
      try {
        await onDisconnect(ref(db, notePath)).cancel();
        await update(ref(db), { [notePath]: null, [seenPath]: serverTimestamp() });
      } catch (error) { if (!isPermissionDenied(error)) onProblem(error); }
    };
  }

  // Calls onChange({ uid: { tabs, lastSeen } }) now and on every change (see shared/presence.mjs for what the numbers
  // mean), and onChange(null, error) if it can no longer be read. Returns a function that stops watching.
  function watchPresence(code, onChange) {
    return onValue(
      ref(db, `tables/${code}/presence`),
      (snapshot) => {
        const raw = snapshot.val() ?? {};
        const summary = {};
        for (const uid of Object.keys(raw)) summary[uid] = summarize(raw[uid]);
        onChange(summary);
      },
      (error) => onChange(null, error),
    );
  }

  return { poke, watchPokes, sendMove, watchInbox, clearMove, sendEffect, watchEffects, clearSentEffect, markDead, askToSee, watchAsks, answerAsk, watchShown, closeShown, findMyTable, createTable, closeIfExpired, rejoinTable, joinTable, watchMembers, setReady, clearReady, setName, setColor, setLook, watchLooks, setFormat, setView, setFirst, setMulligan, moveSeat, placePlayer, removePlayer, askReady, watchAsked, wasRemoved, writeShared, setBracketLimit, setDeck, startMatch, concede, endMatch, freeEmptySeats, endTable, leaveTable, passHost, takeOverHost, claimHostSlot, heartbeat, watchActivity, watchMeta, watchServerOffset, watchConnection, startPresence, watchPresence, saveGame, loadGame, watchPublic, saveStack, watchStack, savePlaneMove, clearPlaneEntries, watchPlane, setCarry, armCarry, watchCarry };
}
