// Gets the card list the site serves: reuses the cached list when it is recent, otherwise downloads Scryfall's two bulk
// files, builds the list (scripts/lib/card-list.mjs), checks it, and keeps it. Plain Node 20.11+, no dependencies.
// The HTTP client, the clock, the environment and the delays are all passed in, so scripts/test-card-list-build.mjs can
// play every scenario (Scryfall down, a truncated download, a week passing) against a stand-in server.
//
// Costs this is built around (docs/scryfall.md, "Card list build"):
//  - a rebuild downloads about 100 MB from Scryfall, so it happens at most once a week (MAX_AGE_MS) and never in a
//    preview build that already has a list, or in the tests;
//  - when anything goes wrong, the last good list is reused for up to 30 days (MAX_STALE_MS), so a Scryfall outage
//    cannot block a deploy; only a build with no usable list at all fails;
//  - a list is written only after it passed its checks, whole and in one step, so a failed rebuild leaves the cache as it was.
import { commandersFromList } from '../../shared/top-commanders.mjs';
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { setFileName } from '../../shared/printings.mjs';
import { shardFileName, splitPrints, validatePrints, countPrints, SETS_FILE } from '../../shared/card-prints.mjs';
import { buildFromFiles, countPrintings, serializeList, serializePrintings, serializePrints, serializeRules, serializeRulings, validateList, validatePrintings } from './card-list.mjs';
import { shardFileName as rulingsShardFile, splitRulings, validateRulings, countRulings } from '../../shared/card-rulings.mjs';
import { validateTokens, countTokens, TOKENS_PATH } from '../../shared/card-tokens.mjs';
import { shardFileName as rulesShardFile, splitRules, validateRules, countRules } from '../../shared/card-rules.mjs';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_AGE_MS = 7 * DAY_MS; // a list younger than this is reused without asking Scryfall anything
export const MAX_STALE_MS = 30 * DAY_MS; // a failed rebuild falls back to a list this old; Vercel keeps its cache a month
// The shape of the list this code builds. Raise it whenever the list gets new content (2 added each card's alternate titles,
// `f`; 3 added the printing of each title, `fp`, and the per-set printing files; 4 added the printed power and toughness,
// `pt`; 5 added `b` and `bpt`, a back face to turn over and its power and toughness), so a cached list in an older shape
// is rebuilt once instead of being reused for up to a week. 6 added `md`, a modal card (playable as either face). 7 added the printings grouped by card (prints.json in the cache, the files
// under /data/prints/ on the site: shared/card-prints.mjs), which the deck page reads to let a player change a card's art. 8 added the year of each of those printings. 9 added `ci`, a card's color identity, and `gc`, the Game Changers mark (for the deck colors and the bracket guess).
// 10 added the rules of every card (rules.json in the cache, the files under /data/rules/ on the site: shared/card-rules.mjs), which the details window reads. 11 added the rulings (rulings.json, /data/rulings/: shared/card-rulings.mjs).
export const LIST_FORMAT = 21; // (21: a card whose chosen printing is online only shows its newest English paper printing, 2026-12-11, log entry 538) // (20 added `mn`, `mk` and `ms` for mana rocks and mana creatures, 2026-12-09, log entry 505) // (19 added `tk`, a card whose rules mention a dungeon, the initiative or the Ring, 2026-12-09, log entry 487) // (18 added `mn` and `bmn`, the mana a land makes when tapped, and the rules of Undercity and The Ring, 2026-12-09, log entry 485) // (17 added `lo`, a planeswalker's printed loyalty, 2026-12-03 feedback) // (16: the top commanders are rare or above, shared/top-commanders.mjs) // (15 added `cr`, the top 1,000 commanders by Scryfall's edhrec_rank, and /data/commanders.json: shared/top-commanders.mjs) // (14 added the tokens and emblems, tokens.json in the cache and /data/tokens.json on the site: shared/card-tokens.mjs) // (13: a printing that is not the usual nonfoil-and-foil traditional has a foil suffix after its key in the set files and as a fifth item in the per-card rows: shared/foil-kinds.mjs; 12 had only an "f" for foil only)
export const BULK_DATA_URL = 'https://api.scryfall.com/bulk-data';
// Scryfall's rules (docs/scryfall.md): every request names the app and says what it accepts.
export const HEADERS = { 'User-Agent': 'Overloaded/0.1 (+https://github.com/kevlam1/Overloaded)', Accept: 'application/json' };
const API_TIMEOUT_MS = 30 * 1000;
const FILE_TIMEOUT_MS = 5 * 60 * 1000;
const sleepFor = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// What to do about the list, from what is cached and where we are running. Pure, so every case can be tested.
//   skip: ship the site without a list (SKIP_CARD_LIST=1, the emergency switch, or nothing cached and no downloading allowed)
//   reuse: use the cached list as it is (recent, or downloading is not allowed here)
//   rebuild: download and build a new one
// Downloading is never allowed when CARD_LIST_NO_DOWNLOAD is set (the tests). A preview build (VERCEL_ENV=preview) reuses a cached list however OLD it is, but downloads when it has NOTHING cached
// (so a branch's first preview has a list to play with) or when the cached list is in an OLDER FORMAT: the pages read fields an old list does not have (the color identity, the Game Changers), so an
// old-format list on a preview showed a red commander as colorless and no Game Changers. The list is then cached, and the later previews reuse it.
export function decide({ cached, now, env }) {
  if (env.SKIP_CARD_LIST) return { action: 'skip', reason: 'SKIP_CARD_LIST is set' };
  const age = cached ? now - Date.parse(cached.meta.builtAt) : Infinity;
  const oldFormat = Boolean(cached) && cached.meta.format !== LIST_FORMAT;
  if (cached && !oldFormat && age >= 0 && age < MAX_AGE_MS) return { action: 'reuse', reason: 'the cached list is recent', age };
  const noDownload = Boolean(env.CARD_LIST_NO_DOWNLOAD) || (env.VERCEL_ENV === 'preview' && Boolean(cached) && !oldFormat);
  if (noDownload) return cached ? { action: 'reuse', reason: 'downloading is not allowed here', age } : { action: 'skip', reason: 'downloading is not allowed here and nothing is cached' };
  return { action: 'rebuild', reason: !cached ? 'no usable cached list' : oldFormat ? 'the cached list is in an older format' : 'the cached list is old', age };
}

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

