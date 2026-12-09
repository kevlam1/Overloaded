// Quick chat (Kevin, 2026-12-08: "Quick chat is great; consider a few more options too."): presets only, no free text, so nothing needs moderating.
// A player's last one is public/{uid}/say = { i: the preset's id, at: the database's time when written } (rules batch 5); the same write adds a line to their history.
// Every page shows a bubble by the sender for a few seconds: once per write, and not when it is old (a refresh, or a page that opens late). Plain logic, no browser code
// (scripts/test-quick-chat.mjs).

// Two groups: talking, and the game itself. Ids match the rules (^[a-z0-9-]{1,24}$); a page shows nothing for an id it does not know.
export const CHAT_PRESETS = [
  { id: 'hello', text: 'Hello!', group: 'talk' },
  { id: 'good-luck', text: 'Good luck', group: 'talk' },
  { id: 'nice', text: 'Nice!', group: 'talk' },
  { id: 'gg', text: 'GG', group: 'talk' },
  { id: 'ouch', text: 'Ouch', group: 'talk' },
  { id: 'oops', text: 'Oops', group: 'talk' },
  { id: 'lol', text: 'LOL', group: 'talk' },
  { id: 'thanks', text: 'Thanks', group: 'talk' },
  { id: 'well-played', text: 'Well played', group: 'talk' },
  { id: 'brb', text: 'Brb', group: 'talk' },
  { id: 'thinking', text: 'Thinking...', group: 'game' },
  { id: 'one-sec', text: 'One sec', group: 'game' },
  { id: 'wait', text: 'Wait!', group: 'game' },
  { id: 'go-ahead', text: 'Go ahead', group: 'game' },
  { id: 'respond', text: 'Respond?', group: 'game' },
  { id: 'no-responses', text: 'No responses', group: 'game' },
  { id: 'your-turn', text: 'Your turn', group: 'game' },
  { id: 'my-turn', text: 'My turn?', group: 'game' },
  { id: 'attacking-you', text: 'Attacking you', group: 'game' },
  { id: 'not-you', text: 'Not you', group: 'game' },
];
export const CHAT_GROUPS = [{ id: 'talk', title: 'Talk' }, { id: 'game', title: 'Game' }];
export const BUBBLE_MS = 4000; // how long a bubble shows
export const SAY_FRESH_MS = 10000; // older than this (by the database's clock) and it is not shown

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
