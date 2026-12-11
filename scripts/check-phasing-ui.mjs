// Phasing (Kevin, 2026-12-10, log entry 522: "add phasing as an option"): a card on the battlefield is phased out from its menu, shows faded, and the untap
// step (Untap all) phases it in. Real headless Chrome on the solo page (the live table has the same code). Run from the repo root: node scripts/check-phasing-ui.mjs
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('Phasing checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }

const PORT = 5217;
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
  const browser = await openBrowser('phasing-ui', { width: 1280, height: 900 });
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

  // one card from the hand onto the battlefield (the hand menu's Play)
  const menuPick = (label) => ev(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === '${label}')?.click()`);
  const rightClick = (selector) => ev(`(() => { const c = document.querySelector('${selector}'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 })); })()`);
  await rightClick('#hand > .card'); await sleep(300); await menuPick('Play'); await sleep(300);
  check('a card is on the battlefield', (await field()) === 1);
  const phased = () => ev("document.querySelector('#battlefield > .card').classList.contains('phased')");
  await rightClick('#battlefield > .card'); await sleep(300);
  check('its menu offers Phase out', await ev("[...document.querySelectorAll('.card-menu [role=menuitem]')].some((x) => x.textContent.trim() === 'Phase out')"));
  await menuPick('Phase out'); await sleep(300);
  const look = await ev("(() => { const s = getComputedStyle(document.querySelector('#battlefield > .card .face')); return { opacity: Number(s.opacity), filter: s.filter }; })()");
  check('Phase out turns it into a see-through glowing ghost (log entry 523)', (await phased()) && look.opacity <= 0.6 && /drop-shadow/.test(look.filter), JSON.stringify(look));
  check('...and says so', /phased out.$/.test(await status()), await status());
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-phasing.png');
  await ev("document.getElementById('untap-all').click()"); await sleep(300);
  check('Untap all phases it in', !(await phased()));
  check('no page errors', !browser.logs.some((l) => /^exception:/.test(l)), browser.logs.filter((l) => /^exception:/.test(l)).join(' | '));
} catch (error) {
  check('the check script itself ran without an error', false, error.message);
} finally {
  await closeAllBrowsers();
  if (server) await server.close();
}
if (failures.length) { console.log(`
${failures.length} of ${checks} phasing checks FAILED: ${failures.join('; ')}`); process.exit(1); }
console.log(`
All ${checks} phasing checks passed.`);