// The cached list and its record, if both are there, agree with each other and still pass the checks. A list in format 3 or
// later also needs its printings (printings.json, vouched for by the record); a list in an older format has none, and is
// still returned, so a build that may not download can keep using it (printingBytes is null).
export async function loadCached(cacheDir, validateOptions = {}, printingOptions = {}, printsOptions = {}, rulesOptions = {}, rulingsOptions = {}, tokensOptions = {}) {
  try {
    const meta = JSON.parse(await readFile(join(cacheDir, 'cards.meta.json'), 'utf8'));
    const bytes = await readFile(join(cacheDir, 'cards.json'));
    if (typeof meta.builtAt !== 'string' || Number.isNaN(Date.parse(meta.builtAt)) || meta.sha256 !== sha256(bytes)) return null;
    const list = JSON.parse(bytes.toString('utf8'));
    if (validateList(list, validateOptions).length) return null;
    let printingBytes = null;
    if (meta.format >= 3) {
      printingBytes = await readFile(join(cacheDir, 'printings.json'));
      if (meta.printingsSha256 !== sha256(printingBytes)) return null;
      if (validatePrintings(JSON.parse(printingBytes.toString('utf8')), printingOptions).length) return null;
    }
    let printsBytes = null;
    if (meta.format >= 7) {
      printsBytes = await readFile(join(cacheDir, 'prints.json'));
      if (meta.printsSha256 !== sha256(printsBytes)) return null;
      if (validatePrints(JSON.parse(printsBytes.toString('utf8')), printsOptions).length) return null;
    }
    let rulesBytes = null;
    if (meta.format >= 10) {
      rulesBytes = await readFile(join(cacheDir, 'rules.json'));
      if (meta.rulesSha256 !== sha256(rulesBytes)) return null;
      if (validateRules(JSON.parse(rulesBytes.toString('utf8')), rulesOptions).length) return null;
    }
    let rulingsBytes = null;
    if (meta.format >= 11) {
      rulingsBytes = await readFile(join(cacheDir, 'rulings.json'));
      if (meta.rulingsSha256 !== sha256(rulingsBytes)) return null;
      if (validateRulings(JSON.parse(rulingsBytes.toString('utf8')), rulingsOptions).length) return null;
    }
    let tokensBytes = null;
    if (meta.format >= 14) {
      tokensBytes = await readFile(join(cacheDir, 'tokens.json'));
      if (meta.tokensSha256 !== sha256(tokensBytes)) return null;
      if (validateTokens(JSON.parse(tokensBytes.toString('utf8')), tokensOptions).length) return null;
    }
    return { meta, bytes, count: list.length, printingBytes, printsBytes, rulesBytes, rulingsBytes, tokensBytes };
  } catch {
    return null;
  }
}

