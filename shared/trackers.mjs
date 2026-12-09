// Dungeons, the Initiative and the Ring (Kevin, 2026-12-09: "Make an entire new feature for things like dungeon tokens"; he chose dungeons with the Initiative, and the Ring tempts
// you; log entry 485). Plain JavaScript with no browser or network code, so Node tests can load it (scripts/test-trackers.mjs). frontend/src/trackers.js draws the window.
//
// What a player has is in game.tr (public/{uid}/tr in the database, so everyone sees it): { dg: 'lmp:3' (the dungeon they are in and the room, from 1), dgc: 2 (dungeons completed),
// rb: 'c12' (their Ring-bearer, a card of theirs) }, each only when there is one. The Ring's level is the player counter pc.ring that already exists (how many times the Ring tempted
// them; its four abilities light up one by one), and the initiative is the mark pc.initiative (one player at a time: the page takes it off the others).
//
// The rooms come from each dungeon's rules text in the card list's rules files ("Room — effect (Leads to: A, B)", one line each; a line with no " — " is not a room, such as
// Undercity's "You can't enter this dungeon unless..."). The first room is the entrance. Baldur's Gate Wilderness says nothing about where its rooms lead (its picture shows it):
// there any room not visited yet can be next, and the player completes it by hand.
export const DUNGEONS = [
  { key: 'lmp', name: 'Lost Mine of Phandelver' },
  { key: 'mad', name: 'Dungeon of the Mad Mage' },
  { key: 'tomb', name: 'Tomb of Annihilation' },
  { key: 'under', name: 'Undercity', initiative: true }, // (only by "venture into Undercity": the Initiative)
  { key: 'bgw', name: "Baldur's Gate Wilderness" },
];
export const dungeonOf = (key) => DUNGEONS.find((dungeon) => dungeon.key === key) ?? null;
export const RING_LEVELS = 4;
const DG = /^(lmp|mad|tomb|under|bgw):([1-9][0-9]?)$/;
export const UID = /^c[1-9][0-9]{0,5}$/;
export const MAX_COMPLETED = 999;

// When the top bar shows the Dungeon and Ring button (Kevin, 2026-12-09, log entry 487: only in a game that can use it). The card list marks a card `tk: 1` (list format 19) when its
// rules text mentions a dungeon, venturing, the initiative, the Ring tempting you or a Ring-bearer. The button shows when a card in my deck or on the table is marked (or is a
// dungeon or The Ring by name, as tokens are), or a player has started: in a dungeon or completed one, the initiative, or tempted by the Ring.
const TRACKER_TEXT = /dungeon|venture into|the initiative|the Ring tempts you|Ring-bearer/i;
export const mentionsTrackers = (text) => TRACKER_TEXT.test(String(text ?? ''));
const TRACKER_NAMES = new Set([...DUNGEONS.map((dungeon) => dungeon.name), 'The Ring']);
const above0 = (value) => Number.isInteger(value) && value > 0;
// cards: card objects ({ n, i, ... }); info(card): its card list entry or null; players: [{ tr, pc }].
export function trackersWanted({ cards = [], info = () => null, players = [] } = {}) {
  if (players.some((each) => { const now = readTracker(each?.tr); return Boolean(now.dungeon) || now.completed > 0 || above0(each?.pc?.ring) || above0(each?.pc?.initiative); })) return true;
  return cards.some((card) => Boolean(card) && (TRACKER_NAMES.has(card.n) || info(card)?.tk === 1));
}

// A dungeon's rooms from its rules text: { rooms: [{ name, text, next: [room indexes] }], mapped } (mapped: the text says where each room leads).
export function parseRooms(text) {
  const rooms = [];
  const leads = [];
  for (const raw of String(text ?? '').split('\n')) {
    const match = /^(.+?) — (.+)$/.exec(raw.trim());
    if (!match) continue;
    let effect = match[2];
    const lead = /\s*\(Leads to: ([^)]*)\)\s*$/.exec(effect);
    if (lead) effect = effect.slice(0, lead.index);
    rooms.push({ name: match[1].trim(), text: effect.trim(), next: [] });
    leads.push(lead ? lead[1].split(',').map((name) => name.trim()).filter(Boolean) : null);
  }
  const mapped = leads.some(Boolean);
  rooms.forEach((room, at) => { room.next = (leads[at] ?? []).map((name) => rooms.findIndex((other) => other.name === name)).filter((index) => index > at); });
  return { rooms, mapped };
}

// The rows of the map, top to bottom: each room sits one row below the lowest room that leads to it (a room only leads to rooms listed after it). null when not mapped.
export function roomRows({ rooms, mapped }) {
  if (!mapped || !rooms.length) return null;
  const depth = rooms.map(() => 0);
  rooms.forEach((room, at) => { for (const next of room.next) depth[next] = Math.max(depth[next], depth[at] + 1); });
  const rows = [];
  rooms.forEach((room, at) => { (rows[depth[at]] ??= []).push(at); });
  return rows.filter(Boolean);
}

