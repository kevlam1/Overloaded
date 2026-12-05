// Create note (List 9, 2026-12-05, log entry 411): a right click on the empty battlefield offers "Create note...", the words typed become a note on the table, its own menu
// edits it, taps it or deletes it, and it never asks Scryfall for a picture. Real headless Chrome on the solo page (the live table has the same code; its sync is in
// scripts/test-zones.mjs). Run from the repo root: node scripts/check-notepad-ui.mjs [--screenshot]
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';
import { NOTEPAD_ID } from '../shared/zones.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('Notepad checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }

const PORT = 5205;
const PAGE = `http://127.0.0.1:${PORT}/pages/solo/index.html`;
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; console.log(`${pass ? 'ok  ' : 'FAIL'}  ${label}${detail && !pass ? '  (' + detail + ')' : ''}`); if (!pass) failures.push(label); };

const TEXT = 'COMMANDER:\n1 Eowyn, Lady of Rohan\n\nDECK:\n50 Plains\n49 Forest';
const cards = JSON.parse(readFileSync('frontend/public/data/cards.json', 'utf8'));
const parsed = parseDeckText(TEXT);
const preview = makePreview(parsed, matchDeck(buildCardIndex(cards), parsed.entries));
const built = buildSavedDeck(preview, { name: 'Test deck', text: TEXT, commanderIds: preview.commander.ids });
if (preview.counts.problem !== 0 || !built.ok) { console.log('The test deck could not be built.'); process.exit(1); }
const art = () => ({ type: 'image/svg+xml', text: '<svg xmlns="http://www.w3.org/2000/svg" width="146" height="204"><rect width="146" height="204" fill="#3a6"/></svg>' });
const WORDS = 'Blockers: the 2 bears';

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('notepad-ui', { width: 1280, height: 900 });
  const ev = (expression) => browser.eval(expression);
  await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await browser.send('Network.enable');
  await browser.fakeImages('https://cards.scryfall.io/*', art);
  await browser.fakeImages('https://backs.scryfall.io/*', null);
  await browser.goto(PAGE);
  await ev(`localStorage.setItem('overloaded.deck', ${JSON.stringify(serializeDeck(built.deck))});`);
  await browser.goto(PAGE);
  await waitFor(async () => (await ev("!document.getElementById('game').hidden")) || null, 15000, 50);
  const mouse = (type, x, y, button = 'none', buttons = 0) => browser.send('Input.dispatchMouseEvent', { type, x, y, button, buttons, clickCount: 1 });
  const status = () => ev("document.getElementById('status').textContent");
  const menuLabels = () => ev("[...document.querySelectorAll('.card-menu [role=\"menuitem\"]')].map((x) => x.textContent.trim())");
  const pickLine = (label) => ev(`(() => { const m = [...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === ${JSON.stringify(label)}); if (!m) return false; m.click(); return true; })()`);
  const enter = async () => { await browser.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: String.fromCharCode(13) }); await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }); await sleep(300); };
  const note = () => ev("(() => { const c = document.querySelector('#battlefield > .card.notepad'); if (!c) return null; const r = c.getBoundingClientRect(); return { text: c.querySelector('.fallback').textContent, shown: getComputedStyle(c.querySelector('.fallback')).display !== 'none', img: Boolean(c.querySelector('img')), label: c.getAttribute('aria-label'), x: r.x + r.width / 2, y: r.y + r.height / 2, tapped: c.classList.contains('tapped') }; })()");
  const board = await ev("(() => { const r = document.getElementById('battlefield').getBoundingClientRect(); return { x: r.x + r.width * 0.4, y: r.y + r.height * 0.4 }; })()");

  // a friend right-clicks the empty table, picks Create note..., types and presses Enter
  await mouse('mouseMoved', board.x, board.y); await mouse('mousePressed', board.x, board.y, 'right', 2); await mouse('mouseReleased', board.x, board.y, 'right', 0); await sleep(250);
  check('the battlefield menu offers Create note... after Create emblem...', JSON.stringify((await menuLabels()).slice(0, 3)) === JSON.stringify(['Create token...', 'Create emblem...', 'Create note...']), JSON.stringify(await menuLabels()));
  await pickLine('Create note...'); await sleep(250);
  check('...it asks for the words in a small box with the typing place ready', (await ev("document.activeElement?.closest('.text-box')?.querySelector('.number-box-title')?.textContent")) === 'New note');
  await enter();
  check('an empty note is refused with a reason, and the box stays', (await ev("document.querySelector('.text-box .number-box-note')?.textContent")) === 'Type the note first.' && (await ev("document.querySelectorAll('#battlefield > .card').length")) === 0);
  await browser.send('Input.insertText', { text: WORDS }); await enter();
  const made = await note();
  check('Enter puts a note on the battlefield with the words on it, and no picture', made?.text === WORDS && made.shown && !made.img && (await status()) === 'Made a note.', JSON.stringify({ made, status: await status() }));
  check('...near where the menu was opened', made && Math.abs(made.x - board.x) < 120 && Math.abs(made.y - board.y) < 160, JSON.stringify({ made, board }));
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-notepad.png');

  // its own menu: Edit note..., Tap, Delete, and nothing a real card has
  await mouse('mouseMoved', made.x, made.y); await mouse('mousePressed', made.x, made.y, 'right', 2); await mouse('mouseReleased', made.x, made.y, 'right', 0); await sleep(250);
  check("a note's menu is Edit note..., Tap and Delete", JSON.stringify(await menuLabels()) === JSON.stringify(['Edit note...', 'Tap', 'Delete']), JSON.stringify(await menuLabels()));
  await pickLine('Edit note...'); await sleep(250);
  check('...Edit note... starts with its words', (await ev("document.querySelector('.text-box input')?.value")) === WORDS);
  await ev("(() => { const f = document.querySelector('.text-box input'); f.select(); })()");
  await browser.send('Input.insertText', { text: 'Swing next turn' }); await enter();
  check('...and the new words show on the note', (await note())?.text === 'Swing next turn' && /Swing next turn/.test((await note()).label), JSON.stringify(await note()));

  // the Alt picture shows nothing for a note (it has no picture)
  const at = await note();
  await mouse('mouseMoved', at.x, at.y); await sleep(100);
  await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18, modifiers: 1 }); await sleep(300);
  const hover = await ev("(() => { const h = document.getElementById('card-hover'); return Boolean(h && !h.hidden && h.querySelector('img')?.getAttribute('src')); })()");
  await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18 }); await sleep(150);
  check('holding Alt over a note shows no picture', hover === false);

  // Delete takes it away
  await mouse('mousePressed', at.x, at.y, 'right', 2); await mouse('mouseReleased', at.x, at.y, 'right', 0); await sleep(250);
  await pickLine('Delete'); await sleep(300);
  check('Delete takes the note away', (await note()) === null && (await ev("document.querySelectorAll('#battlefield > .card').length")) === 0);

  // a card number used again after an Undo (the live table showed a note with another card's picture): play a land, paste a token copy of it, Undo, then make a note,
  // which gets the copy's number; it must be drawn as a note, not with the copy's picture
  await ev(`(() => { const c = document.querySelector('#hand > .card'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: Math.min(r.y + 20, innerHeight - 20) })); })()`); await sleep(150);
  await pickLine('Play'); await sleep(300);
  const land = await ev("(() => { const c = document.querySelector('#battlefield > .card'); const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()");
  await mouse('mouseMoved', land.x, land.y); await sleep(150);
  const ctrl = async (letter) => { const code = `Key${letter.toUpperCase()}`; const vk = letter.toUpperCase().charCodeAt(0); await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: letter, code, windowsVirtualKeyCode: vk, modifiers: 2 }); await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: letter, code, windowsVirtualKeyCode: vk, modifiers: 2 }); await sleep(300); };
  await ctrl('c'); await ctrl('v');
  const copyUid = await ev("[...document.querySelectorAll('#battlefield > .card')].map((c) => c.dataset.uid).pop()");
  await ev("document.getElementById('undo').click()"); await sleep(300);
  await mouse('mouseMoved', board.x + 200, board.y + 100); await mouse('mousePressed', board.x + 200, board.y + 100, 'right', 2); await mouse('mouseReleased', board.x + 200, board.y + 100, 'right', 0); await sleep(250);
  await pickLine('Create note...'); await sleep(250);
  await browser.send('Input.insertText', { text: 'After an undo' }); await enter();
  const reused = await ev("(() => { const c = document.querySelector('#battlefield > .card.notepad'); return c ? { uid: c.dataset.uid, img: Boolean(c.querySelector('img')), shown: getComputedStyle(c.querySelector('.fallback')).display !== 'none', text: c.querySelector('.fallback').textContent } : null; })()");
  check("a note that gets the number of a card taken back with Undo shows its words, not that card's picture", reused?.uid === copyUid && !reused.img && reused.shown && reused.text === 'After an undo', JSON.stringify({ copyUid, reused }));

  const asked = browser.events.filter((e) => e.method === 'Network.requestWillBeSent' && (e.params?.request?.url ?? '').includes(NOTEPAD_ID)).map((e) => e.params.request.url);
  check('the page never asked for a picture of the note', asked.length === 0, asked.join(' '));
  check('no page errors', !browser.logs.some((l) => /^exception:/.test(l)), browser.logs.filter((l) => /^exception:/.test(l)).join(' | '));
} catch (error) {
  check('the check script itself ran without an error', false, error.message);
} finally {
  await closeAllBrowsers();
  if (server) await server.close();
}
if (failures.length) { console.log(`\n${failures.length} of ${checks} notepad checks FAILED: ${failures.join('; ')}`); process.exit(1); }
console.log(`\nAll ${checks} notepad checks passed.`);
