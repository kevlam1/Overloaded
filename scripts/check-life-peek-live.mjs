// Life options and asking to see a library (Kevin, 2026-12-02), with two real browsers against the REAL project in Grid view: Bob drains 3 from the battlefield menu and
// Alice's own page shows it; Bob asks to see Alice's library, she allows it, he sees her cards, and closing removes them from the database. Needs the third rules batch pasted.
// Run: node --env-file=.env scripts/check-life-peek-live.mjs [--screenshot]. Makes one throwaway table and deletes it.
import { LIVE_PORT } from './lib/live-port.mjs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, authOf, sleep, text, tableShown, click } from './lib/browser.mjs';
import { emptyLibrary, addDeck, serializeLibrary, LIBRARY_KEY } from '../shared/deck-library.mjs';
// The same test accounts every run (a kept browser profile per player), so a run makes no new Firebase accounts; --fresh makes new ones and deletes them afterwards, as before (2026-11-29)
const KEEP = !process.argv.includes('--fresh');
let newAccounts = 0;

const DB = (process.env.FIREBASE_DATABASE_URL ?? '').replace(/\/$/, '');
const API_KEY = process.env.FIREBASE_API_KEY ?? '';
if (!DB || !API_KEY) { console.log('The Firebase settings are not in the environment. Run: node --env-file=.env scripts/check-shared-live.mjs'); process.exit(1); }
const PORT = LIVE_PORT; // (scripts/lib/live-port.mjs: the local port the web API key allows for these checks)
const PAGE = `http://127.0.0.1:${PORT}/pages/lobby/index.html`;
const REFERER = 'https://overloaded-spell.vercel.app/';
const rest = async (method, path, token) => { const r = await fetch(`${DB}/${path}.json?auth=${encodeURIComponent(token)}`, { method }); let json = null; try { json = await r.json(); } catch {} return { status: r.status, json }; };
const deleteAccount = (token) => fetch(`https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${API_KEY}`, { method: 'POST', headers: { 'content-type': 'application/json', Referer: REFERER }, body: JSON.stringify({ idToken: token }) }).catch(() => {});
const accountsOf = (browser) => browser.eval(`new Promise((resolve) => { const open = indexedDB.open('firebaseLocalStorageDb'); open.onerror = () => resolve([]); open.onsuccess = () => { const db = open.result; if (!db.objectStoreNames.contains('firebaseLocalStorage')) return resolve([]); const req = db.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll(); req.onsuccess = () => resolve(req.result.filter((row) => row.value && row.value.uid).map((row) => ({ uid: row.value.uid, token: row.value.stsTokenManager && row.value.stsTokenManager.accessToken }))); req.onerror = () => resolve([]); }; })`);

