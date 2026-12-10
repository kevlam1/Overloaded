// The mana a land makes when it is tapped (Kevin, 2026-12-09: "Work on adding the tapping land adds to mana tracker"; lands only, a small color picker for a land that can make more
// than one; log entry 485). Plain JavaScript with no browser or network code: the card list build (scripts/lib/card-list.mjs) and Node tests use it.
//
// Scryfall's produced_mana lists colors but not amounts (Ancient Tomb says ["C"] and makes two; Simic Growth Chamber says ["G","U"] and makes both at once), so the build reads each
// "{T}: Add ..." ability of the land's rules text instead. A choice is a string of mana letters made at once: "G", "GU" (both), "CC" (two colorless). A land with several choices
// (Tropical Island: "G" or "U"; a pain land: "C", "W" or "U") asks which. An amount that depends on the game ("for each", "equal to", X) or on other lands ("any type that a land
// you control could produce") gives no choice from that ability: the player adds it by hand.
export const MANA_LETTERS = ['W', 'U', 'B', 'R', 'G', 'C'];
const SYMBOLS = /^(?:\{[WUBRGC]\})+$/;
const COUNT = { one: 1, two: 2, three: 3 };
const VARIABLE = /for each|equal to|\bX\b|any type|amount|combination/;

// A reminder in parentheses is dropped, except the one a basic land's rules are written in: "({T}: Add {G}.)".
const unwrap = (text) => String(text ?? '').replace(/\(([^()]*)\)/g, (whole, inner) => (/\{T\}[^:]*:\s*Add /.test(inner) ? inner : ''));

// One piece of an "Add" ability ("{G}", "{C}{C}", "one mana of any color"; "{W} or one mana of the chosen color" is split at "or"): its choices, or null when it is not one this reads.
// A land that chose a color as it entered (a Thriving land, Shimmerdrift Vale) offers all five: the page does not know which color was chosen.
const ANY = MANA_LETTERS.slice(0, 5);
function piecesOf(piece) {
  if (SYMBOLS.test(piece)) return [piece.replace(/[{}]/g, '')];
  const same = /^(one|two|three) mana of any one color$/.exec(piece);
  if (same) return ANY.map((letter) => letter.repeat(COUNT[same[1]]));
  if (/^one mana of (?:any color|the chosen color|either of the circled colors)\b/.test(piece)) return [...ANY];
  return null;
}

