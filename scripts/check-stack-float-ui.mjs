// Short browser check of the stack floating over the table (src/stack-float.js), on the solo page at 1366x768 with the real mouse and keys, one check per thing a player does:
// a card put on the stack flies in from the hand and floats as 1 with the bar under it; a second goes in front; Resolve in the bar lifts the front card away; the more menu adds a
// note that is written in place; the pointer on a card behind thumbs through the pile; a right-click moves a card; a drag puts it in another place or, far to the side, takes it
// off; Alt and the arrow keys move one; Shift and a drag aims an arrow from a floating card; Alt shows the big picture; a card of the table dragged over the pile goes through it;
// the title folds the pile and moves it, as tall at the top as anywhere (kept after a reload; Put it back); in a short window the wheel looks deeper; an arrow from a card behind
// meets the middle of what shows of it; the pile breathes only up and down; Clear and Undo from the more menu; reduced motion. Since log entry 602 it is the only stack (the
// stack window is gone), so this check also has the window's checks that were not here yet: Resolve leaves the game alone, an arrow twice or onto its own card is refused,
// an arrow's own menu removes it, a hand card over an arrow hides it there, the stack holds 40; and what is new: the Fold key and the board menu's "Note on the stack...".
// Run from the repo root: node scripts/check-stack-float-ui.mjs [--screenshot]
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
  const open = async () => { await browser.goto(PAGE); await waitFor(async () => (await ev("!document.getElementById('game').hidden")) || null, 15000, 50); await sleep(200); };
  await browser.goto(PAGE);
  await ev(`localStorage.clear(); localStorage.setItem('overloaded.deck', ${JSON.stringify(serializeDeck(built.deck))});`);
  await open();
  await motion('no-preference');

  // ---- the real mouse and keys ----
  const send = (type, x, y, { buttons = 0, modifiers = 0, button = buttons ? 'left' : 'none' } = {}) => browser.send('Input.dispatchMouseEvent', { type, x, y, button, buttons, clickCount: 1, modifiers });
  const move = (x, y, options = {}) => send('mouseMoved', x, y, options);
  const clickAt = async (x, y, button = 'left') => { await move(x, y); await send('mousePressed', x, y, { button, buttons: button === 'left' ? 1 : 2 }); await send('mouseReleased', x, y, { button }); await sleep(60); };
  const drag = async (from, to, { modifiers = 0, steps = 10, before = null } = {}) => {
    await move(from.x, from.y); await sleep(40);
    await send('mousePressed', from.x, from.y, { buttons: 1, modifiers });
    for (let n = 1; n <= steps; n++) { await move(from.x + ((to.x - from.x) * n) / steps, from.y + ((to.y - from.y) * n) / steps, { buttons: 1, modifiers }); await sleep(16); }
    await sleep(120);
    const seen = before ? await before() : null;
    await send('mouseReleased', to.x, to.y, { button: 'left', modifiers });
    await sleep(80);
    return seen;
  };
  const key = async (keyName, code, vk, modifiers = 0, text = undefined) => { await browser.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key: keyName, code, windowsVirtualKeyCode: vk, modifiers, text }); await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: keyName, code, windowsVirtualKeyCode: vk, modifiers }); await sleep(80); };
  const alt = (type) => browser.send('Input.dispatchKeyEvent', { type, key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18, modifiers: type === 'keyUp' ? 0 : 1 });
  const pickMenu = async (text) => {
    const p = await ev(`(() => { const arrow = String.fromCharCode(0x25b8); const b = [...document.querySelectorAll('.card-menu [role="menuitem"]')].filter((x) => !x.closest('[hidden]')).find((x) => x.textContent.replace(arrow, '').trim() === ${JSON.stringify(text)}); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    if (!p) return false;
    await clickAt(p.x, p.y); await sleep(120);
    return true;
  };
  const menuLabels = () => ev(`(() => { const arrow = String.fromCharCode(0x25b8); return [...document.querySelectorAll('.card-menu [role="menuitem"]')].filter((x) => !x.closest('[hidden]')).map((x) => x.textContent.replace(arrow, '').trim()); })()`);
  const handMenu = async (name) => {
    await ev(`(() => { const c = [...document.querySelectorAll('#hand > .card')].find((x) => ${name ? `(x.getAttribute('aria-label') ?? '').startsWith(${JSON.stringify(name)})` : 'true'}); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: Math.min(r.y + 30, innerHeight - 20) })); })()`);
    await sleep(150);
  };
  const addFromHand = async () => { await handMenu(null); return pickMenu('Add to the stack'); };

  // ---- what shows ----
  const stackOrder = () => ev(`[...document.querySelectorAll('.stack-float .sf-card:not(.leaving)')].map((c) => c.dataset.id).reverse()`); // (the stack itself: the pile holds every item, the oldest first in the page, src/stack-float.js show)
  const fromMore = async (label) => { const b = await boxOf('.stack-float .sf-more'); await clickAt(b.x, b.y); await sleep(150); return pickMenu(label); }; // (a line of the more menu under the pile)
  const pile = () => ev(`(() => { const l = document.querySelector('.stack-float'); if (!l || l.hidden) return null; const live = [...l.querySelectorAll('.sf-card:not(.leaving)')].sort((a, b) => Number(a.style.getPropertyValue('--i')) - Number(b.style.getPropertyValue('--i')));
    return { ids: live.map((c) => c.dataset.id), cards: live.map((c) => ({ id: c.dataset.id, name: c.dataset.name ?? null, num: c.querySelector('.sf-num').hidden ? null : c.querySelector('.sf-num').textContent, i: c.style.getPropertyValue('--i'), note: c.classList.contains('sf-note'), rise: Number(c.style.getPropertyValue('--rise') || 0), cls: c.className })),
      leaving: [...l.querySelectorAll('.sf-card.leaving')].map((c) => c.className), count: l.querySelector('.sf-count').textContent, top: getComputedStyle(l.querySelector('.sf-top')).display === 'none' ? null : l.querySelector('.sf-top').textContent,
      hint: l.querySelector('.sf-more-hint').hidden ? null : l.querySelector('.sf-more-hint').textContent, resolveOn: !l.querySelector('.sf-resolve').disabled, cls: l.className,
      anims: [...new Set(l.getAnimations({ subtree: true }).map((a) => a.animationName ?? (a.id || null) ?? a.transitionProperty))], opacity: getComputedStyle(l).opacity }; })()`);
  const boxOf = (selector) => ev(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height }; })()`);
  const cardBox = (id) => boxOf(`.stack-float .sf-card[data-id="${id}"]`);
  const stripBox = (id) => boxOf(`.stack-float .sf-card[data-id="${id}"] .sf-strip`);
  const board = await boxOf('#battlefield');
  const away = () => move(300, 300);
  await away();

  // a creature on the battlefield (the arrow's target and the card dragged over the pile later)
  await handMenu('Llanowar Elves'); await pickMenu('Play'); await sleep(300);
  const elf = await boxOf('#battlefield > .card');
  check('nothing floats while the stack is empty', (await pile()) === null);

  // one card: it flies in from the hand and floats as 1, the bar under it
  await addFromHand(); await sleep(90);
  const first = await pile();
  check('a card put on the stack floats as 1, with the bar under it ("The stack", 1, Resolve)', first?.cards.length === 1 && first.cards[0].num === '1' && first.count === '1' && first.resolveOn, JSON.stringify(first));
  check('it flies in from the hand card', Boolean(first?.anims.includes('sf-fly')), JSON.stringify(first?.anims));
  const where = await boxOf('.stack-float .sf-pile');
  check('it sits over the right side of the board, inside it', where.right <= board.right && where.left > board.left + board.w / 2 && where.top >= board.top && where.bottom <= board.bottom, JSON.stringify({ where, board }));
  // it breathes up and down only, a little (Kevin, 2026-12-19: "remove the wobbling to the left and right, reduce floatyness up and down by 25%": it rose 5px and turned 0.6deg)
  const breath = await ev(`(() => { const a = document.querySelector('.stack-float .sf-pile').getAnimations().find((x) => x.animationName === 'sf-breathe'); return a ? a.effect.getKeyframes().map((k) => k.transform) : null; })()`);
  check('the pile breathes up and down only, 3.75px', Array.isArray(breath) && breath.every((frame) => !/rotate|translateX|skew/.test(frame)) && breath.some((frame) => /translateY\(-3\.75px\)/.test(frame)), JSON.stringify(breath));
  if (SHOTS) { await sleep(150); await browser.screenshot('scratch-float-fly.png'); }
  await sleep(800);
  const frontTop = await ev(`document.querySelector('.stack-float').style.top`);

  // a second card: in front as 1, the first steps back as 2
  await addFromHand(); await sleep(120);
  const two = await pile();
  check('a second card goes in front as 1 and the first steps back as 2, with a hop and a pop', JSON.stringify(two?.cards.map((c) => [c.num, c.i])) === '[["1","0"],["2","1"]]' && two.anims.includes('sf-hop') && two.anims.includes('sf-pop'), JSON.stringify(two));
  await sleep(800);
  check('the front card stays where it was', (await ev(`document.querySelector('.stack-float').style.top`)) === frontTop, frontTop);

  // Resolve in the bar: the front card lifts away with a ring, the other comes forward as 1
  const gameNow = () => ev(`({ hand: document.querySelectorAll('#hand > .card').length, table: document.querySelectorAll('#battlefield > .card').length })`);
  const gameBefore = await gameNow();
  const resolveButton = await boxOf('.stack-float .sf-resolve');
  await clickAt(resolveButton.x, resolveButton.y); await sleep(60);
  const resolving = await pile();
  check('Resolve in the bar lifts the front card away with a ring, and the other comes forward as 1', resolving?.leaving.some((c) => /resolved/.test(c)) && resolving.anims.includes('sf-resolve') && resolving.anims.includes('sf-ring') && JSON.stringify(resolving.cards.map((c) => c.num)) === '["1"]', JSON.stringify(resolving));
  check('...and the game is not touched: the hand and the table as they were (moved from the stack window\'s check)', JSON.stringify(await gameNow()) === JSON.stringify(gameBefore), JSON.stringify({ gameBefore, now: await gameNow() }));
  if (SHOTS) await browser.screenshot('scratch-float-resolve.png', { clip: { x: board.right - 300, y: board.top, width: 300, height: board.h, scale: 2 } });
  await sleep(900);

  // the more menu: Add note, written in place
  const moreButton = await boxOf('.stack-float .sf-more');
  await clickAt(moreButton.x, moreButton.y); await sleep(150);
  await pickMenu('Add note'); await sleep(100);
  await browser.send('Input.insertText', { text: 'Bolt the elf' });
  await key('Enter', 'Enter', 13, 0, '\r'); await sleep(200);
  const noted = await pile();
  check('the more menu adds a note in front, written in place, without a number', noted?.cards.length === 2 && noted.cards[0].note && noted.cards[0].num === null && (await ev(`document.querySelector('.stack-float .sf-note-words').textContent`)) === 'Bolt the elf' && (await ev(`document.activeElement?.classList.contains('sf-note')`)), JSON.stringify(noted));
  const elfX = (await stackOrder()).at(-1); // the card left from the start, now at the back

  // two more cards: [Z, Y, note, X]
  await addFromHand(); await sleep(300); await addFromHand(); await sleep(900);
  const [Z, Y] = await stackOrder();
  if (SHOTS) await browser.screenshot('scratch-float-four.png', { clip: { x: board.right - 300, y: board.top, width: 300, height: board.h, scale: 2 } });

  // the pointer on the card at the back thumbs through the pile: it rises so most of it shows
  const backStrip = await stripBox(elfX);
  await move(backStrip.x - 3, backStrip.y); await move(backStrip.x, backStrip.y); await sleep(600);
  const thumbed = await pile();
  const back = thumbed?.cards.find((c) => c.id === elfX);
  check('the pointer on a card behind lifts it so most of it shows', back?.rise > 0.2 && /hovered/.test(back.cls), JSON.stringify(back));
  if (SHOTS) await browser.screenshot('scratch-float-thumb.png', { clip: { x: board.right - 300, y: board.top, width: 300, height: board.h, scale: 2 } });

  // a right-click on it: its menu; Move to the front
  await clickAt(backStrip.x, backStrip.y, 'right'); await sleep(150);
  const labels = await menuLabels();
  await pickMenu('Move to the front'); await sleep(700);
  check('a right-click on a floating card opens its menu, and Move to the front puts it first', labels.includes('Move to the front') && labels.includes('Aim arrow...') && JSON.stringify(await stackOrder()) === JSON.stringify([elfX, Z, Y, (await stackOrder())[3]]), JSON.stringify({ labels, order: await stackOrder() }));
  const noteId = (await stackOrder())[3];

  // a drag: the front card carried up two steps lands two places back
  await away(); await sleep(400);
  const front = await cardBox(elfX);
  const stepPx = await ev(`(() => { const l = document.querySelector('.stack-float'); return Number(l.style.getPropertyValue('--step')) * l.querySelector('.sf-pile').getBoundingClientRect().height; })()`);
  await drag({ x: front.x, y: front.y + 20 }, { x: front.x + 6, y: front.y + 20 - 2 * stepPx - 4 }, { before: SHOTS ? () => browser.screenshot('scratch-float-drag.png', { clip: { x: board.right - 300, y: board.top, width: 300, height: board.h, scale: 2 } }) : null });
  await sleep(600);
  check('a card dragged up two steps goes two places back, the others making room', JSON.stringify(await stackOrder()) === JSON.stringify([Z, Y, elfX, noteId]), JSON.stringify(await stackOrder()));

  // a drag far to the side takes it off the stack
  const yStrip = await stripBox(Y);
  const offSeen = await drag({ x: yStrip.x, y: yStrip.y }, { x: yStrip.x - front.w * 2.2, y: yStrip.y + 20 }, { before: () => ev(`document.querySelector('.stack-float .sf-card[data-id="${Y}"]').classList.contains('off')`) });
  const offPile = await pile();
  check('a card dragged far to the side says it will go, and drops off the stack when let go', offSeen === true && offPile?.leaving.some((c) => /dropped/.test(c)) && !(await stackOrder()).includes(Y), JSON.stringify({ offSeen, offPile, order: await stackOrder() }));
  await sleep(800);

  // the keyboard: a click gives the front card the keys, Alt+Up moves it one place back
  const zBox = await cardBox(Z);
  await clickAt(zBox.x, zBox.y + 30); await sleep(100);
  await alt('rawKeyDown'); await key('ArrowUp', 'ArrowUp', 38, 1); await alt('keyUp'); await sleep(500);
  check('Alt+Up on a floating card moves it one place back, and it keeps the keys', JSON.stringify(await stackOrder()) === JSON.stringify([elfX, Z, noteId]) && (await ev(`document.activeElement?.dataset.id`)) === Z, JSON.stringify({ order: await stackOrder(), focus: await ev('document.activeElement?.dataset.id') }));

  // Delete on a floating card takes it off the stack, and only that: the page's own Delete (which acts on the card of the table under the pointer) never hears it
  const zNow = await cardBox(Z);
  await clickAt(zNow.x, zNow.y - zNow.h / 2 + 8); await sleep(100);
  await move(elf.x, elf.y); await sleep(150); // (the keys stay on the floating card; the pointer rests on the creature)
  const statusBefore = await ev(`document.getElementById('status').textContent`);
  const keysOn = await ev(`document.activeElement?.dataset.id ?? null`);
  await key('Delete', 'Delete', 46); await sleep(400);
  const afterDelete = { keysOn, order: await stackOrder(), status: await ev(`document.getElementById('status').textContent`), creatures: await ev(`document.querySelectorAll('#battlefield > .card').length`) };
  check('Delete on a floating card takes it off the stack, and not the card of the table the pointer rests on', keysOn === Z && JSON.stringify(afterDelete.order) === JSON.stringify([elfX, noteId]) && afterDelete.creatures === 1 && afterDelete.status === statusBefore, JSON.stringify({ afterDelete, statusBefore }));
  await fromMore('Undo'); await sleep(500); // (Z back for the steps below)

  // Shift and a drag from the front card to the creature: an arrow from the floating card
  await away(); await sleep(300);
  const xBox = await cardBox(elfX);
  await drag({ x: xBox.x, y: xBox.y }, { x: elf.x, y: elf.y }, { modifiers: 8 }); await sleep(200);
  const arrowStart = await ev(`(() => { const d = document.querySelector('.stack-arrows .stack-arrow .stack-arrow-line')?.getAttribute('d') ?? ''; const m = /^M ([\\d.]+) ([\\d.]+)/.exec(d); return m ? { x: Number(m[1]), y: Number(m[2]) } : null; })()`);
  check('Shift+drag from a floating card to a creature draws an arrow that starts at the floating card', (await ev(`document.querySelectorAll('.stack-arrows .stack-arrow').length`)) === 1 && arrowStart && arrowStart.x >= xBox.left - 4 && arrowStart.x <= xBox.right + 4 && arrowStart.y >= xBox.top - 4 && arrowStart.y <= xBox.bottom + 4, JSON.stringify({ arrowStart, xBox }));
  if (SHOTS) await browser.screenshot('scratch-float-arrow.png');
  // (moved from the stack window's check, log entry 602) the same arrow again, or one onto its own card, is refused
  await drag({ x: xBox.x, y: xBox.y }, { x: elf.x, y: elf.y }, { modifiers: 8 }); await sleep(200);
  const twice = await ev(`document.getElementById('status').textContent`);
  await drag({ x: xBox.x, y: xBox.y }, { x: xBox.x + 4, y: xBox.y + 24 }, { modifiers: 8 }); await sleep(200);
  check('an arrow onto the same card twice, or onto its own card, is refused', (await ev(`document.querySelectorAll('.stack-arrows .stack-arrow').length`)) === 1 && /Already there/.test(twice), JSON.stringify({ twice, now: await ev(`document.getElementById('status').textContent`) }));
  // a right click on the arrow: its own menu, Remove takes it away, and Undo in the more menu brings it back
  await away(); await sleep(200);
  // (a stretch of the arrow that shows: this one runs up the board's edge and along its top to the elf, partly under the top bar)
  const mid = await ev(`(() => { const p = document.querySelector('.stack-arrows .stack-arrow-hit'); for (let s = 20; s < p.getTotalLength(); s += 4) { const q = p.getPointAtLength(s); if (document.elementFromPoint(q.x, q.y) === p) return { x: q.x, y: q.y }; } return null; })()`);
  if (mid) { await clickAt(mid.x, mid.y, 'right'); await sleep(150); }
  const arrowLines = await menuLabels();
  const removed = (await pickMenu('Remove')) && (await ev(`document.querySelectorAll('.stack-arrows .stack-arrow').length`)) === 0;
  await fromMore('Undo'); await sleep(300);
  check('right-clicking an arrow offers Remove, and it takes the arrow away; Undo brings it back', JSON.stringify(arrowLines) === '["Remove"]' && removed && (await ev(`document.querySelectorAll('.stack-arrows .stack-arrow').length`)) === 1, JSON.stringify({ mid, arrowLines, removed }));
  // (Kevin, 2026-12-09, log entry 484: arrows never over the page's controls, "especially my hand") a hand card moved over a shown stretch of the arrow hides it there, and a
  // press there reaches the hand card, not the arrow (the search is retried: an arrow Undo just brought back may not be drawn yet)
  const findUnder = () => ev(`(async () => {
    const card = document.querySelector('#hand > .card');
    if (!card) return { card: false };
    const hand = card.getBoundingClientRect();
    let at = null;
    for (const each of document.querySelectorAll('.stack-arrows .stack-arrow-hit')) { for (let s = 20; s < each.getTotalLength() && !at; s += 4) { const p = each.getPointAtLength(s); if (p.y < hand.top - 40 && document.elementFromPoint(p.x, p.y) === each) at = { x: p.x, y: p.y }; } }
    if (!at) return { at };
    const before = document.elementFromPoint(at.x, at.y)?.className?.baseVal ?? null;
    card.style.translate = (at.x - hand.left - hand.width / 2) + 'px ' + (at.y - hand.top - hand.height / 2) + 'px';
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))); await new Promise((done) => setTimeout(done, 60));
    const r = card.getBoundingClientRect();
    const cut = [...document.querySelectorAll('.stack-arrows mask path[fill="#000000"]')].map((path) => path.getAttribute('d')).join(' ');
    const box = 'M ' + Math.round(r.left) + ' ' + Math.round(r.top) + ' H ' + Math.round(r.right);
    return { at, before, cutHasCard: cut.includes(box), onTop: document.elementFromPoint(at.x, at.y)?.closest('#hand > .card') === card };
  })()`);
  let under = await findUnder();
  for (let tries = 0; tries < 20 && under && under.at === null; tries++) { await sleep(100); under = await findUnder(); }
  await ev(`document.querySelector('#hand > .card').style.translate = ''`); await sleep(100);
  check('a hand card over an arrow hides it there, and a press there reaches the card, not the arrow', under?.before === 'stack-arrow-hit' && under.cutHasCard && under.onTop, JSON.stringify(under));

  // an arrow from a card behind meets the middle of the part of it that shows, also with the pointer on that card (Kevin, 2026-12-19: "as more cards cram the stack, it
  // becomes difficult to know which one its pointing to ... maybe arrow can point to the middle of whats seen"; with the pointer on it, it used to meet the whole card's middle)
  const arrowIds = () => ev(`[...document.querySelectorAll('.stack-arrows .stack-arrow')].map((g) => g.dataset.id)`);
  const knownArrows = await arrowIds();
  const zStrip = await stripBox(Z);
  await drag({ x: zStrip.x, y: zStrip.y }, { x: elf.x, y: elf.y }, { modifiers: 8 }); await sleep(200);
  const zArrow = (await arrowIds()).find((id) => !knownArrows.includes(id));
  const ARROW_AT = `(() => { const d = document.querySelector('.stack-arrows .stack-arrow[data-id="${zArrow}"] .stack-arrow-line')?.getAttribute('d') ?? ''; const m = /^M ([\\d.]+) ([\\d.]+)/.exec(d);
    const card = (id) => document.querySelector('.stack-float .sf-card[data-id="' + id + '"]').getBoundingClientRect(); const z = card('${Z}'); const front = card('${elfX}');
    return m ? { y: Number(m[2]), top: Math.round(z.top), shows: Math.round(front.top), middle: Math.round((z.top + front.top) / 2) } : null; })()`;
  await away(); await sleep(700);
  const atRest = await ev(ARROW_AT);
  check('an arrow from a card behind starts in the middle of the part of it that shows', Boolean(zArrow) && atRest && Math.abs(atRest.y - atRest.middle) <= 3, JSON.stringify({ zArrow, atRest }));
  await move(zStrip.x, zStrip.y); await sleep(700);
  const pointedAt = await ev(ARROW_AT);
  check('with the pointer on that card, the arrow starts in the middle of what shows of it, not behind the card in front', pointedAt && Math.abs(pointedAt.y - pointedAt.middle) <= 3 && pointedAt.y < pointedAt.shows - 8, JSON.stringify(pointedAt));

  // Alt over a floating card: the big picture
  await move(xBox.x, xBox.y + 10); await sleep(300);
  await alt('rawKeyDown'); await sleep(250);
  check('holding Alt over a floating card shows its big picture', await ev(`(() => { const b = document.getElementById('card-hover'); return Boolean(b) && !b.hidden && b.getBoundingClientRect().width > 50; })()`));
  await alt('keyUp'); await sleep(100);

  // a card of the table dragged over the pile: the pile fades and lets it through, and it lands there
  await away(); await sleep(300);
  const pileMid = await boxOf('.stack-float .sf-pile');
  const midDrag = await drag({ x: elf.x, y: elf.y }, { x: pileMid.x, y: pileMid.y }, { steps: 14, before: () => ev(`({ dragging: document.body.classList.contains('dragging-card'), opacity: Number(getComputedStyle(document.querySelector('.stack-float')).opacity), through: document.elementFromPoint(${Math.round(pileMid.x)}, ${Math.round(pileMid.y)})?.closest('.stack-float') === null })`) });
  await sleep(400);
  const landed = await boxOf('#battlefield > .card');
  check('a card of the table dragged over the pile goes through it: the pile fades and the card lands there', midDrag?.dragging && midDrag.opacity < 0.3 && midDrag.through && Math.hypot(landed.x - pileMid.x, landed.y - pileMid.y) < landed.w, JSON.stringify({ midDrag, landed, pileMid }));
  await sleep(300);

  // the title: a click folds the pile into its bar (which shows the top card's name), another unfolds it
  const titleBox = await boxOf('.stack-float .sf-title');
  await clickAt(titleBox.x, titleBox.y); await sleep(700);
  const foldedNow = await pile();
  const xName = foldedNow?.cards[0]?.name;
  check('a click on the title folds the pile into its bar, which names the top card', /folded/.test(foldedNow?.cls) && foldedNow.top === xName && (await ev(`getComputedStyle(document.querySelector('.stack-float .sf-card')).opacity`)) === '0', JSON.stringify(foldedNow));
  if (SHOTS) await browser.screenshot('scratch-float-folded.png', { clip: { x: board.right - 300, y: board.top, width: 300, height: board.h, scale: 2 } });
  await clickAt(titleBox.x, titleBox.y); await sleep(700);
  check('another click unfolds it', !/folded/.test((await pile())?.cls) && (await ev(`getComputedStyle(document.querySelector('.stack-float .sf-card')).opacity`)) === '1');
  // (log entry 602) the key "Fold or unfold the stack" (no key by default: J here, set as Settings > Keybinds would) folds the pile and opens it again; it opened the stack window before
  await ev(`window.dispatchEvent(new StorageEvent('storage', { key: 'overloaded.keybinds', newValue: JSON.stringify({ version: 1, binds: { stack: ['j', null] } }) }))`);
  await away(); await sleep(100);
  await key('j', 'KeyJ', 74, 0, 'j'); await sleep(350);
  const keyFolded = /folded/.test((await pile())?.cls);
  await key('j', 'KeyJ', 74, 0, 'j'); await sleep(350);
  check('the "Fold or unfold the stack" key folds the pile and opens it again', keyFolded && !/folded/.test((await pile())?.cls), JSON.stringify({ keyFolded }));

  // the title dragged to the top left: the pile moves and stops with its back card at the board's top, just as tall (Kevin, 2026-12-19: "make the new stack ui height
  // consistent. i dont like how the height adjusts too much based on the vertical position"; up against the top it used to squeeze until only the front card stood)
  const SPAN = `(() => { const l = document.querySelector('.stack-float'); const h = l.querySelector('.sf-pile').offsetHeight; const step = Number(l.style.getPropertyValue('--step'));
    const standing = [...l.querySelectorAll('.sf-card:not(.leaving):not(.deep):not(.tucked)')]; const back = Math.max(0, ...standing.map((c) => Number(c.style.getPropertyValue('--i'))));
    return { top: Math.round(parseFloat(l.style.top) - back * step * h), span: Math.round(back * step * h + h), standing: standing.length }; })()`;
  const leftBefore = await ev(`parseFloat(document.querySelector('.stack-float').style.left)`);
  const tallBefore = await ev(SPAN);
  await drag({ x: titleBox.x, y: titleBox.y }, { x: titleBox.x - 500, y: titleBox.y - 500 }); await sleep(600);
  const movedTo = await ev(`({ left: parseFloat(document.querySelector('.stack-float').style.left), top: parseFloat(document.querySelector('.stack-float').style.top) })`);
  const tallAfter = await ev(SPAN);
  check('dragging the title moves the pile; at the top it stops with its back card on the board, just as tall as before', movedTo.left < leftBefore - 400 && tallBefore.standing === 3 && tallAfter.standing === 3 && tallAfter.span === tallBefore.span && Math.abs(tallAfter.top - (board.top + 12)) <= 1, JSON.stringify({ movedTo, leftBefore, tallBefore, tallAfter }));

  // a window too short for the pile: only the front card stands, the bar says how many wait, and the wheel down looks deeper (it rolls the drum, as in the sketch)
  await browser.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 420, deviceScaleFactor: 1, mobile: false }); await sleep(600);
  const short = await pile();
  check('in a window too short for the pile, only the front card stands and the bar says how many wait', short?.hint === '2 more \u00b7 scroll' && short.cards.filter((c) => !/deep/.test(c.cls)).length === 1, JSON.stringify(short));
  const frontNow = await cardBox(elfX);
  await move(frontNow.x, frontNow.y); await sleep(100);
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: frontNow.x, y: frontNow.y, deltaX: 0, deltaY: -100 }); await sleep(500);
  const deeper = await pile();
  check('the wheel up over the pile looks deeper: the next card stands in front', deeper?.cards.find((c) => c.i === '0')?.id === Z, JSON.stringify(deeper?.cards));
  await away(); await sleep(1300);
  await browser.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false }); await sleep(600);

  // the more menu: Clear empties it and the bar stays a while; Undo brings it back
  await clickAt((await boxOf('.stack-float .sf-more')).x, (await boxOf('.stack-float .sf-more')).y); await sleep(150);
  await pickMenu('Clear'); await sleep(900);
  const cleared = await pile();
  check('Clear in the more menu empties the stack, and the bar stays a while saying so', (await stackOrder()).length === 0 && cleared?.cards.length === 0 && /emptied/.test(cleared.cls) && cleared.top === 'Empty', JSON.stringify(cleared));
  await clickAt((await boxOf('.stack-float .sf-more')).x, (await boxOf('.stack-float .sf-more')).y); await sleep(150);
  await pickMenu('Undo'); await sleep(300);
  check('and Undo there brings it back', (await stackOrder()).length === 3 && (await pile())?.cards.length === 3);

  // the drum (Kevin, 2026-12-19: "cap it to 10 items shown on the stack but allow scrolling through the stack ui, it should rotate like a front facing wheel"; of two sketches,
  // the drum, "you dont need to make the cards look as rotated"): twelve items, ten stand, each older one leaning back a little more; the wheel rolls the drum
  for (let n = 1; n <= 7; n++) {
    await clickAt((await boxOf('.stack-float .sf-more')).x, (await boxOf('.stack-float .sf-more')).y); await sleep(150);
    await pickMenu('Add note'); await sleep(100);
    await browser.send('Input.insertText', { text: `Note ${n}` });
    await key('Enter', 'Enter', 13, 0, '\r'); await sleep(150);
  }
  // an arrow to a card that will wait unseen (Kevin, 2026-12-19: "i have an arrow from card 1 to card 11 and since card 11 needs to be scrolled to be seen, the arrow points to the
  // stack box ui instead?"): Shift+drag from the third card from the back to the card behind it, then two more cards push that one to eleventh place
  const tenIds = await stackOrder();
  const [aimFrom, aimTo] = [tenIds[7], tenIds[8]]; // (two cards: the back item is a note, which an arrow can't point at)
  const fromStrip = await stripBox(aimFrom), toStrip = await stripBox(aimTo);
  const arrowsBefore = await arrowIds();
  await drag({ x: fromStrip.x, y: fromStrip.y }, { x: toStrip.x, y: toStrip.y }, { modifiers: 8 }); await sleep(200);
  const waitArrow = (await arrowIds()).find((id) => !arrowsBefore.includes(id));
  await away(); await sleep(300);
  await addFromHand(); await sleep(300); await addFromHand(); await sleep(900);
  const peekNow = await ev(`(() => { const c = document.querySelector('.stack-float .sf-card[data-id="${aimTo}"]'); const back = [...document.querySelectorAll('.stack-float .sf-card:not(.leaving)')].find((e) => e.style.getPropertyValue('--i') === '9');
    const s = c.querySelector('.sf-strip').getBoundingClientRect(); const d = document.querySelector('.stack-arrows .stack-arrow[data-id="${waitArrow}"] .stack-arrow-line')?.getAttribute('d') ?? '';
    const end = [...d.matchAll(/([\\d.]+) ([\\d.]+)/g)].map((m) => ({ x: Math.round(Number(m[1])), y: Math.round(Number(m[2])) })).at(-1) ?? null; const bar = document.querySelector('.stack-float .sf-bar').getBoundingClientRect();
    return { peek: c.classList.contains('peek'), opacity: Number(getComputedStyle(c).opacity), stripTop: Math.round(s.top), stripBottom: Math.round(s.bottom), backTop: Math.round(back.getBoundingClientRect().top), end, barTop: Math.round(bar.top) }; })()`);
  check('an arrow to a card waiting past the tenth: that card peeks out over the back card, on the board, and the arrow ends there, not at the bar', Boolean(waitArrow) && peekNow.peek && peekNow.opacity > 0.5 && peekNow.stripBottom <= peekNow.backTop + 4 && peekNow.stripTop >= board.top - 2 && peekNow.end !== null && peekNow.end.y >= peekNow.stripTop - 4 && peekNow.end.y <= peekNow.stripBottom + 4, JSON.stringify({ waitArrow, boardTop: board.top, ...peekNow }));
  if (SHOTS) await browser.screenshot('scratch-float-peek.png', { clip: await (async () => { const p = await boxOf('.stack-float .sf-pile'); return { x: Math.max(0, p.left - 240), y: board.top, width: 480, height: board.h, scale: 2 }; })() });
  const twelve = await pile();
  const standing = (seen) => seen?.cards.filter((c) => !/\b(deep|tucked)\b/.test(c.cls)) ?? [];
  check('twelve on the stack: ten stand, and the bar says two more wait', (await stackOrder()).length === 12 && standing(twelve).length === 10 && twelve.hint === '2 more \u00b7 scroll', JSON.stringify({ n: (await stackOrder()).length, standing: standing(twelve).length, hint: twelve?.hint }));
  const leans = await ev(`[...document.querySelectorAll('.stack-float .sf-card:not(.leaving):not(.deep):not(.tucked)')].sort((a, b) => Number(a.style.getPropertyValue('--i')) - Number(b.style.getPropertyValue('--i'))).map((c) => { const r = getComputedStyle(c).rotate; return r === 'none' ? 0 : parseFloat(r.replace(/^x\s*/, '')); })`);
  check('the front card faces you and each older one leans back a little more, the back one about 9 degrees', leans.length === 10 && leans[0] === 0 && leans.every((lean, k) => k === 0 || lean > leans[k - 1]) && Math.abs(leans[9] - 9) < 0.5, JSON.stringify(leans));
  const glows = await ev(`[...document.querySelectorAll('.stack-float .sf-card:not(.leaving):not(.deep):not(.tucked)')].filter((c) => / 22px 3px/.test(getComputedStyle(c.querySelector('.sf-body')).boxShadow)).length`);
  check('only the front card glows, not every card of the pile', glows === 1, String(glows));
  const [top1, top2] = await stackOrder();
  const pileClip = async () => { const p = await boxOf('.stack-float .sf-pile'); return { x: Math.max(0, p.left - 90), y: board.top, width: 360, height: board.h, scale: 2 }; };
  if (SHOTS) await browser.screenshot('scratch-float-twelve.png', { clip: await pileClip() });
  const drumFront = await cardBox(top1);
  await move(drumFront.x, drumFront.y + drumFront.h / 4); await sleep(100);
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: drumFront.x, y: drumFront.y + drumFront.h / 4, deltaX: 0, deltaY: -100 });
  if (SHOTS) { await sleep(140); await browser.screenshot('scratch-float-rolling.png', { clip: await pileClip() }); await sleep(460); } else await sleep(600);
  const rolled = await pile();
  check('the wheel up rolls the drum one card: the front card rolls out and card 2 stands in front (Kevin, 2026-12-19: "reverse scrolling")', rolled?.cards.find((c) => c.i === '0')?.id === top2 && /\btucked\b/.test(rolled.cards.find((c) => c.id === top1)?.cls ?? '') && rolled.hint === '2 more \u00b7 scroll', JSON.stringify(rolled?.cards.slice(0, 3)));
  if (SHOTS) await browser.screenshot('scratch-float-drum.png', { clip: await pileClip() });
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: drumFront.x, y: drumFront.y + drumFront.h / 4, deltaX: 0, deltaY: 100 }); await sleep(600);
  check('the wheel down rolls it back: card 1 stands in front again', (await pile())?.cards.find((c) => c.i === '0')?.id === top1);
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: drumFront.x, y: drumFront.y + drumFront.h / 4, deltaX: 0, deltaY: -100 }); await sleep(400);
  const resolveNow = await boxOf('.stack-float .sf-resolve');
  await clickAt(resolveNow.x, resolveNow.y); await sleep(80); // (quicker than the pile's own return to the front after the pointer leaves it)
  check('rolled deeper, Resolve brings it back to the front: the new card 1 stands there', (await pile())?.cards.find((c) => c.i === '0')?.id === top2 && (await stackOrder())[0] === top2);
  await sleep(900);

  // the place is kept: after a reload a card floats where the pile was moved; Put it back returns it
  await open(); await away();
  await addFromHand(); await sleep(900);
  const kept = await ev(`({ left: parseFloat(document.querySelector('.stack-float').style.left), top: parseFloat(document.querySelector('.stack-float').style.top) })`);
  check('after a reload the pile floats where it was moved: as far left, at the top', Math.abs(kept.left - movedTo.left) <= 2 && Math.abs(kept.top - (board.top + 12)) <= 1, JSON.stringify({ kept, movedTo })); // (one card now: its top is the pile's top)
  await clickAt((await boxOf('.stack-float .sf-more')).x, (await boxOf('.stack-float .sf-more')).y); await sleep(150);
  await pickMenu('Put it back'); await sleep(300);
  check('Put it back in the more menu returns it to the right side', Math.abs((await ev(`parseFloat(document.querySelector('.stack-float').style.left)`)) - leftBefore) <= 2);

  // what draws on top (Kevin, 2026-12-19: "arrows and ui on the board shouldn't be above the stack cards and UI"; "arrows appear above settings menu"): a board arrow, a
  // combat lane and an "Attacked" tag across a point, made with the real classes and given the pointer, so the page itself says which one is on top there
  const crossAt = (x, y) => ev(`(() => { document.querySelectorAll('.check-layer').forEach((e) => e.remove()); const ns = 'http://www.w3.org/2000/svg';
    for (const cls of ['target-arrows', 'combat-lanes']) { const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('class', cls + ' check-layer'); svg.setAttribute('width', innerWidth); svg.setAttribute('height', innerHeight); svg.setAttribute('fill', 'none'); svg.style.pointerEvents = 'auto';
      const line = document.createElementNS(ns, 'line'); for (const [k, v] of [['x1', ${x} - 150], ['y1', ${y}], ['x2', ${x} + 150], ['y2', ${y}], ['stroke', '#d9b45f'], ['stroke-width', 14], ['fill', 'none']]) line.setAttribute(k, v); svg.append(line); document.body.append(svg); }
    const tag = document.createElement('div'); tag.className = 'attack-tag check-layer'; tag.textContent = 'Attacked'; tag.style.cssText = 'left: ${x}px; top: ${y + 8}px; pointer-events: auto;'; document.body.append(tag); })()`);
  const onTopAt = (x, y) => ev(`(() => { const e = document.elementFromPoint(${x}, ${y}); return e?.closest('.check-layer')?.getAttribute('class').split(' ')[0] ?? (e?.closest('.stack-float') ? 'the floating stack' : e?.closest('#settings-menu') ? 'Settings' : e?.tagName); })()`);
  const lone = await boxOf('.stack-float .sf-card');
  await crossAt(lone.x, lone.y);
  const overCard = await onTopAt(lone.x, lone.y);
  const resolveAt = await boxOf('.stack-float .sf-resolve');
  await crossAt(resolveAt.x, resolveAt.y);
  const overBar = await onTopAt(resolveAt.x, resolveAt.y);
  check('an arrow, a combat lane and an "Attacked" tag across the floating stack draw under its card and its bar', overCard === 'the floating stack' && overBar === 'the floating stack', JSON.stringify({ overCard, overBar }));
  await ev("document.getElementById('settings-button').click()"); await sleep(300);
  const panel = await ev(`(() => { const r = document.getElementById('settings-menu').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + 200 }; })()`);
  await crossAt(panel.x, panel.y);
  check('Settings draws over them', (await onTopAt(panel.x, panel.y)) === 'Settings', await onTopAt(panel.x, panel.y));
  await ev("document.body.classList.add('seats')"); await sleep(100); // (the live table's own rule for the page's box)
  const seatsPanel = await ev(`(() => { const r = document.getElementById('settings-menu').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + 200 }; })()`);
  await crossAt(seatsPanel.x, seatsPanel.y);
  check('and on the live table\'s layout too', (await onTopAt(seatsPanel.x, seatsPanel.y)) === 'Settings', await onTopAt(seatsPanel.x, seatsPanel.y));
  await ev("document.body.classList.remove('seats'); document.querySelectorAll('.check-layer').forEach((e) => e.remove()); document.getElementById('settings-close').click()"); await sleep(300);

  // (log entry 602) the stack window is gone, and with it the Keys box at its foot and Settings' "Stack over the table" and "Key hints" switches
  await ev("document.getElementById('settings-button').click()"); await sleep(200); await ev("document.getElementById('tab-look').click()"); await sleep(250);
  const left = await ev(`({ window: Boolean(document.getElementById('stack-window') || document.querySelector('.stack-tab, .stack-panel')), keys: Boolean(document.querySelector('.key-hints')), switches: ['stack-float-on', 'key-hints-on'].filter((id) => document.getElementById(id)), names: [...document.querySelectorAll('.set-name')].map((n) => n.textContent).filter((t) => /Stack over|Key hints/.test(t)) })`);
  check('no stack window and no Keys box on the table, and Settings has no "Stack over the table" or "Key hints" switch', JSON.stringify(left) === '{"window":false,"keys":false,"switches":[],"names":[]}', JSON.stringify(left));
  await ev("document.getElementById('settings-close').click()"); await sleep(300);
  await fromMore('Clear'); await sleep(1000);

  // reduced motion: no flying, springing or breathing
  await motion('reduce');
  await addFromHand(); await sleep(120);
  const still = await pile();
  check('under reduced motion nothing moves', still?.cards.length === 1 && still.anims.length === 0, JSON.stringify(still?.anims));
  await motion('no-preference');

  // (log entry 602) with the stack empty nothing floats, so the board's own menu starts it with a note: "Note on the stack...", written in place on the pile
  await fromMore('Clear'); await sleep(1200);
  const spot = await ev(`(() => { const field = document.getElementById('battlefield'); const b = field.getBoundingClientRect(); for (let y = b.top + 40; y < b.bottom - 120; y += 30) for (let x = b.left + 40; x < b.left + b.width / 2; x += 30) if (document.elementFromPoint(x, y) === field) return { x, y }; return null; })()`);
  await clickAt(spot.x, spot.y, 'right'); await sleep(150);
  const offered = (await menuLabels()).includes('Note on the stack...');
  await pickMenu('Note on the stack...'); await sleep(250);
  await browser.send('Input.insertText', { text: 'Soul Warden trigger' });
  await key('Enter', 'Enter', 13, 0, '\r'); await sleep(300);
  const started = await ev(`(() => { const l = document.querySelector('.stack-float'); return l && !l.hidden ? [...l.querySelectorAll('.sf-card:not(.leaving)')].map((c) => [c.dataset.kind, c.querySelector('.sf-note-words')?.textContent ?? null]) : null; })()`);
  if (SHOTS) await browser.screenshot('scratch-float-board-note.png');
  check('on an empty stack the board menu\'s "Note on the stack..." starts it with a note, written in place', offered && JSON.stringify(started) === '[["text","Soul Warden trigger"]]', JSON.stringify({ spot, offered, started }));
  // (moved from the stack window's check) the stack holds 40 items, and says "Stack full." for more
  for (let n = 0; n < 40; n++) { await fromMore('Add note'); await sleep(60); await browser.send('Input.insertText', { text: 'n' + n }); await key('Enter', 'Enter', 13, 0, '\r'); await sleep(60); }
  check('the stack holds 40 items and says "Stack full." for more', (await stackOrder()).length === 40 && /Stack full/.test(await ev(`document.getElementById('status').textContent`)), JSON.stringify({ items: (await stackOrder()).length, status: await ev(`document.getElementById('status').textContent`) }));

  const errors = browser.logs.filter((line) => /exception|uncaught|error/i.test(line));
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally {
  await closeAllBrowsers();
  await server?.close();
}
if (failures.length) { console.log(`${failures.length} of ${checks} floating stack checks FAILED.`); process.exit(1); }
console.log(`All ${checks} floating stack checks passed.`);
