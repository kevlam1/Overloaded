// Short browser check of mana from tapping a land (frontend/src/tap-mana.js, log entry 485) on the solo table: a land with one kind of mana adds it, one with several asks with a
// picker, untapping and Undo take it back, Escape adds nothing, and the Settings switch turns it off. Real headless Chrome, the real card list (list format 18: mn).
// Run from the repo root: node scripts/check-tap-mana-ui.mjs [--screenshot] (skipped without a card list: `npm run cards`).
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('Tap mana checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }
const cards = JSON.parse(readFileSync('frontend/public/data/cards.json', 'utf8'));
if (!cards.some((card) => Array.isArray(card.mn))) { console.log('Tap mana checks skipped: the card list is older than format 18 (no mn). Run `npm run cards`.'); process.exit(0); }

const PORT = 5211;
const PAGE = `http://127.0.0.1:${PORT}/pages/solo/index.html`;
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) { failures.push(label); console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); } };

const TEXT = 'DECK:\n20 Forest\n20 Command Tower\n20 Simic Growth Chamber';
const parsed = parseDeckText(TEXT);
const preview = makePreview(parsed, matchDeck(buildCardIndex(cards), parsed.entries));
const built = buildSavedDeck(preview, { name: 'Lands', text: TEXT });
if (preview.counts.problem !== 0 || !built.ok) { console.log('The test deck could not be built.'); process.exit(1); }

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('tap-mana-ui', { width: 1366, height: 800 });
  const ev = (expression) => browser.eval(expression);
  await browser.fakeImages('https://cards.scryfall.io/*', null);
  await browser.fakeImages('https://backs.scryfall.io/*', null);
  await browser.goto(PAGE);
  await ev(`localStorage.clear(); localStorage.setItem('overloaded.deck', ${JSON.stringify(serializeDeck(built.deck))});`);
  await browser.goto(PAGE);
  await waitFor(async () => (await ev("!document.getElementById('game').hidden")) || null, 15000, 50);
  await waitFor(async () => (await ev("document.querySelectorAll('#hand > .card').length")) >= 7 || null, 10000, 50);

  const menuTo = async (selector, words) => {
    const opened = await ev(`(() => { const c = document.querySelector(${JSON.stringify(selector)}); if (!c) return false; c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 600, clientY: 400 })); return true; })()`);
    if (!opened) return `no ${selector}`;
    await sleep(80);
    const hit = await ev(`(() => { const b = [...document.querySelectorAll('[role="menuitem"]')].find((b) => ${JSON.stringify(words)}.includes(b.textContent.trim())); if (!b) return false; b.click(); return true; })()`);
    await sleep(120);
    return hit;
  };
  const pool = () => ev(`Object.fromEntries([...document.querySelectorAll('#mana-pool .mana-step')].map((b) => [b.dataset.color, Number(b.querySelector('.mana-count').textContent)]))`);
  const picker = () => ev(`(() => { const p = document.querySelector('.tap-mana-pick:not(.leaving)'); return p ? [...p.querySelectorAll('button')].map((b) => b.dataset.choice) : null; })()`);
  const key = (k) => ev(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(k)}, bubbles: true, cancelable: true }))`);
  const onField = (name) => `#battlefield > .card[aria-label^="${name}"]`;
  // a land of each name onto the battlefield (drawing until one is in the hand)
  for (const name of ['Forest', 'Command Tower', 'Simic Growth Chamber']) {
    for (let tries = 0; tries < 25 && !(await ev(`Boolean(document.querySelector('#hand > .card[aria-label^="${name}"]'))`)); tries++) { await ev(`document.getElementById('draw').click()`); await sleep(60); }
    await menuTo(`#hand > .card[aria-label^="${name}"]`, ['Play', 'Battlefield', 'Cast']);
  }
  await sleep(200);
  check('three lands are on the battlefield', (await ev(`['Forest', 'Command Tower', 'Simic Growth Chamber'].every((n) => document.querySelector('#battlefield > .card[aria-label^="' + n + '"]'))`)) === true);

  await menuTo(onField('Forest'), ['Tap']);
  const afterForest = await pool();
  check('tapping a Forest adds 1 G, with no picker', afterForest.G === 1 && (await picker()) === null, JSON.stringify(afterForest));
  await menuTo(onField('Forest'), ['Untap']);
  check('untapping it takes the G back', (await pool()).G === 0, JSON.stringify(await pool()));

  await menuTo(onField('Command Tower'), ['Tap']);
  const choices = await picker();
  check('tapping Command Tower asks with a picker of five colors', JSON.stringify(choices) === JSON.stringify(['W', 'U', 'B', 'R', 'G']), JSON.stringify(choices));
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-tap-mana.png');
  // (log entry 495) a zoom of the board while the picker is open: the symbols stay on the land and shrink with it
  const where = () => ev("(() => { const p = document.querySelector('.tap-mana-pick:not(.leaving)'); const c = document.querySelector('#battlefield > .card[aria-label^=\"Command Tower\"]').getBoundingClientRect(); return { size: Math.round(p.querySelector('.pip, .pip-img').getBoundingClientRect().width), dx: Math.round(parseFloat(p.style.left) - (c.left + c.width / 2)), dy: Math.round(parseFloat(p.style.top) - (c.top + c.height / 2)) }; })()");
  const before = await where();
  await ev("Object.assign(document.getElementById('battlefield').style, { transformOrigin: '0 100%', transform: 'scale(0.6)' })");
  await sleep(200);
  const zoomed = await where();
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-tap-mana-zoomed.png');
  await ev("document.getElementById('battlefield').style.transform = ''");
  await sleep(200);
  check('zooming the board out while it is open: the symbols shrink and stay on the land', zoomed.size < before.size && Math.abs(zoomed.dy) < Math.abs(before.dy) + 2 && Math.abs(zoomed.dx) <= Math.abs(before.dx) + 2 && zoomed.dy === 0, JSON.stringify({ before, zoomed }));
  await key('3');
  await sleep(80);
  const afterPick = await pool();
  check('...pressing 3 adds 1 B and closes the picker', afterPick.B === 1 && (await picker()) === null, JSON.stringify(afterPick));
  await ev(`document.getElementById('undo').click()`);
  await sleep(150);
  check('Undo untaps Command Tower and takes the B back', (await pool()).B === 0 && (await ev(`document.querySelector(${JSON.stringify(onField('Command Tower'))}).classList.contains('tapped')`)) === false, JSON.stringify(await pool()));

  await menuTo(onField('Simic Growth Chamber'), ['Tap']);
  const both = await pool();
  check('tapping Simic Growth Chamber adds G and U at once', both.G === 1 && both.U === 1 && (await picker()) === null, JSON.stringify(both));

  await menuTo(onField('Command Tower'), ['Tap']);
  await key('Escape');
  await sleep(80);
  const escaped = await pool();
  check('Escape on the picker adds nothing', (await picker()) === null && escaped.W + escaped.U + escaped.B + escaped.R + escaped.G + escaped.C === 2, JSON.stringify(escaped));

  await ev(`(() => { const c = document.getElementById('land-mana'); c.checked = false; c.dispatchEvent(new Event('change')); })()`);
  await menuTo(onField('Forest'), ['Tap']);
  check('with "Tapping lands adds mana" off, a tap adds nothing', (await pool()).G === 1, JSON.stringify(await pool()));
  await closeAllBrowsers();
} catch (error) {
  failures.push('the check script itself ran without an error');
  console.log(`FAIL  the check script itself ran without an error  (${error.message})`);
  await closeAllBrowsers();
} finally {
  await server?.close();
}
console.log(failures.length ? `${failures.length} of ${checks} tap mana checks FAILED.` : `All ${checks} tap mana checks passed.`);
process.exit(failures.length ? 1 : 0);
