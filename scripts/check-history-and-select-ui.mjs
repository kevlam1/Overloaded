// Short browser check of two solo table pieces (real headless Chrome, real card list): the Game history bar (opens downward, records moves, latches to an edge and can be dragged out) and drag-selecting
// cards of the hand with a rectangle. Run from the repo root: node scripts/check-history-and-select-ui.mjs (skipped without a card list: `npm run cards`).
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('History and select checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }

const PORT = 5197;
const PAGE = `http://127.0.0.1:${PORT}/pages/solo/index.html`;
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) { failures.push(label); console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); } };

const TEXT = 'COMMANDER:\n1 Eowyn, Lady of Rohan\n\nDECK:\n24 Forest *F*\n4 Sol Ring\n4 Lightning Bolt\n4 Llanowar Elves\n4 Serra Angel\n24 Island';
const cards = JSON.parse(readFileSync('frontend/public/data/cards.json', 'utf8'));
const parsed = parseDeckText(TEXT);
const preview = makePreview(parsed, matchDeck(buildCardIndex(cards), parsed.entries));
const built = buildSavedDeck(preview, { name: 'Test deck', text: TEXT, commanderIds: preview.commander.ids });
if (preview.counts.problem !== 0 || !built.ok) { console.log('The test deck could not be built.'); process.exit(1); }
const DECK_JSON = serializeDeck(built.deck);
const art = (url) => ({ type: 'image/svg+xml', text: `<svg xmlns="http://www.w3.org/2000/svg" width="146" height="204"><rect width="146" height="204" fill="hsl(${parseInt(url.split('/').pop().slice(0, 4), 16) % 360},45%,38%)"/></svg>` });

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('history-ui', { width: 1280, height: 1000 });
  const ev = (expression) => browser.eval(expression);
  await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await browser.fakeImages('https://cards.scryfall.io/*', art);
  await browser.fakeImages('https://backs.scryfall.io/*', null);
  await browser.goto(PAGE);
  await ev(`localStorage.removeItem('overloaded.decks'); localStorage.removeItem('overloaded.historyBar'); localStorage.removeItem('overloaded.historyOpen'); localStorage.setItem('overloaded.deck', ${JSON.stringify(DECK_JSON)});`);
  await browser.goto(PAGE);
  await waitFor(async () => (await ev("!document.getElementById('game').hidden")) || null, 15000, 50);
  const mouse = (type, x, y, buttons = 0) => browser.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons, clickCount: 1 });
  const rectOf = (selector) => ev(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2, right: r.right, bottom: r.bottom }; })()`);

  // ---- the Game history bar ----
  const bar = () => ev(`(() => { const p = document.getElementById('history-bar'); const r = p.getBoundingClientRect(); const cs = getComputedStyle(p); return { left: r.left, top: r.top, right: r.right, h: r.height, open: p.dataset.open, dock: p.dataset.dock, borderRight: cs.borderRightWidth, borderLeft: cs.borderLeftWidth, rows: document.querySelectorAll('.history-row').length, count: document.querySelector('.history-count').textContent }; })()`);
  const click = async (selector) => { const r = await rectOf(selector); await mouse('mouseMoved', r.cx, r.cy); await mouse('mousePressed', r.cx, r.cy, 1); await mouse('mouseReleased', r.cx, r.cy); await sleep(150); };
  const first = await bar();
  check('the history is in the rail on the right (the redesign, 2026-11-25), called Game history, and closed', first.open === 'false' && first.h < 40 && first.right === 1280 && (await ev("document.querySelector('.tool-dock[data-dock=\"rail\"]').contains(document.getElementById('history-bar'))")) && (await ev("document.querySelector('.history-title').textContent")) === 'Game history', JSON.stringify(first));
  await ev("document.getElementById('draw').click()"); await sleep(100);
  await click('.history-head');
  const opened = await bar();
  check('a click on the top of the bar opens it downward (its top edge stays) and it lists the moves with the newest at the bottom', opened.open === 'true' && opened.h > first.h + 20 && opened.rows === 2 && opened.top === first.top && /^New game/.test(await ev("document.querySelector('.history-row .history-text').textContent")) && /^Drew /.test(await ev("document.querySelector('.history-row:last-child .history-text').textContent")), JSON.stringify(opened));
  const tops = [];
  for (let n = 0; n < 6; n++) { await ev("document.getElementById('draw').click()"); await sleep(90); tops.push((await bar()).top); }
  check('new moves add rows and the count follows, and the window does not jump (the top edge never changes)', (await bar()).count === '8' && new Set(tops).size === 1 && tops[0] === opened.top, JSON.stringify(tops));
  for (let n = 0; n < 8; n++) { await ev("document.getElementById('draw').click()"); await sleep(40); } // (enough moves for the list to need scrolling)
  check('the newest move is the last row, and a long list is scrolled to the bottom', await ev(`(() => { const l = document.getElementById('history-list'); return l.scrollHeight > l.clientHeight + 20 && l.scrollTop + l.clientHeight >= l.scrollHeight - 2 && l.lastElementChild.querySelector('.history-turn') !== null; })()`));
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-history.png');
  // the whole top is the handle: drag it into the middle of the screen (it is free there, and a drag does not close it), then to the left edge (it attaches, flush)
  const drag = async (from, to) => { await mouse('mouseMoved', from.cx, from.cy); await mouse('mousePressed', from.cx, from.cy, 1); for (let n = 1; n <= 10; n++) await mouse('mouseMoved', from.cx + ((to.x - from.cx) * n) / 10, from.cy + ((to.y - from.cy) * n) / 10, 1); await mouse('mouseReleased', to.x, to.y); await sleep(450); };
  await drag(await rectOf('.history-head'), { x: 600, y: 300 });
  const free = await bar();
  check('dragged by its top into the middle of the screen it stays there, free, and still open (the drag was not a click)', free.left > 300 && free.left < 900 && free.top > 150 && free.dock === '' && free.open === 'true', JSON.stringify(free));
  await drag(await rectOf('.history-head'), { x: 4, y: 400 });
  const latched = await bar();
  check('dragged near the left edge it attaches to it: touching the edge, no border on that side', latched.left === 0 && latched.dock === 'left' && latched.borderLeft === '0px', JSON.stringify(latched));
  await click('.history-head');
  check('clicking the top again closes it', (await bar()).open === 'false');
  await ev("document.getElementById('new-game').click()"); await sleep(200);
  await click('.history-head');
  check('a new game starts an empty history with one row for the new game', (await bar()).rows === 1);

  // ---- your life: - and +, a quick click shows no circle ----
  const life = () => ev("Number(document.getElementById('life').textContent)");
  const l0 = await life();
  await click('#life-minus'); await click('#life-plus'); await click('#life-plus');
  check('the - and + buttons change life by 1', (await life()) === l0 + 1, String(await life()));
  const num = await rectOf('#life');
  await mouse('mouseMoved', num.cx, num.cy); await mouse('mousePressed', num.cx, num.cy, 1); await sleep(120);
  const ringDuringClick = await ev("document.querySelector('.life-ring').classList.contains('holding')");
  await mouse('mouseReleased', num.cx, num.cy); await sleep(100);
  check('a click on the number gains 1 and the circle never shows', (await life()) === l0 + 2 && ringDuringClick === false);
  await mouse('mousePressed', num.cx, num.cy, 1); await sleep(400);
  const ringHeld = await ev("document.querySelector('.life-ring').classList.contains('holding')");
  await mouse('mouseReleased', num.cx, num.cy); await sleep(300);
  await ev("document.querySelector('.life-input')?.blur()");
  check('holding the number longer does show the circle', ringHeld === true);
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-life.png');
  check('your life is in your console (since the redesign it is not a piece of its own: the console is moved by its grip)', await ev("document.querySelector('.actions-panel').contains(document.getElementById('life-area'))"));

  // ---- the Counters dropdown, foil from the deck, and Move all to (Kevin, 2026-11-18) ----
  await mouse('mouseMoved', 5, 5); await ev("document.getElementById('new-game').click()"); await sleep(500);
  const labels = () => ev(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].map((x) => x.textContent.replace(/[^ -~]/g, '').trim())`);
  const pick = async (text) => { const p = await ev(`(() => { const b = [...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.replace(/[^ -~]/g, '').trim().startsWith(${JSON.stringify(text)})); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`); if (!p) return false; await mouse('mouseMoved', p.x, p.y); await mouse('mousePressed', p.x, p.y, 1); await mouse('mouseReleased', p.x, p.y); await sleep(150); return true; };
  await click('#life-counters');
  const counterLines = await ev(`[...document.querySelectorAll('.counter-panel .cp-row')].map((r) => r.querySelector('.cp-label').textContent + ': ' + r.querySelector('.cp-count').textContent)`);
  check('the Counters button opens the panel of every counter and mark with its amount', counterLines.includes('Poison: 0') && counterLines.includes('Monarch: Off') && counterLines.length === 10, JSON.stringify(counterLines));
  await click('.counter-panel .cp-row[data-id="counter:poison"] .cp-count');
  check('a click on Poison adds 1: the panel says 1 and a chip with the amount shows', (await ev(`document.querySelector('.counter-panel .cp-row[data-id="counter:poison"] .cp-count').textContent`)) === '1' && /1/.test(await ev("document.querySelector('#life-chips .counter-chip')?.textContent ?? ''")));
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-counters.png');
  await mouse('mouseMoved', 5, 5); await ev("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))"); await sleep(100);
  // foil comes from the deck (24 Forest *F*): the Forests are foil in the game, the other cards are not, and a card's menu has no foil line
  for (let n = 0; n < 12 && !(await ev(`[...document.querySelectorAll('#hand > .card')].some((c) => /^Forest/.test(c.getAttribute('aria-label')))`)); n++) { await ev("document.getElementById('draw').click()"); await sleep(80); } // (a hand with at least one Forest, so the check below is not empty)
  const foilFacts = await ev(`(() => { const all = [...document.querySelectorAll('#hand > .card')]; const forests = all.filter((c) => /^Forest/.test(c.getAttribute('aria-label'))); return { forests: forests.length, foilForests: forests.filter((c) => c.classList.contains('foil')).length, foilOthers: all.filter((c) => !/^Forest/.test(c.getAttribute('aria-label')) && c.classList.contains('foil')).length, sheen: forests[0] ? getComputedStyle(forests[0].querySelector('.face'), '::after').content : 'none', look: forests[0]?.dataset.foil ?? null, plain: all.filter((c) => c.dataset.foil).length }; })()`);
  check('the Forests of the deck (24 Forest *F*) are foil in the game with a sheen over the picture, and no other card is', foilFacts.forests > 0 && (foilFacts.foilForests === foilFacts.forests && foilFacts.foilOthers === 0 && foilFacts.sheen !== 'none' && foilFacts.look === 'traditional' && foilFacts.plain === foilFacts.forests), JSON.stringify(foilFacts));
  await ev(`(() => { const c = document.querySelector('#hand > .card'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: Math.min(r.y + 30, innerHeight - 20) })); })()`); await sleep(150);
  check('a card\'s menu in the game has no foil line (foil is decided in the deck list)', !(await labels()).some((t) => /foil/i.test(t)), JSON.stringify(await labels()));
  await ev("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))"); await sleep(100);
  await mouse('mouseMoved', 5, 5); await sleep(300);
  const handBefore = await ev("document.querySelectorAll('#hand > .card').length");
  await ev("document.getElementById('hand-caret').click()"); await sleep(150);
  await pick('Move all to'); await sleep(150);
  const places = await labels();
  check('the hand menu has Move all to, with Library top, Library bottom, Graveyard and Exile', places.join('|').includes('Library top|Library bottom|Graveyard|Exile'), JSON.stringify(places));
  await pick('Graveyard'); await sleep(200);
  check('Move all to Graveyard puts the whole hand there', (await ev("document.querySelectorAll('#hand > .card').length")) === 0 && handBefore > 0 && Number((await ev("document.getElementById('pile-graveyard').textContent")).replace(/\D/g, '')) === handBefore);
  // ---- drag-selecting the cards of the hand ----
  await mouse('mouseMoved', 5, 5); await ev("document.getElementById('new-game').click()"); await sleep(500); // (the hand was moved away above)
  const handCards = await ev(`[...document.querySelectorAll('#hand > .card')].map((c) => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })`);
  const startX = 8; // (left of the first card, inside the area of the hand: half a card of room at each end)
  const startY = handCards[0].y + 120;
  await mouse('mouseMoved', startX, startY); await sleep(400);
  const where = await ev(`(() => { const e = document.elementFromPoint(${startX}, ${startY}); return e ? (e.closest('.card') ? 'card' : e.id || e.className || e.tagName) : null; })()`);
  await mouse('mousePressed', startX, startY, 1);
  for (let n = 1; n <= 10; n++) await mouse('mouseMoved', startX + ((handCards[2].x + handCards[2].w / 2 - startX) * n) / 10, startY + ((960 - startY) * n) / 10, 1);
  const during = await ev("document.querySelectorAll('.marquee').length");
  await mouse('mouseReleased', handCards[2].x + handCards[2].w / 2, 960); await sleep(150);
  const picked = await ev("document.querySelectorAll('#hand > .card.selected').length");
  check('dragging a rectangle from the area of the hand over some cards shows the rectangle and picks those cards of the hand', during === 1 && picked >= 2 && /cards picked/.test(await ev("document.getElementById('status').textContent")), JSON.stringify({ where, during, picked }));
  check('the battlefield has nothing picked by it', (await ev("document.querySelectorAll('#battlefield .card.selected').length")) === 0);
  // ---- the hand: Alt shows a larger picture, Shift+click picks cards, and a card is dragged to a new place ----
  await mouse('mouseMoved', 5, 5); await ev("document.getElementById('new-game').click()"); await sleep(500);
  const cardAt = async (i, dx = null) => ev(`(() => { const r = document.querySelectorAll('#hand > .card')[${i}].getBoundingClientRect(); return { x: r.x + ${dx === null ? 'r.width / 2' : dx}, y: r.y + 60 }; })()`);
  const raise = async (i) => { for (let n = 0; n < 2; n++) { const p = await cardAt(i); await mouse('mouseMoved', p.x, p.y); await sleep(450); } return cardAt(i); };
  const key = (type, name, modifiers) => browser.send('Input.dispatchKeyEvent', { type, key: name, code: name + 'Left', windowsVirtualKeyCode: name === 'Alt' ? 18 : 16, modifiers });
  const p0 = await raise(1);
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-foil.png');
  await key('rawKeyDown', 'Alt', 1); await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p0.x + 1, y: p0.y }); await sleep(250);
  const shown = await ev("(() => { const b = document.getElementById('card-hover'); return Boolean(b) && !b.hidden && b.getBoundingClientRect().width > 100; })()");
  await key('keyUp', 'Alt', 0); await sleep(150);
  check('holding Alt over a card of the hand shows the larger picture, and letting go hides it', shown && (await ev("document.getElementById('card-hover').hidden")));
  // the Toggle choice in Settings (Kevin, 2026-11-28): a press turns it on and it stays, the next turns it off
  await ev("(() => { const s = document.getElementById('alt-mode-pick'); s.value = 'toggle'; s.dispatchEvent(new Event('change')); })()");
  await key('rawKeyDown', 'Alt', 1); await key('keyUp', 'Alt', 0); await sleep(150); await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p0.x + 2, y: p0.y }); await sleep(250);
  const toggled = await ev("!document.getElementById('card-hover').hidden");
  // the wheel with the preview toggled on (Kevin, 2026-12-07): with no key held it is left to the page (on the Shared view it zooms the board); holding the key sizes the preview, and letting go keeps it on
  const sizeNow = () => ev("localStorage.getItem('overloaded.hoverScale')");
  const wheel = () => browser.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: p0.x + 2, y: p0.y, deltaX: 0, deltaY: -100 });
  const size0 = await sizeNow(); await wheel(); await sleep(150); const size1 = await sizeNow();
  await key('rawKeyDown', 'Alt', 1); await wheel(); await sleep(150); const size2 = await sizeNow(); await key('keyUp', 'Alt', 0); await sleep(150);
  check('Toggle: the wheel sizes the preview only while its key is held, and letting go of the key leaves it on', toggled && size1 === size0 && size2 !== size1 && (await ev("!document.getElementById('card-hover').hidden")), JSON.stringify({ toggled, size0, size1, size2 }));
  await key('rawKeyDown', 'Alt', 1); await key('keyUp', 'Alt', 0); await sleep(150);
  check('with Toggle chosen, a press of Alt turns it on and it stays, and a second press turns it off', toggled && (await ev("document.getElementById('card-hover').hidden")));
  await ev("(() => { const s = document.getElementById('alt-mode-pick'); s.value = 'hold'; s.dispatchEvent(new Event('change')); })()");

  const q = await raise(2);
  await mouse('mouseMoved', q.x, q.y); await mouse('mousePressed', q.x, q.y, 1); await mouse('mouseReleased', q.x, q.y); await sleep(150);
  const r = await raise(5); // (a card well away from the one that was clicked: that one came up and its neighbours moved aside)
  await browser.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r.x, y: r.y, button: 'left', buttons: 1, clickCount: 1, modifiers: 8 }); await browser.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r.x, y: r.y, button: 'left', buttons: 0, clickCount: 1, modifiers: 8 }); await sleep(200);
  check('a click, then Shift+click, picks two cards of the hand', (await ev("document.querySelectorAll('#hand > .card.selected').length")) === 2 && /2 cards picked/.test(await ev("document.getElementById('status').textContent")), await ev("document.getElementById('status').textContent"));
  await mouse('mouseMoved', 5, 5); await ev("document.getElementById('new-game').click()"); await sleep(500);
  const order = () => ev("[...document.querySelectorAll('#hand > .card')].map((c) => c.dataset.uid)");
  const before = await order();
  await raise(0);
  const from = await cardAt(0, 12); // (the left edge of the first card: the next card covers its middle)
  const last = await cardAt(before.length - 1);
  await mouse('mousePressed', from.x, from.y, 1);
  for (let n = 1; n <= 12; n++) await mouse('mouseMoved', from.x + ((last.x - from.x) * n) / 12, from.y, 1);
  await mouse('mouseReleased', last.x, from.y); await sleep(500);
  const after = await order();
  check('dragging the first card of the hand to the far end puts it last and keeps the others in order', after.length === before.length && after.at(-1) === before[0] && after.slice(0, -1).join() === before.slice(1).join(), JSON.stringify({ before, after }));
  // foil in three more foilPlaces: while a foil card is carried, on top of a pile, and in the order window
  await mouse('mouseMoved', 5, 5); await ev("document.getElementById('new-game').click()"); await sleep(500);
  for (let n = 0; n < 15 && !(await ev("Boolean(document.querySelector('#hand > .card.foil'))")); n++) { await ev("document.getElementById('new-game').click()"); await sleep(500); } // (a new hand of seven: a hand with many cards overlaps too much to press the one wanted)
  const foilAt = await ev("(() => { const cards = [...document.querySelectorAll('#hand > .card')]; return cards.findIndex((c) => c.classList.contains('foil')); })()");
  await raise(foilAt);
  // (it waits for the hand to settle with the foil card under the press point, and then for the carried picture: on a busy machine a fixed wait was too short)
  let foilFrom = null;
  for (let n = 0; n < 20; n++) {
    foilFrom = await cardAt(foilAt, 12); // (the left edge: the next card covers the middle of a card of the hand)
    if (foilFrom && (await ev(`document.elementFromPoint(${foilFrom.x}, ${foilFrom.y})?.closest('.card')?.classList.contains('foil') === true`))) break;
    await sleep(100);
  }
  await mouse('mousePressed', foilFrom.x, foilFrom.y, 1);
  for (let n = 1; n <= 8; n++) await mouse('mouseMoved', foilFrom.x, foilFrom.y - n * 25, 1);
  const carriedFoil = await waitFor(async () => (await ev("Boolean(document.querySelector('.drag-ghost .foil-full'))")) || null, 3000, 50);
  check('a foil card carried by the pointer is still foil (its picture has the foil layer)', Boolean(carriedFoil), JSON.stringify({ foilAt, foilFrom, ghost: await ev("Boolean(document.querySelector('.drag-ghost'))"), dragging: await ev("document.body.classList.contains('dragging-card')"), under: await ev(`document.elementFromPoint(${foilFrom?.x}, ${foilFrom?.y})?.className ?? null`), hover: await ev("!document.getElementById('card-hover')?.hidden") }));
  await mouse('mouseReleased', foilFrom.x, foilFrom.y - 200); await sleep(300);
  const foilPlaces = await ev(`(async () => {
    const piles = await import('/src/pile-stack.js'); const orders = await import('/src/order-window.js');
    const button = document.createElement('button'); document.body.append(button); const pile = piles.mountPileStack(button, { zone: 'graveyard', label: 'Graveyard' });
    const top = { i: '7673784e-db4b-43a1-8d55-1bb9fc1e284f', n: 'Lightning Bolt' };
    pile.update({ count: 2, top: { ...top, foil: true } }); const foilTop = button.querySelectorAll('.stack-face .foil-full').length;
    pile.update({ count: 2, top }); const plainTop = button.querySelectorAll('.stack-face .foil-full').length;
    button.remove();
    orders.openOrderWindow({ title: 'Test', note: '', cards: [{ uid: 'a', ...top, foil: true }, { uid: 'b', ...top }], onDone: () => {} });
    const inOrder = [...document.querySelectorAll('.order-card')].map((c) => c.querySelectorAll('.foil-full').length);
    document.querySelector('.order-overlay, .details-overlay, [class*="order"] button')?.click();
    return { foilTop, plainTop, inOrder };
  })()`);
  check('the top card of a pile is foil when the card is, and not when it is not', foilPlaces.foilTop === 1 && foilPlaces.plainTop === 0, JSON.stringify(foilPlaces));
  check('in the order window a foil card has the foil layer and a plain one has none', JSON.stringify(foilPlaces.inOrder) === '[1,0]', JSON.stringify(foilPlaces));
  { // the notes beside it explain the keywords the card does not print (Kevin, 2026-11-25): Serra Angel's Flying and Vigilance
    for (const type of ['rawKeyDown', 'keyUp']) await browser.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await mouse('mouseMoved', 5, 5); await sleep(300);
    for (let n = 0; n < 60 && !(await ev(`[...document.querySelectorAll('#hand > .card')].some((c) => /^Serra Angel/.test(c.getAttribute('aria-label')))`)); n++) { await ev("document.getElementById('draw').click()"); await sleep(60); } // (draws until one comes: 4 in the deck)
    const index = await ev(`[...document.querySelectorAll('#hand > .card')].findIndex((c) => /^Serra Angel/.test(c.getAttribute('aria-label')))`);
    await ev(`(() => { const c = [...document.querySelectorAll('#hand > .card')][${index}]; const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: Math.min(r.y + 20, innerHeight - 20) })); })()`); await sleep(200);
    await ev(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === 'Play')?.click()`); await sleep(400); // (on the battlefield nothing overlaps it)
    const p = await ev(`(() => { const c = [...document.querySelectorAll('#battlefield > .card')].find((x) => /^Serra Angel/.test(x.getAttribute('aria-label'))); const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    await key('rawKeyDown', 'Alt', 1); await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x + 1, y: p.y }); await sleep(300); // (Alt held while the pointer is on the card)
    const notes = await ev("[...document.querySelectorAll('#card-hover-notes .hover-note')].map((r) => [r.querySelector('strong').textContent, r.querySelector('p')?.textContent ?? '', Boolean(r.querySelector('.mana-icon'))])");
    await key('keyUp', 'Alt', 0); await sleep(150);
    check('the larger picture of Serra Angel shows what Flying and Vigilance mean, each with its icon', index >= 0 && notes.some(([n, t, i]) => n === 'Flying' && /flying or reach/.test(t) && i) && notes.some(([n, t, i]) => n === 'Vigilance' && /tap/.test(t) && i), JSON.stringify(notes));
  }
  // ---- docking the control bar under the stack (Kevin, 2026-11-26: it was hard): drag it out onto the battlefield, then let go just left of the rail near the
  // window's bottom corner; it docks at the bottom of the rail, under the stack ----
  const barSpot = async () => ev(`(() => { const bar = document.querySelector('.actions-panel'); const rail = document.querySelector('.tool-dock[data-dock="rail"]'); const kids = [...rail.children].filter((c) => !c.hidden && c.offsetParent !== null && !c.classList.contains('dock-drop-line')); return { docked: bar.classList.contains('tool-docked') && rail.contains(bar), last: kids.at(-1) === bar }; })()`);
  await drag(await rectOf('#bar-grip'), { x: 500, y: 400 });
  const floated = await barSpot();
  const rail = await rectOf('.tool-dock[data-dock="rail"]');
  await drag(await rectOf('#bar-grip'), { x: rail.x - 30, y: rail.bottom - 20 });
  const docked = await barSpot();
  check('the control bar dragged out floats, and let go just left of the rail near the bottom corner it docks under the stack', !floated.docked && docked.docked && docked.last, JSON.stringify({ floated, docked }));
  // ---- table controls from the 2026-11-26 feedback (step 3), one check each ----
  await mouse('mouseMoved', 5, 5); await ev("document.getElementById('new-game').click()"); await sleep(600);
  const handCount = () => ev("document.querySelectorAll('#hand > .card').length");
  { const n0 = await handCount(); const d = await rectOf('#draw'); await browser.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: d.cx, y: d.cy, button: 'right', buttons: 2, clickCount: 1 }); await browser.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: d.cx, y: d.cy, button: 'right', buttons: 0, clickCount: 1 });
    await waitFor(async () => ((await handCount()) === n0 + 3) || null, 4000).catch(() => {});
    check('a right-click on Draw draws 3', (await handCount()) === n0 + 3, String(await handCount())); }
  { const label = () => ev("document.querySelector('#next-step .act-label').textContent");
    const was = await label(); await ev("document.getElementById('next-step').click()"); await sleep(100);
    check('Next step moves from Untap to Upkeep', was === 'Untap »' && (await label()) === 'Upkeep »', `${was} / ${await label()}`); }
  { await mouse('mouseMoved', 5, 5); await sleep(300);
    const height = () => ev("document.querySelector('#hand > .card').getBoundingClientRect().height");
    const h0 = await height();
    await ev("(() => { const s = document.getElementById('hand-size'); s.value = '130'; s.dispatchEvent(new Event('input')); })()"); await sleep(700);
    const h1 = await height();
    check('Card size 130% makes the hand cards about 30% taller', Math.abs(h1 / h0 - 1.3) < 0.05, `${h0} -> ${h1}`);
    await ev("(() => { const s = document.getElementById('hand-size'); s.value = '100'; s.dispatchEvent(new Event('input')); })()"); await sleep(500); }
  { await ev("document.getElementById('settings-button').click()"); await sleep(200);
    await ev("document.getElementById('settings-eye').click()"); await sleep(200);
    const hiddenNow = await ev("document.getElementById('settings-menu').hidden && !document.getElementById('settings-peek').hidden");
    await ev("document.getElementById('settings-peek').click()"); await sleep(200);
    check('the eye in Settings hides it and the pill brings it back', hiddenNow && !(await ev("document.getElementById('settings-menu').hidden")));
    await browser.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(200); }
  { const a = await raise(1); const b = await cardAt(5);
    await browser.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: a.x, y: a.y, button: 'left', buttons: 1, clickCount: 1, modifiers: 8 });
    for (let n = 1; n <= 10; n++) await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a.x + ((b.x - a.x) * n) / 10, y: a.y, button: 'none', buttons: 1, modifiers: 8 });
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: b.x, y: a.y, button: 'left', buttons: 0, clickCount: 1, modifiers: 8 }); await sleep(200);
    const picked = await ev("document.querySelectorAll('#hand > .card.selected').length");
    check('Shift and a drag across the hand from a card picks the cards it crosses', picked >= 4, String(picked)); }
  // ---- step 4 of the 2026-11-26 feedback: the turn piece and the stack move like the control bar; the stack folds ----
  { const where = () => ev("(() => { const p = document.getElementById('turn-piece'); const r = p.getBoundingClientRect(); return { inBar: p.parentElement.id === 'game-bar', floating: p.classList.contains('floating'), top: r.top, left: r.left }; })()");
    await drag(await rectOf('#turn-grip'), { x: 500, y: 420 });
    const out = await where();
    await drag(await rectOf('#turn-grip'), { x: 300, y: 20 });
    const back = await where();
    check('the turn dragged by its grip floats where it is let go, and dragged onto the top bar it goes back', !out.inBar && out.floating && out.top > 300 && back.inBar && !back.floating, JSON.stringify({ out, back })); }
  { const stackState = () => ev("(() => { const w = document.getElementById('stack-window'); const r = w.getBoundingClientRect(); return { docked: w.classList.contains('tool-docked'), folded: w.dataset.folded, listShown: !w.querySelector('.stack-list').hidden, h: r.height, left: r.left }; })()");
    const before = await stackState();
    await click('#stack-window .stack-grip');
    const folded = await stackState();
    await click('#stack-window .stack-grip');
    check('a click on the stack title folds it to its title and a second click opens it', before.listShown && folded.folded === 'true' && !folded.listShown && folded.h < before.h && (await stackState()).listShown, JSON.stringify({ before, folded }));
    await drag(await rectOf('#stack-window .stack-grip'), { x: 450, y: 300 });
    const floated = await stackState();
    // (Kevin, 2026-11-28) let go at the left edge it attaches there, and its title folds it INTO the side: a narrow tab, the arrow pointing across
    await drag(await rectOf('#stack-window .stack-grip'), { x: 4, y: 300 });
    const side = await ev("document.getElementById('stack-window').dataset.dock");
    await click('#stack-window .stack-grip');
    const tab = await ev("(() => { const w = document.getElementById('stack-window'); const r = w.getBoundingClientRect(); return { w: r.width, h: r.height, left: r.left, writing: getComputedStyle(w.querySelector('.stack-title')).writingMode, arrow: getComputedStyle(w.querySelector('.stack-grip'), '::after').rotate }; })()");
    if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-stack-side.png');
    await click('#stack-window .stack-grip');
    check('attached to the left side, the stack folds into it as a narrow tab with its title down it, and opens again', side === 'left' && tab.w < 50 && tab.left === 0 && tab.writing === 'vertical-rl' && tab.arrow === '-45deg' && (await stackState()).listShown, JSON.stringify({ side, tab }));
    const rail = await rectOf('.tool-dock[data-dock="rail"]');
    await drag(await rectOf('#stack-window .stack-grip'), { x: rail.cx, y: rail.y + 60 });
    const redocked = await stackState();
    check('the stack dragged by its title floats out of the rail, and dropped on the rail it docks again', !floated.docked && floated.listShown && floated.left < rail.x && redocked.docked, JSON.stringify({ floated, redocked }));
    // (Kevin, 2026-11-28: very hard to put the stack back above the control bar) let go over the top half of the bar: it docks right above it
    await drag(await rectOf('#stack-window .stack-grip'), { x: 450, y: 300 });
    const barBox = await rectOf('.tool-dock[data-dock="rail"] > .actions-panel');
    if (barBox) await drag(await rectOf('#stack-window .stack-grip'), { x: barBox.cx, y: barBox.y + 6 });
    const order = await ev("[...document.querySelector('.tool-dock[data-dock=\"rail\"]').children].filter((c) => c.classList.contains('tool-docked')).map((c) => c.id || c.className.split(' ')[0])");
    check('let go over the top of the docked control bar, the stack docks right above it', Boolean(barBox) && order.indexOf('stack-window') === order.length - 2 && /actions-panel/.test(order.at(-1)), JSON.stringify(order)); }
  // (Kevin, 2026-11-28) the handle along the bottom of a docked tool sets its height; a double click gives it back its own
  { const height = () => ev("Math.round(document.getElementById('history-bar').getBoundingClientRect().height)");
    if (!(await ev("document.getElementById('history-bar').classList.contains('tool-docked')"))) { const rail = await rectOf('.tool-dock[data-dock="rail"]'); await drag(await rectOf('.history-head'), { x: rail.cx, y: rail.y + 8 }); } // (it floats since an earlier check: back into the rail, at the top)
    if ((await ev("document.getElementById('history-bar').dataset.open")) !== 'true') await click('.history-head');
    const was = await height();
    const handle = await rectOf('.dock-resize[data-tool="history"]');
    if (handle) await drag(handle, { x: handle.cx, y: handle.cy + 60 });
    const taller = await height();
    if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-dock-resize.png');
    if (handle) { const again = await rectOf('.dock-resize[data-tool="history"]'); await mouse('mouseMoved', again.cx, again.cy); await browser.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: again.cx, y: again.cy, button: 'left', buttons: 1, clickCount: 2 }); await browser.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: again.cx, y: again.cy, button: 'left', buttons: 0, clickCount: 2 }); await sleep(150); }
    check('dragging the edge under the history makes it 60 px taller, and a double click gives it its own height back', Boolean(handle) && Math.abs(taller - was - 60) <= 3 && (await height()) === was, JSON.stringify({ handle, was, taller, after: await height(), sized: await ev("document.getElementById('history-bar').className + ' ' + localStorage.getItem('overloaded.dockHeights')"), under: handle ? await ev(`(() => { const e = document.elementFromPoint(${handle.cx}, ${handle.cy}); return e ? e.tagName + '.' + e.className : 'none'; })()`) : '' })); }
  // ---- (Kevin, 2026-12-02) several picked battlefield cards move together, and the cards of a pile window are rearranged by dragging inside it ----
  { await mouse('mouseMoved', 5, 5); await ev("document.getElementById('new-game').click()"); await sleep(500);
    const pressItem = async (text) => { const p = await ev(`(() => { const b = [...document.querySelectorAll('.card-menu [role="menuitem"]')].filter((x) => !x.closest('[hidden]')).find((x) => x.textContent.replace(String.fromCharCode(0x25b8), '').trim() === ${JSON.stringify(text)}); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`); if (!p) return false; await mouse('mouseMoved', p.x, p.y); await sleep(120); await mouse('mousePressed', p.x, p.y, 1); await mouse('mouseReleased', p.x, p.y); await sleep(250); return true; };
    const menuOn = (selector) => ev(`(() => { const c = document.querySelector(${JSON.stringify(selector)}); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 })); return true; })()`);
    const shiftClick = async (p) => { await browser.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', buttons: 1, clickCount: 1, modifiers: 8 }); await browser.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', buttons: 0, clickCount: 1, modifiers: 8 }); await sleep(150); };
    // three cards of the hand onto the battlefield with the hand's group menu
    const a = await raise(1); await mouse('mousePressed', a.x, a.y, 1); await mouse('mouseReleased', a.x, a.y); await sleep(150);
    await shiftClick(await raise(3)); await shiftClick(await raise(5));
    await menuOn('#hand > .card.selected'); await sleep(150); await pressItem('Play'); await sleep(300);
    const played = await ev("[...document.querySelectorAll('#battlefield > .card')].map((c) => c.dataset.uid)");
    // pick them all with a rectangle over the battlefield, then Move to > Graveyard on one of them
    const field = await rectOf('#battlefield');
    await mouse('mouseMoved', field.x + field.w - 6, field.y + field.h - 6); await mouse('mousePressed', field.x + field.w - 6, field.y + field.h - 6, 1);
    for (let n = 1; n <= 8; n++) { await mouse('mouseMoved', field.x + field.w - 6 - ((field.w - 10) * n) / 8, field.y + field.h - 6 - ((field.h - 10) * n) / 8, 1); await sleep(20); }
    await mouse('mouseReleased', field.x + 4, field.y + 4); await sleep(200);
    const picked = await ev("document.querySelectorAll('#battlefield > .card.picked, #battlefield > .card.selected').length");
    await menuOn(`#battlefield > .card[data-uid="${played[0]}"]`); await sleep(150);
    await pressItem('Move to'); await pressItem('Graveyard'); await sleep(300);
    const left = await ev("document.querySelectorAll('#battlefield > .card').length");
    const inGraveyard = await ev("document.querySelector('#pile-graveyard')?.dataset.count ?? document.querySelector('#pile-graveyard .stack-count')?.textContent");
    check('several picked battlefield cards: Move to > Graveyard moves all of them, not one', played.length >= 2 && picked === played.length && left === 0 && String(inGraveyard).trim() === String(played.length), JSON.stringify({ played: played.length, picked, left, inGraveyard, status: await ev("document.getElementById('status').textContent") }));
    // open the graveyard and drag its last card in front of the first, inside the window
    await mouse('mouseMoved', 5, 5); await ev("document.querySelector('#pile-graveyard').click()"); await sleep(400);
    const order = () => ev("[...document.querySelectorAll('#viewer-list .card')].map((c) => c.dataset.uid)");
    const before = await order();
    const cardBox = (uid) => rectOf(`#viewer-list .card[data-uid="${uid}"]`);
    const from = await cardBox(before.at(-1)); const to = await cardBox(before[0]);
    await mouse('mouseMoved', from.cx, from.cy); await mouse('mousePressed', from.cx, from.cy, 1);
    for (let n = 1; n <= 8; n++) { await mouse('mouseMoved', from.cx + ((to.x + 4 - from.cx) * n) / 8, from.cy + ((to.cy - from.cy) * n) / 8, 1); await sleep(25); }
    if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-reorder.png');
    await mouse('mouseReleased', to.x + 4, to.cy); await sleep(300);
    const after = await order();
    check('in the graveyard window, a card dragged in front of the first card moves there, and nothing leaves the window', after.length === before.length && after[0] === before.at(-1) && !(await ev("document.getElementById('viewer').hidden")), JSON.stringify({ before, after }));
    await ev("document.getElementById('viewer-close')?.click()"); await sleep(200); }
  // ---- (Kevin, 2026-12-02) the life options on the battlefield's right-click menu: Double my life ----
  { const lifeNow = () => ev("Number(document.getElementById('life').dataset.exact)");
    const was = await lifeNow();
    await ev("(() => { const b = document.getElementById('battlefield'); const r = b.getBoundingClientRect(); b.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width - 30, clientY: r.y + 30 })); })()"); await sleep(250);
    const item = async (text) => { const p = await ev(`(() => { const b = [...document.querySelectorAll('.card-menu [role="menuitem"]')].filter((x) => !x.closest('[hidden]')).find((x) => x.textContent.replace(String.fromCharCode(0x25b8), '').trim() === ${JSON.stringify(text)}); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`); if (!p) return false; await mouse('mouseMoved', p.x, p.y); await sleep(120); await mouse('mousePressed', p.x, p.y, 1); await mouse('mouseReleased', p.x, p.y); await sleep(250); return true; };
    const found = (await item('Life')) && (await item('Double my life'));
    check('Life > Double my life on the battlefield menu doubles the life total', found && (await lifeNow()) === was * 2, JSON.stringify({ found, was, now: await lifeNow() }));
    // ---- (Kevin, 2026-12-02) the library's Cascade and Get basic land ----
    const libraryMenu = () => ev("(() => { const p = document.getElementById('pile-library'); const r = p.getBoundingClientRect(); p.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 })); })()").then(() => sleep(300));
    await libraryMenu();
    const openedBox = await item('Cascade...');
    if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-numberbox.png');
    const asked = openedBox && (await ev("(() => { const box = document.querySelector('.number-box'); const fields = box ? [...box.querySelectorAll('input')] : []; if (fields.length !== 2) return false; fields[0].value = '2'; fields[1].value = '1'; box.requestSubmit(); return true; })()"));
    await sleep(1500);
    const shown = await ev("(() => { const w = document.querySelector('.reveal-spread'); const c = document.querySelector('.reveal-spread-controls'); if (!w || !c) return null; const hit = w.querySelector('.reveal-spread-card.hit'); const pile = [...w.querySelectorAll('.reveal-spread-card.passed')]; const lib = document.querySelector('#pile-library').closest('.pile-slot').getBoundingClientRect(); const h = hit?.getBoundingClientRect(); const p = pile.at(-1)?.getBoundingClientRect(); return { title: c.querySelector('.reveal-spread-label').textContent, hit: hit?.title ?? null, passed: pile.length, aboveLibrary: Boolean(h) && h.bottom <= lib.top + 1, pileRight: !p || (Boolean(h) && p.left >= h.right && p.bottom <= lib.top + 1), stacked: pile.length < 2 || Math.abs(pile[0].getBoundingClientRect().left - pile[1].getBoundingClientRect().left) < 5 }; })()");
    // a right click on the pile shows what is in it
    let peek = null;
    if (shown?.passed) { await ev("(() => { const n = [...document.querySelectorAll('.reveal-spread-card.passed')].at(-1); const r = n.getBoundingClientRect(); n.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + 10, clientY: r.y + 10 })); })()"); await sleep(200); peek = await ev("document.querySelectorAll('.reveal-pile-peek .reveal-spread-card').length"); await ev("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))"); await sleep(100); }
    check('the card found sits above the library, the others in one pile to its right, and a right click on the pile shows them', Boolean(shown?.aboveLibrary && shown.pileRight && shown.stacked) && (!shown.passed || peek === shown.passed) && (await ev("Boolean(document.querySelector('.reveal-spread'))")), JSON.stringify({ shown, peek }));
    if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-cascade.png');
    await ev("document.querySelector('.reveal-spread-controls .reveal-choice.yes')?.click()"); await sleep(900);
    const status = await ev("document.getElementById('status').textContent");
    check('Cascade asks for X and the times in one box, lays the cards out with the hit, and Cast casts it', asked && shown?.title === 'Cascading CMC < 2 (1/1)' && Boolean(shown.hit) && status.startsWith(`Cascading CMC < 2 (1/1): cast ${shown.hit}`) && !(await ev("Boolean(document.querySelector('.reveal-spread'))")), JSON.stringify({ asked, shown, status }));
    await libraryMenu();
    const basics = (await item('Get basic land')) && (await ev("[...document.querySelectorAll('.card-menu [role=\"menuitem\"]')].filter((x) => !x.closest('[hidden]')).map((x) => x.textContent.trim())"));
    check('Get basic land offers the commander colors (only Plains for a white commander)', Array.isArray(basics) && basics.includes('Plains') && !basics.includes('Forest') && !basics.includes('Island'), JSON.stringify(basics));
    await ev("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))"); await sleep(200); }
  // ---- (Kevin, 2026-12-02) a pile's count sits just below the pile, not on the card over its power and toughness ----
  for (let n = 0; n < 12 && !(await ev("Boolean(document.querySelector('#battlefield > .card .stack-count'))")); n++) {
    await ev("document.getElementById('draw').click()"); await sleep(120);
    await ev("(() => { const c = [...document.querySelectorAll('#hand > .card')].at(-1); if (!c) return; const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: Math.min(r.y + 20, innerHeight - 20) })); })()"); await sleep(200);
    await ev("[...document.querySelectorAll('.card-menu [role=\"menuitem\"]')].find((x) => x.textContent.trim() === 'Play')?.click()"); await sleep(250);
  }
  const badge = await ev("(() => { const b = document.querySelector('#battlefield > .card .stack-count'); if (!b) return null; const r = b.getBoundingClientRect(); const c = b.parentElement.getBoundingClientRect(); return { text: b.textContent, top: r.top, bottom: r.bottom, cardTop: c.top, cardBottom: c.bottom, above: b.classList.contains('above') }; })()");
  check('a pile shows its count just below it, or above it at the bottom edge of the board, never on the card', Boolean(badge) && /^[0-9]+x$/.test(badge.text) && (badge.above ? badge.bottom <= badge.cardTop : badge.top >= badge.cardBottom), JSON.stringify(badge));
  check('no page errors', (await ev('window.__errors || []')).length === 0);
  await closeAllBrowsers();
} finally {
  await closeAllBrowsers().catch(() => {});
  if (server) await server.close();
}
if (failures.length) { console.log(`\n${failures.length} of ${checks} history and select checks FAILED.`); process.exit(1); }
console.log(`All ${checks} history and select checks passed.`);
