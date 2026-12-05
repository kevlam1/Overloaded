// Ctrl and a click picks specific cards (List 9, 2026-12-05, log entry 417; their words: "Be able to highlight multiple cards or holding ctrl to selecting multiple specific
// cards and drag them out or right click to "move to""). On the solo page in real headless Chrome (the live table has the same picking code): three cards played, two picked
// with Ctrl and a click, one taken out again, then the picked ones dragged to the exile together; two cards of the hand picked the same way and moved with the right-click menu's
// lines. Run from the repo root: node scripts/check-ctrl-pick-ui.mjs
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('Ctrl pick checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }

const PORT = 5207;
const PAGE = `http://127.0.0.1:${PORT}/pages/solo/index.html`;
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; console.log(`${pass ? 'ok  ' : 'FAIL'}  ${label}${detail && !pass ? '  (' + detail + ')' : ''}`); if (!pass) failures.push(label); };

const NAMES = ['Llanowar Elves', 'Grizzly Bears', 'Elvish Mystic', 'Runeclaw Bear', 'Centaur Courser'];
const TEXT = `COMMANDER:\n1 Eowyn, Lady of Rohan\n\nDECK:\n${NAMES.map((name, i) => `${i === 4 ? 19 : 20} ${name}`).join('\n')}`;
const cards = JSON.parse(readFileSync('frontend/public/data/cards.json', 'utf8'));
const parsed = parseDeckText(TEXT);
const preview = makePreview(parsed, matchDeck(buildCardIndex(cards), parsed.entries));
const built = buildSavedDeck(preview, { name: 'Test deck', text: TEXT, commanderIds: preview.commander.ids });
if (preview.counts.problem !== 0 || !built.ok) { console.log('The test deck could not be built.'); process.exit(1); }
const art = () => ({ type: 'image/svg+xml', text: '<svg xmlns="http://www.w3.org/2000/svg" width="146" height="204"><rect width="146" height="204" fill="#3a6"/></svg>' });

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('ctrl-pick-ui', { width: 1280, height: 900 });
  const ev = (expression) => browser.eval(expression);
  await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await browser.fakeImages('https://cards.scryfall.io/*', art);
  await browser.fakeImages('https://backs.scryfall.io/*', null);
  await browser.goto(PAGE);
  await ev(`localStorage.setItem('overloaded.deck', ${JSON.stringify(serializeDeck(built.deck))});`);
  await browser.goto(PAGE);
  await waitFor(async () => (await ev("!document.getElementById('game').hidden")) || null, 15000, 50);
  const mouse = (type, x, y, button = 'none', buttons = 0, modifiers = 0) => browser.send('Input.dispatchMouseEvent', { type, x, y, button, buttons, clickCount: 1, modifiers });
  const centre = (selector) => ev(`(() => { const c = document.querySelector(${JSON.stringify(selector)}); if (!c) return null; const r = c.getBoundingClientRect(); for (const fy of [0.5, 0.3, 0.7]) for (const fx of [0.5, 0.3, 0.7]) { const x = r.x + r.width * fx, y = Math.min(r.y + r.height * fy, innerHeight - 6); const e = document.elementFromPoint(x, y); if (e?.closest('.card') === c && !e.closest('.marks, [data-mark]')) return { x, y }; } return c.closest('#hand') ? { x: r.x + Math.min(12, r.width / 2), y: Math.min(r.y + 12, innerHeight - 6) } : null; })()`); // (a hand card's middle can be below the screen until the pointer lifts it: its visible top-left corner)
  const ctrlClick = async (selector) => { const near = await centre(selector); await mouse('mouseMoved', near.x, near.y); await sleep(250); const at = await centre(selector); // (a card of the hand rises when the pointer is on it)
    await mouse('mouseMoved', at.x, at.y, 'none', 0, 2); await mouse('mousePressed', at.x, at.y, 'left', 1, 2); await mouse('mouseReleased', at.x, at.y, 'left', 0, 2); await sleep(250); };
  const picked = (zone) => ev(`[...document.querySelectorAll('#${zone} > .card.selected')].map((c) => c.dataset.uid)`);
  const count = (zone) => ev(`document.querySelectorAll('#${zone} > .card').length`);
  const pile = (id) => ev(`Number(document.getElementById('pile-${id}').dataset.count)`);

  // three different cards played from the hand (the hand menu's Play)
  const nameOf = "((c) => c.getAttribute('aria-label').split(',')[0].split('.')[0])";
  for (let played = 0, tries = 0; played < 3 && tries < 40; tries++) {
    const index = await ev(`(() => { const on = new Set([...document.querySelectorAll('#battlefield > .card')].map(${nameOf})); return [...document.querySelectorAll('#hand > .card')].findIndex((c) => !on.has(${nameOf}(c))); })()`);
    if (index < 0) { await ev("document.getElementById('draw').click()"); await sleep(150); continue; }
    played++;
    await ev(`(() => { const c = document.querySelectorAll('#hand > .card')[${index}]; const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: Math.min(r.y + 20, innerHeight - 20) })); })()`); await sleep(150);
    await ev(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => x.textContent.trim() === 'Play')?.click()`); await sleep(300);
  }
  const uids = await ev("[...document.querySelectorAll('#battlefield > .card')].map((c) => c.dataset.uid)");
  check('three cards are on the battlefield', uids.length === 3, JSON.stringify(uids));
  const on = (uid) => `#battlefield > .card[data-uid="${uid}"]`;

  // nothing picked to start with (the card just played is selected): a click on the empty table, then Escape
  const empty = await ev("(() => { const r = document.getElementById('battlefield').getBoundingClientRect(); return { x: r.x + r.width * 0.7, y: r.y + r.height * 0.6 }; })()");
  await mouse('mousePressed', empty.x, empty.y, 'left', 1); await mouse('mouseReleased', empty.x, empty.y, 'left', 0); await sleep(200);
  await browser.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(200);
  check('nothing is picked to start with', (await ev("document.querySelectorAll('.card.selected').length")) === 0, String(await ev("document.querySelectorAll('.card.selected').length")));
  // Ctrl and a click on each of the three picks them one by one; a second Ctrl-click takes one out again
  for (const uid of uids) await ctrlClick(on(uid));
  check('Ctrl and a click on three cards picks all three', JSON.stringify((await picked('battlefield')).sort()) === JSON.stringify([...uids].sort()), JSON.stringify(await picked('battlefield')));
  await ctrlClick(on(uids[1]));
  const left = await picked('battlefield');
  check('...Ctrl and a click on a picked card takes just that one out', left.length === 2 && !left.includes(uids[1]), JSON.stringify(left));
  check('...and the status says how many are picked', /^2 cards picked\./.test(await ev("document.getElementById('status').textContent")), await ev("document.getElementById('status').textContent"));

  // drag them out: one of the picked cards dragged onto the exile pile takes both
  const exileBefore = await pile('exile');
  const from = await centre(on(uids[0]));
  const to = await ev("(() => { const r = document.getElementById('pile-exile').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()");
  await mouse('mouseMoved', from.x, from.y); await mouse('mousePressed', from.x, from.y, 'left', 1);
  for (let n = 1; n <= 14; n++) { await mouse('mouseMoved', from.x + ((to.x - from.x) * n) / 14, from.y + ((to.y - from.y) * n) / 14, 'left', 1); await sleep(16); }
  await mouse('mouseReleased', to.x, to.y, 'left', 0); await sleep(400);
  check('the two picked cards dragged onto the exile go there together, the other stays', (await pile('exile')) === exileBefore + 2 && (await count('battlefield')) === 1, JSON.stringify({ exile: await pile('exile'), exileBefore, field: await count('battlefield') }));

  await browser.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(200);
  // in the hand: Ctrl and a click on two cards, then the right-click menu's Move to > Graveyard moves both
  const hand = await ev("[...document.querySelectorAll('#hand > .card')].map((c) => c.dataset.uid)");
  await ctrlClick(`#hand > .card[data-uid="${hand[0]}"]`); await ctrlClick(`#hand > .card[data-uid="${hand[2]}"]`);
  check('Ctrl and a click picks two cards of the hand', JSON.stringify((await picked('hand')).sort()) === JSON.stringify([hand[0], hand[2]].sort()), JSON.stringify(await picked('hand')));
  // the menu of several picked cards lists where they can go (no "Move to" line of its own: Discard is the graveyard from the hand)
  const graveBefore = await pile('graveyard');
  const rightClick = (selector) => ev(`(() => { const c = document.querySelector(${JSON.stringify(selector)}); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: Math.min(r.y + 20, innerHeight - 20) })); })()`);
  const lines = () => ev("[...document.querySelectorAll('.card-menu [role=\"menuitem\"]')].map((x) => x.textContent.trim())");
  const choose = (pattern) => ev(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((x) => ${pattern}.test(x.textContent.trim()))?.click()`);
  await rightClick(`#hand > .card[data-uid="${hand[0]}"]`); await sleep(250);
  const handLines = await lines();
  await choose('/^Discard/'); await sleep(400);
  check('...and a right-click on one and Discard puts both in the graveyard', (await pile('graveyard')) === graveBefore + 2, JSON.stringify({ handLines, grave: await pile('graveyard'), graveBefore }));

  // the battlefield: two cards played, picked with Ctrl and a click, then the right-click menu moves both to the bottom of the library
  for (let n = 0; n < 2; n++) { await rightClick('#hand > .card'); await sleep(150); await choose('/^Play$/'); await sleep(300); }
  await browser.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(200);
  const field = await ev("[...document.querySelectorAll('#battlefield > .card')].map((c) => c.dataset.uid)");
  const seen = []; for (const uid of field) if (await centre(on(uid))) seen.push(uid); // (two of a name can join as a pile, where only the top card can be clicked)
  const two = seen.slice(-2);
  for (const uid of two) await ctrlClick(on(uid));
  const libraryBefore = await pile('library');
  await rightClick(on(two[1])); await sleep(250);
  const fieldLines = await lines();
  await choose('/^Move to$/'); await sleep(250);
  await choose('/bottom of library/i'); await sleep(400);
  check('on the battlefield, a right-click on a picked card, Move to and Bottom of library, moves both', (await pile('library')) === libraryBefore + 2 && (await count('battlefield')) === field.length - 2, JSON.stringify({ fieldLines, library: await pile('library'), libraryBefore, field: await count('battlefield') }));

  // a plain click still picks just one card (three cards drawn first: the hand is nearly empty by now)
  for (let n = 0; n < 3; n++) { await ev("document.getElementById('draw').click()"); await sleep(200); }
  await ctrlClick(`#hand > .card`); const first = await ev("document.querySelector('#hand > .card').dataset.uid");
  const other = await ev("document.querySelectorAll('#hand > .card')[1].dataset.uid");
  await ctrlClick(`#hand > .card[data-uid="${other}"]`);
  const at = await centre(`#hand > .card[data-uid="${first}"]`); await mouse('mousePressed', at.x, at.y, 'left', 1); await mouse('mouseReleased', at.x, at.y, 'left', 0); await sleep(250);
  const after = await picked('hand');
  check('a click without Ctrl after picking two picks just the card clicked', after.length === 1 && after[0] === first, JSON.stringify({ after, first }));
  check('no page errors', !browser.logs.some((l) => /^exception:/.test(l)), browser.logs.filter((l) => /^exception:/.test(l)).join(' | '));
} catch (error) {
  check('the check script itself ran without an error', false, error.message);
} finally {
  await closeAllBrowsers();
  if (server) await server.close();
}
if (failures.length) { console.log(`\n${failures.length} of ${checks} Ctrl pick checks FAILED: ${failures.join('; ')}`); process.exit(1); }
console.log(`\nAll ${checks} Ctrl pick checks passed.`);
