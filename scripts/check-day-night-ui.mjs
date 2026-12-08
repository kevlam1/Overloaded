// Short browser check of day and night on the solo table (Kevin, 2026-12-08; shared/day-night.mjs, src/day-night.js): real headless Chrome, the real card list and tokens file,
// stand-in pictures. One check per player action: a daybound card comes in and the page offers the Day/Night token; a second token is refused; flipping the token makes it night
// and offers to turn the daybound card; one that comes in at night is offered too; flipping back makes it day. The test browser answers every confirm box Yes (browser.dialogs).
// Run from the repo root: node scripts/check-day-night-ui.mjs [--screenshot] [--light] (skipped without a card list: `npm run cards`).
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';

if (!existsSync('frontend/public/data/cards.json') || !existsSync('frontend/public/data/tokens.json')) { console.log('Day and night checks skipped: no card list or tokens file here yet. Run `npm run cards`.'); process.exit(0); }

const PORT = 5209;
const PAGE = `http://127.0.0.1:${PORT}/solo`;
const CATHAR = 'Brutal Cathar // Moonrage Brute'; // (daybound, with a back face: the card list's k has Daybound and Nightbound, b is 1)
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) { failures.push(label); console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); } };

const TEXT = 'COMMANDER:\n1 Krenko, Mob Boss\n\nDECK:\n40 Mountain';
const cards = JSON.parse(readFileSync('frontend/public/data/cards.json', 'utf8'));
const parsed = parseDeckText(TEXT);
const preview = makePreview(parsed, matchDeck(buildCardIndex(cards), parsed.entries));
const built = buildSavedDeck(preview, { name: 'Day deck', text: TEXT, commanderIds: preview.commander.ids });
if (!built.ok) { console.log('The test deck could not be built.'); process.exit(1); }
const DECK = serializeDeck(built.deck);

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('day-night-ui', { width: 1280, height: 800 });
  const ev = (expression) => browser.eval(expression);
  await browser.fakeImages('https://cards.scryfall.io/*', () => ({ type: 'image/svg+xml', text: '<svg xmlns="http://www.w3.org/2000/svg" width="146" height="204"><rect width="146" height="204" fill="#456"/></svg>' }));
  await browser.goto(PAGE);
  await ev(`localStorage.setItem('overloaded.deck', ${JSON.stringify(DECK)}); ${process.argv.includes('--light') ? "localStorage.setItem('overloaded.theme', 'light');" : ''}`); // (--light: the light theme)
  await browser.goto(PAGE);
  await waitFor(async () => (await ev("!document.getElementById('game').hidden")) || null, 15000, 50);
  await sleep(300);

  const light = () => ev("document.body.dataset.light ?? ''");
  const board = () => ev("[...document.querySelectorAll('#battlefield > .card')].map((c) => ({ uid: c.dataset.uid, label: c.getAttribute('aria-label') ?? '', src: c.querySelector('img')?.src ?? '' }))");
  const named = async (start) => (await board()).filter((card) => card.label.startsWith(start));
  const escape = async () => { await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(200); };
  const pressItem = (label) => ev(`(() => { const b = [...document.querySelectorAll('.card-menu [role=menuitem]')].find((x) => x.textContent === ${JSON.stringify(label)}); if (!b) return false; b.click(); return true; })()`);
  const boardMenu = async () => { await ev("(() => { const b = document.getElementById('battlefield'); const r = b.getBoundingClientRect(); b.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width - 40, clientY: r.y + 40 })); })()"); await sleep(250); };
  const cardMenu = async (uid, label) => { await ev(`(() => { const c = document.querySelector('#battlefield > .card[data-uid="${uid}"]'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 })); })()`); await sleep(250); return pressItem(label); };
  // Add a card (the battlefield menu): the search, then the card's button
  const addCard = async (name) => {
    await boardMenu();
    if (!(await pressItem('Add a card...'))) return 'no Add a card';
    await waitFor(async () => (await ev("Boolean(document.querySelector('input[aria-label=\"Search every card by name\"]'))")) || null, 10000, 50).catch(() => {});
    await ev(`(() => { const f = document.querySelector('input[aria-label="Search every card by name"]'); f.value = ${JSON.stringify(name.split(' // ')[0])}; f.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await waitFor(async () => (await ev(`Boolean(document.querySelector('button[aria-label=${JSON.stringify('Add ' + name)}]'))`)) || null, 10000, 50).catch(() => {});
    const pressed = await ev(`(() => { const b = document.querySelector('button[aria-label=${JSON.stringify('Add ' + name)}]'); if (!b) return false; b.click(); return true; })()`);
    await sleep(400);
    await escape();
    return pressed ? 'added' : 'no card button';
  };
  // Create token, searched for Day (it is not among the common tokens)
  const makeDay = async () => {
    await boardMenu();
    if (!(await pressItem('Create token...'))) return 'no Create token';
    await waitFor(async () => ((await ev("document.querySelectorAll('.token-tile').length")) > 0) || null, 10000, 50).catch(() => {});
    await ev("(() => { const f = document.querySelector('.picker-filter'); f.value = 'Day'; f.dispatchEvent(new Event('input', { bubbles: true })); })()");
    await waitFor(async () => (await ev("[...document.querySelectorAll('.token-tile')].some((t) => t.querySelector('strong')?.textContent === 'Day')")) || null, 10000, 50).catch(() => {});
    const clicked = await ev("(() => { const t = [...document.querySelectorAll('.token-tile')].find((x) => x.querySelector('strong')?.textContent === 'Day'); if (!t) return false; t.click(); return true; })()");
    await sleep(300);
    const said = await ev("document.querySelector('.picker-message')?.textContent ?? ''");
    await escape();
    return clicked ? said : 'no Day tile';
  };
  const asked = (from, pattern) => browser.dialogs.slice(from).some((d) => pattern.test(d));

  // 1. a daybound card comes in and no token is out: the page asks, and yes places the token; the table is lit by day
  let from = browser.dialogs.length;
  const added = await addCard(CATHAR);
  const token = await waitFor(async () => (await named('Day // Night'))[0] ?? null, 10000, 100).catch(() => null);
  const day = await waitFor(async () => ((await light()) === 'day') || null, 5000, 50).catch(() => false);
  check('a daybound card comes in with no token out: the page asks "It becomes day", and yes places the Day/Night token and lights the table by day', added === 'added' && asked(from, /It becomes day/) && Boolean(token) && Boolean(day), JSON.stringify({ added, dialogs: browser.dialogs.slice(from), token, light: await light() }));

  // 2. asking for a second one
  const said = await makeDay();
  check('asking for a second Day/Night token says it is already out, and makes none', said === 'Day and night is already on your board.' && (await named('Day // Night')).length === 1, JSON.stringify({ said, tokens: await named('Day // Night') }));

  // 3. flipping the token: night; the page asks to turn the daybound card, and yes turns it
  from = browser.dialogs.length;
  const flipped = token ? await cardMenu(token.uid, 'Flip double-faced card') : false;
  const night = await waitFor(async () => ((await light()) === 'night') || null, 5000, 50).catch(() => false);
  const catharNight = await waitFor(async () => { const [c] = await named(CATHAR); return c && /turned over/.test(c.label) && c.src.includes('/back/') ? c : null; }, 8000, 100).catch(() => null);
  const tokenNight = (await named('Day // Night'))[0];
  check('flipping the token makes it night: it shows its Night picture, the table is lit by night, the page asks to turn the Brutal Cathar, and yes turns it', flipped && Boolean(night) && asked(from, /It is night.*Brutal Cathar/) && Boolean(catharNight) && tokenNight?.src.includes('/back/') && /turned over/.test(tokenNight?.label ?? ''), JSON.stringify({ flipped, light: await light(), dialogs: browser.dialogs.slice(from), cathar: await named(CATHAR), token: tokenNight }));
  // the light: the last two layers of the felt (after its glow), so under the cell marks and every card; --night reaches 1 after the fade
  const faded = await waitFor(async () => ((await ev("getComputedStyle(document.getElementById('battlefield')).getPropertyValue('--night').trim()")) === '1') || null, 4000, 100).catch(() => false);
  const layers = await ev("getComputedStyle(document.getElementById('battlefield')).backgroundImage");
  const glowAt = layers.indexOf('radial-gradient(120% 90%');
  const nightAt = layers.indexOf('radial-gradient(130% 120% at 50% 45%');
  check('the night light fades in as the last layers of the felt, under the cell marks and the cards', Boolean(faded) && glowAt >= 0 && nightAt > glowAt && layers.indexOf('linear-gradient(', glowAt) > glowAt, layers.slice(Math.max(0, glowAt), glowAt + 300));
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-night.png');

  // 4. another daybound card comes in at night: the page asks to turn it, and yes turns it
  from = browser.dialogs.length;
  await addCard(CATHAR);
  const both = await waitFor(async () => { const list = await named(CATHAR); return list.length === 2 && list.every((c) => /turned over/.test(c.label)) ? list : null; }, 8000, 100).catch(() => null);
  check('a daybound card that comes in at night: the page asks to turn it, and yes turns it', asked(from, /It is night/) && Boolean(both), JSON.stringify({ dialogs: browser.dialogs.slice(from), cathars: await named(CATHAR) }));

  // 5. flipping the token back: day; the page asks to turn both back, and yes turns them
  from = browser.dialogs.length;
  await cardMenu(token?.uid, 'Flip double-faced card');
  const dayAgain = await waitFor(async () => ((await light()) === 'day') || null, 5000, 50).catch(() => false);
  const fronts = await waitFor(async () => { const list = await named(CATHAR); return list.length === 2 && list.every((c) => !/turned over/.test(c.label)) ? list : null; }, 8000, 100).catch(() => null);
  check('flipping it back makes it day: the page asks to turn the 2 daybound cards back, and yes turns them', Boolean(dayAgain) && asked(from, /It is day.*2 daybound cards/) && Boolean(fronts), JSON.stringify({ light: await light(), dialogs: browser.dialogs.slice(from), cathars: await named(CATHAR) }));
  if (process.argv.includes('--screenshot')) { await sleep(1600); await browser.screenshot('scratch-day.png'); }

  // 6. the token leaves: no light, and nothing asked
  from = browser.dialogs.length;
  await cardMenu(token?.uid, 'Delete');
  const dark = await waitFor(async () => ((await light()) === '') || null, 5000, 50).catch(() => false);
  check('deleting the token takes the light away and asks nothing', Boolean(dark) && browser.dialogs.length === from && (await named('Day // Night')).length === 0, JSON.stringify({ light: await light(), dialogs: browser.dialogs.slice(from) }));

  const errors = browser.logs.filter((l) => /^exception:/.test(l));
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | ').slice(0, 300));
} finally {
  await closeAllBrowsers();
  await server?.close();
}
if (failures.length) { console.log(`${failures.length} of ${checks} day and night checks failed.`); process.exit(1); }
console.log(`All ${checks} day and night checks passed.`);
