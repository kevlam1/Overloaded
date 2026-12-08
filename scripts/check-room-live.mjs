// A table's own screen (/lobby/CODE), with real browsers against the REAL project (about 1 minute).
// Alice makes a table. Bob (no saved name) opens its link and sees a one-button join with no code box; Carol (a saved name) opens
// the link and is joined with no click at all; a link to a table that does not exist opens the closed-table window; the start page of someone at a table
// offers a link back to it; the deck page's "Back to the lobby" returns to the table, not the start page; Leave frees the seat.
// Run: node --env-file=.env scripts/check-room-live.mjs
// Exit 0 all passed, 1 a check failed. Makes one throwaway table and deletes it; kept accounts (scratch-profiles, reused every run; --fresh makes new ones and deletes them).
import { LIVE_PORT } from './lib/live-port.mjs';
import { createServer } from 'vite';
import { openBrowser, openLiveBrowser, FRESH_ACCOUNTS, accountsLine, closeAllBrowsers, waitFor, authOf, sleep, text, tableShown, setValue, click, players } from './lib/browser.mjs';

const DB = (process.env.FIREBASE_DATABASE_URL ?? '').replace(/\/$/, '');
const API_KEY = process.env.FIREBASE_API_KEY ?? '';
if (!DB || !API_KEY) { console.log('The Firebase settings are not in the environment. Run: node --env-file=.env scripts/check-room-live.mjs'); process.exit(1); }
const PORT = LIVE_PORT; // (scripts/lib/live-port.mjs: the local port the web API key allows for these checks)
const ORIGIN = `http://127.0.0.1:${PORT}`;
const START = `${ORIGIN}/pages/lobby/index.html`;
const rest = async (method, path, token) => {
  const response = await fetch(`${DB}/${path}.json?auth=${encodeURIComponent(token)}`, { method });
  let json = null; try { json = await response.json(); } catch {}
  return { status: response.status, json };
};
const deleteAccount = (token) => fetch(`https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${API_KEY}`, { method: 'POST', headers: { 'content-type': 'application/json', Referer: 'https://overloaded-spell.vercel.app/' }, body: JSON.stringify({ idToken: token }) }).catch(() => {});

