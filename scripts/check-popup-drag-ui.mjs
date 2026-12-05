// Dragging small windows by their title (Kevin, 2026-12-05, log entry 412: "I can't drag the Modify popup despite others can"): the Modify window and the text box (Create note,
// tags, a counter's name) move with their title like the number box, and a dragged Modify stays where it was put while its buttons are used. Real headless Chrome on the solo page
// (the live table has the same code). Run from the repo root: node scripts/check-popup-drag-ui.mjs
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';
import { ACTIONS } from '../shared/keybinds.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('Window drag checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }

const PORT = 5206;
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

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('popup-drag-ui', { width: 1280, height: 900 });
  const ev = (expression) => browser.eval(expression);
  await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await browser.fakeImages('https://cards.scryfall.io/*', art);
  await browser.fakeImages('https://backs.scryfall.io/*', null);
  await browser.goto(PAGE);
  await ev(`localStorage.setItem('overloaded.deck', ${JSON.stringify(serializeDeck(built.deck))});`);
  await browser.goto(PAGE);
  await waitFor(async () => (await ev("!document.getElementById('game').hidden")) || null, 15000, 50);
  const mouse = (type, x, y, button = 'none', buttons = 0) => browser.send('Input.dispatchMouseEvent', { type, x, y, button, buttons, clickCount: 1 });
  const pickLine = (label) => ev(`(() => { const m = [...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === ${JSON.stringify(label)}); if (!m) return false; m.click(); return true; })()`);
  const rect = (selector) => ev(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`);
  // a press on the title, a few moves, and a release, as a mouse does
  const drag = async (selector, dx, dy) => {
    const from = await rect(selector);
    await mouse('mouseMoved', from.cx, from.cy); await mouse('mousePressed', from.cx, from.cy, 'left', 1);
    for (let n = 1; n <= 8; n++) await mouse('mouseMoved', from.cx + (dx * n) / 8, from.cy + (dy * n) / 8, 'left', 1);
    await mouse('mouseReleased', from.cx + dx, from.cy + dy, 'left', 0); await sleep(200);
  };

  // a land on the battlefield, and Modify... from its menu
  await ev(`(() => { const c = document.querySelector('#hand > .card'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: Math.min(r.y + 20, innerHeight - 20) })); })()`); await sleep(150);
  await pickLine('Play'); await sleep(300);
  const land = await rect('#battlefield > .card');
  await mouse('mouseMoved', land.cx, land.cy); await mouse('mousePressed', land.cx, land.cy, 'right', 2); await mouse('mouseReleased', land.cx, land.cy, 'right', 0); await sleep(250);
  await pickLine('Modify...'); await sleep(300);
  const opened = await rect('#marks');
  await drag('#marks .marks-head', 300, -200);
  const dragged = await rect('#marks');
  check('the Modify window moves with its title', opened && dragged && Math.abs(dragged.x - (opened.x + 300)) <= 2 && Math.abs(dragged.y - (opened.y - 200)) <= 2, JSON.stringify({ opened, dragged }));
  await ev("[...document.querySelectorAll('#marks button')].find((b) => b.textContent.trim() === 'Add')?.click()"); await sleep(300);
  const after = await rect('#marks');
  check('...and stays where it was put when its Add button is used', after && after.x === dragged.x && after.y === dragged.y, JSON.stringify({ dragged, after }));

  // the text box of Create note...
  await ev("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))"); await sleep(200);
  const spot = await ev("(() => { const r = document.getElementById('battlefield').getBoundingClientRect(); return { x: r.x + r.width * 0.6, y: r.y + r.height * 0.3 }; })()");
  await mouse('mouseMoved', spot.x, spot.y); await mouse('mousePressed', spot.x, spot.y, 'right', 2); await mouse('mouseReleased', spot.x, spot.y, 'right', 0); await sleep(250);
  await pickLine('Create note...'); await sleep(300);
  const box = await rect('.text-box');
  await drag('.text-box .number-box-title', -160, 90);
  const moved = await rect('.text-box');
  check('the text box (Create note...) moves with its title', box && moved && Math.abs(moved.x - (box.x - 160)) <= 2 && Math.abs(moved.y - (box.y + 90)) <= 2, JSON.stringify({ box, moved }));
  await ev("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))"); await sleep(200);

  // the other small windows (entry 414): each opened by its own function in the page (their menus have their own checks), then dragged by its title like a player would
  const sample = "({ uid: 'z1', i: '00000000-0000-4000-8000-000000000001', n: 'Forest', t: 'Basic Land', m: '', k: [] })";
  const windows = [
    ['the counter list (More... in Add counter)', "import('/src/counter-picker.js').then((m) => { window.__w = m.openCounterPicker({ title: 'Add counter' }); })", '.counter-picker', '.counter-picker-head'],
    ['the dice window', "import('/src/dice.js').then((m) => { m.openDiceWindow({ onRoll: () => {} }); })", '.dice-overlay [role=\"dialog\"]', '.dice-head'],
    ['the peek window (Top X cards)', "import('/src/peek-window.js').then((m) => { m.showPeek({ title: 'Top 1', cards: [" + sample + "] }); })", '.peek-window', '.peek-head'],
    ['card details', "import('/src/card-details.js').then((m) => { m.openCardDetails({ card: " + sample + ", loader: { load: () => Promise.resolve({ state: 'missing', entry: null }) } }); })", '.details-overlay [role=\"dialog\"]', '.details-head'],
    ['the Scry window', "import('/src/scry-window.js').then((m) => { m.openScryWindow({ kind: 'scry', cards: [" + sample + "], nodeFor: () => document.createElement('button'), onDone: () => {} }); })", '.scry-overlay [role=\"dialog\"]', '.scry-title'],
    ['the order window (Put on top of your library)', "import('/src/order-window.js').then((m) => { m.openOrderWindow({ title: 'Put on top', note: '', cards: [" + sample + ", { ...(" + sample + "), uid: 'z2' }], onDone: () => {} }); })", '.scry-overlay [role=\"dialog\"]', '.scry-title'],
  ];
  for (const [name, open, boxSel, headSel] of windows) {
    await ev(open); await sleep(400);
    const before = await rect(boxSel);
    if (!before) { check(name + ' moves with its title', false, 'it did not open'); continue; }
    await drag(boxSel + ' ' + headSel, -90, 60);
    const after = await rect(boxSel);
    if (process.argv.includes('--screenshot')) await browser.screenshot(`scratch-drag-${windows.findIndex((w) => w[0] === name)}.png`);
    check(name + ' moves with its title', after && Math.abs(after.x - (before.x - 90)) <= 3 && Math.abs(after.y - (before.y + 60)) <= 3, JSON.stringify({ before, after }));
    await ev("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); document.querySelectorAll('.counter-picker-shade, .dice-overlay, .peek-layer, .details-overlay, .scry-overlay').forEach((e) => e.remove())"); await sleep(200);
  }
  // G's name in Settings > Keybinds (entry 414)
  check('Settings > Keybinds lists G as "Gather picked cards"', ACTIONS.find((a) => a.id === 'gather')?.label === 'Gather picked cards');
  check('no page errors', !browser.logs.some((l) => /^exception:/.test(l)), browser.logs.filter((l) => /^exception:/.test(l)).join(' | '));
} catch (error) {
  check('the check script itself ran without an error', false, error.message);
} finally {
  await closeAllBrowsers();
  if (server) await server.close();
}
if (failures.length) { console.log(`\n${failures.length} of ${checks} window drag checks FAILED: ${failures.join('; ')}`); process.exit(1); }
console.log(`\nAll ${checks} window drag checks passed.`);
