// The Shared view (Kevin, 2026-11-25; shared/plane.mjs), with two real browsers against the REAL project: the host picks Shared in the lobby; both players' battlefields are on
// one plane with a home each; a card Alice plays shows in her home on Bob's page; Bob drags Alice's card into the commons and Alice's page shows it there; Alice drags it back; the
// camera zooms and a drop still lands on the right cell. Needs the rules with meta/view 'shared' and tables/{code}/plane pasted. Short on purpose: one check per thing a player does.
// Run: node --env-file=.env scripts/check-shared-live.mjs [--screenshot]. Makes one throwaway table, deletes it and every account it made.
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
const savedDeck = (name, commander) => ({ version: 1, name, savedAt: new Date().toISOString(), skipped: 0, text: '', commander: [uuid(100)], cards: [{ i: uuid(100), n: commander, qty: 1, section: 'commander' }, { i: uuid(1), n: 'Grizzly Bears', qty: 15, section: 'main' }, { i: uuid(2), n: 'Bonesplitter', qty: 15, section: 'main' }, { i: uuid(3), n: 'Llanowar Elves', qty: 2, section: 'sideboard' }] }); // (2 in the sideboard, for the Sideboard button)
let idNumber = 0;
const library = (name, commander) => addDeck(emptyLibrary(), savedDeck(name, commander), { format: 'commander', bracket: 2, newId: () => `d${String(++idNumber).padStart(10, '0')}` }).library;