const results = [];
const record = (name, pass, detail = '') => { results.push({ name, pass }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`); };
const shown = (browser, id) => browser.eval(`(() => { const e = document.getElementById(${JSON.stringify(id)}); return Boolean(e) && !e.hidden && !e.closest('[hidden]'); })()`);
const pathOf = (browser) => browser.eval('location.pathname');
const members = async (code, token) => (await rest('GET', `tables/${code}/members`, token)).json ?? {};

let server = null; let exitCode = 0;
const cleanup = { alice: null, bob: null, carol: null, dave: null, code: null, code2: null };
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const alice = await openLiveBrowser('room-alice');
  const bob = await openLiveBrowser('room-bob');
  const carol = await openLiveBrowser('room-carol');
  const dave = await openLiveBrowser('room-dave');

  await alice.goto(START);
  await setValue(alice, 'name', 'Alice');
  await click(alice, 'create');
  await waitFor(async () => (await tableShown(alice)) || null, 20000);
  cleanup.alice = await authOf(alice);
  const code = (await text(alice, 'code')).trim();
  cleanup.code = code;
  record('Alice makes a table and is on its own screen, /lobby/CODE', /^[A-HJ-NP-Z2-9]{6}$/.test(code) && (await pathOf(alice)) === `/lobby/${code}`, `${code} ${await pathOf(alice)}`);
  record("...which shows only the table: no 'make a table', no code box, no name box", (await shown(alice, 'table')) && !(await shown(alice, 'make-section')) && !(await shown(alice, 'join-section')) && !(await shown(alice, 'who')));

  // Bob follows the link with no name saved: a join screen with one button, and nothing joined yet.
  await bob.goto(`${ORIGIN}/lobby/${code}`);
  const joinScreen = await waitFor(async () => (await shown(bob, 'room-join')) && /Type your name/.test(await text(bob, 'status')) ? true : null, 20000, 200);
  record("Bob opens the link with no saved name: he sees 'Join table CODE', his name box and one button", Boolean(joinScreen) && (await text(bob, 'room-join-code')) === code && (await shown(bob, 'who')) && (await text(bob, 'room-join-button')) === 'Join this table');
  record("...and no code to type: there is no 'Join a table' box, no 'make a table', and the table itself is not shown yet", !(await shown(bob, 'join-section')) && !(await shown(bob, 'make-section')) && !(await shown(bob, 'table')));
  await sleep(1500);
  record('...and he is not at the table until he presses the button (a link alone, with no name, joins nobody)', Object.keys(await members(code, cleanup.alice.token)).length === 1);
  await setValue(bob, 'name', 'Bob');
  await click(bob, 'room-join-button');
  await waitFor(async () => (await tableShown(bob)) || null, 20000);
  cleanup.bob = await authOf(bob);
  record("one press of the button and Bob is at the table, in seat 2, on the same address (no extra step, no reload)", Boolean(await waitFor(async () => ((await bob.eval(`document.querySelector('#players .seat.mine')?.dataset.seat`)) === '2' ? true : null), 15000, 200)) && (await pathOf(bob)) === `/lobby/${code}`);
  record("Alice's page lists Bob", Boolean(await waitFor(async () => (await players(alice)).some((t) => t.includes('Bob')) || null, 20000, 200)));

  // Bob has no deck. He imports one inside the lobby, without going to /deck, and brings it to the table.
  const askedForList = () => bob.events.some((e) => e.method === 'Network.requestWillBeSent' && /cards.json/.test(e.params.request.url));
  record('the card list (1.3 MB) has not been fetched yet: the importer is only loaded when it is opened', !askedForList());
  await waitFor(async () => ((await shown(bob, 'deck-tiles-import')) ? true : null), 15000, 200);
  record('Bob has no deck for this format, so his deck area offers an Import a deck card (a button in the lobby, not a link to another page)', (await shown(bob, 'deck-tiles-import')) && (await bob.eval(`document.querySelectorAll('#deck-tiles a').length`)) === 0 && !(await shown(bob, 'import-overlay')));
  await click(bob, 'deck-tiles-import');
  const importerReady = await waitFor(async () => (await shown(bob, 'deck-importer')) && (await bob.eval(`document.getElementById('check')?.disabled === false`)) ? true : null, 30000, 250);
  record('the Import a deck card opens the importer in a window inside the lobby, on its box to paste into, and loads the card list then', Boolean(importerReady) && askedForList() && (await pathOf(bob)) === `/lobby/${code}`);
  await setValue(bob, 'deck-text', 'Commander\n1 Krenko, Mob Boss\n\n1 Sol Ring\n1 Mountain');
  await click(bob, 'check');
  const checked = await waitFor(async () => (await shown(bob, 'preview')) ? true : null, 20000, 250);
  record('pasting a list and pressing Check shows the checked deck in the lobby, with Commander picked as the format', Boolean(checked) && (await bob.eval(`document.getElementById('deck-format').value`)) === 'commander' && /Krenko/.test(await bob.eval(`document.querySelector('#sections [data-group="commander"] .name').textContent`)));
  if (process.argv.includes('--screenshot')) { await bob.eval(`document.getElementById('deck-importer').scrollIntoView()`); await sleep(500); await bob.screenshot('scratch-room-importer.png'); }
  await bob.eval(`(() => { const f = document.getElementById('deck-name'); f.value = 'Bob goblins'; f.dispatchEvent(new Event('input')); f.dispatchEvent(new Event('change')); })()`);
  const savedMessage = await waitFor(async () => ((await text(bob, 'save-state')) === 'Saved' && /Bob goblins/.test(await bob.eval(`localStorage.getItem('overloaded.decks')`)) ? true : null), 15000, 250);
  record('the deck saves itself in this browser (there is no Save button), says Saved in the importer, and leaves the lobby status line alone', Boolean(savedMessage) && !/Bob goblins/.test(await text(bob, 'status')));
  const listed = await waitFor(async () => { const o = await bob.eval(`Array.from(document.getElementById('deck-pick').options).map((x) => x.textContent)`); return o.some((t) => /^Bob goblins \(Krenko, Mob Boss/.test(t)) ? o : null; }, 15000, 250);
  record("the lobby's deck picker lists the new deck straight away, with its commander (no reload, no going back)", Boolean(listed), JSON.stringify(listed));
  await click(bob, 'import-close');
  const broughtId = await waitFor(async () => { const v = await bob.eval(`document.getElementById('deck-pick').value`); return v || null; }, 15000, 250);
  record('Done closes the window and the deck just imported is the one Bob brings, with no extra choosing', Boolean(broughtId) && !(await shown(bob, 'import-overlay')) && (await bob.eval(`document.querySelector('#deck-tiles .deck-choice.chosen')?.dataset.id`)) === broughtId);
  record("and Alice's page shows Bob's commander", Boolean(await waitFor(async () => (await players(alice)).some((t) => t.includes('Bob') && t.includes('Krenko')) || null, 20000, 250)));

  // The deck search box, your own name, and the host's format switch.
  if (process.argv.includes('--screenshot')) { await sleep(2500); await alice.screenshot('scratch-room-alice.png'); await bob.screenshot('scratch-room-bob.png'); }
  await setValue(bob, 'deck-search', 'zzz');
  record('the deck search box hides decks that do not match and says so', (await bob.eval(`document.querySelectorAll('#deck-tiles .deck-choice').length`)) === 0 && /No deck matches/.test(await text(bob, 'deck-tiles')));
  await setValue(bob, 'deck-search', 'krenko');
  record('...and finds a deck by its commander', (await bob.eval(`document.querySelectorAll('#deck-tiles .deck-choice').length`)) === 1);
  await setValue(bob, 'deck-search', '');
  await bob.eval(`document.querySelector('#players .seat.mine .seat-edit').click()`);
  await bob.eval(`(() => { const i = document.querySelector('.seat-name-input'); i.value = 'Bobby'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await bob.eval(`document.querySelector('.seat-save').click()`);
  record("Bob changes his name with the pencil, and Alice's page shows the new name", Boolean(await waitFor(async () => (await players(alice)).some((t) => t.includes('Bobby')) || null, 20000, 250)) && (await members(code, cleanup.alice.token))[cleanup.bob.uid]?.name === 'Bobby');
  record('...and the name box is closed again, with his deck still on his seat', (await bob.eval(`Boolean(document.querySelector('.seat-name-input'))`)) === false && (await players(alice)).some((t) => t.includes('Bobby') && t.includes('Krenko')));
  // The bracket limit (2026-11-20): the host sets it; a deck above it is only WARNED about next to the name, and nobody is stopped from readying up.
  const limitButtons = (page) => page.eval(`[...document.querySelectorAll('#limit-switch button')].map((b) => b.dataset.limit + ':' + b.getAttribute('aria-pressed') + ':' + b.disabled).join()`);
  const bobBracket = (await members(code, cleanup.alice.token))[cleanup.bob.uid]?.bracket;
  record('the host can use the bracket limit (Any is on); a guest sees it with the other choices off', (await limitButtons(alice)) === 'any:true:false,1:false:false,2:false:false,3:false:false,4:false:false,5:false:false' && (await limitButtons(bob)) === 'any:true:false,1:false:true,2:false:true,3:false:true,4:false:true,5:false:true', `${await limitButtons(alice)} | ${await limitButtons(bob)}`);
  const warnOn = (page) => page.eval(`[...document.querySelectorAll('#players .seat')].filter((li) => li.querySelector('.seat-warn')).map((li) => li.textContent.includes('Bobby') ? 'Bobby' : 'other').join()`);
  record('with no limit nobody has a warning', (await warnOn(alice)) === '' && (await warnOn(bob)) === '');
  await alice.eval(`document.querySelector('#limit-switch button[data-limit="1"]').click()`);
  record("with the limit at 1, Bob's deck (bracket " + bobBracket + ") shows an Over limit warning next to his name, on both pages", Number(bobBracket) >= 2 && Boolean(await waitFor(async () => ((await warnOn(alice)) === 'Bobby' && (await warnOn(bob)) === 'Bobby') ? true : null, 20000, 250)), `${await warnOn(alice)} | ${await warnOn(bob)}`);
  record('the limit is stored on the table', (await rest('GET', `tables/${code}/meta/bracketLimit`, cleanup.alice.token)).json === 1);
  await click(bob, 'ready');
  record('the warning does not stop him readying up: he is Ready with the warning still on', Boolean(await waitFor(async () => (await players(alice)).some((t) => t.includes('Bobby') && t.includes('Ready')) || null, 20000, 250)) && (await warnOn(alice)) === 'Bobby');
  await click(bob, 'ready');
  await alice.eval(`document.querySelector('#limit-switch button[data-limit="any"]').click()`);
  record('back to Any: the warning goes, and the limit is removed from the table', Boolean(await waitFor(async () => ((await warnOn(alice)) === '' && (await warnOn(bob)) === '') ? true : null, 20000, 250)) && (await rest('GET', `tables/${code}/meta/bracketLimit`, cleanup.alice.token)).json === null);
  const formatButtons = (page) => page.eval(`[...document.querySelectorAll('#format-switch button')].map((b) => b.dataset.format + ':' + b.getAttribute('aria-pressed') + ':' + b.disabled).join()`);
  record('the host can use the format switch; a guest sees it with the other choice off', (await formatButtons(alice)) === 'commander:true:false,standard:false:false' && (await formatButtons(bob)) === 'commander:true:false,standard:false:true', `${await formatButtons(alice)} | ${await formatButtons(bob)}`);
  await alice.eval(`document.querySelector('#format-switch button[data-format="standard"]').click()`);
  record("Alice switches the table to Standard: both pages say so, and Bob's Commander deck is taken off his seat", Boolean(await waitFor(async () => ((await text(alice, 'table-format')) === 'Standard' && (await text(bob, 'table-format')) === 'Standard' && !(await players(alice)).some((t) => t.includes('Bobby') && t.includes('Krenko'))) ? true : null, 20000, 250))
    && (await members(code, cleanup.alice.token))[cleanup.bob.uid]?.commander === undefined && /no saved Standard deck/.test(await text(bob, 'deck-note')));
  await alice.eval(`document.querySelector('#format-switch button[data-format="commander"]').click()`);
  record('and back to Commander: Bob has his deck to choose again, none chosen', Boolean(await waitFor(async () => ((await text(bob, 'table-format')) === 'Commander' && (await bob.eval(`document.querySelectorAll('#deck-tiles .deck-choice').length`)) === 1) ? true : null, 20000, 250)) && (await bob.eval(`document.querySelector('#deck-tiles .deck-choice.chosen')`)) === null);
  record('a new table starts in the Shared view, the first of Shared, Sidebar and Grid (2026-12-03)', JSON.stringify(await bob.eval(`[...document.querySelectorAll('#view-switch button')].map((b) => b.dataset.view + (b.getAttribute('aria-pressed') === 'true' ? '*' : ''))`)) === JSON.stringify(['shared*', 'sidebar', 'grid']), JSON.stringify(await bob.eval(`[...document.querySelectorAll('#view-switch button')].map((b) => b.dataset.view + (b.getAttribute('aria-pressed') === 'true' ? '*' : ''))`)));

  // The Preconstructed tab (Kevin, 2026-12-01): every Commander precon, from /precons/commander.json
  await click(bob, 'tab-precons');
  const preconCount = await waitFor(async () => { const n = await bob.eval(`document.querySelectorAll('#precon-tiles .deck-choice').length`); return n >= 180 ? n : null; }, 20000, 250).catch(() => 0);
  record('the Preconstructed tab lists the Commander precons as deck cards', preconCount >= 180 && !(await shown(bob, 'deck-tiles')), String(preconCount));
  await setValue(bob, 'deck-search', 'virtue valor');
  await bob.eval(`document.getElementById('deck-search').dispatchEvent(new Event('input'))`);
  record('...its search finds one by name', (await bob.eval(`[...document.querySelectorAll('#precon-tiles .deck-choice')].map((t) => t.querySelector('.saved-name').textContent).join()`)) === 'Virtue and Valor');
  // (2026-12-02) the arrows button lays the deck list over most of the window, and Escape puts it back
  await bob.eval(`document.getElementById('deck-expand').click()`); await sleep(400);
  const large = await bob.eval(`(() => { const r = document.querySelector('.room-deck').getBoundingClientRect(); return r.width > innerWidth * 0.8 && r.height > innerHeight * 0.8; })()`);
  if (process.argv.includes('--screenshot')) await bob.screenshot('scratch-room-deck-large.png');
  await bob.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await bob.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(300);
  record('the arrows button enlarges the deck list over the window, and Escape makes it small again', large && !(await bob.eval(`document.querySelector('.room-deck').classList.contains('expanded')`)));
  if (process.argv.includes('--screenshot')) { await setValue(bob, 'deck-search', ''); await bob.eval(`document.getElementById('deck-search').dispatchEvent(new Event('input'))`); await sleep(2500); await bob.eval("document.getElementById('precon-tiles').scrollTop = 120"); await sleep(300); await bob.screenshot('scratch-room-precons.png'); await bob.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 946, deviceScaleFactor: 1, mobile: false }); await sleep(800); await bob.screenshot('scratch-room-precons-wide.png'); await bob.send('Emulation.clearDeviceMetricsOverride'); await setValue(bob, 'deck-search', 'virtue valor'); await bob.eval(`document.getElementById('deck-search').dispatchEvent(new Event('input'))`); }
  await bob.eval(`document.querySelector('#precon-tiles .precon-wrap .deck-tool-view').click()`);
  const opened = await waitFor(async () => ((await shown(bob, 'import-add')) && (await text(bob, 'import-close')) === 'Use Deck' && (await bob.eval(`document.getElementById('deck-app').dataset.screen`)) === 'deck' ? true : null), 20000, 250).catch(() => false);
  record('View on a precon opens its list with Add to Decks and Use Deck, and does not save it', Boolean(opened) && !/Virtue and Valor/.test(await bob.eval(`localStorage.getItem('overloaded.decks') ?? ''`)));
  // (2026-12-03) All decks in the window, or a click outside it, goes back to the lobby's precons; nothing is used
  await bob.eval(`document.getElementById('back-to-decks').click()`); await sleep(500);
  record('All decks in the window goes back to the precons, with nothing used', !(await shown(bob, 'import-overlay')) && (await shown(bob, 'precon-tiles')) && !(await bob.eval(`document.body.textContent.includes('Paste a decklist first')`)));
  await bob.eval(`document.querySelector('#precon-tiles .deck-choice').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))`); await waitFor(async () => ((await shown(bob, 'import-add')) && (await bob.eval(`document.getElementById('deck-app').dataset.screen`)) === 'deck' ? true : null), 20000, 250).catch(() => false);
  record('a right click on a precon opens its list too', await shown(bob, 'import-add'));
  await bob.eval(`document.getElementById('import-overlay').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))`); await sleep(500);
  record('a click outside the window closes it the same way', !(await shown(bob, 'import-overlay')) && (await shown(bob, 'precon-tiles')) && !(await bob.eval(`document.body.textContent.includes('Paste a decklist first')`)));
  // ...and an enlarged list stays enlarged, scrolled where it was
  await setValue(bob, 'deck-search', ''); await bob.eval(`document.getElementById('deck-search').dispatchEvent(new Event('input'))`); await sleep(1500);
  await bob.eval(`document.querySelector('.room-deck.expanded') || document.getElementById('deck-expand').click()`); await waitFor(async () => (await bob.eval(`Boolean(document.querySelector('.room-deck.expanded'))`)) || null, 5000, 100).catch(() => null); await sleep(500); // (only if it is not enlarged already: a second press makes it small)
  await waitFor(async () => { await bob.eval(`document.getElementById('precon-tiles').scrollTop = 400`); await sleep(300); return (await bob.eval(`document.getElementById('precon-tiles').scrollTop`)) > 0 || null; }, 8000, 100).catch(() => null); // (the list can be drawn again just after the search is cleared, which puts it back at the top)
  const scrolledTo = await bob.eval(`document.getElementById('precon-tiles').scrollTop`);
  await bob.eval(`(() => { const list = document.getElementById('precon-tiles').getBoundingClientRect(); [...document.querySelectorAll('#precon-tiles .deck-choice')].find((t) => { const r = t.getBoundingClientRect(); return r.top >= list.top && r.bottom <= list.bottom; }).closest('.precon-wrap').querySelector('.deck-tool-view').click(); })()`);
  await waitFor(async () => ((await shown(bob, 'import-add')) && (await bob.eval(`document.getElementById('deck-app').dataset.screen`)) === 'deck' ? true : null), 20000, 250).catch(() => false);
  const onTop = await bob.eval(`(() => { const r = document.querySelector('.import-panel').getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + 30); return Boolean(hit?.closest('.import-panel')); })()`);
  record('opened from the enlarged list, the import window is on top of it (it opened behind it once, and the page froze)', onTop);
  await bob.eval(`document.getElementById('back-to-decks').click()`); await sleep(600);
  const kept = await bob.eval(`({ large: document.querySelector('.room-deck').classList.contains('expanded'), top: document.getElementById('precon-tiles').scrollTop })`);
  record('with the list enlarged, All decks comes back to it enlarged and scrolled where it was', scrolledTo > 0 && kept.large && Math.abs(kept.top - scrolledTo) < 5 && !(await shown(bob, 'import-overlay')), JSON.stringify({ scrolledTo, kept }));
  await bob.eval(`document.getElementById('deck-expand').click()`); await sleep(500);
  await setValue(bob, 'deck-search', 'virtue valor'); await bob.eval(`document.getElementById('deck-search').dispatchEvent(new Event('input'))`); await sleep(1500);
  await bob.eval(`document.querySelector('#precon-tiles .deck-choice').click()`);
  record("a left click only picks it (Kevin, 2026-12-03): no window, it is brought without saving it: Alice's page shows its commander, and it is marked on the Preconstructed tab", Boolean(await waitFor(async () => (await players(alice)).some((t) => t.includes('Bob') && t.includes('Ellivere')) || null, 20000, 250)) && !(await shown(bob, 'import-overlay')) && !/Virtue and Valor/.test(await bob.eval(`localStorage.getItem('overloaded.decks') ?? ''`)) && /Virtue and Valor/.test(await bob.eval(`document.querySelector('#precon-tiles .deck-choice.chosen')?.textContent ?? ''`)));
  await setValue(bob, 'deck-search', 'federation fleet');
  await bob.eval(`document.getElementById('deck-search').dispatchEvent(new Event('input'))`);
  const fleet = await waitFor(async () => { const r = await bob.eval(`({ cards: document.querySelectorAll('#precon-tiles .deck-choice').length, stars: [...document.querySelectorAll('#precon-tiles .precon-collector')].map((s) => s.title) })`); return r.cards ? r : null; }, 20000, 250).catch(() => null);
  record("a deck with a Collector's Edition is one card, with a star saying Use Collector's Edition", JSON.stringify(fleet) === JSON.stringify({ cards: 1, stars: ["Use Collector's Edition"] }), JSON.stringify(fleet));
  if (process.argv.includes('--screenshot')) { await bob.eval("document.querySelector('#precon-tiles').scrollIntoView({ block: 'start' })"); await sleep(1500); await bob.screenshot('scratch-room-collector.png'); }
  if (process.argv.includes('--screenshot')) { // (the tile buttons on hover: View left of the star; Edit and the trash can at the top right)
    { const r = JSON.parse(await bob.eval(`JSON.stringify((() => { const el = document.querySelector("#precon-tiles .precon-wrap:has(.precon-collector)"); el?.scrollIntoView({ block: 'center' }); const b = el?.getBoundingClientRect(); return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null; })())`)); if (r) { await bob.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y }); await sleep(600); await bob.screenshot('scratch-room-precon-hover.png'); } }
    await bob.eval(`document.getElementById('tab-mine').click()`); await sleep(800);
    { const r = JSON.parse(await bob.eval(`JSON.stringify((() => { const el = document.querySelector("#deck-tiles .deck-choice-wrap"); el?.scrollIntoView({ block: 'center' }); const b = el?.getBoundingClientRect(); return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null; })())`)); if (r) { await bob.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y }); await sleep(600); await bob.screenshot('scratch-room-deck-hover.png'); } }
    await bob.eval(`document.getElementById('tab-precons').click()`); await sleep(800);
  }
  await bob.eval(`document.querySelector('#precon-tiles .precon-collector').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))`);
  await waitFor(async () => ((await shown(bob, 'import-add')) && (await bob.eval(`document.getElementById('deck-app').dataset.screen`)) === 'deck' ? true : null), 20000, 250).catch(() => false);
  if (process.argv.includes('--screenshot')) { await sleep(800); await bob.screenshot('scratch-room-precon-open.png'); }
  await click(bob, 'import-add');
  const ceSaved = await waitFor(async () => (/Federation Fleet Collector's Edition/.test(await bob.eval(`localStorage.getItem('overloaded.decks') ?? ''`)) ? true : null), 20000, 250).catch(() => false);
  record("a right click on the star opens the Collector's Edition, and Add to Decks saves it (the button becomes Done)", Boolean(ceSaved) && !(await shown(bob, 'import-add')) && (await text(bob, 'import-close')) === 'Done');
  await click(bob, 'import-close');
  record('...and Done brings it, chosen in My decks', Boolean(await waitFor(async () => (/Federation Fleet/.test(await bob.eval(`document.querySelector('#deck-tiles .deck-choice.chosen')?.textContent ?? ''`)) ? true : null), 20000, 250).catch(() => false)));

  record('pressing the button again closes the importer panel', !(await shown(bob, 'deck-importer')));

  // Carol has a saved name: opening the link is enough.
  await carol.goto(START);
  await carol.eval(`localStorage.setItem('overloaded.name', 'Carol')`);
  await carol.goto(`${ORIGIN}/lobby/${code}`);
  const carolIn = await waitFor(async () => (await tableShown(carol)) || null, 25000, 200);
  cleanup.carol = await authOf(carol);
  await waitFor(async () => (await carol.eval(`document.querySelector('#players .seat.mine')?.dataset.seat ?? null`)) || null, 15000, 200).catch(() => null); // (the seats are drawn when the table's members arrive, a moment after the table shows)
  record('Carol opens the link with a name saved in her browser: she is joined with no click at all, in seat 3', Boolean(carolIn) && (await carol.eval(`document.querySelector('#players .seat.mine')?.dataset.seat`)) === '3', String((await carol.eval(`document.querySelector('#players .seat.mine')?.dataset.seat`))));
  record("...and Alice's page lists Carol", Boolean(await waitFor(async () => (await players(alice)).some((t) => t.includes('Carol')) || null, 20000, 200)));

  // Seats, Ready? and removing a player (2026-11-26 feedback, rules batch 2)
  const seatIn = async (uid) => (await members(code, cleanup.alice.token))[uid]?.seat ?? null;
  await carol.eval(`document.querySelector('#players .seat.mine [data-seat-action="pick"]')?.click()`);
  await waitFor(async () => ((await carol.eval(`Boolean(document.querySelector('#players .empty-seat[data-seat="4"] [data-seat-action="here"]'))`)) ? true : null), 5000, 100).catch(() => null);
  await carol.eval(`document.querySelector('#players .empty-seat[data-seat="4"] [data-seat-action="here"]')?.click()`);
  record('Carol presses Move on her seat, then Here on the empty seat 4, and moves there', Boolean(await waitFor(async () => ((await seatIn(cleanup.carol.uid)) === '4' ? true : null), 20000, 250)));
  if (process.argv.includes('--screenshot')) { await sleep(800); await alice.screenshot('scratch-lobby-seat-tools.png'); }
  await waitFor(async () => ((await alice.eval(`document.querySelector('#players .seat[data-seat="4"]')?.dataset.uid ?? null`)) === cleanup.carol.uid ? true : null), 15000, 200).catch(() => null);
  await alice.eval(`document.querySelector('#players [data-seat-action="pick"][data-target="${cleanup.bob.uid}"]')?.click()`);
  if (process.argv.includes('--screenshot')) { await sleep(300); await alice.screenshot('scratch-lobby-seat-pick.png'); }
  await alice.eval(`document.querySelector('#players .seat[data-seat="4"] [data-seat-action="here"]')?.click()`);
  record('the host presses Move on Bob (seat 2), then Swap here on Carol (seat 4): they swap', Boolean(await waitFor(async () => ((await seatIn(cleanup.bob.uid)) === '4' && (await seatIn(cleanup.carol.uid)) === '2' ? true : null), 20000, 250)));
  await waitFor(async () => ((await alice.eval(`document.querySelector('#players .seat[data-seat="4"]')?.dataset.uid ?? null`)) === cleanup.bob.uid ? true : null), 15000, 200).catch(() => null);
  await alice.eval(`(() => { const from = document.querySelector('#players .seat[data-seat="4"]'); const to = document.querySelector('#players .seat[data-seat="2"]'); const data = new DataTransfer(); for (const [el, type] of [[from, 'dragstart'], [to, 'dragover'], [to, 'drop'], [from, 'dragend']]) el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data })); })()`);
  record('the host drags the seat card of Bob onto seat 2: they swap back', Boolean(await waitFor(async () => ((await seatIn(cleanup.bob.uid)) === '2' && (await seatIn(cleanup.carol.uid)) === '4' ? true : null), 20000, 250)));
  await waitFor(async () => ((await alice.eval(`Boolean(document.querySelector('#players [data-seat-action="ask"][data-target="${cleanup.carol.uid}"]'))`)) ? true : null), 15000, 200).catch(() => null);
  await alice.eval(`document.querySelector('#players [data-seat-action="ask"][data-target="${cleanup.carol.uid}"]')?.click()`);
  // (the test browser answers every confirm box Yes and keeps its words in dialogs: Yes presses her Ready button, which enlarges her deck list, as she has no deck)
  const asked = await waitFor(async () => carol.dialogs.find((words) => words.startsWith('Are you ready?')) ?? null, 20000, 250);
  record('the host asks Carol "Ready?": a popup asks her', Boolean(asked), JSON.stringify(carol.dialogs));
  await carol.eval(`document.querySelector('.room-deck.expanded') && document.getElementById('deck-expand').click()`);
  await alice.eval(`document.querySelector('#first-switch button[data-first="2"]').click()`);
  record('the host picks seat 2 to go first, and it is stored', Boolean(await waitFor(async () => ((await rest('GET', `tables/${code}/meta/first`, cleanup.alice.token)).json === '2' ? true : null), 20000, 250)));
  await alice.eval(`document.querySelector('#first-switch button[data-first="random"]').click()`);
  await alice.eval(`document.querySelector('#players [data-seat-action="remove"][data-target="${cleanup.carol.uid}"]')?.click()`);
  await waitFor(async () => ((await alice.eval(`Boolean(document.querySelector('.confirm-overlay .confirm-yes'))`)) ? true : null), 5000, 100).catch(() => null);
  await alice.eval(`document.querySelector('.confirm-overlay .confirm-yes')?.click()`);
  record('the host kicks Carol: her seat is free', Boolean(await waitFor(async () => (!(cleanup.carol.uid in (await members(code, cleanup.alice.token))) ? true : null), 20000, 250)));
  const removedTitle = await waitFor(async () => (await carol.eval(`document.querySelector('.closed-table h2')?.textContent ?? null`)) || null, 20000, 250);
  record('...and her page says she was removed (the words for the kicked player)', removedTitle === 'You were removed', String(removedTitle));

  // A link to a table that does not exist.
  await dave.goto(START);
  await dave.eval(`localStorage.setItem('overloaded.name', 'Dave')`);
  await dave.goto(`${ORIGIN}/lobby/ZZZZZZ`);
  // (2026-11-26) it opens the closed-table window: what is wrong, and three ways out (Home, New table, another code)
  const bad = await waitFor(async () => (await dave.eval(`(() => { const box = document.querySelector('.closed-table .confirm-box'); if (!box) return null; return { title: box.querySelector('h2').textContent, why: box.querySelector('.confirm-message')?.textContent ?? '', links: [...box.querySelectorAll('a')].map((a) => a.getAttribute('href')), box: Boolean(box.querySelector('.closed-join input')) }; })()`)) || null, 25000, 200);
  cleanup.dave = await authOf(dave).catch(() => null);
  record('a link to a table that does not exist opens the window: "Can’t join this table", why, Home, New table and a code box, and no table', Boolean(bad) && bad.title === 'Can’t join this table' && /does not exist/.test(bad.why) && JSON.stringify(bad.links) === '["/","/?new"]' && bad.box && !(await shown(dave, 'table')), JSON.stringify(bad));
  await dave.eval(`(() => { const input = document.querySelector('.closed-join input'); input.value = 'nope'; document.querySelector('.closed-join').requestSubmit(); })()`);
  record('...a mistyped code in its box is refused in words, and the page stays', /not a table code/.test(await dave.eval(`document.querySelector('.closed-error').textContent`)) && /ZZZZZZ$/.test(await dave.eval('location.pathname')));

  // The start page of someone who is at a table offers the way back; the deck page's back link goes to the table too.
  await bob.goto(START);
  const resume = await waitFor(async () => (await bob.eval(`document.getElementById('site-lobby')?.getAttribute('href')`)) === `/lobby/${code}` ? true : null, 20000, 200);
  record("Bob's start page has no line about his table (taken off, 2026-12-04), and the header's Lobby link goes to it (it does not push him into it: he may want to make another)", Boolean(resume) && (await bob.eval(`document.getElementById('resume')`)) === null && (await bob.eval(`document.getElementById('site-lobby').getAttribute('href')`)) === `/lobby/${code}` && (await bob.eval(`document.getElementById('resume-link')`)) === null && (await shown(bob, 'make-section')));
  await bob.goto(`${ORIGIN}/pages/deck/index.html`);
  record("the deck page's header Lobby link goes to /lobby/CODE (not the start page) while he is at the table", (await bob.eval(`document.getElementById('site-lobby').getAttribute('href')`)) === `/lobby/${code}`);
  await bob.goto(`${ORIGIN}/lobby/${code}`);
  record('...and following it puts him back in the table, still in seat 2', Boolean(await waitFor(async () => (await tableShown(bob)) || null, 20000, 200)) && (await bob.eval(`document.querySelector('#players .seat.mine')?.dataset.seat`)) === '2');

  // Leaving.
  await click(bob, 'leave-table'); // the page asks first; the test browser says yes
  await waitFor(async () => (await pathOf(bob)) === '/' ? true : null, 20000, 200);
  const seatFree = await waitFor(async () => { const m = await members(code, cleanup.alice.token); return !(cleanup.bob.uid in m) ? true : null; }, 20000, 250);
  record('Bob leaves: his browser goes to the start page and his entry is gone from the table', Boolean(seatFree) && (await pathOf(bob)) === '/');
  record('...and in the lobby his seat is freed for someone else (seat 2 is empty)', (await rest('GET', `tables/${code}/seats/2`, cleanup.alice.token)).json === null);
  await bob.goto(START);
  record("...and on his start page the header's Lobby link no longer goes to that table", Boolean(await waitFor(async () => (await bob.eval(`document.getElementById('site-lobby')?.getAttribute('href') ?? ''`)) !== `/lobby/${code}` ? true : null, 8000, 200)));
  record('no page errors on any page', ![alice, bob, carol, dave].some((b) => b.logs.some((l) => /^exception:/.test(l))), [alice, bob, carol, dave].flatMap((b) => b.logs).filter((l) => /^exception:/.test(l)).join(' | '));

  // The Lobby link of a table that has closed: Alice's table is deleted (as if it had expired). Opening its address shows the closed window (2026-11-26; it used to
  // make a new table by itself), and its New table makes her one with the same seats and format.
  await rest('DELETE', `tables/${code}`, cleanup.alice.token);
  await alice.goto(`${ORIGIN}/lobby/${code}`);
  const closedTitle = await waitFor(async () => (await alice.eval(`document.querySelector('.closed-table h2')?.textContent ?? null`)) || null, 25000, 200);
  record('Alice opens the address of her table after it was deleted: the window says it has closed, and nothing was made by itself', closedTitle === 'This table has closed' && !(await tableShown(alice)), String(closedTitle));
  await alice.eval(`document.querySelector('.closed-table a[href="/?new"]').click()`);
  const reopened = await waitFor(async () => { const p = await pathOf(alice); return (await tableShown(alice)) && p !== `/lobby/${code}` && /^\/lobby\/[A-HJ-NP-Z2-9]{6}$/.test(p) ? p : null; }, 30000, 250);
  if (reopened) cleanup.code2 = reopened.split('/').pop();
  if (reopened) await waitFor(async () => ((await alice.eval(`document.querySelectorAll('#players .seat').length`)) === 4 ? true : null), 10000, 200).catch(() => null); // (the seats are drawn a moment after the table shows)
  record('...its New table gives her a new table, at a new address, with four seats and Commander', Boolean(reopened) && (await alice.eval(`document.querySelectorAll('#players .seat').length`)) === 4 && (await text(alice, 'table-format')) === 'Commander', `${reopened} seats ${await alice.eval("document.querySelectorAll('#players .seat').length")} format ${await text(alice, 'table-format')}`);
  record('...and the old table is gone from the database', await (async () => { const r = await rest('GET', `tables/${code}/meta`, cleanup.alice.token); return r.status === 401 || r.json === null; })());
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
  if (cleanup.alice?.token && cleanup.code2) { await rest('DELETE', `tables/${cleanup.code2}`, cleanup.alice.token); await rest('DELETE', `hosts/${cleanup.alice.uid}`, cleanup.alice.token); }
  if (FRESH_ACCOUNTS) for (const account of [cleanup.dave, cleanup.carol, cleanup.bob, cleanup.alice]) if (account?.token) await deleteAccount(account.token);
  await closeAllBrowsers();
  if (server) await server.close();
}
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed.`);
console.log(accountsLine());
if (failed.length) { console.log('FAILED:', failed.map((r) => r.name).join('; ')); exitCode = 1; }
process.exit(exitCode);
