// Shared by the scripts that drive headless Chrome over the DevTools protocol (spike-two-browsers.mjs,
// check-lobby-ui.mjs, measure-lobby-load.mjs). Each browser gets its own profile folder in the temp directory,
// named cdp-<label>-..., removed by closeAllBrowsers(). Desktop only for now.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LIVE_PORT } from './live-port.mjs';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const median = (numbers) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)];

export const chromePath = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'].find(existsSync);

const browsers = [];
let nextId = 1;

// Opens a headless Chrome with a fresh profile. Returns an object with:
//   eval(expression)      run JavaScript in the page and return its value (awaits promises)
//   goto(url), reload()   navigate and wait a moment
//   screenshot(file, options)  save a PNG (options: Page.captureScreenshot's, such as a clip with a scale)
//   send(method, params)  any raw DevTools command, and events (an array of every DevTools event since the last reset)
//   logs                  console messages, exceptions and browser log entries
//   dialogs               the text of every alert/confirm that opened; they are accepted automatically. The pages' own confirm windows
//                         (frontend/src/confirm-box.js, which replaced the browser's confirm() in the redesign) are answered the same way: their
//                         title and message go into `dialogs` and Yes is pressed, unless acceptConfirms is false (a check that tests the window itself).
// Answers the pages' own confirm windows like a person pressing Yes, as the browser's confirm() was answered before: the text is reported back
// through the console (CONFIRM_MARK), then the confirm button is pressed.
const CONFIRM_MARK = '__overloaded_confirm__:';
const CONFIRM_ANSWERER = "new MutationObserver(() => { const box = document.querySelector('.confirm-box:not([data-answered])'); if (!box) return; box.dataset.answered = '1'; "
  + "const text = [box.querySelector('.confirm-title')?.textContent, box.querySelector('.confirm-message')?.textContent].filter(Boolean).join(' '); "
  + "console.log('" + CONFIRM_MARK + "' + text); setTimeout(() => box.querySelector('.confirm-yes')?.click(), 0); }).observe(document, { childList: true, subtree: true });";
