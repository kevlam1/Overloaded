// Life options on the battlefield's right-click menu (Kevin, 2026-12-02): Everyone lose X, Opponents lose X, Gain X, Lose X, Double my life, Half my life (rounded up or
// down), Exchange life with a player, Drain X and Exsanguinate X. Plain JavaScript with no browser or network code, so Node tests can load it (scripts/test-life-moves.mjs).
import { MAX_LIFE } from './zones.mjs';

export const NOTATION_FROM = 1e15; // a life total this large or larger is shown in notation ("1.5e15"); the exact number shows when it is held to be set
export const MAX_X = MAX_LIFE; // no limit of its own on X (Kevin, 2026-12-02): the totals are kept within MAX_LIFE

const clamp = (value) => Math.max(-MAX_LIFE, Math.min(MAX_LIFE, value));

// The text of a life total: the number, or notation from NOTATION_FROM on (either sign).
export function lifeText(life) {
  if (!Number.isFinite(life)) return '';
  if (Math.abs(life) < NOTATION_FROM) return String(life);
  return life.toExponential(2).replace(/\.?0+e/, 'e').replace('e+', 'e');
}

// The menu lines. live: the table page (the lines that touch other players). players: the other players, [{ uid, name }], for Exchange life.
export function lifeMenuItems({ live = false, players = [] } = {}) {
  // One list, no list inside it: a line in a submenu can't open a list of its own (src/card-menu.js), so "Half my life" and "Exchange life with" with lists of
  // their own did nothing when clicked (found 2026-12-10, log entry 526). Now each choice is a line, in groups with a thin line between them (group).
  const items = [];
  items.push({ id: 'life:gain', label: 'Gain X life...', group: 'me' }, { id: 'life:lose', label: 'Lose X life...', group: 'me' }, { id: 'life:double', label: 'Double my life', group: 'me' });
  items.push({ id: 'life:half-up', label: 'Half my life, rounded up', group: 'me' }, { id: 'life:half-down', label: 'Half my life, rounded down', group: 'me' });
  if (live) items.push({ id: 'life:everyone', label: 'Everyone lose X...', group: 'all' }, { id: 'life:opponents', label: 'Opponents lose X...', group: 'all' }, { id: 'life:drain', label: 'Drain X...', group: 'all' }, { id: 'life:exsanguinate', label: 'Exsanguinate X...', group: 'all' });
  if (live) for (const p of players) items.push({ id: `life:exchange:${p.uid}`, label: `Exchange life with ${p.name}`, tip: `Swap life totals with ${p.name}.`, group: 'swap' });
  for (const item of items) {
    const words = LIFE_WORDS[item.id];
    if (words) item.tip = words.tip;
    if (needsX(item.id)) item.ask = { title: words.ask, hint: words.tip, max: MAX_X }; // (the menu asks for X itself: src/card-menu.js)
  }
  return [{ id: 'life', label: 'Life', items }];
}

// What each line does, for its tooltip and the number box (Kevin, 2026-12-02: "Everyone lose X" was unclear): ask is the question the box asks.
const LIFE_WORDS = {
  'life:everyone': { ask: 'Everyone loses how much life?', tip: 'Every player, you included, loses this much life.' },
  'life:opponents': { ask: 'Each opponent loses how much life?', tip: 'Every other player loses this much life. Yours stays.' },
  'life:gain': { ask: 'Gain how much life?', tip: 'You gain this much life.' },
  'life:lose': { ask: 'Lose how much life?', tip: 'You lose this much life.' },
  'life:double': { tip: 'Your life total becomes twice what it is.' },
  'life:half-up': { tip: 'Your life becomes half, rounded up (15 becomes 8).' },
  'life:half-down': { tip: 'Your life becomes half, rounded down (15 becomes 7).' },
  'life:drain': { ask: 'Drain how much?', tip: 'Each opponent loses this much, and you gain this much once.' },
  'life:exsanguinate': { ask: 'Exsanguinate for how much?', tip: 'Each opponent loses this much, and you gain all the life they lost.' },
};

