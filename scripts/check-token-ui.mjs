// Short browser check of "Create token" on the solo table (real headless Chrome, real card list and tokens file, stand-in pictures): the right-click menu on empty battlefield, the window with the tokens of the deck
// and the common ones, making a token, choosing its art, and the search. Run from the repo root: node scripts/check-token-ui.mjs (skipped without a card list: `npm run cards`).
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';

if (!existsSync('frontend/public/data/cards.json') || !existsSync('frontend/public/data/tokens.json')) { console.log('Token checks skipped: no card list or tokens file here yet. Run `npm run cards`.'); process.exit(0); }

const PORT = 5197;
const PAGE = `http://127.0.0.1:${PORT}/solo`;
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) { failures.push(label); console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); } };

const TEXT = 'COMMANDER:\n1 Krenko, Mob Boss\n\nDECK:\n30 Mountain\n4 Sol Ring\n4 Lightning Bolt\n4 Llanowar Elves';
const cards = JSON.parse(readFileSync('frontend/public/data/cards.json', 'utf8'));
const parsed = parseDeckText(TEXT);
const preview = makePreview(parsed, matchDeck(buildCardIndex(cards), parsed.entries));
const built = buildSavedDeck(preview, { name: 'Token deck', text: TEXT, commanderIds: preview.commander.ids });
if (!built.ok) { console.log('The test deck could not be built.'); process.exit(1); }
const DECK = serializeDeck(built.deck);

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('token-ui', { width: 1280, height: 800 });
  const ev = (expression) => browser.eval(expression);
  await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await browser.fakeImages('https://cards.scryfall.io/*', () => ({ type: 'image/svg+xml', text: '<svg xmlns="http://www.w3.org/2000/svg" width="146" height="204"><rect width="146" height="204" fill="#456"/></svg>' }));
  await browser.goto(PAGE);
  await ev(`localStorage.setItem('overloaded.deck', ${JSON.stringify(DECK)})`);
  await browser.goto(PAGE);
  await waitFor(async () => (await ev("!document.getElementById('game').hidden")) || null, 15000, 50);
  await sleep(300);

  const tokensOnBoard = () => ev("[...document.querySelectorAll('#battlefield > .card')].filter((c) => c.querySelector('img') || true).map((c) => c.dataset.uid)");
  const before = (await tokensOnBoard()).length;
  const [x, y] = await ev("(() => { const b = document.getElementById('battlefield').getBoundingClientRect(); return [Math.round(b.left + b.width * 0.5), Math.round(b.top + b.height * 0.3)]; })()");
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await browser.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'right', clickCount: 1 });
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'right', clickCount: 1 });
  await sleep(300);
  check('a right click on empty battlefield offers Create token', (await ev("[...document.querySelectorAll('.card-menu [role=menuitem]')].map((x) => x.textContent)"))[0] === 'Create token...');
  await ev("document.querySelector('.card-menu [role=menuitem]').click()");
  await waitFor(async () => (await ev("document.querySelectorAll('.token-tile').length")) > 0 || null, 8000, 50);
  const sections = await ev("[...document.querySelectorAll('.token-section-title')].map((h) => h.textContent)");
  check('the window has a section for the deck\'s tokens and one for the common tokens, with a search bar', JSON.stringify(sections) === '["Tokens from your deck","Common tokens"]' && (await ev("Boolean(document.querySelector('.token-picker input[type=search]'))")), JSON.stringify(sections));
  const names = (n) => ev(`[...document.querySelectorAll('.token-section')[${n}].querySelectorAll('.token-tile strong')].map((s) => s.textContent)`);
  const deckNames = await names(0);
  const commonNames = await names(1);
  check('the deck section holds Krenko\'s Goblin, and the common section 16 tokens starting with Treasure', deckNames.includes('Goblin') && commonNames.length === 16 && commonNames[0] === 'Treasure', JSON.stringify([deckNames, commonNames]));
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-token-window.png');
  // the layout (List 9, entry 408): the title and Close on top; the search, How many and Random art on one row under it; a hint that a click makes one
  const layout = await ev(`(() => { const box = (e) => e.getBoundingClientRect(); const head = box(document.querySelector('.token-picker .picker-head')); const parts = ['input[type=search]', '.token-count', '.token-random'].map((sel) => document.querySelector('.token-picker ' + sel)); const tops = parts.map((e) => Math.round(box(e).top + box(e).height / 2)); const arts = [...document.querySelectorAll('.token-section')[1].querySelectorAll('.token-art')].slice(0, 6).map((e) => Math.round(box(e).top)); return { headOnly: [...document.querySelectorAll('.token-picker .picker-head button:not([hidden]), .token-picker .picker-head label')].map((e) => e.textContent.trim()), oneRow: Math.max(...tops) - Math.min(...tops) <= 4 && tops[0] > head.bottom, count: parts[1].textContent.trim(), hint: document.querySelector('.token-picker .picker-message').textContent, arts }; })()`);
  check('the window: Close alone beside the title; search, How many and Random art on one row under it; the hint says a click makes a token', JSON.stringify(layout.headOnly) === '["Close"]' && layout.oneRow && layout.count === 'How many' && layout.hint === 'Click a token to make it.', JSON.stringify(layout));

  // with the larger picture turned on (Alt), a tile (or any card) shows it
  const altOver = async (selector) => {
    const [ax, ay] = await ev(`(() => { const b = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return [Math.round(b.left + b.width / 2), Math.round(b.top + b.height / 2)]; })()`);
    // (Alt is HELD while the pointer is on the card: the default since 2026-11-28; Settings can make it a toggle)
    const altKey = async (type) => { await browser.send('Input.dispatchKeyEvent', { type, key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18, modifiers: type === 'keyUp' ? 0 : 1 }); await sleep(100); };
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 });
    await altKey('rawKeyDown');
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: ax, y: ay });
    await sleep(250);
    const shown = await ev("(() => { const b = document.getElementById('card-hover'); return b && !b.hidden ? b.querySelector('img').getAttribute('src') : null; })()");
    await altKey('keyUp');
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 });
    await sleep(150);
    return shown;
  };
  const tileShown = await altOver('.token-section .token-tile');
  check('holding Alt over a token in the window shows its larger picture (the normal size)', typeof tileShown === 'string' && tileShown.includes('/normal/'), String(tileShown));
  await ev("[...document.querySelectorAll('.token-section')[0].querySelectorAll('.token-tile')].find((t) => t.querySelector('strong').textContent === 'Goblin').click()");
  await sleep(300);
  const after = await tokensOnBoard();
  check('pressing the Goblin makes a card on the battlefield and the window stays open', after.length === before + 1 && (await ev("Boolean(document.querySelector('.token-picker'))")) && /Goblin/.test(await ev("document.querySelector('.token-picker .picker-message').textContent")));

  const goblinArt = await ev("[...document.querySelectorAll('.token-section')[0].querySelectorAll('li')].find((li) => li.querySelector('strong').textContent === 'Goblin').querySelector('.token-art').click()");
  await sleep(200);
  const printings = await ev("[...document.querySelectorAll('.token-grid .token-tile')].map((t) => t.dataset.printing)");
  check('the Art button lists the printings of that token (more than one), with a Back button', printings.length > 1 && (await ev("document.querySelector('.picker-back').hidden")) === false, String(printings.length));
  await ev("document.querySelectorAll('.token-grid .token-tile')[1].click()");
  await sleep(300);
  const second = printings[1];
  const pictures = await ev("[...document.querySelectorAll('#battlefield > .card img')].map((i) => i.src)");
  check('a token made from the second printing uses that printing\'s picture', pictures.some((src) => src.includes(second)), second);

  await ev("document.querySelector('.picker-back').click()");
  await sleep(200);
  const goblinTileArt = await ev("[...document.querySelectorAll('.token-section')[0].querySelectorAll('.token-tile')].find((t) => t.querySelector('strong').textContent === 'Goblin').querySelector('img')?.src ?? ''");
  check('back in the list, the Goblin tile shows the art that was picked, so it is that token art from now on (2026-11-26 feedback)', goblinTileArt.includes(second), goblinTileArt);
  await ev("(() => { const r = document.getElementById('token-random-art'); r.checked = true; r.dispatchEvent(new Event('change')); })()");
  check('the Random art switch is kept in the browser', (await ev("localStorage.getItem('overloaded.tokenRandomArt')")) === '1');
  await ev("(() => { const r = document.getElementById('token-random-art'); r.checked = false; r.dispatchEvent(new Event('change')); })()");
  await ev("(() => { const f = document.querySelector('.token-picker input[type=search]'); f.value = 'treas'; f.dispatchEvent(new Event('input', { bubbles: true })); })()");
  await sleep(200);
  check('typing in the search bar lists every token that matches instead of the sections', JSON.stringify(await ev("[...document.querySelectorAll('.token-section-title')].map((h) => h.textContent)")) === '["Results for \\"treas\\""]' && (await ev("document.querySelector('.token-tile strong').textContent")) === 'Treasure');

  await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(200);
  check('Escape closes the window', (await ev("Boolean(document.querySelector('.token-picker'))")) === false);
  // ---- emblems: the same window, and the emblem sits beside the command zone
  const rightClick = async (px, py) => { await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py }); await browser.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: px, y: py, button: 'right', clickCount: 1 }); await browser.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: px, y: py, button: 'right', clickCount: 1 }); await sleep(300); };
  await rightClick(x - 160, y + 60); // (not where the token was made: since 2026-12-04 a token lands where the menu was opened)
  check('the battlefield menu also offers Create emblem', JSON.stringify((await ev("[...document.querySelectorAll('.card-menu [role=menuitem]')].map((x) => x.textContent)")).slice(0, 2)) === '["Create token...","Create emblem..."]');
  await ev("[...document.querySelectorAll('.card-menu [role=menuitem]')][1].click()");
  await waitFor(async () => (await ev("document.querySelectorAll('.token-tile').length")) > 0 || null, 8000, 50);
  check('the emblem window is called Create emblem and has the search bar', (await ev("document.querySelector('.token-picker h2').textContent")) === 'Create emblem' && /emblem/.test(await ev("document.querySelector('.token-picker input[type=search]').placeholder")));
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-emblem-window.png');
  const emblemTile = await ev("(() => { const c = document.querySelector('.token-section:last-child .token-tile .tile-caption'); return { lines: c.children.length, hint: document.querySelector('.token-picker .picker-message').textContent }; })()");
  check('an emblem tile shows its name only (it already says Emblem), and the hint says an emblem', emblemTile.lines === 1 && emblemTile.hint === 'Click an emblem to make it.', JSON.stringify(emblemTile));
  const emblemArts = await ev("[...document.querySelector('.token-section:last-child').querySelectorAll('.token-art')].slice(0, 6).map((e) => Math.round(e.getBoundingClientRect().top))");
  check('...and the Art buttons of a row of emblems line up, though some names take more lines', emblemArts.length === 6 && new Set(emblemArts).size === 1, JSON.stringify(emblemArts));
  await ev("(() => { const f = document.querySelector('.token-picker input[type=search]'); f.value = 'sun'; f.dispatchEvent(new Event('input', { bubbles: true })); })()");
  await sleep(200);
  await ev("[...document.querySelectorAll('.token-tile')].find((t) => t.querySelector('strong').textContent === \"Elspeth, Sun's Champion Emblem\").click()");
  await sleep(300);
  await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(200);
  const emblemBox = () => ev("(() => { const c = document.querySelector('#command-zone .emblem-row .card'); if (!c) return null; const b = c.getBoundingClientRect(), z = document.getElementById('command-zone').getBoundingClientRect(); return { w: Math.round(b.width), inZone: b.left >= z.left - 1 && b.right <= z.right + 1 && b.bottom <= z.top + 1, name: c.dataset.uid }; })()");
  const emblem = await emblemBox();
  check('the emblem shows in a row just above the command zone, over its slots', emblem && emblem.w > 20 && emblem.inZone, JSON.stringify(emblem));
  const emblemShown = await altOver('#command-zone .emblem-row .card');
  check('holding Alt over the emblem shows its larger picture', typeof emblemShown === 'string' && emblemShown.includes('/normal/'), String(emblemShown));
  const emblemFace = await ev("(() => { const c = document.querySelector('#command-zone .emblem-row .card').getBoundingClientRect(), f = document.querySelector('#command-zone .emblem-row .card .face').getBoundingClientRect(); return [Math.round(c.left - f.left), Math.round(c.top - f.top), Math.round(c.width - f.width), Math.round(c.height - f.height)]; })()");
  check('the emblem is just its card: the picture fills the button with no frame round it', JSON.stringify(emblemFace) === '[0,0,0,0]', JSON.stringify(emblemFace));
  // a second emblem of the same name is a count on the same card
  await rightClick(x - 160, y + 60);
  await ev("[...document.querySelectorAll('.card-menu [role=menuitem]')][1].click()");
  await waitFor(async () => (await ev("document.querySelectorAll('.token-tile').length")) > 0 || null, 8000, 50);
  await ev("(() => { const f = document.querySelector('.token-picker input[type=search]'); f.value = 'sun'; f.dispatchEvent(new Event('input', { bubbles: true })); })()");
  await sleep(200);
  await ev("[...document.querySelectorAll('.token-tile')].find((t) => t.querySelector('strong').textContent === \"Elspeth, Sun's Champion Emblem\").click()");
  await sleep(300);
  await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(200);
  check('making the same emblem again keeps one card and puts a 2x count on it', (await ev("document.querySelectorAll('#command-zone .emblem-row .card').length")) === 1 && (await ev("document.querySelector('#command-zone .emblem-row .emblem-count')?.textContent")) === '2x');
  const [cx, cy] = await ev("(() => { const b = document.querySelector('#command-zone .emblem-row .card').getBoundingClientRect(); return [Math.round(b.left + b.width / 2), Math.round(b.top + b.height / 2)]; })()");
  await rightClick(cx, cy);
  check('with two, its menu offers Remove one and Remove all', JSON.stringify(await ev("[...document.querySelectorAll('.card-menu [role=menuitem]')].map((x) => x.textContent)")) === '["Remove one","Remove all"]');
  await ev("document.querySelector('.card-menu [role=menuitem]').click()");
  await sleep(300);
  check('Remove one takes the count away and leaves the card', (await ev("document.querySelectorAll('#command-zone .emblem-row .card').length")) === 1 && (await ev("document.querySelector('#command-zone .emblem-row .emblem-count')")) === null);
  const [ex, ey] = await ev("(() => { const b = document.querySelector('#command-zone .emblem-row .card').getBoundingClientRect(); return [Math.round(b.left + b.width / 2), Math.round(b.top + b.height / 2)]; })()");
  await rightClick(ex, ey);
  check('a right click on the emblem offers only Remove emblem', JSON.stringify(await ev("[...document.querySelectorAll('.card-menu [role=menuitem]')].map((x) => x.textContent)")) === '["Remove emblem"]');
  await ev("document.querySelector('.card-menu [role=menuitem]').click()");
  await sleep(300);
  check('Remove emblem takes it away and the row hides (the commander stays)', (await emblemBox()) === null && (await ev("document.querySelector('#command-zone .emblem-row').hidden")) === true && (await ev("document.getElementById('command-zone').hidden")) === false);
  // Add a card (2026-11-26 feedback): any card from the card list onto the battlefield, a real card
  await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(150);
  await rightClick(x - 160, y + 60);
  await ev("[...document.querySelectorAll('.card-menu [role=menuitem]')].find((b) => b.textContent === 'Add a card...').click()");
  await waitFor(async () => (await ev("document.getElementById('card-adder-search') !== null")) || null, 5000, 50);
  await ev("(() => { const f = document.getElementById('card-adder-search'); f.value = 'sol ring'; f.dispatchEvent(new Event('input', { bubbles: true })); })()");
  await waitFor(async () => (await ev("document.querySelectorAll('.card-adder .token-tile').length")) > 0 || null, 10000, 50);
  const firstFound = await ev("document.querySelector('.card-adder .token-tile strong').textContent");
  const added = await ev("document.querySelectorAll('#battlefield > .card').length");
  await ev("document.querySelector('.card-adder .token-tile').click()"); await sleep(300);
  const addedCard = await ev("(() => { const c = [...document.querySelectorAll('#battlefield > .card')].find((c) => /^Sol Ring/.test(c.getAttribute('aria-label') ?? '')); return c ? true : false; })()");
  check('Add a card finds Sol Ring by name and puts it on the battlefield', firstFound === 'Sol Ring' && addedCard && (await ev("document.querySelectorAll('#battlefield > .card').length")) === added + 1, JSON.stringify({ firstFound, addedCard }));
  // (log entry 510, Kevin: "adding a card should be like create token where it appears where the cursor was") the menu was opened at (x - 160, y + 60)
  const ringBox = await ev("(() => { const c = [...document.querySelectorAll('#battlefield > .card')].find((c) => /^Sol Ring/.test(c.getAttribute('aria-label') ?? '')); const r = c.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width }; })()");
  const menuAt = { x: x - 160, y: y + 60 };
  check('...where the menu was opened, like a token', menuAt.x >= ringBox.left - ringBox.w && menuAt.x <= ringBox.right + ringBox.w && menuAt.y >= ringBox.top - ringBox.w && menuAt.y <= ringBox.bottom + ringBox.w, JSON.stringify({ menuAt, ringBox }));
  // (log entry 509) Art in Add a card: the printings window opens inside it, Escape closes only that, and a picked printing is shown on the card and added with it
  await ev("document.querySelector('.card-adder .adder-art').click()");
  const prints = await waitFor(async () => (await ev("document.querySelectorAll('.card-adder .picker-overlay .picker-tile').length")) > 1 || null, 15000, 100).catch(() => null);
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-adder-art.png');
  await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(200);
  check('Art opens the printings of Sol Ring, and Escape closes only that window', Boolean(prints) && (await ev("document.querySelector('.card-adder .picker-overlay') === null && document.querySelector('.card-adder') !== null")), JSON.stringify({ prints }));
  await ev("document.querySelector('.card-adder .adder-art').click()");
  await waitFor(async () => (await ev("document.querySelectorAll('.card-adder .picker-overlay .picker-tile').length")) > 1 || null, 15000, 100).catch(() => null);
  const defaultId = await ev("document.querySelector('.card-adder .token-tile').dataset.card");
  const picked = await ev(`(() => { const t = [...document.querySelectorAll('.card-adder .picker-overlay .picker-tile')].find((b) => b.dataset.cardId && b.dataset.cardId !== '${defaultId}'); if (!t) return null; t.click(); return t.dataset.cardId; })()`);
  await sleep(200);
  const tileArt = await ev("document.querySelector('.card-adder .token-tile img')?.getAttribute('src') ?? ''");
  check('picking a printing shows its art on the card in Add a card', Boolean(picked) && tileArt.includes(picked), JSON.stringify({ picked, tileArt }));
  await ev("document.querySelector('.card-adder .token-tile').click()"); await sleep(300);
  const withArt = await ev(`[...document.querySelectorAll('#battlefield > .card')].filter((c) => /^Sol Ring/.test(c.getAttribute('aria-label') ?? '')).some((c) => (c.querySelector('img')?.getAttribute('src') ?? '').includes('${picked}'))`);
  check('...and the Sol Ring it adds has that art on the battlefield', withArt === true);
  check('no page errors', (await ev('window.__errors || []')).length === 0);
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-adder-added.png');
  await closeAllBrowsers();
} finally {
  await closeAllBrowsers().catch(() => {});
  if (server) await server.close();
}
if (failures.length) { console.log(`\n${failures.length} of ${checks} token checks FAILED.`); process.exit(1); }
console.log(`All ${checks} token checks passed.`);
