// With Alt set to Toggle, E and Q tap cards as usual while the large picture is on; holding Alt and pressing them turns the picture (List 9, 2026-12-05: with Toggle on,
// E and Q turned the picture instead of tapping). Real headless Chrome on the solo page. Run from the repo root: node scripts/check-alt-keys-ui.mjs
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('Alt key checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }

const PORT = 5195;
const PAGE = `http://127.0.0.1:${PORT}/pages/solo/index.html`;
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; console.log(`${pass ? 'ok  ' : 'FAIL'}  ${label}${detail && !pass ? '  (' + detail + ')' : ''}`); if (!pass) failures.push(label); };

const TEXT = 'COMMANDER:\n1 Eowyn, Lady of Rohan\n\nDECK:\n99 Llanowar Elves';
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
  const browser = await openBrowser('alt-keys-ui', { width: 1280, height: 900 });
  const ev = (expression) => browser.eval(expression);
  await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await browser.fakeImages('https://cards.scryfall.io/*', art);
  await browser.fakeImages('https://backs.scryfall.io/*', null);
  await browser.goto(PAGE);
  await ev(`localStorage.setItem('overloaded.altMode', 'hold'); localStorage.setItem('overloaded.deck', ${JSON.stringify(serializeDeck(built.deck))});`);
  await browser.goto(PAGE);
  await waitFor(async () => (await ev("!document.getElementById('game').hidden")) || null, 15000, 50);
  const mouse = (type, x, y) => browser.send('Input.dispatchMouseEvent', { type, x, y, button: 'none', buttons: 0 });
  const alt = (type) => browser.send('Input.dispatchKeyEvent', { type, key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18, modifiers: type === 'keyUp' ? 0 : 1 });
  const pressE = async (modifiers = 0) => { await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'e', code: 'KeyE', windowsVirtualKeyCode: 69, modifiers }); await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'e', code: 'KeyE', windowsVirtualKeyCode: 69, modifiers }); await sleep(250); };

  // a card on the battlefield (the hand menu's Play)
  await ev(`(() => { const c = document.querySelector('#hand > .card'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: Math.min(r.y + 20, innerHeight - 20) })); })()`); await sleep(200);
  await ev(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === 'Play')?.click()`); await sleep(500);
  const field = await ev(`(() => { const c = document.querySelector('#battlefield > .card'); if (!c) return null; const r = c.getBoundingClientRect(); return { uid: c.dataset.uid, x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  check('a card is played to the battlefield', Boolean(field));
  const tapped = () => ev(`document.querySelector('#battlefield > .card[data-uid="${field?.uid}"]')?.classList.contains('tapped') ?? null`);
  const picture = () => ev(`(() => { const b = document.getElementById('card-hover'); return { shown: Boolean(b) && !b.hidden, turns: b?.dataset.turns ?? '0' }; })()`);

  // Toggle: a press of Alt turns the picture on and it stays; then E taps the card and does not turn the picture
  await ev(`(() => { const s = document.getElementById('alt-mode-pick'); s.value = 'toggle'; s.dispatchEvent(new Event('change')); })()`);
  await mouse('mouseMoved', 5, 5); await sleep(100);
  await alt('rawKeyDown'); await alt('keyUp'); await sleep(150);
  await mouse('mouseMoved', field.x, field.y); await sleep(300);
  const on = await picture();
  check('with Toggle chosen and Alt pressed once, the picture shows over the card', on.shown, JSON.stringify(on));
  await pressE();
  const afterE = await picture();
  check('E taps the card (the reported bug: it turned the picture instead)', (await tapped()) === true, JSON.stringify({ tapped: await tapped(), afterE }));
  check('...and the picture is not turned', afterE.turns === '0', JSON.stringify(afterE));
  // holding Alt, E turns the picture and leaves the card as it is
  await alt('rawKeyDown'); await pressE(1); await alt('keyUp'); await sleep(150);
  const turned = await picture();
  check('holding Alt, E turns the picture a quarter and the card stays tapped', turned.turns !== '0' && (await tapped()) === true, JSON.stringify({ turned, tapped: await tapped() }));

  // Hold, as before: while Alt is held E turns the picture and does not tap
  await alt('rawKeyDown'); await alt('keyUp'); await sleep(150); // (toggle off)
  await ev(`(() => { const s = document.getElementById('alt-mode-pick'); s.value = 'hold'; s.dispatchEvent(new Event('change')); })()`);
  await mouse('mouseMoved', 5, 5); await sleep(100); await alt('rawKeyDown'); await mouse('mouseMoved', field.x + 1, field.y); await sleep(300);
  await pressE(1);
  const held = await picture();
  check('with Hold, holding Alt and pressing E turns the picture and does not untap the card', held.shown && held.turns !== '0' && (await tapped()) === true, JSON.stringify({ held, tapped: await tapped() }));
  await alt('keyUp');

  check('no page errors', !browser.logs.some((l) => /^exception:/.test(l)), browser.logs.filter((l) => /^exception:/.test(l)).join(' | '));
} catch (error) {
  check('the check script itself ran without an error', false, error.message);
} finally {
  await closeAllBrowsers();
  if (server) await server.close();
}
if (failures.length) { console.log(`\n${failures.length} of ${checks} Alt key checks FAILED: ${failures.join('; ')}`); process.exit(1); }
console.log(`\nAll ${checks} Alt key checks passed.`);
