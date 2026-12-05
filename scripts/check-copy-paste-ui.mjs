// Ctrl+C and Ctrl+V, and Create copy with several cards picked (List 9, 2026-12-05, log entry 403): picked battlefield cards copied with Ctrl+C come back as token copies with
// Ctrl+V, picked so they can be dragged together; the menu's Create copy > Token copy on one of several picked cards copies all of them. Real headless Chrome on the solo page
// (the live table has the same code). Run from the repo root: node scripts/check-copy-paste-ui.mjs
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('Copy and paste checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }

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
  const browser = await openBrowser('copy-paste-ui', { width: 1280, height: 900 });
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

  // four different cards from the hand onto the battlefield (the hand menu's Play)
  const nameOf = "((c) => c.getAttribute('aria-label').split(',')[0].split('.')[0])";
  for (let played = 0, tries = 0; played < 4 && tries < 40; tries++) {
    const index = await ev(`(() => { const on = new Set([...document.querySelectorAll('#battlefield > .card')].map(${nameOf})); return [...document.querySelectorAll('#hand > .card')].findIndex((c) => !on.has(${nameOf}(c))); })()`);
    if (index < 0) { await ev("document.getElementById('draw').click()"); await sleep(150); continue; }
    played++;
    await ev(`(() => { const c = document.querySelectorAll('#hand > .card')[${index}]; const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: Math.min(r.y + 20, innerHeight - 20) })); })()`); await sleep(150);
    await ev(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === 'Play')?.click()`); await sleep(300);
  }
  check('four cards are on the battlefield', (await field()) === 4);
  const board = await ev(`(() => { const r = document.getElementById('battlefield').getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; })()`);
  const pickAll = async () => {
    const start = { x: board.right - 20, y: board.bottom - 60 }; const end = { x: board.left + 8, y: board.top + 8 };
    await mouse('mouseMoved', start.x, start.y); await mouse('mousePressed', start.x, start.y, 'left', 1);
    for (let n = 1; n <= 10; n++) await mouse('mouseMoved', start.x + ((end.x - start.x) * n) / 10, start.y + ((end.y - start.y) * n) / 10, 'none', 1);
    await mouse('mouseReleased', end.x, end.y, 'left', 0); await sleep(250);
    return pickedCount();
  };
  const pickedFirst = await pickAll();

  // Ctrl+C, then Ctrl+V: four token copies, picked
  await ctrl('c');
  check('Ctrl+C with four cards picked says so', pickedFirst === 4 && (await status()) === 'Copied 4 cards.', JSON.stringify({ pickedFirst, status: await status() }));
  await ctrl('v');
  check('Ctrl+V makes four copies (8 cards on the battlefield) and says so', (await field()) === 8 && (await status()) === 'Made 4 token copies.', JSON.stringify({ field: await field(), status: await status() }));
  const pickedCopies = await ev("[...document.querySelectorAll('#battlefield > .card.selected')].map((c) => c.dataset.uid)");
  const originals = await ev("[...document.querySelectorAll('#battlefield > .card')].slice(0, 4).map((c) => c.dataset.uid)");
  check('...and the four copies are the cards picked now', pickedCopies.length === 4 && pickedCopies.every((uid) => !originals.includes(uid)), JSON.stringify({ pickedCopies, originals }));
  // Delete takes away only tokens (the cards of the deck stay): the picked copies all go, so they are tokens
  await key('Delete', 'Delete', 46);
  check('the copies are tokens: Delete takes the four of them away and leaves the four cards', (await field()) === 4, JSON.stringify({ field: await field(), status: await status() }));
  await ctrl('v');
  check('Ctrl+V again makes four more', (await field()) === 8);
  await ev("document.getElementById('undo').click()"); await sleep(300);
  check('Undo takes the pasted copies away again', (await field()) === 4);

  // one card under the pointer, nothing picked: Ctrl+C copies that one
  await ev("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))"); await sleep(200);
  const one = await ev(`(() => { const c = document.querySelector('#battlefield > .card'); const r = c.getBoundingClientRect(); for (const fy of [0.5, 0.3, 0.7]) for (const fx of [0.5, 0.3, 0.7]) { const x = r.x + r.width * fx, y = r.y + r.height * fy; if (document.elementFromPoint(x, y)?.closest('.card') === c && !document.elementFromPoint(x, y).closest('.marks')) return { x, y, name: c.getAttribute('aria-label').split(',')[0].split('.')[0] }; } return null; })()`);
  await mouse('mouseMoved', one.x, one.y); await sleep(150);
  await ctrl('c');
  check('Ctrl+C with nothing picked copies the card under the pointer', (await status()) === `Copied ${one.name}.`, JSON.stringify({ status: await status(), one }));
  await ctrl('v');
  check('...and Ctrl+V makes one token copy of it', (await field()) === 5 && (await status()) === `Made a token copy of ${one.name}.`, JSON.stringify({ field: await field(), status: await status() }));
  await ev("document.getElementById('undo').click()"); await sleep(300);

  // the menu: Create copy > Token copy on one of four picked cards copies all four
  await pickAll();
  const at = await ev(`(() => { for (const c of document.querySelectorAll('#battlefield > .card.selected')) { const r = c.getBoundingClientRect(); for (const fy of [0.5, 0.3, 0.7]) for (const fx of [0.5, 0.3, 0.7]) { const x = r.x + r.width * fx, y = r.y + r.height * fy; const e = document.elementFromPoint(x, y); if (e?.closest('.card') === c && !e.closest('.marks')) return { x, y }; } } return null; })()`);
  await mouse('mouseMoved', at.x, at.y); await mouse('mousePressed', at.x, at.y, 'right', 2); await mouse('mouseReleased', at.x, at.y, 'right', 0); await sleep(250);
  const clicked = await ev(`(() => { const m = [...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === 'Token copy'); if (!m) return [...document.querySelectorAll('.card-menu [role="menuitem"]')].map((x) => x.textContent.trim()).join('|'); m.click(); return true; })()`);
  await sleep(300);
  check('Create copy > Token copy with four picked makes four copies', clicked === true && (await field()) === 8 && (await status()) === 'Made 4 token copies.', JSON.stringify({ clicked, field: await field(), status: await status() }));

  check('no page errors', !browser.logs.some((l) => /^exception:/.test(l)), browser.logs.filter((l) => /^exception:/.test(l)).join(' | '));
} catch (error) {
  check('the check script itself ran without an error', false, error.message);
} finally {
  await closeAllBrowsers();
  if (server) await server.close();
}
if (failures.length) { console.log(`\n${failures.length} of ${checks} copy and paste checks FAILED: ${failures.join('; ')}`); process.exit(1); }
console.log(`\nAll ${checks} copy and paste checks passed.`);
