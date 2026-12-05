// Folding the right column (List 9, 2026-12-05, log entry 409): the tab on its left edge folds it to a narrow strip (the board gets the room), the control bar keeps its buttons as
// icons that still work, the history and the stack hide, the choice is kept across a reload, and the tab opens it again. Real headless Chrome on the solo page (the live table has the
// same tab; its Players section is checked in check-shared-live). Run from the repo root: node scripts/check-rail-slim-ui.mjs
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('Side column checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }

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
  const browser = await openBrowser('rail-slim-ui', { width: 1280, height: 900 });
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

  const shape = () => ev(`(() => { const rail = document.querySelector('.tool-dock[data-dock="rail"]'); const shown = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }; const tab = document.querySelector('.rail-toggle'); return { rail: Math.round(rail.getBoundingClientRect().width), board: Math.round(document.getElementById('battlefield').getBoundingClientRect().width), tab: tab && shown('.rail-toggle') ? tab.getAttribute('aria-label') : null, history: shown('.tool-dock .history-panel'), stack: shown('.tool-dock .stack-window'), draw: shown('.tool-dock #draw'), drawWords: document.querySelector('#draw .act-label')?.getBoundingClientRect().width ?? null, life: shown('.tool-dock #life') }; })()`);
  const tab = async () => { await ev("document.querySelector('.rail-toggle').click()"); await sleep(400); };
  const wide = await shape();
  check('the column starts open, with a tab on its edge to fold it', wide.rail > 250 && wide.tab === 'Fold the side column' && wide.history && wide.stack && wide.draw, JSON.stringify(wide));
  await tab();
  const slim = await shape();
  check('the tab folds it to a thin strip (64px, entry 416), and the board gets the room', slim.rail <= 70 && slim.board > wide.board + 100 && slim.tab === 'Open the side column', JSON.stringify({ wide, slim }));
  check('...the history and the stack hide, the control bar shows icons, and your life shows', !slim.history && !slim.stack && slim.draw && slim.drawWords <= 1 && slim.life, JSON.stringify(slim));
  const handBefore = await ev("document.querySelectorAll('#hand > .card').length");
  await ev("document.getElementById('draw').click()"); await sleep(400);
  check('...and the Draw icon still draws', (await ev("document.querySelectorAll('#hand > .card').length")) === handBefore + 1);
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-rail-slim.png');
  await browser.goto(PAGE);
  await waitFor(async () => (await ev("!document.getElementById('game').hidden")) || null, 15000, 50); await sleep(400);
  const again = await shape();
  check('folded stays folded after a reload', again.rail <= 70 && again.tab === 'Open the side column', JSON.stringify(again));
  await tab();
  const open = await shape();
  check('the tab opens it again, with the history and the stack', open.rail > 250 && open.history && open.stack && open.tab === 'Fold the side column', JSON.stringify(open));

  check('no page errors', !browser.logs.some((l) => /^exception:/.test(l)), browser.logs.filter((l) => /^exception:/.test(l)).join(' | '));
} catch (error) {
  check('the check script itself ran without an error', false, error.message);
} finally {
  await closeAllBrowsers();
  if (server) await server.close();
}
if (failures.length) { console.log(`\n${failures.length} of ${checks} side column checks FAILED: ${failures.join('; ')}`); process.exit(1); }
console.log(`\nAll ${checks} side column checks passed.`);