export async function openBrowser(label, { width = 1280, height = 800, acceptConfirms = true, help = false, tips = false, opening = false, keep = null } = {}) { // keep: a name; the profile is kept between runs in scratch-profiles/<name> (git-ignored), so Firebase finds the same anonymous account again instead of making a new one (Kevin, 2026-11-29: Firebase allows about 100 new accounts an hour from one address, and a day of live checks reached it) // help: let the first-time help window of a table view show (only the check of that window wants it; it covers the page)
  if (!chromePath) throw new Error('Chrome was not found.');
  const profile = keep ? join(import.meta.dirname, '..', '..', 'scratch-profiles', String(keep).replace(/[^a-z0-9-]/gi, '')) : mkdtempSync(join(tmpdir(), `cdp-${label}-`));
  if (keep) mkdirSync(profile, { recursive: true });
  const port = 9300 + Math.floor(Math.random() * 600);
  const child = spawn(chromePath, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--mute-audio', '--disable-audio-output', 'about:blank', // (--mute-audio: the checks play the real tap and draw sounds otherwise, out loud)
  ], { stdio: 'ignore', windowsHide: true });
  const browser = { label, profile, kept: Boolean(keep), child, logs: [], dialogs: [], events: [], listeners: [] };
  browsers.push(browser);
  for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/json/version`)).ok) break; } catch {} await sleep(250); }
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  const pending = new Map();
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  const send = (method, params = {}) => new Promise((ok, fail) => { const id = nextId++; pending.set(id, { ok, fail }); ws.send(JSON.stringify({ id, method, params })); });
  ws.onmessage = (message) => {
    const data = JSON.parse(message.data);
    if (data.id && pending.has(data.id)) { const { ok, fail } = pending.get(data.id); pending.delete(data.id); data.error ? fail(new Error(JSON.stringify(data.error))) : ok(data.result); return; }
    if (!data.method) return;
    browser.events.push(data);
    for (const listener of browser.listeners) listener(data);
    if (data.method === 'Page.javascriptDialogOpening') {
      browser.dialogs.push(data.params.message);
      send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
    } else if (data.method === 'Runtime.consoleAPICalled' && String(data.params.args?.[0]?.value ?? '').startsWith(CONFIRM_MARK)) browser.dialogs.push(String(data.params.args[0].value).slice(CONFIRM_MARK.length));
    else if (data.method === 'Runtime.consoleAPICalled') browser.logs.push(`console.${data.params.type}: ` + data.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    else if (data.method === 'Runtime.exceptionThrown') browser.logs.push('exception: ' + (data.params.exceptionDetails.exception?.description ?? data.params.exceptionDetails.text));
    else if (data.method === 'Log.entryAdded') browser.logs.push(`${data.params.entry.level}: ${data.params.entry.text}`);
  };
  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable'); await send('Network.enable');
  // The checks play the page's real sounds (tap, draw, shuffle) in a window nobody looks at: every sound the page starts is made silent as it starts (muted, volume 0), whatever the browser does with its own
  // mute switch. (A check that records the sounds replaces play() itself and plays nothing at all.)
  await send('Page.addScriptToEvaluateOnNewDocument', { source: 'const __play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { this.muted = true; this.volume = 0; return __play.apply(this, arguments); };' });
  if (acceptConfirms) await send('Page.addScriptToEvaluateOnNewDocument', { source: CONFIRM_ANSWERER });
  if (!help) await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__overloadedNoHelp = true;' }); // (frontend/src/view-help.js stays quiet)
  await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__overloadedNoFade = true;' }); // (menus are removed at once, not faded: a fading one would still match the checks' selectors; src/fade.js)
  if (!opening) await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__overloadedNoOpening = true;' }); // (frontend/src/opening-hand.js never opens: it covers the table at the start of every game; openBrowser({ opening: true }) shows it)
  if (!tips) await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__overloadedNoTips = true;' }); // (frontend/src/tooltip.js stays off: the checks read title attributes)
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  browser.send = send;
  // Calls fn(params) for every DevTools event with this method name (for example 'Fetch.requestPaused').
  browser.on = (method, fn) => { browser.listeners.push((event) => { if (event.method === method) fn(event.params); }); };
  // Answers every request to a matching address with a tiny PNG instead of going to the network, and records the
  // addresses asked for. Returns the list of them. Used to test pages that show pictures from another host.
  // make(url) may return { type, text } to serve something else (for example an SVG that looks like a card), and { status }
  // to answer with an error (for example 404, a picture that does not exist).
  // Answers requests that match a pattern (* is any text) with a stand-in picture and records them. It can be called more than once, for different hosts: each call answers only its own pattern.
  const fakePatterns = [];
  browser.fakeImages = async (urlPattern, make) => {
    const asked = [];
    const prefix = urlPattern.split('*')[0]; // the patterns used are a host and a path with a * at the end
    const matches = { test: (url) => url.startsWith(prefix) };
    fakePatterns.push({ urlPattern });
    const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    browser.on('Fetch.requestPaused', (params) => {
      if (!matches.test(params.request.url)) return;
      asked.push(params.request.url);
      const made = make ? make(params.request.url) : null;
      send('Fetch.fulfillRequest', { requestId: params.requestId, responseCode: made?.status ?? 200, responseHeaders: [{ name: 'Content-Type', value: made?.type ?? 'image/png' }, { name: 'Access-Control-Allow-Origin', value: '*' }], body: made?.text !== undefined ? Buffer.from(made.text).toString('base64') : PNG }).catch(() => {});
    });
    await send('Fetch.enable', { patterns: fakePatterns });
    return asked;
  };
  browser.eval = async (expression) => {
    const out = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (out.exceptionDetails) throw new Error('page error: ' + (out.exceptionDetails.exception?.description ?? out.exceptionDetails.text));
    return out.result.value;
  };
  browser.goto = async (url) => { await send('Page.navigate', { url }); await sleep(1200); };
  // A kept profile still holds the site's saved settings from the last run (decks, the last table, docks): this wipes them, and keeps the sign-in (Firebase keeps it in IndexedDB).
  browser.clearSite = (origin) => send('Storage.clearDataForOrigin', { origin, storageTypes: 'local_storage,session_storage,cache_storage,service_workers' });
  browser.reload = async () => { await send('Page.reload'); await sleep(1200); };
  browser.screenshot = async (file, options = {}) => { const { data } = await send('Page.captureScreenshot', { format: 'png', ...options }); writeFileSync(file, Buffer.from(data, 'base64')); }; // options: for example { clip: { x, y, width, height, scale } } for a zoomed part
  browser.close = () => { try { ws.close(); } catch {} try { child.kill(); } catch {} };
  return browser;
}

// Closes every browser opened here and deletes their profile folders. Call it in a `finally`.
// The live checks' browsers (2026-12-05, log entry 400): a kept profile per player (scratch-profiles/<label>), so every run signs in as the same
// Firebase accounts (new accounts are limited to 100 an hour for each address, log entry 325), with the site's saved settings wiped so each page still starts
// as a newcomer would. --fresh on the command line makes new accounts instead, which the check then deletes (FRESH_ACCOUNTS). The test bots are reused too:
// their sign-ins are kept in the host's profile.
export const FRESH_ACCOUNTS = process.argv.includes('--fresh');
const liveBrowsers = [];
export async function openLiveBrowser(label, options = {}) {
  const browser = await openBrowser(label, { ...options, keep: FRESH_ACCOUNTS ? null : label });
  if (browser.kept) await browser.clearSite(`http://127.0.0.1:${LIVE_PORT}`);
  liveBrowsers.push(browser);
  return browser;
}
// How many new Firebase accounts the live browsers asked for (one sign-up request each, the bots' included); 0 once their kept profiles exist.
export const newAccountsMade = () => liveBrowsers.reduce((n, browser) => n + browser.events.filter((e) => e.method === 'Network.requestWillBeSent' && /accounts:signUp/.test(e.params?.request?.url ?? '')).length, 0);
export const accountsLine = () => `New Firebase accounts made this run: ${newAccountsMade()}${FRESH_ACCOUNTS ? ' (--fresh: deleted afterwards)' : ' (kept profiles: 0 once they exist)'}`;

