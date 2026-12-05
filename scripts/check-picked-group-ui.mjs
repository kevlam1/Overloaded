// Picked cards of the battlefield act together (List 9, 2026-12-05): Modify from a right-click changes every picked card, not only the one clicked, and picked cards
// dragged onto the graveyard all go there, not only the one held. Real headless Chrome on the solo page (the live table uses the same panel and drag code).
// Run from the repo root: node scripts/check-picked-group-ui.mjs
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('Picked group checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }

const PORT = 5193;
const PAGE = `http://127.0.0.1:${PORT}/pages/solo/index.html`;
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; console.log(`${pass ? 'ok  ' : 'FAIL'}  ${label}${detail && !pass ? '  (' + detail + ')' : ''}`); if (!pass) failures.push(label); };

// (different cards, so the picked cards are not one pile: same-named cards played one after another stack into a pile, which is a different case)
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
  const browser = await openBrowser('picked-group-ui', { width: 1280, height: 900 });
  const ev = (expression) => browser.eval(expression);
  await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await browser.fakeImages('https://cards.scryfall.io/*', art);
  await browser.fakeImages('https://backs.scryfall.io/*', null);
  await browser.goto(PAGE);
  await ev(`localStorage.setItem('overloaded.deck', ${JSON.stringify(serializeDeck(built.deck))});`);
  await browser.goto(PAGE);
  await waitFor(async () => (await ev("!document.getElementById('game').hidden")) || null, 15000, 50);
  const mouse = (type, x, y, button = 'none', buttons = 0) => browser.send('Input.dispatchMouseEvent', { type, x, y, button, buttons, clickCount: 1 });
  const centreOf = (selector) => ev(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  const pileCount = async (zone) => parseInt((await ev(`document.getElementById('pile-${zone}').textContent`)).split(': ').at(-1), 10);
  const status = () => ev("document.getElementById('status').textContent");
  const labels = () => ev("[...document.querySelectorAll('#battlefield > .card')].map((c) => c.getAttribute('aria-label'))");
  // a part of a picked card's picture that shows (some sit under the bar or a panel), for a real right-click or drag: not its counter chips or numbers, which a click changes
  const visible = () => ev(`(() => { for (const c of document.querySelectorAll('#battlefield > .card.selected')) { const r = c.getBoundingClientRect(); for (const fy of [0.5, 0.3, 0.7, 0.2, 0.8]) for (const fx of [0.5, 0.3, 0.7]) { const x = r.x + r.width * fx, y = r.y + r.height * fy; const e = document.elementFromPoint(x, y); if (e?.closest('.card') === c && !e.closest('.marks')) return { x, y }; } } return null; })()`);

  // four cards with different names from the hand onto the battlefield (the hand menu's Play; Draw until the hand has one not yet played)
  const nameOf = "((c) => c.getAttribute('aria-label').split(',')[0].split('.')[0])";
  for (let played = 0, tries = 0; played < 4 && tries < 40; tries++) {
    const index = await ev(`(() => { const on = new Set([...document.querySelectorAll('#battlefield > .card')].map(${nameOf})); return [...document.querySelectorAll('#hand > .card')].findIndex((c) => !on.has(${nameOf}(c))); })()`);
    if (index < 0) { await ev("document.getElementById('draw').click()"); await sleep(150); continue; }
    played++;
    await ev(`(() => { const c = document.querySelectorAll('#hand > .card')[${index}]; const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: Math.min(r.y + 20, innerHeight - 20) })); })()`); await sleep(150);
    await ev(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === 'Play')?.click()`); await sleep(300);
  }
  const onField = await ev("document.querySelectorAll('#battlefield > .card').length");
  check('four different cards are on the battlefield', onField === 4 && new Set((await labels()).map((l) => l.split(',')[0])).size === 4, JSON.stringify(await labels()));

  // a rectangle over the battlefield picks them all (as scripts/check-solo-ui.mjs does)
  const field = await ev(`(() => { const r = document.getElementById('battlefield').getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; })()`);
  const pickAll = async () => {
    const start = { x: field.right - 20, y: field.bottom - 60 };
    const end = { x: field.left + 8, y: field.top + 8 };
    await mouse('mouseMoved', start.x, start.y);
    await mouse('mousePressed', start.x, start.y, 'left', 1);
    for (let n = 1; n <= 10; n++) await mouse('mouseMoved', start.x + ((end.x - start.x) * n) / 10, start.y + ((end.y - start.y) * n) / 10, 'none', 1);
    await mouse('mouseReleased', end.x, end.y, 'left', 0); await sleep(250);
    return ev("document.querySelectorAll('#battlefield > .card.selected').length");
  };
  // one picked card carried onto a pile and let go there
  const dragOnto = async (zone) => {
    const held = await visible();
    const to = await centreOf(`#pile-${zone}`);
    if (!held || !to) return { held, to };
    await mouse('mouseMoved', held.x, held.y); await sleep(80);
    await mouse('mousePressed', held.x, held.y, 'left', 1);
    for (let n = 1; n <= 16; n++) { await mouse('mouseMoved', held.x + ((to.x - held.x) * n) / 16, held.y + ((to.y - held.y) * n) / 16, 'none', 1); await sleep(20); }
    await sleep(200);
    await mouse('mouseReleased', to.x, to.y, 'left', 0); await sleep(800);
    return { held, to };
  };
  const picked = await pickAll();
  check('a rectangle picks all four', picked === 4, String(picked));

  // a right-click on one of them, then Modify: Add counters, Power + and Reset change every one
  const one = await visible();
  await mouse('mouseMoved', one.x, one.y); await mouse('mousePressed', one.x, one.y, 'right', 2); await mouse('mouseReleased', one.x, one.y, 'right', 0); await sleep(250);
  const modify = await ev(`(() => { const m = [...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim().startsWith('Modify')); if (!m) return false; m.click(); return true; })()`);
  await sleep(250);
  check('a right-click on a picked card has Modify, and it opens the panel', modify && !(await ev("document.getElementById('marks').hidden")), JSON.stringify(one));
  check('...with the four cards still picked', (await ev("document.querySelectorAll('#battlefield > .card.selected').length")) === 4);
  const clickMark = (label) => ev(`(() => { const b = [...document.querySelectorAll('#marks button')].find((x) => (x.getAttribute('aria-label') ?? x.textContent) === ${JSON.stringify(label)}); if (!b) return false; b.click(); return true; })()`);
  await ev(`document.getElementById('marks-amount').value = '1'`);
  await clickMark('Add counters'); await sleep(200);
  const withCounter = (await labels()).filter((label) => label.includes('Counters: +1/+1 1.')).length;
  check('Add counters puts a counter on all four (the reported bug: on one)', withCounter === 4, JSON.stringify({ labels: await labels(), status: await status() }));
  check('...and the status says each of 4 cards', /to each of 4 cards\.$/.test(await status()), await status());
  await clickMark('Power +'); await sleep(200);
  const changed = await labels();
  check('Power + changes all four (a +1/+1 counter and +1 power: +2/+1)', changed.length === 4 && changed.every((text) => text.includes('Change: +2/+1.')), JSON.stringify(changed));
  await clickMark('Reset change'); await sleep(200);
  const reset = await labels();
  check('Reset takes the change off all four and leaves the counters', reset.every((text) => text.includes('Change: +1/+1.') && text.includes('Counters: +1/+1 1.')), JSON.stringify(reset));

  // one picked card dragged onto the graveyard takes every picked card with it (the panel closed first: it covers some of them)
  await ev("document.querySelector('.modify-close')?.click()"); await sleep(200);
  const graveBefore = await pileCount('graveyard');
  check('the four are still picked before the drag', (await ev("document.querySelectorAll('#battlefield > .card.selected').length")) === 4);
  const at = await dragOnto('graveyard');
  const graveAfter = await pileCount('graveyard');
  const left = await ev("document.querySelectorAll('#battlefield > .card').length");
  check('dragging one picked card onto the graveyard puts all four there (the reported bug: one)', graveAfter - graveBefore === 4 && left === 0, JSON.stringify({ at, graveBefore, graveAfter, left, status: await status() }));
  check('...and the status says 4 cards', /^Moved 4 cards to /.test(await status()), await status());
  await ev("document.getElementById('undo').click()"); await sleep(300);
  check('Undo puts all four back on the battlefield', (await ev("document.querySelectorAll('#battlefield > .card').length")) === 4 && (await pileCount('graveyard')) === graveBefore);

  // the same for exile and the library (picked again with a rectangle each time)
  for (const zone of ['exile', 'library']) {
    const repicked = await pickAll();
    const before = await pileCount(zone);
    const where = await dragOnto(zone);
    const after = await pileCount(zone);
    const stayed = await ev("document.querySelectorAll('#battlefield > .card').length");
    check(`picked again, all four dragged onto the ${zone} go there`, repicked === 4 && after - before === 4 && stayed === 0, JSON.stringify({ repicked, before, after, stayed, where, status: await status() }));
    await ev("document.getElementById('undo').click()"); await sleep(300);
  }
  check('...and Undo brings them back each time', (await ev("document.querySelectorAll('#battlefield > .card').length")) === 4);

  check('no page errors', !browser.logs.some((l) => /^exception:/.test(l)), browser.logs.filter((l) => /^exception:/.test(l)).join(' | '));
} catch (error) {
  check('the check script itself ran without an error', false, error.message);
} finally {
  await closeAllBrowsers();
  if (server) await server.close();
}
if (failures.length) { console.log(`\n${failures.length} of ${checks} picked group checks FAILED: ${failures.join('; ')}`); process.exit(1); }
console.log(`\nAll ${checks} picked group checks passed.`);
