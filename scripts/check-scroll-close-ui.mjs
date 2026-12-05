// A card menu and the Alt picture stay open when something else on the page scrolls by itself (List 9, 2026-12-05: on a live table another player's move added a
// line to the open Game history, which scrolled to it, and that closed my menu and my Alt picture). Only the page moving under them closes them.
// Real headless Chrome on the solo page (the same menu, picture and history as the live table). Run from the repo root: node scripts/check-scroll-close-ui.mjs
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('Scroll checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }

const PORT = 5196;
const PAGE = `http://127.0.0.1:${PORT}/pages/solo/index.html`;
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; console.log(`${pass ? 'ok  ' : 'FAIL'}  ${label}${detail && !pass ? '  (' + detail + ')' : ''}`); if (!pass) failures.push(label); };

const TEXT = 'COMMANDER:\n1 Eowyn, Lady of Rohan\n\nDECK:\n40 Forest\n24 Island\n35 Llanowar Elves';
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
  const browser = await openBrowser('scroll-ui', { width: 1280, height: 900 });
  const ev = (expression) => browser.eval(expression);
  await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await browser.fakeImages('https://cards.scryfall.io/*', art);
  await browser.fakeImages('https://backs.scryfall.io/*', null);
  await browser.goto(PAGE);
  await ev(`localStorage.removeItem('overloaded.historyBar'); localStorage.removeItem('overloaded.historyOpen'); localStorage.setItem('overloaded.deck', ${JSON.stringify(serializeDeck(built.deck))});`);
  await browser.goto(PAGE);
  await waitFor(async () => (await ev("!document.getElementById('game').hidden")) || null, 15000, 50);
  const mouse = (type, x, y, button = 'left', buttons = 0) => browser.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : button, buttons, clickCount: 1 });
  const centre = (selector) => ev(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);

  // the Game history open, with enough lines to scroll
  for (let n = 0; n < 14; n++) { await ev("document.getElementById('draw').click()"); await sleep(40); }
  const head = await centre('.history-head');
  await mouse('mouseMoved', head.x, head.y); await mouse('mousePressed', head.x, head.y, 'left', 1); await mouse('mouseReleased', head.x, head.y); await sleep(200);
  const scrollable = await ev(`(() => { const l = document.getElementById('history-list'); return l.scrollHeight > l.clientHeight + 20; })()`);
  check('the Game history is open and long enough to scroll', scrollable);
  const scrollHistory = async () => { await ev(`document.getElementById('history-list').scrollTop = 0`); await sleep(250); await ev(`(() => { const l = document.getElementById('history-list'); l.scrollTop = l.scrollHeight; })()`); await sleep(250); };

  // a right-click menu on a hand card
  // (the hand rests mostly below the window: aim at the part of a card that shows, and check it really is a hand card there)
  const card = await ev(`(() => { const c = document.querySelectorAll('#hand .card'); const r = c[c.length - 1].getBoundingClientRect(); const x = r.x + r.width / 2; const y = Math.min(r.y + r.height / 2, innerHeight - 14); return { x, y, hit: Boolean(document.elementFromPoint(x, y)?.closest('#hand .card')) }; })()`);
  check('a hand card shows at the bottom of the window', card.hit, JSON.stringify(card));
  await mouse('mouseMoved', card.x, card.y); await mouse('mousePressed', card.x, card.y, 'right', 2); await mouse('mouseReleased', card.x, card.y, 'right'); await sleep(250);
  const menuOpen = () => ev(`Boolean(document.querySelector('.card-menu'))`);
  check('a right-click on a hand card opens its menu', await menuOpen());
  await scrollHistory();
  check('the history scrolling by itself leaves the menu open', await menuOpen());
  await ev(`document.dispatchEvent(new Event('scroll'))`); await sleep(150);
  check('the page scrolling closes it, as before', !(await menuOpen()));

  // the Alt picture of the commander in the command zone (always in view; the hand moves when the pointer leaves it)
  const commander = await centre('#command .card');
  // (as scripts/check-token-ui.mjs does: the pointer away, Alt held, then onto the card)
  await mouse('mouseMoved', 5, 5); await sleep(150);
  await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18, modifiers: 1 }); await sleep(100);
  await mouse('mouseMoved', commander.x, commander.y); await sleep(300);
  const pictureShown = () => ev(`(() => { const b = document.querySelector('.card-hover'); return Boolean(b) && !b.hidden; })()`);
  check('holding Alt over the commander shows its large picture', await pictureShown());
  await scrollHistory();
  check('the history scrolling by itself leaves the picture up', await pictureShown());
  await ev(`document.dispatchEvent(new Event('scroll'))`); await sleep(150);
  check('the page scrolling hides it, as before', !(await pictureShown()));
  await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18 });

  check('no page errors', !browser.logs.some((l) => /^exception:/.test(l)), browser.logs.filter((l) => /^exception:/.test(l)).join(' | '));
} catch (error) {
  check('the check script itself ran without an error', false, error.message);
} finally {
  await closeAllBrowsers();
  if (server) await server.close();
}
if (failures.length) { console.log(`\n${failures.length} of ${checks} scroll checks FAILED: ${failures.join('; ')}`); process.exit(1); }
console.log(`\nAll ${checks} scroll checks passed.`);