// The choices of one face: its type line must have Land. [] when it makes no mana this way.
export function landManaChoices(typeLine, text) {
  if (!/\bLand\b/.test(String(typeLine ?? ''))) return [];
  const choices = [];
  const add = (choice) => { if (choice && !choices.includes(choice)) choices.push(choice); };
  for (const line of unwrap(text).split('\n')) {
    const ability = /^([^:]*\{T\}[^:]*):\s*Add (.*?)\.["”]?(?:\s|$)/.exec(line.trim()); // (a quote may close it: Dryad Arbor's 'it has "{T}: Add {G}."')
    if (!ability) continue;
    const what = ability[2].trim();
    if (VARIABLE.test(what)) continue;
    const found = what.split(/,\s*(?:or\s+)?|\s+or\s+/).map(piecesOf);
    if (found.every(Boolean)) for (const choice of found.flat()) add(choice);
  }
  return choices;
}

// Is a choice well formed (as the page reads it from the card list)? One to six mana letters.
export const isManaChoice = (choice) => typeof choice === 'string' && /^[WUBRGC]{1,6}$/.test(choice);

// ---- mana from more than lands (Dec 9 pick; Kevin, 2026-12-09, log entry 505: "sure" to the plan of entry 504) ----
// A mana rock or a mana creature: an artifact or creature face (not a land: those are landManaChoices) with a "{T}: Add ..." ability. Read from the Oracle file on 2026-12-09:
// of 767 such faces, 605 cost only {T}, 31 also a generic amount ("{1}, {T}": a Signet), 20 sacrifice it ("{T}, Sacrifice this artifact": Lotus Petal) and 15 both. Only those
// costs are read; any other (life, counters, tapping another creature, colored mana) leaves the ability to be added by hand, like an amount that depends on the game.
// Returns { choices, cost, sac } (cost: the generic mana it also needs, sac: it is sacrificed), or null. When a card has several, the ones that cost only {T} win.
const SACRIFICE_SELF = /^Sacrifice this (?:artifact|creature)$/;
export function manaAbilityOf(typeLine, text) {
  const type = String(typeLine ?? '');
  if (/\bLand\b/.test(type) || !/\b(?:Artifact|Creature)\b/.test(type)) return null;
  const found = [];
  for (const line of unwrap(text).split('\n')) {
    const ability = /^([^:]*):\s*Add (.*?)\.["”]?(?:\s|$)/.exec(line.trim());
    if (!ability) continue;
    const parts = ability[1].split(/,\s*/);
    if (!parts.includes('{T}')) continue;
    let cost = 0;
    let sac = false;
    let readable = true;
    for (const part of parts) {
      const generic = /^\{(\d{1,2})\}$/.exec(part);
      if (part === '{T}') continue;
      if (generic) cost += Number(generic[1]);
      else if (SACRIFICE_SELF.test(part)) sac = true;
      else readable = false;
    }
    const what = ability[2].trim();
    if (!readable || VARIABLE.test(what)) continue;
    const pieces = what.split(/,\s*(?:or\s+)?|\s+or\s+/).map(piecesOf);
    if (pieces.every(Boolean)) found.push({ cost, sac, choices: pieces.flat() });
  }
  if (!found.length) return null;
  const best = found.find((ability) => ability.cost === 0 && !ability.sac) ?? found[0];
  const choices = [];
  for (const ability of found) if (ability.cost === best.cost && ability.sac === best.sac) for (const choice of ability.choices) if (!choices.includes(choice)) choices.push(choice);
  return { choices, cost: best.cost, sac: best.sac };
}

// The two tokens that tap for mana (a token keeps only its name and type line, not its rules): a Treasure ("{T}, Sacrifice this token: Add one mana of any color") and a
// Powerstone ("{T}: Add {C}", for artifacts only, which the page does not check).
export function tokenManaOf(card) {
  if (card?.tok !== true) return null;
  const type = `${card.t ?? ''} ${card.n ?? ''}`;
  if (/\bTreasure\b/.test(type)) return { choices: [...ANY], cost: 0, sac: true };
  if (/\bPowerstone\b/.test(type)) return { choices: ['C'], cost: 0, sac: false };
  return null;
}

// What tapping one of my cards can make, as it shows now: { choices, cost, sac, creature } or null. `entry` is its card list entry: a land's choices are mn and bmn; a rock's
// or a creature's are mn with mk (the generic cost) and ms (1: sacrificed), front face only. A creature that is also a land (Dryad Arbor) counts as a land.
export function manaSourceOf(entry, card) {
  const token = tokenManaOf(card);
  if (token) return { ...token, creature: false };
  const back = card?.turned === true;
  const choices = manaChoicesFor(entry, back);
  if (!choices.length) return null;
  const type = String(entry?.t ?? '');
  const land = back || /\bLand\b/.test(type.split('//')[0]);
  if (land) return { choices, cost: 0, sac: false, creature: false };
  const cost = Number.isInteger(entry?.mk) && entry.mk > 0 ? entry.mk : 0;
  return { choices, cost, sac: entry?.ms === 1, creature: /\bCreature\b/.test(type.split('//')[0]) };
}

// Which mana pays a generic cost from the mana box `pool` ({ W, U, B, R, G, C }): colorless first, then the color I have most of (W U B R G on a tie). null when the box has too little.
export function payGeneric(pool, amount) {
  if (!Number.isInteger(amount) || amount <= 0) return {};
  const left = Object.fromEntries(MANA_LETTERS.map((letter) => [letter, Number.isInteger(pool?.[letter]) && pool[letter] > 0 ? pool[letter] : 0]));
  if (Object.values(left).reduce((sum, n) => sum + n, 0) < amount) return null;
  const paid = {};
  for (let n = 0; n < amount; n++) {
    const letter = left.C > 0 ? 'C' : MANA_LETTERS.slice(0, 5).reduce((most, each) => (left[each] > left[most] ? each : most), 'W');
    left[letter] -= 1;
    paid[letter] = (paid[letter] ?? 0) + 1;
  }
  return paid;
}

// The choices for the face a card shows: `entry` is its card list entry (mn for the front, bmn for the back), `back` true when it shows its back face.
export function manaChoicesFor(entry, back = false) {
  const list = back ? entry?.bmn : entry?.mn;
  return Array.isArray(list) ? list.filter(isManaChoice) : [];
}

// A choice as counts per color: "CC" -> { C: 2 }, "GU" -> { G: 1, U: 1 }.
export function manaCounts(choice) {
  const counts = {};
  for (const letter of isManaChoice(choice) ? choice : '') counts[letter] = (counts[letter] ?? 0) + 1;
  return counts;
}

// What one of my moves did to the taps of my battlefield (two snapshots of it, before and after): the cards it tapped (on the battlefield, untapped, before; a card that ARRIVES
// tapped makes no mana) and the uids it untapped (tapped before, untapped after: an Undo, or a land tapped by mistake). A face-down card is never one that was tapped for mana.
export function tapChanges(before, after) {
  const was = new Map((Array.isArray(before) ? before : []).filter((card) => card?.uid).map((card) => [card.uid, card]));
  const tapped = [];
  const untapped = [];
  for (const card of Array.isArray(after) ? after : []) {
    const old = was.get(card?.uid);
    if (!old) continue;
    if (card.tapped === true && old.tapped !== true && card.faceDown !== true) tapped.push(card);
    if (card.tapped !== true && old.tapped === true) untapped.push(card.uid);
  }
  return { tapped, untapped };
}

// Words for a choice, for the status line and the picker's labels: "G", "G and U", "2 C".
export function manaWords(choice) {
  const counts = manaCounts(choice);
  return Object.entries(counts).map(([letter, count]) => (count > 1 ? `${count} ${letter}` : letter)).join(' and ');
}

// The picker's symbols (log entries 492 and 494): sized from the land as it shows on screen, so they shrink when the board is zoomed out (Kevin: "zooming out keeps the mana
// symbol sizes which should not be the case"), about half the card's short side.
export const manaPickSize = (box) => Math.max(10, Math.round(0.32 * Math.min(box.width, box.height))); // (0.46 until log entry 495: "still too big")

// Where each symbol sits, from the land's middle: just clear of the card's edge, a symbol and a bit apart ("a little tighter and closer", Kevin, log entry 494), so more
// choices make a longer arc, which reaches further out once it would bend past 100 degrees; above the card, or below it when there is no room above.
// Exported for the unit test (scripts/test-land-mana.mjs); frontend/src/tap-mana.js draws them.
export function arcPlaces(count, middle = { x: 0, y: 10000 }, box = { width: 100, height: 140 }, size = manaPickSize(box)) {
  if (count < 1) return [];
  const apart = size * 1.12; // centre to centre along the arc
  const clear = box.height / 2 + size / 2 + size * 0.15; // the card's edge, half a symbol and a small gap
  const radius = count === 1 ? clear : Math.max(clear, (apart * (count - 1)) / ((100 * Math.PI) / 180));
  const span = count === 1 ? 0 : (apart * (count - 1)) / radius; // radians
  const up = middle.y - radius - size >= 8; // room above?
  const centre = up ? -Math.PI / 2 : Math.PI / 2;
  return Array.from({ length: count }, (_, index) => {
    const angle = count === 1 ? centre : centre - span / 2 + (span * index) / (count - 1);
    const x = Math.round(radius * Math.cos(angle));
    return { x: up ? x : -x, y: Math.round(radius * Math.sin(angle)) }; // (below, the order still reads left to right)
  });
}

