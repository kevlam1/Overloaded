// The Seats table's layout (Kevin, 2026-11-20), with real browsers against the REAL project: for a table of 2, 3 and 4 seats (Alice and Bob are real players, bots fill the other seats), Alice's table page
// shows her own area like the solo table (battlefield, hand, life piece, action bar) under the other players' areas, which sit side by side across the top; Bob's battlefield is turned to face her, and
// upright when she chooses that in Settings. Short on purpose: one check per thing a player sees. Run: node --env-file=.env scripts/check-seats-live.mjs [--screenshot]
// Makes one throwaway table per size, deletes them and every account it made.
import { LIVE_PORT } from './lib/live-port.mjs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, authOf, sleep, text, tableShown, setValue, click } from './lib/browser.mjs';
import { emptyLibrary, addDeck, serializeLibrary, LIBRARY_KEY } from '../shared/deck-library.mjs';
// The same test accounts every run (a kept browser profile per player), so a run makes no new Firebase accounts; --fresh makes new ones and deletes them afterwards, as before (2026-11-29)
const KEEP = !process.argv.includes('--fresh');
let newAccounts = 0;

const DB = (process.env.FIREBASE_DATABASE_URL ?? '').replace(/\/$/, '');
const API_KEY = process.env.FIREBASE_API_KEY ?? '';
if (!DB || !API_KEY) { console.log('The Firebase settings are not in the environment. Run: node --env-file=.env scripts/check-seats-live.mjs'); process.exit(1); }
const PORT = LIVE_PORT; // (scripts/lib/live-port.mjs: the local port the web API key allows for these checks)
const PAGE = `http://127.0.0.1:${PORT}/pages/lobby/index.html`;
const REFERER = 'https://overloaded-spell.vercel.app/';
const rest = async (method, path, token) => { const r = await fetch(`${DB}/${path}.json?auth=${encodeURIComponent(token)}`, { method }); let json = null; try { json = await r.json(); } catch {} return { status: r.status, json }; };
const deleteAccount = (token) => fetch(`https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${API_KEY}`, { method: 'POST', headers: { 'content-type': 'application/json', Referer: REFERER }, body: JSON.stringify({ idToken: token }) }).catch(() => {});
const accountsOf = (browser) => browser.eval(`new Promise((resolve) => {
  const open = indexedDB.open('firebaseLocalStorageDb');
  open.onerror = () => resolve([]);
  open.onsuccess = () => {
    const db = open.result;
    if (!db.objectStoreNames.contains('firebaseLocalStorage')) return resolve([]);
    const req = db.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll();
    req.onsuccess = () => resolve(req.result.filter((row) => row.value && row.value.uid).map((row) => ({ uid: row.value.uid, token: row.value.stsTokenManager && row.value.stsTokenManager.accessToken })));
    req.onerror = () => resolve([]);
  };
})`);

