// Day and night (Kevin, 2026-12-08: "Not table "weather" but rather night/day for werewolves for example."). Plain JavaScript with no browser or network code, so Node tests can load it
// (scripts/test-day-night.mjs). The pages draw the light and ask the questions (frontend/src/day-night.js); this says what is so.
//
// The table's day or night is the Day/Night token. Scryfall's record (printed 2026-12-08 from the cached Default Cards file): name "Day // Night", layout "double_faced_token",
// two printings (tmid, tvow), faces "Day" and "Night", both with the type line "Card", the Night picture at the printing's /back/ address. Our token list keeps a token's front face
// only, so it lists this one as "Day" (type "Card"). A made one is named "Day // Night" and has a back face (b: 1, shared/zones.mjs createToken; read back the same way in
// shared/game-sync.mjs), so the card menu's "Flip double-faced card" turns it to Night, the picture is its back, and its name reads "Night".

export const DAY_NIGHT_NAME = 'Day // Night';
const NAMES = new Set(['Day', DAY_NIGHT_NAME]);
export const isDayNightToken = (card) => card?.tok === true && card.t === 'Card' && NAMES.has(card.n);

// Every Day/Night token on the table: `battlefields` is { uid: [card...] } in seat order (the same order on every page), and the answer is [{ owner, uid, night }] in that order.
// The first one counts, so every page agrees even if two were made at the same moment. A face-down one is not counted (it shows neither).
export function dayNightTokens(battlefields) {
  const found = [];
  for (const [owner, cards] of Object.entries(battlefields ?? {})) {
    for (const card of Array.isArray(cards) ? cards : []) if (isDayNightToken(card) && card.faceDown !== true) found.push({ owner, uid: card.uid, night: card.turned === true });
  }
  return found;
}

// The table's light: 'day', 'night', or null when no token is out.
export const lightOf = (token) => (token ? (token.night ? 'night' : 'day') : null);

// A card that turns with day and night: a two-sided card with Daybound among its keywords (the card list gives a werewolf both Daybound and Nightbound; 35 cards have a back,
// checked 2026-12-08; Werewhat has Daybound and no back face, so there is nothing to turn).
export const isDaybound = (card) => card?.b === 1 && Array.isArray(card.k) && card.k.includes('Daybound') && card.faceDown !== true && card.tok !== true;

// The cards (of `cards`, one player's battlefield) whose face does not match the light: at night the ones still showing their front, by day the ones showing their back. Their uids.
export function dayboundToTurn(cards, light) {
  if (light !== 'day' && light !== 'night') return [];
  return (Array.isArray(cards) ? cards : []).filter((card) => isDaybound(card) && (card.turned === true) !== (light === 'night')).map((card) => card.uid);
}

// What a page should do when it looks again. `before` is what it saw last ({ light, daybound: [uid...] }, or undefined for its first look, such as a refresh or a late join,
// which asks nothing), `light` the light now and `cards` its own battlefield. The answer: { light, daybound, turn: [uid...], place: bool, entered: [uid...] }.
//   turn: the light changed (day became night, night became day, or a token was put out) and these of my cards don't match it.
//   entered: no change of light, but these daybound cards of mine are new and don't match it (it is night and one comes in on its front: "it enters transformed").
//   place: a daybound card of mine is new and there is no token out ("it becomes day"): offer to put the token out.
export function dayNightLook(before, light, cards) {
  const daybound = (Array.isArray(cards) ? cards : []).filter(isDaybound).map((card) => card.uid);
  const now = { light, daybound, turn: [], place: false, entered: [] };
  if (before === undefined) return now;
  const fresh = daybound.filter((uid) => !before.daybound.includes(uid));
  if (light !== before.light && light !== null) now.turn = dayboundToTurn(cards, light);
  else if (light !== null) now.entered = dayboundToTurn(cards.filter((card) => fresh.includes(card.uid)), light);
  if (light === null && fresh.length > 0) now.place = true;
  return now;
}

// The words of the question and of the history line, for `count` cards becoming `light`.
export function turnWords(light, count, name = '') {
  const what = count === 1 && name ? name : `your ${count} daybound card${count === 1 ? '' : 's'}`;
  return light === 'night'
    ? { title: 'It is night', message: `Turn ${what} to the night side?`, confirm: count === 1 ? 'Turn it' : 'Turn them', done: count === 1 ? 'Turned 1 card to night.' : `Turned ${count} cards to night.` }
    : { title: 'It is day', message: `Turn ${what} back to the day side?`, confirm: count === 1 ? 'Turn it' : 'Turn them', done: count === 1 ? 'Turned 1 card to day.' : `Turned ${count} cards to day.` };
}
