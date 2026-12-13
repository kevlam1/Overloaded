// The demo video for TCSS 490 Artifact 5 (Kevin, 2026-12-12: "a high quality animated or recorded 1.5-2 minute video"; four players "since thats what commander is about").
// It records the REAL site in headless Chrome on this machine (Chrome's own screen capture, Page.startScreencast), four test players against the real database, then
// ffmpeg burns in the captions, adds a title and an end card, and joins it all into demo/overloaded-demo.mp4. ffprobe checks the length (the course needs 60 to 120 seconds).
// Run: node --env-file=.env demo/make-video.mjs [--keep-frames]
// Needs ffmpeg and ffprobe (winget install --id Gyan.FFmpeg); found on the PATH, in FFMPEG_DIR, or where winget puts them.
// The words and timings are all in SCRIPT and HOLD below: change them there and run again.
import { createServer } from 'vite';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { openBrowser, closeAllBrowsers, waitFor, authOf, sleep, text, tableShown, click } from '../scripts/lib/browser.mjs';
import { LIVE_PORT } from '../scripts/lib/live-port.mjs';
import { SAMPLE_DECKS } from '../shared/sample-decks.mjs';

// ---- the words on screen, scene by scene (short: Kevin, 2026-11-18) ----
const SCRIPT = {
  title: ['Overloaded', 'Play Magic with friends in the browser', 'No installs. No accounts. Nothing to buy.'],
  deck: ['Paste a decklist from Moxfield, Archidekt or ManaBox', 'Every card is matched and shown, ready to play'],
  lobby: ['Make a table and share its code', 'Friends join, pick a deck or a precon, and ready up', 'The host picks the Shared view and starts'],
  table: ['Four players, one shared table, live', 'Every move shows up for everyone at once', 'Hands stay hidden: you can only read your own', 'Passing the turn tells the next player'],
  grid: 'Four separate browsers, one game',
  tutorial: ['New to Magic? 55 short lessons teach the rules', 'A guide shows what to click, step by step', 'Lesson done'],
  end: ['Overloaded', 'overloaded-spell.vercel.app', 'Built with Claude Code for TCSS 490', 'Unofficial fan content. Not approved or endorsed by Wizards of the Coast.'],
};
// ---- how long things stay on screen, in milliseconds ----
const HOLD = { card: 6000, read: 4000, grid: 7000, step: 2400 };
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

const WORK = mkdtempSync(join(tmpdir(), 'overloaded-demo-'));
copyFileSync('C:/Windows/Fonts/segoeuib.ttf', join(WORK, 'bold.ttf'));
copyFileSync('C:/Windows/Fonts/segoeui.ttf', join(WORK, 'regular.ttf'));
const ff = (args) => execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { cwd: WORK, stdio: ['ignore', 'inherit', 'inherit'] });

