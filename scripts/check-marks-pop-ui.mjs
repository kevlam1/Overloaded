// Short browser check of damage marks (shared/damage.mjs) and the marks that spring out beside a card under the pointer (src/marks-pop.js), on the solo page with the real
// mouse: a played creature shows "Summoning sick" beside it; a card with no marks shows nothing; Mark damage... shows the toughness left in red and a damage tag; the
// pointer on the card springs out every mark; moving off floats them back; the next turn takes the damage away; Settings turns it off; the Alt picture and reduced
// motion are respected. Run from the repo root: node scripts/check-marks-pop-ui.mjs [--screenshot]
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('Marks pop-out checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }

const PORT = 5229;
const PAGE = `http://127.0.0.1:${PORT}/pages/solo/index.html`;
const SHOTS = process.argv.includes('--screenshot');
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) { failures.push(label); console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); } };

const TEXT = 'DECK:\n40 Grizzly Bears';
const cards = JSON.parse(readFileSync('frontend/public/data/cards.json', 'utf8'));
const parsed = parseDeckText(TEXT);
const preview = makePreview(parsed, matchDeck(buildCardIndex(cards), parsed.entries));
const built = buildSavedDeck(preview, { name: 'Bears', text: TEXT });
if (!built.ok) { console.log('The test deck could not be built.'); process.exit(1); }
const art = (url) => ({ type: 'image/svg+xml', text: `<svg xmlns="http://www.w3.org/2000/svg" width="146" height="204"><rect width="146" height="204" fill="hsl(${parseInt(url.split('/').pop().slice(0, 4), 16) % 360},45%,40%)"/></svg>` });

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('marks-pop-ui', { width: 1366, height: 768 });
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
  const clickAt = async (x, y, button = 'left') => { await mouse(x, y); await browser.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, buttons: button === 'left' ? 1 : 2, clickCount: 1 }); await browser.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, buttons: 0, clickCount: 1 }); };
  const centre = (selector) => ev(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(Math.min(r.y + r.height / 2, innerHeight - 12)), left: r.left, right: r.right }; })()`); // (a hand card rests partly below the window: its visible part)
  const rightClick = async (selector) => { const p = await centre(selector); await clickAt(p.x, p.y, 'right'); await sleep(150); };
  const pressMenuItem = async (text) => {
    const p = await ev(`(() => { const arrow = String.fromCharCode(0x25b8); const b = [...document.querySelectorAll('.card-menu [role="menuitem"]')].filter((x) => !x.closest('[hidden]')).find((x) => x.textContent.replace(arrow, '').trim() === ${JSON.stringify(text)}); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    if (!p) return false;
    await clickAt(p.x, p.y); await sleep(250);
    return true;
  };
  const menuLabels = () => ev(`(() => { const arrow = String.fromCharCode(0x25b8); return [...document.querySelectorAll('.card-menu [role="menuitem"]')].filter((x) => !x.closest('[hidden]')).map((x) => x.textContent.replace(arrow, '').trim()); })()`);
  const pop = () => ev(`(() => { const l = document.querySelector('.marks-pop'); if (!l) return null; const r = l.getBoundingClientRect(); return { lines: [...l.querySelectorAll('.pop-tag')].map((t) => t.textContent), left: r.left, right: r.right, out: l.classList.contains('out'), anims: [...new Set(l.getAnimations({ subtree: true }).map((a) => a.animationName))] }; })()`);
  const BEARS = '#battlefield > .card';
  const away = () => mouse(683, 120); // (an empty spot of the top of the board)
  const hoverCard = async (wait = 520) => { await away(); await sleep(350); const p = await centre(BEARS); await mouse(p.x - 6, p.y); await sleep(30); await mouse(p.x, p.y); await sleep(wait); };

  // a creature is played: its summoning sickness springs out beside it
  await rightClick('#hand > .card'); await pressMenuItem('Play'); await sleep(400);
  check('a Grizzly Bears is on the battlefield', (await ev(`document.querySelectorAll('${BEARS}').length`)) === 1);
  await hoverCard(120);
  const early = await pop();
  if (SHOTS) await browser.screenshot('scratch-pop-sick.png');
  await sleep(400);
  const sick = await pop();
  const bears = await centre(BEARS);
  check('the pointer on it springs out "Summoning sick" beside it, on its right', JSON.stringify(sick?.lines) === '["Summoning sick"]' && sick.left > bears.right, JSON.stringify({ sick, bears }));
  check('the tags spring out (their bounce runs)', Boolean(early?.anims.includes('pop-spring')), JSON.stringify(early?.anims));
  await away(); await sleep(60);
  const leaving = await pop();
  check('moving off floats them back into the card', leaving?.out === true && leaving.anims.includes('pop-float-back'), JSON.stringify(leaving));
  await sleep(600);
  check('and then they are gone', (await pop()) === null);

  // no marks: nothing pops
  await rightClick(BEARS); await pressMenuItem('Card state'); await pressMenuItem('Not summoning sick'); await sleep(300);
  await hoverCard();
  check('a card with no marks springs out nothing', (await pop()) === null, JSON.stringify(await pop()));

  // damage: from the menu, the toughness left in red and a damage tag
  await rightClick(BEARS); await pressMenuItem('+1/+1 counter'); await sleep(300);
  await rightClick(BEARS);
  const labels = await menuLabels();
  check('a creature\'s menu offers Mark damage..., and no Remove damage yet', labels.includes('Mark damage...') && !labels.includes('Remove damage'), JSON.stringify(labels));
  await pressMenuItem('Mark damage...');
  await ev("document.querySelector('.number-box input').select()"); await browser.send('Input.insertText', { text: '2' });
  await browser.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: String.fromCharCode(13) }); await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await sleep(400);
  const hurt = await ev(`(() => { const c = document.querySelector('${BEARS}'); const t = c.querySelector('.ptbox .toughness'); return { pt: c.querySelector('.ptbox')?.textContent, red: t?.classList.contains('hurt'), bg: t ? getComputedStyle(t).backgroundColor : null, tag: c.querySelector('.chip-dmg')?.textContent ?? null, words: c.getAttribute('aria-label') }; })()`);
  check('2 damage on a 3/3: the box says 3/1, the 1 on red, and a "2 damage" tag', hurt.pt === '3/1' && hurt.red && hurt.bg === 'rgb(194, 54, 42)' && hurt.tag === '2 damage', JSON.stringify(hurt));
  check('the card\'s words say the damage', /2 damage\./.test(hurt.words), hurt.words);
  await hoverCard();
  const all = await pop();
  if (SHOTS) await browser.screenshot('scratch-pop-damage.png', { clip: { x: 0, y: 40, width: 420, height: 220, scale: 2 } });
  check('the pointer on it springs out the P/T now, the damage and the counter', JSON.stringify(all?.lines) === '["3/1","2 damage","+1/+1 ×1"]', JSON.stringify(all?.lines));
  // a click on the damage tag adds 1, a right-click takes 1 off: the pop-out stays out and follows (Kevin, 2026-12-18)
  const tag = await centre(`${BEARS} .chip-dmg`);
  await clickAt(tag.x, tag.y); await sleep(350);
  check('a click on the damage tag marks 1 more', (await ev(`document.querySelector('${BEARS} .chip-dmg')?.textContent`)) === '3 damage');
  const added = await pop();
  check('and the pop-out stays out, saying 3 damage', added && !added.out && JSON.stringify(added.lines) === '["3/0","3 damage","+1/+1 ×1"]', JSON.stringify(added));
  await clickAt(tag.x, tag.y, 'right'); await sleep(350);
  const taken = await pop();
  check('a right-click takes 1 off, and the pop-out stays out', taken && !taken.out && JSON.stringify(taken.lines) === '["3/1","2 damage","+1/+1 ×1"]', JSON.stringify(taken));
  // a counter from the menu: the tags come back with it
  const top = await ev(`(() => { const r = document.querySelector('${BEARS}').getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + 14) }; })()`); // (the card's centre is on its chips now)
  await clickAt(top.x, top.y, 'right'); await sleep(150);
  check('the menu opens', await pressMenuItem('+1/+1 counter'));
  await sleep(200); await hoverCard();
  const menued = await pop();
  check('after a counter from the menu, the pointer on the card shows it', JSON.stringify(menued?.lines) === '["4/2","2 damage","+1/+1 ×2"]', JSON.stringify(menued));

  // the next turn: the damage is gone, the counter stays
  await away();
  for (let n = 0; n < 2 && (await ev("document.querySelector('#next-turn .act-label').textContent")) !== 'Next turn'; n++) { await ev("document.getElementById('next-turn').click()"); await sleep(250); }
  await ev("document.getElementById('next-turn').click()"); await sleep(500);
  const after = await ev(`(() => { const c = document.querySelector('${BEARS}'); return { pt: c.querySelector('.ptbox')?.textContent, tag: Boolean(c.querySelector('.chip-dmg')), turn: document.getElementById('turn').textContent }; })()`);
  check('the next turn takes the damage away and keeps the counters (4/4)', after.pt === '4/4' && !after.tag && after.turn === '2', JSON.stringify(after));

  // the Alt picture: the pop-out gives way to it
  await hoverCard();
  await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18, modifiers: 1 }); await sleep(250);
  const withAlt = await ev(`({ big: Boolean(document.querySelector('#card-hover:not([hidden])')), pop: Boolean(document.querySelector('.marks-pop:not(.out)')) })`);
  await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18 }); await sleep(300);
  check('holding Alt for the larger picture puts the pop-out away', withAlt.pop === false, JSON.stringify(withAlt));

  // Settings > Look & sound: "Marks on hover" off, with a real click on its row
  await away();
  await ev("document.getElementById('settings-button').click()"); await sleep(200); await ev("document.getElementById('tab-look').click()"); await sleep(250);
  const row = await ev(`(() => { const box = document.getElementById('marks-pop-on'); const r = box.getBoundingClientRect(); const row = box.closest('.set-row'); return { x: r.x + r.width / 2, y: r.y + r.height / 2, visible: r.width > 0 && r.height > 0, name: row?.querySelector('.set-name')?.textContent ?? null, on: box.checked }; })()`);
  check('Settings shows a "Marks on hover" switch, on', row.visible && row.name === 'Marks on hover' && row.on, JSON.stringify(row));
  await clickAt(row.x, row.y); await sleep(150);
  check('clicking it turns it off and keeps that', (await ev(`localStorage.getItem('overloaded.marksPop')`)) === 'off');
  await ev("document.getElementById('settings-close').click()"); await sleep(300);
  await hoverCard();
  check('with it off nothing springs out', (await pop()) === null);
  await ev(`localStorage.removeItem('overloaded.marksPop')`);

  // reduced motion: a plain fade
  await motion('reduce');
  await hoverCard(150);
  const still = await pop();
  check('under reduced motion the tags only fade in', Boolean(still) && JSON.stringify(still.anims) === '["pop-fade"]', JSON.stringify(still));
  await motion('no-preference');
  await away(); await sleep(400);

  const errors = browser.logs.filter((line) => /exception|uncaught|error/i.test(line));
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally {
  await closeAllBrowsers();
  await server?.close();
}
if (failures.length) { console.log(`${failures.length} of ${checks} marks pop-out checks FAILED.`); process.exit(1); }
console.log(`All ${checks} marks pop-out checks passed.`);
