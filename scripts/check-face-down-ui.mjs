// Short browser check of Play face down on the solo table (real headless Chrome, real card list; Kevin, 2026-12-04): a click on the line plays the card only face down, with no
// power and toughness; its list (Morph, Disguise and the rest) plays it face down as a 2/2. Run from the repo root: node scripts/check-face-down-ui.mjs (skipped without a card list).
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('Face-down checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }

const PORT = 5196;
const PAGE = `http://127.0.0.1:${PORT}/pages/solo/index.html`;
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) { failures.push(label); console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); } };

const TEXT = '60 Serra Angel'; // (every card a 4/4 creature: a 2/2 can only come from playing it face down)
const cards = JSON.parse(readFileSync('frontend/public/data/cards.json', 'utf8'));
const parsed = parseDeckText(TEXT);
const preview = makePreview(parsed, matchDeck(buildCardIndex(cards), parsed.entries));
const built = buildSavedDeck(preview, { name: 'Angels', text: TEXT, commanderIds: [] });
if (preview.counts.problem !== 0 || !built.ok) { console.log('The test deck could not be built.'); process.exit(1); }
const art = () => ({ type: 'image/svg+xml', text: '<svg xmlns="http://www.w3.org/2000/svg" width="146" height="204"><rect width="146" height="204" fill="#456"/></svg>' });

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('face-down-ui', { width: 1280, height: 1000 });
  const ev = (expression) => browser.eval(expression);
  await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await browser.fakeImages('https://cards.scryfall.io/*', art);
  await browser.fakeImages('https://backs.scryfall.io/*', null);
  await browser.goto(PAGE);
  await ev(`localStorage.removeItem('overloaded.decks'); localStorage.setItem('overloaded.deck', ${JSON.stringify(serializeDeck(built.deck))});`);
  await browser.goto(PAGE);
  await waitFor(async () => (await ev("!document.getElementById('game').hidden && document.querySelectorAll('#hand > .card').length > 1")) || null, 15000, 50);
  const mouse = (type, x, y, buttons = 0) => browser.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons, clickCount: 1 });
  const openHandMenu = () => ev(`(() => { const c = document.querySelector('#hand > .card'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + 10 })); })()`);
  const line = (label) => ev(`(() => { const b = [...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === ${JSON.stringify(label)}); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  const clickAt = async (at) => { await mouse('mouseMoved', at.x, at.y); await mouse('mousePressed', at.x, at.y, 1); await mouse('mouseReleased', at.x, at.y); await sleep(200); };
  const field = () => ev(`[...document.querySelectorAll('#battlefield > .card')].map((c) => ({ down: c.classList.contains('face-down'), pt: [...c.querySelectorAll('.pt')].map((p) => p.textContent).join('') }))`);

  await openHandMenu(); await sleep(150);
  await clickAt(await line('Play face down'));
  const plain = await field();
  check('a click on Play face down plays it face down with no power and toughness', plain.length === 1 && plain[0].down && plain[0].pt === '', JSON.stringify(plain));

  await openHandMenu(); await sleep(150);
  const head = await line('Play face down');
  await mouse('mouseMoved', head.x, head.y); await sleep(200);
  const listed = await ev(`[...document.querySelectorAll('.card-menu-sub:not([hidden]) .card-menu-subitem')].map((b) => b.textContent.trim())`);
  check('pointing at Play face down shows Morph, Megamorph, Disguise, Manifest and Cloak', JSON.stringify(listed) === JSON.stringify(['Morph', 'Megamorph', 'Disguise', 'Manifest', 'Cloak']), JSON.stringify(listed));
  await clickAt(await line('Morph'));
  const morph = (await field()).filter((c) => c.pt);
  check('Morph plays it face down as a 2/2', morph.length === 1 && morph[0].down && morph[0].pt === '2/2', JSON.stringify(await field()));
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-face-down.png');
} finally {
  await closeAllBrowsers();
  await server?.close();
}
if (failures.length) { console.log(`${failures.length} of ${checks} face-down page checks failed.`); process.exit(1); }
console.log(`All ${checks} face-down page checks passed.`);