// ---- the tape: spans recorded from one browser at a time, stills and cards, in order ----
const items = [];
let frameNumber = 0;
let live = null; // { browser, span }
const now = () => Date.now() / 1000;
// Chrome's own screen capture (Page.startScreencast) sends a frame when the page changes, stamped with the time it was drawn (the same machine clock as Date.now).
// Big frames queue up on the way and arrive seconds late, so a span takes its frames by that stamp once the queue has drained, never by when they arrive.
// (Three cuts went wrong before this: frames still queued when a scene ended were dropped or filed under the next scene, so the zoom and the tutorial's end were missing.)
const capture = { held: false, busy: false }; // (press holds clicks off any screenshot in progress)
const save = (data) => { const file = `f${String(++frameNumber).padStart(6, '0')}.jpg`; writeFileSync(join(WORK, file), Buffer.from(data, 'base64')); return file; };
const still = async (browser) => { capture.busy = true; try { return (await browser.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 }))?.data ?? null; } catch { return null; } finally { capture.busy = false; } };
function watch(browser) {
  browser.shots = [];
  browser.lastShot = 0;
  browser.on('Page.screencastFrame', (params) => {
    browser.send('Page.screencastFrameAck', { sessionId: params.sessionId }).catch(() => {});
    browser.events.length = 0; // (the helper keeps every event: without this each picture would stay in memory)
    browser.lastShot = now();
    const arrived = now();
    browser.shots.push({ file: save(params.data), stamp: params.metadata?.timestamp ?? arrived, arrived });
  });
}
async function record(browser) {
  const span = { kind: 'span', frames: [], captions: [], start: now(), end: 0 };
  const first = await still(browser);
  if (first) browser.shots.push({ file: save(first), t: span.start });
  live = { browser, span };
  items.push(span);
  await browser.send('Page.startScreencast', { format: 'jpeg', quality: 80, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 2 });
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
  console.log(`Clock offset ${offset.toFixed(3)} s, latest arrival ${fresh.length ? Math.max(...fresh.map((shot) => shot.arrived - shot.t)).toFixed(2) : 0} s late`);
  if (last) browser.shots.push({ file: save(last), t: span.end - 0.01 });
  span.frames = browser.shots.filter((shot) => shot.t >= span.start && shot.t <= span.end).sort((p, q) => p.t - q.t);
  browser.shots = [];
  console.log(`Span: ${span.frames.length} frames over ${(span.end - span.start).toFixed(1)} s`);
}
// a caption from now until the next one (or the span's end)
function say(words) { note(`say ${words}`); live?.span.captions.push({ t: now(), words }); }

// ---- driving the pages ----
async function newPlayer(name) {
  const browser = await openBrowser(`demo-${name.toLowerCase()}`, { width: SIZE.width, height: SIZE.height, keep: `demo-${name.toLowerCase()}` });
  await browser.send('Emulation.setDeviceMetricsOverride', { width: SIZE.width, height: SIZE.height, deviceScaleFactor: name === PLAYERS[0] ? SIZE.scale : 1, mobile: false });
  await browser.send('Page.enable');
  if (browser.kept) await browser.clearSite(BASE);
  await browser.goto(`${BASE}/`);
  await browser.eval(`localStorage.setItem('overloaded.name', ${JSON.stringify(name)})`);
  watch(browser);
  return browser;
}
const T0 = Date.now(); const note = (what) => console.log(`${((Date.now() - T0) / 1000).toFixed(1)}s ${what}`);
async function press(browser, selector) {
  note(`press ${selector}`);
  await waitFor(async () => (await browser.eval(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)) || null, 10000, 100).catch(() => null);
  const p = await browser.eval(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return JSON.stringify({ x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 30) }); })()`);
  if (!p) throw new Error(`nothing to press: ${selector}`);
  const { x, y } = JSON.parse(p);
  capture.held = true;
  await waitFor(async () => !capture.busy || null, 2000, 5).catch(() => null);
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); // (pressed at once: a pause let the hand fan out and move the card from under the pointer)
  await browser.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
  capture.held = false;
}
const until = (browser, js, ms = 30000) => waitFor(async () => (await browser.eval(js)) || null, ms, 200);
// play a card from the hand with its menu's Play, a land first if there is one (as the live checks do)
async function playCard(browser) {
  await browser.eval(`(() => { const hand = [...document.querySelectorAll('#hand > .card')]; const c = hand.find((x) => /Land/.test(x.getAttribute('aria-label') ?? x.title ?? '')) ?? hand[0]; if (!c) return; const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: Math.min(r.y + 20, innerHeight - 20) })); })()`);
  await sleep(250);
  await browser.eval(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === 'Play')?.click()`);
}