// What a player has, read safely: { dungeon (a key) or null, room (from 0) or null, completed, bearer (a uid) or null }.
export function readTracker(tr) {
  const found = typeof tr?.dg === 'string' ? DG.exec(tr.dg) : null;
  const completed = Number.isInteger(tr?.dgc) && tr.dgc >= 1 && tr.dgc <= MAX_COMPLETED ? tr.dgc : 0;
  const bearer = typeof tr?.rb === 'string' && UID.test(tr.rb) ? tr.rb : null;
  return { dungeon: found ? found[1] : null, room: found ? Number(found[2]) - 1 : null, completed, bearer };
}
// A stored tr is well formed (game.tr in a saved game, public/{uid}/tr from the database).
export function isTracker(tr) {
  if (!tr || typeof tr !== 'object' || Array.isArray(tr)) return false;
  const keys = Object.keys(tr);
  if (!keys.length || keys.some((key) => !['dg', 'dgc', 'rb'].includes(key))) return false;
  const read = readTracker(tr);
  return (!('dg' in tr) || read.dungeon !== null) && (!('dgc' in tr) || read.completed > 0) && (!('rb' in tr) || read.bearer !== null);
}
export const cleanTracker = (tr) => (isTracker(tr) ? { ...tr } : null);

// The game with these changes to tr (null takes a field away; an empty tr is taken away).
function withTracker(game, changes) {
  const tr = { ...(game.tr ?? {}) };
  for (const [key, value] of Object.entries(changes)) { if (value === null || value === undefined) delete tr[key]; else tr[key] = value; }
  const { tr: _old, ...rest } = game;
  return Object.keys(tr).length ? { ...rest, tr } : rest;
}

// ---- the moves: each takes a game and gives the next one (the page words the message) ----
export function enterDungeon(game, key) {
  if (!dungeonOf(key)) throw new Error('That is not a dungeon.');
  if (readTracker(game.tr).dungeon) throw new Error('You are in a dungeon already.');
  return withTracker(game, { dg: `${key}:1` });
}
// Into a room of the dungeon I am in (from 0). A room with nowhere to go next, in a mapped dungeon, is the last: entering it completes the dungeon (its effect happens, then the
// dungeon is gone and counts as completed).
export function enterRoom(game, room, layout) {
  const now = readTracker(game.tr);
  if (!now.dungeon) throw new Error('You are not in a dungeon.');
  if (!Number.isInteger(room) || room < 0 || room >= layout.rooms.length) throw new Error('That is not a room of this dungeon.');
  if (!nextRooms(now.room, layout).includes(room)) throw new Error('That room is not next.');
  if (layout.mapped && layout.rooms[room].next.length === 0) return completeDungeon(game);
  return withTracker(game, { dg: `${now.dungeon}:${room + 1}` });
}
export function completeDungeon(game) {
  const now = readTracker(game.tr);
  if (!now.dungeon) throw new Error('You are not in a dungeon.');
  return withTracker(game, { dg: null, dgc: Math.min(MAX_COMPLETED, now.completed + 1) });
}
export function leaveDungeon(game) { return withTracker(game, { dg: null }); } // (a mistake put right: not completed)
export function setRingBearer(game, uid) {
  if (uid !== null && !(typeof uid === 'string' && UID.test(uid))) throw new Error('That is not a card.');
  return withTracker(game, { rb: uid });
}
export function setCompleted(game, count) { return withTracker(game, { dgc: Number.isInteger(count) && count > 0 ? Math.min(MAX_COMPLETED, count) : null }); }

// The rooms that can be next from `room` (null: not in the dungeon yet, so only the entrance). In a dungeon with no paths, every room after the entrance but the one I am in.
export function nextRooms(room, layout) {
  if (room === null || room === undefined) return layout.rooms.length ? [0] : [];
  if (layout.mapped) return [...(layout.rooms[room]?.next ?? [])];
  return layout.rooms.map((_, at) => at).filter((at) => at !== room && at !== 0);
}

// What "venture into the dungeon" offers now: { enter: [dungeon keys] } when I am in none (every dungeon but Undercity; "venture into Undercity" enters only it), or
// { rooms: [indexes] } of the dungeon I am in.
export function ventureChoices(game, layout = null, { undercity = false } = {}) {
  const now = readTracker(game?.tr);
  if (!now.dungeon) return { enter: undercity ? ['under'] : DUNGEONS.filter((dungeon) => !dungeon.initiative).map((dungeon) => dungeon.key) };
  return { rooms: layout ? nextRooms(now.room, layout) : [] };
}

// The Ring's abilities from its rules text (one per line), and how many are lit for a player tempted `times` times.
export const ringAbilities = (text) => String(text ?? '').split('\n').map((line) => line.trim()).filter(Boolean).slice(0, RING_LEVELS);
export const ringLevel = (times) => (Number.isInteger(times) && times > 0 ? Math.min(RING_LEVELS, times) : 0);

// Who has the initiative (or the monarch): the uids of the players whose pc has the mark. Taking it: the writes that put it on me and take it off everyone else.
export const holdersOf = (pcByUid, mark) => Object.entries(pcByUid ?? {}).filter(([, pc]) => Number.isInteger(pc?.[mark]) && pc[mark] > 0).map(([uid]) => uid);