const results = [];
const record = (name, pass, detail = '') => { results.push({ name, pass }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`); };
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const savedDeck = (name, commander) => ({ version: 1, name, savedAt: new Date().toISOString(), skipped: 0, text: '', commander: [uuid(100)], cards: [{ i: uuid(100), n: commander, qty: 1, section: 'commander' }, { i: uuid(1), n: 'Island', qty: 30, section: 'main' }] });
let idNumber = 0;
const library = (name, commander) => addDeck(emptyLibrary(), savedDeck(name, commander), { format: 'commander', bracket: 2, newId: () => `d${String(++idNumber).padStart(10, '0')}` }).library;
const box = (page, selector) => page.eval(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) }; })()`);

let server = null; let exitCode = 0;
const made = []; // { code, alice } for the cleanup
const accounts = [];
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const SHARED3 = process.argv.includes('--shared3'); // (--shared3, log entry 421: only a three-player table in the Shared view, for List 9's "Commander zones should always be the same size")
  for (const seats of SHARED3 ? [3] : [2, 3, 4]) {
    const sizeArg = process.argv.find((a) => a.startsWith('--size=')); // (--size=WxH for Alice's window)
    const alice = await openBrowser(`seats-alice-${seats}`, Object.assign(sizeArg ? { width: Number(sizeArg.slice(7).split('x')[0]), height: Number(sizeArg.slice(7).split('x')[1]) } : { width: 1366, height: 768 }, KEEP ? { keep: `seats-alice-${seats}` } : {}));
    const INTRO4 = seats === 4 && process.argv.includes('--intro') && process.argv.includes('--grid4'); // (four players in Grid view: Bob sees the start of the match too, to check how far it zooms in on his area)
    const bob = await openBrowser(`seats-bob-${seats}`, { width: 1366, height: 768, opening: seats === 2 || INTRO4, keep: KEEP && `seats-bob-${seats}` });
    for (const page of [alice, bob]) if (page.kept) await page.clearSite(`http://127.0.0.1:${PORT}`); // (a kept profile: its account is reused, its saved settings wiped)
    const INTRO = (seats === 2 && process.argv.includes('--intro')) || INTRO4; // (--intro: Bob sees the start of the match with motion on, and the check looks at what moved)
    if (INTRO) await bob.send('Page.addScriptToEvaluateOnNewDocument', { source: "window.__glide = { stage: 0, page: 0, max: 0 }; (function tick() { const s = document.getElementById('seats-stage'); const m = document.querySelector('main.table'); if (s && m) { const t = getComputedStyle(s).transform; if (t !== 'none') { window.__glide.stage++; const a = parseFloat(t.slice(7)); if (a > window.__glide.max) window.__glide.max = Math.round(a * 100) / 100; } if (getComputedStyle(m).transform !== 'none') window.__glide.page++; } requestAnimationFrame(tick); })();" });
    for (const page of [alice, bob]) { if (!(INTRO && page === bob)) await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); await page.fakeImages('https://cards.scryfall.io/*'); }
    for (const [page, name, lib] of [[alice, 'Alice', library('Goblins', 'Krenko, Mob Boss')], [bob, 'Bob', library('Elves', 'Ezuri, Renegade Leader')]]) {
      await page.goto(PAGE);
      await page.eval(`localStorage.setItem(${JSON.stringify(LIBRARY_KEY)}, ${JSON.stringify(serializeLibrary(lib))}); localStorage.setItem('overloaded.name', ${JSON.stringify(name)})`);
    }
    await alice.goto(PAGE);
    await alice.eval(`document.getElementById('seats').value = '${seats}'`);
    await click(alice, 'create');
    await waitFor(async () => (await tableShown(alice)) || null, 20000);
    const aliceAuth = await authOf(alice);
    const code = (await text(alice, 'code')).trim();
    made.push({ code, alice: aliceAuth });
    await bob.goto(`http://127.0.0.1:${PORT}/lobby/${code}`); // a saved name joins at once
    await waitFor(async () => (await tableShown(bob)) || null, 20000);
    for (const page of [alice, bob]) {
      await waitFor(async () => ((await page.eval(`document.querySelectorAll('#deck-tiles .deck-choice').length`)) > 0) || null, 15000, 200);
      await page.eval(`document.querySelector('#deck-tiles .deck-choice').click()`);
      await waitFor(async () => ((await page.eval(`document.querySelector('#deck-tiles .deck-choice.chosen')`)) !== null) || null, 15000, 200);
      await click(page, 'ready');
    }
    for (let seat = 3; seat <= seats; seat++) {
      await waitFor(async () => (await alice.eval(`Boolean(document.querySelector('#players button[data-bot="add"][data-seat="${seat}"]'))`)) || null, 15000, 200);
      await alice.eval(`document.querySelector('#players button[data-bot="add"][data-seat="${seat}"]').click()`);
      await waitFor(async () => (await alice.eval(`[...document.querySelectorAll('#players .seat')].filter((s) => s.dataset.ready === '1').length`)) >= seat || null, 30000, 300);
    }
    if (seats === 2) { // her own color (Kevin, 2026-11-25): picked in the lobby, taken for everyone else; needs the rules with members/{uid}/color pasted
      await alice.eval(`document.querySelector('#color-swatches [data-color="azure"]').click()`);
      const taken = await waitFor(async () => (await bob.eval(`document.querySelector('#color-swatches [data-color="azure"]')?.disabled === true`)) || null, 15000, 250).catch(() => false);
      record("Alice picks Azure in the lobby; on Bob's page Azure is taken", Boolean(taken) && (await alice.eval(`document.querySelector('#color-swatches [data-color="azure"]').getAttribute('aria-pressed')`)) === 'true');
      if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-lobby-colors.png');
    }
    // The view is the table's, picked by the host in the lobby (Kevin, 2026-11-20): the 4-seat run plays in Sidebar view; needs the rules with meta/view pasted
    const sidebar = seats === 4 && !process.argv.includes('--grid4'); // (--grid4: four players in Grid view instead)
    if (sidebar) {
      await alice.eval(`document.querySelector('#view-switch button[data-view="sidebar"]').click()`);
      const seen = await waitFor(async () => (await bob.eval(`document.querySelector('#view-switch button[data-view="sidebar"]').getAttribute('aria-pressed')`)) === 'true' || null, 15000, 250).catch(() => false);
      const bobCannot = await bob.eval(`document.querySelector('#view-switch button[data-view="grid"]').disabled`);
      record('4 seats: the host picks Sidebar view in the lobby; Bob sees it and cannot change it', Boolean(seen) && bobCannot, JSON.stringify({ seen, bobCannot }));
    }
    if (!sidebar && !SHARED3) await alice.eval(`document.querySelector('#view-switch button[data-view="grid"]').click()`).then(() => sleep(400)); // (a new table is Shared since 2026-12-03; this check is about the Grid layout)
    if (seats === 2) { // the kind of mulligan (Kevin, 2026-12-01): the host picks it in the lobby; needs the rules with meta/mulligan pasted
      await alice.eval(`document.querySelector('#mulligan-switch button[data-mulligan="drawthree"]').click()`);
      const seen = await waitFor(async () => (await bob.eval(`document.querySelector('#mulligan-switch button[data-mulligan="drawthree"]').getAttribute('aria-pressed')`)) === 'true' || null, 15000, 250).catch(() => false);
      record('Alice picks the Houston mulligan in the lobby; Bob sees it and cannot change it', Boolean(seen) && (await bob.eval(`document.querySelector('#mulligan-switch button[data-mulligan="london"]').disabled`)));
    }
    await waitFor(async () => (await alice.eval(`!document.getElementById('start').disabled`)) || null, 20000, 250);
    await alice.eval(`document.querySelector('#first-switch button[data-first="1"]').click()`); await sleep(400); // (Alice goes first: Random is the default since 2026-11-27)
    await click(alice, 'start');
    await waitFor(async () => ((await alice.eval(`document.querySelectorAll('#hand .card').length`)) === 7) || null, 40000, 300);
    await waitFor(async () => ((await bob.eval(`document.querySelectorAll('#hand .card').length`)) === 7) || null, 40000, 300);
    if (SHARED3) { // every command slot on Alice's screen, hers and the two others', is the size of a card (a player seated sideways has width and height swapped, so the two sides are compared in order)
      await alice.eval("document.querySelector('.plane-button[aria-label=\"See the whole table\"]')?.click()"); await sleep(1500);
      const sizes = await alice.eval("(() => { const size = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10].sort((a, b) => a - b); }; return { mine: [...document.querySelectorAll('.plane-piles.mine .cmd-slot .slot-cards')].map(size), theirs: [...document.querySelectorAll('.plane-piles:not(.mine) .opp-command > :is(.card, .opp-cmd-ghost)')].map(size) }; })()");
      const every = [...sizes.mine, ...sizes.theirs];
      record('3 seats in the Shared view: every command slot on the table is the same size, mine and the two others\', full or empty', sizes.mine.length === 2 && sizes.theirs.length === 4 && every.every(([a, b]) => Math.abs(a - every[0][0]) <= 0.5 && Math.abs(b - every[0][1]) <= 0.5), JSON.stringify(sizes));
      if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-shared3.png');
      continue;
    }
    if (seats === 2) { // Bob's opening-hand screen (only his browser shows it in this run)
      const screen = await waitFor(async () => (await bob.eval(`!document.querySelector('.opening').hidden && document.querySelector('.opening-title').textContent + ' | ' + document.querySelector('.opening-sub').textContent`)) || null, 15000, 200).catch(() => '');
      record("Bob's match opens on his opening hand, titled Mulligan? with the table's mulligan", screen === 'Mulligan? | Houston mulligan', String(screen));
      await sleep(1800); // (the cards come out of the library one at a time; the buttons wait for them)
      if (process.argv.includes('--screenshot')) await bob.screenshot('scratch-opening-bob.png');
      if (INTRO) {
        const glide = await bob.eval('window.__glide');
        record('...with two players in Grid view it does not zoom in on his own area afterwards (Kevin, 2026-12-06, entry 444)', glide.max > 0 && glide.max <= 1.01, JSON.stringify(glide));
        record('the match starts with the players’ areas moving, and the page round them stays still', glide.stage > 10 && glide.page === 0, JSON.stringify(glide));
        await bob.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); // (the rest of the check expects no motion)
      }
      await bob.eval(`document.querySelector('.opening-mulligan').click()`); await sleep(1500);
      const after = await bob.eval(`({ fan: document.querySelectorAll('.opening-card').length, off: document.querySelector('.opening-mulligan').disabled, status: document.getElementById('status').textContent, title: document.querySelector('.opening-title').textContent })`);
      record('...Houston on the table page shows 10 cards, asks for 3 and turns Mulligan off', after.fan === 10 && after.off && after.status === 'Houston: drew 3. Put 3 cards on the bottom.' && after.title === 'Select 0 / 3 cards to put on the bottom', JSON.stringify(after));
      await bob.eval("[...document.querySelectorAll('.opening-card')].slice(0, 3).forEach((c) => c.click())"); await sleep(300);
      await bob.eval(`document.querySelector('.opening-keep').click()`); await sleep(2200); // (the picked cards go to the library, the view goes back, the rest go to the hand)
      record('...he picks 3 and Keep hand closes it with 7 cards in his hand', (await bob.eval(`document.querySelector('.opening').hidden && document.querySelectorAll('#hand .card').length === 7`)));
    }
    if (INTRO4) { // (Kevin, 2026-12-06, entry 444: "in the 4 player please zoom in more into your personal playmat")
      await waitFor(async () => (await bob.eval(`!document.querySelector('.opening').hidden`)) || null, 20000, 200).catch(() => null);
      await sleep(1800);
      const glide = await bob.eval('window.__glide');
      const box = (selector) => bob.eval(`(() => { const r = document.querySelector('${selector}').getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; })()`);
      const zoomed = await box('#seat-me');
      if (process.argv.includes('--screenshot')) await bob.screenshot('scratch-seats-zoom-4.png');
      await bob.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      await bob.eval(`document.querySelector('.opening-keep').click()`); await sleep(2200); // (he keeps it, so the rest of the run is as before)
      // (Kevin, 2026-12-07, with a drawing: "the zoom should keep the corner and extend the outside") his area's outer corner is where it is on the whole table, and his area fills the table
      const back = await box('#seat-me'); const stage = await box('#seats-stage');
      const right = back.l + back.w / 2 > stage.l + stage.w / 2; const bottom = back.t + back.h / 2 > stage.t + stage.h / 2;
      const cornerOff = [Math.abs((right ? zoomed.r - back.r : zoomed.l - back.l)), Math.abs((bottom ? zoomed.b - back.b : zoomed.t - back.t))];
      const fills = Math.abs(zoomed.w - stage.w) <= 4 || Math.abs(zoomed.h - stage.h) <= 4;
      record('4 seats in Grid view: the start of the match zooms in on his area from its outer corner: the corner stays where it is and his area grows until it fills the table', glide.max >= 1.6 && cornerOff.every((d) => d <= 3) && fills, JSON.stringify({ max: glide.max, zoomed, back, stage, cornerOff, fills }));
    }
    if (seats === 2) { // dice (Kevin, 2026-12-02): Alice rolls from the battlefield's right-click menu; the roll is one entry of her shared history, so Bob gets the banner
      await alice.eval("(() => { const r = document.getElementById('my-board').getBoundingClientRect(); document.getElementById('battlefield').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width - 40, clientY: r.y + 40 })); })()"); await sleep(300);
      await alice.eval("[...document.querySelectorAll('[role=menuitem]')].find((e) => /Roll dice/.test(e.textContent))?.click()"); await sleep(300);
      await alice.eval("document.querySelector('[data-die=d20]')?.click()");
      const banner = await waitFor(async () => (await bob.eval("document.querySelector('.roll-banner.shown')?.textContent ?? ''")) || null, 15000, 250).catch(() => '');
      record('Alice rolls a D20 from the battlefield menu; Bob sees "Alice rolled ... on a D20"', /^Alice rolled an? \d+ on a D20\.$/.test(banner ?? ''), banner);
    }
    if (seats === 2) { // (Kevin, 2026-12-07: life as easy to change in Grid and Sidebar view as on the Shared view) Alice points at Bob's card in the Players panel and presses +, then Shift and -
      const press = async (sign, modifiers = 0) => {
        const at = await alice.eval(`(() => { const row = [...document.querySelectorAll('#players-panel .pp-row')].find((r) => r.querySelector('.pp-name')?.textContent.includes('Bob')); if (!row) return null; const r = row.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 12 }; })()`);
        if (!at) return null;
        await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y }); await sleep(200);
        const b = await alice.eval(`(() => { const row = [...document.querySelectorAll('#players-panel .pp-row')].find((r) => r.querySelector('.pp-name')?.textContent.includes('Bob')); const button = [...row.querySelectorAll('.pp-life-step')].find((x) => x.textContent === '${sign}'); const r = button?.getBoundingClientRect(); return r && r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; })()`);
        if (!b) return null;
        for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await alice.send('Input.dispatchMouseEvent', { type, x: b.x, y: b.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1, modifiers });
        return true;
      };
      const bobLife = () => bob.eval("document.getElementById('life')?.textContent.trim() ?? ''");
      const plus = await press('+');
      const up = await waitFor(async () => ((await bobLife()) === '41') || null, 15000, 250).catch(() => false); if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-seats-lifestep.png', { clip: { x: 1180, y: 40, width: 370, height: 260, scale: 2 } });
      const minus = await press('−', 8);
      const down = await waitFor(async () => ((await bobLife()) === '36') || null, 15000, 250).catch(() => false);
      const shown = await alice.eval("(() => { const row = [...document.querySelectorAll('#players-panel .pp-row')].find((r) => r.querySelector('.pp-name')?.textContent.includes('Bob')); return { panel: row?.querySelector('.pp-life')?.textContent.trim(), focused: row?.dataset.focused ?? null }; })()");
      record("Alice changes Bob's life from the Players panel: + on his card gives 41, Shift and - takes 5 more off (36), on his page too", Boolean(plus && up && minus && down) && shown.panel === '36' && shown.focused !== 'true', JSON.stringify({ plus, up, minus, down, life: await bobLife(), ...shown }));
      await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 });
    }
    if (seats === 2) { // (the Settings rework, Kevin 2026-12-07) at a table Settings opens on Match, and the Table tab has the settings only a table has
      await alice.eval("document.getElementById('settings-button').click()"); await sleep(400);
      const match = await alice.eval("(() => { const tab = document.querySelector('#settings-menu [role=tab][aria-selected=true]')?.dataset.tab; const seen = (id) => { const e = document.getElementById(id); return Boolean(e) && e.getClientRects().length > 0; }; return { tab, concede: seen('concede'), leave: seen('leave'), sideboard: seen('pile-sideboard') }; })()");
      // an arrow and an "Attacked" tag across Settings draw under it (Kevin, 2026-12-19: "arrows appear above settings menu"): stand-ins with the real classes, given the pointer
      const overSettings = await alice.eval(`(() => { const r = document.getElementById('settings-menu').getBoundingClientRect(); const x = r.x + r.width / 2, y = r.y + 200, ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('class', 'target-arrows check-layer'); svg.setAttribute('width', innerWidth); svg.setAttribute('height', innerHeight); svg.setAttribute('fill', 'none'); svg.style.pointerEvents = 'auto';
        const line = document.createElementNS(ns, 'line'); for (const [k, v] of [['x1', x - 200], ['y1', y], ['x2', x + 200], ['y2', y], ['stroke', '#d9b45f'], ['stroke-width', 14], ['fill', 'none']]) line.setAttribute(k, v); svg.append(line); document.body.append(svg);
        const tag = document.createElement('div'); tag.className = 'attack-tag check-layer'; tag.textContent = 'Attacked'; tag.style.cssText = 'left: ' + (x + 60) + 'px; top: ' + (y + 8) + 'px; pointer-events: auto;'; document.body.append(tag);
        const at = (px, py) => { const e = document.elementFromPoint(px, py); return e?.closest('#settings-menu') ? 'Settings' : (e?.closest('.check-layer')?.getAttribute('class') ?? e?.tagName); };
        return [at(x - 100, y), at(x + 60, y)]; })()`);
      if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-seats-settings-match.png');
      await alice.eval("document.querySelectorAll('.check-layer').forEach((e) => e.remove())");
      record('An arrow and an "Attacked" tag across Settings draw under it (2026-12-19)', overSettings.every((top) => top === 'Settings'), JSON.stringify(overSettings));
      await alice.eval("document.getElementById('tab-table').click()"); await sleep(300);
      const rows = await alice.eval("[...document.querySelectorAll('#page-table .set-list > label.set-row')].filter((l) => l.getClientRects().length).map((l) => l.querySelector('.set-name')?.textContent)");
      if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-seats-settings-table.png');
      await alice.eval("document.getElementById('settings-close').click()"); await sleep(300);
      record("At the table Settings opens on Match (Concede, Leave, the sideboard), and its Table tab has the table's own settings as rows (the rework, 2026-12-07)", match.tab === 'match' && match.concede && match.leave && match.sideboard && ["Other players' boards", 'Half turns (Shared view)', 'Turn timer', 'Commander damage changes life'].every((name) => rows.includes(name)), JSON.stringify({ match, rows }));
    }
    // Bob plays a land so his battlefield has a card to see turned
    await bob.eval(`document.querySelector('#hand .card').click()`);
    await sleep(300);
    await bob.eval(`(() => { const c = document.querySelector('#hand .card.selected') ?? document.querySelector('#hand .card'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + 10 })); })()`);
    await sleep(300);
    await bob.eval(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === 'Play')?.click()`);
    await waitFor(async () => ((await alice.eval(`document.querySelectorAll('#opponent-list .opponent .battlefield .card').length`)) >= 1) || null, 20000, 250);
    await sleep(800);
    if (process.argv.includes('--screenshot')) await alice.screenshot(`scratch-seats-${seats}.png`);
    // the folded strip (log entry 416): every player's life and the controls fit the 64px strip, none cut off
    await alice.eval("document.querySelector('.rail-toggle').click()"); await sleep(500);
    const strip = await alice.eval("(() => { const dock = document.querySelector('.tool-dock[data-dock=\"rail\"]').getBoundingClientRect(); const seen = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.left >= dock.left - 1 && r.right <= dock.right + 1 && r.bottom <= innerHeight + 1; }; return { width: Math.round(dock.width), lives: [...document.querySelectorAll('.tool-dock .pp-life')].filter(seen).length, rows: document.querySelectorAll('.tool-dock .pp-row').length, buttons: [...document.querySelectorAll('.tool-dock .actions button:not([hidden])')].map((b) => seen(b)), life: seen(document.getElementById('life')), cut: [...document.querySelectorAll('.tool-dock .pp-name')].filter((n) => n.textContent.length <= 5 && n.scrollWidth > n.clientWidth).map((n) => n.textContent) }; })()");
    record(`with the column folded at ${seats} seats, every name of five letters, every life total and every control button fit the strip`, strip.width <= 70 && strip.rows === seats && strip.lives === seats && strip.buttons.length >= 5 && strip.buttons.every(Boolean) && strip.life && strip.cut.length === 0, JSON.stringify(strip)); // (cut: names of five letters or fewer that do not fit)
    if (process.argv.includes('--screenshot')) await alice.screenshot(`scratch-seats-folded-${seats}.png`);
    await alice.eval("document.querySelector('.rail-toggle').click()"); await sleep(400);
    if (seats === 2) record("on Bob's table Alice's area is drawn in her Azure", (await bob.eval(`document.querySelector('#opponent-list .opponent').style.getPropertyValue('--seat-color')`)) === '#4f9be0', await bob.eval(`document.querySelector('#opponent-list .opponent').style.getPropertyValue('--seat-color')`));

    const others = seats - 1;
    const myArea = await box(alice, '#seat-me');
    const areas = await alice.eval(`[...document.querySelectorAll('#opponent-list .opponent')].map((s) => { const r = s.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }; })`);
    const mine = await box(alice, '#battlefield');
    const handBottom = await alice.eval(`Math.round(Math.max(...[...document.querySelectorAll('#hand .card')].map((c) => c.getBoundingClientRect().bottom)))`);
    if (!sidebar) record(`${seats} seats: Grid view, every player has an area like the solo table (${others} other${others === 1 ? '' : 's'}), hers at the bottom`, await alice.eval(`document.body.classList.contains('seats') && document.body.dataset.view === 'grid' && !document.getElementById('view-toggle')`) && areas.length === others && myArea.bottom >= 760 && areas.every((a) => a.right <= myArea.left + 2 || a.left >= myArea.right - 2 || a.bottom <= myArea.top + 2), JSON.stringify({ myArea, areas }));
    if (!sidebar && seats === 4) { // (Kevin, 2026-12-06, entry 446) four players in Grid view: every pile and the command zone in one column at the outer edge, the battlefield stopping beside it
      const column = await alice.eval(`(() => { const r = (s) => document.querySelector(s)?.getBoundingClientRect(); const [x, l, g, c, b] = ['#pile-exile', '#pile-library', '#pile-graveyard', '#command-zone .cmd-slot', '#battlefield'].map(r); const slots = [...document.querySelectorAll('#command-zone .cmd-slot')].map((e) => e.getBoundingClientRect()); const area = document.getElementById('seat-me').getBoundingClientRect(); if (![x, l, g, c, b].every(Boolean) || slots.length < 2) return null; return { stacked: slots[1].bottom <= x.top + 1 && x.bottom <= l.top && l.bottom <= g.top, commandFromTop: Math.round(c.top - area.top), commanders: slots[0].bottom <= slots[1].top, sameEdge: Math.round(Math.max(x.left, l.left, g.left, c.left) - Math.min(x.left, l.left, g.left, c.left)), boardEnd: Math.round(b.right), columnLeft: Math.round(Math.min(x.left, l.left, g.left, c.left)), toBottom: Math.round(area.bottom - g.bottom), pileWidth: Math.round(l.width) }; })()`);
      record('4 seats in Grid view: her piles stand in one column at her outer edge: her command zone at the top, by the middle of the table (entry 448; at the very top since entry 449), the first commander above the second, then exile, library, and graveyard by her own edge; her battlefield stops beside the column', Boolean(column) && column.stacked && column.commanders && column.sameEdge <= 4 && column.boardEnd <= column.columnLeft + 1 && column.toBottom <= 16 && column.commandFromTop <= 16, JSON.stringify(column));
      const tableMenu = await alice.eval(`(() => { const field = document.querySelector('#opponent-list .opp-field .battlefield'); if (!field) return null; const r = field.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; const hit = document.elementFromPoint(x, y); if (!hit || hit.closest('.card')) return { blocked: hit?.className }; hit.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y })); const menu = document.querySelector('.card-menu'); const title = menu?.querySelector('h2, h3, .card-menu-title')?.textContent ?? null; const items = [...(menu?.querySelectorAll('[role="menuitem"]') ?? [])].map((i) => i.textContent.trim()).slice(0, 3); return { title, items }; })()`);
      await alice.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(200);
      const menuGone = await alice.eval("!document.querySelector('.card-menu')");
      record("4 seats in Grid view: a right click on an empty spot of another player's board opens the table's menu, as on the Shared view (entry 448)", tableMenu?.title === 'Battlefield' && tableMenu.items.includes('Create token...') && menuGone, JSON.stringify({ ...tableMenu, menuGone }));
      const tidy = await alice.eval(`[...document.querySelectorAll('.seat-area[data-corner]')].map((a) => { const turned = getComputedStyle(a).rotate === '180deg'; const R = (e) => e.getBoundingClientRect(); const faces = [...a.querySelectorAll('.pile-stack .stack-face, #command-zone .cmd-slot .slot-cards, .opp-command > .card, .opp-cmd-ghost')].map(R).filter((q) => q.width > 0).sort((p, q) => p.top - q.top); const edge = (q) => (turned ? q.right : q.left); const gaps = faces.slice(1).map((q, i) => q.top - faces[i].bottom); const pills = [...a.querySelectorAll('.pile-stack')].map((p) => { const face = p.querySelector('.stack-face') ?? p; const pr = R(p); const fr = R(face); const st = getComputedStyle(p, '::before'); const x = parseFloat(st.left) + parseFloat(st.marginLeft || 0); const mid = turned ? pr.right - x : pr.left + x; return Math.round((mid - (fr.left + fr.width / 2)) * 10) / 10; }); const board = R(a.querySelector('.battlefield')); const strip = parseFloat(getComputedStyle(a, '::before').width); const column = faces.reduce((u, q) => ({ top: Math.min(u.top, q.top), bottom: Math.max(u.bottom, q.bottom), left: Math.min(u.left, q.left), right: Math.max(u.right, q.right) }), { top: 1e9, bottom: -1e9, left: 1e9, right: -1e9 }); const faceEls = [...a.querySelectorAll('.pile-stack .stack-face, #command-zone .cmd-slot .slot-cards, .opp-command > .card, .opp-cmd-ghost')].filter((e) => R(e).width > 0); const hidden = faceEls.filter((e) => { const q = R(e); const top = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return !top || !(e.contains(top) || top.contains(e) || top.closest('.pile-stack, .cmd-slot, .opp-command') === e.closest('.pile-stack, .cmd-slot, .opp-command')); }).map((e) => e.className + '@' + (top => top ? top.className : 'none')(document.elementFromPoint(R(e).left + R(e).width / 2, R(e).top + R(e).height / 2))); return { hidden, corner: a.dataset.corner, places: faces.length, lineUp: Math.round(Math.max(...faces.map(edge)) - Math.min(...faces.map(edge))), gapSpread: Math.round(Math.max(...gaps) - Math.min(...gaps)), pillOff: Math.max(...pills.map(Math.abs)), strip: Math.round(strip), board: Math.round(board.width), headOver: hidden.length }; })`);
      record("4 seats in Grid view: in every area the column's five places line up by their faces and are evenly spaced, every count is in the middle of its pile's face, the hand's strip stops at the column, and nothing lies over any place of the column (entry 449)", tidy.length === 4 && tidy.every((t) => t.places >= 5 && t.lineUp <= 2 && t.gapSpread <= 3 && t.pillOff <= 1.5 && Math.abs(t.strip - t.board) <= 2 && t.headOver === 0), JSON.stringify(tidy));
      const overlaps = await alice.eval(`[...document.querySelectorAll('.seat-area[data-corner]')].map((a) => { const boxes = [...a.querySelectorAll('.opp-pile, .opp-command > .card, .opp-cmd-ghost, #pile-library, #pile-graveyard, #pile-exile, #command-zone .cmd-slot')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0); let n = 0; boxes.forEach((p, i) => boxes.slice(i + 1).forEach((q) => { if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 2) n += 1; })); return [a.dataset.corner, boxes.length, n]; })`);
      record("4 seats in Grid view: in every area's column no pile or command place lies over another (entry 448: their second command place lay over their exile)", overlaps.length === 4 && overlaps.every(([, count, n]) => count >= 5 && n === 0), JSON.stringify(overlaps));
      // the mana pool starts at the middle of the bottom here, not the bottom left, where the first player's graveyard is (Kevin, 2026-12-07: "mana pill stays in the bottom left by default for all except 4player grid view")
      const mana = await alice.eval(`(() => { const m = document.querySelector('.mana-pool').getBoundingClientRect(); const rail = document.querySelector('.tool-dock')?.getBoundingClientRect(); const room = rail && rail.width > 0 ? rail.left : innerWidth; return { stored: localStorage.getItem('overloaded.manaPlace'), middleOff: Math.round(m.left + m.width / 2 - room / 2), toBottom: Math.round(innerHeight - m.bottom) }; })()`);
      record('4 seats in Grid view: the mana pool starts at the middle of the bottom (the bottom left everywhere else)', mana.stored !== null || (Math.abs(mana.middleOff) <= 4 && mana.toBottom <= 12), JSON.stringify(mana));
    } else record(`${seats} seats: her command zone is in one row with her library, graveyard and exile`, await alice.eval(`(() => { const tops = ['#command-zone', '#pile-library', '#pile-graveyard', '#pile-exile'].map((s) => document.querySelector(s)?.getBoundingClientRect()); return tops.every(Boolean) && tops.every((r) => Math.abs(r.bottom - tops[1].bottom) < 4); })()`), await alice.eval(`JSON.stringify(['#command-zone', '#pile-library', '#pile-graveyard', '#pile-exile'].map((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && [Math.round(r.left), Math.round(r.top), Math.round(r.bottom)]; }))`));
    { // the hand card size of each view (Kevin, 2026-12-06, entry 444: "Grid view default should be 170% Sidebar view default should be 130%"; Grid 150% since entry 445)
      const scale = await alice.eval(`document.body.style.getPropertyValue('--hand-scale')`);
      await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 300, y: 5 }); await sleep(900); // (the pointer away: the hand rests)
      const rest = await alice.eval("(() => { const cs = [...document.querySelectorAll('#hand > .card')]; const card = cs[Math.floor(cs.length / 2)]; const slider = document.getElementById('hand-rest'); if (!card || !slider) return null; const r = card.getBoundingClientRect(); const box = document.getElementById('hand').getBoundingClientRect(); return { cards: cs.length, scale: document.body.style.getPropertyValue('--hand-scale'), want: 1 - Math.min(1 - Number(slider.value) / 100, Math.max(0, 1 - (5.8 * parseFloat(getComputedStyle(document.documentElement).fontSize)) / card.offsetHeight)), shown: Math.round(((box.bottom - r.top) / r.height) * 100) / 100 }; })()"); // (want: the setting, or more showing when the cards are small: shared/hand-rest.mjs cappedRestHidden, 2026-12-17)
      record(`${seats} seats: her resting hand shows the share of a card the Resting hand setting says, or more when the cards are too small for it (Kevin, 2026-12-06, entry 445: "ensure that the resting hand scale is still accurate for all views"; the cap for small cards, 2026-12-17)`, Boolean(rest) && Math.abs(rest.shown - rest.want) <= 0.02, JSON.stringify(rest));
      record(`${seats} seats: her hand cards are ${sidebar ? 'Sidebar' : 'Grid'} view's own size, ${sidebar ? 130 : 150}%`, scale === (sidebar ? '1.3' : '1.5'), scale);
    }
    if (seats === 4 && !sidebar) { // four players in Grid view (Kevin, 2026-12-06, entry 444: "there's quite a lot of space so a dynamic limit would be preferred ... i should see the same changes to my opponents")
      const mineSpread = await alice.eval(`(() => { const cards = [...document.querySelectorAll('#hand > .card')]; const n = cards.length; if (n < 2) return { n }; const cw = cards[0].offsetWidth; const margin = 4; const room = document.getElementById('hand').clientWidth - 2 * margin; const mid = (c) => { const r = c.getBoundingClientRect(); return r.left + r.width / 2; }; const k = Math.floor((n - 1) / 2); return { n, cw, room, step: Math.round((mid(cards[k + 1]) - mid(cards[k])) * 10) / 10, want: Math.round(Math.min(0.75 * cw, (room - cw) / (n - 1)) * 10) / 10, boxToColumn: Math.round(document.getElementById('pile-library').getBoundingClientRect().left - document.getElementById('hand').getBoundingClientRect().right), lastToColumn: Math.round(document.getElementById('pile-library').getBoundingClientRect().left - cards[n - 1].getBoundingClientRect().right), handWidth: Math.round(document.getElementById('hand').getBoundingClientRect().width), boardWidth: Math.round(document.getElementById('battlefield').getBoundingClientRect().width), areaToFirst: Math.round(cards[0].getBoundingClientRect().left - document.getElementById('hand').closest('.seat-area').getBoundingClientRect().left) }; })()`);
      record('4 seats in Grid view: her hand fills its box to 4 pixels from each end (not held to the width of 7 cards, nor a fifth of a card short of each end), and the box is nine tenths of the room beside her pile column (entry 449, Kevin: "tighten the hand width by ~10%")', mineSpread.n >= 2 && Math.abs(mineSpread.step - mineSpread.want) <= 3 && mineSpread.boxToColumn >= 2 && Math.abs(mineSpread.handWidth - 0.9 * mineSpread.boardWidth) <= 3, JSON.stringify(mineSpread));
      const theirSpread = await alice.eval(`(() => { const backs = [...document.querySelector('#opponent-list .opponent .opp-backs').children]; const n = backs.length; if (n < 2) return { n }; const bw = backs[0].offsetWidth; const room = backs[0].closest('.opp-hand').clientWidth; return { n, bw, room, step: Math.round((backs[1].offsetLeft - backs[0].offsetLeft) * 10) / 10, want: Math.round(Math.min(0.75 * bw, (room - 8 - bw) / (n - 1)) * 10) / 10 }; })()`);
      record("...and another player's face-down hand spreads the same way", theirSpread.n >= 2 && Math.abs(theirSpread.step - theirSpread.want) <= 1.5, JSON.stringify(theirSpread));
    }
    if (sidebar) {
      const sideRail = await alice.eval("Math.round(document.querySelector('.tool-dock[data-dock=\"rail\"]').getBoundingClientRect().width)");
      record(`Sidebar view has the narrower right column of Grid view (240 to 264 px, entry 451)`, sideRail >= 239 && sideRail <= 265, String(sideRail));
      // Sidebar view, picked in the lobby (the Focus Table since the redesign, 2026-11-24): her area large, the others hidden, a seat card for each of them in the rail on the right
      const side = await alice.eval(`({ view: document.body.dataset.view, cards: [...document.querySelectorAll('#players-panel .pp-row')].map((r) => r.querySelector('.pp-name').textContent), inRail: Boolean(document.querySelector('.tool-dock[data-dock="rail"] #players-panel')), mineLarge: document.getElementById('seat-me').classList.contains('focused'), hidden: document.querySelectorAll('.seat-area.offstage').length, toggle: Boolean(document.getElementById('view-toggle')) })`);
      record('4 seats: the match opens in Sidebar view: her area large, a seat card for every player in the rail with hers first (Kevin, 2026-11-26: her own row always shows), no view button on the table', side.view === 'sidebar' && side.cards.length === 4 && /^Alice/.test(side.cards[0]) && side.inRail && side.mineLarge && side.hidden === 3 && !side.toggle, JSON.stringify(side));
      const turns = await alice.eval(`({ facing: document.body.dataset.facing, rotations: [...document.querySelectorAll('.opponent .battlefield')].map((b) => getComputedStyle(b).rotate) })`);
      record('...every other board is upright in Sidebar view, though her setting turns them to face her', turns.facing === 'turned-all' && turns.rotations.length === 3 && turns.rotations.every((r) => r === 'none'), JSON.stringify(turns));
      const gyName = await alice.eval(`(() => { const n = document.querySelector('#seat-me .pile-name[data-full="Graveyard"]'); return n ? getComputedStyle(n, '::before').content : null; })()`);
      record('...and her graveyard pile is named in full, Graveyard, not GY (Kevin, 2026-11-28)', gyName === '"Graveyard"', String(gyName));
      const bars = await alice.eval(`(() => { const rail = document.querySelector('.tool-dock[data-dock="rail"]'); return ['history-bar'].map((id) => rail.contains(document.getElementById(id))).concat(rail.contains(document.querySelector('.actions-panel'))); })()`);
      record('...the history and her console are in the rail (her console is no longer over her hand, 2026-11-25; no stack window since log entry 602)', bars.every(Boolean), JSON.stringify(bars));
      const reach = await alice.eval(`(() => { const b = document.getElementById('battlefield').getBoundingClientRect(); const p = document.getElementById('piles-section').getBoundingClientRect(); const a = document.getElementById('seat-me').getBoundingClientRect(); return { boardLeft: Math.round(b.left - a.left), boardRightGap: Math.round(a.right - b.right), boardBottom: Math.round(b.bottom), pilesTop: Math.round(p.top) }; })()`);
      record('...her battlefield runs from the left edge of her area to its right edge, her piles under it', reach.boardLeft <= 12 && reach.boardRightGap <= 12 && reach.pilesTop >= reach.boardBottom - 1, JSON.stringify(reach));
      const bobCard = await alice.eval(`(() => { const r = [...document.querySelectorAll('#players-panel .pp-row')].find((x) => x.querySelector('.pp-name').textContent === 'Bob'); return r ? { life: r.querySelector('.pp-life').textContent, sub: r.querySelector('.pp-sub').textContent, summary: [...r.querySelectorAll('.pp-sum-row')].map((x) => x.textContent) } : null; })()`);
      record("...Bob's seat card shows his life, his commander and his hand, and no list of his other cards (2026-12-03 feedback)", Boolean(bobCard) && bobCard.life === '40' && /Ezuri/.test(bobCard.sub) && /Hand 6/.test(bobCard.sub) && !/tax/i.test(bobCard.sub) && bobCard.summary.length === 0, JSON.stringify(bobCard));
      if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-seats-sidebar-me.png');
      const handNow = await alice.eval(`document.querySelectorAll('#hand > .card').length`);
      await alice.eval(`[...document.querySelectorAll('#players-panel .pp-row')].find((x) => x.querySelector('.pp-name').textContent === 'Bob')?.click()`);
      await sleep(500);
      const bobLarge = await alice.eval(`({ focused: document.querySelector('.opponent.focused')?.textContent.includes('Bob') ?? false, mineHidden: document.getElementById('seat-me').classList.contains('offstage'), handDocked: document.getElementById('hand-section').classList.contains('docked'), handCards: document.querySelectorAll('#hand > .card').length, back: Boolean(document.querySelector('#players-panel .pp-row.mine')) })`);
      record("...a click on Bob's seat card shows his area large; her hand stays along the bottom, still hers, and her own card is there to go back", bobLarge.focused && bobLarge.mineHidden && bobLarge.handDocked && bobLarge.handCards === handNow && bobLarge.back, JSON.stringify(bobLarge));
      if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-seats-sidebar-bob.png');
      await alice.eval(`document.querySelector('#players-panel .pp-row.mine')?.click()`);
      await sleep(400);
      record('...and a click on her own card brings her area back', await alice.eval(`document.getElementById('seat-me').classList.contains('focused') && !document.getElementById('seat-me').classList.contains('offstage')`));
      // (2026-12-18) the stack floating over the table in Sidebar view: a card she puts on the stack floats inside the table area, clear of the seat cards, and goes when it resolves
      await alice.eval(`(() => { const c = document.querySelector('#hand > .card'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + 12 })); })()`); await sleep(250);
      await alice.eval(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === 'Add to the stack')?.click()`); await sleep(1200);
      const sideFloat = await alice.eval(`(() => { const l = document.querySelector('.stack-float'); if (!l || l.hidden) return null; const box = (e) => e.getBoundingClientRect(); const all = [l.querySelector('.sf-pile'), l.querySelector('.sf-bar')].map(box); const stage = box(document.getElementById('seats-stage')); const rail = document.querySelector('.tool-dock[data-dock="rail"]'); return { inside: all.every((r) => r.left >= stage.left && r.right <= stage.right && r.top >= stage.top && r.bottom <= stage.bottom), railLeft: rail ? Math.round(box(rail).left) : null, right: Math.round(Math.max(...all.map((r) => r.right))), n: l.querySelectorAll('.sf-card:not(.leaving)').length }; })()`);
      if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-seats-sidebar-float.png');
      await alice.eval(`document.querySelector('.stack-float .sf-resolve')?.click()`); await sleep(900);
      record('...a card she puts on the stack floats inside the table area in Sidebar view, and Resolve under it takes it off', sideFloat?.n === 1 && sideFloat.inside && (sideFloat.railLeft === null || sideFloat.right <= sideFloat.railLeft) && (await alice.eval(`document.querySelector('.stack-float')?.hidden !== false || document.querySelectorAll('.stack-float .sf-card:not(.leaving)').length === 0`)), JSON.stringify(sideFloat));
    }
    if (!sidebar) record(`${seats} seats: her battlefield, hand and piles are in her area; her hand is along its bottom edge`, Boolean(mine) && mine.top >= myArea.top && mine.bottom <= myArea.bottom && mine.height > 150 && handBottom >= myArea.bottom - 2 && await alice.eval(`document.getElementById('seat-me').contains(document.getElementById('piles-section'))`), JSON.stringify({ mine, handBottom }));
    if (!sidebar) { // (Kevin, 2026-11-29: "Hand" was cut in a four-player Grid view) with the hand raised, the start of "Hand: N" is inside her area and nothing hides it
      const hs = await alice.eval("(() => { const r = document.getElementById('hand-section').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.bottom - 30 }; })()");
      await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: hs.x, y: hs.y }); await sleep(600);
      const label = await alice.eval("(() => { const sec = document.getElementById('hand-section').getBoundingClientRect(); window.__sec = [Math.round(sec.left), Math.round(sec.right)]; const c = document.querySelector('.hand-bar .hand-count') ?? document.querySelector('.hand-bar'); if (!c || c.closest('[hidden]')) return null; const r = c.getBoundingClientRect(); const area = document.getElementById('seat-me').getBoundingClientRect(); const top = document.elementFromPoint(r.left + 2, r.top + r.height / 2); return { left: Math.round(r.left), areaLeft: Math.round(area.left), right: Math.round(r.right), areaRight: Math.round(area.right), visible: Boolean(top && top.closest('.hand-bar')), section: window.__sec, under: top ? String(top.className).slice(0, 30) : null }; })()");
      if (process.argv.includes('--screenshot')) await alice.screenshot(`scratch-seats-handlabel-${seats}.png`);
      record(`${seats} seats: with her hand raised, "Hand: N" starts inside her area and is not hidden`, Boolean(label) && label.left >= label.areaLeft && label.right <= label.areaRight && label.visible, JSON.stringify(label));
      // (Kevin, 2026-12-07: "weird bug where it shows the cards again below it when i hover", in Grid view) the pointer on a card of her hand: the card that comes up is drawn over that card, not anywhere else
      const aim = await alice.eval("(() => { const c = document.querySelectorAll('#hand > .card')[2]; const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(40, r.height / 3) }; })()");
      await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: aim.x, y: aim.y }); await sleep(700);
      const lifted = await alice.eval(`(() => { const R = (e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), w: Math.round(r.width), h: Math.round(r.height) }; }; const card = document.querySelector('#hand > .card.lifted'); const copies = [...document.querySelectorAll('.hand-lift-layer > .card')]; return { card: card ? R(card) : null, copies: copies.map(R) }; })()`);
      if (process.argv.includes('--screenshot')) await alice.screenshot(`scratch-seats-handhover-${seats}.png`);
      const copy = lifted.copies[0];
      record(`${seats} seats in Grid view: the pointer on a card of her hand raises one copy of it, drawn over that card (same middle across, a little higher, about the same size)`, Boolean(lifted.card) && lifted.copies.length === 1 && Math.abs(copy.x - lifted.card.x) <= 6 && copy.y - lifted.card.y <= 2 && copy.y - lifted.card.y >= -30 && Math.abs(copy.h / lifted.card.h - 1.05) <= 0.08, JSON.stringify(lifted));
      await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 }); await sleep(300);
    }
    if (!sidebar && seats === 4) { // (Kevin, 2026-11-29) with four players every player's piles are at the outer edge of the table, as in the Shared view
      const sides = await alice.eval(`(() => { const stage = document.querySelector('.seats-stage').getBoundingClientRect(); const middle = stage.left + stage.width / 2; return [...document.querySelectorAll('.seat-area[data-corner]')].map((a) => { const r = a.getBoundingClientRect(); const p = (a.querySelector('.side-panels') ?? a.querySelector('.opp-zones')).getBoundingClientRect(); const left = r.left + r.width / 2 < middle; return { corner: a.dataset.corner, left, gap: Math.round(left ? p.left - r.left : r.right - p.right) }; }); })()`);
      record('4 seats: the piles of every player are at the outer edge of the table (left column on the left, right column on the right)', sides.length === 4 && sides.every((side) => side.gap >= 0 && side.gap <= 16), JSON.stringify(sides));
    }
    if (!sidebar) { // (Kevin, 2026-11-29) her piles sit close together when the area is cramped, and each count is at the bottom middle of its pile, on top of it
      const zones = await alice.eval(`(() => {
        const boxes = ['pile-library', 'pile-graveyard', 'pile-exile'].map((id) => document.getElementById(id)).filter(Boolean).concat([...document.querySelectorAll('#seat-me .cmd-slot .slot-cards')]).map((e) => e.getBoundingClientRect()).sort((p, q) => p.left - q.left);
        const gaps = boxes.slice(1).map((b, i) => Math.round(b.left - boxes[i].right));
        const pile = document.getElementById('pile-graveyard'); const r = pile.getBoundingClientRect(); const before = getComputedStyle(pile, '::before');
        const outer = ['width', 'paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].reduce((n, k) => n + parseFloat(before[k]), 0); const shift = String(before.translate || '0').split(' ')[0]; const moved = shift.endsWith('%') ? parseFloat(shift) / 100 * outer : parseFloat(shift) || 0; const countMiddle = r.left + parseFloat(before.left) + parseFloat(before.marginLeft) + moved + outer / 2; // (the whole badge, padding and border included; it is centred with left 50% and translate -50% since 2026-12-02, so the translate counts too)
        const face = pile.querySelector('.stack-face')?.getBoundingClientRect(); return { width: Math.round(boxes[0]?.width ?? 0), gaps, countOffMiddle: Math.round(countMiddle - (document.querySelector('body.seats[data-view="grid"][data-seats="4"]') && face ? face.left + face.width / 2 : r.left + r.width / 2)), // (in the four-player Grid column the count is in the middle of the face, entry 449)
        countBottom: before.bottom, countTop: before.top };
      })()`);
      record(`${seats} seats: her piles are close together (gaps of at most a tenth of a pile) and each count sits at the bottom middle of its pile`, zones.gaps.length >= 3 && zones.gaps.every((g) => g <= Math.max(4, zones.width / 10)) && Math.abs(zones.countOffMiddle) <= 2, JSON.stringify(zones));
    }
    record(`${seats} seats: each other player shows a fan of card backs for their hand (Bob holds 6)`, (await alice.eval(`document.querySelector('#opponent-list .opponent .opp-backs').children.length`)) === 6 && /Hand 6/.test(await alice.eval(`document.querySelector('#opponent-list .opponent .opp-hand-pill').textContent`)));
    if (seats === 2) {
      const facing = () => alice.eval(`getComputedStyle(document.querySelector('#opponent-list .opponent .battlefield')).rotate`);
      const areaTurn = () => alice.eval(`getComputedStyle(document.querySelector('#opponent-list .opponent')).rotate`);
      record("Bob, across from her, has his whole side turned to face her by default (2026-11-28)", (await areaTurn()) === '180deg', await areaTurn());
      await alice.eval(`(() => { const s = document.getElementById('facing-pick'); s.value = 'upright'; s.dispatchEvent(new Event('change')); })()`);
      record('...and upright when she chooses Upright in Settings (kept in her browser)', (await facing()) === 'none' && (await alice.eval(`localStorage.getItem('overloaded.facing2')`)) === 'upright', await facing());
      await alice.eval(`(() => { const s = document.getElementById('facing-pick'); s.value = 'turned-all'; s.dispatchEvent(new Event('change')); })()`);
      const whole = await alice.eval(`(() => { const a = document.querySelector('#opponent-list .opponent'); const hand = a.querySelector('.opp-hand').getBoundingClientRect(); const field = a.querySelector('.opp-field').getBoundingClientRect(); return { area: getComputedStyle(a).rotate, head: getComputedStyle(a.querySelector('.seat-head')).rotate, handAbove: hand.top + hand.height / 2 < field.top + field.height / 2 }; })()`);
      if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-seats-turned-all.png');
      record('...and with Across, whole area (Turned, with hand and piles until 2026-12-07), his whole side turns (his hand above his board) and his name stays upright (2026-11-26 feedback)', whole.area === '180deg' && whole.head === '180deg' && whole.handAbove, JSON.stringify(whole));
      // (Kevin, 2026-11-28) his piles' numbers and words read upright, the cards in them stay turned toward him; his pile row is as close to his far edge as hers is to her near edge; Alt shows his commander large
      const piles = await alice.eval(`(() => { const a = document.querySelector('#opponent-list .opponent'); const pile = a.querySelector('.opp-pile'); const zones = a.querySelector('.opp-zones').getBoundingClientRect(); const area = a.getBoundingClientRect(); const mine = document.querySelector('#seat-me .side-panels, #seat-me .pile-row, #piles-section')?.getBoundingClientRect(); const me = document.getElementById('seat-me').getBoundingClientRect(); return { count: getComputedStyle(pile, '::before').rotate, pile: getComputedStyle(pile).rotate, hisGap: Math.round(zones.top - area.top), myGap: mine ? Math.round(me.bottom - mine.bottom) : null }; })()`);
      record("...his piles' counts read upright while their cards stay turned toward him, and his pile row is as near his far edge as hers is to her near edge", piles.count === '180deg' && piles.pile === 'none' && piles.myGap !== null && Math.abs(piles.hisGap - piles.myGap) <= 6, JSON.stringify(piles));
      const cmd = await alice.eval(`(() => { const c = document.querySelector('#opponent-list .opponent .opp-command .card'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      if (cmd) { await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cmd.x, y: cmd.y }); await sleep(150); await alice.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18, modifiers: 1 }); await sleep(300); }
      const big = await alice.eval("(() => { const b = document.getElementById('card-hover'); return Boolean(b) && !b.hidden; })()");
      if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-seats-alt.png');
      await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18 }); await sleep(150);
      record("...and holding Alt over his commander shows it large", Boolean(cmd) && big, JSON.stringify({ cmd, big }));
      await alice.eval(`(() => { const s = document.getElementById('facing-pick'); s.value = 'turned'; s.dispatchEvent(new Event('change')); })()`);
      // Real mouse drags between her hand, her battlefield and her piles (Kevin, 2026-11-20: a card let go near the bottom of the battlefield went back into the hand, and a card let go on the graveyard landed on the board)
      const mouse = (type, x, y, buttons = 0) => alice.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons, clickCount: 1 });
      const drag = async (from, to) => { await mouse('mouseMoved', from.x, from.y); await sleep(60); await mouse('mousePressed', from.x, from.y, 1); for (let n = 1; n <= 12; n++) { await mouse('mouseMoved', from.x + ((to.x - from.x) * n) / 12, from.y + ((to.y - from.y) * n) / 12, 1); await sleep(16); } await mouse('mouseReleased', to.x, to.y); await sleep(700); };
      const centre = (selector) => alice.eval(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
      const handPoint = (selector) => alice.eval(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + 14) }; })()`); // (the hand rests half below the window: press on the part that shows)
      const counts = () => alice.eval(`({ hand: document.querySelectorAll('#hand > .card').length, field: document.querySelectorAll('#battlefield > .card').length, grave: Number(document.getElementById('pile-graveyard').dataset.count) })`);
      const field = await box(alice, '#battlefield');
      if (process.argv.includes('--screenshot')) { const c = await handPoint('#hand > .card:nth-child(3)'); await mouse('mouseMoved', c.x, c.y); await sleep(400); await alice.screenshot('scratch-seats-hover.png'); }
      const before = await counts();
      { const resting = await handPoint('#hand > .card'); await mouse('mouseMoved', resting.x, resting.y); await sleep(400); } // (the pointer on the resting hand raises it, as on the solo table: the card is then pressed where it has risen to)
      await drag(await handPoint('#hand > .card'), { x: field.left + Math.round(field.width * 0.3), y: field.bottom - 6 });
      const played = await counts();
      record('a hand card let go on the bottom edge of her battlefield is played there', played.hand === before.hand - 1 && played.field === before.field + 1, JSON.stringify({ before, played }));
      const placed = await alice.eval(`[...document.querySelectorAll('#battlefield > .card')].map((c) => c.dataset.uid).pop()`);
      await drag(await centre(`#battlefield > .card[data-uid="${placed}"]`), await centre('#pile-graveyard'));
      const buried = await counts();
      record('a battlefield card let go on her graveyard goes to the graveyard', buried.grave === played.grave + 1 && buried.field === played.field - 1, JSON.stringify(buried));
      await drag(await centre('#pile-graveyard'), { x: field.left + Math.round(field.width / 2), y: field.top + Math.round(field.height / 2) });
      const back = await counts();
      record('the top card of her graveyard dragged onto the battlefield comes back', back.grave === buried.grave - 1 && back.field === buried.field + 1, JSON.stringify(back));
      { // a card dragged by 5 cells right and 3 down lands 5 columns right and 3 rows down (Kevin, 2026-11-23: the drag worked in 50 rows while 32 were drawn, so drops landed too low)
        const cellOf = () => alice.eval(`(() => { const c = document.querySelector('#battlefield > .card[data-uid="${placed}"]'); return c ? { col: Number(c.style.gridColumnStart), row: Number(c.style.gridRowStart) } : null; })()`);
        const step = await alice.eval(`(() => { const b = document.getElementById('battlefield'); const r = b.getBoundingClientRect(); return { cw: r.width / Number(b.style.getPropertyValue('--cols')), ch: r.height / Number(getComputedStyle(b).getPropertyValue('--rows')) }; })()`);
        const was = await cellOf(); const from = await centre(`#battlefield > .card[data-uid="${placed}"]`);
        await drag(from, { x: Math.round(from.x + 5 * step.cw), y: Math.round(from.y + 3 * step.ch) });
        const now = await cellOf();
        record('a card dragged 5 cells right and 3 down on her battlefield lands 5 columns right and 3 rows down', Boolean(was && now) && now.col - was.col === 5 && now.row - was.row === 3, JSON.stringify({ was, now }));
      }
      const handCard = await handPoint('#hand > .card');
      await drag(await centre(`#battlefield > .card[data-uid="${placed}"]`), { x: handCard.x, y: myArea.bottom - 12 });
      const returned = await counts();
      record('a battlefield card let go on her hand goes back to her hand', returned.hand === back.hand + 1 && returned.field === back.field - 1, JSON.stringify(returned));
      // the solo table's hand tools on the table: Shift and a click picks two hand cards, a right-click on one offers the group menu, Discard sends both to the graveyard (and it is saved)
      const stripPoint = (selector) => alice.eval(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); const y = Math.round(r.top + 14); for (let x = Math.round(r.left + 4); x < r.right; x += 4) { if (document.elementFromPoint(x, y)?.closest('.card') === e) return { x, y }; } return { x: Math.round(r.left + 6), y }; })()`); // (a point on the card that is really on top: in a crowded hand the next card covers its middle, and a picked card rises over the next one; 2026-12-06 at 1549 by 943)
      const shiftClick = async (selector) => { const p = await stripPoint(selector); await mouse('mouseMoved', p.x, p.y); await sleep(250); const q = await stripPoint(selector); await alice.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: q.x, y: q.y, button: 'left', buttons: 1, clickCount: 1, modifiers: 8 }); await alice.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: q.x, y: q.y, button: 'left', buttons: 0, clickCount: 1, modifiers: 8 }); await sleep(250); };
      const pickedUids = await alice.eval(`[...document.querySelectorAll('#hand > .card')].slice(0, 2).map((c) => c.dataset.uid)`);
      await shiftClick(`#hand > .card[data-uid="${pickedUids[0]}"]`);
      await shiftClick(`#hand > .card[data-uid="${pickedUids[1]}"]`);
      const picked = await alice.eval(`document.querySelectorAll('#hand > .card.selected').length`);
      await alice.eval(`(() => { const c = document.querySelector('#hand > .card[data-uid="${pickedUids[1]}"]'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + 12 })); })()`);
      await sleep(300);
      const groupTitle = await alice.eval(`document.querySelector('.card-menu')?.querySelector('h2, h3, .card-menu-title')?.textContent ?? ''`);
      await alice.eval(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === 'Discard')?.click()`);
      await sleep(500);
      const discarded = await counts();
      const savedGrave = await waitFor(async () => { const r = await rest('GET', `tables/${code}/public/${aliceAuth.uid}/graveyard`, aliceAuth.token); return Array.isArray(r.json) && r.json.length === discarded.grave ? r.json.length : null; }, 15000, 300);
      record('Shift and a click picks two hand cards; the group menu ("2 cards") discards both, and the database has them in her graveyard', picked === 2 && /2 cards/.test(groupTitle) && discarded.grave === returned.grave + 2 && discarded.hand === returned.hand - 2 && savedGrave === discarded.grave, JSON.stringify({ picked, groupTitle, discarded, savedGrave }));
      // the shared history: Bob's page lists Alice's moves (from what changed, never naming a card she drew); needs the rules with public/{uid}/log pasted
      const bobHistory = await waitFor(async () => { const rows = await bob.eval(`[...document.querySelectorAll('#history-bar .history-row .history-text')].map((r) => r.textContent)`); return rows.some((t) => t.startsWith('Alice discarded')) ? rows : null; }, 15000, 300);
      // her own page's lines (once the news line, Kevin 2026-11-21) are in the Messages tab of the history window: the last is "Discarded 2 cards."
      await alice.eval(`(() => { if (document.getElementById('history-bar').dataset.open !== 'true') document.querySelector('#history-bar .history-head').click(); document.getElementById('history-tab-messages').click(); })()`);
      const messages = await alice.eval(`({ shown: !document.getElementById('history-messages').hidden, movesHidden: document.getElementById('history-list').hidden, lines: [...document.querySelectorAll('#history-messages .message-row')].map((r) => r.textContent) })`);
      record('her Messages tab in the history window lists her page\'s own lines, the discard last', messages.shown && messages.movesHidden && /^Discarded 2 cards/.test(messages.lines.at(-1) ?? ''), JSON.stringify({ ...messages, lines: messages.lines.slice(-3) }));
      if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-seats-messages.png');
      await alice.eval(`document.getElementById('history-tab-moves').click()`);
      record("Bob's history shows Alice's moves (\"Alice discarded ...\", \"Alice played ...\"), and her draws only as a number", Boolean(bobHistory) && bobHistory.some((t) => t.startsWith('Alice played')) && bobHistory.every((t) => !/^Alice drew [A-Z]/.test(t)), JSON.stringify(bobHistory ?? await bob.eval(`[...document.querySelectorAll('#history-bar .history-row')].map((r) => r.textContent)`)));
      // the shared stack: Alice puts a hand card on it (right-click, "Add to the stack") and it floats over Bob's table; needs the rules with tables/{code}/stack pasted
      await bob.eval(`window.__heard = []; { const real = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.__heard.push(this.src.split('/').pop()); return real.call(this).catch(() => {}); }; }`); // (the move sounds Bob's page plays, 2026-12-17)
      const stackName = await alice.eval(`(() => { const c = document.querySelector('#hand > .card'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + 12 })); return (c.getAttribute('aria-label') || '').split(/[,.]/)[0]; })()`);
      await sleep(250);
      await alice.eval(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === 'Add to the stack')?.click()`);
      const bobFloat = () => bob.eval(`({ shown: Boolean(document.querySelector('.stack-float:not([hidden])')), cards: [...document.querySelectorAll('.stack-float .sf-card:not(.leaving)')].map((c) => c.dataset.name ?? null) })`);
      const bobStack = await waitFor(async () => { const s = await bobFloat(); return s.shown && s.cards.length === 1 ? s : null; }, 15000, 300);
      record(`Alice puts ${stackName} on the stack and it floats over Bob's table`, Boolean(bobStack) && bobStack.cards[0] === stackName, JSON.stringify(bobStack ?? await bobFloat()));
      const castHeard = await waitFor(async () => { const h = await bob.eval('window.__heard'); return h.includes('tut-cast.wav') ? h : null; }, 8000, 150);
      record("Bob's page plays the cast sound for Alice's spell going on the stack (everyone's moves sound, 2026-12-17)", Boolean(castHeard), JSON.stringify(await bob.eval('window.__heard')));
      await alice.eval(`document.querySelector('.stack-float .sf-resolve')?.click()`); // (Resolve in her floating stack's bar: the stack is empty again for the checks below)
      const resolveHeard = await waitFor(async () => { const h = await bob.eval('window.__heard'); return h.includes('tut-resolve.wav') ? h : null; }, 8000, 150);
      record("...and the resolve sound when she resolves it", Boolean(resolveHeard), JSON.stringify(await bob.eval('window.__heard')));
      await alice.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(200);
      // the bar under her raised hand has the sort buttons and the hand menu arrow; the pile window has its Type and Mana value filters and the Graveyard / Exile buttons
      { const p = await handPoint('#hand > .card'); await mouse('mouseMoved', p.x, p.y); await sleep(400); }
      const tools = await alice.eval(`({ sorts: document.querySelectorAll('.hand-bar .hand-sort').length, caret: Boolean(document.getElementById('hand-caret')) })`);
      await alice.eval(`document.getElementById('hand-caret').click()`);
      await sleep(250);
      const handMenu = await alice.eval(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].map((x) => x.textContent.trim())`);
      await alice.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(200);
      record('the hand has the sort buttons and its menu (Mulligan, Discard hand and the rest)', tools.sorts >= 4 && tools.caret && handMenu.includes('Mulligan') && handMenu.some((t) => t.startsWith('Discard hand')), JSON.stringify({ tools, handMenu }));
      // (Kevin, 2026-11-28) View hand opens the hand in the pile window, and the hand keeps its cards
      await alice.eval(`document.getElementById('hand-caret').click()`); await sleep(250);
      await alice.eval(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === 'View hand')?.click()`); await sleep(500);
      const handView = await alice.eval(`({ open: !document.getElementById('viewer').hidden, inWindow: document.querySelectorAll('#viewer .card').length, inHand: document.querySelectorAll('#hand > .card').length, ends: document.querySelectorAll('#viewer .viewer-end').length })`);
      await alice.eval(`document.getElementById('viewer-close')?.click()`); await sleep(200);
      record('View hand opens her hand in the pile window, every card there and still in her hand, with no Top mark', handView.open && handView.inWindow > 0 && handView.inWindow === handView.inHand && handView.ends === 0, JSON.stringify(handView));
      await alice.eval(`document.getElementById('pile-graveyard').click()`);
      await sleep(400);
      const win = await alice.eval(`({ shown: !document.getElementById('viewer').hidden, filters: document.querySelectorAll('#viewer-filters button, #viewer-filters select, #viewer-filters details').length, tabs: !document.getElementById('viewer-tabs').hidden, cards: document.querySelectorAll('#viewer-list .card').length })`);
      record('her graveyard window has the Type and Mana value filters and the Graveyard / Exile buttons, and shows the 2 cards', win.shown && win.filters >= 2 && win.tabs && win.cards === 2, JSON.stringify(win));
      // (Kevin, 2026-11-29) a tag on the top card of her graveyard, from its menu in the window: Bob sees it on her graveyard
      await alice.eval(`(() => { const c = document.querySelector('#viewer .card'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + 20, clientY: r.y + 20 })); })()`); await sleep(250);
      await alice.eval(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === 'Add tag...')?.click()`); await sleep(300);
      await alice.eval(`(() => { const f = document.querySelector('.text-box input'); if (!f) return; f.value = 'Exiled by Banisher Priest'; f.form.requestSubmit(); })()`); await sleep(400);
      const tagSeen = await waitFor(async () => (await bob.eval(`[...document.querySelectorAll('#opponent-list .opp-pile[data-zone="graveyard"] .stack-tag')].map((t) => t.textContent).join()`)) === 'Exiled by Banisher Priest' || null, 15000, 250).catch(() => null);
      record("Alice tags the top card of her graveyard, and Bob sees the tag on her graveyard", Boolean(tagSeen), await bob.eval(`document.querySelector('#opponent-list .opp-pile[data-zone="graveyard"]')?.outerHTML.slice(0, 200) ?? 'none'`));
      // (Kevin pasted the named counters on 2026-11-29) Add counter on the live table: a Stun counter from the menu, and Bob sees it on her card
      await alice.eval(`document.getElementById('viewer-close')?.click()`); await sleep(200);
      if (!(await alice.eval("Boolean(document.querySelector('#battlefield > .card'))"))) { // (play one from her hand first)
        await alice.eval(`(() => { const c = document.querySelector('#hand > .card'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + 20, clientY: Math.min(r.y + 20, innerHeight - 20) })); })()`); await sleep(250);
        await alice.eval(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === 'Play')?.click()`); await sleep(800);
      }
      const stunned = await alice.eval(`(() => { const c = document.querySelector('#battlefield > .card'); if (!c) return null; const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + 10, clientY: r.y + 10 })); return c.dataset.uid; })()`); await sleep(250);
      await alice.eval(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim().startsWith('Add counter'))?.click()`); await sleep(250);
      await alice.eval(`[...document.querySelectorAll('.card-menu-sub [role="menuitem"]')].find((x) => x.textContent.trim() === 'Stun')?.click()`); await sleep(400);
      const stunSeen = stunned && await waitFor(async () => (await bob.eval(`Boolean(document.querySelector('#opponent-list .card[data-uid="${stunned}"] .chip-stun'))`)) || null, 15000, 250).catch(() => null);
      record('Alice puts a Stun counter on her card from Add counter, and Bob sees it', Boolean(stunSeen), JSON.stringify({ stunned, status: await alice.eval("document.getElementById('status')?.textContent ?? ''") }));
      await alice.eval(`document.getElementById('pile-graveyard').click()`); await sleep(300); // (the window was open here before: the next lines close it)
      await alice.eval(`document.getElementById('viewer-close').click()`);
      await sleep(200);
      // the counters panel under her life: commander damage from each commander at the table (hers and Bob's), then her counters
      await alice.eval(`document.getElementById('life-counters').click()`);
      await sleep(300);
      const panel = await alice.eval(`(() => { const p = document.querySelector('.counter-panel'); return p ? { titles: [...p.querySelectorAll('.cp-title')].map((t) => t.textContent), rows: [...p.querySelectorAll('.cp-row')].map((r) => r.querySelector('.cp-label').textContent + '|' + (r.querySelector('.cp-detail')?.textContent ?? '') + '|' + r.querySelector('.cp-count').textContent) } : null; })()`);
      record('the arrow under her life opens the counters: commander damage from Bob\'s Ezuri only (not her own Krenko), then every counter and the marks (log entry 423)', Boolean(panel) && panel.titles.join() === 'Commander damage,Counters,Marks' && panel.rows.some((r) => r.startsWith('The Ring tempts you')) && !panel.rows.some((r) => r.startsWith('Alice')) && panel.rows.some((r) => r.startsWith('Bob|Ezuri, Renegade Leader|0')) && panel.rows.some((r) => r.startsWith('Poison')), JSON.stringify(panel));
      await alice.eval(`[...document.querySelectorAll('.counter-panel .cp-row')].find((r) => r.querySelector('.cp-label').textContent === 'Bob').querySelector('.cp-count').click()`);
      await sleep(300);
      const after = await alice.eval(`[...document.querySelectorAll('.counter-panel .cp-row')].find((r) => r.querySelector('.cp-label').textContent === 'Bob').querySelector('.cp-count').textContent`);
      record('...and a click on Bob\'s line records 1 commander damage from Ezuri, the panel staying open', after === '1' && (await alice.eval(`Boolean(document.querySelector('.counter-panel'))`)), after);
      await alice.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await alice.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await sleep(200);
      // Bob's piles: his library cannot be opened; his exile opens in the pile window to look at
      await alice.eval(`document.querySelector('#opponent-list .opp-pile[data-zone="exile"]').click()`);
      await sleep(300);
      const opened = await alice.eval(`({ shown: !document.getElementById('viewer').hidden, title: document.getElementById('viewer-title').textContent, library: document.querySelector('#opponent-list .opp-pile[data-zone="library"]').disabled })`);
      record("Bob's exile opens in the pile window", opened.shown && /^Exile of Bob/.test(opened.title), JSON.stringify(opened)); // (his library is no longer disabled: since entry 351 a click asks Bob to show it)
      await alice.eval(`document.getElementById('viewer-close').click()`);
      { // a whole pile held down and let go on her graveyard: every card of it goes there (Kevin, 2026-11-24: only the top card went)
        const pair = await alice.eval(`(() => { const names = [...document.querySelectorAll('#hand > .card')].map((c) => [c.dataset.uid, (c.getAttribute('aria-label') || '').split(',')[0]]); for (const [u, n] of names) { const other = names.find(([u2, n2]) => u2 !== u && n2 === n); if (other) return [u, other[0]]; } return null; })()`);
        const spot = { x: field.left + Math.round(field.width * 0.7), y: field.top + Math.round(field.height * 0.35) };
        for (const each of pair ?? []) { const p = await handPoint('#hand > .card'); await mouse('mouseMoved', p.x, p.y); await sleep(400); await drag(await handPoint(`#hand > .card[data-uid="${each}"]`), spot); await sleep(300); }
        const before = await counts();
        const size = await alice.eval(`Number(document.querySelector('#battlefield > .card[data-uid="${pair?.[1]}"]')?.dataset.stackSize ?? 0)`);
        const top = await centre(`#battlefield > .card[data-uid="${pair?.[1]}"]`); const grave = await centre('#pile-graveyard');
        await mouse('mouseMoved', top.x, top.y); await sleep(60); await mouse('mousePressed', top.x, top.y, 1); await sleep(450); // (held past the ring, STACK_HOLD_MS: the whole pile)
        for (let n = 1; n <= 12; n++) { await mouse('mouseMoved', top.x + ((grave.x - top.x) * n) / 12, top.y + ((grave.y - top.y) * n) / 12, 1); await sleep(16); }
        await mouse('mouseReleased', grave.x, grave.y); await sleep(500);
        const after = await counts();
        record('a pile of two held down and let go on her graveyard sends both cards there', Boolean(pair) && size === 2 && after.grave === before.grave + 2 && after.field === before.field - 2, JSON.stringify({ pair, size, before, after }));
      }
      { // the step of the turn and Undo (the redesign, step 4): needs the rules with public/{uid}/phase pasted for the step; Undo needs no rules change
        await alice.eval(`document.querySelector('#phase-strip .phase-step[data-step="4"]').click()`);
        const bobStep = await waitFor(async () => (await bob.eval(`document.querySelector('#phase-strip .phase-step.current')?.textContent ?? ''`)) === 'Combat' || null, 15000, 250).catch(() => false);
        record("Alice sets Combat in the top bar; Bob's top bar shows Combat and he cannot change it", Boolean(bobStep) && (await bob.eval(`document.querySelector('#phase-strip .phase-step').disabled`)), await bob.eval(`document.querySelector('#phase-strip .phase-step.current')?.textContent ?? ''`));
        const bobHand = () => bob.eval(`document.querySelector('#opponent-list .opponent .opp-hand-pill').textContent`);
        const before = await alice.eval(`document.querySelectorAll('#hand > .card').length`);
        await alice.eval(`document.getElementById('draw').click()`);
        await waitFor(async () => (await bobHand()) === `Hand ${before + 1}` || null, 15000, 250).catch(() => null);
        await alice.eval(`document.getElementById('undo').click()`);
        const back = await waitFor(async () => (await bobHand()) === `Hand ${before}` || null, 15000, 250).catch(() => false);
        record("Alice draws, then Undo puts the card back: her hand and Bob's view of it are as before", Boolean(back) && (await alice.eval(`document.querySelectorAll('#hand > .card').length`)) === before && /^Undid/.test(await alice.eval(`document.getElementById('status').textContent`)), JSON.stringify({ before, bob: await bobHand() }));
      }
      // (Kevin, 2026-11-29) with the control bar floating in the bottom left corner and a big hand, nothing covers the start of "Hand: N" under the hand
      await alice.eval(`localStorage.setItem('overloaded.toolDocks', JSON.stringify({ grid: { rail: ['players', 'history', 'stack'], float: ['bar'] } })); localStorage.setItem('overloaded.seatsConsole', JSON.stringify({ dock: 'left', fx: 0, fy: 1 }))`);
      await alice.goto(await alice.eval('location.href')); await waitFor(async () => (await alice.eval("document.querySelectorAll('#hand > .card').length")) > 0 || null, 20000, 250); await sleep(800);
      for (let n = 0; n < 80; n += 1) { await alice.eval("document.getElementById('draw').click()"); await sleep(40); }
      await sleep(1200);
      const handTop = await alice.eval("(() => { const r = document.getElementById('hand-section').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.bottom - 40 }; })()");
      await alice.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: handTop.x, y: handTop.y }); await sleep(700);
      const label = await alice.eval("(() => { const sec = document.getElementById('hand-section').getBoundingClientRect(); window.__sec = [Math.round(sec.left), Math.round(sec.right)]; const c = document.querySelector('.hand-bar .hand-count') ?? document.querySelector('.hand-bar'); if (!c || c.closest('[hidden]')) return null; const r = c.getBoundingClientRect(); const top = document.elementFromPoint(r.left + 3, r.top + r.height / 2); const p = document.querySelector('.actions-panel').getBoundingClientRect(); return { text: c.textContent, clear: Boolean(top && top.closest('.hand-bar')), under: top ? String(top.className).slice(0, 40) : null, floating: !document.querySelector('.actions-panel').classList.contains('tool-docked'), panel: [Math.round(p.left), Math.round(p.right), Math.round(p.top), Math.round(p.bottom)], at: [Math.round(r.left), Math.round(r.top)] }; })()");
      if (process.argv.includes('--screenshot')) await alice.screenshot('scratch-seats-handbar.png');
      record('with her control bar floating in the bottom left corner and a big hand, the start of "Hand: N" is not covered', Boolean(label) && label.floating && label.clear, JSON.stringify(label));
      await alice.eval("localStorage.removeItem('overloaded.toolDocks'); localStorage.removeItem('overloaded.seatsConsole')");
      await alice.goto(await alice.eval('location.href')); await waitFor(async () => (await alice.eval("document.querySelectorAll('#hand > .card').length")) > 0 || null, 20000, 250); await sleep(600);
    }
    record(`${seats} seats: no page errors`, ![alice, bob].some((b) => b.logs.some((l) => /^exception:/.test(l))), [alice, bob].flatMap((b) => b.logs).filter((l) => /^exception:/.test(l)).join(' | ').slice(0, 300));
    newAccounts += [alice, bob].reduce((n, page) => n + page.events.filter((e) => e.method === 'Network.requestWillBeSent' && /accounts:signUp/.test(e.params?.request?.url ?? '')).length, 0); // (every new anonymous account, the bots' included)
    if (!KEEP) accounts.push(...(await accountsOf(alice)), ...(await accountsOf(bob))); // (kept accounts are reused next time, not deleted)
    await closeAllBrowsers();
  }
} catch (error) {
  record('the check script itself ran without an error', false, error.message); exitCode = 1;
} finally {
  for (const { code, alice } of made) {
    try { await rest('DELETE', `tables/${code}`, alice.token); await rest('DELETE', `hosts/${alice.uid}`, alice.token); } catch {}
  }
  for (const account of accounts) if (account?.token) await deleteAccount(account.token);
  await closeAllBrowsers().catch(() => {});
  if (server) await server.close();
}
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed.`);
if (failed.length) { console.log('FAILED:', failed.map((r) => r.name).join('; ')); exitCode = 1; }
console.log(`New Firebase accounts made this run: ${newAccounts}${KEEP ? ' (kept profiles: 0 once they exist)' : ' (--fresh)'}`);
process.exit(exitCode);
