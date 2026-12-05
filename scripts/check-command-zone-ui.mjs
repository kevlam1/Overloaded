// Only the deck's commanders go in the command zone, one card to a slot (List 9, 2026-12-05, log entry 402): a land dragged onto an empty command slot goes back with a short
// reason, the hand menu's "Move to command zone" says the same, and the commander still goes out and back. Real headless Chrome on the solo page (the live table uses the
// same move code, shared/zones.mjs moveCard, and the same drop code). Run from the repo root: node scripts/check-command-zone-ui.mjs
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('Command zone checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }

const PORT = 5192;
const PAGE = `http://127.0.0.1:${PORT}/pages/solo/index.html`;
const EOWYN = '\u00c9owyn'; // (the commander's name begins with an accented E)
const REASON = 'Only your commanders go in the command zone.';
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; console.log(`${pass ? 'ok  ' : 'FAIL'}  ${label}${detail && !pass ? '  (' + detail + ')' : ''}`); if (!pass) failures.push(label); };

// a deck of lands only, and one commander, so every card drawn is a land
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
  const browser = await openBrowser('command-zone-ui', { width: 1280, height: 900 });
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
  const slotCards = () => ev("[...document.querySelectorAll('#command .cmd-slot')].map((s) => [...s.querySelectorAll('.card')].map((c) => c.getAttribute('aria-label').split(/[.,]/)[0]))");
  const fieldNames = () => ev("[...document.querySelectorAll('#battlefield > .card')].map((c) => c.getAttribute('aria-label').split(/[.,]/)[0])");
  // a point on a card's picture that shows (not under the bar or a panel)
  const pointOn = (selector) => ev(`(() => { const c = document.querySelector(${JSON.stringify(selector)}); if (!c) return null; const r = c.getBoundingClientRect(); for (const fy of [0.5, 0.3, 0.7]) for (const fx of [0.5, 0.3, 0.7]) { const x = r.x + r.width * fx, y = r.y + r.height * fy; if (document.elementFromPoint(x, y)?.closest('.card') === c) return { x, y }; } return null; })()`);
  const centreOf = (selector) => ev(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  const drag = async (from, to) => {
    await mouse('mouseMoved', from.x, from.y); await sleep(80);
    await mouse('mousePressed', from.x, from.y, 'left', 1);
    for (let n = 1; n <= 16; n++) { await mouse('mouseMoved', from.x + ((to.x - from.x) * n) / 16, from.y + ((to.y - from.y) * n) / 16, 'none', 1); await sleep(20); }
    await sleep(200);
    await mouse('mouseReleased', to.x, to.y, 'left', 0); await sleep(700);
  };
  const handMenu = async (label) => {
    await ev(`(() => { const c = document.querySelector('#hand > .card'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: Math.min(r.y + 20, innerHeight - 20) })); })()`); await sleep(150);
    return ev(`(() => { const m = [...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === ${JSON.stringify(label)}); if (!m) return false; m.click(); return true; })()`);
  };

  check('the commander starts in the first slot, the second is empty', JSON.stringify(await slotCards()) === JSON.stringify([[EOWYN], []]), JSON.stringify(await slotCards()));

  // a land played, then dragged onto the empty second slot: it goes back, with the reason
  await handMenu('Play'); await sleep(300);
  const land = await fieldNames();
  check('a land is on the battlefield', land.length === 1 && /Plains|Forest/.test(land[0]), JSON.stringify(land));
  // the short notes shown on cards (each lasts a second), recorded as they appear
  await ev("window.__notes = []; new MutationObserver((changes) => { for (const change of changes) for (const node of change.addedNodes) if (node.classList?.contains('toast')) window.__notes.push(node.textContent); }).observe(document.body, { subtree: true, childList: true }); true");
  await drag(await pointOn('#battlefield > .card'), await centreOf('#command .cmd-slot[data-slot="2"] .slot-cards'));
  check('the land dragged onto the empty command slot is refused: still on the battlefield', JSON.stringify(await fieldNames()) === JSON.stringify(land), JSON.stringify({ field: await fieldNames(), slots: await slotCards() }));
  check('...the slots are as they were (one card in a slot at most)', JSON.stringify(await slotCards()) === JSON.stringify([[EOWYN], []]), JSON.stringify(await slotCards()));
  check('...and the status says why', (await status()) === REASON, await status());
  check('...and the card shows a short note: Not a commander', (await ev('window.__notes')).includes('Not a commander'), JSON.stringify(await ev('window.__notes')));

  // the hand menu's Move to command zone, on a land in the hand
  const handBefore = await ev("document.querySelectorAll('#hand > .card').length");
  const offered = await handMenu('Move to command zone'); await sleep(300);
  check('Move to command zone from the hand is refused with the reason, and a note on the card', offered && (await ev('window.__notes')).filter((note) => note === 'Not a commander').length === 2 && (await status()) === REASON && (await ev("document.querySelectorAll('#hand > .card').length")) === handBefore && (await slotCards())[1].length === 0, JSON.stringify({ offered, status: await status(), slots: await slotCards() }));

  // the commander still goes out to the battlefield and back into a slot
  await drag(await pointOn('#command .cmd-slot[data-slot="1"] .card'), await centreOf('#battlefield'));
  check('the commander can be dragged onto the battlefield', (await fieldNames()).includes(EOWYN), JSON.stringify(await fieldNames()));
  const eowyn = await ev(`(() => { const c = [...document.querySelectorAll('#battlefield > .card')].find((x) => x.getAttribute('aria-label').startsWith(${JSON.stringify(EOWYN)})); return c ? c.dataset.uid : null; })()`);
  await drag(await pointOn(`#battlefield > .card[data-uid="${eowyn}"]`), await centreOf('#command .cmd-slot[data-slot="2"] .slot-cards'));
  check('...and back into the second slot, alone in it', JSON.stringify(await slotCards()) === JSON.stringify([[], [EOWYN]]) && !(await fieldNames()).includes(EOWYN), JSON.stringify({ slots: await slotCards(), status: await status() }));

  check('no page errors', !browser.logs.some((l) => /^exception:/.test(l)), browser.logs.filter((l) => /^exception:/.test(l)).join(' | '));
} catch (error) {
  check('the check script itself ran without an error', false, error.message);
} finally {
  await closeAllBrowsers();
  if (server) await server.close();
}
if (failures.length) { console.log(`\n${failures.length} of ${checks} command zone checks FAILED: ${failures.join('; ')}`); process.exit(1); }
console.log(`\nAll ${checks} command zone checks passed.`);
