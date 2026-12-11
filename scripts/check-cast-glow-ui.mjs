// Short browser check of "Can I cast this?" (frontend/src/cast-glow.js, log entry 508) on the solo table: hand cards my untapped mana can pay for get a soft edge, a land
// adds to that, Thorn of Amethyst's "Noncreature spells cost {1} more" takes it away from a noncreature spell, the mana box counts, and the Settings switch turns it off.
// Real headless Chrome, the real card list and rules files, stand-in pictures. Run from the repo root: node scripts/check-cast-glow-ui.mjs [--screenshot]
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';

if (!existsSync('frontend/public/data/cards.json') || !existsSync('frontend/public/data/rules')) { console.log('Cast glow checks skipped: no card list or rules here yet. Run `npm run cards`.'); process.exit(0); }
const cards = JSON.parse(readFileSync('frontend/public/data/cards.json', 'utf8'));

const PORT = 5215;
const PAGE = `http://127.0.0.1:${PORT}/pages/solo/index.html`;
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) { failures.push(label); console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); } };

const TEXT = 'DECK:\n15 Forest\n15 Grizzly Bears\n15 Giant Growth\n15 Thorn of Amethyst';
const parsed = parseDeckText(TEXT);
const preview = makePreview(parsed, matchDeck(buildCardIndex(cards), parsed.entries));
const built = buildSavedDeck(preview, { name: 'Glow', text: TEXT });
if (preview.counts.problem !== 0 || !built.ok) { console.log('The test deck could not be built.'); process.exit(1); }

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('cast-glow-ui', { width: 1366, height: 800 });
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
    if (!opened) return false;
    await sleep(80);
    const hit = await ev(`(() => { const b = [...document.querySelectorAll('[role="menuitem"]')].find((b) => ${JSON.stringify(words)}.includes(b.textContent.trim())); if (!b) return false; b.click(); return true; })()`);
    await sleep(150);
    return hit;
  };
  const inHand = (name) => `#hand > .card[aria-label^="${name}"]`;
  const draw = async (name, copies = 1) => {
    for (let tries = 0; tries < 40 && (await ev(`document.querySelectorAll('${inHand(name)}').length`)) < copies; tries++) { await ev(`document.getElementById('draw').click()`); await sleep(50); }
  };
  // glows(name): true when every copy of it in my hand glows, false when none does, 'mixed' otherwise
  const glows = (name) => ev(`(() => { const all = [...document.querySelectorAll('${inHand(name)}')].map((c) => c.classList.contains('castable')); return all.length && all.every(Boolean) ? true : all.some(Boolean) ? 'mixed' : false; })()`);
  const settle = (test) => waitFor(async () => (await test()) || null, 6000, 100).catch(() => false);

  await draw('Forest');
  await draw('Grizzly Bears');
  await draw('Giant Growth');
  await draw('Thorn of Amethyst');
  await ev(`document.getElementById('draw').click()`); // (once more, then the menus below act on what is drawn)
  await sleep(150);
  check('with no lands out, Grizzly Bears and Giant Growth do not glow', (await glows('Grizzly Bears')) === false && (await glows('Giant Growth')) === false);

  await menuTo(inHand('Forest'), ['Play', 'Battlefield', 'Cast']);
  check('a Forest out: Giant Growth ({G}) glows, Grizzly Bears ({1}{G}) does not', Boolean(await settle(async () => (await glows('Giant Growth')) === true)) && (await glows('Grizzly Bears')) === false);
  // (Kevin: "glow stays when hovered") the pointer on the glowing card: the hand lifts it, and its face keeps the glow
  // (a point that is really on that card: in a fanned hand its neighbours cover parts of it, so the first point of a grid over it that the card itself answers)
  const spot = await ev(`(() => { const c = document.querySelector('${inHand('Giant Growth')}'); const r = c.getBoundingClientRect(); for (let fy = 0.1; fy < 1; fy += 0.1) for (let fx = 0.1; fx < 1; fx += 0.1) { const x = Math.round(r.left + r.width * fx), y = Math.round(r.top + r.height * fy); if (y < innerHeight && document.elementFromPoint(x, y)?.closest('.card') === c) return { x, y }; } return null; })()`);
  if (spot) await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: spot.x, y: spot.y });
  await sleep(500);
  // (what shows under the pointer is the lifted COPY in .hand-lift-layer, the real card is see-through: Kevin's screenshot of Omnath losing its glow, log entry 508. The
  // first version of this step read the real card's face, which kept the glow while the copy on screen had none.)
  const hovered = await ev(`(() => { const c = document.querySelector('${inHand('Giant Growth')}'); const copy = document.querySelector('.hand-lift-layer > .card[data-copy-of="' + c.dataset.uid + '"]'); return { lifted: c.classList.contains('lifted'), copy: Boolean(copy), glow: copy ? getComputedStyle(copy.querySelector('.face')).boxShadow : '' }; })()`);
  check('pointing at the glowing card: the lifted copy that shows keeps the glow', hovered.lifted && hovered.copy && hovered.glow.includes('120, 215, 140'), JSON.stringify(hovered));
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-cast-glow.png');
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 600, y: 200 });
  await sleep(200);

  await menuTo(inHand('Thorn of Amethyst'), ['Play', 'Battlefield', 'Cast']);
  check('Thorn of Amethyst out: Giant Growth now costs {1}{G} and stops glowing', Boolean(await settle(async () => (await glows('Giant Growth')) === false)));

  await ev(`document.querySelector('#mana-pool .mana-step[data-color="G"]').click()`);
  check('one G in the mana box: Grizzly Bears and Giant Growth both glow', Boolean(await settle(async () => (await glows('Grizzly Bears')) === true && (await glows('Giant Growth')) === true)));

  // "Count mana from" (log entry 529): a Forest out, one G in the mana box, and both cost {1}{G} now
  const from = (value) => ev(`(() => { const s = document.getElementById('cast-glow-from'); s.value = '${value}'; s.dispatchEvent(new Event('change')); })()`);
  await from('pool');
  check('"Mana pool only": the one G alone pays for neither', Boolean(await settle(async () => (await glows('Grizzly Bears')) === false && (await glows('Giant Growth')) === false)));
  await ev(`document.querySelector('#mana-pool .mana-step[data-color="G"]').click()`);
  check('...two G in the mana box pay for both', Boolean(await settle(async () => (await glows('Grizzly Bears')) === true && (await glows('Giant Growth')) === true)));
  await from('board');
  check('"Board only": the Forest alone pays for neither, whatever the mana box holds', Boolean(await settle(async () => (await glows('Grizzly Bears')) === false && (await glows('Giant Growth')) === false)));
  await from('both');
  check('"Board and mana pool": both glow again', Boolean(await settle(async () => (await glows('Grizzly Bears')) === true && (await glows('Giant Growth')) === true)));

  await ev(`(() => { const c = document.getElementById('cast-glow'); c.checked = false; c.dispatchEvent(new Event('change')); })()`);
  await sleep(100);
  check('with "Show what I can cast" off, nothing glows', (await ev(`document.querySelectorAll('.castable').length`)) === 0);
  check('...and "Count mana from" is greyed out', await ev("document.getElementById('cast-glow-from').disabled"));
  await closeAllBrowsers();
} catch (error) {
  failures.push('the check script itself ran without an error');
  console.log(`FAIL  the check script itself ran without an error  (${error.message})`);
  await closeAllBrowsers();
} finally {
  await server?.close();
}
console.log(failures.length ? `${failures.length} of ${checks} cast glow checks FAILED.` : `All ${checks} cast glow checks passed.`);
process.exit(failures.length ? 1 : 0);
