// Sleeves and playmats (rules batch 5, `tables/{code}/look/{uid} = { sl?, mat? }`; Kevin, 2026-12-08: "my own sleeves and playmats that the other players see").
// Plain logic, no browser code, so Node tests can load it (scripts/test-look.mjs). The page shrinks a picture on a canvas (frontend/src/look-pictures.js) and stores it
// as a WebP or JPEG data URL; these are the same limits the database rules check, so the page never sends what the database refuses.
//   sl   the sleeve: the back of this player's cards, at most SLEEVE_MAX characters, set only while the table is in the lobby (the rules refuse a change in a match).
//   mat  the playmat: under this player's battlefield, at most MAT_MAX characters, any time.
// Never SVG or PNG: a drawn picture can hold script or be huge, and the rules accept only these two kinds.

export const SLEEVE_MAX = 60000;
export const MAT_MAX = 280000;
export const LIMITS = { sl: SLEEVE_MAX, mat: MAT_MAX };
// The rules' pattern, character for character (backend/database.rules.json, look/$uid/sl and mat).
const PICTURE = /^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;

// The size each picture is drawn at before it is stored. A sleeve is a card (488 by 680 is Scryfall's normal size; half of it is plenty for a card on the table).
// A playmat is wide like a battlefield: at most 1600 by 900, keeping the picture's own shape.
export const SLEEVE_SIZE = { width: 244, height: 340 };
export const MAT_BOX = { width: 1600, height: 900 };
// The qualities tried, best first, until the picture fits its limit; then the picture is drawn smaller (SHRINK) and tried again, at most SHRINK_STEPS times.
export const QUALITIES = [0.86, 0.76, 0.66, 0.56, 0.46];
export const SHRINK = 0.8;
export const SHRINK_STEPS = 4;

// True when `text` is a picture the database accepts for `key` ('sl' or 'mat').
export function goodPicture(key, text) {
  return typeof text === 'string' && key in LIMITS && text.length <= LIMITS[key] && PICTURE.test(text);
}

// What a player stored, read safely: { sl, mat }, each a picture or null (a damaged or unknown entry is left out, never shown).
export function readLook(raw) {
  const look = raw && typeof raw === 'object' ? raw : {};
  return { sl: goodPicture('sl', look.sl) ? look.sl : null, mat: goodPicture('mat', look.mat) ? look.mat : null };
}

// Every member's look from the table's `look` branch: Map uid -> { sl, mat }, only for the uids in `members` (a stranger's entry can't exist, but is skipped anyway).
// hideOthers (Settings, "Show other players' sleeves and playmats" off): everyone but `me` shows the plain card back and no playmat.
export function looksOf(branch, members, { me = null, hideOthers = false } = {}) {
  const looks = new Map();
  const all = branch && typeof branch === 'object' ? branch : {};
  for (const uid of Object.keys(members ?? {})) {
    if (hideOthers && uid !== me) continue;
    const look = readLook(all[uid]);
    if (look.sl || look.mat) looks.set(uid, look);
  }
  return looks;
}