async function fetchChecked(fetchImpl, url, timeoutMs) {
  const response = await fetchImpl(url, { headers: HEADERS, signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) throw new Error(`${url} answered HTTP ${response.status}`);
  return response;
}

// Asks Scryfall where the three bulk files are (cards, printings and rulings). One request. Returns { oracle, default, rulings } each { url, size, updatedAt }.
export async function getBulkInfo(fetchImpl, apiUrl = BULK_DATA_URL, timeoutMs = API_TIMEOUT_MS) {
  const body = await (await fetchChecked(fetchImpl, apiUrl, timeoutMs)).json();
  if (!body || !Array.isArray(body.data)) throw new Error('the bulk-data answer has no "data" list');
  const pick = (type) => {
    const item = body.data.find((entry) => entry && entry.type === type);
    if (!item) throw new Error(`the bulk-data answer has no "${type}" file`);
    if (typeof item.jsonl_download_uri !== 'string' || !/^https?:\/\//.test(item.jsonl_download_uri)) throw new Error(`"${type}" has no jsonl_download_uri`);
    if (!Number.isInteger(item.compressed_size) || item.compressed_size <= 0) throw new Error(`"${type}" has no compressed_size`);
    return { url: item.jsonl_download_uri, size: item.compressed_size, updatedAt: typeof item.updated_at === 'string' ? item.updated_at : null };
  };
  return { oracle: pick('oracle_cards'), default: pick('default_cards'), rulings: pick('rulings') };
}

// Downloads one file to `destination`. It is written under a temporary name and renamed only when its size is exactly the
// size Scryfall announced, so a cut-off download never looks like a file. Returns the number of bytes.
export async function downloadFile(fetchImpl, url, destination, expectedSize, timeoutMs = FILE_TIMEOUT_MS) {
  const part = `${destination}.part`;
  try {
    const response = await fetchChecked(fetchImpl, url, timeoutMs);
    if (!response.body) throw new Error(`${url} sent no body`);
    await pipeline(Readable.fromWeb(response.body), createWriteStream(part));
    const { size } = await stat(part);
    if (size !== expectedSize) throw new Error(`${url} was ${size} bytes, expected ${expectedSize}`);
    await rename(part, destination);
    return size;
  } catch (error) {
    await rm(part, { force: true });
    throw error;
  }
}

async function writeWhole(path, bytes) {
  const temporary = `${path}.tmp`;
  await writeFile(temporary, bytes);
  await rename(temporary, path);
}

// Puts the checked list where the site's build picks it up, and the printings as one small file per set next to it
// (data/printings/set-CODE.json). Always the bytes that were checked, held in memory, never a second read of a file that
// something else might have changed. The set files are written into a new folder that then replaces the old one, so a
// stopped build never leaves a half-written folder, and no file of an earlier build is left behind. A list with no
// printings (an older format) leaves no printings folder at all.
export async function publish(publicFile, bytes, printingBytes = null, printsBytes = null, rulesBytes = null, rulingsBytes = null, tokensBytes = null) {
  await mkdir(dirname(publicFile), { recursive: true });
  await writeWhole(publicFile, bytes);
  const folder = join(dirname(publicFile), 'printings');
  const fresh = `${folder}.new`;
  await rm(fresh, { recursive: true, force: true });
  if (printingBytes) {
    await mkdir(fresh, { recursive: true });
    const files = JSON.parse(printingBytes.toString('utf8'));
    for (const set of Object.keys(files)) await writeFile(join(fresh, setFileName(set)), JSON.stringify(files[set]));
  }
  await rm(folder, { recursive: true, force: true });
  if (printingBytes) await rename(fresh, folder);
  // The printings grouped by card (data/prints/XX.json, 256 files by the first two characters of a card's key, and sets.json), the same way. A list in an older format has none.
  const printsFolder = join(dirname(publicFile), 'prints');
  const printsFresh = `${printsFolder}.new`;
  await rm(printsFresh, { recursive: true, force: true });
  if (printsBytes) {
    await mkdir(printsFresh, { recursive: true });
    const { shards, sets } = splitPrints(JSON.parse(printsBytes.toString('utf8')));
    for (const shard of Object.keys(shards)) await writeFile(join(printsFresh, shardFileName(shard)), JSON.stringify(shards[shard]));
    await writeFile(join(printsFresh, SETS_FILE), JSON.stringify(sets));
  }
  await rm(printsFolder, { recursive: true, force: true });
  if (printsBytes) await rename(printsFresh, printsFolder);
  // The rules of every card (data/rules/XX.json, the same 256 files by the first two characters of a card's key). A list in an older format has none.
  const rulesFolder = join(dirname(publicFile), 'rules');
  const rulesFresh = `${rulesFolder}.new`;
  await rm(rulesFresh, { recursive: true, force: true });
  if (rulesBytes) {
    await mkdir(rulesFresh, { recursive: true });
    const shards = splitRules(JSON.parse(rulesBytes.toString('utf8')));
    for (const shard of Object.keys(shards)) await writeFile(join(rulesFresh, rulesShardFile(shard)), JSON.stringify(shards[shard]));
  }
  await rm(rulesFolder, { recursive: true, force: true });
  if (rulesBytes) await rename(rulesFresh, rulesFolder);
  // The rulings of every card (data/rulings/XX.json, the same 256 files by the first two characters of a card's key, only for cards that have rulings). A list in an older format has none.
  const rulingsFolder = join(dirname(publicFile), 'rulings');
  const rulingsFresh = `${rulingsFolder}.new`;
  await rm(rulingsFresh, { recursive: true, force: true });
  if (rulingsBytes) {
    await mkdir(rulingsFresh, { recursive: true });
    const shards = splitRulings(JSON.parse(rulingsBytes.toString('utf8')));
    for (const shard of Object.keys(shards)) await writeFile(join(rulingsFresh, rulingsShardFile(shard)), JSON.stringify(shards[shard]));
  }
  await rm(rulingsFolder, { recursive: true, force: true });
  if (rulingsBytes) await rename(rulingsFresh, rulingsFolder);
  // The tokens and emblems, one file (data/tokens.json). A list in an older format has none, and a file of an earlier build is not left behind.
  const tokensFile = join(dirname(publicFile), 'tokens.json');
  if (tokensBytes) await writeWhole(tokensFile, tokensBytes); else await rm(tokensFile, { force: true });
  // The top commanders for the home page's card (data/commanders.json, [[id, name], ...]: shared/top-commanders.mjs), taken from the list's `cr` marks, so they need
  // no file of their own in the cache. A list in an older format has no marks, and then there is no file.
  const commanders = commandersFromList(JSON.parse(bytes.toString('utf8')));
  const commandersFile = join(dirname(publicFile), 'commanders.json');
  if (commanders.length) await writeWhole(commandersFile, Buffer.from(JSON.stringify(commanders))); else await rm(commandersFile, { force: true });
}

// One try at a full rebuild. Throws, leaving the cache untouched, if anything is wrong.
async function rebuildOnce({ cacheDir, now, fetchImpl, apiUrl, validateOptions, printingOptions, printsOptions, rulesOptions = {}, rulingsOptions = {}, tokensOptions = {}, previousCount, previousPrintings, previousPrints, previousRules = null, previousRulings = null, previousTokens = null, timeouts, log }) {
  const info = await getBulkInfo(fetchImpl, apiUrl, timeouts.apiMs);
  const work = join(cacheDir, `downloads-${process.pid}`);
  await mkdir(work, { recursive: true });
  try {
    const oracleFile = join(work, 'oracle_cards.jsonl.gz');
    const defaultFile = join(work, 'default_cards.jsonl.gz');
    const rulingsFile = join(work, 'rulings.jsonl.gz');
    const bytesDownloaded = (await downloadFile(fetchImpl, info.oracle.url, oracleFile, info.oracle.size, timeouts.fileMs)) + (await downloadFile(fetchImpl, info.default.url, defaultFile, info.default.size, timeouts.fileMs)) + (await downloadFile(fetchImpl, info.rulings.url, rulingsFile, info.rulings.size, timeouts.fileMs));
    log(`card list: downloaded ${(bytesDownloaded / 1048576).toFixed(1)} MB from Scryfall (oracle file ${info.oracle.updatedAt}, printings file ${info.default.updatedAt})`);
    const { list, counts, printingFiles, prints, rules, rulings, tokens } = await buildFromFiles(oracleFile, defaultFile, rulingsFile);
    const problems = validateList(list, { ...validateOptions, previousCount });
    if (problems.length) throw new Error(`the new list failed its checks: ${problems.join('; ')}`);
    const printingProblems = validatePrintings(printingFiles, { ...printingOptions, previousCount: previousPrintings });
    if (printingProblems.length) throw new Error(`the new printings failed their checks: ${printingProblems.join('; ')}`);
    const printsProblems = validatePrints(prints, { ...printsOptions, previousRows: previousPrints });
    if (printsProblems.length) throw new Error(`the new printings by card failed their checks: ${printsProblems.join('; ')}`);
    const rulesProblems = validateRules(rules, { ...rulesOptions, previousCount: previousRules });
    if (rulesProblems.length) throw new Error(`the new rules failed their checks: ${rulesProblems.join('; ')}`);
    const rulingsProblems = validateRulings(rulings, { ...rulingsOptions, previousRows: previousRulings });
    if (rulingsProblems.length) throw new Error(`the new rulings failed their checks: ${rulingsProblems.join('; ')}`);
    const tokensProblems = validateTokens(tokens, { ...tokensOptions, previousPrintings: previousTokens });
    if (tokensProblems.length) throw new Error(`the new tokens failed their checks: ${tokensProblems.join('; ')}`);
    const bytes = Buffer.from(serializeList(list));
    const tokensBytes = Buffer.from(JSON.stringify(tokens));
    const rulingsBytes = Buffer.from(serializeRulings(rulings));
    const rulesBytes = Buffer.from(serializeRules(rules));
    const printingBytes = Buffer.from(serializePrintings(printingFiles));
    const printsBytes = Buffer.from(serializePrints(prints));
    await mkdir(cacheDir, { recursive: true });
    await writeWhole(join(cacheDir, 'printings.json'), printingBytes); // the files first, then the record that vouches for them
    await writeWhole(join(cacheDir, 'prints.json'), printsBytes);
    await writeWhole(join(cacheDir, 'rules.json'), rulesBytes);
    await writeWhole(join(cacheDir, 'rulings.json'), rulingsBytes);
    await writeWhole(join(cacheDir, 'tokens.json'), tokensBytes);
    await writeWhole(join(cacheDir, 'cards.json'), bytes);
    const { sets, printings } = countPrintings(printingFiles);
    const meta = { builtAt: new Date(now).toISOString(), format: LIST_FORMAT, count: list.length, bytes: bytes.length, sha256: sha256(bytes), printingSets: sets, printingCount: printings, printingsBytes: printingBytes.length, printingsSha256: sha256(printingBytes), printsCards: countPrints(prints).cards, printsRows: countPrints(prints).rows, printsBytes: printsBytes.length, printsSha256: sha256(printsBytes), rulesCards: countRules(rules), rulesBytes: rulesBytes.length, rulesSha256: sha256(rulesBytes), rulingsCards: countRulings(rulings).cards, rulingsRows: countRulings(rulings).rows, rulingsBytes: rulingsBytes.length, rulingsSha256: sha256(rulingsBytes), tokens: countTokens(tokens), tokensBytes: tokensBytes.length, tokensSha256: sha256(tokensBytes), oracleUpdatedAt: info.oracle.updatedAt, defaultUpdatedAt: info.default.updatedAt, counts };
    await writeWhole(join(cacheDir, 'cards.meta.json'), Buffer.from(JSON.stringify(meta, null, 2)));
    return { meta, bytes, printingBytes, printsBytes, rulesBytes, rulingsBytes, tokensBytes, bytesDownloaded };
  } finally {
    await rm(work, { recursive: true, force: true }); // the bulk files are not kept: the list is all that is reused
  }
}

// The whole job. Returns { action, count, ... } or throws if the site would have no list and should not be built.
//   cacheDir: where the list and its record are kept between builds (.vercel/cache/... on Vercel)
//   publicFile: where the site's build picks the list up (frontend/public/data/cards.json, copied into dist/)
export async function ensureCardList({ cacheDir, publicFile, now = Date.now(), env = process.env, fetchImpl = fetch, apiUrl = BULK_DATA_URL, validateOptions = {}, printingOptions = {}, printsOptions = {}, rulesOptions = {}, rulingsOptions = {}, tokensOptions = {}, attempts = 2, retryDelayMs = 2000, sleep = sleepFor, timeouts = {}, log = console.log, warn = console.warn }) {
  const cached = await loadCached(cacheDir, validateOptions, printingOptions, printsOptions, rulesOptions, rulingsOptions, tokensOptions);
  const decision = decide({ cached, now, env });
  const days = (ms) => (ms / DAY_MS).toFixed(1);

  if (decision.action === 'skip') {
    warn(`card list: NOT included (${decision.reason}). The import page will have no cards.`);
    return { action: 'skip', reason: decision.reason, count: 0, meta: null };
  }
  if (decision.action === 'reuse') {
    await publish(publicFile, cached.bytes, cached.printingBytes, cached.printsBytes, cached.rulesBytes, cached.rulingsBytes, cached.tokensBytes);
    log(`card list: reused the cached list of ${cached.count} cards, ${days(decision.age)} days old (${decision.reason}); no requests made${cached.printingBytes ? '' : ' (this list has no printing files: it is in an older format)'}`);
    return { action: 'reuse', reason: decision.reason, count: cached.count, ageDays: decision.age / DAY_MS, meta: cached.meta };
  }

  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const { meta, bytes, printingBytes, printsBytes, rulesBytes, rulingsBytes, tokensBytes, bytesDownloaded } = await rebuildOnce({ cacheDir, now, fetchImpl, apiUrl, validateOptions, printingOptions, printsOptions, rulesOptions, rulingsOptions, tokensOptions, previousTokens: cached?.meta.tokens?.printings ?? null, previousRules: cached?.meta.rulesCards ?? null, previousRulings: cached?.meta.rulingsRows ?? null, previousPrints: cached?.meta.printsRows ?? null, previousCount: cached ? cached.meta.count : null, previousPrintings: cached?.meta.printingCount ?? null, timeouts, log });
      await publish(publicFile, bytes, printingBytes, printsBytes, rulesBytes, rulingsBytes, tokensBytes);
      log(`card list: built ${meta.count} cards (${(meta.bytes / 1048576).toFixed(2)} MB) and ${meta.printingCount} printings in ${meta.printingSets} sets (${(meta.printingsBytes / 1048576).toFixed(2)} MB)`);
      return { action: 'rebuilt', reason: decision.reason, count: meta.count, bytesDownloaded, meta };
    } catch (error) {
      lastError = error;
      warn(`card list: attempt ${attempt} of ${attempts} failed: ${error.message}`);
      if (attempt < attempts) await sleep(retryDelayMs); // the second try asks Scryfall for fresh links, in case they just changed
    }
  }
  // Rebuilding failed. The last good list, if it is not too old, is better than failing the whole deploy.
  if (cached && decision.age <= MAX_STALE_MS) {
    await publish(publicFile, cached.bytes, cached.printingBytes, cached.printsBytes, cached.rulesBytes, cached.rulingsBytes, cached.tokensBytes);
    warn(`card list: WARNING using the OLD list of ${cached.count} cards, ${days(decision.age)} days old, because rebuilding failed (${lastError.message})`);
    return { action: 'stale-fallback', reason: decision.reason, count: cached.count, ageDays: decision.age / DAY_MS, error: lastError.message, meta: cached.meta };
  }
  throw new Error(`no card list: rebuilding failed (${lastError.message}) and ${cached ? `the cached list is ${days(decision.age)} days old, over the ${MAX_STALE_MS / DAY_MS}-day limit` : 'nothing usable is cached'}`);
}
