// The demo video for TCSS 490 Artifact 5 (Kevin, 2026-12-12: "a high quality animated or recorded 1.5-2 minute video"; four players "since thats what commander is about").
// Version 2 follows a shot-by-shot brief Kevin brought back (2026-12-12, all option A captions): the built site, the opening hand, cards dragged onto the table,
// eased zooms, crossfades between sections, a short recap and calm piano under it all.
// It records the REAL site in headless Chrome on this machine (Chrome's own screen capture, Page.startScreencast), four test players against the real database,
// then ffmpeg zooms, captions and joins it into demo/overloaded-demo.mp4, and ffprobe checks the length (the course needs 60 to 120 seconds).
// Run: node --env-file=.env demo/make-video.mjs [--no-build] [--keep-frames]
// Needs ffmpeg and ffprobe (winget install --id Gyan.FFmpeg); found on the PATH, in FFMPEG_DIR, or where winget puts them. Music: demo/calm-piano-background.mp3.
// The words and timings are all in SCRIPT and HOLD below: change them there and run again.
import { preview } from 'vite';
import { execFileSync, execSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { openBrowser, closeAllBrowsers, waitFor, authOf, sleep, text, click } from '../scripts/lib/browser.mjs';
import { LIVE_PORT } from '../scripts/lib/live-port.mjs';
import { SAMPLE_DECKS } from '../shared/sample-decks.mjs';

// ---- the words on screen, shot by shot (the brief's option A) ----
const SCRIPT = {
  title: ['Overloaded', 'A browser tabletop for Magic'],
  home: 'No account. Nothing to install.',
  paste: 'Paste a decklist from your deck site',
  match: 'Each entry resolves to a card',
  create: 'Create a private table',
  invite: 'Share a code to join',
  ready: 'Choose a deck and ready up',
  start: 'The host starts the match',
  opening: 'Review and keep your opening hand',
  play: 'Play from a live tabletop',
  shared: 'Four boards in one shared view',
  turn: 'Turn changes stay visible',
  grid: 'Hands stay hidden from other players',
  tutorial: '55 short, guided lessons',
  recap: 'From deck import to shared play',
  end: ['Overloaded', 'overloaded-spell.vercel.app', 'Open the table in your browser', 'Built with Claude Code for TCSS 490', 'Unofficial fan content. Not approved or endorsed by Wizards of the Coast.'],
};
// ---- how long things stay on screen, in milliseconds ----
const HOLD = { title: 4000, end: 5000, grid: 6000, read: 2600, look: 3800, step: 1800, recap: 1400 };
const FADE = 0.3; // (seconds of crossfade between sections)
const MUSIC = resolve('demo/calm-piano-background.mp3');
const PLAYERS = ['Ava', 'Ben', 'Cam', 'Dee'];
const PRECON_PICKS = [4, 11, 23]; // (which precon tile Ben, Cam and Dee pick)

const OUT = resolve('demo/overloaded-demo.mp4');
const SIZE = { width: 1600, height: 900, scale: 1.2 }; // (1920 by 1080 frames)
const PORT = LIVE_PORT;
const BASE = `http://127.0.0.1:${PORT}`;
const DB = (process.env.FIREBASE_DATABASE_URL ?? '').replace(/\/$/, '');
if (!DB) { console.log('The Firebase settings are not in the environment. Run: node --env-file=.env demo/make-video.mjs'); process.exit(1); }

function tool(name) {
  const exe = `${name}.exe`;
  if (process.env.FFMPEG_DIR && existsSync(join(process.env.FFMPEG_DIR, exe))) return join(process.env.FFMPEG_DIR, exe);
  try { execFileSync(name, ['-version'], { stdio: 'ignore' }); return name; } catch {}
  const root = join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'WinGet', 'Packages');
  if (existsSync(root)) for (const pack of readdirSync(root).filter((d) => d.startsWith('Gyan.FFmpeg'))) for (const build of readdirSync(join(root, pack))) { const path = join(root, pack, build, 'bin', exe); if (existsSync(path)) return path; }
  throw new Error(`${name} not found: install it with winget install --id Gyan.FFmpeg, or set FFMPEG_DIR`);
}
const FFMPEG = tool('ffmpeg');
const FFPROBE = tool('ffprobe');
const lengthOf = (file) => Number(execFileSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', file], { cwd: WORK }).toString().trim());

const WORK = mkdtempSync(join(tmpdir(), 'overloaded-demo-'));
copyFileSync('C:/Windows/Fonts/segoeuib.ttf', join(WORK, 'bold.ttf'));
copyFileSync('C:/Windows/Fonts/segoeui.ttf', join(WORK, 'regular.ttf'));
const ff = (args) => execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { cwd: WORK, stdio: ['ignore', 'inherit', 'inherit'] });

