// Short browser check of "until end of turn" on the solo table (Kevin, 2026-12-08; shared/end-of-turn.mjs, src/marks-panel.js, src/card-nodes.js): real headless Chrome, the real card
// list, stand-in pictures. One check per player action: the switch in the Modify window, +3/+3 on a card, a keyword, a note, the larger picture's notes, a lasting change beside it,
// and the next turn ending it. Run from the repo root: node scripts/check-end-of-turn-ui.mjs [--screenshot] (skipped without a card list: `npm run cards`).
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('Until end of turn checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }

const PORT = 5210;
const PAGE = `http://127.0.0.1:${PORT}/solo`;
const BEARS = 'Grizzly Bears'; // (a 2/2)
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) { failures.push(label); console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); } };

const TEXT = 'DECK:\n40 Forest';
const cards = JSON.parse(readFileSync('frontend/public/data/cards.json', 'utf8'));
const parsed = parseDeckText(TEXT);
const preview = makePreview(parsed, matchDeck(buildCardIndex(cards), parsed.entries));
const built = buildSavedDeck(preview, { name: 'Bears deck', text: TEXT });
if (!built.ok) { console.log('The test deck could not be built.'); process.exit(1); }
const DECK = serializeDeck(built.deck);

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('end-of-turn-ui', { width: 1280, height: 800 });
  const ev = (expression) => browser.eval(expression);
  await browser.fakeImages('https://cards.scryfall.io/*', () => ({ type: 'image/svg+xml', text: '<svg xmlns="http://www.w3.org/2000/svg" width="146" height="204"><rect width="146" height="204" fill="#456"/></svg>' }));
  await browser.goto(PAGE);
  await ev(`localStorage.setItem('overloaded.deck', ${JSON.stringify(DECK)});`);
  await browser.goto(PAGE);
  await waitFor(async () => (await ev("!document.getElementById('game').hidden")) || null, 15000, 50);
  await sleep(300);

  const key = async (type, keyName, modifiers = 0) => browser.send('Input.dispatchKeyEvent', { type, key: keyName, code: keyName === 'Alt' ? 'AltLeft' : keyName, modifiers, windowsVirtualKeyCode: keyName === 'Alt' ? 18 : keyName === 'Escape' ? 27 : 0 });
  const escape = async () => { await key('rawKeyDown', 'Escape'); await key('keyUp', 'Escape'); await sleep(200); };
  const pressItem = (label) => ev(`(() => { const b = [...document.querySelectorAll('.card-menu [role=menuitem]')].find((x) => x.textContent === ${JSON.stringify(label)}); if (!b) return false; b.click(); return true; })()`);
  const boardMenu = async () => { await ev("(() => { const b = document.getElementById('battlefield'); const r = b.getBoundingClientRect(); b.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width - 40, clientY: r.y + 40 })); })()"); await sleep(250); };
  const addCard = async (name) => {
    await boardMenu();
    if (!(await pressItem('Add a card...'))) return 'no Add a card';
    await waitFor(async () => (await ev("Boolean(document.querySelector('input[aria-label=\"Search every card by name\"]'))")) || null, 10000, 50).catch(() => {});
    await ev(`(() => { const f = document.querySelector('input[aria-label="Search every card by name"]'); f.value = ${JSON.stringify(name)}; f.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await waitFor(async () => (await ev(`Boolean(document.querySelector('button[aria-label=${JSON.stringify('Add ' + name)}]'))`)) || null, 10000, 50).catch(() => {});
    const pressed = await ev(`(() => { const b = document.querySelector('button[aria-label=${JSON.stringify('Add ' + name)}]'); if (!b) return false; b.click(); return true; })()`);
    await sleep(400);
    await escape();
    return pressed ? 'added' : 'no card button';
  };
  // what the Bears show: its label, the P/T box, the badge and the effect's chips
  const bears = () => ev(`(() => { const c = [...document.querySelectorAll('#battlefield > .card')].find((x) => (x.getAttribute('aria-label') ?? '').startsWith(${JSON.stringify(BEARS)})); if (!c) return null;
    const box = c.querySelector('.marks .ptbox');
    return { uid: c.dataset.uid, label: c.getAttribute('aria-label'), pt: box ? [...box.querySelectorAll('.pt')].map((p) => p.textContent).join('') : '', eotBox: Boolean(box?.classList.contains('eot')),
      badge: Boolean(c.querySelector('.badges .badge-eot svg')), badgeTitle: c.querySelector('.badge-eot')?.title ?? '',
      chips: [...c.querySelectorAll('.chip-eot')].map((x) => [x.dataset.eot, Boolean(x.querySelector('.mana-icon'))]) }; })()`);
  const click = (selector) => ev(`(() => { const b = document.querySelector(${JSON.stringify(selector)}); if (!b) return false; b.click(); return true; })()`);
  const panelButton = (label) => click(`#marks button[aria-label="${label}"]`);

  // 0. Grizzly Bears on the battlefield, and its Modify window open
  const added = await addCard(BEARS);
  const card = await waitFor(async () => (await bears()) ?? null, 8000, 100).catch(() => null);
  await ev(`(() => { const c = document.querySelector('#battlefield > .card[data-uid="${card?.uid}"]'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 })); })()`);
  await sleep(250);
  const opened = await pressItem('Modify...');
  await sleep(300);
  const panel = await ev("({ shown: !document.getElementById('marks').hidden, switch: Boolean(document.getElementById('marks-eot')), on: document.getElementById('marks-eot')?.checked ?? null, keyword: !document.querySelector('#marks .marks-eot-line')?.hidden })");
  check('the Modify window has an "Until end of turn" switch, off, and no keyword or note line while it is off', added === 'added' && opened && panel.shown && panel.switch && panel.on === false && panel.keyword === false, JSON.stringify({ added, opened, panel }));

  // 1. the switch on, then Both + with 3: +3/+3 until end of turn
  await click('#marks-eot');
  await ev("(() => { const i = document.getElementById('marks-amount'); i.value = '3'; i.dispatchEvent(new Event('input', { bubbles: true })); })()");
  await panelButton('Both +');
  await sleep(250);
  const pumped = await bears();
  check('with the switch on, Both + 3 makes it a 5/5 until end of turn: the hourglass, the gold P/T box, and the words in its label', pumped?.pt === '5/5' && pumped.eotBox && pumped.badge && /until end of turn: \+3\/\+3/.test(pumped.label) && /Until end of turn: \+3\/\+3/.test(pumped.badgeTitle), JSON.stringify(pumped));

  // 2. a keyword: flying, shown with the keyword counter's icon
  await ev("(() => { const s = document.querySelector('#marks select[aria-label=\"Keyword until end of turn\"]'); s.value = 'flying'; s.dispatchEvent(new Event('change', { bubbles: true })); })()");
  await panelButton('Give or take back the keyword until end of turn');
  await sleep(250);
  const flying = await bears();
  check('Give adds Flying until end of turn: a dashed chip with the Flying icon', JSON.stringify(flying?.chips) === '[["flying",true]]' && /\+3\/\+3, Flying/.test(flying.label), JSON.stringify(flying));

  // 3. a note
  await ev("(() => { const i = document.querySelector('#marks input[aria-label=\"Note until end of turn\"]'); i.value = 'Can\\u2019t block'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); })()");
  await sleep(250);
  const noted = await bears();
  check('a note, entered with Enter, is part of the effect', /\+3\/\+3, Flying, Can’t block/.test(noted?.label ?? ''), noted?.label);
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-eot-modify.png');

  // 4. the larger picture (Alt on the card): the effect under its own heading
  await panelButton('Close');
  await click('.modify-close');
  await escape();
  const spot = await ev(`(() => { const c = document.querySelector('#battlefield > .card[data-uid="${card?.uid}"]'); const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: spot.x, y: spot.y });
  await key('rawKeyDown', 'Alt', 1);
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: spot.x + 1, y: spot.y, modifiers: 1 });
  await sleep(400);
  const notes = await ev("[...document.querySelectorAll('#card-hover-notes > *')].map((r) => r.classList.contains('hover-note-group') ? ['group', r.textContent] : [r.querySelector('strong')?.textContent ?? '', r.classList.contains('eot'), Boolean(r.querySelector('.hover-note-icon'))])");
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-eot-preview.png');
  await key('keyUp', 'Alt', 0);
  await sleep(150);
  const at = notes.findIndex((row) => row[0] === 'group');
  check('the larger picture lists the effect under "Until end of turn": +3/+3, Flying and the note, each with an icon', at >= 0 && notes[at][1] === 'Until end of turn' && JSON.stringify(notes.slice(at + 1, at + 4)) === JSON.stringify([['+3/+3', true, true], ['Flying', true, true], ['Can’t block', true, true]]), JSON.stringify(notes));

  // 5. with the switch off, Power + is the lasting change, beside the effect
  await ev(`(() => { const c = document.querySelector('#battlefield > .card[data-uid="${card?.uid}"]'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 })); })()`);
  await sleep(250);
  await pressItem('Modify...');
  await sleep(250);
  const stillOn = await ev("document.getElementById('marks-eot').checked");
  if (stillOn) await click('#marks-eot');
  await ev("(() => { const i = document.getElementById('marks-amount'); i.value = '1'; })()");
  await panelButton('Power +');
  await sleep(250);
  const lasting = await bears();
  check('with the switch off, Power + 1 is a lasting change: a 6/5 that still has its effect', lasting?.pt === '6/5' && lasting.badge && /\+3\/\+3/.test(lasting.label), JSON.stringify(lasting));
  await click('.modify-close');

  // 6. the next turn ends the effect; the lasting change stays
  await click('#next-turn'); await sleep(200); // (first to the End step)
  await click('#next-turn'); await sleep(600); // (then the next turn)
  const next = await bears();
  check('the next turn ends it: a 3/2, no hourglass, no Flying chip, and no effect in its label', next?.pt === '3/2' && !next.badge && next.chips.length === 0 && !/until end of turn/.test(next.label) && !next.eotBox, JSON.stringify(next));

  const errors = browser.logs.filter((l) => /^exception:/.test(l));
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | ').slice(0, 300));
} finally {
  await closeAllBrowsers();
  await server?.close();
}
if (failures.length) { console.log(`${failures.length} of ${checks} until end of turn checks failed.`); process.exit(1); }
console.log(`All ${checks} until end of turn checks passed.`);
