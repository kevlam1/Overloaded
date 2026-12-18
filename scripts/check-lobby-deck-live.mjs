// The lobby's deck picker, Ready button and the deck list it enlarges, with two real browsers against the REAL project (about 1 minute).
// Alice (host) has two Commander decks and a Standard deck saved in her browser; Bob has none at first. Checks: the enlarged list when
// Ready is pressed with no deck (and with none to offer), the seat lines others see (commander, bracket, Ready), that choosing a
// different deck takes your ready mark back, that a refresh puts your deck and ready mark back, and that the database holds the
// commander and bracket but never a deck list.
// Run: node --env-file=.env scripts/check-lobby-deck-live.mjs
// Needs the deck fields rules to be published (they were on 2026-10-30). Exit 0 all passed, 1 a check failed. Makes one throwaway
// table and deletes it; kept accounts (scratch-profiles, reused every run; --fresh makes new ones and deletes them).
import { LIVE_PORT } from './lib/live-port.mjs';
import { createServer } from 'vite';
import { openBrowser, openLiveBrowser, FRESH_ACCOUNTS, accountsLine, closeAllBrowsers, waitFor, authOf, sleep, text, tableShown, setValue, click, players } from './lib/browser.mjs';
import { emptyLibrary, addDeck, serializeLibrary, LIBRARY_KEY } from '../shared/deck-library.mjs';

const DB = (process.env.FIREBASE_DATABASE_URL ?? '').replace(/\/$/, '');
const API_KEY = process.env.FIREBASE_API_KEY ?? '';
if (!DB || !API_KEY) { console.log('The Firebase settings are not in the environment. Run: node --env-file=.env scripts/check-lobby-deck-live.mjs'); process.exit(1); }
const PORT = LIVE_PORT; // (scripts/lib/live-port.mjs: the local port the web API key allows for these checks)
const PAGE = `http://127.0.0.1:${PORT}/pages/lobby/index.html`;
const rest = async (method, path, token, body) => {
  const response = await fetch(`${DB}/${path}.json?auth=${encodeURIComponent(token)}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  let json = null; try { json = await response.json(); } catch {}
  return { status: response.status, json };
};
const deleteAccount = (token) => fetch(`https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${API_KEY}`, { method: 'POST', headers: { 'content-type': 'application/json', Referer: 'https://overloaded-spell.vercel.app/' }, body: JSON.stringify({ idToken: token }) }).catch(() => {});

const results = [];
const record = (name, pass, detail = '') => { results.push({ name, pass }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`); };

// Saved decks written the way the deck page writes them (the strict reader of shared/deck-preview.mjs accepts these).
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
// sideboard: names of cards for the sideboard (always in the sideboard, never dealt: a way to get a given card on the table with no luck).
// commanderPrinting: a printing id for the first commander (its own art on the player's own seat card, 2026-11-26)
const savedDeck = (name, commanders, sideboard = [], commanderPrinting = null) => ({
  version: 1, name, savedAt: new Date().toISOString(), skipped: 0, text: '',
  commander: commanders.map((_, n) => uuid(100 + n)),
  cards: [...commanders.map((c, n) => ({ i: uuid(100 + n), n: c, qty: 1, section: 'commander', ...(n === 0 && commanderPrinting ? { p: commanderPrinting } : {}) })), { i: uuid(1), n: 'Island', qty: 30, section: 'main' },
    ...sideboard.map((c, n) => ({ i: uuid(300 + n), n: c, qty: 1, section: 'sideboard' }))],
});
const TWO_SIDED = 'Delver of Secrets // Insectile Aberration'; // a real transform card: the page finds it by NAME in the real card list (the id above is made up)
let idNumber = 0;
const newId = () => `d${String(++idNumber).padStart(10, '0')}`;
const libraryWith = (...decks) => decks.reduce((library, [deck, format, bracket]) => addDeck(library, deck, { format, bracket: bracket ?? null, newId }).library, emptyLibrary());
const aliceLibrary = libraryWith([savedDeck('Goblins', ['Krenko, Mob Boss']), 'commander', 3], [savedDeck('Partners', ['Tymna the Weaver', 'Thrasios, Triton Hero'], [TWO_SIDED]), 'commander'], [savedDeck('Burn', []), 'standard']);
const EZURI_PRINTING = uuid(900); // (made up: only the address of the art is checked, not the picture)
const bobLibrary = libraryWith([savedDeck('Elves', ['Ezuri, Renegade Leader'], [], EZURI_PRINTING), 'commander', 2]);
const goblinsId = aliceLibrary.decks[0].id;
const partnersId = aliceLibrary.decks[1].id;

const seed = async (browser, library) => {
  await browser.goto(PAGE);
  await browser.eval(`localStorage.setItem(${JSON.stringify(LIBRARY_KEY)}, ${JSON.stringify(serializeLibrary(library))})`);
};
const row = (browser, who) => browser.eval(`(() => { const li = Array.from(document.querySelectorAll('#players li')).find((x) => x.textContent.includes(${JSON.stringify(who)})); if (!li) return ''; const copy = li.cloneNode(true); copy.querySelector('.seat-tools')?.remove(); return copy.textContent; })()`); // (without the host's seat tools: their Ready? button is not a Ready mark)
const rowHas = (browser, who, ...parts) => waitFor(async () => { const t = await row(browser, who); return parts.every((p) => t.includes(p)) ? t : null; }, 15000, 200);
const choose = (browser, id, value) => browser.eval(`(() => { const s = document.getElementById(${JSON.stringify(id)}); s.value = ${JSON.stringify(value)}; s.dispatchEvent(new Event('change')); })()`);
const listLarge = (browser) => browser.eval(`document.querySelector('.room-deck')?.classList.contains('expanded') ?? false`);
const hintShown = (browser) => browser.eval(`!document.getElementById('deck-ready-hint').hidden`);
const pickTile = (browser, id) => browser.eval(`document.querySelector('#deck-tiles .deck-choice[data-id="${id}"]')?.click()`);
const readyText = (browser) => text(browser, 'ready');
const statusText = (browser) => text(browser, 'status');
const memberEntry = async (token, code, uid) => (await rest('GET', `tables/${code}/members/${uid}`, token)).json;