// Does this line ask for X first?
export const needsX = (id) => ['life:everyone', 'life:opponents', 'life:gain', 'life:lose', 'life:drain', 'life:exsanguinate'].includes(id);

// The new life totals a line makes: { uid: life } for every player whose total changes. me: my uid. lives: { uid: life } of every player at the table (mine included).
// opponents: the uids of the other players it acts on. x: the number asked for. Returns null for a line it does not know or a bad X.
export function lifeChanges(id, { me, lives, opponents = [], x = 0 }) {
  const mine = lives[me];
  if (!Number.isSafeInteger(mine)) return null;
  const others = opponents.filter((uid) => uid !== me && Number.isSafeInteger(lives[uid]));
  if (needsX(id) && (!Number.isSafeInteger(x) || x < 1 || x > MAX_X)) return null;
  const out = {};
  const lose = (uid, amount) => { out[uid] = clamp(lives[uid] - amount); };
  if (id === 'life:gain') out[me] = clamp(mine + x);
  else if (id === 'life:lose') lose(me, x);
  else if (id === 'life:double') out[me] = clamp(mine * 2);
  else if (id === 'life:half-up') out[me] = Math.ceil(mine / 2);
  else if (id === 'life:half-down') out[me] = Math.floor(mine / 2);
  else if (id === 'life:everyone') { lose(me, x); for (const uid of others) lose(uid, x); }
  else if (id === 'life:opponents') for (const uid of others) lose(uid, x);
  else if (id === 'life:drain') { for (const uid of others) lose(uid, x); out[me] = clamp(mine + x); }
  else if (id === 'life:exsanguinate') { for (const uid of others) lose(uid, x); out[me] = clamp(mine + x * others.length); } // (you gain all the life they lost)
  else if (id.startsWith('life:exchange:')) {
    const them = id.slice('life:exchange:'.length);
    if (them === me || !Number.isSafeInteger(lives[them])) return null;
    out[me] = lives[them]; out[them] = mine;
  } else return null;
  return out;
}

// A few words for the history and the status line.
export function lifeWords(id, x, name = '') {
  if (id === 'life:gain') return `gained ${x} life`;
  if (id === 'life:lose') return `lost ${x} life`;
  if (id === 'life:double') return 'doubled their life';
  if (id === 'life:half-up') return 'halved their life (rounded up)';
  if (id === 'life:half-down') return 'halved their life (rounded down)';
  if (id === 'life:everyone') return `made everyone lose ${x} life`;
  if (id === 'life:opponents') return `made each opponent lose ${x} life`;
  if (id === 'life:drain') return `drained ${x}`;
  if (id === 'life:exsanguinate') return `exsanguinated for ${x}`;
  if (id.startsWith('life:exchange:')) return `exchanged life with ${name}`;
  return '';
}

// A page can be told when a total it shows changes: fn(element, before, after), called after the new total is written (frontend/src/vfx.js draws the life effect, 2026-12-08).
// The first total written into an element is not a change, and neither is the same total written again. One watcher at a time; null stops it.
let lifeWatcher = null;
export function watchLifeShown(fn) { lifeWatcher = typeof fn === 'function' ? fn : null; }
// Forgets the total an element shows, so the next one written is not a change (a new game is not a gain of life).
export function forgetLifeShown(element) { if (element) delete element.dataset.exact; }

// Writes a life total into an element: the text (notation from NOTATION_FROM), the exact number in data-exact and, when it is in notation, in the tip.
export function showLife(element, life) {
  if (!element) return;
  const shown = element.dataset.exact;
  const before = shown === undefined || shown === '' ? null : Number(shown);
  element.textContent = lifeText(life);
  element.dataset.exact = String(life);
  if (Math.abs(life) >= NOTATION_FROM) element.title = life.toLocaleString('en-US'); else if (element.title && /^[-\d,]+$/.test(element.title)) element.removeAttribute('title');
  if (lifeWatcher && Number.isFinite(before) && Number.isFinite(life) && before !== life) lifeWatcher(element, before, life);
}