// ---- the tape: spans recorded from the host's browser, cards, the grid, in order ----
const items = [];
const marks = {}; // (moments the recap reuses)
let frameNumber = 0;
let live = null; // { browser, span }
const now = () => Date.now() / 1000;
const T0 = now(); const note = (what) => console.log(`${(now() - T0).toFixed(1)}s ${what}`);
// Chrome's screen capture sends a frame when the page changes, stamped with when it was drawn. Big frames queue up and arrive late, so a span takes its
// frames by that stamp once the queue has drained, never by when they arrive (version 1: frames filed under the wrong scene lost the tutorial's end).
const capture = { busy: false };
const save = (data) => { const file = `f${String(++frameNumber).padStart(6, '0')}.jpg`; writeFileSync(join(WORK, file), Buffer.from(data, 'base64')); return file; };
const still = async (browser) => { capture.busy = true; try { return (await browser.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 }))?.data ?? null; } catch { return null; } finally { capture.busy = false; } };
function watch(browser) {
  browser.shots = [];
  browser.lastShot = 0;
  browser.on('Page.screencastFrame', (params) => {
    browser.send('Page.screencastFrameAck', { sessionId: params.sessionId }).catch(() => {});
    browser.events.length = 0; // (the helper keeps every event: without this each picture would stay in memory)
    const arrived = now();
    browser.lastShot = arrived;
    browser.shots.push({ file: save(params.data), stamp: params.metadata?.timestamp ?? arrived, arrived });
  });
}
async function record(browser) {
  const span = { kind: 'span', frames: [], captions: [], zooms: [], view: { z: 1, cx: 0.5, cy: 0.5 }, start: now(), end: 0 };
  const first = await still(browser);
  if (first) browser.shots.push({ file: save(first), t: span.start });
  live = { browser, span };
  items.push(span);
  await browser.send('Page.startScreencast', { format: 'jpeg', quality: 82, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
}
async function cut() {
  if (!live) return;
  const { browser, span } = live;
  live = null;
  span.end = now();
  const last = await still(browser);
  await browser.send('Page.stopScreencast').catch(() => {});
  await waitFor(async () => now() - browser.lastShot > 1 || null, 20000, 100).catch(() => null); // (the queue drained)
  // Chrome's stamps are on another clock: the offset is the smallest arrival-minus-stamp gap (the frame that came quickest), measured, not assumed
  const fresh = browser.shots.filter((shot) => shot.stamp !== undefined);
  const offset = fresh.length ? Math.min(...fresh.map((shot) => shot.arrived - shot.stamp)) : 0;
  for (const shot of fresh) shot.t = shot.stamp + offset;
  if (last) browser.shots.push({ file: save(last), t: span.end - 0.01 });
  span.frames = browser.shots.filter((shot) => shot.t >= span.start && shot.t <= span.end).sort((p, q) => p.t - q.t);
  browser.shots = [];
  note(`span: ${span.frames.length} frames over ${(span.end - span.start).toFixed(1)} s (${(span.frames.length / (span.end - span.start)).toFixed(0)} a second)`);
}
// a caption from now until the next one (or the span's end)
function say(words) { note(`say ${words}`); live?.span.captions.push({ t: now(), words }); }
// an eased camera move to zoom z around a point (fractions of the screen), done in ms; ffmpeg draws it later
function zoomTo(z, cx = 0.5, cy = 0.5, ms = 900) {
  const span = live?.span; if (!span) return;
  const t0 = now();
  span.zooms.push({ t0, t1: t0 + ms / 1000, from: span.view, to: { z, cx, cy } });
  span.view = { z, cx, cy };
}
async function zoomOn(browser, selector, z, ms = 900) {
  const r = await browser.eval(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const b = e.getBoundingClientRect(); return JSON.stringify({ cx: (b.left + b.width / 2) / innerWidth, cy: (b.top + b.height / 2) / innerHeight }); })()`);
  if (!r) { note(`no zoom: ${selector} not found`); return; }
  const { cx, cy } = JSON.parse(r);
  zoomTo(z, cx, cy, ms);
}
// a stretch of a finished span, for the recap
function slice(span, from, seconds, words) {
  const to = from + seconds;
  const before = span.frames.filter((f) => f.t <= from).at(-1) ?? span.frames[0];
  const frames = [{ ...before, t: from }, ...span.frames.filter((f) => f.t > from && f.t < to)];
  return { kind: 'span', frames, captions: [{ t: from, words }], zooms: span.zooms, start: from, end: to };
}

// ---- driving the pages ----
// the pointer, drawn into the host's pages only for the recording (headless Chrome draws none)
const CURSOR = "(() => { const make = () => { if (document.getElementById('demo-cursor') || !document.body) return; const ns = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(ns, 'svg'); svg.id = 'demo-cursor'; svg.setAttribute('width', '26'); svg.setAttribute('height', '26'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', '#ffffff'); svg.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;display:none;filter:drop-shadow(0 1px 2px rgba(0,0,0,.7))'; const p = document.createElementNS(ns, 'path'); p.setAttribute('d', 'M4 2 L4 19 L8.5 14.8 L11.5 21.5 L14.2 20.3 L11.3 13.8 L17.5 13.8 Z'); p.setAttribute('fill', '#ffffff'); p.setAttribute('stroke', '#111111'); p.setAttribute('stroke-width', '1.3'); svg.append(p); document.body.append(svg); }; addEventListener('mousemove', (e) => { make(); const c = document.getElementById('demo-cursor'); if (!c) return; c.style.display = 'block'; c.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)'; }, true); })();";
async function newPlayer(name, host) {
  const label = `demo-${name.toLowerCase()}`;
  const browser = await openBrowser(label, { width: SIZE.width, height: SIZE.height, keep: label, opening: host });
  await browser.send('Emulation.setDeviceMetricsOverride', { width: SIZE.width, height: SIZE.height, deviceScaleFactor: host ? SIZE.scale : 1, mobile: false });
  await browser.send('Page.enable');
  if (host) await browser.send('Page.addScriptToEvaluateOnNewDocument', { source: CURSOR });
  if (browser.kept) await browser.clearSite(BASE);
  await browser.goto(`${BASE}/`);
  await browser.eval(`localStorage.setItem('overloaded.name', ${JSON.stringify(name)})`);
  browser.mouse = { x: SIZE.width * 0.6, y: SIZE.height * 0.6 };
  browser.filmed = host;
  watch(browser);
  return browser;
}
const mouse = (browser, type, x, y, buttons = 0) => browser.send('Input.dispatchMouseEvent', { type, x, y, buttons, ...(type === 'mouseMoved' ? {} : { button: 'left', clickCount: 1 }) });
// the pointer travels to a point like a hand would (only on the filmed browser)
async function glide(browser, x, y, ms = 420, buttons = 0) {
  const from = browser.mouse;
  const steps = browser.filmed ? Math.max(6, Math.round(ms / 22)) : 1;
  for (let n = 1; n <= steps; n++) {
    const p = n / steps; const e = p * p * (3 - 2 * p);
    await mouse(browser, 'mouseMoved', from.x + (x - from.x) * e, from.y + (y - from.y) * e, buttons);
    if (steps > 1) await sleep(ms / steps);
  }
  browser.mouse = { x, y };
}
const centerOf = (browser, selector) => browser.eval(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return JSON.stringify({ x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 30) }); })()`).then((p) => p && JSON.parse(p));
async function press(browser, selector) {
  await waitFor(async () => (await browser.eval(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)) || null, 10000, 100).catch(() => null);
  let p = await centerOf(browser, selector);
  if (!p) throw new Error(`nothing to press: ${selector}`);
  await glide(browser, p.x, p.y);
  p = (await centerOf(browser, selector)) ?? p; // (measured again where it is now, and pressed at once: a pause let the hand fan out from under the pointer)
  await waitFor(async () => !capture.busy || null, 2000, 5).catch(() => null);
  await mouse(browser, 'mouseMoved', p.x, p.y);
  await mouse(browser, 'mousePressed', p.x, p.y, 1);
  await mouse(browser, 'mouseReleased', p.x, p.y);
  browser.mouse = p;
}
const until = (browser, js, ms = 30000) => waitFor(async () => (await browser.eval(js)) || null, ms, 200);
const mine = (browser) => browser.eval(`document.querySelectorAll('#battlefield > .card').length`);
// play a card from the hand with its menu's Play, a land first if there is one (as the live checks do)
async function playCard(browser) {
  await browser.eval(`(() => { const hand = [...document.querySelectorAll('#hand > .card')]; const c = hand.find((x) => /Land/.test(x.getAttribute('aria-label') ?? x.title ?? '')) ?? hand[0]; if (!c) return; const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: Math.min(r.y + 20, innerHeight - 20) })); })()`);
  await sleep(250);
  await browser.eval(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === 'Play')?.click()`);
}
// the host drags a card from the hand onto the table, the way a player does; the menu's Play if the drag did not land
async function dragCard(browser, nth) {
  const before = await mine(browser);
  const from = await browser.eval(`(() => { const hand = [...document.querySelectorAll('#hand > .card')]; const lands = hand.filter((x) => /Land/.test(x.getAttribute('aria-label') ?? x.title ?? '')); const c = (${nth} === 0 ? lands[0] : hand.find((x) => !lands.includes(x))) ?? hand[0]; if (!c) return null; const r = c.getBoundingClientRect(); return JSON.stringify({ x: r.left + r.width / 2, y: Math.min(r.top + 40, innerHeight - 12) }); })()`);
  const to = await browser.eval(`(() => { const r = document.getElementById('battlefield')?.getBoundingClientRect(); if (!r) return null; const L = Math.max(r.left, 0), R = Math.min(r.right, innerWidth), T = Math.max(r.top, 0), B = Math.min(r.bottom, innerHeight - 160); return JSON.stringify({ x: L + (R - L) * (${nth} === 0 ? 0.35 : 0.55), y: T + (B - T) * 0.5 }); })()`);
  if (from && to) {
    const a = JSON.parse(from); const b = JSON.parse(to);
    await glide(browser, a.x, a.y, 380);
    await sleep(120);
    await mouse(browser, 'mousePressed', a.x, a.y, 1);
    await glide(browser, b.x, b.y, 650, 1);
    await mouse(browser, 'mouseReleased', b.x, b.y);
    await sleep(500);
  }
  if ((await mine(browser)) === before) { note('drag did not land: Play from the menu'); await playCard(browser); }
}

let server = null; let code = null; let hostAuth = null;
const browsers = [];
try {
  if (!process.argv.includes('--no-build')) { note('building the site (npm run build)'); execSync('npm run build', { stdio: ['ignore', 'ignore', 'inherit'] }); }
  server = await preview({ configFile: 'vite.config.js', logLevel: 'error', preview: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  for (const [n, name] of PLAYERS.entries()) browsers.push(await newPlayer(name, n === 0));
  const [host, ...guests] = browsers;
  items.push({ kind: 'card', lines: SCRIPT.title, big: true, length: HOLD.title / 1000 });

  // 2. the home page
  await host.goto(`${BASE}/`);
  await until(host, `Boolean(document.getElementById('create'))`);
  await sleep(1200);
  await record(host);
  say(SCRIPT.home);
  await sleep(1000);
  await zoomOn(host, '.hero-eyebrow', 1.25, 1400);
  await sleep(HOLD.read + 600);
  await cut();

  // 3 and 4. a decklist pasted on the deck page, then every card matched
  await host.goto(`${BASE}/deck`);
  await until(host, `Boolean(document.getElementById('new-deck'))`);
  await sleep(1000);
  await record(host);
  say(SCRIPT.paste);
  await sleep(600);
  await press(host, '#new-deck');
  await sleep(700);
  await zoomOn(host, '#deck-app textarea', 1.18, 800);
  await sleep(500);
  await host.eval(`(() => { const box = document.querySelector('#deck-app textarea'); box.focus(); box.value = ${JSON.stringify(SAMPLE_DECKS[0].text)}; box.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await until(host, `!document.getElementById('check').disabled`);
  await sleep(HOLD.read);
  zoomTo(1, 0.5, 0.5, 700);
  await press(host, '#check');
  say(SCRIPT.match);
  await until(host, `[...document.querySelectorAll('#deck-app img')].some((i) => i.complete && i.naturalWidth > 0)`, 4000).catch(() => note('deck picture still loading')); // (one picture: the rest load only when scrolled to, so waiting for all ran out the clock)
  await glide(host, SIZE.width * 0.97, SIZE.height * 0.55, 500); // (the pointer out of the way)
  marks.deck = { span: live.span, t: now() + 0.4 };
  await zoomOn(host, '#deck-app', 1.1, 1200);
  await sleep(HOLD.look);
  await cut();

  // 5 to 8. the lobby: create, friends join by the code, decks and Ready, the host starts
  await host.goto(`${BASE}/`);
  await until(host, `Boolean(document.getElementById('create'))`);
  await sleep(1000);
  await record(host);
  say(SCRIPT.create);
  await sleep(900);
  await press(host, '#create');
  await until(host, `!document.getElementById('table').hidden`);
  await until(host, `/^[A-Z0-9]{6}$/.test(document.getElementById('code').textContent.trim())`);
  code = (await text(host, 'code')).trim();
  hostAuth = await authOf(host);
  note(`table ${code}`);
  await sleep(1400);
  say(SCRIPT.invite);
  await zoomOn(host, '#code', 1.25, 900);
  await sleep(1200);
  await Promise.all(guests.map(async (guest, n) => { await sleep(n * 700); await guest.goto(`${BASE}/lobby/${code}`); await until(guest, `!document.getElementById('table').hidden`); }));
  await until(host, `document.querySelectorAll('#players .seat').length >= 4`, 30000).catch(() => null);
  zoomTo(1, 0.5, 0.5, 900);
  await sleep(1600);
  say(SCRIPT.ready);
  await press(host, '#deck-tiles .deck-choice');
  await sleep(700);
  await press(host, '#ready');
  // (the precon tiles are drawn again once the card list has loaded: each guest clicks until one shows as chosen)
  await Promise.all(guests.map(async (guest, n) => {
    await guest.eval(`document.getElementById('tab-precons').click()`);
    await until(guest, `(() => { if (document.querySelector('#precon-tiles .precon-choice.chosen')) return true; document.querySelectorAll('#precon-tiles .precon-choice')[${PRECON_PICKS[n]}]?.click(); return false; })()`, 40000);
    await sleep(500 + n * 600);
    await click(guest, 'ready');
  }));
  await until(host, `[...document.querySelectorAll('#players .seat')].filter((s) => s.dataset.ready === '1').length >= 4`, 40000);
  marks.lobby = { span: live.span, t: now() + 0.2 };
  await sleep(1400);
  say(SCRIPT.start);
  await press(host, '#view-switch button[data-view="shared"]');
  await sleep(700);
  await until(host, `!document.getElementById('start').disabled`);
  await host.eval(`document.querySelector('#first-switch button[data-first="1"]')?.click()`);
  await sleep(500);
  await press(host, '#start');
  await sleep(900);
  await cut(); // (before the table page loads: the next shot opens on the opening hand)

  // 9. the opening hand: one mulligan, then keep
  await until(host, `document.querySelectorAll('.opening-card').length === 7 && [...document.querySelectorAll('.opening-card img')].every((i) => i.complete)`, 40000);
  for (const guest of guests) await until(guest, `document.querySelectorAll('#hand .card').length === 7`, 40000);
  await sleep(1200);
  await record(host);
  say(SCRIPT.opening);
  await sleep(HOLD.read);
  await press(host, '.opening-mulligan');
  await sleep(600);
  await until(host, `document.querySelectorAll('.opening-card').length === 7 && !document.querySelector('.opening-mulligan').disabled || document.querySelector('.opening-keep:not([disabled])')`, 15000).catch(() => null);
  await sleep(HOLD.step + 600);
  for (let n = 0; n < 7 && (await host.eval(`document.querySelector('.opening-keep').disabled`)); n++) { await press(host, `.opening-card:nth-child(${n + 1})`); await sleep(400); } // (a mulligan that owes cards back)
  await press(host, '.opening-keep');
  await sleep(1500);
  await cut();

  // 10 to 12. your own cards, then all four boards, then the turn passes
  // (the side column folded and the table zoomed in on your cards; version 1 showed the cards as specks at 28%)
  await until(host, `document.querySelectorAll('#hand .card').length >= 7 && !document.querySelector('.opening')`, 20000).catch(() => null);
  await host.eval(`document.querySelector('button[aria-label="Fold the side column"]')?.click()`);
  await sleep(600);
  await host.eval(`document.querySelector('.plane-button[title="See the whole table"]')?.click()`);
  await sleep(700);
  for (let zoom = 0; zoom < 2; zoom++) { await host.eval(`[...document.querySelectorAll('.plane-button[title="Zoom in"]')].find((b) => b.getClientRects().length)?.click()`); await sleep(500); }
  note(`table zoom ${await host.eval(`document.querySelector('.plane-zoom')?.textContent`)}`);
  await sleep(900);
  await record(host);
  say(SCRIPT.play);
  await zoomOn(host, '#battlefield', 1.3, 1000);
  await dragCard(host, 0);
  await sleep(HOLD.step);
  await dragCard(host, 1);
  await glide(host, SIZE.width * 0.97, SIZE.height * 0.45, 500);
  await sleep(HOLD.step);
  say(SCRIPT.shared);
  zoomTo(1, 0.5, 0.5, 800);
  await host.eval(`document.querySelector('.plane-button[title="See the whole table"]')?.click()`);
  await sleep(900);
  zoomTo(1.08, 0.5, 0.48, 2500);
  for (let round = 0; round < 2; round++) for (const guest of guests) { await playCard(guest); await sleep(round ? 450 : 800); }
  marks.shared = { span: live.span, t: now() };
  await sleep(HOLD.read);
  say(SCRIPT.turn);
  zoomTo(1, 0.5, 0.5, 700);
  await press(host, '#turn-next');
  await glide(host, SIZE.width * 0.97, SIZE.height * 0.45, 400);
  await sleep(HOLD.look);
  await cut();

  // the four screens at once
  const shots = [];
  for (const [n, page] of browsers.entries()) { const file = `grid${n}.png`; await page.eval(`document.getElementById('demo-cursor')?.remove()`); const shot = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(WORK, file), Buffer.from(shot.data, 'base64')); shots.push(file); }
  items.push({ kind: 'grid', files: shots, caption: SCRIPT.grid, length: HOLD.grid / 1000 });

  // 13. the tutorial: the lesson list, then a lesson with the guide (tap for mana, Shock the opponent, resolve)
  await host.goto(`${BASE}/tutorial`);
  await until(host, `document.querySelectorAll('.tut-lesson-link').length > 0`);
  await sleep(1000);
  await record(host);
  say(SCRIPT.tutorial);
  await sleep(1800);
  await press(host, '.tut-lesson-link[data-lesson="basics-tap-mana"]');
  await until(host, `window.__tutorial?.lesson === 'basics-tap-mana' && Boolean(document.querySelector('.tut-target'))`, 15000);
  await sleep(900);
  await zoomOn(host, '#my-board', 1.12, 1000);
  // every step of the lesson until the guide says it is done; a press that changes nothing is tried again
  const stepNow = () => host.eval(`(document.querySelector('.guide-chip')?.textContent ?? '') + '|' + Boolean(document.querySelector('.tut-aim-target'))`);
  const isDone = () => host.eval(`document.querySelector('.guide-layer')?.dataset.tone === 'done'`);
  for (let tries = 0; tries < 12 && !(await isDone()); tries++) {
    const before = await stepNow();
    const target = (await host.eval(`Boolean(document.querySelector('.tut-aim-target'))`)) ? '.tut-aim-target' : '.tut-target';
    if (!(await host.eval(`Boolean(document.querySelector('${target}'))`))) break;
    await press(host, target);
    await waitFor(async () => ((await stepNow()) !== before || (await isDone())) || null, 3000, 100).catch(() => null);
    await sleep(HOLD.step - 400);
  }
  note(`tutorial done: ${await isDone()}`);
  await sleep(1600);
  await cut();

  // 14. the recap: three moments from earlier, clean cuts
  for (const key of ['deck', 'lobby', 'shared']) if (marks[key]) items.push({ ...slice(marks[key].span, marks[key].t, HOLD.recap / 1000, SCRIPT.recap), recap: true });
  items.push({ kind: 'card', lines: SCRIPT.end, big: false, length: HOLD.end / 1000 });
} finally {
  await cut().catch(() => {});
  if (code && hostAuth) await fetch(`${DB}/tables/${code}.json?auth=${encodeURIComponent(hostAuth.token)}`, { method: 'DELETE' }).then((r) => note(`table ${code} deleted: HTTP ${r.status}`)).catch((e) => note(`delete failed: ${e.message}`));
  await closeAllBrowsers();
  await server?.close();
}

// ---- ffmpeg: one clip per item (zoomed and captioned), the recap's clips joined, then crossfades and music ----
const FPS = 30;
const fit = `scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0x101014,setsar=1`;
const encode = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', '-r', String(FPS)];
let textNumber = 0;
const textFile = (words) => { const file = `t${++textNumber}.txt`; writeFileSync(join(WORK, file), words); return file; };
const caption = (words, from, to) => `drawtext=fontfile=bold.ttf:textfile=${textFile(words)}:fontsize=44:fontcolor=white:box=1:boxcolor=0x000000@0.62:boxborderw=22:x=(w-text_w)/2:y=h-text_h-64:enable='between(t,${from.toFixed(2)},${to.toFixed(2)})'`;
// a zoom value over time: where it started plus each eased move (smoothstep) so far; T is the clip's own time
function curve(item, key) {
  const parts = [item.zooms[0]?.from[key] ?? (key === 'z' ? 1 : 0.5)];
  for (const m of item.zooms) {
    const P = `clip((on/${FPS}+${(item.start - m.t0).toFixed(3)})/${(m.t1 - m.t0).toFixed(3)},0,1)`;
    parts.push(`(${(m.to[key] - m.from[key]).toFixed(4)})*${P}*${P}*(3-2*${P})`);
  }
  return parts.join('+');
}
const zoompan = (item) => `scale=3840:2160:flags=lanczos,zoompan=z='${curve(item, 'z')}':x='clip((${curve(item, 'cx')})*iw-iw/zoom/2,0,iw-iw/zoom)':y='clip((${curve(item, 'cy')})*ih-ih/zoom/2,0,ih-ih/zoom)':d=1:s=1920x1080:fps=${FPS}`;
const clips = [];
const recap = [];
for (const [n, item] of items.entries()) {
  const clip = `clip${n}.mp4`;
  if (item.kind === 'card') {
    const [first, ...rest] = item.lines;
    const lines = [`drawtext=fontfile=bold.ttf:textfile=${textFile(first)}:fontsize=${item.big ? 130 : 96}:fontcolor=0xe3b341:x=(w-text_w)/2:y=h/2-${item.big ? 170 : 250}`];
    rest.forEach((line, i) => { const small = i === rest.length - 1 && !item.big; lines.push(`drawtext=fontfile=${small ? 'regular' : 'bold'}.ttf:textfile=${textFile(line)}:fontsize=${small ? 28 : item.big ? 52 : 46}:fontcolor=${i === 0 ? 'white' : '0xb9b2a0'}:x=(w-text_w)/2:y=h/2${item.big ? '+20' : `-40+${i * 76}`}`); });
    ff(['-f', 'lavfi', '-i', `color=c=0x14141a:s=1920x1080:r=${FPS}:d=${item.length}`, '-vf', lines.join(','), ...encode, clip]);
  } else if (item.kind === 'grid') {
    const inputs = item.files.flatMap((file) => ['-loop', '1', '-t', String(item.length), '-i', file]);
    const scaled = item.files.map((_, i) => `[${i}:v]scale=956:538:force_original_aspect_ratio=decrease,pad=960:540:(ow-iw)/2:(oh-ih)/2:color=0x101014[g${i}]`).join(';');
    const names = PLAYERS.map((name, i) => `drawtext=fontfile=bold.ttf:textfile=${textFile(name)}:fontsize=34:fontcolor=white:box=1:boxcolor=0x000000@0.6:boxborderw=10:x=${(i % 2) * 960 + 20}:y=${Math.floor(i / 2) * 540 + 20}`).join(',');
    ff([...inputs, '-filter_complex', `${scaled};[g0][g1][g2][g3]xstack=inputs=4:layout=0_0|960_0|0_540|960_540,fps=${FPS}[s];[s]${names},${caption(item.caption, 0, item.length)}[v]`, '-map', '[v]', '-t', String(item.length), ...encode, clip]);
  } else {
    const list = ['ffconcat version 1.0'];
    item.frames.forEach((frame, i) => list.push(`file '${frame.file}'`, `duration ${Math.max(0.001, (item.frames[i + 1]?.t ?? item.end) - frame.t).toFixed(4)}`)); // (exact: version 1's 1/30 floor stretched busy scenes)
    list.push(`file '${item.frames.at(-1).file}'`);
    writeFileSync(join(WORK, `list${n}.txt`), list.join('\n'));
    const length = item.end - item.start;
    const words = item.captions.map((c, i) => caption(c.words, c.t - item.start, (item.captions[i + 1]?.t ?? item.end) - item.start));
    const camera = item.zooms.length ? [zoompan(item)] : [];
    ff(['-f', 'concat', '-safe', '0', '-i', `list${n}.txt`, '-vf', [`fps=${FPS}`, fit, ...camera, ...words].join(','), '-t', length.toFixed(2), ...encode, clip]);
  }
  if (item.recap) recap.push(clip); else clips.push(clip);
  if (item.recap && recap.length === 1) clips.push('recap.mp4'); // (the recap's place in the order)
  note(`clip ${n + 1} of ${items.length}: ${item.kind}${item.recap ? ' (recap)' : ''}`);
}
if (recap.length) { writeFileSync(join(WORK, 'recap.txt'), recap.map((clip) => `file '${clip}'`).join('\n')); ff(['-f', 'concat', '-safe', '0', '-i', 'recap.txt', '-c', 'copy', 'recap.mp4']); }

// crossfades between the sections, a fade from and to black, and the music under it all
const lengths = clips.map(lengthOf);
const total = lengths.reduce((a, b) => a + b, 0) - FADE * (clips.length - 1);
const chain = [clips.map((_, i) => `[${i}:v]settb=AVTB,fps=${FPS},format=yuv420p[c${i}]`).join(';')];
let last = 'c0'; let at = lengths[0];
for (let i = 1; i < clips.length; i++) { chain.push(`[${last}][c${i}]xfade=transition=fade:duration=${FADE}:offset=${(at - FADE).toFixed(3)}[x${i}]`); last = `x${i}`; at += lengths[i] - FADE; }
chain.push(`[${last}]fade=t=in:d=0.4,fade=t=out:st=${(total - 0.6).toFixed(2)}:d=0.6[v]`);
const music = existsSync(MUSIC);
if (music) chain.push(`[${clips.length}:a]atrim=0:${total.toFixed(2)},loudnorm=I=-21:TP=-6:LRA=7,aresample=48000,afade=t=in:d=0.8,afade=t=out:st=${(total - 1.5).toFixed(2)}:d=1.5[a]`);
else note(`no music: ${MUSIC} is missing`);
mkdirSync('demo', { recursive: true });
ff([...clips.flatMap((clip) => ['-i', clip]), ...(music ? ['-i', MUSIC] : []), '-filter_complex', chain.join(';'), '-map', '[v]', ...(music ? ['-map', '[a]', '-c:a', 'aac', '-b:a', '192k'] : []), ...encode, '-movflags', '+faststart', '-t', total.toFixed(2), OUT]);

const seconds = lengthOf(OUT);
console.log(`Wrote ${OUT}: ${seconds.toFixed(1)} seconds (${clips.length} sections). ${seconds >= 60 && seconds <= 120 ? 'Within 60 to 120 seconds.' : 'OUTSIDE 60 to 120 seconds: change HOLD or SCRIPT.'}`);
if (process.argv.includes('--keep-frames')) console.log(`Frames kept in ${WORK}`); else rmSync(WORK, { recursive: true, force: true });
if (seconds < 60 || seconds > 120) process.exitCode = 1;