let server = null; let code = null; let hostAuth = null;
const browsers = [];
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  for (const name of PLAYERS) browsers.push(await newPlayer(name));
  const [host, ...guests] = browsers;
  items.push({ kind: 'card', lines: SCRIPT.title, big: true });

  // 1. a deck pasted on the deck page
  await host.goto(`${BASE}/deck`);
  await until(host, `Boolean(document.getElementById('new-deck'))`);
  await sleep(1200);
  await record(host);
  say(SCRIPT.deck[0]);
  await sleep(800);
  await press(host, '#new-deck');
  await sleep(900);
  await host.eval(`(() => { const box = document.querySelector('#deck-app textarea'); box.focus(); box.value = ${JSON.stringify(SAMPLE_DECKS[0].text)}; box.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await until(host, `!document.getElementById('check').disabled`);
  await sleep(HOLD.read);
  await press(host, '#check');
  say(SCRIPT.deck[1]);
  await sleep(HOLD.read + 1500);
  await cut();

  // 2. the lobby: the host makes a table, three friends join by its code and pick precons (before filming: their precon lists take a while to load)
  await host.goto(`${BASE}/`);
  await until(host, `Boolean(document.getElementById('create'))`);
  await host.eval(`document.getElementById('create').click()`);
  await until(host, `!document.getElementById('table').hidden`);
  await until(host, `/^[A-Z0-9]{6}$/.test(document.getElementById('code').textContent.trim())`);
  code = (await text(host, 'code')).trim();
  hostAuth = await authOf(host);
  console.log(`Table ${code}`);
  for (const [n, guest] of guests.entries()) {
    await guest.goto(`${BASE}/lobby/${code}`);
    await until(guest, `!document.getElementById('table').hidden`);
    await guest.eval(`document.getElementById('tab-precons').click()`);
    // (the tiles are drawn again once the card list has loaded: click until one shows as chosen)
    await until(guest, `(() => { if (document.querySelector('#precon-tiles .precon-choice.chosen')) return true; document.querySelectorAll('#precon-tiles .precon-choice')[${PRECON_PICKS[n]}]?.click(); return false; })()`, 40000);
  }
  await until(host, `document.querySelectorAll('#deck-tiles .deck-choice').length > 0`);
  await sleep(1500);
  await record(host);
  say(SCRIPT.lobby[0]);
  await sleep(HOLD.read);
  await press(host, '#deck-tiles .deck-choice');
  await sleep(900);
  await click(host, 'ready');
  await sleep(600);
  say(SCRIPT.lobby[1]);
  for (const guest of guests) { await click(guest, 'ready'); await sleep(1100); } // (they joined before filming: on camera they ready up)
  await until(host, `[...document.querySelectorAll('#players .seat')].filter((s) => s.dataset.ready === '1').length >= 4`, 40000);
  say(SCRIPT.lobby[2]);
  await press(host, '#view-switch button[data-view="shared"]');
  await sleep(900);
  await until(host, `!document.getElementById('start').disabled`);
  await host.eval(`document.querySelector('#first-switch button[data-first="1"]')?.click()`);
  await sleep(700);
  await press(host, '#start');
  await sleep(700);
  await cut(); // (before the table page loads: the caption sat on a blank page)
  for (const page of browsers) await until(page, `document.querySelectorAll('#hand .card').length === 7`, 40000);
  await sleep(1500);

  // 3. the Shared view: everyone plays, the host passes the turn
  // (the side column folded and the whole table fitted, so four homes get the full width; Kevin's first cut showed the cards as specks at 28%)
  await host.eval(`document.querySelector('button[aria-label="Fold the side column"]')?.click()`);
  await sleep(600);
  await host.eval(`document.querySelector('.plane-button[title="See the whole table"]')?.click()`);
  await sleep(800);
  await record(host);
  say(SCRIPT.table[0]);
  await playCard(host);
  await sleep(HOLD.step);
  await playCard(host);
  await sleep(HOLD.step);
  say(SCRIPT.table[1]);
  for (let round = 0; round < 2; round++) for (const guest of guests) { await playCard(guest); await sleep(round ? 500 : 900); }
  await sleep(HOLD.step);
  say(SCRIPT.table[2]);
  await playCard(host);
  await sleep(900);
  for (let zoom = 0; zoom < 2; zoom++) { await host.eval(`[...document.querySelectorAll('.plane-button[title="Zoom in"]')].find((b) => b.getClientRects().length)?.click()`); await sleep(700); } // (a closer look: the visible + button)
  console.log('Zoom after +:', await host.eval(`document.querySelector('.plane-zoom')?.textContent`));
  await sleep(HOLD.read);
  say(SCRIPT.table[3]);
  await press(host, '#turn-next');
  await sleep(HOLD.read + 800);
  await cut();

  // 4. all four screens at once
  const shots = [];
  for (const [n, page] of browsers.entries()) { const file = `grid${n}.png`; const shot = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(WORK, file), Buffer.from(shot.data, 'base64')); shots.push(file); }
  items.push({ kind: 'grid', files: shots, caption: SCRIPT.grid });

  // 5. the tutorial: tap for mana, Shock the opponent, resolve
  await host.goto(`${BASE}/tutorial/basics-tap-mana`);
  await until(host, `window.__tutorial?.lesson === 'basics-tap-mana'`);
  await sleep(1500);
  await record(host);
  say(SCRIPT.tutorial[0]);
  await sleep(HOLD.read);
  say(SCRIPT.tutorial[1]);
  // every step of the lesson until the guide says it is done; a press that changes nothing is tried again
  const stepNow = () => host.eval(`(document.querySelector('.guide-chip')?.textContent ?? '') + '|' + Boolean(document.querySelector('.tut-aim-target'))`);
  const isDone = () => host.eval(`document.querySelector('.guide-layer')?.dataset.tone === 'done'`);
  for (let tries = 0; tries < 12 && !(await isDone()); tries++) {
    const before = await stepNow();
    const target = (await host.eval(`Boolean(document.querySelector('.tut-aim-target'))`)) ? '.tut-aim-target' : '.tut-target';
    if (!(await host.eval(`Boolean(document.querySelector('${target}'))`))) break;
    await press(host, target);
    await waitFor(async () => ((await stepNow()) !== before || (await isDone())) || null, 3000, 100).catch(() => null);
    await sleep(HOLD.step);
  }
  console.log('Tutorial done:', await isDone());
  if (await isDone()) say(SCRIPT.tutorial[2]); // (only when it is: the first cut said it while still aiming)
  await sleep(HOLD.read + 600);
  await cut();
  items.push({ kind: 'card', lines: SCRIPT.end, big: false });
} finally {
  await cut().catch(() => {});
  if (code && hostAuth) await fetch(`${DB}/tables/${code}.json?auth=${encodeURIComponent(hostAuth.token)}`, { method: 'DELETE' }).then((r) => console.log(`Table ${code} deleted: HTTP ${r.status}`)).catch((e) => console.log('Delete failed:', e.message));
  await closeAllBrowsers();
  await server?.close();
}

// ---- ffmpeg: one clip per item, captions burned in, then joined ----
const FPS = 30;
const fit = `scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0x101014,setsar=1`;
let textNumber = 0;
const textFile = (words) => { const file = `t${++textNumber}.txt`; writeFileSync(join(WORK, file), words); return file; };
const caption = (words, from, to) => `drawtext=fontfile=bold.ttf:textfile=${textFile(words)}:fontsize=44:fontcolor=white:box=1:boxcolor=0x000000@0.62:boxborderw=22:x=(w-text_w)/2:y=h-text_h-70:enable='between(t,${from.toFixed(2)},${to.toFixed(2)})'`;
const fades = (length) => `fade=t=in:st=0:d=0.35,fade=t=out:st=${Math.max(0, length - 0.35).toFixed(2)}:d=0.35`;
const encode = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(FPS)];
const clips = [];
for (const [n, item] of items.entries()) {
  const clip = `clip${n}.mp4`;
  if (item.kind === 'card') {
    const length = HOLD.card / 1000;
    const [first, ...rest] = item.lines;
    const lines = [`drawtext=fontfile=bold.ttf:textfile=${textFile(first)}:fontsize=${item.big ? 120 : 96}:fontcolor=0xe3b341:x=(w-text_w)/2:y=h/2-${item.big ? 210 : 230}`];
    rest.forEach((line, i) => lines.push(`drawtext=fontfile=${i === rest.length - 1 && !item.big ? 'regular' : 'bold'}.ttf:textfile=${textFile(line)}:fontsize=${i === rest.length - 1 && !item.big ? 28 : 46}:fontcolor=${i === 0 ? 'white' : '0xb9b2a0'}:x=(w-text_w)/2:y=h/2-20+${i * 80}`));
    ff(['-f', 'lavfi', '-i', `color=c=0x14141a:s=1920x1080:r=${FPS}:d=${length}`, '-vf', [...lines, fades(length)].join(','), ...encode, clip]);
  } else if (item.kind === 'grid') {
    const length = HOLD.grid / 1000;
    const inputs = item.files.flatMap((file) => ['-loop', '1', '-t', String(length), '-i', file]);
    const scaled = item.files.map((_, i) => `[${i}:v]scale=956:538:force_original_aspect_ratio=decrease,pad=960:540:(ow-iw)/2:(oh-ih)/2:color=0x101014[g${i}]`).join(';');
    const names = PLAYERS.map((name, i) => `drawtext=fontfile=bold.ttf:textfile=${textFile(name)}:fontsize=34:fontcolor=white:box=1:boxcolor=0x000000@0.6:boxborderw=10:x=${(i % 2) * 960 + 20}:y=${Math.floor(i / 2) * 540 + 20}`).join(',');
    ff([...inputs, '-filter_complex', `${scaled};[g0][g1][g2][g3]xstack=inputs=4:layout=0_0|960_0|0_540|960_540[s];[s]${names},${caption(item.caption, 0, length)},${fades(length)}[v]`, '-map', '[v]', '-t', String(length), ...encode, clip]);
  } else {
    const list = ['ffconcat version 1.0'];
    item.frames.forEach((frame, i) => {
      const next = item.frames[i + 1]?.t ?? item.end;
      list.push(`file '${frame.file}'`, `duration ${Math.max(0.001, next - frame.t).toFixed(4)}`);
    });
    list.push(`file '${item.frames.at(-1).file}'`);
    writeFileSync(join(WORK, `list${n}.txt`), list.join('\n'));
    const length = item.end - item.start;
    const words = item.captions.map((c, i) => caption(c.words, c.t - item.start, (item.captions[i + 1]?.t ?? item.end) - item.start));
    ff(['-f', 'concat', '-safe', '0', '-i', `list${n}.txt`, '-vf', [`fps=${FPS}`, fit, ...words, fades(length)].join(','), '-t', length.toFixed(2), ...encode, clip]);
  }
  clips.push(clip);
  console.log(`Clip ${n + 1} of ${items.length}: ${item.kind}`);
}
writeFileSync(join(WORK, 'clips.txt'), clips.map((clip) => `file '${clip}'`).join('\n'));
mkdirSync('demo', { recursive: true });
ff(['-f', 'concat', '-safe', '0', '-i', 'clips.txt', '-c', 'copy', '-movflags', '+faststart', OUT]);

const seconds = Number(execFileSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', OUT]).toString().trim());
console.log(`Wrote ${OUT}: ${seconds.toFixed(1)} seconds (${items.length} parts). ${seconds >= 60 && seconds <= 120 ? 'Within 60 to 120 seconds.' : 'OUTSIDE 60 to 120 seconds: change HOLD or SCRIPT.'}`);
if (process.argv.includes('--keep-frames')) console.log(`Frames kept in ${WORK}`); else rmSync(WORK, { recursive: true, force: true });
if (seconds < 60 || seconds > 120) process.exitCode = 1;
