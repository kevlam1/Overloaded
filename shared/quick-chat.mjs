// Quick chat (Kevin, 2026-12-08: "Quick chat is great; consider a few more options too."): presets only, no free text, so nothing needs moderating.
// A player's last one is public/{uid}/say = { i: the preset's id, at: the database's time when written } (rules batch 5); the same write adds a line to their history.
// Every page shows a bubble by the sender for a few seconds: once per write, and not when it is old (a refresh, or a page that opens late). Plain logic, no browser code
// (scripts/test-quick-chat.mjs).

// Three pages of eight (Kevin, 2026-12-17, the chat wheel: "reduce from 10 on each wheel to 8. game removes 'not you', 'your turn', 'my turn?'; add "Response"
// talk is now called chat #1, add chat #2, both will have 8 sections too, reorganize them well"): Chat #1 is greetings and manners, Chat #2 quick reactions, Game the game
// itself. Ids match the rules (^[a-z0-9-]{1,24}$); a page shows nothing for an id it does not know (so an old page's "your-turn" shows nothing on a new one).
export const CHAT_PRESETS = [ // (in wheel order: the first at the top, then clockwise; short words at the sides, where a slice is narrowest across)
  { id: 'hello', text: 'Hello!', group: 'chat1' },
  { id: 'good-luck', text: 'Good luck', group: 'chat1' },
  { id: 'thanks', text: 'Thanks', group: 'chat1' },
  { id: 'sorry', text: 'Sorry!', group: 'chat1' },
  { id: 'well-played', text: 'Well played', group: 'chat1' },
  { id: 'rematch', text: 'Rematch?', group: 'chat1' },
  { id: 'gg', text: 'GG', group: 'chat1' },
  { id: 'bye', text: 'Bye!', group: 'chat1' },
  { id: 'nice', text: 'Nice!', group: 'chat2' },
  { id: 'wow', text: 'Wow!', group: 'chat2' },
  { id: 'yes', text: 'Yes', group: 'chat2' },
  { id: 'lol', text: 'LOL', group: 'chat2' },
  { id: 'ouch', text: 'Ouch', group: 'chat2' },
  { id: 'oops', text: 'Oops', group: 'chat2' },
  { id: 'no', text: 'No', group: 'chat2' },
  { id: 'brb', text: 'Brb', group: 'chat2' },
  { id: 'thinking', text: 'Thinking...', group: 'game' },
  { id: 'respond', text: 'Respond?', group: 'game' },
  { id: 'wait', text: 'Wait!', group: 'game' },
  { id: 'response', text: 'Response', group: 'game' },
  { id: 'no-responses', text: 'No responses', group: 'game' },
  { id: 'one-sec', text: 'One sec', group: 'game' },
  { id: 'go-ahead', text: 'Go ahead', group: 'game' },
  { id: 'attacking-you', text: 'Attacking you', group: 'game' },
];
export const CHAT_GROUPS = [{ id: 'chat1', title: 'Chat #1' }, { id: 'chat2', title: 'Chat #2' }, { id: 'game', title: 'Game' }];
export const BUBBLE_MS = 4000; // how long a bubble shows
export const SAY_FRESH_MS = 10000; // older than this (by the database's clock) and it is not shown

// The chat wheel (Kevin, 2026-12-17: hold B and "a wheel ... pops out from the center of the pointer"; three pages of eight): one page per group, its presets as slices,
// the first at the top and going clockwise (src/quick-chat.js draws it).
export const WHEEL_PAGES = CHAT_GROUPS.map((group) => ({ ...group, presets: CHAT_PRESETS.filter((preset) => preset.group === group.id) }));
export const WHEEL_DEAD_ZONE = 40; // pixels from the middle where no slice is picked (letting go there sends nothing)

// The slice a pointer dx, dy pixels from the wheel's middle points at (y grows downward, as on a screen): 0 is the one at the top, then clockwise; null in the dead zone.
// Any distance past it counts, so a flick toward a slice picks it even when the pointer ends outside the wheel.
export function wheelSlice(dx, dy, count, deadZone = WHEEL_DEAD_ZONE) {
  if (!(count > 0) || !Number.isFinite(dx) || !Number.isFinite(dy) || Math.hypot(dx, dy) < deadZone) return null;
  const turn = (Math.atan2(dx, -dy) / (2 * Math.PI) + 1 + 0.5 / count) % 1; // (0 at the top, a quarter at the right; half a slice on, so a slice's middle is its own)
  return Math.floor(turn * count) % count;
}

// The page `step` pages on from `page`, round and round.
export const flipPage = (page, step, count) => (count > 0 ? (((page + step) % count) + count) % count : 0);

// The middle of a wheel `radius` wide opened at `point`, moved in so all of it is inside a window `width` by `height` (`margin` from each edge); the window's middle with no point.
export function wheelCentre(point, radius, width, height, margin = 8) {
  const place = (value, size) => (size < 2 * (radius + margin) ? size / 2 : Math.max(radius + margin, Math.min(value, size - radius - margin)));
  const x = Number.isFinite(point?.x) ? point.x : width / 2;
  const y = Number.isFinite(point?.y) ? point.y : height / 2;
  return { x: place(x, width), y: place(y, height) };
}

const byId = new Map(CHAT_PRESETS.map((preset) => [preset.id, preset]));
export const chatText = (id) => byId.get(id)?.text ?? null;

// The history line: "said “GG”" (the history puts the player's name in front).
export const chatLine = (text) => `said “${text}”`;

// A stored say as { id, text, at }, or null when it is missing, damaged or not one of ours.
export function readSay(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const text = chatText(raw.i);
  return text !== null && Number.isFinite(raw.at) ? { id: raw.i, text, at: raw.at } : null;
}

// The says to show now, from every player's public branch (the sender's own included, so their bubble comes from the database like everyone else's):
// one newer than the last one this page saw from that player, and no older than SAY_FRESH_MS by the database's clock (`now`; while it is not known, null,
// nothing is looked at, so nothing is lost). `seen` is the page's own Map of uid -> the time of the last say it saw, kept from call to call.
export function newSays(seen, branches, { match = null, now = null } = {}) {
  const found = [];
  if (!Number.isFinite(now)) return found;
  for (const [uid, branch] of Object.entries(branches ?? {})) {
    if (match !== null && branch?.match !== match) continue;
    const said = readSay(branch?.say);
    if (!said || said.at <= (seen.get(uid) ?? -Infinity)) continue;
    seen.set(uid, said.at);
    if (said.at >= now - SAY_FRESH_MS) found.push({ uid, ...said });
  }
  return found;
}