let server = null; let exitCode = 0;
const made = []; const accounts = [];
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const alice = await openBrowser('shared-alice', { width: 1366, height: 768, keep: KEEP && 'shared-alice' });
  const INTRO = process.argv.includes('--intro'); // (--intro: Bob sees the start of the match with motion on, and the check looks at what moved)
  const bob = await openBrowser('shared-bob', { width: 1366, height: 768, keep: KEEP && 'shared-bob', opening: INTRO });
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
  // Sleeves and playmats in the Shared view (2026-12-08): Alice picks both in the lobby, given to the page's own file box as in check-lobby-deck-live.mjs
  await alice.send('Page.setInterceptFileChooserDialog', { enabled: true });
  const pickPicture = (page, buttonId, boxId, width, height, color) => page.eval(`(async () => {
    document.getElementById('${buttonId}')?.click();
    const canvas = Object.assign(document.createElement('canvas'), { width: ${width}, height: ${height} }); const c = canvas.getContext('2d');
    c.fillStyle = '${color}'; c.fillRect(0, 0, ${width}, ${height}); c.fillStyle = '#ffffff'; c.fillRect(${width} * 0.3, ${height} * 0.3, ${width} * 0.4, ${height} * 0.4);
    const blob = await new Promise((done) => canvas.toBlob(done, 'image/png'));
    const box = document.getElementById('${boxId}'); const files = new DataTransfer(); files.items.add(new File([blob], 'picked.png', { type: 'image/png' })); box.files = files.files;
    box.dispatchEvent(new Event('change', { bubbles: true })); return blob.size; })()`);
  const aliceLook = async () => (await rest('GET', `tables/${code}/look/${aliceAuth.uid}`, aliceAuth.token)).json;
  await pickPicture(alice, 'pick-sleeve', 'look-file', 600, 840, '#b3261e');
  await waitFor(async () => ((await aliceLook())?.sl ? true : null), 15000, 250).catch(() => null);
  await pickPicture(alice, 'pick-mat', 'look-file', 1920, 1080, '#1d4e89');
  const lookReady = await waitFor(async () => { const look = await aliceLook(); return look?.sl && look?.mat ? true : null; }, 15000, 250).catch(() => false);
  await alice.eval(`document.querySelector('#view-switch button[data-view="shared"]').click()`);
  const seen = await waitFor(async () => (await bob.eval(`document.querySelector('#view-switch button[data-view="shared"]').getAttribute('aria-pressed')`)) === 'true' || null, 15000, 250).catch(() => false);
  record('the host picks Shared in the lobby and Bob sees it', Boolean(seen));
  await waitFor(async () => (await alice.eval(`!document.getElementById('start').disabled`)) || null, 20000, 250);
  await alice.eval(`document.querySelector('#first-switch button[data-first="1"]').click()`); await sleep(400); // (Alice goes first)
  await click(alice, 'start');
  for (const page of [alice, bob]) await waitFor(async () => ((await page.eval(`document.querySelectorAll('#hand .card').length`)) === 7) || null, 40000, 300);
  if (INTRO) {
    await waitFor(async () => (await bob.eval(`document.querySelector('.opening') ? !document.querySelector('.opening').hidden : false`)) || null, 20000, 200);
    const glide = await bob.eval('window.__glide');
    const low = Math.min(...glide.scales); const last = glide.scales.at(-1);
    record('the match starts with the table zooming in, and the page round it stays still', low < last * 0.6 && glide.page.every((t) => t === 'none'), JSON.stringify({ low, last, frames: glide.scales.length, moved: glide.page.filter((t) => t !== 'none').length }));
    await sleep(2500); await bob.eval(`document.querySelector('.opening-keep').click()`); // (Keep hand, once the cards have come out)
    await waitFor(async () => (await bob.eval(`!document.querySelector('.opening') || document.querySelector('.opening').hidden`)) || null, 10000, 200);
    await sleep(1500);
    await bob.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); // (the rest of the check expects no motion)
    await bob.eval(`document.querySelector('.plane-button[title="See the whole table"]')?.click()`); await sleep(300); // (the view as it is without the intro)
    if (process.argv.includes('--screenshot')) { await bob.screenshot('scratch-shared-after-keep.png'); console.log(await bob.eval(`JSON.stringify({ opening: document.querySelector('.opening')?.hidden, body: document.body.className, top: document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.className, transform: document.getElementById('seats-stage').getAnimations().length + '/' + document.getElementById('my-board').getAnimations().length })`)); }
  }
  await sleep(800);
  const plane = await alice.eval(`({ view: document.body.dataset.view, homes: document.querySelectorAll('#battlefield .plane-home:not(.empty)').length, commons: Boolean(document.querySelector('#battlefield .plane-commons')), camera: !document.getElementById('plane-controls').hidden, others: document.querySelectorAll('#opponent-list .opponent.offstage').length })`);
  record('the match opens in the Shared view: one plane with a home for each player, the commons and the camera', plane.view === 'shared' && plane.homes === SEATS && plane.commons && plane.camera, JSON.stringify(plane));
  const cameras = await Promise.all([alice, bob].map((page) => page.eval(`(() => { const v = document.getElementById('my-board'); const p = document.getElementById('battlefield'); return { zoom: document.querySelector('.plane-zoom')?.textContent ?? '', view: [v.clientWidth, v.clientHeight], plane: [p.offsetWidth, p.offsetHeight] }; })()`)));
  record('the camera shows the table on both pages (a zoom is set)', cameras.every((c) => /%$/.test(c.zoom)), JSON.stringify(cameras));
  // every command slot on the plane is the size of a card, yours as well as the other player's (List 9: yours were a dot wider, their gold frame was a border round the card)
  const slotSizes = await alice.eval(`(() => { const size = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10]; }; return { mine: [...document.querySelectorAll('.plane-piles.mine .cmd-slot .slot-cards')].map(size), theirs: [...document.querySelectorAll('.plane-piles:not(.mine) .opp-command > :is(.card, .opp-cmd-ghost)')].map(size) }; })()`);
  const sizesMatch = slotSizes.mine.length === 2 && slotSizes.theirs.length === 2 * (SEATS - 1) && // (two places for each other player: with --seats=4 there are six)
     [...slotSizes.mine, ...slotSizes.theirs].every(([w, h]) => Math.abs(w - slotSizes.theirs[0][0]) <= 0.5 && Math.abs(h - slotSizes.theirs[0][1]) <= 0.5);
  record('every command slot on the table is the same size, yours and theirs, full or empty', sizesMatch, JSON.stringify(slotSizes));

  // Alice plays a card from her hand (the menu's Play): Bob sees it in Alice's layer, inside Alice's home
  const play = async (page) => { await page.eval(`(() => { const c = document.querySelector('#hand > .card'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: Math.min(r.y + 20, innerHeight - 20) })); })()`); await sleep(200); await page.eval(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === 'Play')?.click()`); await sleep(500); };
  await play(alice);
  const aliceCard = await alice.eval(`document.querySelector('#battlefield > .card')?.dataset.uid ?? null`);
  const onBob = await waitFor(async () => (await bob.eval(`(() => { const layer = document.querySelector('#battlefield .plane-layer'); const card = layer?.querySelector(':scope > .card[data-uid="${aliceCard}"]'); return card ? { col: Number(card.dataset.col), row: Number(card.dataset.row) } : null; })()`)) || null, 15000, 250).catch(() => null);
  const aliceHome = await bob.eval(`(() => { const home = document.querySelector('#battlefield .plane-home[data-name="Alice"]'); return home ? { col: Number(home.style.gridColumnStart || home.style.gridColumn.split('/')[0]) - 1, row: Number(home.style.gridRowStart || home.style.gridRow.split('/')[0]) - 1 } : null; })()`);
  record("the card Alice plays shows on Bob's plane, in Alice's home", Boolean(onBob) && Boolean(aliceHome) && onBob.col >= aliceHome.col && onBob.col < aliceHome.col + 112 && onBob.row >= aliceHome.row && onBob.row < aliceHome.row + 50, JSON.stringify({ aliceCard, onBob, aliceHome }));
  if (process.argv.includes('--screenshot')) await bob.screenshot('scratch-shared-bob.png');
  // Sleeves and playmats on the Shared view: on Bob's page Alice's home has her playmat and her hand's backs her sleeve; the table round the homes has no playmat
  // (there the whole table is a player's board, so a playmat on it would cover everyone's); on her own page her home has it too.
  const lookKind = (page, selector) => page.eval(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return 'missing'; const v = getComputedStyle(e).backgroundImage; return v.includes('data:image/webp') ? 'picked' : v.includes('backs.scryfall.io') ? 'usual back' : 'none'; })()`);
  const planeLooks = async () => ({
    herHome: await lookKind(bob, `#battlefield .plane-home[data-owner="${aliceAuth.uid}"]`), herBacks: await lookKind(bob, `#battlefield .plane-home[data-owner="${aliceAuth.uid}"] .plane-back`),
    table: await lookKind(bob, '#battlefield'), bobHome: await lookKind(bob, '#battlefield .plane-home.mine'), bobPile: await lookKind(bob, '.plane-piles.mine .stack-face.back'),
    ownHome: await lookKind(alice, '#battlefield .plane-home.mine'), ownPile: await lookKind(alice, '.plane-piles.mine .stack-face.back'),
  });
  const looksSeen = await waitFor(async () => { const seen = await planeLooks(); return seen.herHome === 'picked' && seen.herBacks === 'picked' ? seen : null; }, 15000, 250).catch(() => null) ?? await planeLooks();
  record("in the Shared view Bob sees Alice's playmat on her home and her sleeve on her hand; the table round the homes and Bob's own home and pile have none of it; Alice sees both on her own", lookReady && looksSeen.herHome === 'picked' && looksSeen.herBacks === 'picked' && looksSeen.table === 'none' && looksSeen.bobHome === 'none' && looksSeen.bobPile === 'usual back' && looksSeen.ownHome === 'picked' && looksSeen.ownPile === 'picked', JSON.stringify({ lookReady, ...looksSeen }));
  // (log entry 496) Settings' Playmat opacity on Alice's page: at 100 the table's color over her playmat is fully see-through, so the picture shows at full brightness
  const tint = () => alice.eval(`(() => { const e = document.querySelector('#battlefield .plane-home.mine'); return e ? getComputedStyle(e).backgroundImage.split('url(')[0].slice(0, 160) : null; })()`);
  const tintBefore = await tint();
  const slid = await alice.eval(`(() => { const s = document.getElementById('mat-opacity'); if (!s) return false; s.value = '100'; s.dispatchEvent(new Event('input', { bubbles: true })); return localStorage.getItem('overloaded.matOpacity'); })()`);
  await sleep(150);
  const tintAfter = await tint();
  record("Settings' Playmat opacity at 100% clears the tint over Alice's own playmat (only on her page)", slid === '100' && tintBefore !== tintAfter && ['transparent', ' 0)', '/ 0)'].some((word) => (tintAfter ?? '').includes(word)), JSON.stringify({ slid, tintBefore, tintAfter }));
  if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-mat-opacity.png');
  if (process.argv.includes('--screenshot')) { await alice.eval(`document.getElementById('settings-button').click()`); await sleep(300); await alice.eval(`document.getElementById('tab-look')?.click()`); await sleep(200); await alice.eval(`document.getElementById('mat-opacity')?.scrollIntoView({ block: 'center' })`); await sleep(200); await alice.screenshot('scratch-mat-setting.png'); await alice.eval(`document.getElementById('settings-button').click()`); await sleep(200); }
  { // (2026-12-17, log entry 573) the Large chat wheel switch is a row Settings shows (the Key hints row, first left in the hidden pile the rows are taken from, went with the
    // tables' Keys box in log entry 602)
    await alice.eval(`document.getElementById('settings-button').click()`); await sleep(300); await alice.eval(`document.getElementById('tab-look')?.click()`); await sleep(200);
    const rows = await alice.eval(`['chat-wheel-large'].map((id) => { const box = document.getElementById(id); const r = box?.getBoundingClientRect(); return [box?.closest('#page-look .set-list .set-row')?.querySelector('.set-name')?.textContent ?? null, Boolean(r && r.width > 0)]; })`);
    if (process.argv.includes('--screenshot')) { await alice.eval(`document.getElementById('chat-wheel-large')?.scrollIntoView({ block: 'center' })`); await sleep(200); await alice.screenshot('scratch-look-rows.png'); }
    await alice.eval(`document.getElementById('settings-close').click()`); await sleep(200);
    record("Settings, Look & sound on the table shows a Large chat wheel row (and no Key hints row)", JSON.stringify(rows) === '[["Large chat wheel",true]]' && !(await alice.eval(`Boolean(document.getElementById('key-hints-on'))`)), JSON.stringify(rows));
  }
  await alice.eval(`(() => { const s = document.getElementById('mat-opacity'); s.value = '55'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  // A card Alice turns face down (F, pointing at it) shows her sleeve on Bob's page: its picture is pushed out of view and the sleeve is its background
  const downAt = await alice.eval(`(() => { const r = document.querySelector('#battlefield > .card[data-uid="${aliceCard}"]')?.getBoundingClientRect(); return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; })()`);
  const pressF = async () => { if (!downAt) return; await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: downAt.x, y: downAt.y, button: 'none', buttons: 0 }); await sleep(150); await alice.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'f', code: 'KeyF', text: 'f', windowsVirtualKeyCode: 70 }); await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70 }); };
  await pressF();
  const downSeen = await waitFor(async () => { const seen = await bob.eval(`(() => { const img = document.querySelector('#battlefield .plane-layer > .card[data-uid="${aliceCard}"] img'); if (!img) return null; const style = getComputedStyle(img); return { side: img.dataset.side, sleeve: style.backgroundImage.includes('data:image/webp'), shifted: style.objectPosition.startsWith('-99999px') }; })()`); return seen?.side === 'sleeve' && seen.sleeve && seen.shifted ? seen : null; }, 15000, 250).catch(() => null);
  if (process.argv.includes('--screenshot')) { await bob.eval(`document.querySelector('.plane-button[aria-label="See the whole table"]')?.click()`); await sleep(700); await bob.screenshot('scratch-shared-look.png'); await bob.eval(`[...document.querySelectorAll('.plane-button')].find((b) => b.textContent.trim() === 'Mine')?.click()`); await sleep(500); } // (the whole table for the picture, then back to Bob's home)
  await pressF(); // (face up again, for the steps below)
  const upAgain = await waitFor(async () => (await bob.eval(`document.querySelector('#battlefield .plane-layer > .card[data-uid="${aliceCard}"] img')?.dataset.side ?? null`)) === 'front' || null, 15000, 250).catch(() => false);
  record("a card Alice turns face down shows her sleeve on Bob's page, and face up again it shows its picture", Boolean(downSeen) && Boolean(upAgain), JSON.stringify({ downAt, downSeen, upAgain }));
  // (Kevin, 2026-12-02) a card beside the piles could never be picked up: the pile column's empty space must let the pointer through to the table
  const besidePiles = await bob.eval(`(() => { const wrap = document.querySelector('.plane-piles.mine'); const pile = wrap?.querySelector('.pile-stack'); if (!pile) return null; const w = wrap.getBoundingClientRect(); const p = pile.getBoundingClientRect(); const x = p.left - w.left > w.right - p.right ? (w.left + p.left) / 2 : (p.right + w.right) / 2; const y = p.top + p.height / 2; const hit = document.elementFromPoint(x, y); return { inWrap: x > w.left && x < w.right, onWrap: Boolean(hit?.closest('.plane-piles')), pileWidth: Math.round(p.width) }; })()`);
  // (2026-12-03 feedback) library, graveyard and exile line up under the command slot nearest the battlefield
  const lined = await bob.eval(`(() => { const wrap = document.querySelector('.plane-piles.mine'); const home = document.querySelector('#battlefield .plane-home[data-name="Bob"]'); const mid = (el) => { const r = el.getBoundingClientRect(); return r.left + r.width / 2; }; const slots = [...(wrap?.querySelectorAll('.cmd-slot') ?? [])]; const piles = [...(wrap?.querySelectorAll('.pile-stack .stack-face') ?? [])]; if (slots.length !== 2 || !piles.length || !home) return null; const near = slots.reduce((a, b) => (Math.abs(mid(a) - mid(home)) < Math.abs(mid(b) - mid(home)) ? a : b)); return { near: Math.round(mid(near)), piles: piles.map((p) => Math.round(mid(p))) }; })()`);
  record('library, graveyard and exile line up under the command slot nearest the battlefield', lined && lined.piles.every((x) => Math.abs(x - lined.near) <= 2), JSON.stringify(lined));
  record('the empty space of the pile column lets the pointer through to the table', besidePiles && besidePiles.inWrap && !besidePiles.onWrap, JSON.stringify(besidePiles));

  // Bob drags Alice's card into the commons (rows 50 to 80): a real mouse drag
  const mouse = (page, type, x, y, buttons = 0) => page.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons, clickCount: 1 });
  const drag = async (page, from, to) => { await mouse(page, 'mouseMoved', from.x, from.y); await sleep(60); await mouse(page, 'mousePressed', from.x, from.y, 1); for (let n = 1; n <= 14; n++) { await mouse(page, 'mouseMoved', from.x + ((to.x - from.x) * n) / 14, from.y + ((to.y - from.y) * n) / 14, 1); await sleep(16); } await mouse(page, 'mouseReleased', to.x, to.y); await sleep(700); };
  // (the plane is 276 by 134 since 2026-12-02 (the pile columns at its edges and a 2-cell margin; read from the page), and a player sitting along the top sees it turned half a turn: the point is then mirrored through the middle)
  const cellPoint = (page, col, row) => page.eval(`(() => { const b = document.getElementById('battlefield'); const r = b.getBoundingClientRect(); const x = r.left + (${col} + 3.5) * r.width / Number(getComputedStyle(b).getPropertyValue("--cols") || 276); const y = r.top + (${row} + 5) * r.height / Number(getComputedStyle(b).getPropertyValue("--rows") || 134); return b.dataset.turn === '2' ? { x: r.left + r.right - x, y: r.top + r.bottom - y } : { x, y }; })()`);
  const cardCentre = (page, selector) => page.eval(`(() => { const c = document.querySelector(${JSON.stringify(selector)}); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  // (List 9, 2026-12-05) another player's move must not close my menu or my Alt picture. The Game history is closed here (an open one scrolling was one cause).
  {
    const historyOpen = await alice.eval(`document.getElementById('history-bar')?.dataset.open`);
    const wantOpen = process.argv.includes('--history-open'); // (--history-open: with a long history open instead, the case the fix of log entry 393 is about; a diagnostic only: the extra draws change Alice's hand, so the later Bonesplitter step fails in that mode)
    if ((historyOpen === 'true') !== wantOpen) { await alice.eval(`document.querySelector('.history-head').click()`); await sleep(300); }
    if (wantOpen) { for (let n = 0; n < 14; n++) { await alice.eval(`document.getElementById('draw').click()`); await sleep(120); } await sleep(800); } // (a long history, which scrolls to each new line)
    const historyNow = await alice.eval(`(() => { const l = document.getElementById('history-list'); return { open: document.getElementById('history-bar')?.dataset.open, scrolls: Boolean(l) && l.scrollHeight > l.clientHeight + 20 }; })()`);
    if (wantOpen) record('(history-open run) the Game history of Alice is open and long enough to scroll', historyNow.open === 'true' && historyNow.scrolls, JSON.stringify(historyNow));
    const bobCards = () => alice.eval(`document.querySelectorAll('#battlefield .plane-layer > .card').length`);
    const bobPlays = async () => { const before = await bobCards(); await play(bob); return waitFor(async () => (await bobCards()) > before ? true : null, 15000, 250).catch(() => null); };
    const mine = await cardCentre(alice, `#battlefield > .card[data-uid="${aliceCard}"]`);
    await alice.eval(`(() => { const c = document.querySelector('#battlefield > .card[data-uid="${aliceCard}"]'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 })); })()`); await sleep(300);
    const menuOpen = () => alice.eval(`Boolean(document.querySelector('.card-menu'))`);
    const openedMenu = await menuOpen();
    const bobPlayed = await bobPlays(); await sleep(600);
    record(`with Alice's menu open (history ${process.argv.includes('--history-open') ? 'open' : 'closed'}), Bob plays a card: her menu stays open`, openedMenu && Boolean(bobPlayed) && await menuOpen(), JSON.stringify({ historyOpen, openedMenu, bobPlayed, stillOpen: await menuOpen() }));
    await alice.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(200);
    const altKey = (type) => alice.send('Input.dispatchKeyEvent', { type, key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18, modifiers: type === 'keyUp' ? 0 : 1 });
    await mouse(alice, 'mouseMoved', 5, 5); await sleep(100); await altKey('rawKeyDown'); await sleep(100);
    await mouse(alice, 'mouseMoved', mine.x, mine.y); await sleep(400);
    const pictureUp = () => alice.eval(`(() => { const b = document.getElementById('card-hover'); return Boolean(b) && !b.hidden; })()`);
    const shownFirst = await pictureUp();
    const bobPlayedAgain = await bobPlays(); await sleep(600);
    record("with Alice's Alt picture up, Bob plays a card: her picture stays up", shownFirst && Boolean(bobPlayedAgain) && await pictureUp(), JSON.stringify({ shownFirst, bobPlayedAgain, stillUp: await pictureUp() }));
    await altKey('keyUp'); await mouse(alice, 'mouseMoved', 5, 5); await sleep(200);
  }
  // (List 9, 2026-12-05) a card dragged from my hand onto another player's area lands there, on the table, not back in my own area. It is let go at the far right of
  // Bob's area, away from the cell where the attach step below plays a Grizzly Bears (a second one let go near it would join it as a pile).
  {
    await alice.eval(`document.querySelector('.plane-button[aria-label="See the whole table"]').click()`); await sleep(500);
    const before = new Set(await alice.eval(`[...document.querySelectorAll('#battlefield > .card')].map((c) => c.dataset.uid)`));
    const from = await alice.eval(`(() => { const c = [...document.querySelectorAll('#hand > .card')].at(-1); const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: Math.min(r.y + r.height / 2, innerHeight - 14) }; })()`);
    const bobHome = await alice.eval(`(() => { const h = document.querySelector('#battlefield .plane-home[data-name="Bob"]'); const r = h.getBoundingClientRect(); return { x: r.x + r.width * 0.85, y: r.y + r.height / 2, left: r.left, right: r.right, top: r.top, bottom: r.bottom }; })()`);
    // (2026-12-07) the pointer on the hand raises it, so the point is taken again once it is up: before, with four players the old point was under the raised card, in empty hand space, and the press drew a rectangle
    await mouse(alice, 'mouseMoved', from.x, from.y); await sleep(500);
    Object.assign(from, await alice.eval(`(() => { const c = [...document.querySelectorAll('#hand > .card')].at(-1); const r = c.getBoundingClientRect(); const ys = [0.5, 0.35, 0.65, 0.2, 0.8].map((k) => Math.min(r.y + r.height * k, innerHeight - 14)); const x = r.x + r.width / 2; const y = ys.find((y) => document.elementFromPoint(x, y)?.closest('#hand > .card') === c) ?? ys[0]; return { x, y }; })()`));
    const hitFrom = await alice.eval(`(() => { const e = document.elementFromPoint(${from.x}, ${from.y}); return e ? (e.id || e.className.toString()).slice(0, 60) + (e.closest('#hand') ? ' (in the hand)' : '') : null; })()`);
    await mouse(alice, 'mouseMoved', from.x, from.y); await sleep(80); await mouse(alice, 'mousePressed', from.x, from.y, 1);
    for (let n = 1; n <= 16; n++) { await mouse(alice, 'mouseMoved', from.x + ((bobHome.x - from.x) * n) / 16, from.y + ((bobHome.y - from.y) * n) / 16, 1); await sleep(20); }
    await sleep(200); await mouse(alice, 'mouseReleased', bobHome.x, bobHome.y); await sleep(1500);
    const landed = await alice.eval(`(() => { const known = new Set(${JSON.stringify([...before])}); const c = [...document.querySelectorAll('#battlefield > .card')].find((each) => !known.has(each.dataset.uid)); if (!c) return null; const r = c.getBoundingClientRect(); return { uid: c.dataset.uid, x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    const inBob = Boolean(landed) && landed.x > bobHome.left && landed.x < bobHome.right && landed.y > bobHome.top && landed.y < bobHome.bottom;
    record("Alice drags a card from her hand onto Bob's area: it lands there on her page", inBob, JSON.stringify({ landed, bobHome, from, hitFrom, status: await alice.eval(`document.getElementById('status').textContent`) }));
    const onBobsPage = landed && await waitFor(async () => (await bob.eval(`(() => { const c = document.querySelector('#battlefield .plane-layer > .card[data-uid="${landed.uid}"]'); const h = document.querySelector('#battlefield .plane-home[data-name="Bob"]'); if (!c || !h) return false; const r = c.getBoundingClientRect(); const b = h.getBoundingClientRect(); const x = r.x + r.width / 2; const y = r.y + r.height / 2; return x > b.left && x < b.right && y > b.top && y < b.bottom; })()`)) || null, 15000, 250).catch(() => null);
    record("...and Bob's page shows it in his area too", Boolean(onBobsPage));
    // the same from a pile: Alice's commander, from her command zone (the other piles take the same path)
    const cmd = await alice.eval(`(() => { const c = document.querySelector('#command .card'); if (!c) return null; const r = c.getBoundingClientRect(); return { uid: c.dataset.uid, x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    const cmdTo = { x: bobHome.left + (bobHome.right - bobHome.left) * 0.6, y: bobHome.y };
    if (cmd) { await mouse(alice, 'mouseMoved', cmd.x, cmd.y); await sleep(80); await mouse(alice, 'mousePressed', cmd.x, cmd.y, 1); for (let n = 1; n <= 16; n++) { await mouse(alice, 'mouseMoved', cmd.x + ((cmdTo.x - cmd.x) * n) / 16, cmd.y + ((cmdTo.y - cmd.y) * n) / 16, 1); await sleep(20); } await sleep(200); await mouse(alice, 'mouseReleased', cmdTo.x, cmdTo.y); await sleep(1500); }
    const cmdLanded = cmd && await alice.eval(`(() => { const c = document.querySelector('#battlefield > .card[data-uid="${cmd.uid}"]'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    record("Alice drags her commander from the command zone onto Bob's area: it lands there", Boolean(cmdLanded) && cmdLanded.x > bobHome.left && cmdLanded.x < bobHome.right && cmdLanded.y > bobHome.top && cmdLanded.y < bobHome.bottom, JSON.stringify({ cmd, cmdLanded, status: await alice.eval(`document.getElementById('status').textContent`) }));
    // Undo both, so the steps below start from the table as it was (two extra cards change where they land)
    for (let n = 0; n < 2; n++) { await alice.eval(`document.getElementById('undo').click()`); await sleep(700); }
    record('Undo twice puts the commander and the card back', Boolean(await waitFor(async () => (await alice.eval(`Boolean(document.querySelector('#command .card[data-uid="${cmd?.uid}"]')) && !document.querySelector('#battlefield > .card[data-uid="${landed?.uid}"]')`)) || null, 10000, 250).catch(() => null)));
  }
  // (List 9, 2026-12-05) Alt over another player's commander explains ITS keywords, not mine: every player's cards are numbered from c1, and Bob's command zone sits in his
  // pile column on the table, outside his panel, so the page took his c1 for Alice's (Krenko, no keywords; Bob's Ezuri has Regenerate in the card list)
  {
    const theirs = await alice.eval(`(() => { const c = document.querySelector('#battlefield .plane-piles:not(.mine) .opp-command .card'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, uid: c.dataset.uid }; })()`);
    const altKey = (type) => alice.send('Input.dispatchKeyEvent', { type, key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18, modifiers: type === 'keyUp' ? 0 : 1 });
    await mouse(alice, 'mouseMoved', 5, 5); await sleep(100); await altKey('rawKeyDown'); await sleep(100);
    if (theirs) await mouse(alice, 'mouseMoved', theirs.x, theirs.y);
    await sleep(400);
    const notes = await alice.eval(`(() => { const n = document.getElementById('card-hover-notes'); return n && !n.hidden ? n.textContent : ''; })()`);
    await altKey('keyUp'); await mouse(alice, 'mouseMoved', 5, 5); await sleep(200);
    record("Alt over Bob's commander (in his pile column) explains its keyword, Regenerate", /Regenerate/.test(notes), JSON.stringify({ theirs, notes: notes.slice(0, 160) }));
  }
  // (List 9, 2026-12-05) cards picked with a rectangle on the table and dragged onto my graveyard all go there, not only the one held (they never went: a picked group of the
  // battlefield had no pile to drop on). Alice plays a second card, picks both, drags one onto her graveyard; then two Undos put the table back for the steps below.
  {
    await play(alice);
    // (entry 412) the second card dragged away down and to the right first, so the two are apart and G has something to do
    { const r = await alice.eval(`(() => { const c = [...document.querySelectorAll('#battlefield > .card')].find((x) => x.dataset.uid !== '${aliceCard}'); if (!c) return null; const b = c.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height }; })()`);
      if (r) { const to = { x: r.x + r.w * 2.5, y: r.y + r.h * 1.3 }; await mouse(alice, 'mouseMoved', r.x, r.y); await sleep(60); await mouse(alice, 'mousePressed', r.x, r.y, 1); for (let n = 1; n <= 12; n++) { await mouse(alice, 'mouseMoved', r.x + ((to.x - r.x) * n) / 12, r.y + ((to.y - r.y) * n) / 12, 1); await sleep(20); } await sleep(150); await mouse(alice, 'mouseReleased', to.x, to.y); await sleep(600); } }
    const mineNow = await alice.eval(`[...document.querySelectorAll('#battlefield > .card')].map((c) => { const r = c.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; })`);
    const box = { l: Math.min(...mineNow.map((c) => c.l)) - 12, t: Math.min(...mineNow.map((c) => c.t)) - 12, r: Math.max(...mineNow.map((c) => c.r)) + 12, b: Math.max(...mineNow.map((c) => c.b)) + 12 };
    await mouse(alice, 'mouseMoved', box.r, box.b); await sleep(60); await mouse(alice, 'mousePressed', box.r, box.b, 1);
    for (let n = 1; n <= 10; n++) { await mouse(alice, 'mouseMoved', box.r + ((box.l - box.r) * n) / 10, box.b + ((box.t - box.b) * n) / 10, 1); await sleep(16); }
    await mouse(alice, 'mouseReleased', box.l, box.t); await sleep(300);
    const picked = await alice.eval(`document.querySelectorAll('#battlefield > .card.selected').length`);
    record('Alice picks her two cards on the table with a rectangle', mineNow.length === 2 && picked === 2, JSON.stringify({ mineNow: mineNow.length, picked, box }));
    // G in the Shared view (entry 412: Kevin pressed G and nothing moved; it changed the stored cells, and the Shared view shows each card at its place on the shared table)
    const pair = (page, selector) => page.eval(`(() => { const r = [...document.querySelectorAll(${JSON.stringify(selector)})].map((c) => c.getBoundingClientRect()).sort((a, b) => a.left - b.left); if (r.length !== 2) return null; const names = [...document.querySelectorAll(${JSON.stringify(selector)})].map((c) => (c.getAttribute('aria-label') ?? '').split(',')[0]); return { top: Math.round(Math.abs(r[0].top - r[1].top)), dx: Math.round(r[1].left - r[0].left), width: Math.round(r[0].width), same: names[0] === names[1] }; })()`);
    const uids = await alice.eval("[...document.querySelectorAll('#battlefield > .card.selected')].map((c) => c.dataset.uid)");
    const bobSelector = uids.map((uid) => `#battlefield .plane-layer > .card[data-uid="${uid}"]`).join(', ');
    const gBefore = await pair(alice, '#battlefield > .card.selected');
    await alice.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'g', code: 'KeyG', windowsVirtualKeyCode: 71, text: 'g' }); await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'g', code: 'KeyG', windowsVirtualKeyCode: 71 }); await sleep(600);
    const side = (got) => Boolean(got) && (got.same ? got.top <= got.width * 0.25 && Math.abs(got.dx) <= got.width * 0.25 : got.top <= 2 && Math.abs(got.dx) <= 2); // (log entry 415: on one spot, exactly over each other; two of the same name on one spot are drawn as a pile, a little apart)
    const gAlice = await pair(alice, '#battlefield > .card.selected');
    const gBob = await waitFor(async () => { const got = await pair(bob, bobSelector); return side(got) ? got : null; }, 15000, 250).catch(() => null);
    record("Alice presses G with her two cards picked: they go on one spot on her page and on Bob's", !side(gBefore) && side(gAlice) && side(gBob), JSON.stringify({ gBefore, gAlice, gBob: gBob ?? await pair(bob, bobSelector), status: await alice.eval("document.getElementById('status').textContent") }));
    // (List 9, item 20: "Moving multiple highlighted cards into graveyard, exile, or library should also bring them all into that zone"; only the graveyard was checked at a live
    // table) the same for her exile and her library: both picked with a rectangle, one dragged onto the pile, both go, Bob sees both, then Undo brings them back
    // (Alice's own pile column on Bob's page, found by her pill's owner: with four players the first other column can be a bot's, 2026-12-07)
    const bobSeesPile = (word) => bob.eval(`(() => { const alice = document.querySelector('#battlefield .plane-pill[data-name="Alice"]')?.dataset.owner; const p = [...document.querySelectorAll('#battlefield .plane-piles:not(.mine)[data-owner="' + alice + '"] .opp-pile')].find((b) => new RegExp('${word}', 'i').test(b.textContent)); return p ? Number(p.dataset.count) : null; })()`);
    const pickMine = async () => {
      const cards = await alice.eval(`[...document.querySelectorAll('#battlefield > .card')].map((c) => { const r = c.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; })`);
      const area = { l: Math.min(...cards.map((c) => c.l)) - 12, t: Math.min(...cards.map((c) => c.t)) - 12, r: Math.max(...cards.map((c) => c.r)) + 12, b: Math.max(...cards.map((c) => c.b)) + 12 };
      await mouse(alice, 'mouseMoved', area.r, area.b); await sleep(60); await mouse(alice, 'mousePressed', area.r, area.b, 1);
      for (let n = 1; n <= 10; n++) { await mouse(alice, 'mouseMoved', area.r + ((area.l - area.r) * n) / 10, area.b + ((area.t - area.b) * n) / 10, 1); await sleep(16); }
      await mouse(alice, 'mouseReleased', area.l, area.t); await sleep(300);
      return alice.eval(`document.querySelectorAll('#battlefield > .card.selected').length`);
    };
    for (const zone of ['exile', 'library']) {
      const picked = await pickMine();
      const before = { alice: Number(await alice.eval(`document.getElementById('pile-${zone}').dataset.count`)), bob: await bobSeesPile(zone) };
      const grip = await alice.eval(`(() => { for (const c of document.querySelectorAll('#battlefield > .card.selected')) { const r = c.getBoundingClientRect(); for (const fy of [0.5, 0.3, 0.7]) for (const fx of [0.5, 0.3, 0.7]) { const x = r.x + r.width * fx, y = r.y + r.height * fy; const e = document.elementFromPoint(x, y); if (e?.closest('.card') === c && !e.closest('.marks')) return { x, y }; } } return null; })()`);
      const pile = await cardCentre(alice, `#pile-${zone}`);
      if (grip && pile) { await mouse(alice, 'mouseMoved', grip.x, grip.y); await sleep(80); await mouse(alice, 'mousePressed', grip.x, grip.y, 1); for (let n = 1; n <= 16; n++) { await mouse(alice, 'mouseMoved', grip.x + ((pile.x - grip.x) * n) / 16, grip.y + ((pile.y - grip.y) * n) / 16, 1); await sleep(20); } await sleep(200); await mouse(alice, 'mouseReleased', pile.x, pile.y); await sleep(1000); }
      const after = Number(await alice.eval(`document.getElementById('pile-${zone}').dataset.count`));
      const left = await alice.eval(`document.querySelectorAll('#battlefield > .card').length`);
      const bobNow = await waitFor(async () => { const n = await bobSeesPile(zone); return n === before.bob + 2 ? n : null; }, 15000, 250).catch(() => null);
      record(`she picks both and drags one onto her ${zone}: both go there, and Bob's page shows both in it`, picked === 2 && after - before.alice === 2 && left === 0 && bobNow === before.bob + 2, JSON.stringify({ picked, grip, pile, before, after, left, bobNow, status: await alice.eval(`document.getElementById('status').textContent`) }));
      await alice.eval(`document.getElementById('undo').click()`);
      await waitFor(async () => ((await alice.eval(`document.querySelectorAll('#battlefield > .card').length`)) === 2 ? true : null), 10000, 250).catch(() => null);
      await sleep(500);
    }
    await pickMine(); // (picked again for the graveyard step below)
    const bobSeesGrave = () => bobSeesPile('graveyard'); // (Alice's own column, as above)
    const graveBefore = { alice: Number(await alice.eval(`document.getElementById('pile-graveyard').dataset.count`)), bob: await bobSeesGrave() };
    const held = await alice.eval(`(() => { for (const c of document.querySelectorAll('#battlefield > .card.selected')) { const r = c.getBoundingClientRect(); for (const fy of [0.5, 0.3, 0.7]) for (const fx of [0.5, 0.3, 0.7]) { const x = r.x + r.width * fx, y = r.y + r.height * fy; const e = document.elementFromPoint(x, y); if (e?.closest('.card') === c && !e.closest('.marks')) return { x, y }; } } return null; })()`);
    const grave = await cardCentre(alice, '#pile-graveyard');
    if (held && grave) { await mouse(alice, 'mouseMoved', held.x, held.y); await sleep(80); await mouse(alice, 'mousePressed', held.x, held.y, 1); for (let n = 1; n <= 16; n++) { await mouse(alice, 'mouseMoved', held.x + ((grave.x - held.x) * n) / 16, held.y + ((grave.y - held.y) * n) / 16, 1); await sleep(20); } await sleep(200); await mouse(alice, 'mouseReleased', grave.x, grave.y); await sleep(1000); }
    const graveAfter = Number(await alice.eval(`document.getElementById('pile-graveyard').dataset.count`));
    const leftOn = await alice.eval(`document.querySelectorAll('#battlefield > .card').length`);
    record('she drags one of them onto her graveyard: both go there', graveAfter - graveBefore.alice === 2 && leftOn === 0, JSON.stringify({ held, grave, graveBefore, graveAfter, leftOn, status: await alice.eval(`document.getElementById('status').textContent`) }));
    const bobGrave = await waitFor(async () => ((await bobSeesGrave()) === graveBefore.bob + 2 ? true : null), 15000, 250).catch(() => null);
    record("...and Bob's page shows both in her graveyard", Boolean(bobGrave), JSON.stringify({ before: graveBefore.bob, now: await bobSeesGrave() }));
    for (let n = 0; n < 3; n++) { await alice.eval(`document.getElementById('undo').click()`); await sleep(700); } // (the drag to the graveyard, G and the second card; a move on the shared table is not an Undo step)
    record('three Undos put her first card back on the table and the second in her hand', Boolean(await waitFor(async () => (await alice.eval(`document.querySelectorAll('#battlefield > .card').length === 1 && Boolean(document.querySelector('#battlefield > .card[data-uid="${aliceCard}"]'))`)) || null, 10000, 250).catch(() => null)));
  }
  await bob.eval(`document.querySelector('.plane-button[aria-label="See the whole table"]').click()`); await sleep(500);
  const from = await cardCentre(bob, `#battlefield .plane-layer > .card[data-uid="${aliceCard}"]`);
  // Bob carries it (pressed, moving, not yet let go): Alice's page shows it lifted and moving with Bob's name, and will not let her pick it up meanwhile
  const to = await cellPoint(bob, 100, 60);
  await mouse(bob, 'mouseMoved', from.x, from.y); await sleep(60); await mouse(bob, 'mousePressed', from.x, from.y, 1);
  for (let n = 1; n <= 14; n++) { await mouse(bob, 'mouseMoved', from.x + ((to.x - from.x) * n) / 14, from.y + ((to.y - from.y) * n) / 14, 1); await sleep(30); }
  await sleep(200);
  if (process.argv.includes('--screenshot')) await bob.screenshot('scratch-shared-carrying-bob.png');
  const lifted = await waitFor(async () => (await alice.eval(`(() => { const c = document.querySelector('#battlefield > .card.carried-remote[data-uid="${aliceCard}"]'); const tag = document.querySelector('#battlefield .plane-target.remote .plane-carrier'); return c && tag ? { tag: tag.textContent, moved: getComputedStyle(c).translate !== 'none' } : null; })()`)) || null, 15000, 150).catch(() => null);
  record("while Bob carries Alice's card, Alice sees it lifted and moving, with Bob's name on the place it is over", Boolean(lifted) && lifted.tag === 'Bob' && lifted.moved, JSON.stringify(lifted));
  await alice.eval(`document.querySelector('.plane-button[aria-label="See the whole table"]').click()`); await sleep(500); // (the whole table on her screen, so the carried card is in view to try to grab)
  if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-shared-carrying-alice.png');
  const grab = await cardCentre(alice, `#battlefield > .card[data-uid="${aliceCard}"]`);
  await mouse(alice, 'mouseMoved', grab.x, grab.y); await mouse(alice, 'mousePressed', grab.x, grab.y, 1); await sleep(100); await mouse(alice, 'mouseReleased', grab.x, grab.y); await sleep(200);
  record("...and she cannot pick it up meanwhile: the page says Bob is moving it", /Bob is moving that card/.test(await alice.eval(`document.getElementById('status').textContent`)), await alice.eval(`document.getElementById('status').textContent`));
  await mouse(bob, 'mouseReleased', to.x, to.y); await sleep(700);
  const settled = await waitFor(async () => (await alice.eval(`!document.querySelector('#battlefield .card.carried-remote') && !document.querySelector('#battlefield .plane-target.remote')`)) || null, 15000, 200).catch(() => false);
  record('when Bob lets go the lift and the outline are gone on her page', Boolean(settled));
  const onAlice = await waitFor(async () => (await alice.eval(`(() => { const c = document.querySelector('#battlefield > .card[data-uid="${aliceCard}"]'); return c && Number(c.dataset.row) >= 50 && Number(c.dataset.row) < 80 ? { col: Number(c.dataset.col), row: Number(c.dataset.row) } : null; })()`)) || null, 15000, 250).catch(() => null);
  record("Bob drags Alice's card into the commons, and Alice's page shows it there", Boolean(onAlice), JSON.stringify(onAlice ?? await alice.eval(`(() => { const c = document.querySelector('#battlefield > .card'); return c ? [c.dataset.col, c.dataset.row] : null; })()`)));
  if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-shared-alice.png');
  // (List 9, 2026-12-04) Bob drags Alice's card onto her pile column: it used to go under the piles, where nobody could pick it up. It now goes back where it was.
  await bob.eval(`document.querySelector('.plane-button[aria-label="See the whole table"]').click()`); await sleep(500);
  const again = await cardCentre(bob, `#battlefield .plane-layer > .card[data-uid="${aliceCard}"]`);
  const herPiles = await cardCentre(bob, '#battlefield .plane-piles:not(.mine)');
  const getGold = await bob.eval(`(() => { const o = document.createElement('div'); o.className = 'plane-target'; document.getElementById('battlefield').append(o); const c = getComputedStyle(o).borderTopColor; o.remove(); return c; })()`); // (the usual outline's color)
  if (again && herPiles) {
    await mouse(bob, 'mouseMoved', again.x, again.y); await sleep(60); await mouse(bob, 'mousePressed', again.x, again.y, 1);
    for (let n = 1; n <= 14; n++) { await mouse(bob, 'mouseMoved', again.x + ((herPiles.x - again.x) * n) / 14, again.y + ((herPiles.y - again.y) * n) / 14, 1); await sleep(16); }
    await sleep(300);
    if (process.argv.includes('--screenshot')) await bob.screenshot('scratch-shared-refused.png'); // (the outline over the piles is red)
    const outline = await bob.eval(`(() => { const o = document.querySelector('#battlefield > .plane-target:not(.remote)'); return o ? { refused: o.classList.contains('refused'), border: getComputedStyle(o).borderTopColor } : null; })()`);
    record('while it is over her piles the landing outline is marked refused, in the danger color', Boolean(outline?.refused) && outline.border !== getGold, JSON.stringify(outline));
    await mouse(bob, 'mouseReleased', herPiles.x, herPiles.y);
  }
  await sleep(1500);
  const stayed = await alice.eval(`(() => { const c = document.querySelector('#battlefield > .card[data-uid="${aliceCard}"]'); return c ? { col: Number(c.dataset.col), row: Number(c.dataset.row) } : null; })()`);
  record("Bob drags Alice's card onto her piles: it stays where it was, and Bob is told only she can do that", Boolean(herPiles) && JSON.stringify(stayed) === JSON.stringify(onAlice) && /Only its owner can put it in a pile/.test(await bob.eval(`document.getElementById('status').textContent`)), JSON.stringify({ stayed, onAlice, bob: await bob.eval(`document.getElementById('status').textContent`) }));

  // Alice fits the table, zooms in on the card (the wheel, at the card), and drags it 25 rows down, back into her home: it lands on the cell under the pointer
  await alice.eval(`document.querySelector('.plane-button[aria-label="See the whole table"]').click()`); await sleep(400);
  const at = await cardCentre(alice, `#battlefield > .card[data-uid="${aliceCard}"]`);
  await alice.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: at.x, y: at.y, deltaX: 0, deltaY: -250 }); await sleep(300);
  const zoom = await alice.eval(`document.querySelector('.plane-zoom').textContent`);
  const back = await cardCentre(alice, `#battlefield > .card[data-uid="${aliceCard}"]`);
  const target = { col: onAlice?.col ?? 100, row: (onAlice?.row ?? 60) + 25 };
  const point = await cellPoint(alice, target.col, target.row);
  const view = await alice.eval(`(() => { const r = document.getElementById('my-board').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; })()`);
  const visible = point.x > view.left && point.x < view.right && point.y > view.top && point.y < view.bottom;
  if (back) await drag(alice, back, point);
  const landed = await alice.eval(`(() => { const c = document.querySelector('#battlefield > .card[data-uid="${aliceCard}"]'); return c ? { col: Number(c.dataset.col), row: Number(c.dataset.row) } : null; })()`);
  record(`zoomed to ${zoom}, Alice drags it back into her home and it lands on the cell under the pointer`, zoom !== '100%' && visible && Boolean(landed) && Math.abs(landed.col - target.col) <= 1 && Math.abs(landed.row - target.row) <= 1 && landed.row >= 80, JSON.stringify({ zoom, visible, landed, target }));
  if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-shared-zoom.png');
  // (Kevin, 2026-12-07) with the card preview toggled on, the wheel zooms the board, not the preview; holding the preview key and scrolling sizes the preview instead
  {
    const setMode = (mode) => alice.eval(`localStorage.setItem('overloaded.altMode', '${mode}')`);
    const altKey = (type) => alice.send('Input.dispatchKeyEvent', { type, key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18, modifiers: type === 'keyUp' ? 0 : 1 });
    const wheelAt = (p) => alice.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: p.x, y: p.y, deltaX: 0, deltaY: -120 });
    const state = () => alice.eval(`({ zoom: document.querySelector('.plane-zoom').textContent, size: localStorage.getItem('overloaded.hoverScale'), up: !document.getElementById('card-hover').hidden })`);
    await setMode('toggle');
    const card = await cardCentre(alice, `#battlefield > .card[data-uid="${aliceCard}"]`);
    await mouse(alice, 'mouseMoved', card.x, card.y); await sleep(200);
    await altKey('rawKeyDown'); await altKey('keyUp'); await sleep(300);
    const before = await state();
    await wheelAt(card); await sleep(400);
    const afterWheel = await state();
    await altKey('rawKeyDown'); await wheelAt(card); await sleep(300); await altKey('keyUp'); await sleep(300);
    const afterHeld = await state();
    record('Toggle preview on over a card: the wheel zooms the board and leaves the preview size; with Alt held it sizes the preview and the board stays', before.up && afterWheel.zoom !== before.zoom && afterWheel.size === before.size && afterHeld.size !== afterWheel.size && afterHeld.zoom === afterWheel.zoom && afterHeld.up, JSON.stringify({ before, afterWheel, afterHeld }));
    await altKey('rawKeyDown'); await altKey('keyUp'); await setMode('hold'); await mouse(alice, 'mouseMoved', 5, 5); await sleep(200);
  }
  // (2026-11-26 feedback, step 7) Bob taps Alice's card and gives her a life: both land in her game
  await bob.eval(`document.querySelector('.plane-button[aria-label="See the whole table"]').click()`); await sleep(500);
  const hers = await cardCentre(bob, `#battlefield .plane-layer > .card[data-uid="${aliceCard}"]`);
  if (hers) { await mouse(bob, 'mouseMoved', hers.x, hers.y); await bob.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: hers.x, y: hers.y, button: 'left', buttons: 1, clickCount: 1 }); await bob.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: hers.x, y: hers.y, button: 'left', buttons: 0, clickCount: 1 }); await bob.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: hers.x, y: hers.y, button: 'left', buttons: 1, clickCount: 2 }); await bob.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: hers.x, y: hers.y, button: 'left', buttons: 0, clickCount: 2 }); }
  const tappedForAlice = await waitFor(async () => (await alice.eval(`Boolean(document.querySelector('#battlefield > .card.tapped[data-uid="${aliceCard}"]'))`)) || null, 15000, 250).catch(() => null);
  record("Bob double-clicks Alice's card on the table: it is tapped in Alice's own game", Boolean(tappedForAlice), `bob says: ${await bob.eval(`document.getElementById('status')?.textContent ?? ''`)} | bob's copy tapped: ${await bob.eval(`Boolean(document.querySelector('#battlefield .plane-layer > .card.tapped[data-uid="${aliceCard}"]'))`)} | clicked at ${JSON.stringify(hers)}`);
  const lifeBefore = await alice.eval(`document.querySelector('.plane-pill.mine .plane-pill-life')?.textContent ?? ''`);
  await bob.eval(`(() => { document.querySelector('#battlefield .plane-pill[data-name="Alice"]')?.querySelectorAll('.plane-life-step')[1]?.click(); })()`);
  const lifeAfter = await waitFor(async () => { const t = await alice.eval(`document.querySelector('.plane-pill.mine .plane-pill-life')?.textContent ?? ''`); return Number(t) === Number(lifeBefore) + 1 ? t : null; }, 15000, 250).catch(() => null);
  record("Bob presses + on Alice's pill: her life goes up by 1 on her own page", Boolean(lifeAfter), `${lifeBefore} -> ${lifeAfter} | bob says: ${await bob.eval(`document.getElementById('status')?.textContent ?? ''`)} | bob sees her life: ${await bob.eval(`(() => { return document.querySelector('#battlefield .plane-pill[data-name="Alice"] .plane-pill-life')?.textContent ?? 'none'; })()`)} | pills on bob: ${await bob.eval(`JSON.stringify([...document.querySelectorAll('.plane-pill')].map((p) => p.dataset.name))`)} | steps: ${await bob.eval(`(() => { return document.querySelector('#battlefield .plane-pill[data-name="Alice"]')?.querySelectorAll('.plane-life-step').length ?? -1; })()`)}`);
  // (Kevin, 2026-11-28) Bob points at Alice's pill (it opens), then clicks the chip furthest from her life with the real mouse: the pill stays open and her commander damage goes up on her page
  const pillSel = '#battlefield .plane-pill[data-name="Alice"]';
  const pillBox = await bob.eval(`(() => { const r = document.querySelector('${pillSel}').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  await mouse(bob, 'mouseMoved', pillBox.x, pillBox.y); await sleep(200);
  const chip = await bob.eval(`(() => { const pill = document.querySelector('${pillSel}'); const life = pill.querySelector('.plane-pill-life').getBoundingClientRect(); const chips = [...pill.querySelectorAll('.plane-cd')]; const far = chips.sort((a, b) => Math.abs(b.getBoundingClientRect().x - life.x) - Math.abs(a.getBoundingClientRect().x - life.x))[0]; const r = far.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  await mouse(bob, 'mouseMoved', chip.x, chip.y); await sleep(150);
  await bob.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: chip.x, y: chip.y, button: 'left', buttons: 1, clickCount: 1 }); await bob.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: chip.x, y: chip.y, button: 'left', buttons: 0, clickCount: 1 });
  const damaged = await waitFor(async () => (await alice.eval(`[...document.querySelectorAll('.plane-pill.mine .plane-cd')].some((c) => c.textContent === '1')`)) || null, 15000, 250).catch(() => null);
  await sleep(600);
  const open = await bob.eval(`getComputedStyle(document.querySelector('${pillSel} .plane-life-step')).display !== 'none'`);
  record("Bob clicks the furthest commander damage chip on Alice's pill: her damage goes up on her page, and the pill stays open under his pointer", Boolean(damaged) && open, JSON.stringify({ damaged, open }));
  // (Kevin, 2026-12-01: the chip went back to 0 on the clicker's own screen) Bob's page shows the 1 too, and a second click makes it 2
  const bobSees = async () => bob.eval(`[...document.querySelectorAll('${pillSel} .plane-cd')].map((c) => c.textContent).join(',')`);
  const seenOnce = await bobSees();
  await bob.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: chip.x, y: chip.y, button: 'left', buttons: 1, clickCount: 1 }); await bob.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: chip.x, y: chip.y, button: 'left', buttons: 0, clickCount: 1 });
  const twice = await waitFor(async () => (await alice.eval(`[...document.querySelectorAll('.plane-pill.mine .plane-cd')].some((c) => c.textContent === '2')`)) || null, 8000, 250).catch(() => null);
  await sleep(600);
  const seenTwice = await bobSees();
  record("...Bob's own page shows it on her pill too (1), and a second click makes it 2 on both pages", /\b1\b/.test(seenOnce) && Boolean(twice) && /\b2\b/.test(seenTwice), JSON.stringify({ seenOnce, twice, seenTwice }));
  // Mark as dead (List 9, log entry 424) and Counters... in your own Players row (log entry 425). A right click on Alice's pill on Bob's page offers Mark as dead with the two asks; a
  // right click on Alice's own row offers Counters... (it opens the counters panel) and Mark as dead. The write itself needs the rules of entry 424 pasted: --batch4 runs it.
  const lines = (page) => page.eval("[...document.querySelectorAll('[role=menuitem]')].map((b) => b.textContent.trim())");
  const pickMenuLine = (page, label) => page.eval(`[...document.querySelectorAll('[role=menuitem]')].find((b) => b.textContent.trim() === ${JSON.stringify(label)})?.click()`);
  const escape = async (page) => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(200); };
  const rightAt = async (page, at) => { await mouse(page, 'mouseMoved', at.x, at.y); await sleep(150); await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: at.x, y: at.y, button: 'right', buttons: 2, clickCount: 1 }); await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: at.x, y: at.y, button: 'right', buttons: 0, clickCount: 1 }); await sleep(300); };
  const plate = await bob.eval(`(() => { const r = document.querySelector('${pillSel} .plate-dot').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  await rightAt(bob, plate);
  const onPill = await lines(bob);
  record("Bob right-clicks Alice's pill: Poke, the two asks, Counters... and Mark as dead", JSON.stringify(onPill) === '["Poke","Ask to see library","Ask to see hand","Counters...","Mark as dead"]', JSON.stringify(onPill));
  if (process.argv.includes('--batch4')) {
    await pickMenuLine(bob, 'Mark as dead');
    const deadSeen = await waitFor(async () => (await alice.eval("document.querySelector('.pp-row[data-uid] .pp-status:not([hidden])')?.textContent === 'Dead'")) || null, 15000, 250).catch(() => null);
    const pillDead = await bob.eval(`document.querySelector('${pillSel}').dataset.dead`);
    record("...he marks her dead: her own Players row says Dead, and her pill on his page is dimmed", Boolean(deadSeen) && pillDead === 'true', JSON.stringify({ deadSeen, pillDead }));
    await rightAt(bob, plate); await pickMenuLine(bob, 'Not dead');
    const alive = await waitFor(async () => (await bob.eval(`document.querySelector('${pillSel}').dataset.dead === 'false'`)) || null, 15000, 250).catch(() => null);
    record('...and Not dead takes the mark away', Boolean(alive));
  } else await escape(bob);
  const myRow = await alice.eval("(() => { const row = document.querySelector('#players-panel .pp-row.mine, #players-panel .pp-row[data-mine=\"true\"]') ?? [...document.querySelectorAll('#players-panel .pp-row')].find((r) => r.querySelector('.pp-name')?.textContent === 'Alice'); if (!row) return null; row.scrollIntoView({ block: 'center' }); const b = row.querySelector('.pp-name').getBoundingClientRect(); return { x: b.left + 4, y: b.top + b.height / 2 }; })()");
  if (myRow) await rightAt(alice, myRow);
  const onRow = myRow ? await lines(alice) : null;
  if (myRow) await pickMenuLine(alice, 'Counters...');
  await sleep(300);
  const panelOpen = await alice.eval("Boolean(document.querySelector('.counter-panel') && getComputedStyle(document.querySelector('.counter-panel')).display !== 'none' && !document.querySelector('.counter-panel').hidden)");
  if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-shared-rowcounters.png');
  await escape(alice);
  record('Alice right-clicks her own Players row: Counters... and Mark as dead; Counters... opens the counters panel', JSON.stringify(onRow) === '["Counters...","Mark as dead"]' && panelOpen, JSON.stringify({ myRow, onRow, panelOpen }));
  // Target arrows (List 9, log entry 428): Alice picks Choose Target on one of her cards, the pills glow, Bob's pill is outlined under her pointer, and a click ends the aim. With the
  // rules of batch 4 pasted (--batch4) the arrow is stored and Bob's page draws it in Alice's colour; then Alice pokes Bob and his page says so.
  const myCard = await alice.eval("(() => { for (const c of document.querySelectorAll('#battlefield > .card')) { const r = c.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; if (document.elementFromPoint(x, y)?.closest('.card') === c) return { uid: c.dataset.uid, x, y }; } return null; })()");
  let aimSteps = null;
  if (myCard) {
    await rightAt(alice, myCard); await pickMenuLine(alice, 'Choose Target'); await sleep(200);
    const bobPill = await alice.eval("(() => { const r = document.querySelector('#battlefield .plane-pill[data-name=\"Bob\"] .plate-dot')?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; })()");
    if (bobPill) { for (let n = 1; n <= 8; n++) { await mouse(alice, 'mouseMoved', myCard.x + ((bobPill.x - myCard.x) * n) / 8, myCard.y + ((bobPill.y - myCard.y) * n) / 8); await sleep(30); } await sleep(200); }
    const during = await alice.eval("({ aiming: document.body.classList.contains('target-aiming'), hover: document.querySelector('.target-hover')?.dataset.name ?? null, draft: Boolean(document.querySelector('.target-arrows .target-draft .target-arrow-line')?.getAttribute('d')) })");
    if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-shared-aim.png');
    if (bobPill) { await alice.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: bobPill.x, y: bobPill.y, button: 'left', buttons: 1, clickCount: 1 }); await alice.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: bobPill.x, y: bobPill.y, button: 'left', buttons: 0, clickCount: 1 }); await sleep(600); }
    const after = await alice.eval("({ aiming: document.body.classList.contains('target-aiming'), status: document.getElementById('status').textContent })");
    aimSteps = { myCard, bobPill, during, after };
  }
  record("Alice picks Choose Target on her card: the pills glow, Bob's pill is outlined under her pointer, the arrow follows it, and a click on it ends the aim", Boolean(aimSteps) && aimSteps.during.aiming && aimSteps.during.hover === 'Bob' && aimSteps.during.draft && !aimSteps.after.aiming, JSON.stringify(aimSteps));
  if (process.argv.includes('--batch4') && aimSteps) {
    const aliceUid = await alice.eval('window.__overloadedUid ?? null') ?? await bob.eval("document.querySelector('#battlefield .plane-pill[data-name=\"Alice\"]')?.dataset.owner ?? null");
    const drawn = await waitFor(async () => (await bob.eval(`(() => { const g = document.querySelector('.target-arrows g.target-arrow[data-owner="${aliceUid}"]'); return g && !g.classList.contains('arrow-gone') && g.querySelector('.target-arrow-line')?.getAttribute('d') ? getComputedStyle(g).color : null; })()`)) || null, 15000, 250).catch(() => null);
    const aliceColor = await bob.eval("getComputedStyle(document.querySelector('#battlefield .plane-pill[data-name=\"Alice\"] .plate-dot')).backgroundColor");
    record("...her arrow is stored and Bob's page draws it, in her colour", Boolean(drawn) && drawn === aliceColor, JSON.stringify({ status: aimSteps.after.status, drawn, aliceColor }));
    const litPill = await waitFor(async () => (await alice.eval("(() => { const p = document.querySelector('#battlefield .plane-pill[data-name=\"Bob\"].arrow-targeted'); return p ? getComputedStyle(p).boxShadow : null; })()")) || null, 5000, 100);
    if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-shared-arrow-lit.png');
    record("...and Bob's life pill lights up in her colour where her arrow ends (tidy arrows, from the tutorial, 2026-12-17)", Boolean(litPill) && litPill !== 'none', String(litPill));
    const bobPlate = await alice.eval("(() => { const r = document.querySelector('#battlefield .plane-pill[data-name=\"Bob\"] .plate-dot').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()");
    await rightAt(alice, bobPlate); await pickMenuLine(alice, 'Poke');
    const poked = await waitFor(async () => ((await bob.eval("document.getElementById('status').textContent")) === 'Alice poked you.' ? true : null), 15000, 250).catch(() => null);
    record('Alice pokes Bob from the same menu: his page says so', Boolean(poked));
    await rightAt(alice, myRow ?? bobPlate); await pickMenuLine(alice, 'Clear my arrows');
    const cleared = await waitFor(async () => ((await bob.eval("document.querySelectorAll('.target-arrows g.target-arrow').length")) === 0 ? true : null), 15000, 250).catch(() => null);
    record('...and Clear my arrows takes her arrow away on his page', Boolean(cleared));
    // (Kevin, 2026-12-06) an arrow at a card points at its middle; while its card is dragged the arrow's start follows it; Clear arrows on that card takes away every arrow from it
    const pathEnds = (page, owner) => page.eval(`(() => { const d = document.querySelector('.target-arrows g.target-arrow[data-owner="${owner}"]:not(.arrow-gone) .target-arrow-line')?.getAttribute('d'); if (!d) return null; const n = d.split(/[ MQ]+/).filter(Boolean).map(Number); return { start: { x: n[0], y: n[1] }, end: { x: n[n.length - 2], y: n[n.length - 1] } }; })()`);
    const near = (a, b, px) => Boolean(a && b) && Math.hypot(a.x - b.x, a.y - b.y) <= px;
    const fresh = await alice.eval("(() => { for (const c of document.querySelectorAll('#battlefield > .card')) { const r = c.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; if (document.elementFromPoint(x, y)?.closest('.card') === c) return { uid: c.dataset.uid, x, y }; } return null; })()");
    const bobsCard = await alice.eval("(() => { for (const c of document.querySelectorAll('#battlefield .plane-layer:not(.mine) > .card')) { if (c.classList.contains('notepad')) continue; const r = c.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; if (r.width > 10 && document.elementFromPoint(x, y)?.closest('.card') === c) return { uid: c.dataset.uid, owner: c.closest('.plane-layer').dataset.owner, x, y }; } return null; })()");
    let atCard = null;
    if (fresh && bobsCard) {
      await rightAt(alice, fresh); await pickMenuLine(alice, 'Choose Target'); await sleep(200);
      for (let n = 1; n <= 6; n++) { await mouse(alice, 'mouseMoved', fresh.x + ((bobsCard.x - fresh.x) * n) / 6, fresh.y + ((bobsCard.y - fresh.y) * n) / 6); await sleep(30); }
      await alice.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: bobsCard.x, y: bobsCard.y, button: 'left', buttons: 1, clickCount: 1 }); await alice.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: bobsCard.x, y: bobsCard.y, button: 'left', buttons: 0, clickCount: 1 });
      const ends = await waitFor(async () => (await pathEnds(alice, aliceUid)) || null, 15000, 250).catch(() => null);
      const middle = await cardCentre(alice, `#battlefield .plane-layer[data-owner="${bobsCard.owner}"] > .card[data-uid="${bobsCard.uid}"]`);
      if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-shared-arrow-centre.png');
      atCard = { ends, middle, status: await alice.eval("document.getElementById('status').textContent") };
    }
    record("Alice aims an arrow at one of Bob's cards: it ends at the middle of his card", near(atCard?.ends?.end, atCard?.middle, 3), JSON.stringify({ fresh, bobsCard, atCard }));
    // (2026-12-09, log entry 483) a right click lands on the arrow only between the cards, so the middle of her own card is still her card: the arrow's own middle offers Remove
    let onArrow = null;
    if (atCard?.ends) {
      const d = await alice.eval(`document.querySelector('.target-arrows g.target-arrow[data-owner="${aliceUid}"]:not(.arrow-gone) .target-arrow-line')?.getAttribute('d') ?? ''`);
      const n = d.split(/[ MQ]+/).filter(Boolean).map(Number);
      const halfway = n.length === 6 ? { x: 0.25 * n[0] + 0.5 * n[2] + 0.25 * n[4], y: 0.25 * n[1] + 0.5 * n[3] + 0.25 * n[5] } : null;
      if (halfway) { await sleep(600); await rightAt(alice, halfway); await sleep(200); onArrow = await lines(alice); await escape(alice); await sleep(200); }
    }
    record('...a right click on the middle of her arrow offers Remove', Boolean(onArrow?.includes('Remove')), JSON.stringify(onArrow));
    let carried = null;
    if (atCard?.ends) {
      await mouse(alice, 'mouseMoved', fresh.x, fresh.y); await sleep(60); await mouse(alice, 'mousePressed', fresh.x, fresh.y, 1);
      for (let n = 1; n <= 10; n++) { await mouse(alice, 'mouseMoved', fresh.x + 9 * n, fresh.y - 4 * n, 1); await sleep(25); }
      await sleep(150);
      const ends = await pathEnds(alice, aliceUid);
      const ghost = await cardCentre(alice, '.drag-ghost');
      const ghostBox = await alice.eval("(() => { const r = document.querySelector('.drag-ghost')?.getBoundingClientRect(); return r ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null; })()");
      if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-shared-arrow-drag.png');
      for (let n = 9; n >= 0; n--) { await mouse(alice, 'mouseMoved', fresh.x + 9 * n, fresh.y - 4 * n, 1); await sleep(20); }
      await mouse(alice, 'mouseReleased', fresh.x, fresh.y); await sleep(400);
      carried = { ends, ghost, ghostBox };
    }
    // (since 2026-12-17 the table's arrows are tidy, as the tutorial's: the line leaves from the edge of the card's box, not its middle; so the start must be on the carried card's edge)
    const onEdge = (p, box) => Boolean(p && box) && p.x >= box.l - 4 && p.x <= box.r + 4 && p.y >= box.t - 4 && p.y <= box.b + 4 && Math.min(Math.abs(p.x - box.l), Math.abs(p.x - box.r), Math.abs(p.y - box.t), Math.abs(p.y - box.b)) <= 4;
    record("...she drags her card: the arrow's start goes with it while it is carried (it leaves from the carried card's edge)", onEdge(carried?.ends?.start, carried?.ghostBox) && !near(carried?.ends?.start, fresh, 20), JSON.stringify(carried));
    let fromCard = null;
    if (atCard?.ends) {
      const at = await cardCentre(alice, `#battlefield > .card[data-uid="${fresh.uid}"]`);
      await rightAt(alice, at ?? fresh);
      const offered = (await lines(alice)).includes('Clear arrows');
      await pickMenuLine(alice, 'Clear arrows');
      const gone = await waitFor(async () => ((await bob.eval("document.querySelectorAll('.target-arrows g.target-arrow').length")) === 0 ? true : null), 15000, 250).catch(() => null);
      if (!gone) await escape(alice);
      fromCard = { offered, gone: Boolean(gone) };
    }
    record("...and Clear arrows in her card's own menu takes its arrows away on Bob's page", Boolean(fromCard?.offered && fromCard.gone), JSON.stringify(fromCard));
  } else await escape(alice);
  if (SEATS >= 3) { // a bot has no page of its own: Alice clicks a chip on Bot 3's pill and it must stay at 1
    const botSel = '#battlefield .plane-pill[data-name="Bot 3"]';
    await alice.eval(`document.querySelector('${botSel} .plane-cd').click()`);
    await sleep(2500);
    const botChips = await alice.eval(`[...document.querySelectorAll('${botSel} .plane-cd')].map((c) => c.textContent).join(',')`);
    record("Alice clicks a commander damage chip on Bot 3's pill and it stays at 1", /\b1\b/.test(botChips), botChips);
  }
  const empty = await alice.eval(`document.querySelectorAll('#battlefield .plane-home.empty').length`);
  record(`with ${SEATS} players the table shows ${SEATS === 3 ? 'one empty corner' : 'no empty corner'}`, empty === (SEATS === 3 ? 1 : 0), String(empty));
  if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-shared-pills.png');
  // (Kevin, 2026-11-28) the control bar has no six-dot grip in the Shared view: a press on the bar itself, beside its buttons, drags it out of the rail
  const barNow = () => alice.eval(`(() => { const b = document.querySelector('.actions-panel'); const r = b.getBoundingClientRect(); return { grip: getComputedStyle(document.getElementById('bar-grip')).display, docked: b.classList.contains('tool-docked'), x: r.left + 4, y: r.top + r.height / 2 }; })()`);
  const barBefore = await barNow();
  await drag(alice, { x: barBefore.x, y: barBefore.y }, { x: 400, y: 300 });
  const barAfter = await barNow();
  record('no grip on the control bar in the Shared view, and a press on the bar beside its buttons drags it out of the rail', barBefore.grip === 'none' && barBefore.docked && !barAfter.docked, JSON.stringify({ barBefore, barAfter }));
  // (Kevin, 2026-11-28) Ctrl+E five times keeps turning the same way (450 degrees: a turn after a whole turn once wrapped back and spun the table the other way), and every hand count reads upright
  const turnOf = () => alice.eval("parseFloat(document.getElementById('battlefield').style.transform.split('rotate(')[1])");
  const startTurn = Number(await turnOf());
  await mouse(alice, 'mouseMoved', 500, 400);
  for (let n = 0; n < 5; n += 1) { await alice.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'e', code: 'KeyE', windowsVirtualKeyCode: 69, modifiers: 2 }); await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'e', code: 'KeyE', windowsVirtualKeyCode: 69, modifiers: 2 }); await sleep(450); }
  const endTurn = Number(await turnOf());
  const counts = await alice.eval("[...document.querySelectorAll('#battlefield .plane-hand-count')].map((c) => { const m = new DOMMatrix(getComputedStyle(c).transform); let e = c; let deg = 0; while (e && e !== document.body) { const r = getComputedStyle(e).rotate; if (r && r !== 'none') deg += parseFloat(r); const t = getComputedStyle(e).transform; if (t && t !== 'none') { const mm = new DOMMatrix(t); deg += Math.round(Math.atan2(mm.b, mm.a) * 180 / Math.PI); } e = e.parentElement; } return ((Math.round(deg) % 360) + 360) % 360; })");
  record('Ctrl+E five times keeps turning the same way, past a whole turn (450 degrees, never back to 90), and every hand count reads upright', endTurn - startTurn === 450 && counts.length > 0 && counts.every((d) => d === 0), JSON.stringify({ startTurn, endTurn, counts }));
  const sizes = await bob.eval("[...document.querySelectorAll('#battlefield .card .face img')].map((i) => (i.getAttribute('src') ?? '').split('/')[3] + ':' + (i.closest('.card').parentElement.className))");
  record('every card on the shared table asks for the large picture (sharp when zoomed in)', sizes.length > 0 && sizes.every((size) => size.startsWith('large')), JSON.stringify(sizes));
  // Attaching on the plane (2026-12-02): Alice plays a Grizzly Bears, then drops a Bonesplitter from her hand on it; it goes 1 cell above it, behind it, and Bob sees it there
  await alice.eval(`document.querySelector('.plane-button[aria-label="See the whole table"]').click()`); await sleep(400);
  const handCard = (name) => alice.eval(`(() => { const c = [...document.querySelectorAll('#hand > .card')].find((e) => (e.textContent + (e.querySelector('img')?.alt ?? '')).includes('${name}')); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: Math.min(r.top + 30, innerHeight - 8), uid: c.dataset.uid }; })()`);
  await alice.eval(`window.addEventListener('pointerup', () => { window.__picked = document.querySelector('.card.dragging')?.dataset.uid ?? null; }, true)`); // (the card the drag really carried)
  const bears = await handCard('Grizzly Bears');
  if (bears) await drag(alice, bears, await cellPoint(alice, 60, 20));
  const bearsPicked = await alice.eval('window.__picked ?? null');
  await sleep(600);
  const host = bears && await cardCentre(alice, `#battlefield > .card[data-uid="${bears.uid}"]`);
  const sword = await handCard('Bonesplitter');
  if (host && sword) await drag(alice, sword, host);
  const swordPicked = await alice.eval('window.__picked ?? null');
  await sleep(800);
  // (only the page's OWN cards, the ones straight in #battlefield: every player's cards are numbered from c1, and '#battlefield .card' also found the other player's card with the same number in their layer, at their home (187, 42): the flaky Bonesplitter, snap and wheel steps, entry 454)
  const placeOf = (page, uid) => page.eval(`(() => { const c = document.querySelector('#battlefield > .card[data-uid="${uid}"]'); return c ? [Number(c.dataset.col), Number(c.dataset.row), [...c.parentElement.children].indexOf(c)] : null; })()`);
  const [hostAt, swordAt] = host && sword ? [await placeOf(alice, bears.uid), await placeOf(alice, sword.uid)] : [null, null];
  const swordOnBob = swordAt && await waitFor(async () => { const p = await bob.eval(`(() => { const c = document.querySelector('#battlefield .plane-layer > .card[data-uid="${sword.uid}"]'); return c ? [Number(c.dataset.col), Number(c.dataset.row)] : null; })()`); return p && p[0] === swordAt[0] && p[1] === swordAt[1] ? p : null; }, 15000, 250).catch(() => null);
  const board = await alice.eval(`[...document.querySelectorAll('#battlefield > .card')].map((c) => c.dataset.uid + ':' + (c.querySelector('img')?.alt ?? c.textContent).slice(0, 12) + '@' + c.dataset.col + ',' + c.dataset.row).join(' ')`); // (which card is where: the step is flaky, entry 452)
  record('Alice drops a Bonesplitter on her Grizzly Bears: it sits 1 cell above it, drawn behind it, and Bob sees it there', Boolean(hostAt && swordAt && swordOnBob) && swordAt[0] === hostAt[0] && swordAt[1] === hostAt[1] - 1 && swordAt[2] < hostAt[2], JSON.stringify({ hostAt, swordAt, swordOnBob, status: await alice.eval("document.getElementById('status').textContent"), bears: bears?.uid, sword: sword?.uid, picked: [bearsPicked, swordPicked], board }));
  // Ctrl+C and Ctrl+V (List 9, entry 403): Alice points at her Grizzly Bears, copies and pastes it; Bob sees one card more on the table, then Undo takes it away
  const onTable = (page) => page.eval("document.querySelectorAll('#battlefield .plane-layer > .card, #battlefield > .card').length");
  const tableBefore = await onTable(bob);
  const bearsAt = bears && await cardCentre(alice, `#battlefield > .card[data-uid="${bears.uid}"]`);
  const ctrlKey = async (letter) => { const code = `Key${letter.toUpperCase()}`; const vk = letter.toUpperCase().charCodeAt(0); await alice.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: letter, code, windowsVirtualKeyCode: vk, modifiers: 2 }); await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key: letter, code, windowsVirtualKeyCode: vk, modifiers: 2 }); await sleep(300); };
  if (bearsAt) { await alice.eval("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))"); await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: bearsAt.x, y: bearsAt.y, button: 'none', buttons: 0 }); await sleep(200); await ctrlKey('c'); await ctrlKey('v'); }
  const pasted = await alice.eval("document.getElementById('status').textContent");
  const bobSeesCopy = await waitFor(async () => ((await onTable(bob)) === tableBefore + 1 ? true : null), 15000, 250);
  record('Alice points at her Grizzly Bears, Ctrl+C then Ctrl+V: a token copy, and Bob sees one card more on the table', pasted === 'Made a token copy of Grizzly Bears.' && Boolean(bobSeesCopy), JSON.stringify({ pasted, before: tableBefore, now: await onTable(bob) }));
  await alice.eval("document.getElementById('undo').click()"); await sleep(600);
  // keys for the Fit and Mine zooms (List 9, entry 404): none at first; Alice puts them on J and K in Settings > Keybinds, and each does what its button does
  const zoomNow = () => alice.eval("document.querySelector('.plane-zoom')?.textContent ?? ''");
  const pressKey = async (key, code, vk) => { await alice.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, text: key }); await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk }); await sleep(200); };
  const zoomKeys = () => alice.eval("['zoomFit', 'zoomMine'].map((a) => document.querySelector('.kb-key[data-action=\"' + a + '\"][data-slot=\"0\"]')?.textContent ?? 'missing')");
  await alice.eval(`document.querySelector('.plane-button[title="See the whole table"]').click()`); await sleep(1200); const fitZoom = await zoomNow();
  await alice.eval(`document.querySelector('.plane-button[title="Go to your area"]').click()`); await sleep(1200); const mineZoom = await zoomNow();
  await alice.eval("document.getElementById('settings-button').click()"); await sleep(200);
  await alice.eval("document.getElementById('tab-keys').click()"); await sleep(200);
  const keysAtFirst = await zoomKeys();
  await alice.eval(`document.querySelector('.kb-key[data-action="zoomFit"][data-slot="0"]').click()`); await sleep(100); await pressKey('j', 'KeyJ', 74);
  await alice.eval(`document.querySelector('.kb-key[data-action="zoomMine"][data-slot="0"]').click()`); await sleep(100); await pressKey('k', 'KeyK', 75);
  const keysSet = await zoomKeys();
  if (process.argv.includes('--screenshot')) { await alice.eval("document.querySelector('.kb-row[data-action=panKey]')?.scrollIntoView({ block: 'center' })"); await sleep(200); await alice.screenshot('scratch-shared-zoomkeys.png'); }
  await alice.eval("document.getElementById('settings-button').click()"); await sleep(300);
  await pressKey('j', 'KeyJ', 74); const afterJ = await waitFor(async () => ((await zoomNow()) === fitZoom ? fitZoom : null), 5000, 100);
  await pressKey('k', 'KeyK', 75); const afterK = await waitFor(async () => ((await zoomNow()) === mineZoom ? mineZoom : null), 5000, 100);
  record('Fit and Mine have no key at first; set to J and K in Settings > Keybinds, J zooms like Fit and K like Mine', !keysAtFirst.some((k) => /^[JK]$|missing/.test(k)) && JSON.stringify(keysSet) === '["J","K"]' && fitZoom !== mineZoom && Boolean(afterJ) && Boolean(afterK), JSON.stringify({ keysAtFirst, keysSet, fitZoom, mineZoom, now: await zoomNow(), afterJ, afterK }));
  // the camera key (List 9, entry 405): Ctrl and a drag on the empty table moves it by default; Space and a drag no longer does (Kevin, 2026-12-07: Space holds the big picture of a card now);
  // with Ctrl emptied in Settings > Keybinds (Escape on its key) Ctrl does not either
  const planeAt = () => alice.eval("document.getElementById('battlefield').style.transform");
  // (2026-12-07) with more than two players her cards on Bob's area (the drags above) are out of the Mine view, so the steps below start from the whole table
  if (SEATS > 2) { await alice.eval(`document.querySelector('.plane-button[aria-label="See the whole table"]').click()`); await sleep(600); }
  const emptySpot = await alice.eval(`(() => { const r = document.getElementById('my-board').getBoundingClientRect(); for (let fy = 0.2; fy < 0.9; fy += 0.1) for (let fx = 0.2; fx < 0.9; fx += 0.1) { const x = r.x + r.width * fx, y = r.y + r.height * fy; const e = document.elementFromPoint(x, y); if (e && document.getElementById('my-board').contains(e) && !e.closest('.card, button, .plane-piles, .opp-pill, .life-pill, [class*="pill"]')) return { x, y }; } return null; })()`);
  const panDrag = async (modifiers) => { const { x, y } = emptySpot; await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, modifiers }); await alice.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1, modifiers }); for (let n = 1; n <= 8; n++) await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + n * 10, y: y + n * 6, button: 'left', buttons: 1, modifiers }); await alice.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x + 80, y: y + 48, button: 'left', buttons: 0, clickCount: 1, modifiers }); await sleep(300); };
  const space = (type) => alice.send('Input.dispatchKeyEvent', { type, key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
  let panSteps = null;
  if (emptySpot) {
    // (log entry 418) two of Alice's cards picked with Ctrl and a click (entry 417, on the table page), then the Ctrl-drag below must not let go of them
    const ctrlClickAt = async ({ x, y }) => { await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, modifiers: 2 }); await alice.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1, modifiers: 2 }); await alice.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1, modifiers: 2 }); await sleep(250); };
    const visibleMine = () => alice.eval("[...document.querySelectorAll('#battlefield > .card')].map((c) => { const r = c.getBoundingClientRect(); for (const fy of [0.5, 0.3, 0.7]) for (const fx of [0.5, 0.3, 0.7]) { const x = r.x + r.width * fx, y = r.y + r.height * fy; const e = document.elementFromPoint(x, y); if (e?.closest('.card') === c && !e.closest('.marks, [data-mark]')) return { uid: c.dataset.uid, x, y }; } return null; }).filter(Boolean)");
    await alice.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(200);
    await mouse(alice, 'mouseMoved', 5, 5); await sleep(500); // (the pointer off her hand first, so the lowered hand covers none of her cards, 2026-12-07: with four players the raised hand did)
    const toPick = (await visibleMine()).slice(0, 2); // (one or two, whatever Alice has in reach at this point)
    for (const at of toPick) await ctrlClickAt(at);
    const pickedBefore = await alice.eval("[...document.querySelectorAll('#battlefield > .card.selected')].map((c) => c.dataset.uid).sort().join()");
    const start = await planeAt(); await panDrag(2); const afterCtrl = await planeAt();
    const pickedAfter = await alice.eval("[...document.querySelectorAll('#battlefield > .card.selected')].map((c) => c.dataset.uid).sort().join()");
    record('Ctrl and a click picks my cards on the table, and a Ctrl-drag of the table keeps them picked', toPick.length >= 1 && pickedBefore === toPick.map((t) => t.uid).sort().join() && pickedAfter === pickedBefore, JSON.stringify({ toPick: toPick.map((t) => t.uid), pickedBefore, pickedAfter, hers: await alice.eval("[...document.querySelectorAll('#battlefield > .card')].map((c) => { const r = c.getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return [c.dataset.uid, Math.round(r.x), Math.round(r.y), Math.round(r.width), (e?.id || e?.className?.toString() || '').slice(0, 30)]; })") }));
    // (log entry 418, and List 9's Ctrl+C and Ctrl+V, never checked in the Shared view) the two copied and pasted with the pointer on the empty table: the first copy lands at the pointer, and Bob sees both
    const bobCount = () => bob.eval("document.querySelectorAll('#battlefield .plane-layer > .card').length");
    const bobBefore = await bobCount();
    const mineBefore = await alice.eval("[...document.querySelectorAll('#battlefield > .card')].map((c) => c.dataset.uid)");
    const keyCtrl = async (letter) => { const code = 'Key' + letter.toUpperCase(); const vk = letter.toUpperCase().charCodeAt(0); await alice.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: letter, code, windowsVirtualKeyCode: vk, modifiers: 2 }); await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key: letter, code, windowsVirtualKeyCode: vk, modifiers: 2 }); await sleep(400); };
    await keyCtrl('c');
    const homeSpot = await alice.eval("(() => { const h = document.querySelector('#battlefield .plane-home.mine'); if (!h) return null; const r = h.getBoundingClientRect(); for (let fy = 0.3; fy < 0.8; fy += 0.1) for (let fx = 0.3; fx < 0.8; fx += 0.1) { const x = r.x + r.width * fx, y = r.y + r.height * fy; const e = document.elementFromPoint(x, y); if (e && !e.closest('.card') && e.closest('#battlefield')) return { x, y }; } return null; })()"); // (an empty place in my own area of the table: off the table there is no place to put a card)
    if (homeSpot) await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: homeSpot.x, y: homeSpot.y }); await sleep(150);
    await keyCtrl('v');
    const pasted = await alice.eval("[...document.querySelectorAll('#battlefield > .card')].map((c) => { const r = c.getBoundingClientRect(); return { uid: c.dataset.uid, x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; })");
    const fresh = pasted.filter((c) => !mineBefore.includes(c.uid));
    const bobAfter = await waitFor(async () => { const n = await bobCount(); return n >= bobBefore + toPick.length ? n : null; }, 15000, 250).catch(() => null);
    record("Ctrl+C and Ctrl+V on an empty place in my area: a copy of each, the first where the pointer is, and Bob sees them", Boolean(homeSpot) && fresh.length === toPick.length && Math.abs(fresh[0].x - homeSpot.x) <= fresh[0].w && Math.abs(fresh[0].y - homeSpot.y) <= fresh[0].h && bobAfter === bobBefore + toPick.length, JSON.stringify({ homeSpot, fresh, bobBefore, bobAfter, status: await alice.eval("document.getElementById('status').textContent") }));
    if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-shared-paste.png');
    await alice.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46 }); await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46 }); await sleep(400); // (the copies are picked after a paste: Delete takes them away again)

    await space('rawKeyDown'); await panDrag(0); await space('keyUp'); const afterSpace = await planeAt();
    await alice.eval("document.getElementById('settings-button').click()"); await sleep(200); await alice.eval("document.getElementById('tab-keys').click()"); await sleep(200);
    const choices = await alice.eval("[...document.querySelectorAll('.kb-key[data-action=\"panKey\"]')].map((b) => b.textContent)"); // (log entry 422: two key slots, [Ctrl] and an empty one since 2026-12-07; Escape while setting one empties it)
    await alice.eval("document.querySelector('.kb-key[data-action=\"panKey\"][data-slot=\"0\"]').click()"); await sleep(100); for (const type of ['rawKeyDown', 'keyUp']) await alice.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(100);
    choices.push(...(await alice.eval("[...document.querySelectorAll('.kb-key[data-action=\"panKey\"]')].map((b) => b.textContent)")));
    await alice.eval("document.getElementById('settings-button').click()"); await sleep(300);
    await panDrag(2); const afterCtrlOff = await planeAt();
    await alice.eval("localStorage.removeItem('overloaded.panKeys')");
    panSteps = { start, afterCtrl, afterSpace, afterCtrlOff, choices };
  }
  record('Ctrl and a drag on the empty table moves it, Space and a drag does not (it holds the big picture), and with Ctrl emptied in Settings (Escape on its key) Ctrl does not', Boolean(panSteps) && panSteps.afterCtrl !== panSteps.start && panSteps.afterSpace === panSteps.afterCtrl && panSteps.afterCtrlOff === panSteps.afterSpace && JSON.stringify(panSteps.choices) === '["Ctrl","Add key","Add key","Add key"]', JSON.stringify({ emptySpot, ...panSteps }));
  // A stack arrow at another player's card (docs/todo.md, entry 406): Bob puts a card of his hand on the stack and aims an arrow at a card of Alice's on the shared table (any: the Bonesplitter step above is flaky). Every player's
  // cards are numbered from c1, so the arrow must say whose card it is: both pages draw it ending at her card, not at a card of Bob's with the same number.
  // (a line of the more menu under the floating stack: the stack window's buttons went in log entry 602)
  const stackMore = async (page, words) => { await page.eval(`document.querySelector('.stack-float .sf-more')?.click()`); await sleep(150); return page.eval(`(() => { const b = [...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === ${JSON.stringify(words)}); if (!b) return false; b.click(); return true; })()`); };
  const arrowEnd = (page, selector) => page.eval(`(() => { const line = document.querySelector('.stack-arrows .stack-arrow-line'); const card = document.querySelector(${JSON.stringify(selector)}); if (!line || !card) return { line: Boolean(line), card: Boolean(card) }; if (!line.getAttribute('d')) return { line: 'drawn nowhere' }; const n = ((line.getAttribute('d') ?? '').match(/-?[0-9.]+/g) || []).map(Number); const x = n[n.length - 2], y = n[n.length - 1]; const r = card.getBoundingClientRect(); const out = Math.max(r.left - x, x - r.right, r.top - y, y - r.bottom, 0); return { x: Math.round(x), y: Math.round(y), card: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], out: Math.round(out) }; })()`);
  let aimed = null;
  let floated = null;
  const herCard = await alice.eval("document.querySelector('#battlefield > .card')?.dataset.uid ?? null");
  if (herCard) {
    await bob.eval(`document.querySelector('.plane-button[aria-label="See the whole table"]').click()`); await alice.eval(`document.querySelector('.plane-button[aria-label="See the whole table"]').click()`); await sleep(600);
    await bob.eval("(() => { const c = document.querySelector('#hand > .card'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: Math.min(r.y + 20, innerHeight - 20) })); })()"); await sleep(200);
    const added = await bob.eval(`(() => { const m = [...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === 'Add to the stack'); if (!m) return false; m.click(); return true; })()`); await sleep(900);
    const note = await cardCentre(bob, '.stack-float:not([hidden]) .sf-card:not(.leaving)'); // (the floating card: the arrow is aimed from its own menu)
    const target = await cardCentre(bob, `#battlefield .plane-layer > .card[data-uid="${herCard}"]`);
    if (added && note && target) {
      await bob.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: note.x, y: note.y, button: 'none', buttons: 0 });
      await bob.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: note.x, y: note.y, button: 'right', buttons: 2, clickCount: 1 }); await bob.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: note.x, y: note.y, button: 'right', buttons: 0, clickCount: 1 }); await sleep(250);
      const aiming = await bob.eval(`(() => { const m = [...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === 'Aim arrow...'); if (!m) return false; m.click(); return true; })()`); await sleep(150);
      if (aiming) { await mouse(bob, 'mouseMoved', target.x, target.y); await sleep(80); await mouse(bob, 'mousePressed', target.x, target.y, 1); await mouse(bob, 'mouseReleased', target.x, target.y); await sleep(500); }
      const onBob = await arrowEnd(bob, `#battlefield .plane-layer > .card[data-uid="${herCard}"]`);
      const onAlice = await waitFor(async () => { const end = await arrowEnd(alice, `#battlefield > .card[data-uid="${herCard}"]`); return end?.out <= 30 ? end : null; }, 15000, 250).catch(() => null) ?? await arrowEnd(alice, `#battlefield > .card[data-uid="${herCard}"]`);
      aimed = { aiming, onBob, onAlice, note, under: await bob.eval(`(() => { const e = document.elementFromPoint(${note.x}, ${note.y}); return e ? e.tagName + '.' + e.className + ' in ' + (e.closest('[id]')?.id ?? '') : null; })()`), status: await bob.eval("document.getElementById('status').textContent") };
      // the stack floating over the table (src/stack-float.js, 2026-12-18): Bob's card floats on both pages as 1, in Bob's colour, over the table
      const floatOf = (page) => page.eval(`(() => { const l = document.querySelector('.stack-float'); if (!l || l.hidden) return null; const c = [...l.querySelectorAll('.sf-card:not(.leaving)')]; const pile = l.querySelector('.sf-pile').getBoundingClientRect(); const stage = document.getElementById('seats-stage').getBoundingClientRect();
        return { n: c.length, num: c[0]?.querySelector('.sf-num').textContent, color: c[0] ? getComputedStyle(c[0].querySelector('.sf-num')).backgroundColor : null, inside: pile.left >= stage.left && pile.right <= stage.right && pile.top >= stage.top && pile.bottom <= stage.bottom }; })()`);
      floated = { bob: await floatOf(bob), alice: await waitFor(async () => (await floatOf(alice))?.n === 1 ? floatOf(alice) : null, 10000, 250).catch(() => null) };
      // (2026-12-18) the arrow starts at the floating card, on both pages: how far its first point is from that card
      const arrowFrom = (page) => page.eval(`(() => { const line = document.querySelector('.stack-arrows .stack-arrow-line'); const card = document.querySelector('.stack-float .sf-card:not(.leaving)'); if (!line || !card) return { line: Boolean(line), card: Boolean(card) }; const m = /^M (-?[0-9.]+) (-?[0-9.]+)/.exec(line.getAttribute('d') ?? ''); if (!m) return { line: 'drawn nowhere' }; const x = Number(m[1]), y = Number(m[2]); const r = card.getBoundingClientRect(); return { x: Math.round(x), y: Math.round(y), out: Math.round(Math.max(r.left - x, x - r.right, r.top - y, y - r.bottom, 0)) }; })()`);
      floated.from = { bob: await arrowFrom(bob), alice: await waitFor(async () => { const at = await arrowFrom(alice); return at?.out <= 12 ? at : null; }, 10000, 250).catch(() => null) ?? await arrowFrom(alice) };
      if (process.argv.includes('--screenshot')) { await alice.screenshot('scratch-shared-arrow-alice.png'); await bob.screenshot('scratch-shared-arrow-bob.png'); }
      await stackMore(bob, 'Clear'); await sleep(400);
      floated.cleared = await waitFor(async () => ((await floatOf(alice)) === null ? true : null), 10000, 250).catch(() => false);
    } else aimed = { added, note, target };
  }
  record("Bob aims a stack arrow at a card of Alice's on the shared table: on both pages it ends at her card", aimed?.onBob?.out <= 30 && aimed?.onAlice?.out <= 30, JSON.stringify(aimed));
  record('...and on both pages it starts at his card floating over the table', floated?.from?.bob?.out <= 12 && floated.from.alice?.out <= 12, JSON.stringify(floated?.from));
  record("Bob's card on the stack floats over the table on both pages, as 1 in Bob's colour, and goes when he clears the stack", floated?.bob?.n === 1 && floated.bob.num === '1' && floated.bob.inside && floated.alice?.n === 1 && floated.alice.num === '1' && floated.alice.color === floated.bob.color && floated.alice.inside && floated.cleared === true, JSON.stringify(floated));
  // Folding the right column (List 9, entry 409): Alice's tab folds it; the Players section keeps each player's name and life and nothing else, and the column is narrow
  await alice.eval("document.querySelector('.rail-toggle').click()"); await sleep(600);
  const folded = await alice.eval(`(() => { const rail = document.querySelector('.tool-dock[data-dock="rail"]'); const rows = [...document.querySelectorAll('.tool-dock .pp-row')].map((row) => ({ name: row.querySelector('.pp-name').textContent, life: row.querySelector('.pp-life').textContent, shown: [...row.querySelectorAll('.pp-name, .pp-life, .pp-sub, .pp-chips, .pp-tag')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.className.split(' ')[0]) })); return { rail: Math.round(rail.getBoundingClientRect().width), rows }; })()`);
  if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-shared-folded.png');
  await alice.eval("document.querySelector('.rail-toggle').click()"); await sleep(400);
  record("Alice folds the right column: it is narrow, and each player's row shows only the name and life", folded.rail <= 120 && folded.rows.length === SEATS && folded.rows.every((row) => row.name && /^[0-9]+$/.test(row.life) && JSON.stringify(row.shown) === '["pp-name","pp-life"]'), JSON.stringify(folded));
  // The Sideboard button beside the graveyard (List 9, entry 410): in the Shared view it is in Alice's pile column on the table, shows her 2 sideboard cards, and opens them
  await alice.eval(`document.querySelector('.plane-button[aria-label="Go to your area"]')?.click()`); await sleep(500);
  const sideButton = await alice.eval(`(() => { const b = document.getElementById('plane-sideboard'); const g = document.getElementById('pile-graveyard'); if (!b) return null; const r = b.getBoundingClientRect(), gr = g.getBoundingClientRect(); return { mine: Boolean(b.closest('.plane-piles.mine')), shown: r.width > 0 && getComputedStyle(b).display !== 'none', count: b.querySelector('.plane-side-count').textContent, gap: Math.round(Math.max(r.top - gr.bottom, gr.top - r.bottom, r.left - gr.right, gr.left - r.right)), onBob: Boolean(document.querySelector('.plane-piles:not(.mine) .plane-side')) }; })()`);
  if (process.argv.includes('--screenshot')) { const box = await alice.eval("(() => { const r = document.getElementById('pile-graveyard').closest('.pile-slot').getBoundingClientRect(); return { x: Math.max(0, r.x - 60), y: Math.max(0, r.y - 60), width: r.width + 120, height: r.height + 120 }; })()"); await alice.screenshot('scratch-shared-sideboard.png', { clip: { ...box, scale: 4 } }); }
  await alice.eval("document.getElementById('plane-sideboard')?.click()"); await sleep(600);
  const sideViewer = await alice.eval("({ open: !document.getElementById('viewer').hidden, cards: document.querySelectorAll('#viewer-list .card').length, title: document.getElementById('viewer-title').textContent })");
  await alice.eval("document.getElementById('viewer-close')?.click()"); await sleep(300);
  record('In the Shared view a Sideboard button beside my graveyard shows 2 and opens my sideboard', Boolean(sideButton?.mine && sideButton.shown && sideButton.count === '2' && sideButton.gap <= 12 && !sideButton.onBob) && sideViewer.open && sideViewer.cards === 2 && /sideboard/i.test(sideViewer.title), JSON.stringify({ sideButton, sideViewer }));
  // Create note (List 9, entry 411): Alice right-clicks her empty area, makes a note, and Bob sees its words on the shared table
  const spot = await alice.eval("(() => { const r = document.querySelector('#battlefield .plane-home.mine').getBoundingClientRect(); return { x: r.x + r.width * 0.3, y: r.y + r.height * 0.3 }; })()");
  await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: spot.x, y: spot.y });
  await alice.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: spot.x, y: spot.y, button: 'right', buttons: 2, clickCount: 1 });
  await alice.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: spot.x, y: spot.y, button: 'right', buttons: 0, clickCount: 1 }); await sleep(300);
  const offered = await alice.eval("(() => { const m = [...document.querySelectorAll('.card-menu [role=\"menuitem\"]')].find((x) => x.textContent.trim() === 'Create note...'); if (!m) return false; m.click(); return true; })()"); await sleep(300);
  await alice.eval("document.querySelector('.note-editor-shape[data-shape=\"half\"]')?.click()"); await sleep(150); // (log entry 419: the note opens big; Half is picked on it)
  await alice.send('Input.insertText', { text: 'Bob attacks me next' });
  await alice.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: String.fromCharCode(13) }); await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  const seenByBob = await waitFor(async () => (await bob.eval("[...document.querySelectorAll('#battlefield .card.notepad')].map((c) => c.querySelector('.fallback').textContent).join('|')")) || null, 15000, 250).catch(() => '');
  const noteOnAlice = await alice.eval("[...document.querySelectorAll('#battlefield > .card.notepad')].map((c) => c.querySelector('.fallback').textContent).join('|')");
  const halfOnBob = await waitFor(async () => (await bob.eval("Boolean(document.querySelector('#battlefield .card.notepad.note-half'))")) || null, 10000, 250).catch(() => false);
  const halfOnAlice = await alice.eval("Boolean(document.querySelector('#battlefield > .card.notepad.note-half'))");
  if (process.argv.includes('--screenshot')) for (const [page, name] of [[alice, 'alice'], [bob, 'bob']]) { const box = await page.eval("(() => { const c = document.querySelector('#battlefield .card.notepad'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: Math.max(0, r.x - 40), y: Math.max(0, r.y - 40), width: r.width + 80, height: r.height + 80 }; })()"); if (box) await page.screenshot(`scratch-shared-note-${name}.png`, { clip: { ...box, scale: 4 } }); }
  record("Alice makes a half-high note on her part of the shared table, and Bob sees its words and its shape", offered && noteOnAlice === 'Bob attacks me next' && seenByBob === 'Bob attacks me next' && halfOnAlice && halfOnBob === true, JSON.stringify({ offered, noteOnAlice, seenByBob, halfOnAlice, halfOnBob }));
  // Cascade on the plane (Kevin, 2026-12-02): drawn ON the table, in Alice's pile column, the card found above the library and the others in a pile to its right
  await alice.eval(`document.querySelector('.plane-button[aria-label="Go to your area"]')?.click()`); await sleep(500);
  await alice.eval(`(() => { const p = document.getElementById('pile-library'); const r = p.getBoundingClientRect(); p.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 })); })()`); await sleep(300);
  await alice.eval(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim().startsWith('Cascade'))?.click()`); await sleep(300);
  await alice.eval(`(() => { const box = document.querySelector('.number-box'); const fields = box ? [...box.querySelectorAll('input')] : []; if (fields.length !== 2) return; fields[0].value = '3'; fields[1].value = '1'; box.requestSubmit(); })()`);
  await sleep(2500);
  const cascade = await alice.eval(`(() => { const w = document.querySelector('.reveal-spread'); if (!w) return null; const hit = w.querySelector('.reveal-spread-card.hit'); const pile = w.querySelector('.reveal-spread-card.passed'); const lib = document.getElementById('pile-library'); return { onTable: w.parentElement.matches('.plane-piles.mine'), hit: Boolean(hit), passed: w.querySelectorAll('.passed').length, aboveLibrary: !hit || hit.offsetTop + hit.offsetHeight <= lib.closest('.pile-slot').offsetTop + lib.offsetTop + 1, pileRight: !hit || !pile || pile.offsetLeft >= hit.offsetLeft + hit.offsetWidth, controls: Boolean(document.querySelector('.reveal-spread-controls:not([hidden])')) }; })()`);
  if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-shared-cascade.png');
  await alice.eval(`document.querySelector('.reveal-spread-controls .reveal-choice.no')?.click()`); await sleep(900);
  record('Cascade in the Shared view is drawn on the table in my pile column: the card found above the library, the others to its right', Boolean(cascade?.onTable && cascade.aboveLibrary && cascade.pileRight && cascade.controls) && !(await alice.eval("Boolean(document.querySelector('.reveal-spread'))")), JSON.stringify(cascade));
  // (List 9: "Be able to select multiple cards of other players"; Kevin: "Moving okay too", log entry 430) Bob Ctrl-clicks two of Alice's cards, presses E: both are tapped on
  // her page; then he drags one of them and both move by the same number of cells on her page
  {
    await bob.eval(`document.querySelector('.plane-button[aria-label="See the whole table"]').click()`); await sleep(600);
    // (2026-12-07) Alice's own layer, found by her pill's owner, and any point of a card that is not covered (with four players two of hers lay on one spot, the top one hiding the middle of the other)
    const hers = await bob.eval("(() => { const alice = document.querySelector('#battlefield .plane-pill[data-name=\"Alice\"]')?.dataset.owner; const out = []; for (const c of document.querySelectorAll('#battlefield .plane-layer:not(.mine)[data-owner=\"' + alice + '\"] > .card')) { if (c.classList.contains('notepad')) continue; const r = c.getBoundingClientRect(); for (const [fx, fy] of [[0.5, 0.5], [0.3, 0.3], [0.7, 0.7], [0.3, 0.7], [0.7, 0.3], [0.5, 0.15], [0.5, 0.85]]) { const x = r.left + r.width * fx, y = r.top + r.height * fy; if (document.elementFromPoint(x, y)?.closest('.card') === c) { out.push({ uid: c.dataset.uid, x, y, tapped: c.classList.contains('tapped') }); break; } } } return out.slice(0, 2); })()");
    const ctrlClick = async (at) => { await mouse(bob, 'mouseMoved', at.x, at.y); for (const type of ['mousePressed', 'mouseReleased']) await bob.send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1, modifiers: 2 }); await sleep(150); };
    for (const at of hers) await ctrlClick(at);
    const pickedOnBob = await bob.eval("document.querySelectorAll('#battlefield .plane-layer:not(.mine) > .card.selected').length");
    const ring = await bob.eval("(() => { const c = document.querySelector('#battlefield .plane-layer:not(.mine) > .card.selected'); return c ? getComputedStyle(c).boxShadow : 'none'; })()");
    if (process.argv.includes('--screenshot') && hers[0]) { const shot = await bob.send('Page.captureScreenshot', { format: 'png', clip: { x: hers[0].x - 60, y: hers[0].y - 60, width: 120, height: 120, scale: 4 } }); (await import('node:fs')).writeFileSync('scratch-shared-their-picked.png', Buffer.from(shot.data, 'base64')); }
    record("Bob Ctrl-clicks two of Alice's cards: both are shown picked on his page, with the picked ring", hers.length === 2 && pickedOnBob === 2 && ring !== 'none', JSON.stringify({ hers, pickedOnBob, ring, status: await bob.eval("document.getElementById('status').textContent"), herLayer: await bob.eval("(() => { const alice = document.querySelector('#battlefield .plane-pill[data-name=\"Alice\"]')?.dataset.owner; return [...document.querySelectorAll('#battlefield .plane-layer:not(.mine)[data-owner=\"' + alice + '\"] > .card')].map((c) => { const r = c.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return [c.dataset.uid, c.classList.contains('notepad') ? 'note' : '', Math.round(r.x), Math.round(r.y), Math.round(r.width), top ? (top.closest('[class]')?.className.toString() ?? '').slice(0, 40) + ' < ' + (top.parentElement?.className?.toString() ?? '').slice(0, 30) : 'none']; }); })()"), herOnAlice: await alice.eval("[...document.querySelectorAll('#battlefield > .card')].map((c) => c.dataset.uid)") }));
    await mouse(bob, 'mouseMoved', hers[0]?.x ?? 0, hers[0]?.y ?? 0); await sleep(100);
    await bob.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'e', code: 'KeyE', windowsVirtualKeyCode: 69, text: 'e' }); await bob.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'e', code: 'KeyE', windowsVirtualKeyCode: 69 });
    const uids = JSON.stringify(hers.map((h) => h.uid));
    const want = !hers[0]?.tapped; // (both end the opposite way from the first)
    const bothTapped = await waitFor(async () => (await alice.eval(`${uids}.every((u) => document.querySelector('#battlefield > .card[data-uid="' + u + '"]')?.classList.contains('tapped') === ${want})`)) || null, 15000, 250).catch(() => null);
    record("...he presses E: both are tapped (or both untapped, the opposite of the first) on Alice's own page", Boolean(bothTapped), JSON.stringify({ bob: await bob.eval("document.getElementById('status').textContent") }));
    const cellsOf = () => alice.eval(`${uids}.map((u) => { const c = document.querySelector('#battlefield > .card[data-uid="' + u + '"]'); return c ? [Number(c.dataset.col), Number(c.dataset.row)] : null; })`);
    const before = await cellsOf();
    const from = await cardCentre(bob, `#battlefield .plane-layer:not(.mine) > .card[data-uid="${hers[0]?.uid}"]`);
    const otherSel = `#battlefield .plane-layer:not(.mine) > .card[data-uid="${hers[1]?.uid}"]`;
    const otherFrom = await cardCentre(bob, otherSel);
    let otherDuring = null;
    if (from) { await mouse(bob, 'mouseMoved', from.x, from.y); await sleep(60); await mouse(bob, 'mousePressed', from.x, from.y, 1); for (let n = 1; n <= 12; n++) { await mouse(bob, 'mouseMoved', from.x - 6 * n, from.y + 3 * n, 1); await sleep(20); } await sleep(150); otherDuring = await cardCentre(bob, otherSel); await mouse(bob, 'mouseReleased', from.x - 72, from.y + 36); }
    // (Kevin, 2026-12-06, the open part of log entry 430) while he carries one, the other picked card follows the pointer on his page, by as much
    record('...while he carries one, the other picked card follows the pointer on his page', Boolean(otherFrom && otherDuring) && Math.abs(otherDuring.x - otherFrom.x + 72) <= 4 && Math.abs(otherDuring.y - otherFrom.y - 36) <= 4, JSON.stringify({ otherFrom, otherDuring }));
    const after = await waitFor(async () => { const now = await cellsOf(); return now.every((c, i) => c && before[i] && (c[0] !== before[i][0] || c[1] !== before[i][1])) ? now : null; }, 15000, 250).catch(() => null);
    const same = after && before.every(Boolean) && after[0][0] - before[0][0] === after[1][0] - before[1][0] && after[0][1] - before[0][1] === after[1][1] - before[1][1];
    record("...he drags one of them: both move, by the same number of cells, on Alice's page", Boolean(same), JSON.stringify({ before, after: after ?? await cellsOf(), bob: await bob.eval("document.getElementById('status').textContent") }));
    if (process.argv.includes('--screenshot')) await bob.screenshot('scratch-shared-their-group.png');
    await bob.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await bob.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(200);
    record('...and Escape lets the group go', (await bob.eval("document.querySelectorAll('#battlefield .plane-layer > .card.selected').length")) === 0);
  }
  if (process.argv.includes('--batch4')) {
    // (log entry 426, List 9: "another player dragged my card to my graveyard but it didn't work") Bob drags one of Alice's cards onto HER graveyard: it goes there on her page
    await bob.eval(`document.querySelector('.plane-button[aria-label="See the whole table"]').click()`); await sleep(600);
    const theirs = await bob.eval("(() => { for (const c of document.querySelectorAll('#battlefield .plane-layer:not(.mine) > .card')) { const r = c.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; if (document.elementFromPoint(x, y)?.closest('.card') === c) return { uid: c.dataset.uid, owner: c.closest('.plane-layer').dataset.owner, x, y }; } return null; })()");
    const grave = theirs ? await bob.eval(`(() => { const r = document.querySelector('#battlefield .opp-pile[data-owner="${theirs.owner}"][data-zone="graveyard"]')?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; })()`) : null;
    const graveBefore = Number(await alice.eval("document.getElementById('pile-graveyard').dataset.count"));
    if (theirs && grave) { await mouse(bob, 'mouseMoved', theirs.x, theirs.y); await sleep(60); await mouse(bob, 'mousePressed', theirs.x, theirs.y, 1); for (let n = 1; n <= 16; n++) { await mouse(bob, 'mouseMoved', theirs.x + ((grave.x - theirs.x) * n) / 16, theirs.y + ((grave.y - theirs.y) * n) / 16, 1); await sleep(20); } await sleep(200); await mouse(bob, 'mouseReleased', grave.x, grave.y); }
    const arrived = await waitFor(async () => (Number(await alice.eval("document.getElementById('pile-graveyard').dataset.count")) === graveBefore + 1 && !(await alice.eval(`Boolean(document.querySelector('#battlefield > .card[data-uid="${theirs?.uid}"]'))`)) ? true : null), 15000, 250).catch(() => null);
    const firstDrop = Boolean(arrived);
    record("Bob drags Alice's card onto her graveyard: her page puts it there and says who did",Boolean(arrived) && /Bob put .+ in your graveyard\./.test(await alice.eval("document.getElementById('status').textContent")), JSON.stringify({ theirs, grave, graveBefore, now: await alice.eval("document.getElementById('pile-graveyard').dataset.count"), bob: await bob.eval("document.getElementById('status').textContent"), alice: await alice.eval("document.getElementById('status').textContent") }));
    // (log entry 506) the same move a second time: Alice's Undo brings the card back, and Bob drops it on her graveyard again. Her page used to remember the first move for the
    // whole match and skip this one.
    if (firstDrop) {
      await alice.eval(`document.getElementById('undo').click()`);
      const back = await waitFor(async () => (await bob.eval(`(() => { const c = document.querySelector('#battlefield .plane-layer:not(.mine) > .card[data-uid="${theirs.uid}"]'); if (!c) return null; const r = c.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; return document.elementFromPoint(x, y)?.closest('.card') === c ? { x, y } : null; })()`)), 15000, 250).catch(() => null);
      if (back) { await mouse(bob, 'mouseMoved', back.x, back.y); await sleep(60); await mouse(bob, 'mousePressed', back.x, back.y, 1); for (let n = 1; n <= 16; n++) { await mouse(bob, 'mouseMoved', back.x + ((grave.x - back.x) * n) / 16, back.y + ((grave.y - back.y) * n) / 16, 1); await sleep(20); } await sleep(200); await mouse(bob, 'mouseReleased', grave.x, grave.y); }
      const again = back && await waitFor(async () => (Number(await alice.eval("document.getElementById('pile-graveyard').dataset.count")) === graveBefore + 1 && !(await alice.eval(`Boolean(document.querySelector('#battlefield > .card[data-uid="${theirs.uid}"]'))`)) ? true : null), 15000, 250).catch(() => null);
      record("Alice's Undo brings it back, and Bob drops the same card on her graveyard again: her page carries it out again", Boolean(again), JSON.stringify({ back, now: await alice.eval("document.getElementById('pile-graveyard').dataset.count"), status: await alice.eval("document.getElementById('status').textContent") }));
    }
    // (log entry 425) Bob opens Counters... for Alice and gives her a poison counter: her own page shows it
    const plate = await bob.eval("(() => { const r = document.querySelector('#battlefield .plane-pill[data-name=\"Alice\"] .plate-dot').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()");
    await mouse(bob, 'mouseMoved', plate.x, plate.y); await sleep(150); await bob.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: plate.x, y: plate.y, button: 'right', buttons: 2, clickCount: 1 }); await bob.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: plate.x, y: plate.y, button: 'right', buttons: 0, clickCount: 1 }); await sleep(300);
    await bob.eval("[...document.querySelectorAll('[role=menuitem]')].find((b) => b.textContent.trim() === 'Counters...')?.click()"); await sleep(300);
    const before = await alice.eval("(() => [...document.querySelectorAll('.plane-pill.mine .counter-chip')].map((c) => c.textContent).join('|'))()");
    await bob.eval("(() => { const row = [...document.querySelectorAll('.counter-panel .cp-row')].find((r) => r.querySelector('.cp-label').textContent === 'Poison'); row?.querySelector('.cp-count')?.click(); })()");
    const got = await waitFor(async () => { const t = await alice.eval("(() => [...document.querySelectorAll('.plane-pill.mine .counter-chip')].map((c) => c.textContent).join('|'))()"); return t !== before && /1/.test(t) ? t : null; }, 15000, 250).catch(() => null);
    record("Bob gives Alice a poison counter from her counters panel: her own pill shows it", Boolean(got), JSON.stringify({ before, got, bob: await bob.eval("document.getElementById('status').textContent") }));
  }
  { // Snap to other cards (Settings, off by default; log entry 441), on the shared table: Alice plays a card from her hand one column right of her Grizzly Bears and lower down;
    // with snap on it lands in the Bears' column, the guide is gone afterwards, and Bob sees it there
    await alice.eval(`document.getElementById('snap-cards').click()`);
    const bearsCell = bears && await placeOf(alice, bears.uid);
    const card = await alice.eval(`(() => { const c = document.querySelector('#hand > .card'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: Math.min(r.top + 30, innerHeight - 8), uid: c.dataset.uid }; })()`);
    let guideSeen = null;
    if (bearsCell && card) {
      // (the screen point of the middle of a card's block, from a probe box put in the board's own grid: right at any zoom and turn, which cellPoint is not after the quarter turns above)
      const to = await alice.eval(`(() => { const b = document.getElementById('battlefield'); const p = document.createElement('div'); p.style.cssText = 'grid-column: ${bearsCell[0] + 2} / span 7; grid-row: ${bearsCell[1] + 15} / span 10; visibility: hidden; pointer-events: none;'; b.append(p); const r = p.getBoundingClientRect(); p.remove(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      await mouse(alice, 'mouseMoved', card.x, card.y); await sleep(60); await mouse(alice, 'mousePressed', card.x, card.y, 1);
      for (let n = 1; n <= 14; n++) { await mouse(alice, 'mouseMoved', card.x + ((to.x - card.x) * n) / 14, card.y + ((to.y - card.y) * n) / 14, 1); await sleep(16); }
      await sleep(250);
      guideSeen = await alice.eval(`document.querySelectorAll('#battlefield > .snap-guide[data-axis="x"]').length`);
      if (process.argv.includes('--screenshot')) { // (a close-up of the Bears, the carried card and the guide: the table is zoomed far out here)
        const box = await alice.eval(`(() => { const rs = [document.querySelector('#battlefield > .card[data-uid="${bears.uid}"]'), document.querySelector('.drag-ghost'), document.querySelector('#battlefield > .snap-guide')].filter(Boolean).map((e) => e.getBoundingClientRect()); const l = Math.min(...rs.map((r) => r.left)) - 30; const t = Math.min(...rs.map((r) => r.top)) - 30; return { x: Math.max(0, l), y: Math.max(0, t), width: Math.max(...rs.map((r) => r.right)) + 30 - l, height: Math.max(...rs.map((r) => r.bottom)) + 30 - t }; })()`);
        await alice.screenshot('scratch-shared-snap.png', { clip: { ...box, scale: 4 } });
      }
      await mouse(alice, 'mouseReleased', to.x, to.y); await sleep(800);
    }
    const landed = card && await placeOf(alice, card.uid);
    const onBob = landed && await waitFor(async () => { const p = await bob.eval(`(() => { const c = document.querySelector('#battlefield .plane-layer > .card[data-uid="${card.uid}"]'); return c ? [Number(c.dataset.col), Number(c.dataset.row)] : null; })()`); return p && p[0] === landed[0] ? p : null; }, 15000, 250).catch(() => null);
    record('Snap to other cards on, Alice drops a card one column off her Grizzly Bears: a guide shows while she carries it, it lands in their column, and Bob sees it there', Boolean(bearsCell && landed && onBob) && guideSeen === 1 && landed[0] === bearsCell[0] && (await alice.eval(`document.querySelectorAll('.snap-guide').length`)) === 0, JSON.stringify({ bearsCell, landed, onBob, guideSeen }));
    await alice.eval(`document.getElementById('snap-cards').click()`); // (off again)
  }
  { // the hand card size of each view (Kevin, 2026-12-06, entry 444: "Shared view default should be 130%")
    const scale = await alice.eval(`document.body.style.getPropertyValue('--hand-scale')`);
    record("Alice's hand cards are the Shared view's own size, 130%", scale === '1.3', scale);
    await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 300, y: 5 }); await sleep(900); // (the pointer away: the hand rests)
    const rest = await alice.eval("(() => { const cs = [...document.querySelectorAll('#hand > .card')]; const card = cs[Math.floor(cs.length / 2)]; const slider = document.getElementById('hand-rest'); if (!card || !slider) return null; const r = card.getBoundingClientRect(); const box = document.getElementById('hand').getBoundingClientRect(); return { cards: cs.length, scale: document.body.style.getPropertyValue('--hand-scale'), want: Number(slider.value) / 100, shown: Math.round(((box.bottom - r.top) / r.height) * 100) / 100 }; })()");
    record("...and her resting hand shows the share of a card the Resting hand setting says (entry 445)", Boolean(rest) && Math.abs(rest.shown - rest.want) <= 0.02, JSON.stringify(rest));
  }
  { // Zooming while a card is carried (Kevin, 2026-12-06, entry 443: "i hold and drag a card and while im holding onto it, i zoom out; the card is still large comparatively ... this also messes up
    // releasing the card"): Alice zooms in on her Grizzly Bears, picks them up, zooms out with the wheel without moving the mouse, and lets go there
    const bearsAt = async () => alice.eval(`(() => { const c = document.querySelector('#battlefield > .card[data-uid="${bears?.uid}"]'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    let seen = null;
    await alice.eval(`document.querySelector('.plane-button[aria-label="See the whole table"]').click()`); await sleep(600); // (the whole table: earlier steps leave the camera where the Bears may be off screen)
    await alice.eval(`document.querySelector('.actions-panel').style.visibility = 'hidden'`); // (an earlier step leaves the floating bar over the table, and the wheel over the bar does not zoom)
    const first = bears && await bearsAt();
    if (first) {
      await alice.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: first.x, y: first.y, deltaX: 0, deltaY: -900 }); await sleep(300); // (to about 60%: at 16% the Bears are 25 pixels wide)
      const at = await bearsAt();
      await mouse(alice, 'mouseMoved', at.x, at.y); await sleep(60); await mouse(alice, 'mousePressed', at.x, at.y, 1);
      for (let n = 1; n <= 6; n++) { await mouse(alice, 'mouseMoved', at.x + 4 * n, at.y + 3 * n, 1); await sleep(16); }
      const p = { x: at.x + 24, y: at.y + 18 };
      const before = await alice.eval(`document.querySelector('.plane-zoom').textContent`);
      const started = await alice.eval(`(() => { return Boolean(document.querySelector('.drag-ghost')); })()`); // (the drag is under way before the wheel)
      await alice.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: p.x, y: p.y, deltaX: 0, deltaY: 400, button: 'left', buttons: 1 }); await sleep(300);
      seen = await alice.eval(`(() => { const g = document.querySelector('.drag-ghost')?.getBoundingClientRect(); const h = document.querySelector('.cell-highlight'); const hr = h && !h.hidden ? h.getBoundingClientRect() : null; const c = document.querySelector('#battlefield > .card[data-uid="${bears.uid}"]').getBoundingClientRect(); return { zoom: document.querySelector('.plane-zoom').textContent, ghost: g ? [Math.round(g.width), Math.round(g.height), Math.round(g.left + g.width / 2), Math.round(g.top + g.height / 2)] : null, card: [Math.round(c.width), Math.round(c.height)], outline: hr ? [Math.round(hr.left + hr.width / 2), Math.round(hr.top + hr.height / 2), Math.max(hr.width, hr.height)] : null, cell: h ? [Number(h.dataset.col), Number(h.dataset.row)] : null }; })()`);
      seen.before = before; seen.started = started; seen.bears = bears.uid;
      if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-shared-zoom-carry.png');
      await mouse(alice, 'mouseReleased', p.x, p.y); await sleep(800);
    }
    await alice.eval(`document.querySelector('.actions-panel').style.visibility = ''`);
    const landed = bears && await placeOf(alice, bears.uid);
    const near = (a, b, d) => Math.abs(a - b) <= d;
    const cellPx = seen?.outline ? seen.outline[2] / 10 : 0; // (a card's block is 10 cells on its long side)
    record('zoomed in, Alice picks up her Grizzly Bears and zooms out with the wheel: the picture shrinks with the table, stays over its outline, and lands on that outline when let go', Boolean(seen?.ghost && seen.outline && landed) && seen.zoom !== seen.before && near(seen.ghost[0], seen.card[0], 2) && near(seen.ghost[1], seen.card[1], 2) && near(seen.ghost[2], seen.outline[0], cellPx * 1.5) && near(seen.ghost[3], seen.outline[1], cellPx * 1.5) && landed[0] === seen.cell[0] && landed[1] === seen.cell[1], JSON.stringify({ seen, landed }));
  }
  { // Death and exile (2026-12-08): Bob puts a card into his graveyard; on Alice's plane (motion on) a ghost starts where his card was; Bob (reduced motion) sees none
    await alice.eval(`document.querySelector('.plane-button[aria-label="See the whole table"]')?.click()`); await sleep(600);
    await alice.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    for (const page of [alice, bob]) await page.eval("window.__ghosts = []; new MutationObserver((list) => { for (const m of list) for (const n of m.addedNodes) if (n.classList?.contains('vfx-ghost')) { const r = n.getBoundingClientRect(); window.__ghosts.push({ kind: n.className, picture: Boolean(n.querySelector('img')?.getAttribute('src')), at: [r.left + r.width / 2, r.top + r.height / 2] }); } }).observe(document.body, { childList: true, subtree: true })");
    const bobOwn = () => bob.eval(`[...document.querySelectorAll('#battlefield > .card')].map((c) => c.dataset.uid)`);
    const had = await bobOwn();
    await play(bob);
    const newest = await waitFor(async () => (await bobOwn()).find((uid) => !had.includes(uid)) ?? null, 15000, 250).catch(() => null);
    const theirs = `#battlefield .plane-layer > .card[data-uid="${newest}"]`;
    const shownOnAlice = newest && await waitFor(async () => (await cardCentre(alice, theirs)) ?? null, 15000, 250).catch(() => null);
    await sleep(600);
    const was = shownOnAlice && await cardCentre(alice, theirs);
    await bob.eval(`document.querySelector('#battlefield > .card[data-uid="${newest}"]')?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 600, clientY: 400 }))`); await sleep(200);
    const died = await bob.eval(`(() => { const b = [...document.querySelectorAll('[role="menuitem"]')].find((b) => b.textContent.trim() === 'Graveyard'); if (!b) return false; b.click(); return true; })()`);
    await waitFor(async () => (await alice.eval('window.__ghosts.length')) || null, 15000, 50).catch(() => 0);
    await sleep(1500);
    const ghosts = { alice: await alice.eval('window.__ghosts'), bob: await bob.eval('window.__ghosts'), aliceLeft: await alice.eval("document.querySelectorAll('.vfx-ghost, .vfx-ember').length") };
    const g = ghosts.alice[0];
    record("in the Shared view, Bob puts a card into his graveyard: on Alice's plane (motion on) one ghost with its picture starts where his card was, Bob (reduced motion) sees none, and nothing is left after", Boolean(newest && was) && died && ghosts.alice.length === 1 && !/exile/.test(g.kind) && g.picture && Math.hypot(g.at[0] - was.x, g.at[1] - was.y) <= 3 && ghosts.bob.length === 0 && ghosts.aliceLeft === 0, JSON.stringify({ newest, was, died, ...ghosts }));
    await alice.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  }
  { // The Monarch token in the Shared view (Kevin, 2026-12-08): the player whose home it is over is the Monarch; asking for a second one moves the one that is out to the pointer
    const uidOf = async (page) => (await authOf(page)).uid;
    const monarchOf = async (page) => (await rest('GET', `tables/${code}/public/${await uidOf(page)}/pc/monarch`, aliceAuth.token)).json ?? null;
    const monarchCount = async () => { let n = 0; for (const page of [alice, bob]) n += Object.values((await rest('GET', `tables/${code}/public/${await uidOf(page)}/battlefield`, aliceAuth.token)).json ?? {}).filter((card) => card?.n === 'The Monarch').length; return n; };
    // (2026-12-08) whole pixels, 8 px clear all round: a point on a card's rounded corner read as empty here, and the real click, on whole pixels, hit the card (End combat opened the Day card's menu)
    const emptyIn = (page, name) => page.eval(`(() => { const home = document.querySelector('#battlefield .plane-home[data-name="${name}"]'); if (!home) return null; const r = home.getBoundingClientRect(); for (let fy = 0.3; fy < 0.9; fy += 0.15) for (let fx = 0.2; fx < 0.9; fx += 0.1) { const x = Math.round(r.left + fx * r.width), y = Math.round(r.top + fy * r.height); const clear = (px, py) => { const el = document.elementFromPoint(px, py); return Boolean(el && el.closest('#battlefield') && !el.closest('.card, button, .plane-pill, .plane-hand, .plane-piles, .plane-centre')); }; if ([[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]].every(([dx, dy]) => clear(x + dx, y + dy))) return { x, y }; } return null; })()`);
    const makeMonarchAt = async (page, name, tokenName = 'The Monarch') => { // (tokenName: the day-and-night step below makes Day with it)
      await page.eval(`document.querySelector('.plane-button[aria-label="See the whole table"]')?.click()`); await sleep(500);
      const at = await emptyIn(page, name);
      if (!at) return 'no empty spot';
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y, button: 'none', buttons: 0 });
      await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: at.x, y: at.y, button: 'right', buttons: 2, clickCount: 1 });
      await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: at.x, y: at.y, button: 'right', buttons: 0, clickCount: 1 });
      await sleep(300);
      const opened = await page.eval(`(() => { const b = [...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === 'Create token...'); if (!b) return false; b.click(); return true; })()`);
      if (!opened) return 'no Create token';
      await waitFor(async () => ((await page.eval(`document.querySelectorAll('.token-tile').length`)) > 0) || null, 15000, 100).catch(() => {});
      await page.eval(`(() => { const f = document.querySelector('.picker-filter'); f.value = ${JSON.stringify(tokenName)}; f.dispatchEvent(new Event('input', { bubbles: true })); })()`); // (it is not among the common tokens: the search finds it, as a player would)
      await waitFor(async () => (await page.eval(`[...document.querySelectorAll('.token-tile')].some((tile) => tile.querySelector('strong')?.textContent === ${JSON.stringify(tokenName)})`)) || null, 10000, 100).catch(() => {});
      const clicked = await page.eval(`(() => { const t = [...document.querySelectorAll('.token-tile')].find((tile) => tile.querySelector('strong')?.textContent === ${JSON.stringify(tokenName)}); if (!t) return false; t.click(); return true; })()`);
      await sleep(300);
      const said = await page.eval(`document.querySelector('.picker-message')?.textContent ?? ''`);
      await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(200);
      return clicked ? said : 'no Monarch tile';
    };
    const aliceSaid = await makeMonarchAt(alice, 'Alice');
    const aliceRules = await waitFor(async () => ((await monarchOf(alice)) === 1 && (await monarchCount()) === 1) || null, 20000, 250).catch(() => false);
    record('in the Shared view Alice makes The Monarch in her home: she is the Monarch', Boolean(aliceRules) && (await monarchOf(bob)) === null, JSON.stringify({ aliceSaid, alice: await monarchOf(alice), bob: await monarchOf(bob), tokens: await monarchCount() }));
    const asked = bob.dialogs.length;
    const bobSaid = await makeMonarchAt(bob, 'Bob');
    const moved = await waitFor(async () => ((await monarchOf(bob)) === 1 && (await monarchOf(alice)) === null) || null, 20000, 250).catch(() => false);
    record("Bob asks for a second one in his home: he is told it is out and asked; yes moves Alice's token to his pointer, so he is the Monarch and she is not, one token on the table", bobSaid === 'The Monarch is already out.' && bob.dialogs.slice(asked).some((d) => /already out/.test(d) && /Alice's board/.test(d)) && Boolean(moved) && (await monarchCount()) === 1, JSON.stringify({ bobSaid, dialogs: bob.dialogs.slice(asked), alice: await monarchOf(alice), bob: await monarchOf(bob), tokens: await monarchCount() }));
    if (process.argv.includes('--screenshot')) await bob.screenshot('scratch-shared-monarch.png');
    // Day and night in the Shared view (Kevin, 2026-12-08): Alice makes the Day/Night token in her home, and both tables are lit by day; nothing is asked (no daybound cards)
    const dayFrom = [alice.dialogs.length, bob.dialogs.length];
    const daySaid = await makeMonarchAt(alice, 'Alice', 'Day');
    const lit = await waitFor(async () => ((await alice.eval("document.body.dataset.light ?? ''")) === 'day' && (await bob.eval("document.body.dataset.light ?? ''")) === 'day') || null, 20000, 250).catch(() => false);
    record('in the Shared view Alice makes the Day/Night token: both tables are lit by day, and nothing is asked', Boolean(lit) && alice.dialogs.length === dayFrom[0] && bob.dialogs.length === dayFrom[1], JSON.stringify({ daySaid, alice: await alice.eval("document.body.dataset.light ?? ''"), bob: await bob.eval("document.body.dataset.light ?? ''") }));
    if (process.argv.includes('--screenshot')) { await sleep(1600); await bob.screenshot('scratch-shared-day.png'); }
    // Combat lanes in the Shared view (Kevin, 2026-12-08: "Do combat lanes, curious how that would look."): Alice points at a card of hers and presses A, which attacks Bob, her only
    // opponent. After the paste both pages draw the lane to Bob's life pill on the table, and End combat clears it; before it, the database refuses and Alice is told so.
    const [aliceUid, bobUid] = [await uidOf(alice), await uidOf(bob)];
    await alice.eval(`document.querySelector('.plane-button[aria-label="See the whole table"]')?.click()`); await sleep(500);
    const attacker = await alice.eval(`(() => { const c = [...document.querySelectorAll('#battlefield > .card')].find((e) => !/^(The Monarch|Day)/.test(e.getAttribute('aria-label') ?? '')); if (!c) return null; const r = c.getBoundingClientRect(); return { uid: c.dataset.uid, x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    const atkOf = async () => (await rest('GET', `tables/${code}/public/${aliceUid}/atk`, aliceAuth.token)).json;
    const laneOn = (page) => page.eval(`(() => { const g = document.querySelector('.combat-lane[data-owner="${aliceUid}"][data-target="${bobUid}"]'); return Boolean(g && !g.classList.contains('lane-gone') && g.querySelector('.combat-lane-body').getAttribute('d')); })()`);
    if (attacker) {
      await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: attacker.x, y: attacker.y, button: 'none', buttons: 0 }); await sleep(150);
      await alice.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'a', code: 'KeyA', text: 'a', windowsVirtualKeyCode: 65 }); await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65 });
    }
    let laneSeen = null;
    const laneOutcome = attacker && await waitFor(async () => {
      if (/database rules need updating/.test(await alice.eval(`document.getElementById('status').textContent`))) return 'unpublished';
      laneSeen = { stored: (await atkOf())?.a?.[attacker.uid] ?? null, lanes: [await laneOn(alice), await laneOn(bob)], tag: await bob.eval(`document.querySelector('.attack-tag[data-target="${bobUid}"]:not([hidden])')?.getAttribute('aria-label') ?? null`), ring: await bob.eval(`Boolean(document.querySelector('#battlefield .plane-layer > .card[data-uid="${attacker.uid}"].attacking'))`) };
      return laneSeen.stored === bobUid && laneSeen.lanes.every(Boolean) && /^Attacked/.test(laneSeen.tag ?? '') && laneSeen.ring ? 'published' : null;
    }, 20000, 150).catch(() => null);
    if (laneOutcome === 'unpublished') {
      console.log('NOTE  rules batch 5 is not published yet: the next check is the "before the paste" one.');
      record('(before the paste) in the Shared view Alice points at her card and presses A: the database refuses it, she is told so, and nothing is stored or drawn', (await atkOf()) === null && !(await laneOn(alice)) && !(await laneOn(bob)), JSON.stringify({ attacker, alice: await alice.eval(`document.getElementById('status').textContent`) }));
      if (process.argv.includes('--screenshot')) { // (the look only: a lane drawn on Alice's page by the page's own module, since a real one needs the paste)
        await alice.eval(`import('/src/combat-lanes.js').then((m) => m.mountCombatLanes({ lanes: () => [{ owner: '${aliceUid}', target: { owner: '${bobUid}' }, text: '${bobUid}', cards: ['${attacker.uid}'] }], cardEl: (o, u) => document.querySelector('#battlefield > .card[data-uid="' + u + '"]'), playerEl: () => document.querySelector('#battlefield .plane-pill[data-owner="${bobUid}"]'), colorOf: () => getComputedStyle(document.body).getPropertyValue('--accent'), powerOf: () => 2, blocks: () => [] }).sync())`);
        await sleep(600); await alice.screenshot('scratch-shared-combat-look.png');
      }
    } else {
      if (process.argv.includes('--screenshot')) { await sleep(500); await bob.screenshot('scratch-shared-combat.png'); }
      record('in the Shared view Alice points at her card and presses A: it attacks Bob, and both pages draw the lane to his life pill with its words and ring her card', laneOutcome === 'published', JSON.stringify({ attacker, laneOutcome, laneSeen }));
      // (Kevin, 2026-12-09, log entry 484) attacking taps the attacker, except with vigilance; the words say which
      const tappedOf = (uid) => alice.eval(`Boolean(document.querySelector('#battlefield > .card[data-uid="${uid}"]')?.classList.contains('tapped'))`);
      const statusOf = () => alice.eval(`document.getElementById('status').textContent`);
      const firstSaid = await statusOf(); const firstTapped = await tappedOf(attacker.uid);
      const firstWay = / Tapped./.test(firstSaid) ? 'tapped' : /already tapped/.test(firstSaid) ? 'already' : /Vigilance/.test(firstSaid) ? 'vigilance' : null;
      record('...attacking taps her card (or the words say it has vigilance or was already tapped)', firstWay === 'vigilance' ? !firstTapped : Boolean(firstWay) && firstTapped, JSON.stringify({ firstSaid, firstTapped }));
      // (Kevin, 2026-12-08) one arrow for each attacking card, each head pointing at what it attacks, and an arrow follows its card while it is dragged
      const second = await alice.eval(`(() => { const c = [...document.querySelectorAll('#battlefield > .card')].find((e) => e.dataset.uid !== '${attacker.uid}' && !/^(The Monarch|Day)/.test(e.getAttribute('aria-label') ?? '')); if (!c) return null; const r = c.getBoundingClientRect(); return { uid: c.dataset.uid, x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      if (second) { await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: second.x, y: second.y, button: 'none', buttons: 0 }); await sleep(150); await alice.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'a', code: 'KeyA', text: 'a', windowsVirtualKeyCode: 65 }); await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65 }); }
      // each arrow's shape as drawn: its tip, the middle of its head's base (the head points from there to the tip) and its first point (the tail, on the card)
      const arrowsOn = (page) => page.eval(`(() => [...document.querySelectorAll('.combat-lane[data-owner="${aliceUid}"][data-target="${bobUid}"]:not(.lane-gone)')].map((g) => {
        const p = (g.querySelector('.combat-lane-body').getAttribute('d') ?? '').replace(/^M /, '').replace(/ Z$/, '').split(' L ').map((pair) => pair.split(' ').map(Number)); const n = (p.length - 3) / 2;
        return { card: g.dataset.card, tail: p[0], tip: p[n + 1], base: [(p[n - 1][0] + p[n + 3][0]) / 2, (p[n - 1][1] + p[n + 3][1]) / 2] }; }))()`);
      const two = await waitFor(async () => { const list = await arrowsOn(bob); return list.length === 2 ? list : null; }, 15000, 200).catch(() => null) ?? await arrowsOn(bob);
      const pillBox = await bob.eval(`(() => { const b = document.querySelector('#battlefield .plane-pill[data-owner="${bobUid}"]')?.getBoundingClientRect(); return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2, left: b.left, right: b.right, top: b.top, bottom: b.bottom } : null; })()`);
      const deg = (dx, dy) => Math.atan2(dy, dx) * 180 / Math.PI; const turnBy = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
      const aims = (two ?? []).map((one) => pillBox ? Math.round(turnBy(deg(one.tip[0] - one.base[0], one.tip[1] - one.base[1]), deg(pillBox.x - one.tip[0], pillBox.y - one.tip[1]))) : null);
      const apart = two?.length === 2 ? Math.round(Math.hypot(two[0].tip[0] - two[1].tip[0], two[0].tip[1] - two[1].tip[1])) : 0;
      record("Alice attacks with a second card: Bob's page draws two arrows, one from each card, that end apart, each head pointing at Bob's life pill", Boolean(second) && two?.length === 2 && apart > 4 && aims.every((a) => a !== null && a < 8), JSON.stringify({ second: second?.uid, arrows: two?.length, apart, aims, pill: Boolean(pillBox) }));
      if (process.argv.includes('--screenshot')) { await sleep(400); await bob.screenshot('scratch-shared-arrows-far.png'); for (let i = 0; i < 4; i++) { await bob.eval(`[...document.querySelectorAll('.plane-button')].find((b) => b.textContent.trim() === '+')?.click()`); await sleep(200); } await sleep(600); await bob.screenshot('scratch-shared-arrows-near.png'); await bob.eval(`[...document.querySelectorAll('.plane-button')].find((b) => b.textContent.trim() === 'Fit')?.click()`); await sleep(400); }
      // dragging an attacker: its arrow starts at the copy that follows the pointer
      const held = await alice.eval(`(() => { const r = document.querySelector('#battlefield > .card[data-uid="${attacker.uid}"]')?.getBoundingClientRect(); return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; })()`);
      let follow = null;
      if (held) {
        await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: held.x, y: held.y, button: 'none', buttons: 0 });
        await alice.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: held.x, y: held.y, button: 'left', buttons: 1, clickCount: 1 });
        for (let i = 1; i <= 6; i++) { await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: held.x - 12 * i, y: held.y - 8 * i, button: 'left', buttons: 1 }); await sleep(40); }
        await sleep(250);
        follow = await alice.eval(`(() => { const ghost = document.querySelector('.plane-ghost, .drag-ghost'); const g = document.querySelector('.combat-lane[data-card="${attacker.uid}"]:not(.lane-gone)'); if (!ghost || !g) return { ghost: Boolean(ghost), arrow: Boolean(g) }; const r = ghost.getBoundingClientRect(); const first = (g.querySelector('.combat-lane-body').getAttribute('d') ?? '').replace(/^M /, '').split(' L ')[0].split(' ').map(Number); return { off: Math.round(Math.hypot(first[0] - (r.x + r.width / 2), first[1] - (r.y + r.height / 2))) }; })()`);
        for (let i = 5; i >= 0; i--) { await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: held.x - 12 * i, y: held.y - 8 * i, button: 'left', buttons: 1 }); await sleep(40); }
        await alice.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: held.x, y: held.y, button: 'left', buttons: 0, clickCount: 1 }); await sleep(400);
      }
      // an attacking card floats a little above the table with a shadow under it, and bobs while motion is allowed (Bob's page: motion on for this look only)
      await bob.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] }); await sleep(300);
      const floating = await bob.eval(`(() => { const face = document.querySelector('.card.attacking > .face'); if (!face) return null; const s = getComputedStyle(face); return { lift: s.translate, bob: s.animationName, shadow: s.boxShadow.includes('22px') }; })()`);
      await bob.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); await sleep(200);
      const resting = await bob.eval(`getComputedStyle(document.querySelector('.card.attacking > .face')).animationName`);
      record('an attacking card floats with a shadow under it and bobs when motion is allowed, and holds still when it is not', Boolean(floating) && floating.lift !== 'none' && floating.bob === 'attack-hover' && floating.shadow && resting === 'none', JSON.stringify({ floating, resting }));
      record("while Alice drags an attacking card, its arrow starts at the copy that follows her pointer", Number.isFinite(follow?.off) && follow.off <= 3, JSON.stringify(follow));
      const spot = await emptyIn(alice, 'Alice');
      if (spot) { await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: spot.x, y: spot.y, button: 'none', buttons: 0 }); await alice.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: spot.x, y: spot.y, button: 'right', buttons: 2, clickCount: 1 }); await alice.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: spot.x, y: spot.y, button: 'right', buttons: 0, clickCount: 1 }); await sleep(300); }
      const menuSeen = await alice.eval(`({ title: document.querySelector('.card-menu .card-menu-title, .card-menu h2, .card-menu [class*="title"]')?.textContent ?? null, items: [...document.querySelectorAll('.card-menu [role="menuitem"]')].map((x) => x.textContent.trim()), under: (() => { const e = document.elementFromPoint(${spot?.x ?? 0}, ${spot?.y ?? 0}); return e ? e.tagName + '.' + [...e.classList].join('.') : null; })() })`);
      if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-shared-end-combat.png');
      const endItem = await alice.eval(`(() => { const b = [...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === 'End combat'); if (!b) return false; b.click(); return true; })()`);
      const ended = await waitFor(async () => ((await atkOf()) === null && !(await laneOn(alice)) && !(await laneOn(bob))) || null, 15000, 150).catch(() => false);
      record('in the Shared view Alice picks End combat from the table: the lane goes on both pages and nothing is stored', Boolean(spot) && endItem && Boolean(ended), JSON.stringify({ spot, endItem, menuSeen, stored: await atkOf() }));
      // taking an attack back untaps the card the attack tapped (End combat does not: in a real game attackers stay tapped)
      let takenBack = null;
      if (firstWay === 'tapped') {
        const stillTapped = await tappedOf(attacker.uid);
        const at = await alice.eval(`(() => { const r = document.querySelector('#battlefield > .card[data-uid="${attacker.uid}"]')?.getBoundingClientRect(); return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; })()`);
        const pressA = async () => { await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y, button: 'none', buttons: 0 }); await sleep(150); await alice.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'a', code: 'KeyA', text: 'a', windowsVirtualKeyCode: 65 }); await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65 }); };
        if (at) { await pressA(); await waitFor(async () => ((await atkOf())?.a?.[attacker.uid] ? true : null), 15000, 150).catch(() => null); await pressA(); await waitFor(async () => ((await atkOf()) === null ? true : null), 15000, 150).catch(() => null); await sleep(300); }
        takenBack = { stillTapped, said: await statusOf(), tapped: await tappedOf(attacker.uid) };
      }
      record('...after End combat her card stays tapped; she attacks with it again and takes that back: it untaps', firstWay !== 'tapped' || (takenBack?.stillTapped && /stopped attacking. Untapped./.test(takenBack.said) && takenBack.tapped === false), JSON.stringify({ firstWay, takenBack }));
    }
  }
  { // (rules batches 7 and 6, the two-browser checks left open in log entries 488 and 525) phasing, then the dungeon chip, the Others line and the Ring-bearer badge
    const escape = async (page) => { await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(200); };
    await escape(alice); await escape(bob);
    await alice.eval(`document.querySelector('.plane-button[aria-label="Go to your area"]')?.click()`); await sleep(500);
    await bob.eval(`document.querySelector('.plane-button[aria-label="See the whole table"]')?.click()`); await sleep(500);
    const pressLine = async (label) => { const p = await alice.eval(`(() => { const b = [...document.querySelectorAll('.card-menu [role="menuitem"]')].filter((x) => !x.closest('[hidden]')).find((x) => x.textContent.replace(String.fromCharCode(0x25b8), '').trim().startsWith(${JSON.stringify(label)})); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`); if (!p) return false; await mouse(alice, 'mouseMoved', p.x, p.y); await mouse(alice, 'mousePressed', p.x, p.y, 1); await mouse(alice, 'mouseReleased', p.x, p.y); await sleep(300); return true; };
    const phaseCard = await alice.eval(`(() => { const c = [...document.querySelectorAll('#battlefield > .card')].find((each) => !each.classList.contains('notepad')); if (!c) return null; const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width * 0.6, clientY: r.y + r.height * 0.2 })); return c.dataset.uid; })()`); await sleep(300);
    const outPressed = Boolean(phaseCard) && await pressLine('Card state') && await pressLine('Phase out');
    const bobPhased = (want) => bob.eval(`document.querySelector('#battlefield .plane-layer:not(.mine) > .card[data-uid="${phaseCard}"]')?.classList.contains('phased') === ${want}`);
    const outSeen = outPressed && await waitFor(async () => (await bobPhased(true)) || null, 15000, 250).catch(() => false);
    record("Alice phases out her card from Card state, and Bob sees it phased out", Boolean(outSeen), JSON.stringify({ phaseCard, outPressed, mine: await alice.eval(`document.querySelector('#battlefield > .card[data-uid="${phaseCard}"]')?.className ?? null`), status: await alice.eval("document.getElementById('status').textContent") }));
    if (process.argv.includes('--screenshot')) await bob.screenshot('scratch-shared-phased.png');
    await alice.eval(`(() => { const c = document.querySelector('#battlefield > .card[data-uid="${phaseCard}"]'); if (!c) return; const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width * 0.6, clientY: r.y + r.height * 0.2 })); })()`); await sleep(300);
    const inPressed = await pressLine('Card state') && await pressLine('Phase in');
    const inSeen = inPressed && await waitFor(async () => (await bobPhased(false)) || null, 15000, 250).catch(() => false);
    record('...she phases it in, and on his page it is back to normal', Boolean(inSeen), JSON.stringify({ inPressed }));
    await escape(alice);

    // the Ring tempts Alice once (her counters panel), so her Dungeon and Ring button shows; she enters Lost Mine and makes a creature her Ring-bearer
    await alice.eval(`document.getElementById('life-counters')?.click()`); await sleep(300);
    const tempted = await alice.eval(`(() => { const row = [...document.querySelectorAll('.counter-panel .cp-row')].find((r) => r.querySelector('.cp-label')?.textContent.startsWith('The Ring tempts you')); if (!row) return false; row.querySelector('.cp-count').click(); return true; })()`); await sleep(300);
    await escape(alice);
    const shown = (page) => page.eval("(() => { const b = document.getElementById('trackers-button'); return Boolean(b) && !b.hidden && b.getBoundingClientRect().width > 0; })()");
    const buttonUp = await waitFor(async () => (await shown(alice)) || null, 10000, 200).catch(() => false);
    await alice.eval(`document.getElementById('trackers-button')?.click()`); await sleep(400);
    const entered = await alice.eval(`(() => { const b = [...document.querySelectorAll('.tk-dungeon')].find((x) => x.textContent.trim() === 'Lost Mine of Phandelver'); if (!b) return false; b.click(); return true; })()`); await sleep(500);
    const bearer = await alice.eval(`(() => { const s = document.querySelector('.tracker-window select[data-key="bearer"]'); const o = s ? [...s.options].find((x) => x.value) : null; if (!o) return null; s.value = o.value; s.dispatchEvent(new Event('change')); return { uid: o.value, name: o.textContent }; })()`); await sleep(500);
    await escape(alice);
    const aliceUid = await bob.eval(`document.querySelector('#battlefield .plane-pill[data-name="Alice"]')?.dataset.owner ?? null`);
    const chipSeen = await waitFor(async () => (await bob.eval(`Boolean(document.querySelector('#battlefield .plane-pill[data-name="Alice"] .counter-chip[data-kind="dungeon"]'))`)) || null, 15000, 250).catch(() => false);
    record("Alice enters Lost Mine of Phandelver: Bob sees a dungeon chip on her life pill", Boolean(chipSeen), JSON.stringify({ tempted, buttonUp, entered, aliceUid, chips: await bob.eval(`[...document.querySelectorAll('#battlefield .plane-pill[data-name="Alice"] .counter-chip')].map((c) => c.dataset.kind)`), status: await alice.eval("document.getElementById('status').textContent") }));
    const badgeSeen = Boolean(bearer) && await waitFor(async () => (await bob.eval(`Boolean(document.querySelector('#battlefield .plane-layer:not(.mine) > .card[data-uid="${bearer?.uid}"] .badge-ring'))`)) || null, 15000, 250).catch(() => false);
    record("...she makes a creature her Ring-bearer: Bob sees the ring badge on that card", Boolean(badgeSeen), JSON.stringify({ bearer }));
    const bobButton = await waitFor(async () => (await shown(bob)) || null, 10000, 200).catch(() => false);
    await bob.eval(`document.getElementById('trackers-button')?.click()`); await sleep(400);
    const others = await bob.eval(`[...document.querySelectorAll('.tracker-window .tk-others li')].map((li) => li.textContent)`);
    if (process.argv.includes('--screenshot')) await bob.screenshot('scratch-shared-trackers.png');
    record("...and Bob's Dungeon and Ring window has an Others line for her: the dungeon, the Ring and the bearer", Boolean(bobButton) && others.some((line) => line.startsWith('Alice: in Lost Mine of Phandelver') && line.includes('Ring 1') && line.includes(`bearer ${bearer?.name}`)), JSON.stringify({ bobButton, others }));
    await escape(bob);
  }
  const placeWarnings = [alice, bob].flatMap((b) => b.logs).filter((l) => l.includes('Overloaded: ')); // (a move on the table that could not be kept: table.js movePlane)
  if (placeWarnings.length) console.log('Table place warnings:', placeWarnings.slice(0, 5).join(' | '));
  record('no page errors', ![alice, bob].some((b) => b.logs.some((l) => /^exception:/.test(l))), [alice, bob].flatMap((b) => b.logs).filter((l) => /^exception:/.test(l)).join(' | ').slice(0, 300));
  newAccounts += [alice, bob].reduce((n, page) => n + page.events.filter((e) => e.method === 'Network.requestWillBeSent' && /accounts:signUp/.test(e.params?.request?.url ?? '')).length, 0); // (every new anonymous account, the bots' included)
  if (!KEEP) accounts.push(...(await accountsOf(alice)), ...(await accountsOf(bob))); // (kept accounts are reused next time, not deleted)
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
