// Short browser check of the Dungeon and Ring window (frontend/src/trackers.js, log entry 485) on the solo table: venture into a dungeon, pick a room, complete it, take the
// initiative (into Undercity), the Ring tempts you, a Ring-bearer gets its badge, and Undo. Real headless Chrome, the real card list and rules files.
// Run from the repo root: node scripts/check-trackers-ui.mjs [--screenshot] (skipped without a card list: `npm run cards`).
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';

if (!existsSync('frontend/public/data/cards.json') || !existsSync('frontend/public/data/rules')) { console.log('Tracker checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }

const PORT = 5212;
const PAGE = `http://127.0.0.1:${PORT}/pages/solo/index.html`;
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) { failures.push(label); console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); } };

const cards = JSON.parse(readFileSync('frontend/public/data/cards.json', 'utf8'));
if (!cards.some((card) => card.tk === 1)) { console.log('Tracker checks skipped: the card list is older than format 19 (no tk). Run `npm run cards`.'); process.exit(0); }
const deckOf = (text) => { const parsed = parseDeckText(text); const preview = makePreview(parsed, matchDeck(buildCardIndex(cards), parsed.entries)); const built = buildSavedDeck(preview, { name: 'Bears', text }); if (preview.counts.problem !== 0 || !built.ok) { console.log('The test deck could not be built.'); process.exit(1); } return built.deck; };
const plain = deckOf('DECK:\n30 Forest\n30 Grizzly Bears'); // (nothing that uses a dungeon or the Ring: no button)
const delver = deckOf('DECK:\n30 Forest\n29 Grizzly Bears\n1 Dungeon Map'); // (Dungeon Map ventures: the button shows)

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('trackers-ui', { width: 1366, height: 800 });
  const ev = (expression) => browser.eval(expression);
  await browser.fakeImages('https://cards.scryfall.io/*', null);
  await browser.fakeImages('https://backs.scryfall.io/*', null);
  const load = async (deck) => {
    await browser.goto(PAGE);
    await ev(`localStorage.clear(); localStorage.setItem('overloaded.deck', ${JSON.stringify(serializeDeck(deck))});`);
    await browser.goto(PAGE);
    await waitFor(async () => (await ev("!document.getElementById('game').hidden")) || null, 15000, 50);
    await waitFor(async () => (await ev("document.querySelectorAll('#hand > .card').length")) >= 7 || null, 10000, 50);
  };
  const buttonShown = () => ev("(() => { const b = document.getElementById('trackers-button'); return Boolean(b) && !b.hidden && b.getBoundingClientRect().width > 0; })()");
  await load(plain);
  check('a deck with no dungeon, initiative or Ring card has no Dungeon and Ring button', (await buttonShown()) === false);
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-trackers-none.png');
  await load(delver);
  check('a deck with Dungeon Map shows the button', (await buttonShown()) === true);

  const click = (selector) => ev(`(() => { const b = document.querySelector(${JSON.stringify(selector)}); if (!b) return false; b.click(); return true; })()`);
  const byText = (selector, words) => ev(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(selector)})].find((b) => b.textContent.trim() === ${JSON.stringify(words)}); if (!b) return false; b.click(); return true; })()`);
  const win = () => ev(`(() => { const w = document.querySelector('.tracker-window'); if (!w) return null; return { name: w.querySelector('.tk-name')?.textContent ?? null, here: w.querySelector('.tk-room.here')?.textContent ?? null, next: [...w.querySelectorAll('.tk-room.next')].map((b) => b.textContent), rows: w.querySelectorAll('.tk-row').length, dungeons: [...w.querySelectorAll('.tk-dungeon')].map((b) => b.textContent), done: w.querySelector('.tk-done')?.textContent ?? '', pick: Boolean(w.querySelector('.tk-pick')), dots: w.querySelectorAll('.tk-dots i.on').length, lit: w.querySelectorAll('.tk-ring li.on').length, ring: w.querySelectorAll('.tk-ring li').length }; })()`);
  const settle = async (test) => waitFor(async () => { const now = await win(); return now && test(now) ? now : null; }, 4000, 50).catch(async () => win());

  await click('#trackers-button');
  const first = await settle((now) => now.dungeons.length);
  check('the doorway button opens the window with five dungeons, Undercity marked for the initiative', JSON.stringify(first?.dungeons) === JSON.stringify(['Lost Mine of Phandelver', 'Dungeon of the Mad Mage', 'Tomb of Annihilation', "Baldur's Gate Wilderness", 'Undercity (initiative)']), JSON.stringify(first?.dungeons));

  await byText('.tk-dungeon', 'Lost Mine of Phandelver');
  const entered = await settle((now) => now.here);
  check('venturing into Lost Mine shows its map in four rows, in Cave Entrance, two rooms next', entered?.name === 'Lost Mine of Phandelver' && entered.rows === 4 && entered.here === 'Cave Entrance' && JSON.stringify(entered.next) === JSON.stringify(['Goblin Lair', 'Mine Tunnels']), JSON.stringify(entered));
  check('...and a dungeon chip by the life total', (await ev(`Boolean(document.querySelector('#life-chips .counter-chip[data-kind="dungeon"].in'))`)) === true);

  await byText('.tk-act', 'Venture');
  check('Venture with two rooms next asks to pick one', (await win())?.pick === true);
  await byText('.tk-room', 'Mine Tunnels');
  const moved = await win();
  check('picking Mine Tunnels moves there', moved?.here === 'Mine Tunnels' && JSON.stringify(moved.next) === JSON.stringify(['Dark Pool', 'Fungi Cavern']), JSON.stringify(moved));
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-trackers.png');

  await byText('.tk-act', 'Complete');
  const done = await win();
  check('Complete leaves it with 1 completed', done?.name === null && done.done === '1 completed' && done.dungeons.length === 5, JSON.stringify(done));

  await byText('.tk-act', 'Take it');
  const under = await settle((now) => now.name === 'Undercity' && now.here);
  check('taking the initiative marks it and ventures into Undercity', under?.name === 'Undercity' && under.here === 'Secret Entrance' && (await ev(`Boolean(document.querySelector('#life-chips .counter-chip[data-kind="initiative"]'))`)) === true, JSON.stringify(under));

  await byText('.tk-act', 'Tempt');
  const ring = await settle((now) => now.ring === 4);
  check('the Ring tempts you: one dot and its first line lit, of four', ring?.dots === 1 && ring.lit === 1 && ring.ring === 4, JSON.stringify(ring));

  // a Grizzly Bears onto the battlefield, then made the Ring-bearer
  for (let tries = 0; tries < 25 && !(await ev(`Boolean(document.querySelector('#hand > .card[aria-label^="Grizzly Bears"]'))`)); tries++) { await click('#draw'); await sleep(60); }
  await ev(`document.querySelector('#hand > .card[aria-label^="Grizzly Bears"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 600, clientY: 400 }))`);
  await sleep(80);
  await byText('[role="menuitem"]', 'Play') || await byText('[role="menuitem"]', 'Battlefield') || await byText('[role="menuitem"]', 'Cast');
  await sleep(150);
  if (!(await win())) await click('#trackers-button');
  await sleep(100);
  const options = await ev(`[...document.querySelectorAll('.tracker-window select[data-key="bearer"] option')].map((o) => o.textContent)`);
  check('the Ring-bearer list has None and the bear', JSON.stringify(options) === JSON.stringify(['None', 'Grizzly Bears']), JSON.stringify(options));
  await ev(`(() => { const s = document.querySelector('.tracker-window select[data-key="bearer"]'); s.value = s.options[1].value; s.dispatchEvent(new Event('change')); s.blur(); })()`);
  await sleep(150);
  check('...choosing it puts a ring badge on its card', (await ev(`Boolean(document.querySelector('#battlefield > .card[aria-label^="Grizzly Bears"] .badge-ring'))`)) === true);
  await click('#undo');
  await sleep(150);
  check('Undo takes the badge off', (await ev(`Boolean(document.querySelector('#battlefield .badge-ring'))`)) === false);
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await sleep(80);
  check('Escape closes the window', (await win()) === null);

  // ---- Make Ring-bearer from the creature's own menu (log entry 501; rule 701.54a: chosen as the Ring tempts you)
  const bearSel = '#battlefield > .card[aria-label^="Grizzly Bears"]';
  const bearMenu = async () => { await ev(`document.querySelector('${bearSel}').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 500, clientY: 300 }))`); await sleep(120); return ev("[...document.querySelectorAll('.card-menu [role=menuitem]')].map((x) => x.textContent.trim())"); };
  const pick = (words) => ev(`(() => { const b = [...document.querySelectorAll('.card-menu [role=menuitem]')].find((x) => x.textContent.trim() === ${JSON.stringify(words)}); if (!b) return false; b.click(); return true; })()`);
  const ringCount = () => ev(`document.querySelector('#life-chips .counter-chip[data-id="counter:ring"] .chip-count')?.textContent ?? '0'`);
  const hasBadge = () => ev(`Boolean(document.querySelector('${bearSel} .badge-ring'))`);
  const before = Number(await ringCount());
  check('a creature of mine has Make Ring-bearer in its menu', (await bearMenu()).includes('Make Ring-bearer'));
  await pick('Make Ring-bearer'); await sleep(200);
  check('...which tempts me once and puts the ring badge on it', (await hasBadge()) && Number(await ringCount()) === before + 1, `${await ringCount()} after ${before}`);
  check('...and on the Ring-bearer the line reads The Ring tempts you', (await bearMenu()).includes('The Ring tempts you'));
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`); await sleep(100);
  await click('#undo'); await sleep(200);
  check('one Undo takes back both the tempt and the badge', !(await hasBadge()) && Number(await ringCount()) === before);
  await bearMenu(); await pick('Make Ring-bearer'); await sleep(200);
  await bearMenu(); await ev("[...document.querySelectorAll('.card-menu .has-sub')].find((b) => b.textContent.trim().startsWith('Move to'))?.click()"); await sleep(150); await pick('Hand'); await sleep(200);
  await ev(`document.querySelector('#hand > .card[aria-label^="Grizzly Bears"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 600, clientY: 400 }))`); await sleep(120); await pick('Play'); await sleep(250);
  check('a Ring-bearer that left the battlefield and came back has no badge', (await ev(`Boolean(document.querySelector('${bearSel}'))`)) && !(await hasBadge()));

  // ---- the tracker tokens (log entry 491), on a fresh game: the dungeons, The Initiative and The Ring in Create token, and a dungeon card that opens the window
  await load(delver);
  const rightClick = async (px, py) => { await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py }); await browser.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: px, y: py, button: 'right', clickCount: 1 }); await browser.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: px, y: py, button: 'right', clickCount: 1 }); await sleep(250); };
  const menuWords = () => ev("[...document.querySelectorAll('.card-menu [role=menuitem]')].map((x) => x.textContent)");
  const search = async (words) => { await ev(`(() => { const f = document.querySelector('.token-picker input[type=search]'); f.value = ${JSON.stringify(words)}; f.dispatchEvent(new Event('input', { bubbles: true })); })()`); await sleep(200); return ev("[...document.querySelectorAll('.token-tile strong')].map((s) => s.textContent)"); };
  const makeTile = (name) => ev(`(() => { const t = [...document.querySelectorAll('.token-tile')].find((t) => t.querySelector('strong').textContent === ${JSON.stringify(name)}); if (!t) return false; t.click(); return true; })()`);
  const [bx, by] = await ev("(() => { const b = document.getElementById('battlefield').getBoundingClientRect(); return [Math.round(b.left + b.width * 0.4), Math.round(b.top + b.height * 0.3)]; })()");
  await rightClick(bx, by);
  await ev("[...document.querySelectorAll('.card-menu [role=menuitem]')].find((b) => b.textContent === 'Create token...').click()");
  await waitFor(async () => (await ev("document.querySelectorAll('.token-tile').length")) > 0 || null, 8000, 50);
  const dungeons = await search('dungeon');
  check('Create token finds all five dungeons', ['Lost Mine of Phandelver', 'Dungeon of the Mad Mage', 'Tomb of Annihilation', "Baldur's Gate Wilderness", 'Undercity'].every((name) => dungeons.includes(name)), JSON.stringify(dungeons));
  check('...and The Ring, made as the emblem', (await search('the ring')).includes('The Ring'));
  await makeTile('The Ring');
  await search('tomb');
  await makeTile('Tomb of Annihilation');
  check('...and The Initiative, with the back of the Undercity token for its picture', (await search('initiative')).includes('The Initiative') && /\/back\//.test(await ev("[...document.querySelectorAll('.token-tile')].find((t) => t.querySelector('strong').textContent === 'The Initiative').querySelector('img')?.src ?? ''")));
  await makeTile('The Initiative');
  await sleep(250);
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(250);
  check('The Ring went to the emblem row of the command zone, not a commander slot', (await ev("[...document.querySelectorAll('.emblem-row .card')].some((c) => /The Ring/.test(c.getAttribute('aria-label') ?? ''))")) === true);
  check('making The Initiative gives me the initiative', (await ev(`Boolean(document.querySelector('#life-chips .counter-chip[data-kind="initiative"]'))`)) === true);
  const tomb = await ev("(() => { const c = [...document.querySelectorAll('#battlefield > .card')].find((c) => /^Tomb of Annihilation/.test(c.getAttribute('aria-label') ?? '')); if (!c) return null; const b = c.getBoundingClientRect(); return [Math.round(b.left + b.width / 2), Math.round(b.top + b.height / 2)]; })()");
  if (tomb) await rightClick(tomb[0], tomb[1]);
  check('a right click on the Tomb of Annihilation token starts with Open dungeon', (await menuWords())?.[0] === 'Open dungeon', JSON.stringify(await menuWords()));
  await ev("[...document.querySelectorAll('.card-menu [role=menuitem]')].find((b) => b.textContent === 'Open dungeon')?.click()");
  await sleep(200);
  check('...which opens the Dungeon and Ring window', (await win()) !== null);
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-trackers-tokens.png');
  await closeAllBrowsers();
} catch (error) {
  failures.push('the check script itself ran without an error');
  console.log(`FAIL  the check script itself ran without an error  (${error.message})`);
  await closeAllBrowsers();
} finally {
  await server?.close();
}
console.log(failures.length ? `${failures.length} of ${checks} tracker window checks FAILED.` : `All ${checks} tracker window checks passed.`);
process.exit(failures.length ? 1 : 0);