const results = [];
const record = (name, pass, detail = '') => { results.push({ name, pass }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`); };
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const savedDeck = (name, commander) => ({ version: 1, name, savedAt: new Date().toISOString(), skipped: 0, text: '', commander: [uuid(100)], cards: [{ i: uuid(100), n: commander, qty: 1, section: 'commander' }, { i: uuid(1), n: 'Grizzly Bears', qty: 15, section: 'main' }, { i: uuid(2), n: 'Bonesplitter', qty: 15, section: 'main' }] });
let idNumber = 0;
const library = (name, commander) => addDeck(emptyLibrary(), savedDeck(name, commander), { format: 'commander', bracket: 2, newId: () => `d${String(++idNumber).padStart(10, '0')}` }).library;

let server = null; let exitCode = 0;
const made = []; const accounts = [];
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const alice = await openBrowser('life-alice', { width: 1366, height: 768, keep: KEEP && 'life-alice' });
  const INTRO = process.argv.includes('--intro'); // (--intro: Bob sees the start of the match with motion on, and the check looks at what moved)
  const bob = await openBrowser('life-bob', { width: 1366, height: 768, keep: KEEP && 'life-bob', opening: INTRO });
  for (const page of [alice, bob]) if (page.kept) await page.clearSite(`http://127.0.0.1:${PORT}`); // (a kept profile: its account is reused, its saved settings wiped)
  if (INTRO) await bob.send('Page.addScriptToEvaluateOnNewDocument', { source: "window.__glide = { scales: [], page: [] }; (function tick() { const p = document.getElementById('battlefield'); const m = /scale\\(([0-9.]+)\\)/.exec(p ? p.style.transform : ''); if (m && window.__glide.scales.length < 600) { window.__glide.scales.push(Number(m[1])); window.__glide.page.push(getComputedStyle(document.querySelector('main.table')).transform); } requestAnimationFrame(tick); })();" });
  for (const page of [alice, bob]) { if (!(INTRO && page === bob)) await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); await page.fakeImages('https://cards.scryfall.io/*'); }
  for (const [page, name, lib] of [[alice, 'Alice', library('Goblins', 'Krenko, Mob Boss')], [bob, 'Bob', library('Elves', 'Ezuri, Renegade Leader')]]) {
    await page.goto(PAGE);
    await page.eval(`localStorage.setItem(${JSON.stringify(LIBRARY_KEY)}, ${JSON.stringify(serializeLibrary(lib))}); localStorage.setItem('overloaded.name', ${JSON.stringify(name)}); ${process.argv.includes('--light') ? "localStorage.setItem('overloaded.theme', 'light');" : ''}`); // (--light: the light theme)
  }
  await alice.goto(PAGE);
  const SEATS = Number((process.argv.find((a) => a.startsWith('--seats=')) ?? '--seats=2').split('=')[1]); // (--seats=4: bots fill seats 3 and 4)
  await alice.eval(`document.getElementById('seats').value = '${SEATS}'`);
  await click(alice, 'create');
  await waitFor(async () => (await tableShown(alice)) || null, 20000);
  const aliceAuth = await authOf(alice);
  const code = (await text(alice, 'code')).trim();
  made.push({ code, alice: aliceAuth });
  await bob.goto(`http://127.0.0.1:${PORT}/lobby/${code}`);
  await waitFor(async () => (await tableShown(bob)) || null, 20000);
  for (const page of [alice, bob]) {
    await waitFor(async () => ((await page.eval(`document.querySelectorAll('#deck-tiles .deck-choice').length`)) > 0) || null, 15000, 200);
    await page.eval(`document.querySelector('#deck-tiles .deck-choice').click()`);
    await waitFor(async () => ((await page.eval(`document.querySelector('#deck-tiles .deck-choice.chosen')`)) !== null) || null, 15000, 200);
    await click(page, 'ready');
  }
  for (let seat = 3; seat <= SEATS; seat++) {
    await waitFor(async () => (await alice.eval(`Boolean(document.querySelector('#players button[data-bot="add"][data-seat="${seat}"]'))`)) || null, 15000, 200);
    await alice.eval(`document.querySelector('#players button[data-bot="add"][data-seat="${seat}"]').click()`);
    await waitFor(async () => (await alice.eval(`[...document.querySelectorAll('#players .seat')].filter((s) => s.dataset.ready === '1').length`)) >= seat || null, 30000, 300);
  }
  await waitFor(async () => (await alice.eval(`!document.getElementById('start').disabled`)) || null, 20000, 250);
  await alice.eval(`document.querySelector('#first-switch button[data-first="1"]').click()`); await sleep(400); // (Alice goes first)
  await alice.eval(`document.querySelector('#view-switch button[data-view="grid"]').click()`); await sleep(400); // (a new table is Shared since 2026-12-03; this check is about the Grid layout)
  await click(alice, 'start');
  for (const page of [alice, bob]) await waitFor(async () => ((await page.eval(`document.querySelectorAll('#hand .card').length`)) === 7) || null, 40000, 300);
  await sleep(1500);
  const mouse = (page, type, x, y, button = 'left') => page.send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mousePressed' ? (button === 'right' ? 2 : 1) : 0, clickCount: 1 });
  const pressItem = async (page, text) => { const p = await page.eval(`(() => { const b = [...document.querySelectorAll('.card-menu [role="menuitem"]')].filter((x) => !x.closest('[hidden]')).find((x) => x.textContent.replace(String.fromCharCode(0x25b8), '').trim() === ${JSON.stringify(text)}); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`); if (!p) return false; await mouse(page, 'mouseMoved', p.x, p.y); await sleep(150); await mouse(page, 'mousePressed', p.x, p.y); await mouse(page, 'mouseReleased', p.x, p.y); await sleep(300); return true; };
  const lifeOn = (page) => page.eval("Number(document.getElementById('life').dataset.exact ?? document.getElementById('life').textContent)");
  // ---- Drain 3 from the battlefield menu, in Grid view: Alice's own page shows her life go down, Bob's goes up ----
  const [aliceBefore, bobBefore] = [await lifeOn(alice), await lifeOn(bob)];
  // (every floating life change each page draws from here on, 2026-12-08)
  for (const page of [alice, bob]) await page.eval("window.__deltas = []; new MutationObserver((list) => { for (const m of list) for (const n of m.addedNodes) if (n.classList?.contains('vfx-life-delta')) window.__deltas.push(n.textContent); }).observe(document.body, { childList: true, subtree: true })");
  await bob.eval("(() => { const b = document.getElementById('battlefield'); const r = b.getBoundingClientRect(); b.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width - 30, clientY: r.y + 30 })); })()"); await sleep(300);
  const opened = (await pressItem(bob, 'Life')) && (await pressItem(bob, 'Drain X...'));
  await sleep(300);
  await bob.eval("(() => { const f = document.querySelector('.number-box-input'); f.value = '3'; f.dispatchEvent(new Event('input')); document.querySelector('.number-box').requestSubmit(); })()");
  const drained = await waitFor(async () => ((await lifeOn(alice)) === aliceBefore - 3) || null, 15000, 100).catch(() => null);
  if (process.argv.includes("--screenshot")) { await waitFor(async () => (await bob.eval("document.querySelectorAll('.vfx-life-delta').length")) >= 2 || null, 3000, 30).catch(() => {}); await bob.screenshot("scratch-life-live.png"); }
  record('Bob drains 3 from the battlefield menu in Grid view: Alice loses 3 on her own page, Bob gains 3', opened && Boolean(drained) && (await lifeOn(bob)) === bobBefore + 3, JSON.stringify({ opened, aliceBefore, alice: await lifeOn(alice), bobBefore, bob: await lifeOn(bob), status: await bob.eval("document.getElementById('status').textContent") }));
  await sleep(1500);
  const floated = { alice: (await alice.eval('window.__deltas')).sort(), bob: (await bob.eval('window.__deltas')).sort() };
  const both = JSON.stringify(['+3', `${String.fromCharCode(0x2212)}3`]);
  record('each page shows the drain once for each player: "-3" over Alice\'s life and "+3" over Bob\'s, the synced one too', JSON.stringify(floated.alice) === both && JSON.stringify(floated.bob) === both, JSON.stringify(floated));
  // ---- Death and exile (2026-12-08): Bob sends a card to his graveyard; Alice, with motion on, sees a ghost leave Bob's board; Bob, under reduced motion, sees none ----
  await alice.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  for (const page of [alice, bob]) await page.eval("window.__ghosts = []; new MutationObserver((list) => { for (const m of list) for (const n of m.addedNodes) if (n.classList?.contains('vfx-ghost')) { const r = n.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; const board = document.querySelector('.opponent')?.getBoundingClientRect(); window.__ghosts.push({ kind: n.className, picture: Boolean(n.querySelector('img')?.getAttribute('src')), onBoard: Boolean(board && x >= board.left && x <= board.right && y >= board.top && y <= board.bottom) }); } }).observe(document.body, { childList: true, subtree: true })");
  const menuOn = async (page, selector, words) => { await page.eval(`document.querySelector(${JSON.stringify(selector)}).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 600, clientY: 400 }))`); await sleep(150); const hit = await page.eval(`(() => { const b = [...document.querySelectorAll('[role="menuitem"]')].find((b) => ${JSON.stringify(words)}.includes(b.textContent.trim())); if (!b) return false; b.click(); return true; })()`); await sleep(150); return hit ? true : page.eval(`[...document.querySelectorAll('[role="menuitem"]')].map((b) => b.textContent.trim())`); };
  const BOB_CARD = '#battlefield > .card:not([aria-label^="Ezuri"])';
  const theirsBefore = await alice.eval("document.querySelectorAll('.opponent .card').length");
  const played = await menuOn(bob, '#hand > .card', ['Play', 'Battlefield', 'Cast']);
  const onAlice = await waitFor(async () => (await alice.eval("document.querySelectorAll('.opponent .card').length")) > theirsBefore || null, 15000, 100).catch(() => false);
  await sleep(800);
  const died = await menuOn(bob, BOB_CARD, ['Graveyard']);
  const ghostSeen = await waitFor(async () => (await alice.eval('window.__ghosts.length')) || null, 15000, 50).catch(() => 0);
  await sleep(1500);
  const ghosts = { alice: await alice.eval('window.__ghosts'), bob: await bob.eval('window.__ghosts'), aliceLeft: await alice.eval("document.querySelectorAll('.vfx-ghost, .vfx-ember').length") };
  record("Bob puts a card into his graveyard: Alice (motion on) sees one ghost with its picture leave Bob's board, Bob (reduced motion) sees none, and nothing is left after", played === true && died === true && Boolean(onAlice) && Boolean(ghostSeen) && ghosts.alice.length === 1 && !/exile/.test(ghosts.alice[0].kind) && ghosts.alice[0].picture && ghosts.alice[0].onBoard && ghosts.bob.length === 0 && ghosts.aliceLeft === 0, JSON.stringify({ played, died, onAlice, ...ghosts }));
  await alice.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  // ---- The Monarch token (Kevin, 2026-12-08), in Grid view: whoever has it on their board is the Monarch, the others lose it, and only one is used ----
  const aliceToken = (await authOf(alice)).token;
  const uidOf = async (page) => (await authOf(page)).uid;
  const monarchOf = async (page) => (await rest('GET', `tables/${code}/public/${await uidOf(page)}/pc/monarch`, aliceToken)).json ?? null;
  const monarchTokensOf = async (page) => Object.values((await rest('GET', `tables/${code}/public/${await uidOf(page)}/battlefield`, aliceToken)).json ?? {}).filter((card) => card?.n === 'The Monarch').length;
  const makeMonarch = async (page) => {
    await page.eval("(() => { const b = document.getElementById('battlefield'); const r = b.getBoundingClientRect(); b.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width - 30, clientY: r.y + 30 })); })()"); await sleep(300);
    if (!(await pressItem(page, 'Create token...'))) return 'no Create token';
    await waitFor(async () => ((await page.eval(`document.querySelectorAll('.token-tile').length`)) > 0) || null, 15000, 100).catch(() => {});
    await page.eval(`(() => { const f = document.querySelector('.picker-filter'); f.value = 'The Monarch'; f.dispatchEvent(new Event('input', { bubbles: true })); })()`); // (it is not among the common tokens: the search finds it, as a player would)
    await waitFor(async () => (await page.eval(`[...document.querySelectorAll('.token-tile')].some((tile) => tile.querySelector('strong')?.textContent === 'The Monarch')`)) || null, 10000, 100).catch(() => {});
    const clicked = await page.eval(`(() => { const t = [...document.querySelectorAll('.token-tile')].find((tile) => tile.querySelector('strong')?.textContent === 'The Monarch'); if (!t) return false; t.click(); return true; })()`);
    await sleep(300);
    const said = await page.eval(`document.querySelector('.picker-message')?.textContent ?? ''`);
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(200);
    return clicked ? said : 'no Monarch tile';
  };
  // (c) Bob marks himself the Monarch by hand, with no token: a right-click on his life's grip and the Monarch row
  await bob.eval("(() => { const g = document.getElementById('life-grip'); const r = g.getBoundingClientRect(); g.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + 6, clientY: r.y + r.height / 2 })); })()"); await sleep(300);
  const handMark = await bob.eval(`(() => { const b = document.querySelector('.counter-panel .cp-row[data-id="counter:monarch"] .cp-count'); if (!b) return false; b.click(); return true; })()`);
  await bob.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await bob.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  const bobMarked = await waitFor(async () => ((await monarchOf(bob)) === 1) || null, 15000, 250).catch(() => false);
  record('Bob marks himself the Monarch by hand (no token): it is stored', handMark && Boolean(bobMarked), JSON.stringify({ handMark, bob: await monarchOf(bob) }));
  // (a) and (b) Alice makes The Monarch token: she is the Monarch, and Bob loses it on his own page
  const aliceMade = await makeMonarch(alice);
  const swapped = await waitFor(async () => ((await monarchOf(alice)) === 1 && (await monarchOf(bob)) === null) || null, 20000, 250).catch(() => false);
  record("Alice makes The Monarch token: she becomes the Monarch, and Bob, marked by hand, loses it", Boolean(swapped) && (await monarchTokensOf(alice)) === 1, JSON.stringify({ aliceMade, alice: await monarchOf(alice), bob: await monarchOf(bob), tokens: await monarchTokensOf(alice) }));
  // (d) Bob asks for another: he is told it is out and asked; yes takes Alice's away and makes his, so he is the Monarch and she is not, with one token on the table
  const dialogsBefore = bob.dialogs.length;
  const bobSaid = await makeMonarch(bob);
  const taken = await waitFor(async () => ((await monarchOf(bob)) === 1 && (await monarchOf(alice)) === null && (await monarchTokensOf(alice)) === 0 && (await monarchTokensOf(bob)) === 1) || null, 20000, 250).catch(() => false);
  record('Bob asks for a second Monarch: he is told it is out and asked to move it; yes: Alice\'s goes, his is made, he is the Monarch and she is not, one token on the table', bobSaid === 'The Monarch is already out.' && bob.dialogs.slice(dialogsBefore).some((d) => /already out/.test(d) && /Alice's board/.test(d)) && Boolean(taken), JSON.stringify({ bobSaid, dialogs: bob.dialogs.slice(dialogsBefore), alice: await monarchOf(alice), bob: await monarchOf(bob), tokens: [await monarchTokensOf(alice), await monarchTokensOf(bob)] }));
  // ---- Day and night (Kevin, 2026-12-08), in Grid view: the Day/Night token lights both tables; Bob's page asks Bob about his own daybound card ----
  const CATHAR = 'Brutal Cathar // Moonrage Brute'; // (daybound, with a back face, in the real card list)
  const lightOn = (page) => page.eval("document.body.dataset.light ?? ''");
  const bobBoard = async () => Object.values((await rest('GET', `tables/${code}/public/${await uidOf(bob)}/battlefield`, aliceToken)).json ?? {});
  const tableMenu = (page) => page.eval("(() => { const b = document.getElementById('battlefield'); const r = b.getBoundingClientRect(); b.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width - 30, clientY: r.y + 30 })); })()").then(() => sleep(300));
  const escapeOn = async (page) => { await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(200); };
  // (a) Bob adds a daybound card (Add a card) and no token is out: his page asks "It becomes day", yes places the token, and both tables are lit by day
  let bobFrom = bob.dialogs.length;
  await tableMenu(bob);
  const adderOpen = await pressItem(bob, 'Add a card...');
  await waitFor(async () => (await bob.eval(`Boolean(document.querySelector('input[aria-label="Search every card by name"]'))`)) || null, 15000, 100).catch(() => {});
  await bob.eval(`(() => { const f = document.querySelector('input[aria-label="Search every card by name"]'); f.value = 'Brutal Cathar'; f.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await waitFor(async () => (await bob.eval(`Boolean(document.querySelector('button[aria-label="Add ${CATHAR}"]'))`)) || null, 15000, 100).catch(() => {});
  const catharAdded = await bob.eval(`(() => { const b = document.querySelector('button[aria-label="Add ${CATHAR}"]'); if (!b) return false; b.click(); return true; })()`);
  await sleep(500); await escapeOn(bob);
  const dayOut = await waitFor(async () => ((await bobBoard()).some((c) => c?.n === 'Day // Night' && c.bk === undefined) && (await lightOn(alice)) === 'day' && (await lightOn(bob)) === 'day') || null, 20000, 250).catch(() => false);
  record('Bob adds a daybound card with no token out: his page asks "It becomes day", yes places the Day/Night token, and both tables are lit by day', adderOpen && catharAdded && bob.dialogs.slice(bobFrom).some((d) => /It becomes day/.test(d)) && Boolean(dayOut), JSON.stringify({ adderOpen, catharAdded, dialogs: bob.dialogs.slice(bobFrom), alice: await lightOn(alice), bob: await lightOn(bob), board: (await bobBoard()).map((c) => c?.n) }));
  // (b) Alice asks for one too: it says where the one that is out is, and makes none
  await tableMenu(alice);
  await pressItem(alice, 'Create token...');
  await waitFor(async () => ((await alice.eval(`document.querySelectorAll('.token-tile').length`)) > 0) || null, 15000, 100).catch(() => {});
  await alice.eval(`(() => { const f = document.querySelector('.picker-filter'); f.value = 'Day'; f.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await waitFor(async () => (await alice.eval(`[...document.querySelectorAll('.token-tile')].some((t) => t.querySelector('strong')?.textContent === 'Day')`)) || null, 10000, 100).catch(() => {});
  await alice.eval(`[...document.querySelectorAll('.token-tile')].find((t) => t.querySelector('strong')?.textContent === 'Day')?.click()`); await sleep(400);
  const aliceTold = await alice.eval(`document.querySelector('.picker-message')?.textContent ?? ''`);
  await escapeOn(alice);
  const aliceDays = Object.values((await rest('GET', `tables/${code}/public/${await uidOf(alice)}/battlefield`, aliceToken)).json ?? {}).filter((c) => c?.n === 'Day // Night').length;
  record('Alice asks for a Day/Night token too: she is told it is already on Bob’s board, and none is made', aliceTold === 'Day and night is already on Bob’s board.' && aliceDays === 0, JSON.stringify({ aliceTold, aliceDays }));
  // (c) Bob flips the token: night on both tables; Alice sees its Night picture; Bob's page asks to turn his Cathar, and yes turns it
  bobFrom = bob.dialogs.length;
  await bob.eval(`(() => { const c = [...document.querySelectorAll('#battlefield > .card')].find((e) => (e.getAttribute('aria-label') ?? '').startsWith('Day // Night')); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 })); })()`); await sleep(300);
  const flipped = await pressItem(bob, 'Flip double-faced card');
  const nightOut = await waitFor(async () => { const board = await bobBoard(); return board.some((c) => c?.n === 'Day // Night' && c.bk === 1) && board.some((c) => c?.n === CATHAR && c.bk === 1) && (await lightOn(alice)) === 'night' && (await lightOn(bob)) === 'night' ? true : null; }, 20000, 250).catch(() => false);
  const aliceSeesNight = await waitFor(async () => (await alice.eval(`[...document.querySelectorAll('.opponent .card')].some((c) => (c.getAttribute('aria-label') ?? '').startsWith('Day // Night') && (c.querySelector('img')?.src ?? '').includes('/back/'))`)) || null, 15000, 250).catch(() => false);
  record("Bob flips the token: both tables are lit by night, Alice sees its Night picture, and Bob's page asks to turn his Brutal Cathar; yes turns it", flipped && Boolean(nightOut) && Boolean(aliceSeesNight) && bob.dialogs.slice(bobFrom).some((d) => /It is night/.test(d)) && !alice.dialogs.some((d) => /It is night/.test(d)), JSON.stringify({ flipped, dialogs: bob.dialogs.slice(bobFrom), alice: await lightOn(alice), bob: await lightOn(bob), board: (await bobBoard()).map((c) => [c?.n, c?.bk]) }));
  if (process.argv.includes('--screenshot')) { await sleep(1600); await alice.screenshot('scratch-grid-night.png'); }
  // (d) Bob refreshes: still night, lit at once, and nothing asked
  bobFrom = bob.dialogs.length;
  await bob.goto(`http://127.0.0.1:${PORT}/table/${code}`);
  const nightAgain = await waitFor(async () => ((await lightOn(bob)) === 'night') || null, 30000, 250).catch(() => false);
  await sleep(1500);
  record('Bob refreshes: his table is lit by night at once (no fade) and nothing is asked', Boolean(nightAgain) && (await bob.eval("document.body.classList.contains('light-instant')")) && bob.dialogs.length === bobFrom, JSON.stringify({ light: await lightOn(bob), dialogs: bob.dialogs.slice(bobFrom) }));
  // ---- Until end of turn on another player's card (Kevin, 2026-12-08), in Grid view: Bob right-clicks Alice's Grizzly Bears, "Until end of turn...", Both + 2; Alice's page puts it on her card.
  // Before rules batch 5 is published the database refuses it, and Bob is told so: the check says which of the two it saw. ----
  const aliceUid = await uidOf(alice);
  // (Add a card, not her hand: her hand is shuffled and once held no Grizzly Bears)
  await tableMenu(alice);
  const bearAdderOpen = await pressItem(alice, 'Add a card...');
  await waitFor(async () => (await alice.eval(`Boolean(document.querySelector('input[aria-label="Search every card by name"]'))`)) || null, 15000, 100).catch(() => {});
  await alice.eval(`(() => { const f = document.querySelector('input[aria-label="Search every card by name"]'); f.value = 'Grizzly Bears'; f.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await waitFor(async () => (await alice.eval(`Boolean(document.querySelector('button[aria-label="Add Grizzly Bears"]'))`)) || null, 15000, 100).catch(() => {});
  const playedBear = bearAdderOpen && (await alice.eval(`(() => { const b = document.querySelector('button[aria-label="Add Grizzly Bears"]'); if (!b) return false; b.click(); return true; })()`));
  await sleep(500); await escapeOn(alice);
  const bearUid = await waitFor(async () => (await alice.eval(`[...document.querySelectorAll('#battlefield > .card')].find((c) => (c.getAttribute('aria-label') ?? '').startsWith('Grizzly Bears'))?.dataset.uid ?? null`)), 15000, 100).catch(() => null);
  const theirBear = `.opponent .battlefield > .card[data-uid="${bearUid}"]`;
  await waitFor(async () => (await bob.eval(`Boolean(document.querySelector('${theirBear}'))`)) || null, 15000, 100).catch(() => {});
  await bob.eval(`(() => { const c = document.querySelector('${theirBear}'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 })); })()`); await sleep(300);
  // (every text Alice's status line shows from here: a message can be replaced before a poll reads it)
  await alice.eval("window.__said = []; new MutationObserver(() => window.__said.push(document.getElementById('status').textContent)).observe(document.getElementById('status'), { childList: true, characterData: true, subtree: true })");
  const eotItem = await pressItem(bob, 'Until end of turn...');
  const eotWindow = await bob.eval(`!document.getElementById('their-marks').hidden && document.getElementById('their-marks').querySelectorAll('.marks-eot-line:not([hidden])').length === 2`);
  await bob.eval(`document.getElementById('marks-amount-theirs').value = '2'`);
  await bob.eval(`document.querySelector('#their-marks button[aria-label="Both +"]').click()`);
  const bearEffect = async () => Object.values((await rest('GET', `tables/${code}/public/${aliceUid}/battlefield`, aliceToken)).json ?? {}).find((c) => c?.u === bearUid)?.eo ?? null;
  const hourglass = (page, selector) => page.eval(`Boolean(document.querySelector('${selector} .badge-eot'))`);
  let aliceSaid = '';
  const outcome = await waitFor(async () => {
    if (/database rules need updating/.test(await bob.eval(`document.getElementById('status').textContent`))) return 'unpublished';
    const said = (await alice.eval('window.__said')).find((text) => /Bob gave Grizzly Bears/.test(text));
    if (said) aliceSaid = said;
    const eo = await bearEffect();
    // (Alice's line comes once the database has taken her save, which can be just after another reader sees it: it is waited for too)
    return aliceSaid && eo?.p === 2 && eo?.t === 2 && (await hourglass(alice, `#battlefield > .card[data-uid="${bearUid}"]`)) && (await hourglass(bob, theirBear)) ? 'published' : null;
  }, 20000, 200).catch(() => null);
  if (process.argv.includes('--screenshot')) await bob.screenshot('scratch-eot-theirs.png');
  if (outcome === 'unpublished') {
    console.log('NOTE  rules batch 5 is not published yet: the next check is the "before the paste" one. Paste backend/database.rules.json and run this again.');
    record("(before the paste) Bob gives Alice's Grizzly Bears +2/+2 from its right-click: the window opens, the database refuses it, Bob is told the rules need updating, and nothing is stored", playedBear === true && eotItem && eotWindow && (await bearEffect()) === null, JSON.stringify({ playedBear, eotItem, eotWindow, bob: await bob.eval(`document.getElementById('status').textContent`) }));
  } else {
    const fxLeft = (await rest('GET', `tables/${code}/fx/${aliceUid}`, aliceToken)).json;
    record("Bob gives Alice's Grizzly Bears +2/+2 until end of turn from its right-click: Alice's page puts it on her card, says Bob did it, and deletes the entry; both see the hourglass", outcome === 'published' && playedBear === true && eotItem && eotWindow && /Bob gave Grizzly Bears \+2\/\+2 until end of turn/.test(aliceSaid) && fxLeft === null, JSON.stringify({ outcome, playedBear, eotItem, eotWindow, aliceSaid, statusLines: await alice.eval('window.__said'), fxLeft, eo: await bearEffect(), bob: await bob.eval(`document.getElementById('status').textContent`) }));
    await bob.eval(`document.querySelector('#their-marks button[aria-label="End the effect until end of turn"]').click()`);
    const ended = await waitFor(async () => ((await bearEffect()) === null && !(await hourglass(alice, `#battlefield > .card[data-uid="${bearUid}"]`)) && !(await hourglass(bob, theirBear))) || null, 20000, 200).catch(() => false);
    record('Bob presses End effect: the effect is gone from her card on both pages', Boolean(ended), JSON.stringify({ eo: await bearEffect(), alice: await alice.eval(`document.getElementById('status').textContent`) }));
  }
  await escapeOn(bob);
  // ---- Quick chat (Kevin, 2026-12-08), in Grid view: Bob holds B (the chat wheel, 2026-12-17), swipes toward GG and lets go. After the paste both pages show a bubble by
  // Bob's life and Alice's history says it; before it, the database refuses and Bob is told so. ----
  await bob.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 560, y: 380 }); await sleep(60);
  await bob.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'b', code: 'KeyB', text: 'b', windowsVirtualKeyCode: 66 }); await sleep(400);
  const chatWindow = await bob.eval(`(() => { const w = document.querySelector('.chat-wheel'); if (!w) return null; const r = w.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), presets: w.querySelectorAll('[data-chat]').length, page: w.querySelector('.wheel-hub-title').textContent, expanded: document.getElementById('quick-chat').getAttribute('aria-expanded') }; })()`);
  if (chatWindow) for (let n = 1; n <= 6; n++) { await bob.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: chatWindow.x - n * 15, y: chatWindow.y }); await sleep(25); } // (GG is the seventh slice of Chat #1, straight left)
  await sleep(200);
  if (process.argv.includes('--screenshot')) await bob.screenshot('scratch-chat-menu.png');
  await bob.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'b', code: 'KeyB', windowsVirtualKeyCode: 66 });
  const bobUid = await uidOf(bob);
  const bobChatLogged = async () => Object.values((await rest('GET', `tables/${code}/public/${bobUid}/log`, aliceToken)).json ?? {}).some((entry) => entry?.t === `said ${String.fromCharCode(0x201c)}GG${String.fromCharCode(0x201d)}`);
  const bubbleOf = (page) => page.eval(`(() => { const b = document.querySelector('.chat-bubble[data-uid="${bobUid}"]'); return b ? b.querySelector('.chat-who').textContent + ': ' + b.querySelector('.chat-text').textContent : null; })()`);
  let chatSeen = null;
  const chatOutcome = await waitFor(async () => {
    if (/database rules need updating/.test(await bob.eval(`document.getElementById('status').textContent`))) return 'unpublished';
    const seen = { alice: await bubbleOf(alice), bob: await bubbleOf(bob), history: await bobChatLogged() };
    chatSeen = seen;
    return seen.alice === 'Bob: GG' && seen.bob === 'You: GG' && seen.history ? 'published' : null;
  }, 20000, 150).catch(() => null);
  if (chatOutcome === 'unpublished') {
    console.log('NOTE  rules batch 5 is not published yet: the next check is the "before the paste" one.');
    if (process.argv.includes('--screenshot')) { await alice.eval(`import('/src/quick-chat.js').then((m) => m.chatBubble('look', document.querySelector('#players-panel .pp-row:not([data-uid="${aliceUid}"])') ?? document.querySelector('.opponent .opp-life-box'), { who: 'Bob', text: 'GG', color: 'teal' }))`); await sleep(400); await alice.screenshot('scratch-chat-bubble.png'); }
    record("(before the paste) Bob holds B: the chat wheel opens at his pointer with the eight of Chat #1; he swipes to GG and lets go, the database refuses it, and he is told the rules need updating", chatWindow?.presets === 8 && chatWindow.x === 560 && chatWindow.y === 380 && chatWindow.page === 'Chat #1' && chatWindow.expanded === 'true' && (await bob.eval(`!document.querySelector('.chat-wheel:not(.sending)')`)), JSON.stringify({ chatWindow, bob: await bob.eval(`document.getElementById('status').textContent`) }));
  } else {
    if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-chat-bubble.png');
    record("Bob holds B, swipes to GG and lets go: the wheel opened at his pointer, both pages show a bubble by Bob's life (\"You: GG\" on his), and Alice's history says Bob said “GG”", chatOutcome === 'published' && chatWindow?.presets === 8 && chatWindow.page === 'Chat #1' && chatWindow.x === 560 && chatWindow.y === 380, JSON.stringify({ chatOutcome, chatWindow, chatSeen }));
    // (2026-12-08) the chat showed twice: the bubble and the dice banner at the top. Now the banner stays away and a screen reader gets "Bob: GG" from a hidden line.
    const once = { banner: await alice.eval(`document.querySelector('.roll-banner.shown')?.textContent ?? null`), spoken: await alice.eval(`document.querySelector('.chat-spoken')?.textContent ?? null`) };
    record("Alice sees Bob's GG once, in the bubble: no banner at the top, and a screen reader is told \"Bob: GG\"", once.banner === null && once.spoken === 'Bob: GG', JSON.stringify(once));
    // (2026-12-08) a screen reader reads a live line only when its words change: the same chat again is emptied, then written on the next frame (the page's own speakChat, no write)
    const again = await alice.eval(`new Promise((done) => { const line = document.querySelector('.chat-spoken'); const seen = []; const watcher = new MutationObserver(() => seen.push(line.textContent)); watcher.observe(line, { childList: true, characterData: true, subtree: true }); import('/src/quick-chat.js').then((m) => { m.speakChat('Bob: GG'); setTimeout(() => { watcher.disconnect(); done({ seen, now: line.textContent }); }, 300); }); })`);
    record('the same chat a second time is spoken again: its line is emptied, then says "Bob: GG"', JSON.stringify(again?.seen) === JSON.stringify(['', 'Bob: GG']) && again.now === 'Bob: GG', JSON.stringify(again));
  }
  // ---- Priority (Kevin, 2026-12-08), in Grid view: Bob adds a card of his hand to the stack. Alice is asked under the top bar and a dot under Bob's floating stack says she is
  // waiting (both need only the stack, which the rules already allow). She presses Pass: after the paste her dot says she passed and Bob's Resolve is lit; before it, she is told
  // it was not sent. (The stack window's priority line said the same until log entry 602; the floating stack is the only stack now.) ----
  const stacked = await menuOn(bob, '#hand > .card', ['Add to the stack']);
  const priorityAsked = await waitFor(async () => (await alice.eval(`(() => { const a = document.getElementById('priority-ask'); return a && !a.hidden ? a.querySelector('.priority-words').textContent : null; })()`)), 15000, 150).catch(() => null);
  const bobDots = async () => bob.eval(`[...document.querySelectorAll('.stack-float .sf-dots:not([hidden]) .sf-dot')].map((d) => ({ state: d.dataset.state, label: d.title })).concat([{ ready: document.querySelector('.stack-float .sf-resolve')?.classList.contains('ready') ?? null }])`);
  const waiting = await waitFor(async () => { const d = await bobDots(); return (d.length === 2 && d[0].state === 'waiting') || null; }, 15000, 150).catch(() => false);
  if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-priority-ask.png');
  record("Bob adds a card to the stack: Alice is asked \"Bob put ... on the stack.\" with Pass and Respond, and Bob's page waits for her", stacked === true && /^Bob put .+ on the stack\.$/.test(priorityAsked ?? '') && Boolean(waiting) && (await alice.eval(`[...document.querySelectorAll('#priority-ask button')].map((b) => b.textContent).join()`)) === 'Pass,Respond', JSON.stringify({ stacked, priorityAsked, bobDots: await bobDots() }));
  // (2026-12-08) a card on the stack took its picture's own width, so with this check's tiny stand-in pictures it was 1 pixel wide (and with real ones, nothing until loaded);
  // since log entry 602 that is the floating card
  const stackCard = await waitFor(async () => alice.eval(`(() => { const r = document.querySelector('.stack-float:not([hidden]) .sf-card:not(.leaving) .sf-body')?.getBoundingClientRect(); return r && r.width > 0 ? { w: Math.round(r.width), h: Math.round(r.height) } : null; })()`), 8000, 100).catch(() => null);
  record('the card Bob put on the stack floats card-sized on Alice\'s page, whatever the size of its picture', Boolean(stackCard) && stackCard.w >= 100 && Math.abs(stackCard.h / stackCard.w - 340 / 244) < 0.03, JSON.stringify(stackCard));
  // (2026-12-18) the stack floating over the table (src/stack-float.js) in Grid view: Bob's card floats on Alice's page as 1, in Bob's colour, over the table
  const floating = await alice.eval(`(() => { const l = document.querySelector('.stack-float'); if (!l || l.hidden) return null; const c = l.querySelector('.sf-card:not(.leaving)'); const p = l.querySelector('.sf-pile').getBoundingClientRect(); const s = document.getElementById('seats-stage').getBoundingClientRect(); const bobDot = document.querySelector('.opponent .plate-dot'); return { num: c?.querySelector('.sf-num').textContent, color: c ? getComputedStyle(c.querySelector('.sf-num')).backgroundColor : null, bob: bobDot ? getComputedStyle(bobDot).backgroundColor : null, inside: p.left >= s.left && p.right <= s.right && p.top >= s.top && p.bottom <= s.bottom }; })()`);
  if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-stack-float-grid.png');
  record("Bob's card on the stack floats over Alice's table in Grid view, as 1 in Bob's colour", floating?.num === '1' && floating.inside && Boolean(floating.color) && floating.color === floating.bob, JSON.stringify(floating));
  // (2026-12-18) under Bob's floating stack, a dot for Alice says she is still to answer
  const dotsWaiting = await bobDots();
  record("under Bob's floating stack a dot says Alice is still to answer, and its Resolve is not lit yet", dotsWaiting.length === 2 && dotsWaiting[0].state === 'waiting' && /Alice/.test(dotsWaiting[0].label) && dotsWaiting[1].ready === false, JSON.stringify(dotsWaiting));
  // (2026-12-08) the dice banner and the priority bar shared the spot under the top bar: a banner shown while Alice is asked goes under the bar (the page's own banner)
  await alice.eval(`import('/src/dice.js').then((m) => m.announce('Bob rolled a 17 on a D20.'))`); await sleep(300);
  const apart = await alice.eval(`(() => { const a = document.getElementById('priority-ask').getBoundingClientRect(); const b = document.querySelector('.roll-banner.shown')?.getBoundingClientRect(); return b ? { askBottom: Math.round(a.bottom), bannerTop: Math.round(b.top), clear: b.top >= a.bottom } : null; })()`);
  if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-priority-roll.png');
  record('a dice banner while Alice is asked sits under the priority bar, not over its words', Boolean(apart?.clear), JSON.stringify(apart));
  await alice.eval(`[...document.querySelectorAll('#priority-ask button')].find((b) => b.textContent === 'Pass').click()`);
  const passOutcome = await waitFor(async () => {
    if (/database rules need updating/.test(await alice.eval(`document.getElementById('status').textContent`))) return 'unpublished';
    const d = await bobDots();
    return d.length === 2 && d[0].state === 'passed' && d[1].ready === true && (await alice.eval(`document.getElementById('priority-ask').hidden`)) ? 'published' : null;
  }, 20000, 150).catch(() => null);
  if (passOutcome === 'unpublished') {
    console.log('NOTE  rules batch 5 is not published yet: the next check is the "before the paste" one.');
    record('(before the paste) Alice presses Pass: the database refuses it, she is told so, and she is asked again', (await waitFor(async () => (await alice.eval(`!document.getElementById('priority-ask').hidden`)) || null, 5000, 100).catch(() => false)) === true, JSON.stringify({ alice: await alice.eval(`document.getElementById('status').textContent`) }));
  } else {
    if (process.argv.includes('--screenshot')) await bob.screenshot('scratch-priority-ready.png');
    record("Alice presses Pass: her ask goes, and Bob's page hears it", passOutcome === 'published', JSON.stringify({ passOutcome, bobDots: await bobDots() }));
    const dotsPassed = await bobDots();
    if (process.argv.includes('--screenshot')) await bob.screenshot('scratch-priority-float.png');
    record("...and under Bob's floating stack her dot says she passed, and its Resolve is lit", dotsPassed.length === 2 && dotsPassed[0].state === 'passed' && /Alice passed/.test(dotsPassed[0].label) && dotsPassed[1].ready === true, JSON.stringify(dotsPassed));
  }
  await bob.eval(`document.querySelector('.stack-float .sf-more')?.click()`); await sleep(150); // (Clear in the more menu of Bob's floating stack)
  await bob.eval(`[...document.querySelectorAll('[role="menuitem"]')].find((b) => b.textContent.trim() === 'Clear')?.click()`);
  await waitFor(async () => (await alice.eval(`document.getElementById('priority-ask').hidden`)) || null, 15000, 150).catch(() => {});
  // ---- An arrow at a player in Grid view ends at their Players row (2026-12-08): their life box there is out of sight (kept for screen readers), and arrows pointed under the
  // side rail before. Needs only the arrows, which the published rules already allow. ----
  const catharSel = `#battlefield > .card[aria-label*="Cathar"], #battlefield > .card[aria-label*="Moonrage"]`;
  await bob.eval(`(() => { const c = document.querySelector('${catharSel}'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 })); })()`); await sleep(300);
  const aimItem = await pressItem(bob, 'Choose Target');
  const aliceRow = await bob.eval(`(() => { const r = document.querySelector('#players-panel .pp-row[data-uid="${aliceUid}"]').getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  await mouse(bob, 'mouseMoved', aliceRow.x, aliceRow.y); await sleep(150); await mouse(bob, 'mousePressed', aliceRow.x, aliceRow.y); await mouse(bob, 'mouseReleased', aliceRow.x, aliceRow.y);
  const arrowEnd = await waitFor(async () => (await bob.eval(`(() => { const g = [...document.querySelectorAll('.target-arrow:not(.target-draft)')].find((e) => e.dataset.owner === '${bobUid}'); const d = g?.querySelector('.target-arrow-line')?.getAttribute('d'); if (!d) return null; const n = d.trim().split(/[ ,]+/).map(Number).filter(Number.isFinite); return { x: n.at(-2), y: n.at(-1) }; })()`)), 15000, 150).catch(() => null);
  const atRow = Boolean(arrowEnd) && arrowEnd.x >= aliceRow.left - 2 && arrowEnd.x <= aliceRow.right + 2 && arrowEnd.y >= aliceRow.top - 2 && arrowEnd.y <= aliceRow.bottom + 2;
  if (process.argv.includes('--screenshot')) await bob.screenshot('scratch-arrow-row.png');
  record("Bob aims Choose Target from his Cathar at Alice in Grid view: on his page the arrow ends at her Players row (her life box there is out of sight)", aimItem && atRow, JSON.stringify({ aimItem, arrowEnd, aliceRow }));
  await sleep(600); // (the click that ends an aim has its leftover events, a right click among them, swallowed for 500 ms: src/target-arrows.js)
  await tableMenu(bob);
  const clearItem = await pressItem(bob, 'Clear my arrows');
  const arrowsGone = await waitFor(async () => ((await bob.eval(`document.querySelectorAll('.target-arrow:not(.target-draft)').length`)) === 0 && (await alice.eval(`document.querySelectorAll('.target-arrow:not(.target-draft)').length`)) === 0) || null, 10000, 150).catch(() => false);
  record('Bob picks Clear my arrows: the arrow goes from both pages', clearItem && Boolean(arrowsGone), JSON.stringify({ clearItem, arrowsGone }));
  // ---- Combat lanes (Kevin, 2026-12-08: "Do combat lanes, curious how that would look."), in Grid view: Alice points at her Grizzly Bears and presses A; with one opponent it
  // attacks Bob. After the paste both pages draw a lane from the Bears to Bob with "Attacked by 2 power", Bob blocks with his Cathar, End combat clears it, and a new attack is
  // cleared when the turn passes; before it, the database refuses and Alice is told so. ----
  const atkOf = async () => (await rest('GET', `tables/${code}/public/${aliceUid}/atk`, aliceToken)).json;
  const laneOn = (page) => page.eval(`(() => { const g = document.querySelector('.combat-lane[data-owner="${aliceUid}"][data-target="${bobUid}"]'); return Boolean(g && !g.classList.contains('lane-gone') && g.querySelector('.combat-lane-body').getAttribute('d')); })()`);
  const tagOn = (page) => page.eval(`document.querySelector('.attack-tag[data-target="${bobUid}"]:not([hidden])')?.getAttribute('aria-label') ?? null`); // (the badge's words for screen readers; design F, 2026-12-19)
  const badgeOn = (page) => page.eval(`document.querySelector('.attack-tag[data-target="${bobUid}"]:not([hidden]) .attack-tag-n')?.textContent ?? null`); // (what it shows: a minus and the power)
  const bearOn = { alice: `#battlefield > .card[data-uid="${bearUid}"]`, bob: theirBear };
  const attackingOn = (page, selector) => page.eval(`Boolean(document.querySelector('${selector}')?.classList.contains('attacking'))`);
  const pressA = async () => {
    const at = await alice.eval(`(() => { const r = document.querySelector('${bearOn.alice}').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    await mouse(alice, 'mouseMoved', at.x, at.y); await sleep(150);
    await alice.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'a', code: 'KeyA', text: 'a', windowsVirtualKeyCode: 65 }); await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65 });
  };
  await pressA();
  let attackSeen = null;
  const attackOutcome = await waitFor(async () => {
    if (/database rules need updating/.test(await alice.eval(`document.getElementById('status').textContent`))) return 'unpublished';
    const seen = { stored: (await atkOf())?.a?.[bearUid] ?? null, lanes: [await laneOn(alice), await laneOn(bob)], tags: [await tagOn(alice), await tagOn(bob)], rings: [await attackingOn(alice, bearOn.alice), await attackingOn(bob, bearOn.bob)] };
    attackSeen = seen;
    seen.tagOverRow = await alice.eval(`(() => { const t = document.querySelector('.attack-tag[data-target="${bobUid}"]')?.getBoundingClientRect(); const row = document.querySelector('#players-panel .pp-row[data-uid="${bobUid}"]')?.getBoundingClientRect(); return Boolean(t && row && t.left + t.width / 2 > row.left && t.left + t.width / 2 < row.right); })()`); // (in Grid view Bob's life box is out of sight: the lane goes to his Players row)
    return seen.stored === bobUid && seen.lanes.every(Boolean) && seen.tags.every((t) => t === 'Attacked by 2 power') && seen.rings.every(Boolean) && seen.tagOverRow ? 'published' : null;
  }, 20000, 150).catch(() => null);
  if (attackOutcome === 'unpublished') {
    console.log('NOTE  rules batch 5 is not published yet: the next check is the "before the paste" one.');
    record('(before the paste) Alice points at her Grizzly Bears and presses A: the database refuses it, she is told the rules need updating, and nothing is stored or drawn', (await atkOf()) === null && !(await laneOn(alice)) && !(await laneOn(bob)), JSON.stringify({ alice: await alice.eval(`document.getElementById('status').textContent`) }));
    if (process.argv.includes('--screenshot')) { // (the look only: a lane drawn on Alice's page by the page's own module, since a real one needs the paste)
      await alice.eval(`import('/src/combat-lanes.js').then((m) => m.mountCombatLanes({ lanes: () => [{ owner: '${aliceUid}', target: { owner: '${bobUid}' }, text: '${bobUid}', cards: ['${bearUid}'] }], cardEl: (o, u) => document.querySelector(o === '${aliceUid}' ? '#battlefield > .card[data-uid="' + u + '"]' : '.opponent .battlefield > .card[data-uid="' + u + '"]'), playerEl: () => document.querySelector('#players-panel .pp-row[data-uid="${bobUid}"]'), colorOf: () => getComputedStyle(document.body).getPropertyValue('--accent'), powerOf: () => 2, blocks: () => [] }).sync())`);
      await sleep(600); await alice.screenshot('scratch-combat-look.png');
    }
  } else {
    if (process.argv.includes('--screenshot')) { await sleep(500); await bob.screenshot('scratch-combat-bob.png'); await alice.screenshot('scratch-combat-alice.png'); }
    // (the Bears came in this turn and show SICK: Alice is reminded, and nothing stops the attack, 2026-12-08)
    const reminded = await waitFor(async () => (await alice.eval(`document.getElementById('status').textContent`)) === 'Grizzly Bears attacks Bob. Tapped. It is summoning sick.' || null, 10000, 150).catch(() => false);
    record('Alice points at her Grizzly Bears and presses A: it attacks Bob; both pages draw the lane, ring the Bears and say "Attacked by 2 power"; she is told it tapped, and reminded it is summoning sick', attackOutcome === 'published' && Boolean(reminded), JSON.stringify({ attackOutcome, attackSeen, alice: await alice.eval(`document.getElementById('status').textContent`) }));
    record('...and the badge at Bob shows crossed swords and "\u22122" on both pages (design F, 2026-12-19)', (await badgeOn(alice)) === '\u22122' && (await badgeOn(bob)) === '\u22122' && (await alice.eval(`Boolean(document.querySelector('.attack-tag svg'))`)), JSON.stringify([await badgeOn(alice), await badgeOn(bob)]));
    // Bob blocks: Block Target from his Cathar at Alice's Bears gives his Cathar a dashed ring on both pages
    const catharUid = await bob.eval(`document.querySelector('${catharSel}')?.dataset.uid ?? null`);
    await bob.eval(`(() => { const c = document.querySelector('${catharSel}'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 })); })()`); await sleep(300);
    const blockItem = await pressItem(bob, 'Block Target');
    const bearAt = await bob.eval(`(() => { const r = document.querySelector('${bearOn.bob}').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    await mouse(bob, 'mouseMoved', bearAt.x, bearAt.y); await sleep(150); await mouse(bob, 'mousePressed', bearAt.x, bearAt.y); await mouse(bob, 'mouseReleased', bearAt.x, bearAt.y);
    const blocked = await waitFor(async () => ((await bob.eval(`Boolean(document.querySelector('#battlefield > .card[data-uid="${catharUid}"].blocking'))`)) && (await alice.eval(`Boolean(document.querySelector('.opponent .battlefield > .card[data-uid="${catharUid}"].blocking'))`))) || null, 15000, 150).catch(() => false);
    // (2026-12-08) a blocked attacker deals nothing to the player: with the only attacker blocked, both pages say so instead of "Attacked by 2 power"
    const allBlocked = await waitFor(async () => ((await tagOn(alice)) === 'Attacked, all blocked' && (await tagOn(bob)) === 'Attacked, all blocked') || null, 10000, 150).catch(() => false);
    if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-combat-block.png');
    record("Bob blocks with Block Target from his Cathar at Alice's Bears: his Cathar has the blocker's ring on both pages, and both say \"Attacked, all blocked\"", blockItem && Boolean(catharUid) && Boolean(blocked) && Boolean(allBlocked), JSON.stringify({ blockItem, catharUid, blocked }));
    // Alice ends combat from the table's right-click: the lane, ring and words go on both pages, and the entry is deleted
    await tableMenu(alice);
    const endItem = await pressItem(alice, 'End combat');
    const ended = await waitFor(async () => ((await atkOf()) === null && !(await laneOn(alice)) && !(await laneOn(bob)) && (await tagOn(bob)) === null && !(await attackingOn(bob, bearOn.bob)) && !(await bob.eval(`Boolean(document.querySelector('.card.blocking'))`))) || null, 15000, 150).catch(() => false);
    record('Alice picks End combat: the lane, the rings and the words go on both pages, and nothing is stored', endItem && Boolean(ended), JSON.stringify({ endItem, stored: await atkOf(), lanes: [await laneOn(alice), await laneOn(bob)] }));
    // ---- Damage (2026-12-18, shared/damage.mjs): Alice marks 2 on her Bears from its menu; Bob sees the toughness left and the tag, and the pointer on it springs its marks out
    // beside it (src/marks-pop.js). Both stop drawing it once the turn passes, below. ----
    await alice.eval(`(() => { const c = document.querySelector('${bearOn.alice}'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 })); })()`); await sleep(300);
    const damageItem = await pressItem(alice, 'Mark damage...');
    await sleep(300);
    await alice.eval("document.querySelector('.number-box input').select()"); await alice.send('Input.insertText', { text: '2' });
    await alice.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: String.fromCharCode(13) }); await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    const hurtOn = (page, selector) => page.eval(`(() => { const c = document.querySelector('${selector}'); return c ? { pt: c.querySelector('.ptbox')?.textContent ?? null, tag: c.querySelector('.chip-dmg')?.textContent ?? null } : null; })()`);
    const bobSees = await waitFor(async () => { const seen = await hurtOn(bob, bearOn.bob); return seen?.tag === '2 damage' ? seen : null; }, 15000, 150).catch(() => null);
    const storedDamage = Object.keys((await rest('GET', `tables/${code}/public/${aliceUid}/battlefield`, aliceToken)).json ? Object.values((await rest('GET', `tables/${code}/public/${aliceUid}/battlefield`, aliceToken)).json).find((c) => c?.u === bearUid)?.ct ?? {} : {});
    record("Alice marks 2 damage on her Bears from its menu: Bob's page shows 2/0 and the \"2 damage\" tag, stored as one counter named for this turn", damageItem && bobSees?.pt === '2/0' && storedDamage.length === 1 && /^dmg[0-9]+$/.test(storedDamage[0]), JSON.stringify({ damageItem, bobSees, storedDamage }));
    const theirAt = await bob.eval(`(() => { const r = document.querySelector('${bearOn.bob}').getBoundingClientRect(); return { x: r.x + r.width * 0.75, y: r.y + r.height * 0.8 }; })()`); // (off the middle, where his Block arrow ends)
    const glide = (x, y) => bob.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 }); // (no button held: mouse() moves with the left one down, a drag, and the tags stay away during a drag)
    await glide(theirAt.x + 200, theirAt.y - 200); await sleep(200); await glide(theirAt.x, theirAt.y); await sleep(700);
    const bobPop = await bob.eval(`[...document.querySelectorAll('.marks-pop:not(.out) .pop-tag')].map((t) => t.textContent)`);
    const under = await bob.eval(`(() => { const e = document.elementFromPoint(${theirAt.x}, ${theirAt.y}); return e ? (e.closest('.card')?.getAttribute('aria-label') ?? e.className?.baseVal ?? e.className) : null; })()`);
    if (process.argv.includes('--screenshot')) await bob.screenshot('scratch-pop-theirs.png');
    record("Bob's pointer on Alice's Bears springs its marks out beside it", bobPop.includes('2 damage') && bobPop.includes('2/0'), JSON.stringify({ bobPop, under }));
    await glide(20, 300); await sleep(200);
    // An attack is over when the turn passes: Alice attacks again and passes; her page deletes it and both stop drawing it
    await pressA(); // (Bob's Block arrow stays: it is his)
    const again = await waitFor(async () => ((await atkOf())?.a?.[bearUid] === bobUid && (await laneOn(bob))) || null, 15000, 150).catch(() => false);
    const passLabel = async () => (await alice.eval(`(document.querySelector('#pass-turn .act-label') ?? document.getElementById('pass-turn')).textContent`)).trim();
    if ((await passLabel()) !== 'Next turn') await click(alice, 'pass-turn');
    await click(alice, 'pass-turn');
    const cleared = await waitFor(async () => ((await atkOf()) === null && !(await laneOn(alice)) && !(await laneOn(bob))) || null, 20000, 150).catch(() => false);
    record('Alice attacks again and passes the turn: her page deletes the attack, and neither page draws it', Boolean(again) && Boolean(cleared), JSON.stringify({ again, cleared, stored: await atkOf(), label: await passLabel() }));
    const healed = await waitFor(async () => { const mine = await hurtOn(alice, bearOn.alice); const theirs = await hurtOn(bob, bearOn.bob); return mine && theirs && !mine.tag && !theirs.tag && mine.pt === '2/2' && theirs.pt === '2/2' ? true : null; }, 15000, 150).catch(() => false);
    record('the turn passes: the damage is gone from the Bears on both pages (2/2)', Boolean(healed), JSON.stringify({ alice: await hurtOn(alice, bearOn.alice), bob: await hurtOn(bob, bearOn.bob) }));
  }
  // ---- Bob asks to see Alice's library; she allows it (the test browser says yes to every confirm box); Bob sees her cards, the top first ----
  await bob.eval("document.querySelector('.opponent .opp-pile').click()");
  const shown = await waitFor(async () => (await bob.eval("document.querySelectorAll('.peek-window .peek-card').length")) || null, 20000, 250).catch(() => 0);
  const aliceLibrary = await alice.eval("Number(document.querySelector('#pile-library')?.dataset.count ?? -1)");
  const asked = alice.dialogs.some((d) => /asks to see your library/.test(d));
  if (process.argv.includes('--screenshot')) await bob.screenshot('scratch-peek.png');
  record("Bob asks to see Alice's library: she is asked, and once she allows it Bob sees all her library's cards", asked && shown > 0 && shown === aliceLibrary, JSON.stringify({ asked, shown, aliceLibrary, dialogs: alice.dialogs, bob: await bob.eval("document.getElementById('status').textContent"), alice: await alice.eval("document.getElementById('status').textContent"), piles: await bob.eval("document.querySelectorAll('.opponent .opp-pile').length") }));
  await bob.eval("document.querySelector('.peek-close')?.click()");
  const closed = await waitFor(async () => (await bob.eval("!document.querySelector('.peek-window')")) || null, 5000, 200).catch(() => false);
  // (closing sends the delete without waiting for it: the check waits for the database, as a slow round trip once left it there for a moment)
  let stored = null;
  const removed = await waitFor(async () => { stored = await rest('GET', `tables/${code}/shown/${(await authOf(bob)).uid}`, (await authOf(bob)).token); return stored.json === null || null; }, 10000, 250).catch(() => false);
  record('Bob closes it, and what was shown to him is removed from the database', Boolean(closed) && Boolean(removed), JSON.stringify(stored).slice(0, 300));
  record('no page errors', ![alice, bob].some((b) => b.logs.some((l) => /^exception:/.test(l))), [alice, bob].flatMap((b) => b.logs).filter((l) => /^exception:/.test(l)).join(' | ').slice(0, 300));
  newAccounts += [alice, bob].reduce((n, page) => n + page.events.filter((e) => e.method === 'Network.requestWillBeSent' && /accounts:signUp/.test(e.params?.request?.url ?? '')).length, 0);
  if (!KEEP) accounts.push(...(await accountsOf(alice)), ...(await accountsOf(bob)));
  await closeAllBrowsers();
} catch (error) {
  record('the check script itself ran without an error', false, error.message); exitCode = 1;
} finally {
  for (const { code, alice } of made) { try { await rest('DELETE', `tables/${code}`, alice.token); await rest('DELETE', `hosts/${alice.uid}`, alice.token); } catch {} }
  for (const account of accounts) if (account?.token) await deleteAccount(account.token);
  await closeAllBrowsers().catch(() => {});
  if (server) await server.close();
}
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed.`);
if (failed.length) { console.log('FAILED:', failed.map((r) => r.name).join('; ')); exitCode = 1; }
console.log(`New Firebase accounts made this run: ${newAccounts}${KEEP ? ' (kept profiles: 0 once they exist)' : ' (--fresh)'}`);
process.exit(exitCode);
