// Game over and the end-of-game recap (Kevin, 2026-12-08: "End-of-game recap is good, im not sure if there's a way to signify the game has ended").
// Plain JavaScript with no browser code, so Node tests can load it (scripts/test-match-recap.mjs); frontend/src/recap.js draws the banner and the recap card.
// The game is over when at most one seated player is neither conceded nor marked dead: worked out on every page from the member fields, so nothing new is stored.
// The recap is gathered by each page while the match runs, from what it already sees (every player's public life, battlefield and commander damage), and kept in the tab
// (sessionStorage, RECAP_KEY), so a refresh keeps it. Its game length is from when this page first saw the match.
import { hasConceded, isMarkedDead } from './lobby-deck.mjs';

export const RECAP_KEY = (table, match) => `overloaded.recap.${table}.${match}`;
export const MAX_POINTS = 200; // the most life changes kept per player (the chart), the newest

const SEATS = ['1', '2', '3', '4'];
const isColor = (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value); // (a player's color is kept so the lobby can draw someone who has left)
const seated = (members) => Object.entries(members && typeof members === 'object' ? members : {}).filter(([, member]) => SEATS.includes(String(member?.seat)));

// { over, winner }: over once at most one seated player is still in (two or more were seated); winner is that player's uid, or null when nobody is left.
export function gameOverState(members, meta) {
  const players = seated(members);
  if (meta?.status !== 'playing' || players.length < 2) return { over: false, winner: null };
  const standing = players.filter(([, member]) => !hasConceded(member, meta) && !isMarkedDead(member, meta));
  if (standing.length > 1) return { over: false, winner: null };
  return { over: true, winner: standing.length === 1 ? standing[0][0] : null };
}

// A new recap for a match, first seen at `now` (milliseconds).
export const newRecap = (match, now) => ({ v: 1, match, startedAt: now, endedAt: null, winner: null, turns: 1, players: {} });

// The recap with one more look at the table. view: { turn, players: [{ uid, name, color: '#rrggbb', life, battlefield: [card uids], cd: commander damage taken (total), out: 'conceded', 'dead' or null }] }.
// A life total is kept when it changes ([turn, life]); the biggest single loss is the largest drop between two looks; cards put onto the battlefield are counted from the
// first look on (a card that leaves and comes back counts again). Once the recap is ended nothing more is noted.
export function noteRecap(recap, view) {
  if (!recap || recap.endedAt !== null || !view) return recap;
  const turn = Number.isSafeInteger(view.turn) && view.turn > 0 ? view.turn : recap.turns;
  const players = { ...recap.players };
  for (const look of Array.isArray(view.players) ? view.players : []) {
    if (!look?.uid) continue;
    const was = players[look.uid] ?? { name: '', color: null, life: [], low: null, hit: null, played: 0, field: null, cd: 0, out: null };
    const next = { ...was, name: typeof look.name === 'string' && look.name ? look.name : was.name, color: isColor(look.color) ? look.color : (was.color ?? null) };
    if (Number.isSafeInteger(look.life)) {
      const last = was.life.at(-1);
      if (!last || last[1] !== look.life) {
        if (last && look.life < last[1] && (!was.hit || last[1] - look.life > was.hit.amount)) next.hit = { amount: last[1] - look.life, turn };
        next.life = [...was.life, [turn, look.life]].slice(-MAX_POINTS);
        next.low = was.low === null ? look.life : Math.min(was.low, look.life);
      }
    }
    if (Array.isArray(look.battlefield)) {
      if (was.field) { const before = new Set(was.field); next.played = was.played + look.battlefield.filter((uid) => !before.has(uid)).length; }
      next.field = [...look.battlefield];
    }
    if (Number.isSafeInteger(look.cd) && look.cd >= 0) next.cd = look.cd;
    if (look.out && !was.out) next.out = { how: look.out, turn };
    else if (!look.out && was.out) next.out = null; // (marked dead by mistake and unmarked)
    players[look.uid] = next;
  }
  return { ...recap, turns: Math.max(recap.turns, turn), players };
}

// The game is over (winner a uid or null), or a match was ended early by the host (winner null): nothing more is noted.
export const endRecap = (recap, now, winner = null) => (recap && recap.endedAt === null ? { ...recap, endedAt: now, winner } : recap);
// The game was not over after all (a player marked dead by mistake was unmarked): noting goes on.
export const reopenRecap = (recap) => (recap && recap.endedAt !== null ? { ...recap, endedAt: null, winner: null } : recap);

// Life at the end of each turn, 1 to maxTurn, from the changes kept ([turn, life], oldest first): the last change in or before that turn, or null before the first one.
export function lifeByTurn(points, maxTurn) {
  const out = [];
  let index = 0;
  let life = null;
  for (let turn = 1; turn <= maxTurn; turn++) {
    while (index < points.length && points[index][0] <= turn) life = points[index++][1];
    out.push(life);
  }
  return out;
}

// The banner's words once the game is over: { title, line }. names: uid -> name; host: whether this page is the host's (who ends the match).
export function gameOverWords({ over, winner }, names = {}, myUid = null, host = false) {
  if (!over) return null;
  const title = winner === null ? 'Nobody is left' : winner === myUid ? 'You win!' : `${names[winner] || 'A player'} wins`;
  return { title, line: host ? 'End the match to go back to the lobby.' : 'The host ends the match.' };
}

// What the recap card shows: { winner, turns, minutes, rows, chart }. rows: one per player in seat order ({ uid, name, color, life, low, hit, cd, played, out, byTurn });
// chart: { maxTurn, minLife, maxLife, lines: [{ uid, points }] } with every life change; the range is the lowest and highest life seen, not from 0 (a line, not a bar: a 5-point
// drop from 40 was 3 pixels high on a scale from 0, 2026-12-08). `order` is the uids in seat order; `now` ends a match not ended yet.
export function recapView(recap, order = [], now = Date.now()) {
  if (!recap) return null;
  const uids = [...order.filter((uid) => recap.players[uid]), ...Object.keys(recap.players).filter((uid) => !order.includes(uid))];
  const rows = uids.map((uid) => {
    const p = recap.players[uid];
    return { uid, name: p.name, color: isColor(p.color) ? p.color : null, life: p.life.at(-1)?.[1] ?? null, low: p.low, hit: p.hit, cd: p.cd, played: p.played, out: p.out, byTurn: lifeByTurn(p.life, Math.max(1, recap.turns)) };
  });
  const lines = uids.map((uid) => ({ uid, points: recap.players[uid].life })).filter((line) => line.points.length);
  const lives = lines.flatMap((line) => line.points.map((point) => point[1]));
  const end = recap.endedAt ?? now;
  return {
    winner: recap.winner,
    turns: recap.turns,
    minutes: Math.max(0, Math.round((end - recap.startedAt) / 60000)),
    rows,
    chart: { maxTurn: Math.max(1, recap.turns), minLife: lives.length ? Math.min(...lives) : 0, maxLife: lives.length ? Math.max(...lives) : 0, lines },
  };
}

// A recap kept in the tab, read back: the object, or null when it is missing or damaged (never throws).
export function readRecap(text) {
  try {
    const recap = typeof text === 'string' ? JSON.parse(text) : null;
    return recap && recap.v === 1 && typeof recap.players === 'object' && recap.players !== null && Number.isFinite(recap.startedAt) ? recap : null;
  } catch { return null; }
}
