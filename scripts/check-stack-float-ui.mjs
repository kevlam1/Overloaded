// Short browser check of the stack floating over the table (src/stack-float.js), on the solo page at 1366x768 with the real mouse and keys, one check per thing a player does:
// a card put on the stack flies in from the hand and floats as 1 with the bar under it; a second goes in front; Resolve in the bar lifts the front card away; the more menu adds a
// note that is written in place; the pointer on a card behind thumbs through the pile; a right-click moves a card; a drag puts it in another place or, far to the side, takes it
// off; Alt and the arrow keys move one; Shift and a drag aims an arrow from a floating card; Alt shows the big picture; a card of the table dragged over the pile goes through it;
// the title folds the pile and moves it (kept after a reload; Put it back); the wheel looks deeper; Clear and Undo from the more menu; Settings turns it off; reduced motion.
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
  const stackOrder = () => ev(`[...document.querySelectorAll('#stack-window .stack-item')].map((li) => li.dataset.id)`); // (the stack itself, kept by the window)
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
  const resolveButton = await boxOf('.stack-float .sf-resolve');
  await clickAt(resolveButton.x, resolveButton.y); await sleep(60);
  const resolving = await pile();
  check('Resolve in the bar lifts the front card away with a ring, and the other comes forward as 1', resolving?.leaving.some((c) => /resolved/.test(c)) && resolving.anims.includes('sf-resolve') && resolving.anims.includes('sf-ring') && JSON.stringify(resolving.cards.map((c) => c.num)) === '["1"]', JSON.stringify(resolving));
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
  await ev(`[...document.querySelectorAll('#stack-window .stack-button')].find((b) => b.textContent === 'Undo').click()`); await sleep(500); // (Z back for the steps below)

  // Shift and a drag from the front card to the creature: an arrow from the floating card
  await away(); await sleep(300);
  const xBox = await cardBox(elfX);
  await drag({ x: xBox.x, y: xBox.y }, { x: elf.x, y: elf.y }, { modifiers: 8 }); await sleep(200);
  const arrowStart = await ev(`(() => { const d = document.querySelector('.stack-arrows .stack-arrow .stack-arrow-line')?.getAttribute('d') ?? ''; const m = /^M ([\\d.]+) ([\\d.]+)/.exec(d); return m ? { x: Number(m[1]), y: Number(m[2]) } : null; })()`);
  check('Shift+drag from a floating card to a creature draws an arrow that starts at the floating card', (await ev(`document.querySelectorAll('.stack-arrows .stack-arrow').length`)) === 1 && arrowStart && arrowStart.x >= xBox.left - 4 && arrowStart.x <= xBox.right + 4 && arrowStart.y >= xBox.top - 4 && arrowStart.y <= xBox.bottom + 4, JSON.stringify({ arrowStart, xBox }));
  if (SHOTS) await browser.screenshot('scratch-float-arrow.png');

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

  // the title dragged to the top left: the pile moves, only the front card fits there, and the wheel looks deeper
  const leftBefore = await ev(`parseFloat(document.querySelector('.stack-float').style.left)`);
  await drag({ x: titleBox.x, y: titleBox.y }, { x: titleBox.x - 500, y: titleBox.y - 500 }); await sleep(600);
  const movedTo = await ev(`({ left: parseFloat(document.querySelector('.stack-float').style.left), top: parseFloat(document.querySelector('.stack-float').style.top) })`);
  const high = await pile();
  check('dragging the title moves the pile; up against the top only the front card stands, and the bar says how many wait', movedTo.left < leftBefore - 400 && Math.abs(movedTo.top - (board.top + 12)) <= 1 && high?.hint === '2 more \u00b7 scroll' && high.cards.filter((c) => !/deep/.test(c.cls)).length === 1, JSON.stringify({ leftBefore, movedTo, high }));
  const frontNow = await cardBox(elfX);
  await move(frontNow.x, frontNow.y); await sleep(100);
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: frontNow.x, y: frontNow.y, deltaX: 0, deltaY: -100 }); await sleep(500);
  const deeper = await pile();
  check('the wheel over the pile looks deeper: the next card stands in front', deeper?.cards.find((c) => c.i === '0')?.id === Z, JSON.stringify(deeper?.cards));
  await away(); await sleep(1300);

  // the more menu: Clear empties it and the bar stays a while; Undo brings it back
  await clickAt((await boxOf('.stack-float .sf-more')).x, (await boxOf('.stack-float .sf-more')).y); await sleep(150);
  await pickMenu('Clear'); await sleep(900);
  const cleared = await pile();
  check('Clear in the more menu empties the stack, and the bar stays a while saying so', (await stackOrder()).length === 0 && cleared?.cards.length === 0 && /emptied/.test(cleared.cls) && cleared.top === 'Empty', JSON.stringify(cleared));
  await clickAt((await boxOf('.stack-float .sf-more')).x, (await boxOf('.stack-float .sf-more')).y); await sleep(150);
  await pickMenu('Undo'); await sleep(300);
  check('and Undo there brings it back', (await stackOrder()).length === 3 && (await pile())?.cards.length === 3);

  // the place is kept: after a reload a card floats where the pile was moved; Put it back returns it
  await open(); await away();
  await addFromHand(); await sleep(900);
  const kept = await ev(`({ left: parseFloat(document.querySelector('.stack-float').style.left), top: parseFloat(document.querySelector('.stack-float').style.top) })`);
  check('after a reload the pile floats where it was moved', Math.abs(kept.left - movedTo.left) <= 2 && Math.abs(kept.top - movedTo.top) <= 2, JSON.stringify({ kept, movedTo }));
  await clickAt((await boxOf('.stack-float .sf-more')).x, (await boxOf('.stack-float .sf-more')).y); await sleep(150);
  await pickMenu('Put it back'); await sleep(300);
  check('Put it back in the more menu returns it to the right side', Math.abs((await ev(`parseFloat(document.querySelector('.stack-float').style.left)`)) - leftBefore) <= 2);

  // Settings > Look & sound: "Stack over the table" off, with a real click on its row
  await ev("document.getElementById('settings-button').click()"); await sleep(200); await ev("document.getElementById('tab-look').click()"); await sleep(250);
  const row = await ev(`(() => { const box = document.getElementById('stack-float-on'); const r = box.getBoundingClientRect(); const row = box.closest('.set-row'); return { x: r.x + r.width / 2, y: r.y + r.height / 2, visible: r.width > 0 && r.height > 0, name: row?.querySelector('.set-name')?.textContent ?? null, on: box.checked }; })()`);
  check('Settings shows a "Stack over the table" switch, on', row.visible && row.name === 'Stack over the table' && row.on, JSON.stringify(row));
  await clickAt(row.x, row.y); await sleep(150);
  check('clicking it turns it off, keeps that, and the floating stack goes', (await ev(`localStorage.getItem('overloaded.stackFloat')`)) === 'off' && (await pile()) === null);
  await clickAt(row.x, row.y); await sleep(150);
  check('clicking it again brings it back', (await pile())?.cards.length === 1);
  await ev("document.getElementById('settings-close').click()"); await sleep(300);
  await ev(`[...document.querySelectorAll('#stack-window .stack-button')].find((b) => b.textContent === 'Clear').click()`); await sleep(1000); // (the window's Clear)

  // reduced motion: no flying, springing or breathing
  await motion('reduce');
  await addFromHand(); await sleep(120);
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
