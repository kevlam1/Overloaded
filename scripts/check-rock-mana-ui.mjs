// Short browser check of mana from more than lands (frontend/src/tap-mana.js, log entry 505) on the solo table: a mana rock adds at once, a Signet pays its {1} from the
// mana box (or says it can't), a summoning sick mana creature adds none, a ready one asks with No mana, and a Treasure is sacrificed with one Undo for both.
// Real headless Chrome, the real card list (list format 20: mn, mk, ms on rocks and creatures).
// Run from the repo root: node scripts/check-rock-mana-ui.mjs [--screenshot] (skipped without a card list: `npm run cards`).
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('Rock mana checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }
const cards = JSON.parse(readFileSync('frontend/public/data/cards.json', 'utf8'));
if (!cards.some((card) => card.n === 'Dimir Signet' && card.mk === 1)) { console.log('Rock mana checks skipped: the card list is older than format 20 (no mk). Run `npm run cards`.'); process.exit(0); }

const PORT = 5213;
const PAGE = `http://127.0.0.1:${PORT}/pages/solo/index.html`;
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) { failures.push(label); console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); } };

const TEXT = 'DECK:\n15 Sol Ring\n15 Dimir Signet\n15 Llanowar Elves\n15 Forest';
const parsed = parseDeckText(TEXT);
const preview = makePreview(parsed, matchDeck(buildCardIndex(cards), parsed.entries));
const built = buildSavedDeck(preview, { name: 'Rocks', text: TEXT });
if (preview.counts.problem !== 0 || !built.ok) { console.log('The test deck could not be built.'); process.exit(1); }

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('rock-mana-ui', { width: 1366, height: 800 });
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
  const total = (p) => Object.values(p).reduce((sum, n) => sum + n, 0);
  const picker = () => ev(`(() => { const p = document.querySelector('.tap-mana-pick:not(.leaving)'); return p ? [...p.querySelectorAll('button')].map((b) => b.dataset.choice ?? 'none') : null; })()`);
  const status = () => ev(`document.getElementById('status').textContent`);
  const onField = (name) => `#battlefield > .card[aria-label^="${name}"]`;
  for (const name of ['Sol Ring', 'Dimir Signet', 'Llanowar Elves']) {
    for (let tries = 0; tries < 30 && !(await ev(`Boolean(document.querySelector('#hand > .card[aria-label^="${name}"]'))`)); tries++) { await ev(`document.getElementById('draw').click()`); await sleep(60); }
    await menuTo(`#hand > .card[aria-label^="${name}"]`, ['Play', 'Battlefield', 'Cast']);
  }
  await sleep(200);
  check('Sol Ring, Dimir Signet and Llanowar Elves are on the battlefield', (await ev(`['Sol Ring', 'Dimir Signet', 'Llanowar Elves'].every((n) => document.querySelector('#battlefield > .card[aria-label^="' + n + '"]'))`)) === true);

  await menuTo(onField('Dimir Signet'), ['Tap']);
  check('tapping a Signet with an empty mana box adds nothing and says why', total(await pool()) === 0 && /needs 1 mana/.test(await status()), await status());
  await menuTo(onField('Dimir Signet'), ['Untap']);

  await menuTo(onField('Sol Ring'), ['Tap']);
  const ring = await pool();
  check('tapping Sol Ring adds 2 C at once', ring.C === 2 && (await picker()) === null, JSON.stringify(ring));

  await menuTo(onField('Dimir Signet'), ['Tap']);
  const signet = await pool();
  check('...then the Signet pays 1 C and adds U and B', signet.C === 1 && signet.U === 1 && signet.B === 1, JSON.stringify(signet));
  await ev(`document.getElementById('undo').click()`);
  await sleep(150);
  const undone = await pool();
  check('Undo takes the Signet\'s U and B back and gives back the C it paid', undone.C === 2 && undone.U === 0 && undone.B === 0, JSON.stringify(undone));

  await menuTo(onField('Llanowar Elves'), ['Tap']);
  check('a summoning sick Llanowar Elves adds no mana, and says so', total(await pool()) === 2 && (await picker()) === null && /^Tapped Llanowar Elves\. Summoning sick: no mana\.$/.test(await status()), await status());
  await menuTo(onField('Llanowar Elves'), ['Untap']);
  await menuTo(onField('Llanowar Elves'), ['Not summoning sick']);
  await menuTo(onField('Llanowar Elves'), ['Tap']);
  const asked = await picker();
  check('a ready Llanowar Elves asks: G or No mana', JSON.stringify(asked) === '["G","none"]', JSON.stringify(asked));
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-rock-mana.png');
  await ev(`document.querySelector('.tap-mana-pick .tap-mana-none').click()`);
  await sleep(100);
  check('...No mana adds nothing', total(await pool()) === 2 && (await picker()) === null, JSON.stringify(await pool()));

  // a Treasure, made from the Create token window
  const [x, y] = await ev("(() => { const b = document.getElementById('battlefield').getBoundingClientRect(); return [Math.round(b.left + b.width * 0.6), Math.round(b.top + b.height * 0.3)]; })()");
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await browser.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'right', clickCount: 1 });
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'right', clickCount: 1 });
  await sleep(300);
  await ev("document.querySelector('.card-menu [role=menuitem]').click()");
  await waitFor(async () => (await ev("document.querySelectorAll('.token-tile').length")) > 0 || null, 8000, 50);
  await ev("[...document.querySelectorAll('.token-tile')].find((t) => t.querySelector('strong')?.textContent === 'Treasure').click()");
  await sleep(300);
  await ev("document.querySelector('.token-picker .picker-head button')?.click()");
  await sleep(150);
  await menuTo(onField('Treasure'), ['Tap']);
  const any = await picker();
  check('tapping a Treasure asks for one of five colors', JSON.stringify(any) === '["W","U","B","R","G"]', JSON.stringify(any));
  await ev(`document.querySelector('.tap-mana-pick .tap-mana-choice[data-choice="R"]').click()`);
  await sleep(300);
  check('...picking R adds R and sacrifices the Treasure', (await pool()).R === 1 && !(await ev(`Boolean(document.querySelector(${JSON.stringify(onField('Treasure'))}))`)), JSON.stringify(await pool()));
  await ev(`document.getElementById('undo').click()`);
  await sleep(200);
  check('one Undo brings the Treasure back untapped and takes the R back', (await pool()).R === 0 && (await ev(`(() => { const c = document.querySelector(${JSON.stringify(onField('Treasure'))}); return Boolean(c) && !c.classList.contains('tapped'); })()`)), JSON.stringify(await pool()));
  await closeAllBrowsers();
} catch (error) {
  failures.push('the check script itself ran without an error');
  console.log(`FAIL  the check script itself ran without an error  (${error.message})`);
  await closeAllBrowsers();
} finally {
  await server?.close();
}
console.log(failures.length ? `${failures.length} of ${checks} rock mana checks FAILED.` : `All ${checks} rock mana checks passed.`);
process.exit(failures.length ? 1 : 0);
