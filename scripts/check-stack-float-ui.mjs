// Short browser check of the stack floating over the table (src/stack-float.js), on the solo page at 1366x768: a card added to the stack floats over the board with the
// number 1 and "The stack" under it, springing up (its bounce runs); a second card goes in front and the first hops back a step as number 2; the front card resolving lifts away
// with a ring; a card taken off by hand drops; a note floats without a number; the pointer over the pile fades it; Settings turns it off; reduced motion has no motion.
// One check per thing a player does. Run from the repo root: node scripts/check-stack-float-ui.mjs [--screenshot]
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('Floating stack checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }

const PORT = 5231;
const PAGE = `http://127.0.0.1:${PORT}/pages/solo/index.html`;
const SHOTS = process.argv.includes('--screenshot');
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) { failures.push(label); console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); } };

const TEXT = 'DECK:\n20 Lightning Bolt\n20 Llanowar Elves';
const cards = JSON.parse(readFileSync('frontend/public/data/cards.json', 'utf8'));
const parsed = parseDeckText(TEXT);
const preview = makePreview(parsed, matchDeck(buildCardIndex(cards), parsed.entries));
const built = buildSavedDeck(preview, { name: 'Float', text: TEXT });
if (!built.ok) { console.log('The test deck could not be built.'); process.exit(1); }
const art = (url) => ({ type: 'image/svg+xml', text: `<svg xmlns="http://www.w3.org/2000/svg" width="146" height="204"><rect width="146" height="204" fill="hsl(${parseInt(url.split('/').pop().slice(0, 4), 16) % 360},45%,40%)"/></svg>` });

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('stack-float-ui', { width: 1366, height: 768 });
  const ev = (expression) => browser.eval(expression);
  const motion = (value) => browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  await browser.fakeImages('https://cards.scryfall.io/*', art);
  await browser.fakeImages('https://backs.scryfall.io/*', null);
  await browser.goto(PAGE);
  await ev(`localStorage.clear(); localStorage.setItem('overloaded.deck', ${JSON.stringify(serializeDeck(built.deck))});`);
  await browser.goto(PAGE);
  await waitFor(async () => (await ev("!document.getElementById('game').hidden")) || null, 15000, 50);
  await motion('no-preference');

  const mouse = (x, y) => browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  const clickAt = async (x, y) => { await mouse(x, y); await browser.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await browser.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }); };
  const pick = async (text) => {
    const p = await ev(`(() => { const b = [...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === ${JSON.stringify(text)}); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    if (!p) return false;
    await clickAt(p.x, p.y); await sleep(60);
    return true;
  };
  const addFromHand = async (index) => {
    await ev(`(() => { const c = document.querySelectorAll('#hand > .card')[${index}]; const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: Math.min(r.y + 30, innerHeight - 20) })); })()`);
    await sleep(150);
    return pick('Add to the stack');
  };
  const button = (label) => ev(`[...document.querySelectorAll('#stack-window .stack-button')].find((b) => b.textContent === ${JSON.stringify(label)}).click()`);
  const pile = () => ev(`(() => { const l = document.querySelector('.stack-float'); if (!l || l.hidden) return null; const live = [...l.querySelectorAll('.sf-card:not(.leaving)')];
    return { cards: live.map((c) => ({ name: c.dataset.name ?? null, num: c.querySelector('.sf-num').hidden ? null : c.querySelector('.sf-num').textContent, i: c.style.getPropertyValue('--i'), note: c.classList.contains('sf-note') })),
      leaving: [...l.querySelectorAll('.sf-card.leaving')].map((c) => c.className), head: l.querySelector('.sf-head').hidden ? null : l.querySelector('.sf-head').textContent,
      anims: [...new Set(l.getAnimations({ subtree: true }).map((a) => a.animationName ?? a.transitionProperty))], near: l.classList.contains('near'), opacity: getComputedStyle(l).opacity }; })()`);
  const board = await ev(`(() => { const r = document.getElementById('battlefield').getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; })()`);
  await mouse(200, 300);

  check('nothing floats while the stack is empty', (await pile()) === null);

  // one card: it floats over the board's right side, number 1, the heading under it, springing up
  await addFromHand(0); await sleep(120);
  const first = await pile();
  check('a card added to the stack floats with the number 1 and "The stack"', first?.cards.length === 1 && first.cards[0].num === '1' && first.cards[0].i === '0' && first.head === 'The stack1 resolves first', JSON.stringify(first));
  check('it springs up (its bounce runs)', Boolean(first?.anims.includes('sf-arrive')), JSON.stringify(first?.anims));
  const where = await ev(`(() => { const r = document.querySelector('.stack-float .sf-pile').getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; })()`);
  check('it sits over the right side of the board, inside it', where.right <= board.right && where.left > board.left + (board.right - board.left) / 2 && where.top >= board.top && where.bottom <= board.bottom, JSON.stringify({ where, board }));
  if (SHOTS) { await sleep(40); await browser.screenshot('scratch-float-arrive.png'); }
  await sleep(800);
  const frontTop = await ev(`document.querySelector('.stack-float').style.top`); // (where it is set: the pile itself breathes up and down)

  // a second card: in front as 1, the first steps back as 2 and hops
  await addFromHand(1); await sleep(120);
  const two = await pile();
  check('a second card goes in front as 1 and the first steps back as 2', JSON.stringify(two?.cards.map((c) => [c.num, c.i])) === '[["2","1"],["1","0"]]', JSON.stringify(two?.cards));
  check('the one behind hops back with a bounce, and its number pops', Boolean(two?.anims.includes('sf-hop')) && Boolean(two?.anims.includes('sf-pop')), JSON.stringify(two?.anims));
  await sleep(800);
  check('the front card stays where it was', (await ev(`document.querySelector('.stack-float').style.top`)) === frontTop, frontTop);
  if (SHOTS) await browser.screenshot('scratch-float-two.png', { clip: { x: board.right - 260, y: board.top, width: 260, height: board.bottom - board.top, scale: 2 } });

  // Resolve top: the front card lifts away with a ring, the other comes forward as 1
  await button('Resolve top'); await sleep(100);
  const resolving = await pile();
  check('Resolve top lifts the front card away with a ring', resolving?.leaving.some((c) => /resolved/.test(c)) && resolving.anims.includes('sf-resolve') && resolving.anims.includes('sf-ring'), JSON.stringify(resolving));
  check('and the other comes forward as 1', JSON.stringify(resolving?.cards.map((c) => [c.num, c.i])) === '[["1","0"]]', JSON.stringify(resolving?.cards));
  if (SHOTS) await browser.screenshot('scratch-float-resolve.png', { clip: { x: board.right - 260, y: board.top, width: 260, height: board.bottom - board.top, scale: 2 } });
  await sleep(900);
  check('the resolved card is gone afterwards', (await ev(`document.querySelectorAll('.stack-float .sf-card').length`)) === 1);

  // a note floats too, without a number
  await button('Add note'); await sleep(60); await browser.send('Input.insertText', { text: 'Bolt the elf' }); await ev('document.activeElement.blur()'); await sleep(300);
  const noted = await pile();
  check('a note floats in front, with its words and no number', noted?.cards.length === 2 && noted.cards[1].note && noted.cards[1].num === null && (await ev(`document.querySelector('.stack-float .sf-note-words').textContent`)) === 'Bolt the elf', JSON.stringify(noted));

  // taken off by hand (Delete on the item): it drops
  await ev(`(() => { const li = [...document.querySelectorAll('#stack-window .stack-item')].find((x) => x.dataset.kind === 'card'); li.focus(); li.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true })); })()`); await sleep(80);
  const dropping = await pile();
  check('a card taken off by hand drops instead of lifting', dropping?.leaving.some((c) => /dropped/.test(c)) && dropping.anims.includes('sf-drop'), JSON.stringify(dropping));
  check('with only a note left, the heading goes (nothing resolves)', dropping?.head === null, JSON.stringify(dropping?.head));
  await button('Clear'); await sleep(900);
  check('a cleared stack floats nothing', (await pile()) === null);

  // the pointer over the pile fades it, so the cards under it show
  await addFromHand(0); await sleep(800);
  const middle = await ev(`(() => { const r = document.querySelector('.stack-float .sf-card').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  await mouse(middle.x - 4, middle.y); await mouse(middle.x, middle.y); await sleep(300);
  const faded = await pile();
  check('the pointer over it fades it', faded?.near === true && Number(faded.opacity) < 0.3, JSON.stringify({ near: faded?.near, opacity: faded?.opacity }));
  check('and the board under it still takes the pointer', (await ev(`document.elementFromPoint(${middle.x}, ${middle.y})?.closest('.stack-float') === null`)) === true);
  await mouse(200, 300); await sleep(300);
  check('moving off brings it back', (await pile())?.near === false);

  // Settings > Look & sound: "Stack over the table" off, with a real click on its row
  await ev("document.getElementById('settings-button').click()"); await sleep(200); await ev("document.getElementById('tab-look').click()"); await sleep(250);
  const row = await ev(`(() => { const box = document.getElementById('stack-float-on'); const r = box.getBoundingClientRect(); const row = box.closest('.set-row'); return { x: r.x + r.width / 2, y: r.y + r.height / 2, visible: r.width > 0 && r.height > 0, name: row?.querySelector('.set-name')?.textContent ?? null, on: box.checked }; })()`);
  check('Settings shows a "Stack over the table" switch, on', row.visible && row.name === 'Stack over the table' && row.on, JSON.stringify(row));
  await clickAt(row.x, row.y); await sleep(150);
  check('clicking it turns it off, keeps that, and the floating stack goes', (await ev(`localStorage.getItem('overloaded.stackFloat')`)) === 'off' && (await pile()) === null);
  await clickAt(row.x, row.y); await sleep(150);
  check('clicking it again brings it back', (await pile())?.cards.length === 1);
  await ev("document.getElementById('settings-close').click()"); await sleep(300);
  await button('Clear'); await sleep(900);

  // reduced motion: no springing, no breathing
  await motion('reduce');
  await addFromHand(0); await sleep(120);
  const still = await pile();
  check('under reduced motion nothing moves', still?.cards.length === 1 && still.anims.length === 0, JSON.stringify(still?.anims));
  await motion('no-preference');

  const errors = browser.logs.filter((line) => /exception|uncaught|error/i.test(line));
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally {
  await closeAllBrowsers();
  await server?.close();
}
if (failures.length) { console.log(`${failures.length} of ${checks} floating stack checks FAILED.`); process.exit(1); }
console.log(`All ${checks} floating stack checks passed.`);