export async function closeAllBrowsers() {
  for (const browser of browsers) browser.close();
  await sleep(1500);
  for (const browser of browsers) { if (browser.kept) continue; try { rmSync(browser.profile, { recursive: true, force: true }); } catch {} } // (a kept profile stays for the next run)
}

// Polls until `predicate` returns something truthy (returned) or the time runs out (null).
export async function waitFor(predicate, timeoutMs, everyMs = 40) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) { const value = await predicate(); if (value) return value; await sleep(everyMs); }
  return null;
}

// The signed-in anonymous account is kept in the browser's own storage; read its id and token from there.
export const authOf = (browser) => browser.eval(`new Promise((resolve) => {
  const open = indexedDB.open('firebaseLocalStorageDb');
  open.onerror = () => resolve(null);
  open.onsuccess = () => {
    const db = open.result;
    if (!db.objectStoreNames.contains('firebaseLocalStorage')) return resolve(null);
    const req = db.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll();
    req.onsuccess = () => {
      const found = req.result.map((row) => row.value).find((value) => value && value.uid);
      resolve(found ? { uid: found.uid, token: found.stsTokenManager && found.stsTokenManager.accessToken } : null);
    };
    req.onerror = () => resolve(null);
  };
})`);

// Page helpers for the lobby page's elements (by id).
export const text = (browser, id) => browser.eval(`document.getElementById(${JSON.stringify(id)}).textContent`);
export const tableShown = (browser) => browser.eval(`!document.getElementById('table').hidden`);
export const setValue = (browser, id, value) => browser.eval(`(() => { const el = document.getElementById(${JSON.stringify(id)}); el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event('input')); })()`);
export const click = (browser, id) => browser.eval(`document.getElementById(${JSON.stringify(id)}).click()`);
export const players = (browser) => browser.eval(`Array.from(document.querySelectorAll('#players li:not(.empty-seat)')).map((li) => { const copy = li.cloneNode(true); copy.querySelector('.seat-tools')?.remove(); return copy.textContent; })`); // (without the host's seat tools, 2026-11-26 feedback)
