// Builds the card list the site serves (/data/cards.json) from Scryfall's bulk files. Plain Node 20.11+, no dependencies.
// The rules come from the audits in docs/scryfall.md (tokens in their own list later, no collectibles, no online-only
// cards, sorted by name so unchanged data gives identical bytes). A card in the list is { n, t, m, k, i }:
// name, type line, mana cost, keywords, and the Scryfall id of the default printing, the shape shared/card-match.mjs expects.
// A card that was printed under another title (Scryfall's flavor_name) also has `f`: the list of those titles.
import { TOP_COMMANDERS, rankedCommander } from '../../shared/top-commanders.mjs';
import { createReadStream } from 'node:fs';
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
import { printingValue, readPrintingValue, SET_CODE } from '../../shared/printings.mjs';
import { readRow } from '../../shared/card-prints.mjs';
import { foilSuffixOf } from '../../shared/foil-kinds.mjs';
import { mentionsTrackers } from '../../shared/trackers.mjs';
import { entryFromRecord } from '../../shared/card-rules.mjs';
import { rowFromRecord } from '../../shared/card-rulings.mjs';
import { TokenCollector } from '../../shared/card-tokens.mjs';
import { landManaChoices, manaAbilityOf } from '../../shared/land-mana.mjs';

const byCodeUnits = (a, b) => (a < b ? -1 : a > b ? 1 : 0); // code units, not locale

