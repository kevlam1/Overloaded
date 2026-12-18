// Short browser check of the chat wheel (frontend/src/quick-chat.js, Kevin 2026-12-17): held, it opens at the pointer and letting go on a slice sends it; letting go in the
// middle sends nothing; a quick tap leaves it open for a click, and the mouse wheel flips pages; it stays inside the window; keys go round it and do not reach the page; every
// word lies inside its slice at both sizes; Settings' switch makes it large; under reduced motion it only fades. The wheel needs no database, so it is opened on the solo page with the real module and real mouse and key input; the live table's
// own use of it (the key, the write, the bubbles) is checked in scripts/check-life-peek-live.mjs. Run from the repo root: node scripts/check-chat-wheel-ui.mjs [--screenshot]
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';
import { WHEEL_PAGES } from '../shared/quick-chat.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('Chat wheel checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }

const PORT = 5227;
const PAGE = `http://127.0.0.1:${PORT}/pages/solo/index.html`;
const SHOTS = process.argv.includes('--screenshot');
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) { failures.push(label); console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); } };

const TEXT = 'COMMANDER:\n1 Krenko, Mob Boss\n\nDECK:\n30 Mountain\n4 Lightning Bolt\n4 Goblin Guide\n4 Shock';
const cards = JSON.parse(readFileSync('frontend/public/data/cards.json', 'utf8'));
const parsed = parseDeckText(TEXT);
const preview = makePreview(parsed, matchDeck(buildCardIndex(cards), parsed.entries));
const built = buildSavedDeck(preview, { name: 'Wheel deck', text: TEXT, commanderIds: preview.commander.ids });
if (!built.ok) { console.log('The test deck could not be built.'); process.exit(1); }
const art = (url) => ({ type: 'image/svg+xml', text: `<svg xmlns="http://www.w3.org/2000/svg" width="146" height="204"><rect width="146" height="204" fill="hsl(${parseInt(url.split('/').pop().slice(0, 4), 16) % 360},45%,38%)"/></svg>` });

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('chat-wheel-ui', { width: 1366, height: 768 });
  const ev = (expression) => browser.eval(expression);
  const motion = (value) => browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  await browser.fakeImages('https://cards.scryfall.io/*', art);
  await browser.fakeImages('https://backs.scryfall.io/*', null);
  await browser.goto(PAGE);
  await ev(`localStorage.clear(); localStorage.setItem('overloaded.deck', ${JSON.stringify(serializeDeck(built.deck))});`);
  await browser.goto(PAGE);
  await waitFor(async () => (await ev("!document.getElementById('game').hidden")) || null, 15000, 50);
  // the page's part, as on the live table: B down opens the wheel at the pointer, held; what it sends is recorded. Keys that reach the page are recorded too.
  await ev(`(async () => {
    const m = await import('/src/quick-chat.js');
    window.__picked = []; window.__reached = []; window.__at = null;
    document.addEventListener('pointermove', (e) => { window.__at = { x: e.clientX, y: e.clientY }; }, { passive: true });
    document.addEventListener('keydown', (e) => { window.__reached.push(e.key); if (e.code === 'KeyB' && !e.repeat) m.openChatWheel({ at: window.__at, held: e.code, isChatKey: (k) => k.code === 'KeyB', color: 'rgb(78, 190, 170)', onPick: (id) => window.__picked.push(id) }); });
  })()`);
  await sleep(200);
  const mouse = (x, y) => browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  const clickAt = async (x, y, button = 'left') => { await browser.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, buttons: button === 'left' ? 1 : 2, clickCount: 1 }); await browser.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, buttons: 0, clickCount: 1 }); };
  const key = async (type, keyName, code, vk) => browser.send('Input.dispatchKeyEvent', { type, key: keyName, code, windowsVirtualKeyCode: vk, ...(type === 'keyDown' && keyName.length === 1 ? { text: keyName } : {}) });
  const bDown = () => key('keyDown', 'b', 'KeyB', 66);
  const bUp = () => key('keyUp', 'b', 'KeyB', 66);
  const wheelLook = () => ev(`(() => { const w = document.querySelector('.chat-wheel'); if (!w) return null; const r = w.getBoundingClientRect(); return { size: Math.round(r.width), x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), labels: [...w.querySelectorAll('.wheel-label')].map((l) => l.textContent), lit: w.querySelector('.wheel-label.on')?.textContent ?? null, hub: w.querySelector('.wheel-hub-title').textContent, still: w.classList.contains('still') }; })()`);
  const toward = (centre, slice, far = 90) => ({ x: centre.x + Math.sin((slice / 8) * 2 * Math.PI) * far, y: centre.y - Math.cos((slice / 8) * 2 * Math.PI) * far });
  const gone = async () => Boolean(await waitFor(async () => (await ev(`!document.querySelector('.chat-wheel')`)) || null, 2000, 40).catch(() => false));
  const [chat1, chat2, game] = WHEEL_PAGES.map((page) => page.presets.map((preset) => preset.text));
  // the words of each slice that are not all inside it: each line's corners, tested against the slice's own shape (its fill, or the stroke that rounds its corners)
  const misfits = (onlyLit = false) => ev(`((onlyLit) => { const w = document.querySelector('.chat-wheel'); const box = w.getBoundingClientRect(); const paths = [...w.querySelectorAll('.wheel-slice path')]; return [...w.querySelectorAll('.wheel-label')].filter((label, n) => !onlyLit || label.classList.contains('on')).filter((label) => { const n = [...w.querySelectorAll('.wheel-label')].indexOf(label); const into = paths[n].getCTM().inverse(); const range = document.createRange(); range.selectNodeContents(label); return [...range.getClientRects()].some((r) => [[r.left, r.top], [r.right, r.top], [r.left, r.bottom], [r.right, r.bottom]].some(([x, y]) => { const at = new DOMPoint(x - box.left, y - box.top).matrixTransform(into); return !paths[n].isPointInFill(at) && !paths[n].isPointInStroke(at); })); }).map((label) => label.textContent); })(${onlyLit})`);
  const scroll = async () => { await browser.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 600, y: 400, deltaX: 0, deltaY: 120 }); await sleep(600); };

  await motion('no-preference');
  // held: it opens at the pointer with the Talk page
  await mouse(600, 400); await sleep(60);
  await bDown();
  if (SHOTS) { await sleep(130); await browser.screenshot('scratch-wheel-opening.png'); await sleep(320); } else await sleep(450);
  const opened = await wheelLook();
  check('holding B opens the small wheel (256 px) centred on the pointer, with the eight of Chat #1', opened?.size === 256 && opened.x === 600 && opened.y === 400 && JSON.stringify(opened.labels) === JSON.stringify(chat1) && opened.hub === 'Chat #1', JSON.stringify(opened));
  // a swipe toward GG lights it, and letting go of B sends it
  for (let n = 1; n <= 6; n++) { const p = toward(opened, chat1.indexOf('GG'), n * 15); await mouse(p.x, p.y); await sleep(25); }
  await sleep(300);
  const aimed = await wheelLook();
  if (SHOTS) await browser.screenshot('scratch-wheel-gg.png');
  check('swiping toward GG lights its slice', aimed?.lit === 'GG', JSON.stringify(aimed?.lit));
  await bUp(); await sleep(60);
  check('letting go of B sends GG, once', JSON.stringify(await ev('window.__picked.splice(0)')) === '["gg"]');
  if (SHOTS) { await sleep(90); await browser.screenshot('scratch-wheel-sent.png'); }
  const bubbles = await ev(`document.querySelectorAll('.wheel-burst').length`);
  check('...and the wheel goes away, with no bubbles (Kevin, 2026-12-17)', bubbles === 0 && (await gone()), String(bubbles));
  // held and let go in the middle: nothing
  await mouse(600, 400);
  await bDown(); await sleep(400); await bUp(); await sleep(60);
  check('letting go in the middle, after holding, sends nothing and closes it', (await ev('window.__picked.length')) === 0 && (await gone()));
  // a quick tap leaves it open; the mouse wheel flips to Chat #2; a click on a slice sends
  await bDown(); await sleep(80); await bUp(); await sleep(400);
  check('a quick tap of B leaves it open for a click', (await wheelLook()) !== null);
  await scroll();
  const flipped = await wheelLook();
  if (SHOTS) await browser.screenshot('scratch-wheel-game.png');
  check('scrolling flips it to the eight of Chat #2', flipped?.hub === 'Chat #2' && JSON.stringify(flipped.labels) === JSON.stringify(chat2), JSON.stringify(flipped));
  const yes = toward(flipped, chat2.indexOf('Yes'));
  await mouse(yes.x, yes.y); await sleep(200);
  await clickAt(yes.x, yes.y); await sleep(60);
  check('clicking Yes sends it', JSON.stringify(await ev('window.__picked.splice(0)')) === '["yes"]' && (await gone()));
  // it opens on the page last used, and a click on the middle flips back
  await bDown(); await sleep(80); await bUp(); await sleep(400);
  const again = await wheelLook();
  await clickAt(again.x, again.y); await sleep(300);
  check('it opens on the page last used (Chat #2), and a click on its middle flips on to Game', again?.hub === 'Chat #2' && (await wheelLook())?.hub === 'Game');
  // keys: arrows go round, Enter sends, and none of them reach the page
  await ev('window.__reached.length = 0');
  await key('keyDown', 'ArrowRight', 'ArrowRight', 39); await key('keyUp', 'ArrowRight', 'ArrowRight', 39);
  await key('keyDown', 'ArrowRight', 'ArrowRight', 39); await key('keyUp', 'ArrowRight', 'ArrowRight', 39);
  await sleep(100);
  const byKeys = (await wheelLook())?.lit;
  await key('keyDown', 'Enter', 'Enter', 13); await key('keyUp', 'Enter', 'Enter', 13); await sleep(60);
  check('the arrow keys go round it and Enter sends (Respond?, the second), and no key reaches the page', byKeys === 'Respond?' && JSON.stringify(await ev('window.__picked.splice(0)')) === '["respond"]' && (await ev('window.__reached.length')) === 0, JSON.stringify({ byKeys, reached: await ev('window.__reached') }));
  await gone();
  // Escape and a right click close it without sending
  await bDown(); await sleep(80); await bUp(); await sleep(300);
  await key('keyDown', 'Escape', 'Escape', 27); await sleep(60);
  const escaped = await gone();
  await bDown(); await sleep(80); await bUp(); await sleep(300);
  await clickAt(650, 380, 'right'); await sleep(60);
  check('Escape, and a right click, close it without sending, and the right click opens no menu of the table', escaped && (await gone()) && (await ev('window.__picked.length')) === 0 && (await ev(`!document.querySelector('.card-menu')`)), await ev(`document.querySelector('.card-menu')?.textContent.slice(0, 40) ?? ''`));
  // by the edge it is moved in, whole
  await mouse(15, 740); await sleep(60);
  await bDown(); await sleep(450);
  const edge = await wheelLook();
  if (SHOTS) await browser.screenshot('scratch-wheel-edge.png');
  check('opened by the bottom-left corner, all of it is inside the window', Boolean(edge) && edge.left >= 8 && edge.bottom <= 768 - 8, JSON.stringify(edge));
  await bUp(); await gone();
  // the speech button: the wheel opens around it, moved in from the corner, and stays open for a click
  await ev(`(() => { const b = document.createElement('button'); b.id = 'test-speech'; b.textContent = 'Chat'; b.style.cssText = 'position:fixed;right:12px;top:8px;z-index:5'; document.body.append(b); b.addEventListener('click', () => import('/src/quick-chat.js').then((m) => m.openChatWheel({ anchor: b, onPick: (id) => window.__picked.push(id) }))); })()`);
  const speech = await ev(`(() => { const r = document.getElementById('test-speech').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  await clickAt(speech.x, speech.y); await sleep(450);
  const byButton = await wheelLook();
  const expanded = await ev(`document.getElementById('test-speech').getAttribute('aria-expanded')`);
  const firstOf = WHEEL_PAGES.find((page) => page.title === byButton?.hub)?.presets[0]; // (it opens on the page last used)
  const hello = byButton ? toward(byButton, 0) : { x: 0, y: 0 };
  await mouse(hello.x, hello.y); await sleep(150); await clickAt(hello.x, hello.y); await sleep(60);
  check('from a button in the top right corner it opens whole inside the window, and a click on its top slice sends it', Boolean(byButton) && byButton.top >= 8 && byButton.right <= 1366 - 8 && expanded === 'true' && JSON.stringify(await ev('window.__picked.splice(0)')) === JSON.stringify([firstOf?.id]), JSON.stringify({ byButton, expanded }));
  await gone();
  // every word inside its slice, on every page, small and then large (Settings' switch, mounted here as the table mounts it)
  // (and each slice lit in turn, by the arrow keys: Kevin, 2026-12-18, the words of a lit slice spilled out of it)
  const fitAll = async () => { const out = []; await bDown(); await sleep(80); await bUp(); await sleep(650); for (let n = 0; n < 3; n++) { out.push(...(await misfits())); for (let k = 0; k < 8; k++) { await key('keyDown', 'ArrowRight', 'ArrowRight', 39); await sleep(450); out.push(...(await misfits(true)).map((text) => `${text} (lit)`)); } await scroll(); } await key('keyDown', 'Escape', 'Escape', 27); await gone(); return out; };
  await mouse(600, 400);
  const smallMisfits = await fitAll();
  if (SHOTS) { await bDown(); await sleep(80); await bUp(); await sleep(650); for (let n = 0; n < 3; n++) { await browser.screenshot(`scratch-wheel-small-${n + 1}.png`, { clip: { x: 600 - 140, y: 400 - 140, width: 280, height: 280, scale: 2 } }); await scroll(); } await key('keyDown', 'Escape', 'Escape', 27); await gone(); }
  check('on the small wheel every word of every page lies inside its slice, lit or not', smallMisfits.length === 0, JSON.stringify(smallMisfits));
  await ev(`(async () => { const m = await import('/src/quick-chat.js'); const host = document.createElement('div'); host.id = 'test-settings'; document.body.append(host); m.mountChatWheelSetting(host); })()`);
  await ev(`document.getElementById('chat-wheel-large').click()`);
  await bDown(); await sleep(80); await bUp(); await sleep(650);
  const large = await wheelLook();
  await key('keyDown', 'Escape', 'Escape', 27); await gone();
  check('Settings\' "Large chat wheel" makes the next wheel today\'s size (360 px), and is remembered', large?.size === 360 && (await ev(`localStorage.getItem('overloaded.chatWheelLarge')`)) === 'on', JSON.stringify({ size: large?.size }));
  const largeMisfits = await fitAll();
  if (SHOTS) { await bDown(); await sleep(80); await bUp(); await sleep(650); await browser.screenshot('scratch-wheel-large.png', { clip: { x: 600 - 190, y: 400 - 190, width: 380, height: 380, scale: 1 } }); await key('keyDown', 'Escape', 'Escape', 27); await gone(); }
  check('on the large wheel every word of every page lies inside its slice, lit or not', largeMisfits.length === 0, JSON.stringify(largeMisfits));
  await ev(`document.getElementById('chat-wheel-large').click()`);
  // reduced motion: it only fades in
  await motion('reduce');
  await mouse(600, 400);
  await bDown(); await sleep(60);
  const still = await wheelLook();
  const moving = await ev(`document.querySelector('.chat-wheel')?.getAnimations({ subtree: true }).map((a) => a.animationName) ?? null`);
  check('under reduced motion it only fades in (no spring, no pops)', still?.still === true && JSON.stringify(moving) === '["wheel-fade"]', JSON.stringify({ still: still?.still, moving }));
  await bUp(); await gone();
  await motion('no-preference');
  const errors = browser.logs.filter((line) => /exception|uncaught|error/i.test(line));
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally {
  await closeAllBrowsers();
  await server?.close();
}
if (failures.length) { console.log(`${failures.length} of ${checks} chat wheel checks FAILED.`); process.exit(1); }
console.log(`All ${checks} chat wheel checks passed.`);
