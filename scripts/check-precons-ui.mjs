// Short browser check of the precons on the deck page and the solo table (Kevin, 2026-12-02: no sample deck, precons on the solo table too). One check per player action.
// Real headless Chrome, the real card list and precon file, stand-in pictures. Run from the repo root: node scripts/check-precons-ui.mjs (skipped without a card list).
import { existsSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('Precon checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }

const PORT = 5194;
const ORIGIN = `http://127.0.0.1:${PORT}`;
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) { failures.push(label); console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); } };

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('precons-ui', { width: 1366, height: 800 });
  const ev = (expression) => browser.eval(expression);
  await browser.fakeImages('https://cards.scryfall.io/*');
  const savedCount = () => ev(`(JSON.parse(localStorage.getItem('overloaded.decks') ?? '{"decks":[]}').decks ?? []).length`);

  // (Dec 9 pick 4, log entry 504) the home page names the deck Play solo deals, or says to pick one
  check('with no deck the home page says to pick a deck under Play solo', (await (async () => { await browser.goto(`${ORIGIN}/`); return waitFor(async () => (await ev(`(() => { const l = document.getElementById('solo-deck'); return l && !l.hidden ? l.textContent : ''; })()`)) || null, 10000, 100).catch(() => null); })()) === 'Pick a deck first.');
  await browser.goto(`${ORIGIN}/solo`);
  const link = await waitFor(async () => (await ev(`!document.getElementById('blocked').hidden && document.getElementById('blocked-sample').getAttribute('href')`)) || null, 15000, 100).catch(() => null);
  check('with no deck the solo table offers the precons', link === '/deck?precons', String(link));
  check('...and says it has no deck once, in that box (not also under the title)', (await ev(`document.getElementById('deck-line').textContent.trim()`)) === '' && /no deck yet/.test(await ev(`document.getElementById('blocked').textContent`)));

  // (review, log entry 432) /deck with no deck of yours opens on the paste box: Browse precons there leads to them
  await browser.goto(`${ORIGIN}/deck`);
  const browse = await waitFor(async () => (await ev(`(() => { const b = document.getElementById('paste-precons'); return Boolean(b && !b.hidden && b.offsetParent !== null); })()`)) || null, 15000, 100).catch(() => null);
  const pasteLabel = await ev(`(() => { const l = document.querySelector('label[for="deck-text"]'); const box = l.getBoundingClientRect(); const area = document.getElementById('deck-text').getBoundingClientRect(); return { words: l.textContent, seen: box.height > 0 && box.width > 1, above: box.bottom <= area.top + 1 }; })()`);
  check('(review, 2026-12-06) a short line right above the paste box says to paste the list there', pasteLabel.words === 'Paste your list here' && pasteLabel.seen && pasteLabel.above, JSON.stringify(pasteLabel));
  const version = await ev(`document.getElementById('site-version')?.textContent ?? ''`);
  check('(review, 2026-12-06) the deck page footer shows the version, like the start page', /^Version \d+\.\d+/.test(version), version);
  if (browse) await ev(`document.getElementById('paste-precons').click()`);
  const browsed = await waitFor(async () => (await ev(`document.querySelectorAll('#saved-precons .precon-choice').length`)) || null, 20000, 200).catch(() => 0);
  check('with no deck the deck page shows Browse precons beside Add deck, and it opens the precons', Boolean(browse) && browsed > 100 && (await ev(`document.getElementById('saved-tab-precons').getAttribute('aria-selected') === 'true' && document.getElementById('paste').hidden`)), String(browsed));

  await browser.goto(`${ORIGIN}/deck?precons`);
  const tiles = await waitFor(async () => (await ev(`document.querySelectorAll('#saved-precons .precon-choice').length`)) || null, 20000, 200).catch(() => 0);
  check('/deck?precons opens on the Preconstructed tab, with no sample button', tiles > 100 && (await ev(`document.getElementById('saved-tab-precons').getAttribute('aria-selected') === 'true' && document.getElementById('sample') === null`)), String(tiles));

  await ev(`document.querySelector('#saved-precons .precon-choice').click()`);
  const opened = await waitFor(async () => (await ev(`document.getElementById('deck-app').dataset.screen === 'deck' && document.getElementById('save-state').textContent`)) || null, 20000, 200).catch(() => null);
  check('a precon opens without being saved, with Add to Decks', opened === 'Not in your decks' && !(await ev(`document.getElementById('deck-add-precon').hidden`)) && (await savedCount()) === 0, `${opened} | saved ${await savedCount()}`);

  const name = await ev(`document.getElementById('deck-name').value`);
  await ev(`document.getElementById('deck-play-solo').click()`);
  const dealt = await waitFor(async () => (await ev(`location.search === '?precon' && document.querySelectorAll('#hand .card').length === 7 && document.getElementById('deck-line').textContent`)) || null, 20000, 200).catch(() => null);
  check('Play solo plays it on the solo table and still saves nothing', Boolean(dealt) && dealt.startsWith(`${name}:`) && (await savedCount()) === 0, `${dealt} | saved ${await savedCount()}`);

  await browser.goto(`${ORIGIN}/deck?precons`);
  await waitFor(async () => (await ev(`document.querySelectorAll('#saved-precons .precon-choice').length`)) || null, 20000, 200);
  await ev(`document.querySelector('#saved-precons .precon-choice').click()`);
  await waitFor(async () => (await ev(`document.getElementById('deck-app').dataset.screen === 'deck' && !document.getElementById('deck-add-precon').hidden`)) || null, 20000, 200);
  await ev(`document.getElementById('deck-add-precon').click()`); await sleep(300);
  check('Add to Decks saves it once', (await savedCount()) === 1 && (await ev(`document.getElementById('deck-add-precon').hidden`)), `saved ${await savedCount()}`);
  check('...Play solo is a gold button in the deck header, not a link', await ev(`(() => { const b = document.getElementById('deck-play-solo'); return Boolean(b && b.closest('.deck-header') && !b.classList.contains('link-button')); })()`));
  const named = await (async () => { await browser.goto(`${ORIGIN}/`); return waitFor(async () => (await ev(`(() => { const l = document.getElementById('solo-deck'); return l && !l.hidden ? l.textContent : ''; })()`)) || null, 10000, 100).catch(() => null); })();
  check('...and the home page names it, with its card count', named === `${name} · 100 cards`, named);

  check('no page errors', (await ev('window.__errors || []')).length === 0, JSON.stringify(await ev('window.__errors || []')));
} finally {
  await closeAllBrowsers();
  await server?.close();
}
if (failures.length) { console.log(`${checks - failures.length} of ${checks} precon checks passed.`); process.exit(1); }
console.log(`All ${checks} precon checks passed.`);