export const NOT_IN_DECKS = new Set(['art_series', 'vanguard', 'planar', 'scheme']);
export const TOKENISH = new Set(['token', 'double_faced_token', 'emblem']);
// The list had 33,974 cards on 2026-10-26. A build that finds far fewer means Scryfall changed something, so it
// refuses to publish instead of shipping a broken site.
export const MIN_CARDS = 30000;
export const MAX_SHRINK = 0.05; // refuse a list more than 5% smaller than the last good one
export const MUST_HAVE = ['Sol Ring', 'Lightning Bolt', 'Island', 'Delver of Secrets // Insectile Aberration'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// The id that names a card across all its printings (double-faced cards keep it on the faces).
export const oracleIdOf = (record) => record.oracle_id ?? record.card_faces?.[0]?.oracle_id;

// Could a decklist name this record? No art cards, vanguards, planes, schemes, tokens, emblems, `front_card` records or
// collectibles (set_type memorabilia). Online-only cards are decided separately, from the printings.
export function isDeckCandidate(record) {
  return !NOT_IN_DECKS.has(record.layout) && !TOKENISH.has(record.layout) && record.layout !== 'front_card' && record.set_type !== 'memorabilia';
}

// The cost of a double-faced card is on its faces, not on the record; a land has none.
// alternateNames: other titles printed on some printing of this card (Scryfall's `flavor_name`, for example a Secret Lair
// title). Only cards that have some get an `f` field, so the other entries are exactly what they were before.
// alternateIds: the id of the printing that carries each of those titles (same order), `fp` in the entry, so a card found by
// a title can show that printing's picture. Both are always written together by the build.
// pt (list format 4): the printed power and toughness as Scryfall writes them, 'power/toughness' ("2/2", "*/1+*"), from the record or, for a
// double-faced card, from its front face (the same face the type line and cost describe). Only cards that have both get the field.
const statsText = (power, toughness) => (typeof power === 'string' && power !== '' && typeof toughness === 'string' && toughness !== '' ? power + '/' + toughness : null);
export function printedStats(record) {
  return statsText(record.power ?? record.card_faces?.[0]?.power, record.toughness ?? record.card_faces?.[0]?.toughness);
}

// b and bpt (list format 5): a card has a back face to turn over when its two faces carry their own pictures and the card
// itself has none (checked 2026-11-06 on the Oracle file: transform 394 and modal_dfc 99; split, adventure, prepare and
// flip cards have one picture for the whole card, so they have no back). `reversible_card` is a printing layout (the same
// card with art on both sides), not a second face. `b` is 1; the back's type line is already in `t` after " // ".
// `bpt` is the back face's power and toughness, only when it has both.
export function hasBackFace(record) {
  const faces = record.card_faces;
  return record.layout !== 'reversible_card' && Array.isArray(faces) && faces.length === 2 && !('image_uris' in record) && faces.every((face) => face && typeof face.image_uris === 'object' && face.image_uris !== null);
}

// ci and gc (list format 9), from Scryfall's own fields (checked on the Oracle file on 2026-11-10: every one of 39,287 records has `game_changer`, 53 of them true, and `color_identity`, a list of W U B R G):
// ci is the card's color identity as letters in the order W U B R G ("WU"), only for a card that has one; gc is 1 for a card on Wizards' Game Changers list (it is what the bracket guess counts).
const IDENTITY_ORDER = ['W', 'U', 'B', 'R', 'G'];
export function colorIdentity(record) {
  return Array.isArray(record.color_identity) ? IDENTITY_ORDER.filter((color) => record.color_identity.includes(color)).join('') : '';
}

export function toEntry(record, alternateNames = [], alternateIds = []) {
  const entry = { n: record.name, t: record.type_line, m: record.mana_cost ?? record.card_faces?.[0]?.mana_cost ?? '', k: record.keywords ?? [], i: record.id };
  const stats = printedStats(record);
  if (stats) entry.pt = stats;
  // lo (list format 17, 2026-12-03 feedback): a planeswalker's printed loyalty, a whole number, from the record or its front face (none for "X" or "*")
  const loyalty = record.loyalty ?? record.card_faces?.[0]?.loyalty;
  if (typeof loyalty === 'string' && /^\d{1,2}$/.test(loyalty)) entry.lo = Number(loyalty);
  const identity = colorIdentity(record);
  if (identity) entry.ci = identity;
  if (record.game_changer === true) entry.gc = 1;
  if (hasBackFace(record)) {
    entry.b = 1;
    const back = statsText(record.card_faces[1].power, record.card_faces[1].toughness);
    if (back) entry.bpt = back;
    // md (list format 6): a MODAL card, which can be played as either face (a spell on the front and a land on the back, 99 cards).
    // A transform card has a back too but can only be played as its front.
    if (record.layout === 'modal_dfc') entry.md = 1;
  }
  // mn and bmn (list format 18, 2026-12-09, log entry 485): the mana a land makes when tapped, read from its rules text (shared/land-mana.mjs), for the front face and for a back face
  // that is a land. A choice is the mana made at once ("G", "GU", "CC"); a land with several asks which. Only lands with at least one choice get the field.
  const faces = Array.isArray(record.card_faces) ? record.card_faces : [];
  const front = record.oracle_text === undefined && faces[0] ? faces[0] : record;
  const frontMana = landManaChoices(front.type_line ?? record.type_line, front.oracle_text);
  if (frontMana.length) entry.mn = frontMana;
  // (list format 20, 2026-12-09, log entry 505) a mana rock or a mana creature: mn on its front face too, with mk (the generic mana it also costs, a Signet's 1) and ms (1: it is
  // sacrificed, Lotus Petal)
  const rock = frontMana.length ? null : manaAbilityOf(front.type_line ?? record.type_line, front.oracle_text);
  if (rock?.choices.length) { entry.mn = rock.choices; if (rock.cost > 0) entry.mk = rock.cost; if (rock.sac) entry.ms = 1; }
  if (entry.b === 1) {
    const backMana = landManaChoices(faces[1].type_line, faces[1].oracle_text);
    if (backMana.length) entry.bmn = backMana;
  }
  // tk (list format 19, 2026-12-09, log entry 487): 1 when any face's rules text mentions a dungeon, the initiative or the Ring (shared/trackers.mjs), so the table shows its Dungeon and Ring button
  if ([record.oracle_text, ...faces.map((face) => face?.oracle_text)].some((text) => mentionsTrackers(text))) entry.tk = 1;
  if (alternateNames.length) {
    entry.f = alternateNames;
    if (alternateIds.length === alternateNames.length && alternateIds.every((id) => typeof id === 'string')) entry.fp = alternateIds;
  }
  return entry;
}

// What the Default Cards file (every printing) says about each card: has it any printing, and is any of them not digital?
// A card is online-only only when EVERY printing is digital. "No paper printing" is not enough (preview cards of unreleased
// sets have none), and a card with no printings at all is NOT online-only: the printings file may simply be older than the
// card file, and dropping a paper card is worse than keeping an online one.
export class PrintingSummary {
  constructor() { this.seen = new Set(); this.nonDigital = new Set(); this.alternate = new Map(); this.records = []; this.picks = []; this.setNames = new Map(); }
  add(printing) {
    const id = oracleIdOf(printing);
    if (!id) return;
    this.seen.add(id);
    // Every printing a decklist could name: the set, the collector number, the printing's own id and the card it belongs to.
    // Digital ones too (a player may paste an Arena or MTGO set code), and collectors' ones (memorabilia sets such as
    // Collectors' Edition or the 30th Anniversary: 2,707 printings of cards in the list on 2026-10-29, the same cards with
    // other art). Which are kept is decided later, when the list is known (printingFiles): only printings of a card in the
    // list, so a token, an art card or a card that is not in the list has none.
    if (typeof printing.set === 'string' && typeof printing.collector_number === 'string' && typeof printing.id === 'string') {
      this.records.push([printing.set, printing.collector_number, printing.id, id, foilSuffixOf(printing)]);
    }
    if (printing.digital) return;
    this.nonDigital.add(id);
    // The printings a player can choose between for a card (shared/card-prints.mjs): paper ones with a real picture. Which language and in what order is decided in cardPrints().
    if (typeof printing.set === 'string' && typeof printing.collector_number === 'string' && typeof printing.id === 'string' && typeof printing.released_at === 'string' && printing.image_status !== 'placeholder' && printing.image_status !== 'missing') {
      this.picks.push([id, printing.set, printing.collector_number, printing.id, printing.released_at, printing.lang === 'en', foilSuffixOf(printing)]);
      const known = this.setNames.get(printing.set);
      if (typeof printing.set_name === 'string' && printing.set_name && (!known || printing.released_at < known[1])) this.setNames.set(printing.set, [printing.set_name, printing.released_at]);
    }
    // `name` is always the card's real name, in English, even on a printing in another language; the title printed on the
    // card, when it differs, is `flavor_name` (on the record, or on each face of a double-faced card).
    for (const title of [printing.flavor_name, ...(printing.card_faces ?? []).map((face) => face.flavor_name)]) {
      if (typeof title !== 'string' || !title.trim()) continue;
      if (!this.alternate.has(id)) this.alternate.set(id, new Map());
      // Which printing carries the title, for its own picture. Several can: the smallest id is taken, so the same data
      // always gives the same list.
      const titles = this.alternate.get(id);
      if (!titles.has(title) || printing.id < titles.get(title)) titles.set(title, printing.id);
    }
  }
  isOnlineOnly(oracleId) { return this.seen.has(oracleId) && !this.nonDigital.has(oracleId); }
  // The alternate titles of a card, sorted by code unit so the same data always gives the same bytes.
  alternateNames(oracleId) { return [...(this.alternate.get(oracleId)?.keys() ?? [])].sort(byCodeUnits); }
  // The id of the printing that carries each title, in the same order as alternateNames.
  alternateIds(oracleId) { return this.alternateNames(oracleId).map((title) => this.alternate.get(oracleId).get(title)); }
  // The per-set files: { set: { collector number: printing id + card key } }, only for the cards in the list.
  // `names` maps a kept card's oracle id to its name in the list. Sets and numbers are in a fixed order, so the same data
  // is always the same bytes.
  printingFiles(names) {
    const sets = new Map();
    for (const [set, number, id, oracleId, suffix] of this.records) {
      const name = names.get(oracleId);
      if (name === undefined) continue;
      if (!sets.has(set)) sets.set(set, new Map());
      sets.get(set).set(number, printingValue(id, name, suffix));
    }
    const files = {};
    for (const set of [...sets.keys()].sort(byCodeUnits)) {
      files[set] = {};
      for (const number of [...sets.get(set).keys()].sort(byCodeUnits)) files[set][number] = sets.get(set).get(number);
    }
    return files;
  }
  // Every printing of each card in the list, for choosing the art: { sets: { code: [name, first release] }, cards: { name: [[set, number, id, year], ...] } }. A card's printings are paper ones with a real picture, newest first,
  // then by set code and number; English ones, or all of them for a card with no English printing. Names and sets are in code-unit order so the same data is always the same bytes. `names` maps an oracle id to the card's name.
  cardPrints(names) {
    const byCard = new Map();
    for (const [oracleId, set, number, id, released, english, suffix] of this.picks) {
      const name = names.get(oracleId);
      if (name === undefined) continue;
      if (!byCard.has(name)) byCard.set(name, []);
      byCard.get(name).push({ set, number, id, released, english, suffix });
    }
    const cards = {};
    const used = new Set();
    for (const name of [...byCard.keys()].sort(byCodeUnits)) {
      let list = byCard.get(name);
      if (list.some((printing) => printing.english)) list = list.filter((printing) => printing.english);
      list.sort((a, b) => byCodeUnits(b.released, a.released) || byCodeUnits(a.set, b.set) || byCodeUnits(a.number, b.number) || byCodeUnits(a.id, b.id));
      const rows = [];
      const seenIds = new Set();
      for (const printing of list) {
        const row = [printing.set, printing.number, printing.id, printing.released.slice(0, 4), ...(printing.suffix ? [printing.suffix] : [])];
        if (seenIds.has(printing.id) || !readRow(row)) continue;
        seenIds.add(printing.id);
        rows.push(row);
        used.add(printing.set);
      }
      if (rows.length) cards[name] = rows;
    }
    const sets = {};
    for (const code of [...used].sort(byCodeUnits)) if (this.setNames.has(code)) sets[code] = this.setNames.get(code);
    return { sets, cards };
  }
}

const byNameThenId = (a, b) => (a.n < b.n ? -1 : a.n > b.n ? 1 : a.i < b.i ? -1 : a.i > b.i ? 1 : 0); // code units, not locale

// oracleRecords: the Oracle Cards records (any order). printings: a PrintingSummary. Returns the sorted list.
export function buildList(oracleRecords, printings) {
  const list = [];
  const ranked = []; // [edhrec_rank, entry] of the commander candidates (shared/top-commanders.mjs)
  for (const record of oracleRecords) {
    if (!isDeckCandidate(record) || printings.isOnlineOnly(oracleIdOf(record))) continue;
    const entry = toEntry(record, printings.alternateNames(oracleIdOf(record)), printings.alternateIds(oracleIdOf(record)));
    list.push(entry);
    if (rankedCommander(record)) ranked.push([record.edhrec_rank, entry]);
  }
  markTopCommanders(ranked);
  return list.sort(byNameThenId);
}

// `cr` (list format 15): the best TOP_COMMANDERS legendary creatures by Scryfall's edhrec_rank, 1 the most played (ties by name, so the same data is the same bytes).
// ranked: [edhrec_rank, entry] of every commander candidate (shared/top-commanders.mjs rankedCommander). Used by buildList and by the build from the bulk files.
export function markTopCommanders(ranked) {
  ranked.sort((a, b) => a[0] - b[0] || byNameThenId(a[1], b[1])).slice(0, TOP_COMMANDERS).forEach(([, entry], index) => { entry.cr = index + 1; });
}

// The exact bytes served. No spaces, so the same list is always the same bytes (and gets the same ETag).
export const serializeList = (list) => JSON.stringify(list);
export const serializePrintings = (files) => JSON.stringify(files);
export const serializePrints = (prints) => JSON.stringify(prints);
export const serializeRulings = (rulings) => JSON.stringify(rulings); // (the rulings of every card, { cards: { name: [[date, source, text], ...] } }, split into /data/rulings/XX.json when published: shared/card-rulings.mjs)
export const serializeRules = (rules) => JSON.stringify(rules); // (the rules of every card, { cards: { name: entry } }, split into /data/rules/XX.json when published: shared/card-rules.mjs)

// A build that finds far fewer printings than this (there were 109,475 on 2026-10-29) means Scryfall changed something.
export const MIN_PRINTINGS = 80000;
export const MIN_PRINTING_SETS = 500;

// Everything that must be true before the printing files are published. Returns a list of problems; empty means fine.
export function validatePrintings(files, { minPrintings = MIN_PRINTINGS, minSets = MIN_PRINTING_SETS, previousCount = null } = {}) {
  if (!files || typeof files !== 'object' || Array.isArray(files)) return ['the printings are not an object of sets'];
  const problems = [];
  const sets = Object.keys(files);
  let count = 0; let badSets = 0; let badValues = 0; let badNumbers = 0;
  for (const set of sets) {
    const file = files[set];
    if (!SET_CODE.test(set) || !file || typeof file !== 'object' || Array.isArray(file)) { badSets++; continue; }
    for (const number of Object.keys(file)) {
      count++;
      if (number.length === 0 || number.length > 30 || /[\s/\\]/.test(number)) badNumbers++;
      if (!readPrintingValue(file[number])) badValues++;
    }
  }
  if (sets.length < minSets) problems.push(`only ${sets.length} sets, fewer than the minimum of ${minSets}`);
  if (count < minPrintings) problems.push(`only ${count} printings, fewer than the minimum of ${minPrintings}`);
  if (previousCount && count < previousCount * (1 - MAX_SHRINK)) problems.push(`${count} printings is more than ${MAX_SHRINK * 100}% fewer than the last good build (${previousCount})`);
  if (badSets) problems.push(`${badSets} sets have a code that is not a set code, or no printings`);
  if (badNumbers) problems.push(`${badNumbers} printings have a collector number that is empty, too long, or holds a space or slash`);
  if (badValues) problems.push(`${badValues} printings are not a printing id with a card key`);
  if (sets.some((set, index) => index > 0 && sets[index - 1] > set)) problems.push('the sets are out of order');
  return problems.slice(0, 20);
}

// How many printings and sets, for the build's log and its record.
export const countPrintings = (files) => ({ sets: Object.keys(files).length, printings: Object.values(files).reduce((sum, file) => sum + Object.keys(file).length, 0) });

// Everything that must be true before a list is published. Returns a list of problems; empty means fine.
const PRINTED_STATS = /^[^/]{1,8}[/][^/]{1,8}$/;

export function validateList(list, { minCards = MIN_CARDS, previousCount = null, mustHave = MUST_HAVE } = {}) {
  const problems = [];
  if (!Array.isArray(list)) return ['the list is not an array'];
  if (list.length < minCards) problems.push(`only ${list.length} cards, fewer than the minimum of ${minCards}`);
  if (previousCount && list.length < previousCount * (1 - MAX_SHRINK)) problems.push(`${list.length} cards is more than ${MAX_SHRINK * 100}% fewer than the last good list (${previousCount})`);
  const ids = new Set();
  let badEntries = 0; let badIds = 0; let unsorted = 0;
  for (let index = 0; index < list.length; index++) {
    const e = list[index];
    const fine = e && typeof e.n === 'string' && e.n.length > 0 && typeof e.t === 'string' && typeof e.m === 'string' && Array.isArray(e.k) && e.k.every((word) => typeof word === 'string');
    if (!fine) { badEntries++; continue; }
    // `pt` (format 4): printed power and toughness, two short pieces around one slash. A list in format 3 has none, and is still fine.
    if ('pt' in e && !(typeof e.pt === 'string' && PRINTED_STATS.test(e.pt))) { badEntries++; continue; }
    // `b` and `bpt` (format 5): a back face to turn over, and its power and toughness (only with `b`). A list in format 4 has neither.
    if ('b' in e && e.b !== 1) { badEntries++; continue; }
    if ('lo' in e && !(Number.isInteger(e.lo) && e.lo >= 0 && e.lo <= 99)) { badEntries++; continue; } // (format 17)
    if ('bpt' in e && !(e.b === 1 && typeof e.bpt === 'string' && PRINTED_STATS.test(e.bpt))) { badEntries++; continue; }
    // `ci` and `gc` (format 9): the color identity and the Game Changers mark. A list in format 8 has neither, and is still fine.
    if ('ci' in e && !(typeof e.ci === 'string' && /^W?U?B?R?G?$/.test(e.ci) && e.ci.length > 0)) { badEntries++; continue; }
    if ('gc' in e && e.gc !== 1) { badEntries++; continue; }
    // `cr` (format 15): a top commander's rank, a whole number from 1 to TOP_COMMANDERS. A list in format 14 has none, and is still fine.
    if ('cr' in e && !(Number.isInteger(e.cr) && e.cr >= 1 && e.cr <= TOP_COMMANDERS)) { badEntries++; continue; }
    // `md` (format 6): a modal card, always together with `b`. A list in format 5 has none, and is still fine.
    if ('md' in e && !(e.md === 1 && e.b === 1)) { badEntries++; continue; }
    if ('f' in e && !(Array.isArray(e.f) && e.f.length > 0 && e.f.every((title) => typeof title === 'string' && title.length > 0))) { badEntries++; continue; }
    // `fp` (format 3): the printing that carries each title, one per title. A list in format 2 has none, and is still fine.
    if ('fp' in e && !('f' in e && Array.isArray(e.fp) && e.fp.length === e.f.length && e.fp.every((id) => typeof id === 'string' && UUID.test(id)))) { badEntries++; continue; }
    if (typeof e.i !== 'string' || !UUID.test(e.i)) badIds++;
    else if (ids.has(e.i)) problems.push(`duplicate id ${e.i} (${e.n})`);
    else ids.add(e.i);
    if (index > 0 && list[index - 1] && typeof list[index - 1].n === 'string' && byNameThenId(list[index - 1], e) > 0) unsorted++;
  }
  if (badEntries) problems.push(`${badEntries} entries are missing a name, type, cost or keywords`);
  if (badIds) problems.push(`${badIds} entries have an id that is not a Scryfall id`);
  if (unsorted) problems.push(`${unsorted} entries are out of order`);
  const names = new Set(list.map((e) => e && e.n));
  for (const name of mustHave) if (!names.has(name)) problems.push(`the card "${name}" is missing`);
  return problems.slice(0, 20);
}

// Reads a gzipped JSON Lines file one record at a time (the Default Cards file is 620 MB unpacked).
export async function* readJsonLines(path) {
  // `pipe` does not pass a read error (a missing file) on to the next stream, which would crash the process with an
  // unhandled error instead of failing this loop; so the error is handed on by hand.
  const file = createReadStream(path);
  const unzipped = createGunzip();
  file.on('error', (error) => unzipped.destroy(error));
  file.pipe(unzipped);
  const lines = createInterface({ input: unzipped, crlfDelay: Infinity });
  for await (const line of lines) if (line.trim()) yield JSON.parse(line);
}

// The rules of the two tracker cards that are not in the card list (list format 18, 2026-12-09, log entry 485): Undercity, the front of The Initiative's token (Oracle file), and The Ring,
// the front of the two-sided token "The Ring // The Ring Tempts You" (only in the Default file; its four abilities are its four lines), so the dungeon and Ring windows can show their full text (the token list cuts a text at 300 characters, which cut the Ring's fourth ability).
// The four other dungeons are cards of the list already, with their rules. Returns [name, rules entry] or null.
export function trackerRulesEntry(record) {
  if (!record || typeof record !== 'object' || (record.lang !== undefined && record.lang !== 'en')) return null;
  if (record.name === 'Undercity // The Initiative' && Array.isArray(record.card_faces) && record.card_faces[0]) return ['Undercity', entryFromRecord({ ...record.card_faces[0], name: 'Undercity', cmc: 0, legalities: {} })];
  if (record.name === 'The Ring // The Ring Tempts You' && Array.isArray(record.card_faces) && record.card_faces[0]) return ['The Ring', entryFromRecord({ ...record.card_faces[0], name: 'The Ring', cmc: 0, legalities: {} })];
  return null;
}

// Builds the list from two bulk files on disk. Returns { list, counts } where counts describe each filter step.
// Both files are read one record at a time and only the small entries are kept: the Oracle file is 200 MB unpacked and
// the Default file 620 MB, and a build machine should not need gigabytes of memory for a 4 MB list.
export async function buildFromFiles(oraclePath, defaultPath, rulingsPath = null) {
  const printings = new PrintingSummary();
  const counts = { printings: 0, oracleRecords: 0, notCandidates: 0, onlineOnly: 0, noPrintingsKept: 0, kept: 0 };
  const collector = new TokenCollector(); // the tokens and emblems (shared/card-tokens.mjs) come out of the same pass over the printings
  const trackerRules = new Map(); // the rules of Undercity and The Ring, which are not cards of the list (trackerRulesEntry)
  const keepTracker = (record) => { const found = trackerRulesEntry(record); if (found && !trackerRules.has(found[0])) trackerRules.set(found[0], found[1]); };
  for await (const printing of readJsonLines(defaultPath)) { printings.add(printing); collector.add(printing); keepTracker(printing); counts.printings++; }
  const list = [];
  const names = new Map(); // the oracle id of each kept card to its name in the list, for the printing files
  const rulesByName = new Map(); // the rules of each kept card (shared/card-rules.mjs), for the details window
  const ranked = []; // the commander candidates, for `cr` (markTopCommanders)
  const digitalPicks = new Set(); // the entries whose Oracle Cards printing is an online one (an Arena or MTGO picture): they get a paper picture below
  for await (const record of readJsonLines(oraclePath)) {
    counts.oracleRecords++;
    keepTracker(record);
    if (!isDeckCandidate(record)) { counts.notCandidates++; continue; }
    const id = oracleIdOf(record);
    if (printings.isOnlineOnly(id)) { counts.onlineOnly++; continue; }
    if (!printings.seen.has(id)) counts.noPrintingsKept++;
    const entry = toEntry(record, printings.alternateNames(id), printings.alternateIds(id));
    list.push(entry);
    if (rankedCommander(record)) ranked.push([record.edhrec_rank, entry]);
    names.set(id, record.name);
    if (record.digital === true) digitalPicks.add(entry);
    rulesByName.set(record.name, entryFromRecord(record));
  }
  markTopCommanders(ranked);
  list.sort(byNameThenId);
  counts.kept = list.length;
  counts.withAlternateNames = list.filter((entry) => entry.f).length;
  const printingFiles = printings.printingFiles(names);
  Object.assign(counts, { printingSets: Object.keys(printingFiles).length, printingsKept: countPrintings(printingFiles).printings });
  const prints = printings.cardPrints(names);
  // A card whose chosen printing is online only (Raging Goblin from Arena, Acid Rain from MTGO: 1,061 cards on 2026-12-11, log entry 538) shows its
  // first paper printing instead: the newest English one, which the printing picker also lists first. A card with no paper printing keeps its own.
  counts.paperPictures = 0;
  for (const entry of digitalPicks) { const first = prints.cards[entry.n]?.[0]; if (first) { entry.i = first[2]; counts.paperPictures++; } }
  list.sort(byNameThenId);
  Object.assign(counts, { printsCards: Object.keys(prints.cards).length, printsRows: Object.values(prints.cards).reduce((sum, rows) => sum + rows.length, 0) });
  const rules = { cards: Object.fromEntries(list.filter((entry, at) => at === 0 || list[at - 1].n !== entry.n).map((entry) => [entry.n, rulesByName.get(entry.n)])) }; // (in the order of the list, a name once)
  if ([...trackerRules.keys()].some((name) => !Object.hasOwn(rules.cards, name))) { // (merged into their places: the files are in name order, which validateRules checks)
    const merged = [...Object.entries(rules.cards), ...[...trackerRules].filter(([name]) => !Object.hasOwn(rules.cards, name))];
    rules.cards = Object.fromEntries(merged.sort(([a], [b]) => byCodeUnits(a, b)));
  }
  counts.rulesCards = Object.keys(rules.cards).length;
  // The rulings (Scryfall's rulings file: one record per ruling, with the oracle id of its card), for the cards in the list only, in date order (a ruling that came first stays first: the sort is stable).
  let rulings = null;
  if (rulingsPath) {
    const byName = new Map();
    for await (const record of readJsonLines(rulingsPath)) {
      const name = names.get(record?.oracle_id);
      const row = name === undefined ? null : rowFromRecord(record);
      if (!row) continue;
      if (!byName.has(name)) byName.set(name, []);
      byName.get(name).push(row);
    }
    rulings = { cards: Object.fromEntries(Object.keys(rules.cards).filter((name) => byName.has(name)).map((name) => [name, byName.get(name).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))])) };
    Object.assign(counts, { rulingsCards: Object.keys(rulings.cards).length, rulingsRows: Object.values(rulings.cards).reduce((sum, rows) => sum + rows.length, 0) });
  }
  const tokens = collector.build(names);
  Object.assign(counts, { tokens: tokens.t.length, tokenLinks: Object.keys(tokens.l).length });
  return { list, counts, printingFiles, prints, rules, rulings, tokens };
}
