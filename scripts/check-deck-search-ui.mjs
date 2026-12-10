// Short browser check of Search my decks on the deck page (Dec 9 pick, log entry 507): typing narrows the saved deck tiles by name, commander or format, a search with no
// match says so, and the box is only on the My decks tab. Real headless Chrome, the real card list, stand-in pictures.
// Run from the repo root: node scripts/check-deck-search-ui.mjs [--screenshot] (skipped without a card list: `npm run cards`).
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck } from '../shared/deck-preview.mjs';
import { emptyLibrary, addDeck, serializeLibrary } from '../shared/deck-library.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('Deck search checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }
const cards = JSON.parse(readFileSync('frontend/public/data/cards.json', 'utf8'));
const index = buildCardIndex(cards);

const PORT = 5214;
const PAGE = `http://127.0.0.1:${PORT}/deck`;
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) { failures.push(label); console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); } };

const saved = (name, text) => {
  const parsed = parseDeckText(text);
  const built = buildSavedDeck(makePreview(parsed, matchDeck(index, parsed.entries)), { name, text });
  if (!built.ok) throw new Error(`The test deck ${name} could not be built.`);
  return built.deck;
};
let library = emptyLibrary();
library = addDeck(library, saved('Elf Stompy', 'DECK:\n20 Llanowar Elves\n40 Forest'), { format: 'standard' }).library ?? library;
library = addDeck(library, saved('Rock Pile', 'DECK:\n20 Sol Ring\n40 Island'), { format: 'standard' }).library ?? library;

let server = null;
try {
  if (library.decks.length !== 2) throw new Error(`the test library has ${library.decks.length} decks, not 2`);
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('deck-search-ui', { width: 1366, height: 800 });
  const ev = (expression) => browser.eval(expression);
  await browser.fakeImages('https://cards.scryfall.io/*');
  await browser.goto(PAGE);
  await ev(`localStorage.clear(); localStorage.setItem('overloaded.decks', ${JSON.stringify(serializeLibrary(library))});`);
  await browser.goto(PAGE);
  await waitFor(async () => (await ev(`document.querySelectorAll('#saved-list > .saved-deck').length`)) === 2 || null, 15000, 100);
  const names = () => ev(`[...document.querySelectorAll('#saved-list > .saved-deck')].map((li) => li.querySelector('[aria-label^="Open: "]')?.getAttribute('aria-label').slice(6))`);
  const type = async (words) => { await ev(`(() => { const box = document.getElementById('saved-search'); box.value = ${JSON.stringify(words)}; box.dispatchEvent(new Event('input', { bubbles: true })); })()`); await sleep(100); };
  const shows = (id) => ev(`(() => { const e = document.getElementById('${id}'); return Boolean(e && !e.hidden && e.offsetParent !== null); })()`);

  check('the My decks tab shows a Search my decks box and both decks', (await shows('saved-search')) && (await names()).length === 2, JSON.stringify(await names()));
  await type('rock');
  check('typing "rock" leaves only Rock Pile', JSON.stringify(await names()) === '["Rock Pile"]', JSON.stringify(await names()));
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-deck-search.png');
  await type('goblins');
  check('a search with no match shows no decks and says "No decks match."', (await names()).length === 0 && (await shows('saved-empty')) && (await ev(`document.getElementById('saved-empty').textContent`)) === 'No decks match.');
  await type('');
  check('clearing it shows both decks again', (await names()).length === 2);
  await ev(`document.getElementById('saved-tab-precons').click()`);
  await sleep(200);
  check('the Preconstructed tab hides it and shows its own search', !(await shows('saved-search')) && (await shows('saved-precon-search')));
  await closeAllBrowsers();
} catch (error) {
  failures.push('the check script itself ran without an error');
  console.log(`FAIL  the check script itself ran without an error  (${error.message})`);
  await closeAllBrowsers();
} finally {
  await server?.close();
}
console.log(failures.length ? `${failures.length} of ${checks} deck search checks FAILED.` : `All ${checks} deck search checks passed.`);
process.exit(failures.length ? 1 : 0);