let server = null; let exitCode = 0;
const cleanup = { alice: null, bob: null, code: null };
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const sizeArg = process.argv.find((arg) => arg.startsWith('--size='))?.slice(7).split('x').map(Number); // optional: --size=1366x650 to look at another window size
  const windowSize = { width: sizeArg?.[0] ?? 1280, height: sizeArg?.[1] ?? 800 };
  const alice = await openLiveBrowser('lobbydeck-alice', windowSize);
  const bob = await openLiveBrowser('lobbydeck-bob', windowSize);
  // The hand is dealt one card at a time unless the browser asks for reduced motion; most checks below count the hand at once, so both pages ask for it. One block turns it off for Alice.
  const motion = (page, value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  await motion(alice, 'reduce');
  await motion(bob, 'reduce');
  await alice.fakeImages('https://cards.scryfall.io/*'); // the saved decks use made-up card ids: no picture is fetched from Scryfall
  await bob.fakeImages('https://cards.scryfall.io/*');

  await seed(alice, aliceLibrary);
  await alice.goto(PAGE);
  await setValue(alice, 'name', 'Alice');
  await click(alice, 'create');
  await waitFor(async () => (await tableShown(alice)) || null, 20000);
  cleanup.alice = await authOf(alice);
  const code = (await text(alice, 'code')).trim();
  cleanup.code = code;
  record('Alice makes a Commander table', /^[A-HJ-NP-Z2-9]{6}$/.test(code));
  record('...and her address bar now shows the table, /lobby/CODE (it was the start page), so it can be copied and shared', (await alice.eval('location.pathname')) === `/lobby/${code}`, await alice.eval('location.pathname'));

  await alice.eval(`window.__joinPlays = []; HTMLMediaElement.prototype.play = function () { window.__joinPlays.push(new URL(this.src).pathname); return Promise.resolve(); };`); // (the lobby's join sound, log entry 485)
  // Bob has no saved deck yet.
  await bob.goto(PAGE);
  await setValue(bob, 'name', 'Bob');
  await setValue(bob, 'join-code', code);
  await click(bob, 'join');
  await waitFor(async () => (await tableShown(bob)) || null, 20000);
  cleanup.bob = await authOf(bob);
  await rowHas(alice, 'Bob', 'Seat 2');
  record("when Bob joins, Alice's lobby plays the join sound once", JSON.stringify(await alice.eval('window.__joinPlays')) === '["/sfx/playerjoin.mp3"]', JSON.stringify(await alice.eval('window.__joinPlays')));

  const aliceOptions = await waitFor(async () => { const o = await alice.eval(`Array.from(document.getElementById('deck-pick').options).map((x) => x.textContent)`); return o.length > 1 ? o : null; }, 15000, 200);
  record("Alice's picker lists only her Commander decks, with commander and bracket", JSON.stringify(aliceOptions) === JSON.stringify(['Choose a deck...', 'Goblins (Krenko, Mob Boss, bracket 3)', 'Partners (Tymna the Weaver & Thrasios, Triton Hero)']), JSON.stringify(aliceOptions));
  record("Alice's picker starts with no deck chosen", (await alice.eval(`document.getElementById('deck-pick').value`)) === '');
  record('before anything is chosen the seats show no commander and nobody is ready', !(await row(alice, 'Alice')).includes('Krenko') && !(await row(alice, 'Alice')).includes('Ready'), await row(alice, 'Alice'));

  // Ready with no deck chosen enlarges the deck list (Kevin, 2026-12-07; it was a popup).
  await click(alice, 'ready');
  await waitFor(async () => (await listLarge(alice)) || null, 5000, 100);
  record('Ready with no deck chosen enlarges the deck list and says to pick one', (await listLarge(alice)) && (await hintShown(alice)));
  record("the list shows Alice's two Commander decks and not her Standard deck", (await alice.eval(`Array.from(document.querySelectorAll('#deck-tiles .deck-choice')).map((x) => x.dataset.id).join()`)) === `${goblinsId},${partnersId}`);
  if (process.argv.includes('--screenshot')) { await sleep(600); await alice.screenshot('scratch-lobby-ready-list.png'); }
  await click(alice, 'deck-expand'); // Escape does the same: no deck is set
  await sleep(500);
  record('shrinking the list without choosing sets no deck and Alice is not ready', !(await listLarge(alice)) && !(await hintShown(alice)) && !(await row(alice, 'Alice')).includes('Ready') && !(await row(alice, 'Alice')).includes('Krenko'));

  // Ready and a deck, through the enlarged list.
  await click(alice, 'ready');
  await waitFor(async () => (await listLarge(alice)) || null, 5000, 100);
  await pickTile(alice, goblinsId);
  const aliceRow = await rowHas(alice, 'Alice', 'Krenko, Mob Boss', 'Bracket 3', 'Ready');
  record('picking a deck in the enlarged list brings it to the table and makes Alice ready', Boolean(aliceRow), aliceRow ?? await row(alice, 'Alice'));
  record('...and the list goes back to its size', Boolean(await waitFor(async () => (!(await listLarge(alice)) && !(await hintShown(alice))) || null, 3000, 100)));
  const bobSeesAlice = await rowHas(bob, 'Alice', 'Krenko, Mob Boss', 'Bracket 3', 'Ready');
  record("Bob's page shows Alice's commander, bracket and Ready mark (a second browser, live)", Boolean(bobSeesAlice), bobSeesAlice ?? await row(bob, 'Alice'));
  if (process.argv.includes('--screenshot')) { await sleep(800); await bob.screenshot('scratch-lobby-room.png'); }
  record("Alice's button now offers to take it back", (await readyText(alice)) === 'Not ready');

  // The database holds the commander and bracket, never a deck list.
  let entry = await memberEntry(cleanup.alice.token, code, cleanup.alice.uid);
  record("Alice's member entry holds only name, seat, ready, commander, bracket and her color (her default is saved as her pick since 2026-11-26, so it cannot shift)", entry && Object.keys(entry).sort().join() === 'bracket,color,commander,name,ready,seat' && entry.commander === 'Krenko, Mob Boss' && entry.bracket === 3 && entry.ready === 1 && entry.color === 'gold', JSON.stringify(entry));
  record("Bob's browser can read it but it holds no card list", !JSON.stringify(await memberEntry(cleanup.bob.token, code, cleanup.alice.uid)).includes('Island'));

  // Bob: no deck of this format. Ready enlarges the list, which offers the Import a deck card (it went straight to the importer until 2026-12-07).
  await click(bob, 'ready');
  await waitFor(async () => (await listLarge(bob)) || null, 8000, 100);
  record('with no deck to offer, Ready enlarges the list with the Import a deck card, and the importer stays closed', (await bob.eval(`Boolean(document.getElementById('deck-tiles-import')) && document.getElementById('import-overlay').hidden`)));
  await click(bob, 'deck-tiles-import');
  await waitFor(async () => (await bob.eval(`!document.getElementById('import-overlay').hidden`)) || null, 8000, 100);
  await waitFor(async () => (await bob.eval(`Boolean(document.getElementById('deck-text'))`)) || null, 15000, 100); // (the importer loads when the window first opens)
  const bobImport = await bob.eval(`({ open: !document.getElementById('import-overlay').hidden, onPaste: Boolean(document.getElementById('deck-text')), title: document.getElementById('import-title').textContent })`);
  record('the Import a deck card opens the import window on its box to paste into', bobImport.open && bobImport.onPaste && bobImport.title === 'Import a deck', JSON.stringify(bobImport));
  if (process.argv.includes('--screenshot')) { await sleep(300); await bob.screenshot('scratch-lobby-import.png'); }
  await bob.eval(`document.getElementById('import-close').click()`);
  await click(bob, 'deck-expand'); // (Cancel leaves the list large, where he was)
  record("Bob's page also says it under the picker, and offers the Import a deck card", /no saved Commander deck/.test(await text(bob, 'deck-note')) && (await bob.eval(`Boolean(document.getElementById('deck-tiles-import')) && document.getElementById('deck-pick-field').hidden && document.getElementById('import-overlay').hidden`)));

  // Bob saves a deck (as if imported in another tab) and comes back: the refresh puts him back at his seat.
  await bob.eval(`localStorage.setItem(${JSON.stringify(LIBRARY_KEY)}, ${JSON.stringify(serializeLibrary(bobLibrary))})`);
  await bob.goto(`http://127.0.0.1:${PORT}/lobby/${code}`); // a refresh of the table's own address puts him back at his seat
  await waitFor(async () => (await tableShown(bob)) || null, 20000);
  const bobOptions = await waitFor(async () => { const o = await bob.eval(`Array.from(document.getElementById('deck-pick').options).map((x) => x.textContent)`); return o.length > 1 ? o : null; }, 15000, 200);
  record("after a refresh Bob's picker lists his new deck", JSON.stringify(bobOptions) === JSON.stringify(['Choose a deck...', 'Elves (Ezuri, Renegade Leader, bracket 2)']), JSON.stringify(bobOptions));
  await choose(bob, 'deck-pick', bobLibrary.decks[0].id);
  const bobRow = await rowHas(alice, 'Bob', 'Ezuri, Renegade Leader', 'Bracket 2');
  record("choosing a deck in the picker shows Bob's commander on Alice's page, and he is not ready yet", Boolean(bobRow) && !bobRow.includes('Ready'), bobRow ?? await row(alice, 'Bob'));
  const bobArt = await waitFor(async () => (await bob.eval(`document.querySelector('#players .seat.mine')?.style.getPropertyValue('--seat-art') || null`)), 10000, 200);
  record("on Bob's own page his seat shows the art of the printing his deck names for Ezuri", String(bobArt).includes(`${EZURI_PRINTING}.jpg`) && String(bobArt).includes('/art_crop/'), String(bobArt));
  await click(bob, 'ready');
  const bobReady = await rowHas(alice, 'Bob', 'Ready');
  record('Ready with a deck chosen does not enlarge the list and shows Bob as ready on Alice\'s page', Boolean(bobReady) && !(await listLarge(bob)));
  if (process.argv.includes('--screenshot')) {
    await alice.eval(`document.getElementById('table').scrollIntoView()`); await sleep(300);
    await alice.screenshot('scratch-lobby-table.png');
  }

  // Alice changes deck: her ready mark must go, on both pages.
  await choose(alice, 'deck-pick', partnersId);
  const changed = await rowHas(alice, 'Alice', 'Tymna the Weaver & Thrasios, Triton Hero');
  record('choosing another deck shows the new commanders (two joined with " & ") and no bracket', Boolean(changed) && !changed.includes('Bracket'), changed ?? await row(alice, 'Alice'));
  record('and takes Alice\'s ready mark back, on her page', !(await row(alice, 'Alice')).includes('Ready') && (await readyText(alice)) === 'Ready', await row(alice, 'Alice'));
  const bobSawIt = await waitFor(async () => { const t = await row(bob, 'Alice'); return t.includes('Tymna') && !t.includes('Ready') ? t : null; }, 15000, 200);
  record("and on Bob's page", Boolean(bobSawIt), await row(bob, 'Alice'));
  const saidSo = await waitFor(async () => { const t = await statusText(alice); return /Not ready: press Ready again/.test(t) ? t : null; }, 10000, 200);
  record('and says so', Boolean(saidSo), await statusText(alice));
  entry = await memberEntry(cleanup.alice.token, code, cleanup.alice.uid);
  record("the database has the new commanders, no bracket and no ready mark for Alice", entry && entry.commander === 'Tymna the Weaver & Thrasios, Triton Hero' && !('bracket' in entry) && !('ready' in entry), JSON.stringify(entry));

  // Ready again, then a refresh: the remembered deck is sent again and does NOT take the ready mark back.
  await click(alice, 'ready');
  await rowHas(alice, 'Alice', 'Ready');
  await alice.goto(`http://127.0.0.1:${PORT}/lobby/${code}`);
  await waitFor(async () => (await tableShown(alice)) || null, 20000);
  await sleep(2500); // time for the remembered deck to be sent again, if it were going to un-ready her
  const afterRefresh = await row(alice, 'Alice');
  record('after a refresh Alice is still at her seat with her deck and still ready', afterRefresh.includes('Tymna the Weaver & Thrasios, Triton Hero') && afterRefresh.includes('Ready'), afterRefresh);
  record("and her picker shows the deck she brought", (await alice.eval(`document.getElementById('deck-pick').value`)) === partnersId);
  // the deck cards: one for each of her two Commander decks (not the Standard one), the one she brought is pressed in, and a click on the other one brings that deck (then she is put back as she was)
  const tiles = () => alice.eval(`[...document.querySelectorAll('#deck-tiles .deck-choice')].map((tile) => tile.dataset.id + ':' + tile.getAttribute('aria-pressed'))`);
  const tilesAre = (...states) => waitFor(async () => { const t = JSON.stringify(await tiles()); return t === JSON.stringify(states) ? t : null; }, 10000, 200);
  record('the deck cards show her two Commander decks with the one she brought pressed in', Boolean(await tilesAre(goblinsId + ':false', partnersId + ':true')), JSON.stringify(await tiles()));
  if (process.argv.includes('--screenshot')) { await sleep(2500); await alice.eval(`document.getElementById('deck-tiles').scrollIntoView({ block: 'center' })`); await sleep(300); await alice.screenshot('scratch-lobby-decks.png'); }
  const click_ = (id) => alice.eval(`document.querySelector('#deck-tiles .deck-choice[data-id="${id}"]').click()`);
  await click_(goblinsId);
  record('a click on the other deck card brings that deck, and its card is the pressed one', Boolean(await tilesAre(goblinsId + ':true', partnersId + ':false')) && (await alice.eval(`document.getElementById('deck-pick').value`)) === goblinsId, JSON.stringify(await tiles()));
  await click_(partnersId);
  await tilesAre(goblinsId + ':false', partnersId + ':true');
  await rowHas(alice, 'Alice', 'Tymna the Weaver & Thrasios, Triton Hero');
  await click(alice, 'ready');
  await rowHas(alice, 'Alice', 'Ready');
  entry = await memberEntry(cleanup.alice.token, code, cleanup.alice.uid);
  record('the database still has her ready mark', entry?.ready === 1, JSON.stringify(entry));

  // Taking the mark back by hand.
  await click(alice, 'ready');
  const unready = await waitFor(async () => (!(await row(alice, 'Alice')).includes('Ready') ? true : null), 10000, 200);
  record('Not ready takes the mark back', Boolean(unready) && (await readyText(alice)) === 'Ready');

  // Sleeves and playmats (Kevin, 2026-12-08: "my own sleeves and playmats that the other players see"; rules batch 5): Alice picks both in the lobby. A real file box
  // can't be driven here, so the picture is drawn in her page (a canvas saved as PNG, the kind a person picks) and given to the page's own file box, with the change
  // event a pick sends. The page shrinks it to WebP and stores it; the picture is plain colors, so the sizes say little about a photo.
  await alice.send('Page.setInterceptFileChooserDialog', { enabled: true }); await bob.send('Page.setInterceptFileChooserDialog', { enabled: true }); // (the pick buttons open no window)
  const pickPicture = (page, buttonId, boxId, width, height, color) => page.eval(`(async () => {
    document.getElementById('${buttonId}')?.click();
    const canvas = Object.assign(document.createElement('canvas'), { width: ${width}, height: ${height} }); const c = canvas.getContext('2d');
    c.fillStyle = '${color}'; c.fillRect(0, 0, ${width}, ${height}); c.fillStyle = '#ffffff'; c.fillRect(${width} * 0.3, ${height} * 0.3, ${width} * 0.4, ${height} * 0.4);
    const blob = await new Promise((done) => canvas.toBlob(done, 'image/png'));
    const box = document.getElementById('${boxId}'); const files = new DataTransfer(); files.items.add(new File([blob], 'picked.png', { type: 'image/png' })); box.files = files.files;
    box.dispatchEvent(new Event('change', { bubbles: true })); return blob.size; })()`);
  const lookOf = async () => (await rest('GET', `tables/${code}/look/${cleanup.alice.uid}`, cleanup.alice.token)).json;
  await pickPicture(alice, 'pick-sleeve', 'look-file', 600, 840, '#b3261e');
  await waitFor(async () => ((await lookOf())?.sl ? true : null), 15000, 250).catch(() => null);
  await pickPicture(alice, 'pick-mat', 'look-file', 1920, 1080, '#1d4e89');
  const lookStored = await waitFor(async () => { const look = await lookOf(); return look?.sl && look?.mat ? look : null; }, 15000, 250).catch(() => null);
  const lookTiles = await alice.eval(`({ sleeve: document.getElementById('pick-sleeve').classList.contains('set'), mat: document.getElementById('pick-mat').classList.contains('set'), status: document.getElementById('status').textContent })`);
  if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-lobby-look.png');
  record('Alice picks a sleeve and a playmat in the lobby: both show on her tiles and are stored as WebP within the limits (60,000 and 280,000 characters)', Boolean(lookStored) && /^data:image\/webp;base64,/.test(lookStored.sl) && lookStored.sl.length <= 60000 && /^data:image\/webp;base64,/.test(lookStored.mat) && lookStored.mat.length <= 280000 && lookTiles.sleeve && lookTiles.mat, JSON.stringify({ sl: lookStored?.sl?.length, mat: lookStored?.mat?.length, lookTiles }));
  // the × beside the playmat takes it away: gone from the database, the sleeve kept, the tile empty again; then she picks one again for the table steps below
  await alice.eval(`document.getElementById('clear-mat').click()`);
  const matGone = await waitFor(async () => { const look = await lookOf(); return look?.sl && !look.mat ? look : null; }, 15000, 250).catch(() => null);
  const emptyTile = await alice.eval(`({ set: document.getElementById('pick-mat').classList.contains('set'), clearShown: !document.getElementById('clear-mat').hidden, status: document.getElementById('status').textContent })`);
  record('the × beside her playmat removes it: the database keeps only her sleeve, and the tile is empty again', Boolean(matGone) && matGone.sl === lookStored?.sl && !emptyTile.set && !emptyTile.clearShown && emptyTile.status === 'Playmat removed.', JSON.stringify({ gone: Boolean(matGone), emptyTile }));
  await pickPicture(alice, 'pick-mat', 'look-file', 1920, 1080, '#1d4e89');
  const lookAtStart = await waitFor(async () => { const look = await lookOf(); return look?.sl && look?.mat ? look : null; }, 15000, 250).catch(() => null);

  // Start: only the host sees it, it waits until everyone is ready, and then both browsers are taken to the table page.
  // A page that is still loading (or is not the lobby screen) has no start box yet: report that, with where the page is, instead of throwing out of a retry loop.
  const startState = (browser) => browser.eval(`(() => { const box = document.getElementById('start-box'); const button = document.getElementById('start'); const note = document.getElementById('start-note'); if (!box || !button || !note) return { missing: true, url: location.pathname, boxHidden: true, disabled: true, note: '' }; return { boxHidden: box.hidden, disabled: button.disabled, note: note.textContent }; })()`);
  const early = await startState(alice);
  record('the host sees a Start button that waits, and says how many are ready', !early.boxHidden && early.disabled && /1 of 2 ready/.test(early.note), JSON.stringify(early));
  record('the other player sees no Start button', (await startState(bob)).boxHidden);
  await click(alice, 'ready');
  const enabled = await waitFor(async () => { const s = await startState(alice); return !s.disabled ? s : null; }, 10000, 200);
  record('once everyone is ready the Start button turns on and says so', Boolean(enabled) && /Everyone is ready/.test(enabled.note), JSON.stringify(enabled));
  await alice.eval(`document.querySelector('#view-switch button[data-view="grid"]').click()`); await sleep(400); // (a new table is Shared since 2026-12-03; this check is about the Grid layout)
  await alice.eval(`document.querySelector('#first-switch button[data-first="1"]').click()`); // (who goes first: Random by default since 2026-11-27; the turn checks below expect seat 1)
  await waitFor(async () => ((await rest('GET', `tables/${code}/meta/first`, cleanup.alice.token)).json === '1' ? true : null), 15000, 250);
  const [aliceDeckAtStart, bobDeckAtStart] = [await alice.eval(`document.getElementById('deck-pick').value`), await bob.eval(`document.getElementById('deck-pick').value`)]; // (the decks they play: still chosen after End match, below)
  await click(alice, 'start');
  const onTable = (browser) => waitFor(async () => (new RegExp(`^/table/${code}$`).test(await browser.eval('location.pathname')) ? true : null), 20000, 200);
  record("Alice's browser is taken to the table page when the match starts", Boolean(await onTable(alice)));
  record("Bob's browser is taken there too, without pressing anything", Boolean(await onTable(bob)));
  const tableRows = (browser) => waitFor(async () => { const r = await players(browser); return r.length === 2 && r.some((t) => t.includes('Seat 1: Alice (host)')) ? r : null; }, 20000, 200);
  const bobTable = await tableRows(bob);
  record("Bob's table page lists both seats, with Alice's commanders and no ready marks", Boolean(bobTable) && bobTable.some((t) => t.includes('Tymna the Weaver & Thrasios, Triton Hero')) && bobTable.some((t) => t.includes('Seat 2: Bob, Ezuri, Renegade Leader, bracket 2')), JSON.stringify(bobTable));
  record('and says the match is on', /The match is on/.test(await text(bob, 'match-state')), await text(bob, 'match-state'));
  await tableRows(alice);
  const meta = (await rest('GET', `tables/${code}/meta`, cleanup.alice.token)).json;
  record('the database says the table is playing, with the one-hour idle limit', meta?.status === 'playing' && meta.idleLimit === 3600000, JSON.stringify(meta));

  // Sleeves and playmats at the table (Grid view): what each page draws, read from the browser's own computed styles.
  const aliceUid = cleanup.alice.uid;
  const looksOn = (page) => page.eval(`(() => {
    const bg = (selector) => { const e = document.querySelector(selector); return e ? getComputedStyle(e).backgroundImage : null; };
    const kind = (value) => value === null ? 'missing' : value.includes('data:image/webp') ? 'picked' : value.includes('backs.scryfall.io') ? 'usual back' : 'none';
    return {
      herPile: kind(bg('.opp-pile[data-owner="${aliceUid}"][data-zone="library"] .stack-face.back')), herField: kind(bg('.opponent[data-uid="${aliceUid}"] .opp-field > .battlefield')),
      myPile: kind(bg('#pile-library .stack-face.back')), myField: kind(bg('#my-board > .battlefield')),
    };
  })()`);
  const bobLooks = await waitFor(async () => { const seen = await looksOn(bob); return seen.herPile === 'picked' && seen.herField === 'picked' ? seen : null; }, 20000, 250).catch(() => null) ?? await looksOn(bob);
  record("on Bob's page Alice's library shows her sleeve and her battlefield her playmat, and his own pile keeps the usual back", bobLooks.herPile === 'picked' && bobLooks.herField === 'picked' && bobLooks.myPile === 'usual back' && bobLooks.myField === 'none', JSON.stringify(bobLooks));
  const aliceLooks = await looksOn(alice);
  record('on her own page Alice sees her sleeve on her library and her playmat under her battlefield', aliceLooks.myPile === 'picked' && aliceLooks.myField === 'picked', JSON.stringify(aliceLooks));
  if (process.argv.includes('--screenshot')) await bob.screenshot('scratch-table-look.png');
  await bob.eval(`document.getElementById('others-look').click()`); await sleep(300);
  const hidden = await looksOn(bob);
  await bob.eval(`document.getElementById('others-look').click()`); await sleep(300);
  const shownAgain = await looksOn(bob);
  record("Bob switches off others' sleeves and playmats in Settings: Alice's pile shows the usual back and her battlefield the felt; switched on, they come back", hidden.herPile === 'usual back' && hidden.herField === 'none' && shownAgain.herPile === 'picked' && shownAgain.herField === 'picked', JSON.stringify({ hidden, shownAgain }));
  await pickPicture(alice, 'my-mat', 'my-mat-file', 1600, 900, '#2e7d32');
  const matChanged = await waitFor(async () => { const look = await lookOf(); return look?.mat && look.mat !== lookAtStart?.mat ? look : null; }, 15000, 250).catch(() => null);
  record('in the match Alice changes her playmat in Settings: the new one is stored and her sleeve stays as it was', Boolean(matChanged) && matChanged.sl === lookAtStart?.sl && /^data:image\/webp;base64,/.test(matChanged.mat), JSON.stringify({ matChanged: Boolean(matChanged), sameSleeve: matChanged?.sl === lookAtStart?.sl, status: await alice.eval(`document.getElementById('status').textContent`) }));

  // (Kevin, 2026-12-08) the sleeve replaces the usual back everywhere it shows: a hand card under the pointer flipped with F turns at once (the hand's lifted copy turns too),
  // and at no moment of a flip, either way, does the usual back show without the sleeve over it. Motion is on for these steps, so the flip turns.
  await motion(alice, 'no-preference');
  const handCard = await alice.eval(`(() => { const c = [...document.querySelectorAll('#hand > .card')].at(-1); const r = c?.getBoundingClientRect(); return c ? { uid: c.dataset.uid, x: r.x + r.width / 2, y: r.y + Math.min(40, r.height / 3) } : null; })()`);
  const pressKey = async (page, key, code, keyCode) => { await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, text: key, windowsVirtualKeyCode: keyCode }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode }); };
  const flipWatched = async () => {
    await alice.eval(`(() => { window.__flipBad = []; window.__flipStop = false; const bad = (img) => Boolean(img) && (img.getAttribute('src') ?? '').startsWith('https://backs.scryfall.io/') && !getComputedStyle(img).backgroundImage.includes('data:image');
      const tick = () => { const real = document.querySelector('#hand .card[data-uid="${handCard?.uid}"] img'); const copy = [...document.querySelectorAll('.hand-lift-layer .card')].find((c) => c.dataset.copyOf === '${handCard?.uid}')?.querySelector('img');
        if (bad(real)) window.__flipBad.push('card'); if (bad(copy)) window.__flipBad.push('copy'); if (!window.__flipStop) requestAnimationFrame(tick); }; tick(); })()`);
    await pressKey(alice, 'f', 'KeyF', 70); await sleep(900);
    return alice.eval(`(() => { window.__flipStop = true; const copy = [...document.querySelectorAll('.hand-lift-layer .card')].find((c) => c.dataset.copyOf === '${handCard?.uid}'); const img = copy?.querySelector('img');
      return { copy: Boolean(copy), back: (img?.getAttribute('src') ?? '').startsWith('https://backs.scryfall.io/'), sleeve: Boolean(img) && getComputedStyle(img).backgroundImage.includes('data:image'), down: copy?.classList.contains('face-down') ?? null, bad: [...new Set(window.__flipBad)] }; })()`);
  };
  let flips = null;
  if (handCard) {
    await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: handCard.x, y: handCard.y + 30, button: 'none', buttons: 0 }); await sleep(250);
    await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: handCard.x, y: handCard.y, button: 'none', buttons: 0 }); await sleep(500);
    const lifted = await alice.eval(`[...document.querySelectorAll('.hand-lift-layer .card')].some((c) => c.dataset.copyOf === '${handCard.uid}')`);
    const down = await flipWatched();
    const up = await flipWatched();
    flips = { lifted, down, up };
  }
  record('a hand card under the pointer flipped with F shows her sleeve at once, without moving the pointer, and flipped back its picture; no moment of either flip shows the usual back without her sleeve', Boolean(flips) && flips.lifted && flips.down.copy && flips.down.back && flips.down.sleeve && flips.down.down === true && flips.down.bad.length === 0 && flips.up.copy && !flips.up.back && flips.up.down === false && flips.up.bad.length === 0, JSON.stringify(flips));
  await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 640, y: 200, button: 'none', buttons: 0 }); await sleep(300);
  await motion(alice, 'reduce');
  // the opening hand's backs and a foil card's back: an opening hand's back as the page builds it (opening-hand.js), and a foil card turned face down, both made in her page
  const madeBacks = await alice.eval(`(() => { const box = document.createElement('span'); box.className = 'opening-cardback'; const img = document.createElement('img'); img.src = 'https://backs.scryfall.io/normal/0/a/0aeebaf5-8c7d-4636-9e82-8c27447861f7.jpg'; box.append(img); document.body.append(box);
    const opening = getComputedStyle(img).backgroundImage.includes('data:image'); box.remove();
    const card = document.querySelector('#hand > .card'); if (!card) return { opening, foil: null }; const had = [card.classList.contains('foil'), card.classList.contains('face-down')]; card.classList.add('foil', 'face-down');
    const shine = [getComputedStyle(card.querySelector('.face'), '::before').content, getComputedStyle(card.querySelector('.face'), '::after').content]; card.classList.toggle('foil', had[0]); card.classList.toggle('face-down', had[1]);
    return { opening, shine }; })()`);
  record("the opening hand's card backs show her sleeve, and a foil card face down has no foil shine", madeBacks.opening && Array.isArray(madeBacks.shine) && madeBacks.shine.every((c) => c === 'none'), JSON.stringify(madeBacks));
  // The game on the table page: Alice's own cards, saved as she moves (hand and library private, the rest public).
  const count = (browser, selector) => browser.eval(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
  // What the buttons of the selected-card panel did is in the right-click menu of the card now: open the menu of the selected card with a real right click and pick, the way a person would.
  const MENU_PATHS = { 'Rotate 90°': ['Card state', 'Rotate 90°'], "Doesn't untap": ['Card state', "Doesn't untap"], 'Untaps normally': ['Card state', 'Untaps normally'], 'Summoning sick': ['Card state', 'Summoning sick'], 'Not summoning sick': ['Card state', 'Not summoning sick'], 'Phase out': ['Card state', 'Phase out'], 'Phase in': ['Card state', 'Phase in'], // (the marks are under Card state: log entry 526)
    'Create copy': ['Create copy', 'Token copy'], 'To hand': ['Move to', 'Hand'], 'To battlefield': ['Move to', 'Battlefield'], 'To graveyard': ['Move to', 'Graveyard'], 'To exile': ['Move to', 'Exile'], 'To command zone': ['Move to', 'Command zone'], 'To sideboard': ['Move to', 'Sideboard'], 'Top of library': ['Move to', 'Top of library'], 'Bottom of library': ['Move to', 'Bottom of library'], Modify: ['Modify...'] };
  const openSelectedMenu = (page) => page.eval(`(() => { const c = document.querySelector('.card.selected'); if (!c) return false; const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width * 0.7, clientY: r.y + r.height * 0.15 })); return true; })()`);
  const pressMenuEntry = async (page, label) => {
    const p = await page.eval(`(() => { const b = [...document.querySelectorAll('.card-menu [role="menuitem"]')].filter((x) => !x.closest('[hidden]')).find((x) => x.textContent.replace(String.fromCharCode(0x25b8), '').trim() === ${JSON.stringify(label)}); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    if (!p) throw new Error(`no menu item "${label}"`);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', buttons: 1, clickCount: 1 });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(40);
  };
  // A card of the hand has each move as a line of its own (Play, Discard, Exile, ...), and no "Move to": use that line when the menu has it (2026-11-20; this was the old failure that stopped this file).
  const HAND_LINES = { 'To battlefield': 'Play', 'To graveyard': 'Discard', 'To exile': 'Exile', 'To command zone': 'Move to command zone', 'Top of library': 'Move to top of library', 'Bottom of library': 'Move to bottom of library' };
  const hasMenuLine = (page, label) => page.eval(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].some((x) => x.textContent.replace(String.fromCharCode(0x25b8), '').trim() === ${JSON.stringify(label)})`);
  const act = async (page, label) => {
    if (!(await openSelectedMenu(page))) throw new Error(`no selected card for "${label}"`);
    const direct = HAND_LINES[label];
    if (direct && (await hasMenuLine(page, direct))) { await pressMenuEntry(page, direct); return; }
    for (const step of MENU_PATHS[label] ?? [label]) await pressMenuEntry(page, step);
  };
  const buttonLabels = async (page = alice) => { if (!(await openSelectedMenu(page))) return []; const labels = await page.eval(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].filter((x) => !x.closest('[hidden]')).map((x) => x.textContent.replace(String.fromCharCode(0x25b8), '').trim())`); await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(40); return labels; };
  // "public" or "private/hand": the branch, then Alice's id, then the rest (the layout is tables/CODE/BRANCH/UID/REST)
  const pathOf = (where) => { const [branch, ...rest] = where.split('/'); return `tables/${code}/${branch}/${cleanup.alice.uid}${rest.length ? `/${rest.join('/')}` : ''}`; };
  const aliceBoard = await waitFor(async () => (await count(alice, '#hand .card')) === 7 ? true : null, 30000, 200);
  record('Alice is dealt a hand of 7 and her commanders are in the command zone', Boolean(aliceBoard) && (await count(alice, '#command .card')) === 2 && (await text(alice, 'life')) === '40', `${await count(alice, '#hand .card')} cards, life ${await text(alice, 'life')}`);
  const savedFirst = await waitFor(async () => { const r = await rest('GET', pathOf('private'), cleanup.alice.token); return r.json?.hand && Object.keys(r.json.hand).length === 7 ? r.json : null; }, 15000, 250);
  record("the database holds Alice's hand and library in her private branch", Boolean(savedFirst) && Object.keys(savedFirst.library).length === 23, savedFirst ? `library ${Object.keys(savedFirst.library).length}` : 'nothing saved');
  const publicFirst = (await rest('GET', pathOf('public'), cleanup.bob.token)).json;
  record("Bob can read Alice's public branch: her life, her hand count and her command zone, but no hand or library", publicFirst?.life === 40 && publicFirst.counts?.hand === 7 && publicFirst.counts?.library === 23 && Object.keys(publicFirst.command ?? {}).length === 2 && !('hand' in publicFirst) && !('library' in publicFirst), JSON.stringify(publicFirst && Object.keys(publicFirst)));
  record("Bob is refused when he reads Alice's private branch", (await rest('GET', pathOf('private'), cleanup.bob.token)).status === 401);
  record("...and none of her hand's card numbers is in what he can read", !JSON.stringify(publicFirst).includes(Object.values(savedFirst?.hand ?? {})[0]?.u ?? 'no-hand'));
  const handBefore = Object.values(savedFirst.hand).map((card) => card.u);

  // The commander effect (src/vfx.js, 2026-11-26): Alice casts a commander and BOB's page draws the burst on her card and plays a commander sound, from her public branch alone.
  // Then she puts it back, so everything after this sees the game as dealt.
  await bob.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await bob.eval(`window.__plays = []; HTMLMediaElement.prototype.play = function () { window.__plays.push(new URL(this.src).pathname); return Promise.resolve(); };`);
  const menuPick = (page, selector, words) => page.eval(`(() => { const card = document.querySelector(${JSON.stringify(selector)}); if (!card) return 'no card'; card.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 500, clientY: 400 })); const item = [...document.querySelectorAll('[role="menuitem"]')].find((b) => ${JSON.stringify(words)}.includes(b.textContent.trim())); if (!item) return [...document.querySelectorAll('[role="menuitem"]')].map((b) => b.textContent.trim()).join('|'); item.click(); return true; })()`);
  const castPick = await menuPick(alice, '#command .card', ['Play', 'Battlefield', 'Cast']);
  const bobSaw = await waitFor(async () => (await bob.eval(`document.querySelector('.vfx-ring') ? getComputedStyle(document.querySelector('.vfx-ring')).borderTopColor : null`)) ?? null, 15000, 30);
  const bobHeard = await bob.eval(`window.__plays.filter((p) => p.startsWith('/sfx/commander-play-'))`);
  record("Alice casts her commander and Bob's page shows the burst on her card in her color and plays a commander sound", castPick === true && Boolean(bobSaw) && bobHeard.length === 1, JSON.stringify({ castPick, bobSaw, bobHeard }));
  await sleep(1800);
  await menuPick(alice, '#battlefield > .card', ['Move to command zone', 'Command zone']);
  await waitFor(async () => (await count(alice, '#command .card')) === 2 ? true : null, 10000, 100);
  await bob.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

  // The sound wiring on the table page (the check records the call; it cannot hear it): Draw plays the draw sound, Shuffle the shuffle sound.
  await alice.eval(`window.__plays = []; HTMLMediaElement.prototype.play = function () { window.__plays.push(new URL(this.src).pathname); return Promise.resolve(); };`);
  await click(alice, 'draw');
  const drew = await waitFor(async () => { const r = await rest('GET', pathOf('private/hand'), cleanup.alice.token); return r.json && Object.keys(r.json).length === 8 ? true : null; }, 15000, 250);
  record('Draw shows 8 cards and saves them (the hand 8, the library 22, both counts)', Boolean(drew) && (await count(alice, '#hand .card')) === 8 && (await rest('GET', pathOf('public/counts'), cleanup.bob.token)).json?.hand === 8 && Object.keys((await rest('GET', pathOf('private/library'), cleanup.alice.token)).json).length === 22);

  record('Draw on the table page plays the draw sound, and the sound settings are on the page', JSON.stringify(await alice.eval(`window.__plays`)) === '["/sfx/draw.mp3"]' && (await alice.eval(`document.getElementById('sound-on').checked`)) === true);
  await alice.eval(`(() => { const b = document.getElementById('pile-library'); const r = b.getBoundingClientRect(); b.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + 5, clientY: r.y + 5 })); })()`);
  await pressMenuEntry(alice, 'Shuffle');
  record('Shuffle on the table page plays the shuffle sound', JSON.stringify(await alice.eval(`window.__plays`)) === '["/sfx/draw.mp3","/sfx/shuffle.mp3"]');


  await alice.eval(`document.querySelector('#hand .card').click()`);
  await act(alice, 'To battlefield');
  const played = await waitFor(async () => { const r = await rest('GET', pathOf('public/battlefield'), cleanup.bob.token); return r.json && Object.keys(r.json).length === 1 ? r.json : null; }, 15000, 250);
  record('playing a card puts it on her battlefield on the page and in the public branch that Bob can read', Boolean(played) && (await count(alice, '#battlefield .card')) === 1 && (await count(alice, '#hand .card')) === 7, JSON.stringify(played));
  record('the played card is no longer in her private hand', Object.keys((await rest('GET', pathOf('private/hand'), cleanup.alice.token)).json).length === 7);
  // the life total is the number itself (a real click on it): left +1, right -1, Shift for 5
  const lifeClick = async (page, button = 'left', shift = false) => {
    const p = await page.eval(`(() => { const r = document.getElementById('life').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button, buttons: button === 'left' ? 1 : 2, clickCount: 1, modifiers: shift ? 8 : 0 });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button, buttons: 0, clickCount: 1, modifiers: shift ? 8 : 0 });
    await sleep(120);
  };
  await lifeClick(alice, 'right', true);
  const lifeSaved = await waitFor(async () => (await rest('GET', pathOf('public/life'), cleanup.bob.token)).json === 35 ? true : null, 15000, 250);
  record('losing 5 life saves 35, and only the life changed', Boolean(lifeSaved) && (await text(alice, 'life')) === '35');
  record('the page says the moves are saved', Boolean(await waitFor(async () => (await text(alice, 'save-state')) === 'Saved.' ? true : null, 10000, 200)), await text(alice, 'save-state'));

  // Other players' boards: each page shows the other player's PUBLIC cards, live and read-only (their hand and library only as counts).
  const panelOf = (browser, name) => browser.eval(`(() => {
    const panel = Array.from(document.querySelectorAll('#opponent-list .opponent')).find((p) => p.querySelector('h3').textContent.includes(${JSON.stringify(name)}));
    if (!panel) return null;
    const rows = panel.querySelectorAll('.row'); // the command zone is the only row now; the battlefield is one grid
    const board = panel.querySelector('.battlefield');
    const cards = Array.from(panel.querySelectorAll('.card'));
    return { life: panel.dataset.life, stats: panel.querySelector('p.hint').textContent, onBattlefield: board.querySelectorAll('.card').length, cells: Array.from(board.querySelectorAll('.card')).map((c) => c.dataset.col + ',' + c.dataset.row), inCommandZone: rows[0].querySelectorAll('.card').length, allCards: cards.length, allReadOnly: cards.every((c) => c.disabled), heading: panel.querySelector('h3').textContent };
  })()`);
  const bobSeesAliceBoard = await waitFor(async () => { const p = await panelOf(bob, 'Alice'); return p && p.life === '35' && p.onBattlefield === 1 ? p : null; }, 30000, 250);
  record("Bob's page shows Alice's board live: life 35, one card on her battlefield, two in her command zone", Boolean(bobSeesAliceBoard) && bobSeesAliceBoard.inCommandZone === 2, JSON.stringify(bobSeesAliceBoard ?? await panelOf(bob, 'Alice')));
  record("...and how many cards she holds, but not which: hand 7 and library 22", /Hand 7 · Library 22/.test(bobSeesAliceBoard?.stats ?? ''), bobSeesAliceBoard?.stats);
  record("...and only her public cards are on his page (the battlefield and the command zone: 3 cards), all of them read-only", bobSeesAliceBoard?.allCards === 3 && bobSeesAliceBoard.allReadOnly === true, JSON.stringify(bobSeesAliceBoard));
  record("...and her battlefield card is on the cell she stored (column 0, row 20: a land goes to the bottom-left block; the table's grid has 30 rows since 2026-11-23)", JSON.stringify(bobSeesAliceBoard?.cells) === JSON.stringify(['0,20']), JSON.stringify(bobSeesAliceBoard?.cells));
  // Alice drags her card on the grid with the real mouse; the move is saved as one small write and Bob sees the new cell
  {
    // The hand (large, overlapping from 7 cards) can cover the whole width of her board, and a land starts at the bottom-left, so it may be entirely under her hand and cannot be pressed (log entry 148).
    // Select it with a click (a click event on the element) and lift it out with real Alt+ArrowUp key presses (the board's keyboard move) until the whole card shows, then drag it.
    await alice.eval(`document.querySelector('#battlefield .card').click()`);
    const wholeCardShows = () => alice.eval(`(() => { const card = document.querySelector('#battlefield .card'); const r = card.getBoundingClientRect(); return [0.1, 0.5, 0.9].every((fx) => [0.1, 0.5, 0.9].every((fy) => document.elementFromPoint(r.x + r.width * fx, r.y + r.height * fy)?.closest('.card') === card)); })()`);
    for (let n = 0; n < 40 && !(await wholeCardShows()); n++) {
      await alice.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38, modifiers: 1 });
      await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 });
      await sleep(80);
    }
    const startCell = await alice.eval(`(() => { const c = document.querySelector('#battlefield .card'); return { col: Number(c.dataset.col), row: Number(c.dataset.row) }; })()`);
    await waitFor(async () => { const r = await rest('GET', pathOf('public/battlefield'), cleanup.bob.token); const card = r.json ? Object.values(r.json)[0] : null; return card && card.py === startCell.row ? true : null; }, 15000, 200); // (the nudges are saved before the drag starts)
    const geo = await alice.eval(`(() => { const b = document.getElementById('battlefield').getBoundingClientRect(); const card = document.querySelector('#battlefield .card'); const c = card.getBoundingClientRect(); let spot = null; for (const fy of [0.5, 0.3, 0.7, 0.15, 0.85]) for (const fx of [0.5, 0.3, 0.7, 0.15, 0.85]) { const x = c.x + c.width * fx; const y = c.y + c.height * fy; if (!spot && document.elementFromPoint(x, y)?.closest('.card') === card) spot = { x, y }; } const grid = getComputedStyle(document.getElementById('battlefield')); return { cw: b.width / Number(grid.getPropertyValue('--cols')), ch: b.height / Number(grid.getPropertyValue('--rows')), x: spot?.x ?? c.x + c.width / 2, y: spot?.y ?? c.y + c.height / 2, covered: !spot }; })()`);
    record("the land of her board, lifted out from under her hand with the keyboard, can be pressed", !geo.covered);
    // 16 columns right and as many rows up as it takes to be off her hand (a drop over a card of the hand puts the card back into it)
    let up = 11;
    // (the whole card must be clear of the hand, not only its middle: its chips are at the bottom, and a click on them would hit a card of the hand)
    while (up < 33 && await alice.eval(`(() => [-4, 0, 4].some((dx) => [-5.5, 0, 5.5].some((dy) => { const e = document.elementFromPoint(${geo.x + 16 * geo.cw} + dx * ${geo.cw}, ${geo.y} - ${up} * ${geo.ch} + dy * ${geo.ch})?.closest('.card'); return Boolean(e) && e.parentElement.id === 'hand'; })))()`)) up++;
    const to = { x: geo.x + 16 * geo.cw, y: geo.y - up * geo.ch };
    const expectedCell = `${startCell.col + 16},${startCell.row - up}`;
    const mouse = (page, type, p, buttons) => page.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: type === 'mouseMoved' ? 'none' : 'left', buttons, clickCount: 1 });
    await mouse(alice, 'mouseMoved', geo, 0); await mouse(alice, 'mousePressed', geo, 1);
    for (let step = 1; step <= 8; step++) await mouse(alice, 'mouseMoved', { x: geo.x + (to.x - geo.x) * step / 8, y: geo.y + (to.y - geo.y) * step / 8 }, 1);
    await mouse(alice, 'mouseReleased', to, 0);
    // (the card is held where it was grabbed, so the row it lands on can differ from the pointer's by a row or two: what matters is 16 columns right, clearly higher up, and everyone seeing the same cell)
    const [expectedCol, expectedRow] = expectedCell.split(',').map(Number);
    const landedNear = (cells) => { const m = cells && cells.length === 1 ? /^(\d+),(\d+)$/.exec(cells[0]) : null; return m && Number(m[1]) === expectedCol && Math.abs(Number(m[2]) - expectedRow) <= 3 ? { col: Number(m[1]), row: Number(m[2]) } : null; };
    let landed = null;
    const moved = await waitFor(async () => { const p = await panelOf(bob, 'Alice'); landed = p ? landedNear(p.cells) : null; return landed ? p : null; }, 20000, 250);
    record("Alice drags her card with the mouse (16 columns right, up off her hand) and Bob's page shows it on the new cell, without a refresh", Boolean(moved), JSON.stringify((await panelOf(bob, 'Alice'))?.cells) + ' expected near ' + expectedCell);
    record('...and the database holds that same cell on the public card that Bob can read', Boolean(landed) && Boolean(await waitFor(async () => { const r = await rest('GET', pathOf('public/battlefield'), cleanup.bob.token); const card = r.json ? Object.values(r.json)[0] : null; return card && card.px === landed.col && card.py === landed.row ? true : null; }, 15000, 250)));
  }
  record("...with her name and seat as a heading", /^Seat 1: Alice/.test(bobSeesAliceBoard?.heading ?? ''));
  const aliceSeesBobBoard = await waitFor(async () => { const p = await panelOf(alice, 'Bob'); return p && p.life === '40' && p.inCommandZone === 1 ? p : null; }, 30000, 250);
  record("Alice's page shows Bob's board too: life 40, his commander in the command zone, hand 7", Boolean(aliceSeesBobBoard) && /Hand 7 · Library/.test(aliceSeesBobBoard.stats), JSON.stringify(aliceSeesBobBoard ?? await panelOf(alice, 'Bob')));
  record("...and nobody sees themselves in the list of other players", (await panelOf(alice, 'Alice')) === null && (await panelOf(bob, 'Bob')) === null);
  await lifeClick(alice, 'left');
  const liveUpdate = await waitFor(async () => { const p = await panelOf(bob, 'Alice'); return p && p.life === '36' ? p : null; }, 20000, 250);
  record("when Alice gains a life, Bob's page shows 36 without a refresh", Boolean(liveUpdate));
  await lifeClick(alice, 'right'); // back to 35 for the refresh checks below
  await waitFor(async () => (await panelOf(bob, 'Alice'))?.life === '35' ? true : null, 20000, 250);
  if (process.argv.includes('--screenshot')) { await bob.eval(`document.getElementById('opponents').scrollIntoView()`); await sleep(400); await bob.screenshot('scratch-table-opponent.png'); }

  // A stale or hostile public branch cannot make another player's page show anything it should not. Bob's own account writes the
  // data (the rules let a player write their own public branch), and Alice's page must cope with it.
  const bobPublic = `tables/${code}/public/${cleanup.bob.uid}`;
  // Changed 2026-11-06 with the new database rules: the database now REFUSES a wrong match number, a bad id, junk in a list and a 5,000-
  // character name, so this check asserts those refusals. The page still drops such data if it ever reads it (scripts/test-game-sync.mjs),
  // but it can no longer be shown live, because no hostile writer can get it into the database; the stale-match display ("Has not been
  // dealt a game yet") is no longer exercised in a real browser for the same reason. What stays live is a well-shaped card whose NAME is
  // hostile markup, which no rule can refuse, and which must appear as plain text.
  const refusedWrite = async (label, path, body) => { const r = await rest('PUT', path, cleanup.bob.token, body); record(label, r.status === 401, `HTTP ${r.status}`); };
  await refusedWrite("a match number that is not the table's is refused by the database", `${bobPublic}/match`, 99);
  await refusedWrite('a card with an id that is not a Scryfall id is refused by the database', `${bobPublic}/battlefield`, [{ u: 'c901', i: '"><img src=x onerror=alert(2)>', n: 'Bad id' }]);
  await refusedWrite('junk in a card list is refused by the database', `${bobPublic}/battlefield`, ['junk']);
  await refusedWrite('a 5,000-character card name is refused by the database', `${bobPublic}/battlefield`, [{ u: 'c902', i: uuid(1), n: 'x'.repeat(5000) }]);
  await rest('PUT', `${bobPublic}/battlefield`, cleanup.bob.token, [{ u: 'c900', i: uuid(1), n: '<img src=x onerror=alert(1)>' }]);
  const hostileShown = await waitFor(async () => { const p = await panelOf(alice, 'Bob'); return p && p.onBattlefield === 1 ? p : null; }, 15000, 250);
  record('a card whose name is hostile markup (well shaped, so the rules accept it) is shown', Boolean(hostileShown), JSON.stringify(await panelOf(alice, 'Bob')));
  record("...and no markup from a name or an id became part of Alice's page, no script ran and no dialog opened", (await alice.eval(`document.querySelectorAll('#opponent-list img[src="x"], #opponent-list script').length`)) === 0 && alice.dialogs.length === 0 && !alice.logs.some((l) => /^exception:/.test(l)));
  record("the hostile name is on the page as plain text only (in the card's label)", (await alice.eval(`Array.from(document.querySelectorAll('#opponent-list .card')).some((c) => c.getAttribute('aria-label') === '<img src=x onerror=alert(1)>')`)) === true);
  await rest('DELETE', `${bobPublic}/battlefield`, cleanup.bob.token);

  // Counters and the power/toughness change: Alice sets them with the panel, the database holds them, Bob's page shows them read-only,
  // and they are still there after a refresh.
  await alice.eval(`document.querySelector('#battlefield .card').click()`);
  record('the counter controls stay hidden until Modify is pressed', (await alice.eval(`document.getElementById('marks').hidden`)) === true);
  await act(alice, 'Modify');
  record('and Modify shows the counter controls for her card on the battlefield on the table page', (await alice.eval(`document.getElementById('marks').hidden`)) === false);
  await alice.eval(`document.getElementById('marks-amount').value = '3'`);
  await alice.eval(`Array.from(document.querySelectorAll('#marks button')).find((b) => (b.getAttribute('aria-label') ?? b.textContent) === 'Add counters').click()`);
  await alice.eval(`document.getElementById('marks-amount').value = '2'`);
  await alice.eval(`Array.from(document.querySelectorAll('#marks button')).find((b) => (b.getAttribute('aria-label') ?? b.textContent) === 'Power +').click()`);
  const marksSaved = await waitFor(async () => {
    const r = await rest('GET', pathOf('public/battlefield'), cleanup.bob.token);
    const card = r.json ? Object.values(r.json)[0] : null;
    return card && card.ct && card.ct.p === 3 && card.mp === 2 ? card : null;
  }, 15000, 250);
  record('the database holds three +1/+1 counters and a +2 power change on that card (and no toughness change)', Boolean(marksSaved) && marksSaved.mt === undefined, JSON.stringify(marksSaved));
  const bobSeesMarks = await waitFor(async () => {
    const seen = await bob.eval(`(() => { const p = Array.from(document.querySelectorAll('#opponent-list .opponent')).find((x) => x.querySelector('h3').textContent.includes('Alice')); const c = p && Array.from(p.querySelectorAll('.battlefield .card')).find((x) => x.querySelector('.marks')); return c ? { chips: Array.from(c.querySelectorAll('.marks .chip')).map((x) => x.textContent), change: c.querySelector('.marks .change')?.textContent ?? '', readOnly: c.disabled } : null; })()`);
    return seen && seen.change === '+5/+3' ? seen : null;
  }, 20000, 250);
  record("Bob's page shows the counters and the +5/+3 change on Alice's card, read-only, without a refresh", Boolean(bobSeesMarks) && JSON.stringify(bobSeesMarks.chips) === '["+1/+1 3"]' && bobSeesMarks.readOnly === true, JSON.stringify(bobSeesMarks));
  record("Bob's page has no counter controls for another player's cards", (await bob.eval(`document.getElementById('marks').hidden`)) === true);
  await alice.eval(`document.getElementById('marks-amount').value = '5,000,000,000'`);
  await alice.eval(`document.querySelector('#marks select').value = 'o'`);
  await alice.eval(`Array.from(document.querySelectorAll('#marks button')).find((b) => (b.getAttribute('aria-label') ?? b.textContent) === 'Add counters').click()`);
  const bigSaved = await waitFor(async () => {
    const r = await rest('GET', pathOf('public/battlefield'), cleanup.bob.token);
    const card = r.json ? Object.values(r.json)[0] : null;
    return card && card.ct && card.ct.o === 5000000000 ? card : null;
  }, 15000, 250);
  record('five billion counters are stored exactly (the database keeps whole numbers that large)', Boolean(bigSaved), JSON.stringify(bigSaved));

  // Clicking the numbers on the card itself (real mouse input): saved to the database, and other players' browsers cannot do it.
  const clickMarkOnCard = async (page, selector, button = 'left') => {
    await page.eval(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({ block: 'center' })`);
    const p = await page.eval(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button, buttons: button === 'left' ? 1 : 2, clickCount: 1 });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button, buttons: 0, clickCount: 1 });
  };
  const aliceChip = '#battlefield .card .marks .chip';
  const counterInDb = async () => { const r = await rest('GET', pathOf('public/battlefield'), cleanup.bob.token); const card = r.json ? Object.values(r.json)[0] : null; return card?.ct?.p ?? null; };
  await clickMarkOnCard(alice, aliceChip);
  record('a click on the +1/+1 chip of her card adds a counter and saves it (3 to 4 in the database)', Boolean(await waitFor(async () => (await counterInDb()) === 4 ? true : null, 15000, 250)), String(await counterInDb()));
  await clickMarkOnCard(alice, aliceChip, 'right');
  record('a right click takes it off again (back to 3 in the database)', Boolean(await waitFor(async () => (await counterInDb()) === 3 ? true : null, 15000, 250)), String(await counterInDb()));
  record("Bob's copy of Alice's card has nothing to click: no number on it is a control", (await bob.eval(`document.querySelectorAll('#opponent-list [data-mark]').length`)) === 0);
  await bob.eval(`(() => { const chip = Array.from(document.querySelectorAll('#opponent-list .marks .chip'))[0]; if (chip) { chip.click(); chip.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })); } })()`);
  await sleep(1500);
  record("pressing the numbers on Alice's card in Bob's browser changes nothing in the database", (await counterInDb()) === 3);

  // The right-click menu on the live table (real mouse input): a choice is saved like any move, and other players cannot open it.
  const menuOf = (page) => page.eval(`(() => { const m = document.querySelector('.card-menu'); return m ? { title: m.querySelector('.card-menu-title').textContent, items: [...m.querySelectorAll('[role="menuitem"]')].filter((b) => !b.closest('[hidden]')).map((b) => b.textContent.replace(String.fromCharCode(0x25b8), '').trim()) } : null; })()`);
  const clickMenuText = async (page, text) => {
    const p = await page.eval(`(() => { const b = [...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.replace(String.fromCharCode(0x25b8), '').trim() === ${JSON.stringify(text)}); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    if (!p) throw new Error(`no menu item "${text}"`);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', buttons: 1, clickCount: 1 });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', buttons: 0, clickCount: 1 });
  };
  const aliceCard = '#battlefield .card';
  const tappedInDb = async () => { const r = await rest('GET', pathOf('public/battlefield'), cleanup.bob.token); const card = r.json ? Object.values(r.json)[0] : null; return card ? card.x === 1 : null; };
  // a double click on her card taps it, and again untaps it (saved, and Bob sees it)
  {
  // aim at a spot that is the card itself, not a counter (the card is small and has counters by now)
    const dbl = async () => { const p = await alice.eval(`(() => { const card = document.querySelector('#battlefield .card'); const r = card.getBoundingClientRect(); for (let fy = 0.1; fy < 1; fy += 0.1) for (let fx = 0.9; fx > 0; fx -= 0.1) { const x = r.x + r.width * fx; const y = r.y + r.height * fy; const e = document.elementFromPoint(x, y); if (e && e.closest('.card') === card && !e.closest('[data-mark], [data-badge]')) return { x, y }; } return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`); await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y }); for (const n of [1, 2]) { await alice.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', buttons: 1, clickCount: n }); await alice.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', buttons: 0, clickCount: n }); } };
    await dbl();
    record('a double click on the card of Alice taps it: tapped in the database that Bob can read', Boolean(await waitFor(async () => (await tappedInDb()) === true ? true : null, 15000, 250)));
    await dbl();
    record('...and a second double click untaps it again', Boolean(await waitFor(async () => (await tappedInDb()) === false ? true : null, 15000, 250)));
  }
  await alice.eval(`document.querySelector(${JSON.stringify(aliceCard)}).scrollIntoView({ block: 'center' })`);
  const cardAt = await alice.eval(`(() => { const r = document.querySelector(${JSON.stringify(aliceCard)}).getBoundingClientRect(); return { x: r.x + r.width * 0.85, y: r.y + r.height * 0.06 }; })()`); // the top right corner of the card: the counter chips and the badges are lower or on the left (a card is only 28 pixels wide at 1366x650, so the chips cover most of it)
  if (process.argv.includes('--screenshot')) { await alice.screenshot('scratch-table-alice-before-menu.png'); console.log('card at', JSON.stringify(cardAt), 'window', JSON.stringify(await alice.eval(`({ w: innerWidth, h: innerHeight, rect: document.querySelector(${JSON.stringify(aliceCard)}).getBoundingClientRect().toJSON(), under: (() => { const r = document.querySelector(${JSON.stringify(aliceCard)}).getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + 30); return e ? e.tagName + '.' + e.className : null; })() })`))); }
  await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cardAt.x, y: cardAt.y });
  await alice.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cardAt.x, y: cardAt.y, button: 'right', buttons: 2, clickCount: 1 });
  await alice.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cardAt.x, y: cardAt.y, button: 'right', buttons: 0, clickCount: 1 });
  await sleep(150);
  const aliceMenu = await menuOf(alice);
  record("a right click on Alice's card opens its menu on the table page (Tap, View details, Modify, Flip, Card state, the counters, Attack, Choose Target, Block Target, Create copy, Add to the stack, Ping card, Move to: log entries 428 and 474, grouped since 2026-12-10)", Boolean(aliceMenu) && JSON.stringify(aliceMenu.items.filter((item) => item !== 'Mark damage...')) === JSON.stringify(['Tap', 'View details', 'Modify...', 'Flip', 'Card state', '+1/+1 counter', '+1/+1 counters X...', 'Add counter', 'Attack', 'Choose Target', 'Block Target', 'Create copy', 'Add to the stack', 'Ping card', 'Move to']), JSON.stringify(aliceMenu));
  const attackKey = await alice.eval(`[...document.querySelectorAll('.card-menu .has-sub')].find((b) => b.textContent.trim().startsWith('Attack'))?.dataset.key ?? null`);
  record('...and its Attack line shows its key, A (log entry 493)', attackKey === 'A', JSON.stringify(attackKey));
  if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-attack-key.png');
  await clickMenuText(alice, 'Tap');
  record('Tap from the menu is saved: the card is tapped in the database that Bob can read', Boolean(await waitFor(async () => (await tappedInDb()) === true ? true : null, 15000, 250)));
  record("...and Bob's page shows Alice's card tapped, without a refresh", Boolean(await waitFor(async () => (await bob.eval(`Array.from(document.querySelectorAll('#opponent-list .opponent')).some((p) => p.querySelector('h3').textContent.includes('Alice') && p.querySelector('.card.tapped'))`)) ? true : null, 20000, 250)));
  const bobMenuTry = await bob.eval(`(() => { const card = document.querySelector('#opponent-list .opponent .card'); if (!card) return null; const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 50, clientY: 50 }); card.dispatchEvent(e); return { prevented: e.defaultPrevented, menus: document.querySelectorAll('.card-menu').length, items: [...document.querySelectorAll('.card-menu [role="menuitem"]')].map((x) => x.textContent.trim()) }; })()`);
  await bob.eval(`import('/src/card-menu.js').then((m) => m.closeCardMenu())`); // (so the menu can't be in the way of the next steps)
  // (2026-12-08) since entry 471 another player's card has a menu of one line, for an effect until end of turn; nothing of Alice's own menu (Tap, Move to) is offered to Bob
  record("a right click on Alice's card in Bob's browser opens only \"Until end of turn...\" (log entry 471), none of her own menu", bobMenuTry && bobMenuTry.prevented === true && bobMenuTry.menus === 1 && JSON.stringify(bobMenuTry.items) === JSON.stringify(['Until end of turn...']), JSON.stringify(bobMenuTry));
  const tappedAt = await alice.eval(`(() => { const card = document.querySelector('#battlefield .card'); const r = card.getBoundingClientRect(); for (let fy = 0.1; fy < 1; fy += 0.1) for (let fx = 0.9; fx > 0; fx -= 0.1) { const x = r.x + r.width * fx; const y = r.y + r.height * fy; const e = document.elementFromPoint(x, y); if (e && e.closest('.card') === card && !e.closest('[data-mark], [data-badge]')) return { x, y }; } return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`); // a tapped card is a small landscape box now: aim at a spot that is the card itself, not a counter or a badge
  await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: tappedAt.x, y: tappedAt.y });
  await alice.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: tappedAt.x, y: tappedAt.y, button: 'right', buttons: 2, clickCount: 1 });
  await alice.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: tappedAt.x, y: tappedAt.y, button: 'right', buttons: 0, clickCount: 1 });
  await sleep(150);
  record('the menu then offers Untap, and choosing it untaps the card in the database', (await menuOf(alice))?.items[0] === 'Untap' && (await clickMenuText(alice, 'Untap'), Boolean(await waitFor(async () => (await tappedInDb()) === false ? true : null, 15000, 250))));

  const handBeforeRefresh = Object.values((await rest('GET', pathOf('private/hand'), cleanup.alice.token)).json).map((card) => card.u).sort().join();
  await alice.goto(`http://127.0.0.1:${PORT}/table/${code}`);
  const restored = await waitFor(async () => (await count(alice, '#hand .card')) === 7 && (await count(alice, '#battlefield .card')) === 1 ? true : null, 30000, 200);
  record('after a refresh Alice has the same game: 7 in hand, 1 on the battlefield, life 35', Boolean(restored) && (await text(alice, 'life')) === '35' && /back/i.test(await text(alice, 'deck-line')), `${await text(alice, 'life')} ${await text(alice, 'deck-line')}`);
  const marksAfterRefresh = await waitFor(async () => {
    const seen = await alice.eval(`(() => { const c = Array.from(document.querySelectorAll('#battlefield .card')).find((x) => x.querySelector('.marks')); return c ? { chips: Array.from(c.querySelectorAll('.marks .chip')).map((x) => x.textContent), change: c.querySelector('.marks .change')?.textContent ?? '' } : null; })()`);
    return seen && seen.chips.length === 2 ? seen : null;
  }, 15000, 250);
  record('after a refresh her card still has its counters and its +5/+3 change (read back from the database)', Boolean(marksAfterRefresh) && JSON.stringify(marksAfterRefresh.chips) === '["+1/+1 3","Other 5B"]' && marksAfterRefresh.change === '+5/+3', JSON.stringify(marksAfterRefresh));
  const handAfter = Object.values((await rest('GET', pathOf('private/hand'), cleanup.alice.token)).json).map((card) => card.u).sort().join();
  record('...and it was put back, not dealt again: the hand in the database is exactly the one she left', handAfter === handBeforeRefresh && handAfter.split(',').length === 7, handAfter);
  record('...and 6 of those 7 cards were in her first hand (one was played, one was drawn)', handAfter.split(',').filter((u) => handBefore.includes(u)).length === 6);
  // Dealing a new hand one card at a time on the table page: the shuffle sound, then the cards with a draw sound each. The game is dealt and SAVED at once; only what is
  // shown is staged. (It comes after the checks that compare Alice's hand with her first one, because a mulligan changes the hand.)
  {
    const handBefore = await count(alice, '#hand .card');
    await alice.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    await alice.eval(`window.__plays = []; HTMLMediaElement.prototype.play = function () { window.__plays.push(new URL(this.src).pathname); return Promise.resolve(); };`); // the page was reloaded since the earlier recorder
    const oldHandKeys = JSON.stringify(Object.values((await rest('GET', pathOf('private/hand'), cleanup.alice.token)).json ?? {}).map((card) => card.u).sort());
    await alice.eval(`document.getElementById('hand-caret').click()`); await sleep(200); await alice.eval(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === 'Mulligan').click()`); // (Mulligan is in the hand's menu since 2026-11-20)
    // (the hand first gathers into the library and the library is shuffled, as on the solo table since 2026-11-20; the shuffle sound comes then, and the new hand is dealt right after the animation)
    const firstSound = await waitFor(async () => { const plays = await alice.eval(`window.__plays`); return plays.length ? plays : null; }, 8000, 30);
    record('Mulligan on the table page: the hand gathers into the library, then the shuffle sound, before any card is dealt', Array.isArray(firstSound) && firstSound[0] === '/sfx/shuffle.mp3', JSON.stringify(firstSound));
    // (the old hand of 7 shows and stays saved until the animation is over, so both waits look for the NEW hand: other cards in the database, and the 7 draw sounds of its deal)
    const savedAtOnce = await waitFor(async () => { const r = await rest('GET', pathOf('private/hand'), cleanup.alice.token); const keys = JSON.stringify(Object.values(r.json ?? {}).map((card) => card.u).sort()); return r.json && Object.keys(r.json).length === 7 && keys !== oldHandKeys ? true : null; }, 15000, 250);
    record('...and the new hand of 7 is saved in the database without waiting for the cards to be dealt', Boolean(savedAtOnce));
    await waitFor(async () => ((await alice.eval(`window.__plays.length`)) >= 8 ? true : null), 8000, 50);
    await sleep(300);
    const plays = await alice.eval(`window.__plays`);
    record('then 7 draw sounds follow, one for each card, and the hand shows 7', JSON.stringify(plays) === JSON.stringify(['/sfx/shuffle.mp3', ...Array(7).fill('/sfx/draw.mp3')]) && (await count(alice, '#hand .card')) === 7, `${JSON.stringify(plays)} ${await count(alice, '#hand .card')}`);
    await alice.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    for (let n = 7; n < handBefore; n++) await click(alice, 'draw'); // back to the size the hand had, as the checks below expect
    await waitFor(async () => (await count(alice, '#hand .card')) === Math.max(handBefore, 7) ? true : null, 8000, 50);
  }

  // Pinging a card (shared/ping.mjs): Alice shows one of her battlefield cards to the table. The record is one small write on HER branch; both pages show the spotlight and the card
  // glows on both screens; closing it is local; a refresh does not bring an old ping back; a card in the hand cannot be pinged. (Needs the rules published with the ping field.)
  {
    const spot = (page) => // (the card corner is always there: with no ping and no selected card it is empty, which counts as hidden here)
     page.eval(`(() => { const r = document.getElementById('spotlight'); return { hidden: r.hidden || r.classList.contains('is-empty'), name: r.querySelector('.spot-name')?.textContent ?? '', line: r.querySelector('.spot-line')?.textContent ?? '', src: r.querySelector('.spot-picture')?.getAttribute('src') ?? '' }; })()`);
    const battlefieldCard = (await rest('GET', pathOf('public/battlefield'), cleanup.bob.token)).json;
    const first = battlefieldCard ? Object.values(battlefieldCard)[0] : null;
    record('Alice has a card on the battlefield to ping', Boolean(first?.n && first?.u), JSON.stringify(first));
    const aliceCard = `#battlefield .card`;
    await alice.eval(`document.querySelector(${JSON.stringify(aliceCard)}).click()`);
    await sleep(200);
    await act(alice, 'Ping card');
    const stored = await waitFor(async () => { const r = (await rest('GET', pathOf('public/ping'), cleanup.bob.token)).json; return r && r.k ? r : null; }, 15000, 250);
    record('the ping is ONE small record on Alice\'s own branch: a number and the card, nothing else', Boolean(stored) && Object.keys(stored).sort().join() === 'card,k' && Number.isInteger(stored.k) && stored.card.u === first?.u && stored.card.n === first?.n && stored.card.i === first?.i, JSON.stringify(stored));
    const aliceSees = await waitFor(async () => { const v = await spot(alice); return v.hidden ? null : v; }, 5000, 100);
    record('Alice\'s own page shows her ping at once: who, which card, and the card\'s picture (normal size)', Boolean(aliceSees) && aliceSees.name === first?.n && /^Seat 1: Alice pinged /.test(aliceSees.line) && aliceSees.src.includes('/normal/') , JSON.stringify(aliceSees));
    const bobSees = await waitFor(async () => { const v = await spot(bob); return v.hidden ? null : v; }, 20000, 250);
    record('Bob\'s page shows the same ping: the sentence names Alice and her seat, and the card', Boolean(bobSees) && bobSees.name === first?.n && bobSees.line === `Seat 1: Alice pinged ${first?.n}.` && bobSees.src.includes('/normal/'), JSON.stringify(bobSees));
    const glowOnBob = await waitFor(async () => (await bob.eval(`document.querySelectorAll('#opponent-list .opponent .card.pinged').length`)) >= 1 ? true : null, 5000, 100);
    record('the pinged card glows in Alice\'s panel on Bob\'s screen, and on Alice\'s own screen too', Boolean(glowOnBob) && (await alice.eval(`document.querySelectorAll('#game .card.pinged').length`)) >= 1);
    await bob.eval(`document.querySelector('#spotlight .spot-close').click()`);
    record('Bob closes his spotlight; Alice\'s stays open (closing is local)', (await spot(bob)).hidden === true && (await spot(alice)).hidden === false);
    // the card corner: a ping stays while the same card is selected, and selecting another card replaces it
    const pingSrc = (await spot(alice)).src;
    await alice.eval(`document.querySelector('#hand .card').click()`);
    await sleep(300);
    const afterSelect = await spot(alice);
    record('on Alice\'s page, selecting another card (from her hand) replaces her ping in the corner with that card (the ping sentence is gone; both cards here happen to be an Island)', !afterSelect.hidden && afterSelect.line === '' && afterSelect.src.includes('/normal/'), JSON.stringify(afterSelect));
    await alice.eval(`document.querySelector('#battlefield').click()`);
    await sleep(200);
    record('and clicking the empty battlefield deselects it but the corner keeps showing it (until another is selected)', (await alice.eval(`document.querySelectorAll('.card.selected').length`)) === 0 && (await spot(alice)).src === afterSelect.src);

    // the right-click menu path, a second ping of the same card (the number must differ so Bob shows it again)
    await sleep(900);
    await alice.eval(`document.querySelector(${JSON.stringify(aliceCard)}).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 300, button: 2 }))`);
    await sleep(300);
    const offered = await alice.eval(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].map((b) => b.textContent.replace(/[^A-Za-z/ ]/g, '').trim())`);
    record('the right-click menu of a battlefield card offers Ping card', offered.includes('Ping card'), JSON.stringify(offered));
    await alice.eval(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((b) => b.textContent.includes('Ping card')).click()`);
    const second = await waitFor(async () => { const r = (await rest('GET', pathOf('public/ping'), cleanup.bob.token)).json; return r && r.k !== stored?.k ? r : null; }, 15000, 250);
    record('pinging from the menu writes a record with a DIFFERENT number', Boolean(second) && second.k > stored.k, JSON.stringify([stored?.k, second?.k]));
    const bobAgain = await waitFor(async () => { const v = await spot(bob); return v.hidden ? null : v; }, 20000, 250);
    record('and Bob\'s page shows it again, after he had closed the first', Boolean(bobAgain) && bobAgain.name === first?.n);
    // Seen and Close for all (2026-11-26 feedback, rules batch 2): Bob says he saw it, Alice's ping lists him, and Alice closes it for everyone
    await bob.eval(`document.getElementById('ping-seen')?.click()`);
    const ack = await waitFor(async () => { const r = (await rest('GET', `tables/${code}/public/${cleanup.bob.uid}/ack`, cleanup.bob.token)).json; return r ? r : null; }, 15000, 250);
    record('Bob presses Seen: his own branch says he saw Alice\'s ping (its number)', Boolean(ack) && Object.values(ack)[0] === second?.k, JSON.stringify(ack));
    const seenNote = await waitFor(async () => { const t = await alice.eval(`document.querySelector('#spotlight .spot-note')?.textContent ?? ''`); return /Seen by Bob/.test(t) ? t : null; }, 15000, 250);
    record('...and Alice\'s ping says Seen by Bob', Boolean(seenNote), String(seenNote));
    await alice.eval(`document.getElementById('ping-close-all')?.click()`);
    const goneForBob = await waitFor(async () => ((await spot(bob)).hidden ? true : null), 15000, 250);
    record('Alice presses Close for all: the ping goes from Bob\'s screen too', Boolean(goneForBob));

    // a refresh does not bring an old ping back
    await bob.eval(`location.reload()`);
    await waitFor(async () => (await bob.eval(`document.getElementById('game')?.hidden === false`)) ? true : null, 30000, 250);
    await sleep(2500);
    record('after Bob refreshes his page the old ping is not shown again', (await spot(bob)).hidden === true);

    // a card in the hand cannot be pinged: not from the buttons, not from the menu (a ping would reveal it)
    await alice.eval(`document.querySelector('#hand .card').click()`);
    await sleep(200);
    record('a card in the hand has no Ping card in its menu', !(await buttonLabels()).includes('Ping card'));
    await alice.eval(`document.querySelector('#hand .card').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 700, button: 2 }))`);
    await sleep(300);
    record('...and no Ping card item in its right-click menu', (await alice.eval(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].some((b) => b.textContent.includes('Ping'))`)) === false);
    await alice.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);
    await alice.eval(`document.querySelector('#spotlight .spot-close').click()`);
  }

  // Turning a two-sided card over: Alice takes Delver (a transform card) out of her sideboard, plays it and turns it over. The database
  // holds only a turned-over mark (bk), and Bob's page, which knows from its own card list that the card has a back, shows the back.
  const delverOf = (browser, where) => browser.eval(`(() => {
    const cards = Array.from(document.querySelectorAll(${JSON.stringify(where)}));
    const card = cards.find((c) => (c.getAttribute('aria-label') || '').startsWith('Delver'));
    if (!card) return null;
    const img = card.querySelector('img');
    return { label: card.getAttribute('aria-label'), src: img ? img.getAttribute('src') : null, parent: card.parentElement.id, disabled: card.disabled };
  })()`);
  const delverInDb = async () => { const r = await rest('GET', pathOf('public/battlefield'), cleanup.bob.token); return r.json ? Object.values(r.json).find((c) => c.n?.startsWith('Delver')) ?? null : null; };
  await click(alice, 'pile-sideboard');
  const sideRows = await waitFor(async () => { const n = await count(alice, '#viewer-list .card'); return n >= 1 ? n : null; }, 10000, 100);
  record("Alice's sideboard holds the Delver (the one card the deck put there)", sideRows === 1 && (await alice.eval(`document.querySelector('#viewer-list .card').getAttribute('aria-label')`)).includes('Delver'), `rows ${sideRows} | button: ${await text(alice, 'pile-sideboard')} | viewer hidden: ${await alice.eval(`document.getElementById('viewer').hidden`)} | db sideboard: ${JSON.stringify((await rest('GET', pathOf('private/sideboard'), cleanup.alice.token)).json)} | deck line: ${await text(alice, 'deck-line')}`);
  await alice.eval(`document.querySelector('#viewer-list .card').click()`);
  await act(alice, 'To battlefield');
  const delverPlayed = await waitFor(async () => (await delverInDb()) ? true : null, 15000, 250);
  record('playing it puts it on the public battlefield, showing its front: no turned-over mark in the database', Boolean(delverPlayed) && (await delverInDb()).bk === undefined, JSON.stringify(await delverInDb()));
  record('her right-click menu offers Flip double-faced card for it (the page found its back face by name in the card list)', (await buttonLabels()).includes('Flip double-faced card'), (await buttonLabels()).join(' | '));
  await act(alice, 'Flip double-faced card');
  const delverTurned = await waitFor(async () => (await delverInDb())?.bk === 1 ? await delverInDb() : null, 15000, 250);
  record('turning it over saves exactly one small mark on that card: bk is 1, and no back-face field (b) is stored', Boolean(delverTurned) && delverTurned.bk === 1 && !('b' in delverTurned) && !('turned' in delverTurned), JSON.stringify(delverTurned));
  const aliceDelver = await delverOf(alice, '#battlefield .card');
  record("on Alice's page it shows the back picture, says it is turned over, and button now says how to turn it back", Boolean(aliceDelver) && aliceDelver.src.includes('/back/') && /turned over/.test(aliceDelver.label) && (await buttonLabels()).includes('Flip double-faced card'), JSON.stringify(aliceDelver));
  const bobDelver = await waitFor(async () => { const d = await delverOf(bob, '#opponent-list .opponent .card'); return d && d.src?.includes('/back/') ? d : null; }, 20000, 250);
  record("Bob's page, without a refresh, shows the BACK picture and the label turned over on Alice's card, and the card is read-only", Boolean(bobDelver) && /turned over/.test(bobDelver.label) && bobDelver.disabled === true, JSON.stringify(bobDelver));
  const bobLabelsFor = await bob.eval(`Array.from(document.querySelectorAll('#opponent-list .opponent button')).map((b) => b.textContent).join('|')`);
  record("Bob's page offers no Flip double-faced card button for Alice's card", !/Flip double-faced card|Turn back/.test(bobLabelsFor), bobLabelsFor);
  // Create copy: a copy copies only the face that shows. Alice's Delver is turned over, so the copy is Insectile Aberration, a 3/2 with the
  // back picture. What is stored must be small and valid: the type line of ONE face (a whole "A // B" line is over the 60 characters a
  // stored token may have for 93 cards, which would make the copy vanish for everyone who reads it).
  const copyInDb = async () => { const r = await rest('GET', pathOf('public/battlefield'), cleanup.bob.token); return r.json ? Object.values(r.json).find((c) => c.tok === 1 && c.n === 'Insectile Aberration') ?? null : null; };
  const faceOf = (browser, where, prefix) => browser.eval(`(() => { const card = Array.from(document.querySelectorAll(${JSON.stringify(where)})).find((c) => (c.getAttribute('aria-label') || '').startsWith(${JSON.stringify(prefix)})); if (!card) return null; const img = card.querySelector('img'); return { label: card.getAttribute('aria-label'), src: img ? img.getAttribute('src') : null, disabled: card.disabled }; })()`);
  record('her selected-card buttons offer Create copy for the turned Delver', (await buttonLabels()).includes('Create copy'), (await buttonLabels()).join(' | '));
  await act(alice, 'Create copy');
  const copyStored = await waitFor(async () => (await copyInDb()) ?? null, 15000, 250);
  record('the copy is saved as a small token of the BACK face: its name, ONE face\'s type line, its 3/2, bk 1, and no back-face or counter fields', Boolean(copyStored) && copyStored.tt === 'Creature — Human Insect' && copyStored.pt === '3/2' && copyStored.bk === 1 && copyStored.tok === 1 && !('b' in copyStored) && !('ct' in copyStored) && copyStored.tt.length <= 60, JSON.stringify(copyStored));
  const aliceCopy = await waitFor(async () => { const d = await faceOf(alice, '#battlefield .card', 'Insectile Aberration'); return d && d.src?.includes('/back/') ? d : null; }, 15000, 250);
  record('on Alice\'s page the copy shows the back picture, and is not called turned over (it is a copy, not a two-sided card)', Boolean(aliceCopy) && !/turned over/.test(aliceCopy.label), JSON.stringify(aliceCopy));
  const bobCopy = await waitFor(async () => { const d = await faceOf(bob, '#opponent-list .opponent .card', 'Insectile Aberration'); return d && d.src?.includes('/back/') ? d : null; }, 20000, 250);
  record('Bob\'s page shows the copy too, read-only, with the back picture and without a refresh (it is a valid card for him)', Boolean(bobCopy) && bobCopy.disabled === true, JSON.stringify(bobCopy));
  await alice.goto(`http://127.0.0.1:${PORT}/table/${code}`);
  const copyAfterRefresh = await waitFor(async () => { const d = await faceOf(alice, '#battlefield .card', 'Insectile Aberration'); return d && d.src?.includes('/back/') ? d : null; }, 30000, 250);
  record('after a refresh the copy is still there with the back picture (read back from the database)', Boolean(copyAfterRefresh), JSON.stringify(copyAfterRefresh));
  const delverAfterRefresh = await waitFor(async () => { const d = await delverOf(alice, '#battlefield .card'); return d && d.src?.includes('/back/') ? d : null; }, 30000, 250);
  record('after a refresh Alice\'s Delver is still turned over (read back from the database)', Boolean(delverAfterRefresh) && /turned over/.test(delverAfterRefresh.label), JSON.stringify(delverAfterRefresh));
  // Create token on the table page (2026-11-20): a token made from the window is saved like any card, so Bob sees it and a refresh keeps it.
  const tokenInDb = async () => { const r = await rest('GET', pathOf('public/battlefield'), cleanup.bob.token); return r.json ? Object.values(r.json).find((c) => c.tok === 1 && c.n === 'Goblin') ?? null : null; };
  const rightClickEmpty = async (page) => {
    // (a spot no card covers: since 2026-12-04 a token lands where the menu was opened, so the same spot holds a card the second time)
    const [x, y] = await page.eval(`(() => { const b = document.getElementById('battlefield').getBoundingClientRect(); for (const [fx, fy] of [[0.8, 0.25], [0.6, 0.25], [0.8, 0.5], [0.4, 0.25], [0.6, 0.5], [0.2, 0.25]]) { const x = Math.round(b.left + b.width * fx), y = Math.round(b.top + b.height * fy); if (!document.elementFromPoint(x, y)?.closest('.card')) return [x, y]; } return [Math.round(b.left + b.width * 0.8), Math.round(b.top + b.height * 0.25)]; })()`);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'right', clickCount: 1 });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'right', clickCount: 1 });
    await sleep(300);
  };
  await rightClickEmpty(alice);
  record('a right click on empty battlefield offers Create token, Create emblem and Add a card first on the table page', JSON.stringify((await alice.eval(`[...document.querySelectorAll('.card-menu [role=menuitem]')].map((x) => x.textContent)`)).slice(0, 4)) === '["Create token...","Create emblem...","Create note...","Add a card..."]');
  await alice.eval(`document.querySelector('.card-menu [role=menuitem]').click()`);
  await waitFor(async () => ((await alice.eval(`document.querySelectorAll('.token-tile').length`)) > 0) || null, 10000, 100);
  await alice.eval(`[...document.querySelectorAll('.token-section')].flatMap((section) => [...section.querySelectorAll('.token-tile')]).find((tile) => tile.querySelector('strong').textContent === 'Goblin' && /1\\/1, red/.test(tile.textContent)).click()`);
  const tokenStored = await waitFor(async () => (await tokenInDb()) ?? null, 15000, 250);
  record('the Goblin token is saved as a small token: its name, type line, 1/1, red, and the Scryfall id of its picture', Boolean(tokenStored) && /^Token Creature/.test(tokenStored.tt) && tokenStored.pt === '1/1' && tokenStored.cl === 'R' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(tokenStored.i), JSON.stringify(tokenStored));
  await alice.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  const bobToken = await waitFor(async () => { const d = await faceOf(bob, '#opponent-list .opponent .card', 'Goblin'); return d ?? null; }, 20000, 250);
  record('Bob\'s page shows the Goblin token on Alice\'s board without a refresh, read-only', Boolean(bobToken) && bobToken.disabled === true, JSON.stringify(bobToken));
  await alice.goto(`http://127.0.0.1:${PORT}/table/${code}`);
  const tokenAfterRefresh = await waitFor(async () => { const d = await faceOf(alice, '#battlefield .card', 'Goblin'); return d ?? null; }, 30000, 250);
  record('after a refresh the token is still on Alice\'s battlefield (read back from the database)', Boolean(tokenAfterRefresh), JSON.stringify(tokenAfterRefresh));
  // Emblems on the table page (2026-11-20): saved with their type line and a count (em), in the command zone; several of one are a count, not another card.
  const emblemsInDb = async () => { const r = await rest('GET', pathOf('public/command'), cleanup.bob.token); return r.json ? Object.values(r.json).filter((c) => c.em !== undefined) : []; };
  const makeEmblem = async () => {
    await rightClickEmpty(alice);
    await alice.eval(`[...document.querySelectorAll('.card-menu [role=menuitem]')][1].click()`);
    await waitFor(async () => ((await alice.eval(`document.querySelectorAll('.token-tile').length`)) > 0) || null, 10000, 100);
    await alice.eval(`(() => { const f = document.querySelector('.token-picker input[type=search]'); f.value = 'sun'; f.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await sleep(200);
    await alice.eval(`[...document.querySelectorAll('.token-tile')].find((t) => t.querySelector('strong').textContent === "Elspeth, Sun's Champion Emblem").click()`);
    await sleep(500);
    await alice.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await sleep(200);
  };
  await rightClickEmpty(alice);
  record('the empty-battlefield menu on the table page offers Create token, Create emblem and Add a card first', JSON.stringify((await alice.eval(`[...document.querySelectorAll('.card-menu [role=menuitem]')].map((x) => x.textContent)`)).slice(0, 4)) === '["Create token...","Create emblem...","Create note...","Add a card..."]');
  await alice.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await makeEmblem();
  const emblemStored = await waitFor(async () => { const e = await emblemsInDb(); return e.length === 1 ? e[0] : null; }, 15000, 250);
  record('the emblem is saved in her command zone with its type line and a count of 1 (no token marks)', Boolean(emblemStored) && emblemStored.em === 1 && /^Emblem/.test(emblemStored.tt) && emblemStored.tok === undefined && emblemStored.n === "Elspeth, Sun's Champion Emblem", JSON.stringify(emblemStored));
  await makeEmblem();
  const emblemTwice = await waitFor(async () => { const e = await emblemsInDb(); return e.length === 1 && e[0].em === 2 ? e[0] : null; }, 15000, 250);
  record('making the same emblem again keeps one card and counts it up (em 2)', Boolean(emblemTwice), JSON.stringify(await emblemsInDb()));
  const bobEmblem = await waitFor(async () => { const d = await bob.eval(`(() => { const c = [...document.querySelectorAll('#opponent-list .opponent .card')].find((x) => (x.getAttribute('aria-label') || '').startsWith("Elspeth, Sun's Champion Emblem")); return c ? { count: c.querySelector('.emblem-count')?.textContent ?? null, disabled: c.disabled } : null; })()`); return d && d.count === '2x' ? d : null; }, 20000, 250);
  record("Bob's page shows the emblem on Alice's panel with its 2x count, read-only, without a refresh", Boolean(bobEmblem) && bobEmblem.disabled === true, JSON.stringify(bobEmblem));
  record('on Alice\'s own page it is in a row of its own by the command zone with the same count', (await alice.eval(`document.querySelector('#command-zone .emblem-row .emblem-count')?.textContent`)) === '2x');
  await alice.goto(`http://127.0.0.1:${PORT}/table/${code}`);
  const emblemAfterRefresh = await waitFor(async () => (await alice.eval(`document.querySelector('#command-zone .emblem-row .emblem-count')?.textContent`)) === '2x' ? true : null, 30000, 250);
  record('after a refresh the emblem and its count are still there (read back from the database)', Boolean(emblemAfterRefresh));
  const emblemCenter = await alice.eval(`(() => { const b = document.querySelector('#command-zone .emblem-row .card').getBoundingClientRect(); return [Math.round(b.left + b.width / 2), Math.round(b.top + b.height / 2)]; })()`);
  await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: emblemCenter[0], y: emblemCenter[1] });
  await alice.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: emblemCenter[0], y: emblemCenter[1], button: 'right', clickCount: 1 });
  await alice.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: emblemCenter[0], y: emblemCenter[1], button: 'right', clickCount: 1 });
  await sleep(300);
  record('a right click on the emblem offers only Remove one and Remove all', JSON.stringify(await alice.eval(`[...document.querySelectorAll('.card-menu [role=menuitem]')].map((x) => x.textContent)`)) === '["Remove one","Remove all"]');
  await alice.eval(`[...document.querySelectorAll('.card-menu [role=menuitem]')][1].click()`);
  const emblemGone = await waitFor(async () => ((await emblemsInDb()).length === 0) ? true : null, 15000, 250);
  record('Remove all takes the emblem out of the database', Boolean(emblemGone));
  await alice.eval(`Array.from(document.querySelectorAll('#battlefield .card')).find((c) => (c.getAttribute('aria-label') || '').startsWith('Delver')).click()`);
  await act(alice, 'Flip double-faced card');
  const delverBack = await waitFor(async () => { const d = await delverInDb(); return d && d.bk === undefined ? d : null; }, 15000, 250);
  record('turning it back removes the mark from the database (nothing is stored for a card showing its front)', Boolean(delverBack), JSON.stringify(await delverInDb()));
  const bobFront = await waitFor(async () => { const d = await delverOf(bob, '#opponent-list .opponent .card'); return d && d.src?.includes('/front/') ? d : null; }, 20000, 250);
  record("and Bob's page shows the front picture again", Boolean(bobFront) && !/turned over/.test(bobFront.label), JSON.stringify(bobFront));
  // Player counters and commander damage, as chips next to the life total, set from a right-click on the life. Alice's table is a Commander table, so her menu has commander
  // damage for every seat with a commander (hers and Bob's). The damage is stored as one number per seat on HER public branch (she took it), and Bob's page shows it as chips on her panel, read-only.
  // Only the counters the PUBLISHED rules accept are offered on this table (poison, energy, experience); the rest are for the solo table until the rules are changed.
  const rightClickLife = async (page) => {
    const p = await page.eval(`(() => { const r = document.querySelector('#life-grip').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`); // the word Life above the number: a right-click on the NUMBER lowers life
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'right', buttons: 2, clickCount: 1 });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'right', buttons: 0, clickCount: 1 });
    await sleep(150);
  };
  // (the right-click opens the counters panel since 2026-12-04: one button a line, a click adds 1, Shift 5, a right-click takes away)
  const countersOf = (page) => page.eval(`(() => { const p = document.querySelector('.counter-panel'); return p ? [...p.querySelectorAll('.cp-row')].map((r) => r.dataset.id + '=' + r.querySelector('.cp-count').textContent) : null; })()`);
  const clickRow = async (page, id, { right = false, shift = false } = {}) => {
    const p = await page.eval(`(() => { const b = document.querySelector('.counter-panel .cp-row[data-id="${id}"] .cp-count'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    if (!p) return;
    const base = { x: p.x, y: p.y, button: right ? 'right' : 'left', modifiers: shift ? 8 : 0, clickCount: 1 };
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y });
    await page.send('Input.dispatchMouseEvent', { ...base, type: 'mousePressed', buttons: right ? 2 : 1 });
    await page.send('Input.dispatchMouseEvent', { ...base, type: 'mouseReleased', buttons: 0 });
    await sleep(150);
  };
  const lifeMenuPick = async (page, id, steps) => { await rightClickLife(page); for (const step of steps) await clickRow(page, id, step); await closeAnyMenu(page); };
  const closeAnyMenu = async (page) => { await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(60); };
  const chipFacts = (browser, scope) => browser.eval(`(() => { const box = document.querySelector(${JSON.stringify(scope)}); if (!box) return null; return [...box.querySelectorAll('.counter-chip')].map((c) => ({ id: c.dataset.id, number: c.querySelector('.chip-count').hidden ? null : c.querySelector('.chip-count').textContent, label: c.getAttribute('aria-label'), lethal: c.classList.contains('lethal'), word: !c.querySelector('.chip-lethal').hidden, buttons: c.querySelectorAll('button').length })); })()`);
  const onAlice = `#opponent-list .opponent[data-uid="${cleanup.alice.uid}"] .opponent-counters`;
  const hit = (chips, id) => (chips ?? []).find((c) => c.id === id) ?? null;
  await rightClickLife(alice);
  const aliceLifeMenu = await countersOf(alice);
  await closeAnyMenu(alice);
  const EVERY_COUNTER = ['poison', 'energy', 'experience', 'rad', 'ticket', 'speed', 'ring'].map((k) => `counter:${k}=0`).concat(['monarch', 'initiative', 'blessing'].map((k) => `counter:${k}=Off`)); // (every counter and mark since rules batch 4, log entry 423)
  record('Alice has no counters section any more; a right-click on her life opens the counters panel: commander damage from Bob, then the counters the database accepts', JSON.stringify(aliceLifeMenu) === JSON.stringify(['damage:2=0', ...EVERY_COUNTER]) && (await count(alice, '#counters, #player-counters, #commander-damage-block')) === 0, JSON.stringify(aliceLifeMenu));
  const zonesFacts = await alice.eval(`({ stacks: ['library', 'graveyard', 'exile'].map((z) => document.getElementById('pile-' + z).classList.contains('pile-stack')), libraryBack: document.querySelector('#pile-library .stack-face').classList.contains('back'), slots: document.querySelectorAll('#command .cmd-slot').length, taxShown: [...document.querySelectorAll('#command .tax')].filter((t) => !t.hidden).length, sideboardInSettings: Boolean(document.querySelector('#settings-menu #pile-sideboard')) })`);
  record('on the live table the piles are stacks, the command zone has its two outlined slots, each slot shows its commander tax (stored as its own write since 2026-11-23), and the sideboard is in Settings', zonesFacts.stacks.every(Boolean) && zonesFacts.libraryBack && zonesFacts.slots === 2 && zonesFacts.taxShown === 2 && zonesFacts.sideboardInSettings, JSON.stringify(zonesFacts));
  // ---- commander tax as the others see it (Kevin's friends, 2026-11-26): each commander its own slot and tax, also once it is out ----
  const bobSlots = () => bob.eval(`[...document.querySelectorAll('#opponent-list .opponent[data-uid="${cleanup.alice.uid}"] .opp-command > *')].slice(0, 2).map((e) => (e.classList.contains('opp-cmd-ghost') ? (e.classList.contains('out') ? 'out' : 'empty') : 'card') + ':' + (e.querySelector('.slot-tax')?.textContent ?? ''))`);
  // (automatic commander tax, 2026-12-02: the cast near the top of the match already counted one cast on one of them)
  record("on Bob's page Alice's command zone is two slots, each with its own commander, and only the one she cast has tax", Boolean(await waitFor(async () => ([...(await bobSlots())].sort().join() === 'card:,card:+2' ? true : null), 15000, 250)), JSON.stringify(await bobSlots()));
  for (const slot of ['1', '2']) { await alice.eval(`document.querySelector('#command .cmd-slot[data-slot="${slot}"] .tax button')?.click()`); await sleep(150); }
  record("Alice adds a cast to each commander: Bob sees each slot's own tax (+2 and +4), not one sum", Boolean(await waitFor(async () => ([...(await bobSlots())].sort().join() === 'card:+2,card:+4' ? true : null), 15000, 250)), JSON.stringify(await bobSlots()));
  const slotsBefore = await bobSlots();
  if (process.argv.includes('--screenshot')) { await bob.eval(`document.querySelector('#opponent-list .opponent[data-uid="${cleanup.alice.uid}"] .opp-command')?.scrollIntoView({ block: 'center' })`); await sleep(400); await bob.screenshot('scratch-tax-two.png'); }
  await alice.eval(`document.querySelector('#command .cmd-slot[data-slot="1"] .card')?.click()`); await sleep(150);
  await act(alice, 'To battlefield');
  // (Bob orders her slots by card number, so they never jump; that can be the other way round from her own page until her list of commanders is published: step 6)
  // (playing it counts one more cast: its slot shows its tax plus 2, marked out, and the other slot keeps its own tax)
  const taxOf = (slot) => Number(slot.split(':')[1] || 0);
  const playedOk = (now) => { const out = now.find((x) => x.startsWith('out:')); const kept = now.find((x) => x.startsWith('card:')); if (!out || !kept || now.length !== 2) return false; const left = [...slotsBefore]; const i = left.indexOf(kept); if (i < 0) return false; left.splice(i, 1); return taxOf(out) === taxOf(left[0]) + 2; };
  record("Alice plays one commander: Bob still sees its slot, marked out, with one more cast of tax, and the other commander's tax beside it", Boolean(await waitFor(async () => (playedOk(await bobSlots()) ? true : null), 15000, 250)), JSON.stringify(await bobSlots()));
  if (process.argv.includes('--screenshot')) { await sleep(300); await bob.screenshot('scratch-tax-out.png'); }
  await alice.eval(`document.querySelector('#battlefield > .card.selected, #battlefield > .card:last-child')?.click()`); await sleep(150);
  await act(alice, 'To command zone');
  await waitFor(async () => ((await bobSlots()).join() === 'card:+2,card:+2' ? true : null), 15000, 250);
  await lifeMenuPick(alice, 'counter:poison', [{}, {}, {}]);
  await lifeMenuPick(alice, 'damage:2', [{ shift: true }, {}, {}]);
  const countersSaved = await waitFor(async () => { const pc = (await rest('GET', pathOf('public/pc'), cleanup.bob.token)).json; const cd = (await rest('GET', pathOf('public/cd'), cleanup.bob.token)).json; return pc?.poison === 3 && cd?.['2'] === 7 ? { pc, cd } : null; }, 15000, 250);
  record('3 poison and 7 commander damage from seat 2 are saved: one small number each, and nothing for the counters at 0', Boolean(countersSaved) && JSON.stringify(countersSaved.pc) === '{"poison":3}' && JSON.stringify(countersSaved.cd) === '{"2":7}', JSON.stringify(countersSaved));
  const aliceChips = await chipFacts(alice, '#life-chips');
  record("Alice's life area shows the two chips: poison 3 and the damage from seat 2, 7", aliceChips && aliceChips.length === 2 && hit(aliceChips, 'counter:poison')?.number === '3' && hit(aliceChips, 'damage:2')?.number === '7' && hit(aliceChips, 'damage:2')?.label === 'Commander damage from Seat 2: Bob: 7', JSON.stringify(aliceChips));
  const bobSeesChips = await waitFor(async () => { const c = await chipFacts(bob, onAlice); return hit(c, 'counter:poison')?.number === '3' && hit(c, 'damage:2')?.number === '7' ? c : null; }, 20000, 250);
  record("Bob's page shows Alice's poison 3 and the 7 damage from seat 2 as chips on her panel, without a refresh, and with no buttons (read-only)", Boolean(bobSeesChips) && bobSeesChips.every((c) => c.buttons === 0) && hit(bobSeesChips, 'damage:2').label === 'Commander damage from Seat 2: Bob: 7' && bobSeesChips.length === 2, JSON.stringify(bobSeesChips));
  record("a counter Alice does not have is not shown on her panel (energy is at 0, so there is no chip)", !hit(bobSeesChips, 'counter:energy'));
  const bobOwnChips = await chipFacts(bob, '#life-chips');
  await rightClickLife(bob);
  const bobLifeMenu = await countersOf(bob);
  await closeAnyMenu(bob);
  record("Bob's own life area is separate: no chips, and his panel has the same counters and the damage from Alice", bobOwnChips && bobOwnChips.length === 0 && JSON.stringify(bobLifeMenu) === JSON.stringify(['damage:1=0', ...EVERY_COUNTER]), JSON.stringify({ bobOwnChips, bobLifeMenu }));
  const damage = (n) => `Commander damage from Seat 2: Bob: ${n}`;
  await lifeMenuPick(alice, 'damage:2', [{ shift: true }, { shift: true }, {}, {}, {}, {}]);
  const lethalSaved = await waitFor(async () => (await rest('GET', pathOf('public/cd/2'), cleanup.bob.token)).json === 21 ? true : null, 15000, 250);
  const aliceLethal = hit(await chipFacts(alice, '#life-chips'), 'damage:2');
  const bobLethal = await waitFor(async () => { const f = hit(await chipFacts(bob, onAlice), 'damage:2'); return f && f.lethal && f.word ? f : null; }, 20000, 250);
  record('21 damage from one commander is saved, and is marked lethal (with the word) on Alice\'s page and on Bob\'s view of her panel', Boolean(lethalSaved) && aliceLethal.lethal && aliceLethal.word && Boolean(bobLethal), JSON.stringify({ aliceLethal, bobLethal }));
  await lifeMenuPick(alice, 'damage:2', [{ right: true, shift: true }]);
  const backDown = await waitFor(async () => (await rest('GET', pathOf('public/cd/2'), cleanup.bob.token)).json === 16 ? true : null, 15000, 250);
  const bobNotLethal = await waitFor(async () => { const f = hit(await chipFacts(bob, onAlice), 'damage:2'); return f && f.number === '16' && !f.lethal && !f.word ? f : null; }, 20000, 250);
  record('taking 5 off saves 16 and the lethal mark goes away for both players', Boolean(backDown) && Boolean(bobNotLethal), JSON.stringify(bobNotLethal));
  await alice.goto(`http://127.0.0.1:${PORT}/table/${code}`);
  const counterRefresh = await waitFor(async () => { const c = await chipFacts(alice, '#life-chips'); return hit(c, 'counter:poison')?.number === '3' && hit(c, 'damage:2')?.number === '16' ? c : null; }, 30000, 250);
  record('after a refresh Alice has her counters back: 3 poison and 16 damage from seat 2 (read from the database)', Boolean(counterRefresh), JSON.stringify(counterRefresh));

  // Whose turn it is, passing it, and the two marks. Alice is seat 1, so the match starts on her turn. A pass is ONE small record on the passer's own
  // branch (a player cannot write another's); both pages read everyone's branches, and the player the newest record names starts their own turn.
  const bobPath = (where) => `tables/${code}/public/${cleanup.bob.uid}${where ? `/${where}` : ''}`;
  const turnFacts = (browser) => browser.eval(`({ banner: document.getElementById('turn-banner').hidden ? '' : document.getElementById('turn-banner').textContent, mine: document.getElementById('turn-banner').classList.contains('mine'), whose: document.getElementById('turn-whose').textContent, turn: document.getElementById('turn').textContent, pass: document.getElementById('pass-turn').textContent, passHidden: document.getElementById('pass-turn').hidden, passSecondary: document.getElementById('pass-turn').classList.contains('secondary'), takeBack: !document.getElementById('take-back').hidden, title: document.title })`);
  const passOwn = async (browser) => { if ((await turnFacts(browser)).pass !== 'Next turn') await click(browser, 'pass-turn'); await click(browser, 'pass-turn'); }; // (on your turn the button first skips to the End step, 2026-12-03 feedback)
  const panelState = (browser, uid) => browser.eval(`(() => { const p = document.querySelector('#opponent-list .opponent[data-uid="${uid}"]'); return p ? { active: p.classList.contains('active'), mark: Boolean(p.querySelector('.turn-mark')) } : null; })()`);
  const handCount = async (uid) => (await rest('GET', `tables/${code}/public/${uid}/counts/hand`, cleanup.alice.token)).json;
  const aliceStart = await waitFor(async () => { const f = await turnFacts(alice); return /^It is your turn \(turn 1\)\./.test(f.banner) && f.mine ? f : null; }, 20000, 250);
  record('at the start it is turn 1 and Alice\'s turn: she has the banner, "Your turn", Skip to end step as the main button, and the page title says so', Boolean(aliceStart) && aliceStart.whose === 'Your turn' && aliceStart.turn === '1' && aliceStart.pass === 'Skip to end step' && !aliceStart.passSecondary && /^Your turn - /.test(aliceStart.title) && !aliceStart.takeBack, JSON.stringify(aliceStart));
  const bobWaiting = await waitFor(async () => { const f = await turnFacts(bob); return f.whose === "Alice's turn" ? f : null; }, 20000, 250);
  record('Bob sees whose turn it is, has a plain banner (not highlighted), and his button says he would be skipping her turn', Boolean(bobWaiting) && bobWaiting.banner === "Turn 1: Alice's turn" && !bobWaiting.mine && bobWaiting.pass === "Skip Alice's turn" && bobWaiting.passSecondary && !/^Your turn/.test(bobWaiting.title) && bobWaiting.turn === '1', JSON.stringify(bobWaiting));
  const alicePanel = await waitFor(async () => { const s = await panelState(bob, cleanup.alice.uid); return s && s.active ? s : null; }, 20000, 250);
  record("Alice's panel on Bob's page is marked as the active player's", Boolean(alicePanel) && alicePanel.mark, JSON.stringify(alicePanel));

  // The marks, seen by the other player: Alice's Delver came in sick (a creature without printed haste); she marks it as one that does not untap and taps it.
  const delverStored = async () => { const r = await rest('GET', pathOf('public/battlefield'), cleanup.bob.token); return r.json ? Object.values(r.json).find((c) => c.n?.startsWith('Delver')) ?? null : null; };
  const aliceBadges = (browser, where) => browser.eval(`(() => { const c = Array.from(document.querySelectorAll(${JSON.stringify(where)})).find((x) => (x.getAttribute('aria-label') || '').startsWith('Delver')); return c ? { sick: Boolean(c.querySelector('.badge-sick')), lock: Boolean(c.querySelector('.badge-lock')), clickable: Boolean(c.querySelector('[data-badge]')), label: c.getAttribute('aria-label') } : null; })()`);
  const sickStored = await delverStored();
  record('Alice\'s Delver came in summoning sick: one small mark in the database (sk 1), which Bob\'s page shows as a SICK badge he cannot click', Boolean(sickStored) && sickStored.sk === 1 && !('nu' in sickStored), JSON.stringify(sickStored));
  const bobSeesSick = await waitFor(async () => { const b = await aliceBadges(bob, '#opponent-list .opponent .card'); return b && b.sick ? b : null; }, 20000, 250);
  record("Bob's page shows the SICK badge on Alice's Delver, read-only, and its label says so", Boolean(bobSeesSick) && !bobSeesSick.clickable && /summoning sick/.test(bobSeesSick.label), JSON.stringify(bobSeesSick));
  await alice.eval(`Array.from(document.querySelectorAll('#battlefield .card')).find((c) => (c.getAttribute('aria-label') || '').startsWith('Delver')).click()`);
  await act(alice, "Doesn't untap");
  await act(alice, 'Tap');
  const lockStored = await waitFor(async () => { const c = await delverStored(); return c && c.nu === 1 && c.x === 1 ? c : null; }, 15000, 250);
  record('marking it "does not untap" and tapping it saves nu 1 and x 1 on that card', Boolean(lockStored), JSON.stringify(await delverStored()));
  const bobSeesLock = await waitFor(async () => { const b = await aliceBadges(bob, '#opponent-list .opponent .card'); return b && b.lock ? b : null; }, 20000, 250);
  record("Bob's page shows the lock on Alice's Delver, and the card says it does not untap", Boolean(bobSeesLock) && !bobSeesLock.clickable && /doesn't untap/.test(bobSeesLock.label), JSON.stringify(bobSeesLock));

  // Alice passes: one record on HER branch; Bob's own page starts Bob's turn (untap, draw, his turn number).
  const bobHandBefore = await handCount(cleanup.bob.uid);
  const aliceDialogsBefore = alice.dialogs.length;
  await bob.eval(`window.__plays = []; HTMLMediaElement.prototype.play = function () { window.__plays.push(new URL(this.src).pathname); return Promise.resolve(); };`);
  const aliceSkipWords = (await turnFacts(alice)).pass;
  // (every turn handoff band each page draws from here on, 2026-12-08)
  for (const page of [alice, bob]) await page.eval("window.__sweeps = []; new MutationObserver((list) => { for (const m of list) for (const n of m.addedNodes) if (n.classList?.contains('vfx-turn')) window.__sweeps.push({ mine: n.classList.contains('mine'), words: [...n.querySelectorAll('strong, span')].map((x) => x.textContent), width: Math.round(n.getBoundingClientRect().width) }); }).observe(document.body, { childList: true, subtree: true })");
  for (const page of [alice, bob]) await page.eval("window.__steps = []; new MutationObserver((list) => { for (const m of list) for (const n of m.addedNodes) if (n.classList?.contains('vfx-step')) window.__steps.push(n.querySelector('strong')?.textContent ?? ''); }).observe(document.body, { childList: true, subtree: true })"); // (the step band, 2026-12-17)
  await click(alice, 'pass-turn');
  record('on your turn the button first reads Skip to end step, and then Next turn', aliceSkipWords === 'Skip to end step' && (await waitFor(async () => ((await turnFacts(alice)).pass === 'Next turn') || null, 10000, 200).catch(() => false)) === true, aliceSkipWords);
  await click(alice, 'pass-turn');
  record('passing your OWN turn asks nothing (no popup)', alice.dialogs.length === aliceDialogsBefore, JSON.stringify(alice.dialogs.slice(aliceDialogsBefore)));
  const timeOf = (p) => (p && typeof p.at === 'number' && Math.abs(Date.now() - p.at) < 120000 ? 'time ok' : `bad time ${p?.at}`);
  const withoutTime = (p) => { if (!p) return p; const { at: _at, ...rest } = p; return rest; };
  const passStored = await waitFor(async () => { const p = (await rest('GET', pathOf('public/pass'), cleanup.bob.token)).json; return p && p.n === 2 ? p : null; }, 15000, 250);
  record('Pass turn writes exactly one small record on Alice\'s own branch: turn 2, to seat 2 (and nothing for the first turn, which it replaced)', Boolean(passStored) && JSON.stringify(withoutTime(passStored)) === '{"n":2,"to":"2"}' && timeOf(passStored) === 'time ok', JSON.stringify(passStored));
  record('...and it carries the time of the pass from the database clock (a recent number, not one the page made up)', timeOf(passStored) === 'time ok', timeOf(passStored));
  const bobStarted = await waitFor(async () => { const t = (await rest('GET', bobPath('turn'), cleanup.alice.token)).json; return t === 2 ? true : null; }, 20000, 250);
  record("Bob's page starts Bob's turn by itself: his own turn number becomes 2 in the database, and he did NOT draw (players draw their own card)", Boolean(bobStarted) && (await handCount(cleanup.bob.uid)) === bobHandBefore, `${bobHandBefore} -> ${await handCount(cleanup.bob.uid)}`);
  const bobBanner = await waitFor(async () => { const f = await turnFacts(bob); return /^It is your turn \(turn 2\)\./.test(f.banner) ? f : null; }, 20000, 250);
  record('the banner on Bob page is highlighted and tells him what to do next (sickness ended, draw and untap himself), "Your turn", the table\'s turn number 2, and the page title says it is his turn', Boolean(bobBanner) && /Summoning sickness ended/.test(bobBanner.banner) && /Draw and untap when you are ready/.test(bobBanner.banner) && bobBanner.whose === 'Your turn' && bobBanner.turn === '2' && bobBanner.pass === 'Skip to end step' && /^Your turn - /.test(bobBanner.title) && !bobBanner.takeBack, JSON.stringify(bobBanner));
  record("Bob's page plays the your-turn sound once when his turn begins by itself (Alice's page plays none)", ['["/sfx/yourturn1.mp3"]', '["/sfx/yourturn2.mp3"]', '["/sfx/yourturn3.mp3"]'].includes(JSON.stringify(await bob.eval(`window.__plays`))) && !String(JSON.stringify(await alice.eval(`window.__plays`))).includes('yourturn'), JSON.stringify(await bob.eval(`window.__plays`)));
  const aliceAfterPass = await waitFor(async () => { const f = await turnFacts(alice); return f.banner === "Turn 2: Bob's turn" && !f.mine && f.whose === "Bob's turn" ? f : null; }, 20000, 250);
  record("Alice's banner is plain again (Turn 2: Bob's turn), her button now skips Bob's turn, she can take her pass back, and her title is the plain one", Boolean(aliceAfterPass) && aliceAfterPass.pass === "Skip Bob's turn" && aliceAfterPass.takeBack && !/^Your turn/.test(aliceAfterPass.title) && aliceAfterPass.turn === '2', JSON.stringify(aliceAfterPass));
  const sweeps = { alice: await alice.eval('window.__sweeps'), bob: await bob.eval('window.__sweeps') };
  const steps = { alice: await alice.eval('window.__steps'), bob: await bob.eval('window.__steps') };
  record("the step band: Alice skipping to her End step shows one band saying End on both pages, and the turn passing shows none (the turn band shows)", JSON.stringify(steps.alice) === '["End"]' && JSON.stringify(steps.bob) === '["End"]', JSON.stringify(steps));
  record("the turn handoff: Bob's page sweeps \"Your turn\" with the turn number once, Alice's a thinner \"Bob's turn\" once", JSON.stringify(sweeps.bob.map((s) => [s.mine, s.words])) === JSON.stringify([[true, ['Your turn', 'Turn 2']]]) && JSON.stringify(sweeps.alice.map((s) => [s.mine, s.words])) === JSON.stringify([[false, ["Bob's turn"]]]) && sweeps.bob[0].width > 200 && sweeps.alice[0].width > 200, JSON.stringify(sweeps));
  // The turn clock (2026-11-20): counts up from the pass, from the database's clock, the same on every page.
  const clockSecs = (page) => page.eval(`(() => { const e = document.getElementById('turn-clock'); const m = e && !e.hidden ? /(\\d+):(\\d\\d)/.exec(e.textContent) : null; return m ? Number(m[1]) * 60 + Number(m[2]) : null; })()`);
  const clockA = await clockSecs(alice);
  const clockB = await clockSecs(bob);
  record('the turn clock shows on both pages, counting this turn from the pass, and the two agree to within two seconds', clockA !== null && clockB !== null && Math.abs(clockA - clockB) <= 2 && clockA < 120, `${clockA} ${clockB}`);
  await sleep(2200);
  record('...and it counts up', (await clockSecs(bob)) >= clockB + 1);
  await bob.eval(`document.getElementById('turn-clock-on').click()`);
  record('"Show the turn clock" in Settings hides it on that page only, and the choice is kept in the browser', (await clockSecs(bob)) === null && (await clockSecs(alice)) !== null && (await bob.eval(`localStorage.getItem('overloaded.turnClock')`)) === '0');
  await bob.eval(`document.getElementById('turn-clock-on').click()`);
  record('...and switching it on shows it again', (await clockSecs(bob)) !== null);
  record("Alice's own turn number stayed 1 (a player only starts their own turns)", (await rest('GET', pathOf('public/turn'), cleanup.bob.token)).json === 1);
  const bobActive = await waitFor(async () => { const s = await panelState(alice, cleanup.bob.uid); return s && s.active && s.mark ? s : null; }, 20000, 250);
  record("Bob's panel on Alice's page is now the marked one", Boolean(bobActive));

  // Bob passes back: Alice's page starts her turn 3: she draws, summoning sickness ends, the lock stays and the card stays tapped.
  const aliceHandBefore = await handCount(cleanup.alice.uid);
  await passOwn(bob);
  const bobPassStored = await waitFor(async () => { const p = (await rest('GET', bobPath('pass'), cleanup.alice.token)).json; return p && p.n === 3 ? p : null; }, 15000, 250);
  record("Bob's pass is turn 3, to seat 1, and remembers the turn it replaced (turn 2, seat 2), so it can be taken back", Boolean(bobPassStored) && (JSON.stringify(withoutTime(bobPassStored)) === '{"from":{"n":2,"to":"2"},"n":3,"to":"1"}' || JSON.stringify(withoutTime(bobPassStored)) === '{"n":3,"to":"1","from":{"n":2,"to":"2"}}') && timeOf(bobPassStored) === 'time ok', JSON.stringify(bobPassStored));
  const aliceStarted = await waitFor(async () => { const t = (await rest('GET', pathOf('public/turn'), cleanup.bob.token)).json; return t === 3 ? true : null; }, 20000, 250);
  record("Alice's page starts Alice's turn by itself: her own turn number becomes 3 and she did NOT draw", Boolean(aliceStarted) && (await handCount(cleanup.alice.uid)) === aliceHandBefore, `${aliceHandBefore} -> ${await handCount(cleanup.alice.uid)}`);
  const afterStart = await delverStored();
  record("her turn starting ended the summoning sickness of her Delver (no sk), and the card is still tapped and still marked not to untap (x 1, nu 1)", Boolean(afterStart) && !('sk' in afterStart) && afterStart.x === 1 && afterStart.nu === 1, JSON.stringify(afterStart));
  const bobSeesClear = await waitFor(async () => { const b = await aliceBadges(bob, '#opponent-list .opponent .card'); return b && !b.sick && b.lock ? b : null; }, 20000, 250);
  record("Bob's page shows the lock but no SICK badge any more", Boolean(bobSeesClear));
  const aliceOwn = await aliceBadges(alice, '#battlefield .card');
  record("on Alice's page the lock is a badge she can click, and SICK is gone", Boolean(aliceOwn) && aliceOwn.lock && !aliceOwn.sick && aliceOwn.clickable, JSON.stringify(aliceOwn));

  // A refresh must not start the turn again (no second draw).
  const turnHandBeforeRefresh = await handCount(cleanup.alice.uid);
  const clockBeforeRefresh = await clockSecs(alice);  await alice.goto(`http://127.0.0.1:${PORT}/table/${code}`);
  const afterRefreshTurn = await waitFor(async () => { const f = await turnFacts(alice); return /^It is your turn \(turn 3\)\./.test(f.banner) ? f : null; }, 30000, 250);
  await sleep(1500);
  record('after a refresh it is still turn 3 and Alice\'s turn, and the turn did not start twice: her hand and her own turn number are as they were', Boolean(afterRefreshTurn) && (await handCount(cleanup.alice.uid)) === turnHandBeforeRefresh && (await rest('GET', pathOf('public/turn'), cleanup.bob.token)).json === 3, `${turnHandBeforeRefresh} -> ${await handCount(cleanup.alice.uid)}`);
  record('the turn clock carries on across a refresh (the database time of the pass): it does not start again from 0:00', (await clockSecs(alice)) !== null && (await clockSecs(alice)) >= clockBeforeRefresh, `${clockBeforeRefresh} -> ${await clockSecs(alice)}`);

  // Skipping: it is Alice's turn, and Bob presses his button (she is not there): Bob confirms, and the turn goes round to him.
  const bobHandBeforeSkip = await handCount(cleanup.bob.uid);
  const skipLabel = (await turnFacts(bob)).pass;
  const bobDialogsBefore = bob.dialogs.length;
  await click(bob, 'pass-turn');
  const skipAsked = bob.dialogs.slice(bobDialogsBefore);
  record("skipping someone else's turn asks first, naming whose turn it is and why", skipAsked.length === 1 && /^Skip Alice's turn\? Use this when that player has left the table or cannot play\.$/.test(skipAsked[0]), JSON.stringify(skipAsked));
  const skipStored = await waitFor(async () => { const p = (await rest('GET', bobPath('pass'), cleanup.alice.token)).json; return p && p.n === 4 ? p : null; }, 15000, 250);
  record('Bob skipping Alice\'s turn (his button said "Skip Alice\'s turn", and asked first) writes turn 4, to himself, remembering turn 3', skipLabel === "Skip Alice's turn" && Boolean(skipStored) && skipStored.to === '2' && skipStored.from?.n === 3 && skipStored.from?.to === '1', JSON.stringify(skipStored));
  const bobSkipStarted = await waitFor(async () => { const t = (await rest('GET', bobPath('turn'), cleanup.alice.token)).json; return t === 4 ? true : null; }, 20000, 250);
  record('and Bob\'s page starts his turn 4 (the number only: he did not draw)', Boolean(bobSkipStarted) && (await handCount(cleanup.bob.uid)) === bobHandBeforeSkip);
  // Taking it back: Bob's record goes back to turn 3 (Alice's), NOT to turn 2 (his earlier record had been replaced, which a first design got wrong).
  await waitFor(async () => (await turnFacts(bob)).takeBack ? true : null, 20000, 250);
  await click(bob, 'take-back');
  const takenBack = await waitFor(async () => { const p = (await rest('GET', bobPath('pass'), cleanup.alice.token)).json; return p && p.n === 3 ? p : null; }, 15000, 250);
  record("Take back puts Bob's record back to turn 3, seat 1 (not turn 2), and it is Alice's turn again for both players", Boolean(takenBack) && takenBack.to === '1' && (await waitFor(async () => { const f = await turnFacts(alice); return /^It is your turn \(turn 3\)\./.test(f.banner) && (await turnFacts(bob)).whose === "Alice's turn" ? true : null; }, 20000, 250)) === true, JSON.stringify(takenBack));
  record("Bob's turn number stays 4 (taking a pass back does not un-draw his card), and Alice's did not start again", (await rest('GET', bobPath('turn'), cleanup.alice.token)).json === 4 && (await rest('GET', pathOf('public/turn'), cleanup.bob.token)).json === 3);
  // (log entry 436) Alice has two commanders and counters: in her own Players box each name is on one line, with the chips on a line below them; Bob's box of her lists them in the same order
  const boxOf = (page, uid) => page.eval(`(() => { const row = document.querySelector('#players-panel .pp-row[data-uid="${uid}"]'); if (!row) return null; const names = [...row.querySelectorAll('.pp-cmd')]; const chips = row.querySelector('.pp-chips'); const lowest = Math.max(...names.map((n) => n.getBoundingClientRect().bottom)); return { names: names.map((n) => n.textContent), lines: names.map((n) => Math.round(n.getBoundingClientRect().height / parseFloat(getComputedStyle(n).lineHeight))), chipsBelow: Boolean(chips && !chips.hidden && chips.getBoundingClientRect().top >= lowest - 1) }; })()`);
  const aliceBox = await boxOf(alice, cleanup.alice.uid);
  const bobBoxOfAlice = await waitFor(async () => { const box = await boxOf(bob, cleanup.alice.uid); return box?.names.length === 2 ? box : null; }, 10000, 250).catch(() => null);
  record("Alice's own Players box: her two commanders one line each, the counter chips on a line below them", aliceBox?.names.length === 2 && aliceBox.lines.every((n) => n === 1) && aliceBox.chipsBelow, JSON.stringify(aliceBox));
  record("...and Bob's box of Alice lists her commanders in the same order", Boolean(bobBoxOfAlice) && JSON.stringify(bobBoxOfAlice.names) === JSON.stringify(aliceBox?.names), JSON.stringify({ alice: aliceBox?.names, bob: bobBoxOfAlice?.names }));
  if (process.argv.includes('--screenshot')) {
    await alice.eval(`window.scrollTo(0, 0)`); await sleep(400);
    await alice.screenshot('scratch-table-alice-turn.png'); // Alice's turn: the banner, the turn line and Pass turn
    await sleep(1000);
    await alice.eval(`document.getElementById('life-area').scrollIntoView()`); await sleep(300);
    await alice.screenshot('scratch-table-alice-counters.png');
    await bob.eval(`document.getElementById('opponents').scrollIntoView()`); await sleep(300);
    await bob.screenshot('scratch-table-page.png');
  }
  await bob.goto(`http://127.0.0.1:${PORT}/table/${code}`); // a refresh puts a player back at the table
  const afterRefresh2 = await tableRows(bob);
  record('a refresh of the table page keeps Bob at the table', Boolean(afterRefresh2));

  // The match buttons: concede, end the match (host only), leave. Then a second match deals a NEW game (the old one is not restored).
  const shown = (browser, id) => browser.eval(`(() => { const e = document.getElementById(${JSON.stringify(id)}); return Boolean(e) && !e.hidden && !e.closest('[hidden]'); })()`);
  const pathIs = (browser, path) => waitFor(async () => (await browser.eval('location.pathname')) === path ? true : null, 25000, 200);
  // (on the Seats table they are in the menu: Settings, the Match card)
  for (const page of [alice, bob]) await page.eval(`document.getElementById('settings-button').click()`);
  const buttonsReady = await waitFor(async () => (await shown(alice, 'end-match')) && (await shown(bob, 'concede')) ? true : null, 30000, 200);
  record('during the match every player sees Concede and Leave in the menu, and only the host sees End the match', Boolean(buttonsReady) && (await shown(alice, 'concede')) && (await shown(alice, 'leave')) && (await shown(bob, 'leave')) && !(await shown(bob, 'end-match')));
  for (const page of [alice, bob]) await page.eval(`document.getElementById('settings-close').click()`);
  if (process.argv.includes('--screenshot')) { await alice.eval(`window.scrollTo(0, 0)`); await sleep(300); await alice.screenshot('scratch-match-buttons.png'); }
  await motion(alice, 'no-preference'); // (the game-over burst, 2026-12-08: Alice with motion on, Bob without)
  for (const page of [alice, bob]) await page.eval("window.__burst = { sparks: 0, glows: 0 }; new MutationObserver((list) => { for (const m of list) for (const n of m.addedNodes) { if (n.classList?.contains('vfx-spark')) window.__burst.sparks++; if (n.classList?.contains('vfx-glow')) window.__burst.glows++; } }).observe(document.body, { childList: true, subtree: true })");
  await click(bob, 'concede'); // the page asks first; the test browser says yes
  const conceded = await waitFor(async () => (await players(alice)).some((t) => t.includes('Bob') && t.includes('(conceded)')) ? true : null, 20000, 250);
  record("Bob concedes: Alice's page shows him as conceded, the database has his match number, and his own button is off", Boolean(conceded) && (await rest('GET', `tables/${code}/members/${cleanup.bob.uid}/conceded`, cleanup.alice.token)).json === 1 && (await bob.eval(`document.getElementById('concede').disabled`)) === true);
  record("...and Alice, who did not concede, is not marked", !(await players(alice)).some((t) => t.includes('Alice') && t.includes('(conceded)')));
  // ---- Game over (2026-12-08): with Bob out, Alice is the only one left. Both pages say so, only the host's banner can end the match, and the recap lists both ----
  const bannerOf = (page) => page.eval(`(() => { const b = document.querySelector('.game-over'); return b ? { title: b.querySelector('.game-over-title')?.textContent, line: b.querySelector('.game-over-line')?.textContent, end: Boolean(b.querySelector('.game-over-end')) } : null; })()`);
  const banners = { alice: await waitFor(async () => (await bannerOf(alice)) ?? null, 15000, 200).catch(() => null), bob: await waitFor(async () => (await bannerOf(bob)) ?? null, 15000, 200).catch(() => null) };
  record('Bob conceded and Alice is the only one left: her page says "You win!" with End the match, Bob\'s says "Alice wins" without it', banners.alice?.title === 'You win!' && banners.alice.end && banners.bob?.title === 'Alice wins' && !banners.bob.end, JSON.stringify(banners));
  await sleep(1700);
  const bursts = { alice: await alice.eval('window.__burst'), bob: await bob.eval('window.__burst'), left: await alice.eval("document.querySelectorAll('.vfx-spark, .vfx-glow').length"), style: await alice.eval("document.querySelector('.game-over')?.getAttribute('style') ?? null") };
  record('Alice (motion on) saw her banner pop in with one glow and sparks, Bob (reduced motion) saw none, and the banner keeps no transform or opacity after', bursts.alice.glows === 1 && bursts.alice.sparks > 0 && bursts.bob.glows === 0 && bursts.bob.sparks === 0 && bursts.left === 0 && /^--winner: #[0-9a-f]{6};?$/i.test(bursts.style ?? ''), JSON.stringify(bursts));
  await motion(alice, 'reduce');
  const recapOf = (page) => waitFor(async () => (await page.eval(`(() => { const w = document.querySelector('.recap-window'); if (!w) return null; return { title: w.querySelector('.recap-title').textContent, rows: [...w.querySelectorAll('tbody tr')].map((r) => [r.querySelector('.recap-name').textContent, r.querySelector('.recap-result').textContent, r.querySelectorAll('.recap-chart path, .recap-chart circle').length > 0]) }; })()`)) ?? null, 15000, 200).catch(() => null);
  await alice.eval(`document.querySelector('.game-over-recap')?.click()`);
  const tableRecap = await recapOf(alice);
  if (process.argv.includes('--screenshot')) { await sleep(300); await alice.screenshot('scratch-recap-table.png'); }
  record("Alice opens the recap: Alice wins, her row says Winner and Bob's says he conceded, each with a life line", tableRecap?.title === 'Alice wins' && JSON.stringify(tableRecap.rows.map((r) => [r[0], r[1].replace(/turn \d+/, 'turn N')])) === JSON.stringify([['Alice', 'Winner'], ['Bob', 'Conceded, turn N']]) && tableRecap.rows.every((r) => r[2]), JSON.stringify(tableRecap));
  await alice.eval(`document.querySelector('.recap-close')?.click()`);

  // A conceded player is skipped by Pass turn, and a conceded player's page does not start a turn even if a record names them.
  const bobTurnBefore = (await rest('GET', bobPath('turn'), cleanup.alice.token)).json;
  const bobHandBeforeNaming = await handCount(cleanup.bob.uid);
  await waitFor(async () => (await turnFacts(alice)).mine ? true : null, 20000, 250); // it is Alice's turn (turn 3)
  await passOwn(alice);
  const skippedConceded = await waitFor(async () => { const p = (await rest('GET', pathOf('public/pass'), cleanup.bob.token)).json; return p && p.n === 4 ? p : null; }, 15000, 250);
  record('Alice passes while Bob has conceded: the pass skips him and comes back to Alice herself (turn 4, seat 1)', Boolean(skippedConceded) && skippedConceded.to === '1', JSON.stringify(skippedConceded));
  const wrote = await rest('PUT', pathOf('public/pass'), cleanup.alice.token, { n: 5, to: '2', from: { n: 4, to: '1' } }); // a record that names Bob, which the page never writes
  await sleep(4000);
  record('a pass that names a player who has conceded does not start a turn on his page: his own turn number and his hand are as they were', wrote.status === 200 && (await rest('GET', bobPath('turn'), cleanup.alice.token)).json === bobTurnBefore && (await handCount(cleanup.bob.uid)) === bobHandBeforeNaming, `${bobTurnBefore} -> ${(await rest('GET', bobPath('turn'), cleanup.alice.token)).json}, hand ${bobHandBeforeNaming} -> ${await handCount(cleanup.bob.uid)}`);
  await rest('PUT', pathOf('public/pass'), cleanup.alice.token, skippedConceded); // put Alice's record back as her page has it

  await click(alice, 'end-match');
  record("the host ends the match: Alice's page goes back to the lobby", Boolean(await pathIs(alice, `/lobby/${code}`)));
  record("...and so does Bob's, without pressing anything", Boolean(await pathIs(bob, `/lobby/${code}`)));
  const lobbyAgain = await waitFor(async () => { const m = (await rest('GET', `tables/${code}/meta`, cleanup.alice.token)).json; return m?.status === 'lobby' && m.match === 2 ? m : null; }, 15000, 250);
  record('the database says lobby, match 2', Boolean(lobbyAgain), JSON.stringify(lobbyAgain));
  const lobbyRecaps = { alice: await recapOf(alice), bob: await recapOf(bob) };
  if (process.argv.includes('--screenshot')) await bob.screenshot('scratch-recap-lobby.png');
  record('back in the lobby, each page shows the recap of the match: "Alice wins", Winner and Conceded', ['alice', 'bob'].every((who) => lobbyRecaps[who]?.title === 'Alice wins' && lobbyRecaps[who].rows.map((r) => r[1].replace(/turn \d+/, 'turn N')).join('|') === 'Winner|Conceded, turn N'), JSON.stringify(lobbyRecaps));
  for (const page of [alice, bob]) await page.eval(`document.querySelector('.recap-close')?.click()`);
  await sleep(300);
  const keptRecaps = await Promise.all([alice, bob].map((page) => page.eval("Object.keys(sessionStorage).filter((key) => key.startsWith('overloaded.recap.')).length + document.querySelectorAll('.recap-window').length")));
  record('...and once closed it is gone: no window, nothing kept in the tab', keptRecaps.every((n) => n === 0), JSON.stringify(keptRecaps));
  const lobbyRows = await waitFor(async () => { const r = await players(alice); return r.length === 2 && r.every((t) => !t.includes('Ready')) ? r : null; }, 20000, 250);
  record('back in the lobby both players are still seated and nobody is ready (the marks were for match 1)', Boolean(lobbyRows), JSON.stringify(await players(alice)));
  // (Kevin, 2026-12-07: "all the players who go back with me should still have their last played deck the same and selected")
  const chosenTile = (page) => waitFor(async () => (await page.eval(`(() => { const id = document.getElementById('deck-pick').value; const tile = document.querySelector('#deck-tiles .deck-choice.chosen'); return id && tile && tile.dataset.id === id && !document.getElementById('deck-tiles').hidden ? id : null; })()`)), 15000, 250);
  const [aliceKept, bobKept] = [await chosenTile(alice), await chosenTile(bob)];
  record('...and each still has the deck they played, chosen and shown on its tile', aliceKept === aliceDeckAtStart && bobKept === bobDeckAtStart, JSON.stringify({ aliceKept, bobKept, aliceDeckAtStart, bobDeckAtStart }));

  await click(alice, 'ready');
  await rowHas(alice, 'Alice', 'Ready');
  await click(bob, 'ready');
  await rowHas(bob, 'Bob', 'Ready');
  const canStartAgain = await waitFor(async () => (await startState(alice)).disabled === false ? true : null, 20000, 250);
  record('both ready again with the decks they brought (remembered, the list not enlarged) and the host can start', Boolean(canStartAgain) && !(await listLarge(alice)) && !(await listLarge(bob)), JSON.stringify({ alice: await startState(alice), aliceList: await listLarge(alice).catch(() => 'n/a'), bobList: await listLarge(bob).catch(() => 'n/a') }));
  await click(alice, 'start');
  await pathIs(alice, `/table/${code}`);
  await pathIs(bob, `/table/${code}`);
  const freshDeal = await waitFor(async () => (await count(alice, '#hand .card')) === 7 && (await text(alice, 'life')) === '40' ? true : null, 40000, 250);
  record('the second match deals Alice a NEW game: 7 cards and life 40 again (not the life 35 she left), and says the hand is dealt', Boolean(freshDeal) && /dealt/i.test(await text(alice, 'deck-line')) && !/back/i.test(await text(alice, 'deck-line')), `${await text(alice, 'life')} / ${await text(alice, 'deck-line')}`);
  const secondMatch = await waitFor(async () => (await rest('GET', `${pathOf('public')}/match`, cleanup.bob.token)).json === 2 ? true : null, 20000, 250);
  record("...and her saved game is marked as match 2 in the database", Boolean(secondMatch));
  record("...and the commander tax of match 1 is gone: none stored, and Bob sees no tax on her slots", Boolean(await waitFor(async () => ((await rest('GET', `${pathOf('public')}/tax`, cleanup.bob.token)).json === null && (await bobSlots()).every((t) => t.endsWith(':')) ? true : null), 20000, 250)), JSON.stringify(await bobSlots()));
  record("...and Bob's page does not show Alice's match-1 board as hers (her old battlefield card is gone)", Boolean(await waitFor(async () => { const p = await panelOf(bob, 'Alice'); return p && p.life === '40' && p.onBattlefield === 0 ? p : null; }, 20000, 250)));

  await click(bob, 'leave');
  record('Bob leaves: his browser goes to the start page', Boolean(await pathIs(bob, '/')));
  const bobGone = await waitFor(async () => (await rest('GET', `tables/${code}/members/${cleanup.bob.uid}`, cleanup.alice.token)).json === null ? true : null, 15000, 250);
  record("his entry is gone from the table but his seat is kept for him while the match is on", Boolean(bobGone) && (await rest('GET', `tables/${code}/seats/2`, cleanup.alice.token)).json === cleanup.bob.uid);
  record("Alice's page lists only Alice now", Boolean(await waitFor(async () => { const r = await players(alice); return r.length === 1 && r[0].includes('Alice') ? true : null; }, 15000, 250)));
  await click(alice, 'leave');
  record('Alice, the last one, leaves: her browser goes to the start page and the table is gone', Boolean(await pathIs(alice, '/')) && Boolean(await waitFor(async () => { const r = await rest('GET', `tables/${code}/meta`, cleanup.alice.token); return r.json === null || r.status === 401 ? true : null; }, 15000, 250)));

  record('no page errors on either page', !alice.logs.some((l) => /^exception:/.test(l)) && !bob.logs.some((l) => /^exception:/.test(l)), [...alice.logs, ...bob.logs].filter((l) => /^exception:/.test(l)).join(' | '));
} catch (error) {
  record('the check script itself ran without an error', false, error.message); exitCode = 1;
} finally {
  try {
    if (cleanup.alice?.token && cleanup.code) {
      await rest('DELETE', `tables/${cleanup.code}`, cleanup.alice.token);
      await rest('DELETE', `hosts/${cleanup.alice.uid}`, cleanup.alice.token);
      const check = await rest('GET', `tables/${cleanup.code}/meta`, cleanup.alice.token);
      console.log(`cleanup: throwaway table removed: ${check.status === 401 || check.json === null}`);
    }
  } catch {}
  if (FRESH_ACCOUNTS) for (const account of [cleanup.bob, cleanup.alice]) if (account?.token) await deleteAccount(account.token);
  await closeAllBrowsers();
  if (server) await server.close();
}
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed.`);
console.log(accountsLine());
if (failed.length) { console.log('FAILED:', failed.map((r) => r.name).join('; ')); exitCode = 1; }
process.exit(exitCode);