// The size to draw a picture of width by height at: a sleeve is always SLEEVE_SIZE (the whole picture stretched to it since log entry 511); a playmat fits inside MAT_BOX,
// never made larger than it is. Whole pixels, at least 1.
export function drawSize(key, width, height) {
  if (key === 'sl') return { ...SLEEVE_SIZE };
  const w = Math.max(1, Number(width) || 1), h = Math.max(1, Number(height) || 1);
  const scale = Math.min(1, MAT_BOX.width / w, MAT_BOX.height / h);
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

// The part of a width by height picture that fills a box of the given shape without stretching (the middle of it, as CSS object-fit: cover does): { x, y, width, height }.
// (Not used by the page since log entry 511, when sleeves became stretched to fill; kept with its tests in case a cut comes back.)
export function cutCover(width, height, box) {
  const w = Math.max(1, Number(width) || 1), h = Math.max(1, Number(height) || 1);
  const want = box.width / box.height;
  if (w / h > want) { const cutWidth = h * want; return { x: (w - cutWidth) / 2, y: 0, width: cutWidth, height: h }; }
  const cutHeight = w / want;
  return { x: 0, y: (h - cutHeight) / 2, width: w, height: cutHeight };
}

// The order of tries for one picture: every quality at the first size, then each smaller size. encode(size, quality) is the page's canvas; the first result that
// goodPicture accepts wins. Returns { url, size, quality, tries } or { url: null, tries } when nothing fits (the page then says the picture is too detailed).
export async function fitPicture(key, startSize, encode) {
  let tries = 0;
  let size = { ...startSize };
  for (let step = 0; step <= SHRINK_STEPS; step++) {
    for (const quality of QUALITIES) {
      tries++;
      const url = await encode(size, quality);
      if (goodPicture(key, url)) return { url, size, quality, tries };
      if (typeof url === 'string' && !url.startsWith('data:image/webp') && !url.startsWith('data:image/jpeg')) return { url: null, tries }; // (the browser can make neither kind)
    }
    size = { width: Math.max(1, Math.round(size.width * SHRINK)), height: Math.max(1, Math.round(size.height * SHRINK)) };
  }
  return { url: null, tries };
}

// The write for my look: in the lobby the whole entry (sleeve and playmat); in a match only the playmat path, so the sleeve the rules hold still stays as it is.
// Returns [path, value] pairs relative to the table, value null to delete.
export function lookWrites(me, { sl = null, mat = null }, { inLobby }) {
  if (inLobby) return [[`look/${me}`, sl || mat ? { ...(sl ? { sl } : {}), ...(mat ? { mat } : {}) } : null]];
  return [[`look/${me}/mat`, mat || null]];
}

// The style sheet that shows everyone's pictures (table.js puts it in one <style> element, frontend/src/styles/game-shell.css reads the values):
//   my sleeve on body, so my piles, my face-down cards and my hand's backs have it; my playmat on my battlefield only (in the Shared view my home on the table,
//   since there the whole table is my board); each other player's sleeve and playmat on their areas, found by their uid (.opponent[data-uid] in Seats and Grid,
//   [data-owner] for their cards, piles and home on the Shared view). A player with none gets the values unset on their areas, so mine never shows on theirs.
// A uid goes inside a selector, so only plain letters, digits, - and _ are used (Firebase's are); a picture passes goodPicture first, so nothing in url("...") can end it.
const UID = /^[A-Za-z0-9_-]{1,128}$/;
// How much of the table's color lies over a playmat: --mat-dim, from Settings' "Playmat opacity" (src/look-settings.js; Kevin, 2026-12-09, log entry 496: "as of now i can
// tell my playmat image isnt bright"), 45% when it is not set (opacity 55%, the look before the setting).
export const MAT_TINT = 'linear-gradient(color-mix(in srgb, var(--felt, #16181d) var(--mat-dim, 45%), transparent), color-mix(in srgb, var(--felt, #16181d) var(--mat-dim, 45%), transparent))';
const sleeveValues = (look) => (look?.sl && goodPicture('sl', look.sl) ? `--sleeve: url("${look.sl}"); --sleeve-shift: -99999px 0;` : '--sleeve: initial; --sleeve-shift: initial;');
const matValues = (look) => (look?.mat && goodPicture('mat', look.mat) ? `--mat: url("${look.mat}"); --mat-tint: ${MAT_TINT};` : '--mat: initial; --mat-tint: initial;');
export function lookStyleText(looks, me, uids) {
  const mine = looks.get(me);
  const rules = [`body { ${sleeveValues(mine)} }`, `body:not(.plane-on) #my-board > .battlefield, .plane-home.mine { ${matValues(mine)} }`];
  for (const uid of uids ?? []) {
    if (uid === me || !UID.test(uid)) continue;
    const look = looks.get(uid);
    rules.push(`:is(.opponent[data-uid="${uid}"], [data-owner="${uid}"]) { ${sleeveValues(look)} ${matValues(look)} }`);
  }
  return rules.join('\n');
}
