// Short browser check of the opening-hand screen on the solo table (frontend/src/opening-hand.js, 2026-12-01): one check per player action.
// Real headless Chrome, the real card list, stand-in pictures. Run from the repo root: node scripts/check-opening-ui.mjs (skipped without a card list: `npm run cards`).
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('Opening hand checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }

const PORT = 5195;
const PAGE = `http://127.0.0.1:${PORT}/solo`;
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) { failures.push(label); console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); } };

const TEXT = 'COMMANDER:\n1 Eowyn, Lady of Rohan\n\nDECK:\n24 Forest\n4 Sol Ring\n4 Lightning Bolt\n4 Llanowar Elves\n24 Island';
const cards = JSON.parse(readFileSync('frontend/public/data/cards.json', 'utf8'));
const parsed = parseDeckText(TEXT);
const preview = makePreview(parsed, matchDeck(buildCardIndex(cards), parsed.entries));
const built = buildSavedDeck(preview, { name: 'Test deck', text: TEXT, commanderIds: preview.commander.ids });
if (!built.ok) { console.log('The test deck could not be built.'); process.exit(1); }
const DECK = serializeDeck(built.deck);

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('opening-ui', { width: 1366, height: 800, opening: true, help: true });
  const ev = (expression) => browser.eval(expression);
  await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await browser.fakeImages('https://cards.scryfall.io/*', () => ({ type: 'image/svg+xml', text: '<svg xmlns="http://www.w3.org/2000/svg" width="146" height="204"><rect width="146" height="204" fill="#456"/></svg>' }));
  const start = async (kind) => {
    await browser.goto(PAGE);
    await ev(`localStorage.setItem('overloaded.deck', ${JSON.stringify(DECK)}); localStorage.setItem('overloaded.soloMulligan', '${kind}')`);
    await browser.goto(PAGE);
    await waitFor(async () => (await ev("!document.querySelector('.opening').hidden")) || null, 15000, 50);
    await sleep(200);
  };
  const press = async (key, code, vk) => { await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, ...(key.length === 1 ? { text: key } : {}) }); await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk }); await sleep(250); };
  const title = () => ev("document.querySelector('.opening-title').textContent");
  const shown = () => ev("!document.querySelector('.opening').hidden");
  const fan = () => ev("document.querySelectorAll('.opening-card').length");
  const keepOff = () => ev("document.querySelector('.opening-keep').disabled");

  await start('london');
  check('a new game shows the opening hand: 7 cards large, with View battlefield, Mulligan and Keep hand', (await shown()) && (await fan()) === 7 && (await title()) === 'Mulligan?' && (await ev("[...document.querySelectorAll('.opening-actions button')].map((b) => b.textContent.replace(/\\s+/g, ' ').trim()).join()")) === 'View battlefield,Mulligan M,Keep hand Enter');
  const sizes = await ev("[...document.querySelectorAll('.opening-card')].map((c) => [c.offsetWidth, c.querySelector('.opening-front').offsetWidth, c.offsetHeight, c.querySelector('.opening-front').offsetHeight])");
  check('each picture fills its whole card, so no side is cut (2026-12-02)', sizes.length === 7 && sizes.every(([cw, pw, ch, ph]) => Math.abs(cw - pw) <= 1 && Math.abs(ch - ph) <= 1), JSON.stringify(sizes[0]));
  await ev("(() => { const c = document.querySelector('.opening-card'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + 20, clientY: r.y + 20 })); })()"); await sleep(300);
  check('a right click on a card of the opening hand shows its details', await ev("Boolean(document.querySelector('.details-overlay'))"));
  await ev("document.querySelector('.details-overlay')?.remove()");
  check('the hand\'s numbers show: lands, plays by turn 3 and the average mana value (2026-12-02)', /^\d+Lands?\d+Plays by T3\d+(\.\d)?Avg MV/.test(await ev("document.querySelector('.opening-stats').textContent")), await ev("document.querySelector('.opening-stats').textContent"));
  check('the hand underneath stays hidden and no help shows while deciding', (await ev("getComputedStyle(document.getElementById('hand-section')).visibility")) === 'hidden' && !(await ev("Boolean(document.querySelector('.view-help-overlay'))")));
  await ev("document.querySelector('.opening-view').click()");
  check('View battlefield hides it and leaves a button to come back', !(await shown()) && (await ev("!document.querySelector('.opening-back').hidden")));
  await ev("document.getElementById('pile-library').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 700, clientY: 700 }))"); await sleep(300);
  const libraryMenu = await ev("[...document.querySelectorAll('.card-menu button, .menu button, [role=menuitem]')].map((b) => b.textContent.trim()).filter(Boolean)");
  check('...where the library menu has no Mulligan (it took one the screen did not show: log entry 519)', libraryMenu.length > 0 && !libraryMenu.some((t) => /^Mulligan/.test(t)), JSON.stringify(libraryMenu.slice(0, 12)));
  await ev("document.querySelector('.card-menu, .menu')?.remove()");
  await ev("dispatchEvent(new Event('resize'))"); // (anything that lays the cards out again while the battlefield is shown: a resize, a card moved)
  await ev("document.querySelector('.opening-back').click()");
  const inside = await ev("[...document.querySelectorAll('.opening-card')].every((c) => { const r = c.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; })");
  check('...which brings it back with every card where it was, inside the window', (await shown()) && inside);
  await ev("window.__sfx = []; if (!window.__sfxOn) { window.__sfxOn = true; const p = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.__sfx.push([performance.now(), (this.src || '').split('/').pop()]); return p.call(this); }; }");
  await press('m', 'KeyM', 77);
  // (the new hand waits for the shuffle sound, then comes out card by card: log entry 518; wait for all 7 face up, not a fixed time)
  await waitFor(async () => (await ev("document.querySelectorAll('.opening-card.face-up:not(.leaving)').length")) === 7 || null, 8000, 50).catch(() => null);
  await sleep(300);
  const sfx = await ev('window.__sfx');
  check('the mulligan sounds: the shuffle, then a draw for each of the 7 cards, the first after the shuffle ends (log entry 518)', sfx.length === 8 && sfx[0][1] === 'shuffle.mp3' && sfx.slice(1).every(([, name]) => name === 'draw.mp3') && sfx[1][0] - sfx[0][0] >= 700, JSON.stringify(sfx.map(([t, n]) => [Math.round(t - (sfx[0]?.[0] ?? 0)), n])));
  check('M takes a London mulligan: 1 card to pick, Keep off until it is picked', (await title()) === 'Select 0 / 1 card to put on the bottom' && (await keepOff()) && (await ev("/1 mulligan taken/.test(document.querySelector('.opening-sub').textContent)")), await title());
  const libraryBefore = Number(await ev("document.getElementById('pile-library').dataset.count"));
  const pickedUid = await ev("(() => { const c = document.querySelectorAll('.opening-card')[3]; c.click(); return c.dataset.uid; })()");
  await sleep(150);
  check('clicking a card picks it for the bottom and turns Keep on', (await title()) === 'Select 1 / 1 card to put on the bottom' && !(await keepOff()) && (await ev("document.querySelectorAll('.opening-card.picked').length")) === 1);
  await press('Enter', 'Enter', 13);
  const after = await ev("({ hand: document.querySelectorAll('#hand > .card').length, status: document.getElementById('status').textContent })");
  check('Enter keeps the hand: the screen closes and 6 cards are left', !(await shown()) && after.hand === 6 && after.status === 'Kept your hand. 1 card went to the bottom.', JSON.stringify(after));
  check('...then the hand shows and the help for the view opens', (await ev("getComputedStyle(document.getElementById('hand-section')).visibility")) === 'visible' && (await ev("Boolean(document.querySelector('.view-help-overlay'))")));
  await ev("document.querySelector('.view-help-overlay')?.remove()");
  check('...and the picked card left the hand for the library', !(await ev(`Boolean(document.querySelector('#hand > .card[data-uid="${pickedUid}"]'))`)) && Number(await ev("document.getElementById('pile-library').dataset.count")) === libraryBefore + 1, pickedUid);

  await start('drawthree');
  await ev("document.querySelector('.opening-mulligan').click()"); await sleep(400);
  check('Houston keeps the hand and draws 3: 10 cards, 3 to pick, Mulligan off', (await fan()) === 10 && (await title()) === 'Select 0 / 3 cards to put on the bottom' && (await ev("document.querySelector('.opening-mulligan').disabled")) && (await keepOff()), await title());
  const three = await ev("[...document.querySelectorAll('.opening-card')].slice(0, 3).map((c) => { c.click(); return c.dataset.uid; })");
  await sleep(150);
  await press('Enter', 'Enter', 13);
  check('picking 3 and keeping leaves 7 in the hand, and the 3 are gone from it', !(await shown()) && (await ev("document.querySelectorAll('#hand > .card').length")) === 7 && (await ev(JSON.stringify(three) + ".every((u) => !document.querySelector('#hand > .card[data-uid=\"' + u + '\"]'))")), JSON.stringify(three));
  check('no page errors', (await ev('window.__errors || []')).length === 0, JSON.stringify(await ev('window.__errors || []')));
  await closeAllBrowsers();
} finally {
  await closeAllBrowsers().catch(() => {});
  if (server) await server.close();
}
if (failures.length) { console.log(`\n${failures.length} of ${checks} opening hand checks FAILED.`); process.exit(1); }
console.log(`All ${checks} opening hand checks passed.`);
