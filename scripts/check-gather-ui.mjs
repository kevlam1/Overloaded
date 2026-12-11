// G puts the picked cards on one spot (List 9, 2026-12-05, log entries 407 and 415): four cards played and scattered over the battlefield, picked with a rectangle, and G puts
// them exactly over the first one, which stays on top; Undo puts them back. Real headless Chrome on the solo page (the live table has the same code). Run from the repo root:
// node scripts/check-gather-ui.mjs
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('Gather checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }

const PORT = 5191;
const PAGE = `http://127.0.0.1:${PORT}/pages/solo/index.html`;
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; console.log(`${pass ? 'ok  ' : 'FAIL'}  ${label}${detail && !pass ? '  (' + detail + ')' : ''}`); if (!pass) failures.push(label); };

const NAMES = ['Llanowar Elves', 'Grizzly Bears', 'Elvish Mystic', 'Runeclaw Bear', 'Centaur Courser'];
const TEXT = `COMMANDER:\n1 Eowyn, Lady of Rohan\n\nDECK:\n${NAMES.map((name, i) => `${i === 4 ? 19 : 20} ${name}`).join('\n')}`;
const cards = JSON.parse(readFileSync('frontend/public/data/cards.json', 'utf8'));
const parsed = parseDeckText(TEXT);
const preview = makePreview(parsed, matchDeck(buildCardIndex(cards), parsed.entries));
const built = buildSavedDeck(preview, { name: 'Test deck', text: TEXT, commanderIds: preview.commander.ids });
if (preview.counts.problem !== 0 || !built.ok) { console.log('The test deck could not be built.'); process.exit(1); }
const art = () => ({ type: 'image/svg+xml', text: '<svg xmlns="http://www.w3.org/2000/svg" width="146" height="204"><rect width="146" height="204" fill="#3a6"/></svg>' });

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('gather-ui', { width: 1280, height: 900 });
  const ev = (expression) => browser.eval(expression);
  await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await browser.fakeImages('https://cards.scryfall.io/*', art);
  await browser.fakeImages('https://backs.scryfall.io/*', null);
  await browser.goto(PAGE);
  await ev(`localStorage.setItem('overloaded.deck', ${JSON.stringify(serializeDeck(built.deck))});`);
  await browser.goto(PAGE);
  await waitFor(async () => (await ev("!document.getElementById('game').hidden")) || null, 15000, 50);
  const mouse = (type, x, y, button = 'none', buttons = 0) => browser.send('Input.dispatchMouseEvent', { type, x, y, button, buttons, clickCount: 1 });
  const status = () => ev("document.getElementById('status').textContent");
  const field = () => ev("document.querySelectorAll('#battlefield > .card').length");
  const pickedCount = () => ev("document.querySelectorAll('#battlefield > .card.selected').length");
  const ctrl = async (letter) => {
    const code = `Key${letter.toUpperCase()}`; const vk = letter.toUpperCase().charCodeAt(0);
    await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: letter, code, windowsVirtualKeyCode: vk, modifiers: 2 });
    await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: letter, code, windowsVirtualKeyCode: vk, modifiers: 2 });
    await sleep(300);
  };
  const key = async (name, code, vk) => { await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: name, code, windowsVirtualKeyCode: vk }); await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: vk }); await sleep(300); };

  // four different cards from the hand onto the battlefield (the hand menu's Play: two of one name could join as a pile), then each dragged to a place of its own, scattered
  const nameOf = "((c) => c.getAttribute('aria-label').split(',')[0].split('.')[0])";
  for (let played = 0, tries = 0; played < 4 && tries < 40; tries++) {
    const index = await ev(`(() => { const on = new Set([...document.querySelectorAll('#battlefield > .card')].map(${nameOf})); return [...document.querySelectorAll('#hand > .card')].findIndex((c) => !on.has(${nameOf}(c))); })()`);
    if (index < 0) { await ev("document.getElementById('draw').click()"); await sleep(150); continue; }
    played++;
    await ev(`(() => { const c = document.querySelectorAll('#hand > .card')[${index}]; const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: Math.min(r.y + 20, innerHeight - 20) })); })()`); await sleep(150);
    await ev(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === 'Play')?.click()`); await sleep(300);
  }
  check('four cards are on the battlefield', (await field()) === 4);
  const board = await ev(`(() => { const r = document.getElementById('battlefield').getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; })()`);
  const cells = () => ev("[...document.querySelectorAll('#battlefield > .card')].map((c) => [c.dataset.uid, Number(c.dataset.col), Number(c.dataset.row)])");
  const pointOn = (uid) => ev(`(() => { const c = document.querySelector('#battlefield > .card[data-uid="${uid}"]'); const r = c.getBoundingClientRect(); for (const fy of [0.5, 0.3, 0.7]) for (const fx of [0.5, 0.3, 0.7]) { const x = r.x + r.width * fx, y = r.y + r.height * fy; const e = document.elementFromPoint(x, y); if (e?.closest('.card') === c && !e.closest('.marks')) return { x, y }; } return null; })()`);
  const drag = async (from, to) => { await mouse('mouseMoved', from.x, from.y); await mouse('mousePressed', from.x, from.y, 'left', 1); for (let n = 1; n <= 12; n++) { await mouse('mouseMoved', from.x + ((to.x - from.x) * n) / 12, from.y + ((to.y - from.y) * n) / 12, 'none', 1); await sleep(16); } await mouse('mouseReleased', to.x, to.y, 'left', 0); await sleep(400); };
  const spots = [[0.75, 0.35], [0.3, 0.55], [0.55, 0.15], [0.45, 0.5]];
  const uids = (await cells()).map(([uid]) => uid);
  for (const [n, uid] of uids.entries()) await drag(await pointOn(uid), { x: board.left + board.width * spots[n][0], y: board.top + board.height * spots[n][1] });
  const scattered = await cells();
  const inARow = (list) => { const sorted = [...list].sort((a, b) => a[1] - b[1]); return sorted.every(([, , row]) => row === sorted[0][2]) && sorted.every(([, col], i) => i === 0 || col - sorted[i - 1][1] === 7); };
  check('the four are scattered, not in a row', !inARow(scattered), JSON.stringify(scattered));
  // a rectangle over the whole battlefield picks all four
  const start = { x: board.right - 20, y: board.bottom - 60 }; const end = { x: board.left + 8, y: board.top + 8 };
  await mouse('mouseMoved', start.x, start.y); await mouse('mousePressed', start.x, start.y, 'left', 1);
  for (let n = 1; n <= 10; n++) await mouse('mouseMoved', start.x + ((end.x - start.x) * n) / 10, start.y + ((end.y - start.y) * n) / 10, 'none', 1);
  await mouse('mouseReleased', end.x, end.y, 'left', 0); await sleep(250);
  check('the rectangle picks all four', (await pickedCount()) === 4, String(await pickedCount()));
  await mouse('mouseMoved', board.left + 4, board.bottom - 4); await sleep(100); // (the pointer on no card: the spot is the first card in reading order)
  await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] }); // (for the slide; back on below)
  await key('g', 'KeyG', 71);
  // (log entry 520: the cards slide into the stack; the one they gather on stays)
  const sliding = await ev("[...document.querySelectorAll('#battlefield > .card')].filter((c) => c.getAnimations().some((a) => a.playState === 'running')).length");
  check('G slides the three other cards into the stack', sliding === 3, String(sliding));
  if (process.argv.includes('--screenshot')) { // (held at one moment of the slide, then let go)
    for (const at of [60, 180]) { await ev(`document.getAnimations().forEach((a) => { a.pause(); a.currentTime = ${at}; })`); await sleep(60); await browser.screenshot(`scratch-gather-sliding-${at}.png`); }
    await ev('document.getAnimations().forEach((a) => a.play())');
  }
  await sleep(800); // (the slide is over: the boxes below are read where the cards rest)
  await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const gathered = await cells();
  const first = [...scattered].sort((a, b) => Math.round(a[2] / 10) - Math.round(b[2] / 10) || a[1] - b[1])[0];
  // (log entry 415, Kevin: "all the cards should be on top of each other")
  const boxes = await ev("[...document.querySelectorAll('#battlefield > .card')].map((c) => { const r = c.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y)]; })");
  check('G puts all four on one spot, exactly over each other', gathered.every(([, col, row]) => col === first[1] && row === first[2]) && boxes.every(([x, y]) => x === boxes[0][0] && y === boxes[0][1]), JSON.stringify({ first, gathered, boxes }));
  const onTop = await ev("(() => { const cs = [...document.querySelectorAll('#battlefield > .card')]; const r = cs[0].getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.card')?.dataset.uid; })()");
  check('...with the first of them on top', onTop === first[0], JSON.stringify({ onTop, first }));
  check('...and says so', (await status()) === 'Put 4 cards on one spot.', await status());
  check('...and they are still picked, to drag together', (await pickedCount()) === 4, String(await pickedCount()));
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-gather.png');
  await ev("document.getElementById('undo').click()"); await sleep(300);
  check('Undo puts them back where they were', JSON.stringify(await cells()) === JSON.stringify(scattered), JSON.stringify(await cells()));

  check('no page errors', !browser.logs.some((l) => /^exception:/.test(l)), browser.logs.filter((l) => /^exception:/.test(l)).join(' | '));
} catch (error) {
  check('the check script itself ran without an error', false, error.message);
} finally {
  await closeAllBrowsers();
  if (server) await server.close();
}
if (failures.length) { console.log(`\n${failures.length} of ${checks} gather checks FAILED: ${failures.join('; ')}`); process.exit(1); }
console.log(`\nAll ${checks} gather checks passed.`);
