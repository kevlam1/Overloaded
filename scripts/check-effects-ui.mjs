// Short browser check of the effects (frontend/src/vfx.js, anime.js) on the solo table: casting the commander draws the burst and plays a commander sound, then leaves nothing
// behind; under reduced motion only the sound; with Effects off neither; sorting the hand makes the cards hop. Real headless Chrome, the real card list.
// Run from the repo root: node scripts/check-effects-ui.mjs [--screenshot] (skipped without a card list: `npm run cards`).
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { buildCardIndex, matchDeck } from '../shared/card-match.mjs';
import { parseDeckText } from '../shared/deck-text.mjs';
import { makePreview, buildSavedDeck, serializeDeck } from '../shared/deck-preview.mjs';

if (!existsSync('frontend/public/data/cards.json')) { console.log('Effects checks skipped: no card list here yet. Run `npm run cards`.'); process.exit(0); }

const PORT = 5196;
const PAGE = `http://127.0.0.1:${PORT}/pages/solo/index.html`;
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) { failures.push(label); console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); } };

const TEXT = 'COMMANDER:\n1 Krenko, Mob Boss\n\nDECK:\n30 Mountain\n4 Lightning Bolt\n4 Goblin Guide\n4 Shock\n4 Sol Ring\n4 Goblin Matron';
const cards = JSON.parse(readFileSync('frontend/public/data/cards.json', 'utf8'));
const parsed = parseDeckText(TEXT);
const preview = makePreview(parsed, matchDeck(buildCardIndex(cards), parsed.entries));
const built = buildSavedDeck(preview, { name: 'Effects deck', text: TEXT, commanderIds: preview.commander.ids });
if (preview.counts.problem !== 0 || !built.ok) { console.log('The test deck could not be built.'); process.exit(1); }
const art = (url) => ({ type: 'image/svg+xml', text: `<svg xmlns="http://www.w3.org/2000/svg" width="146" height="204"><rect width="146" height="204" fill="hsl(${parseInt(url.split('/').pop().slice(0, 4), 16) % 360},45%,38%)"/></svg>` });

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('effects-ui', { width: 1366, height: 800 });
  const ev = (expression) => browser.eval(expression);
  const motion = (value) => browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  await browser.fakeImages('https://cards.scryfall.io/*', art);
  await browser.fakeImages('https://backs.scryfall.io/*', null);
  await browser.goto(PAGE);
  await ev(`localStorage.clear(); localStorage.setItem('overloaded.deck', ${JSON.stringify(serializeDeck(built.deck))});`);
  await browser.goto(PAGE);
  await waitFor(async () => (await ev("!document.getElementById('game').hidden")) || null, 15000, 50);
  await ev(`window.__plays = []; HTMLMediaElement.prototype.play = function () { window.__plays.push(new URL(this.src).pathname); return Promise.resolve(); };`); // (records which file plays; nothing is heard)

  // the commander from the command zone to the battlefield, and back, through its right-click menu
  const menuTo = async (selector, words) => {
    await ev(`document.querySelector(${JSON.stringify(selector)}).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 600, clientY: 400 }))`);
    await sleep(80);
    const labels = await ev(`[...document.querySelectorAll('[role="menuitem"]')].map((b) => b.textContent.trim())`);
    const hit = await ev(`(() => { const b = [...document.querySelectorAll('[role="menuitem"]')].find((b) => ${JSON.stringify(words)}.includes(b.textContent.trim())); if (!b) return false; b.click(); return true; })()`);
    await sleep(60);
    return hit ? true : labels;
  };
  const pieces = () => ev(`({ rings: document.querySelectorAll('.vfx-ring').length, sparks: document.querySelectorAll('.vfx-spark').length, name: document.querySelector('.vfx-name')?.textContent ?? '', all: document.querySelector('.vfx-layer')?.children.length ?? 0 })`);
  const plays = () => ev(`window.__plays.splice(0)`);

  await motion('no-preference');
  await waitFor(async () => (await ev("document.querySelectorAll('#hand > .card').length")) >= 7 || null, 10000, 50).catch(() => {}); // (the opening deal plays a draw sound per card: under load it was still going when the cast was recorded)
  await sleep(400); await plays();
  const cast =await menuTo('#command .card', ['Play', 'Battlefield', 'Cast']);
  await sleep(250);
  const during = await pieces();
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-effects.png');
  const heard = await plays();
  check('casting the commander draws the burst (rings, sparks, its name) and plays one commander sound', cast === true && during.rings === 2 && during.sparks === 18 && during.name === 'Krenko, Mob Boss' && heard.length === 1 && /^\/sfx\/commander-play-/.test(heard[0]), JSON.stringify({ cast, during, heard }));
  await sleep(1800);
  check('the effect leaves nothing behind: the layer is empty and the card keeps no size or transform of its own', (await pieces()).all === 0 && (await ev(`(() => { const c = document.querySelector('#battlefield > .card'); return c.style.scale + c.style.transform; })()`)) === '');

  await menuTo('#battlefield > .card', ['Command zone', 'Move to command zone']);
  await motion('reduce');
  await menuTo('#command .card', ['Play', 'Battlefield', 'Cast']);
  await sleep(200);
  check('under reduced motion only the sound plays: nothing moves', (await pieces()).all === 0 && (await plays()).length === 1);

  await menuTo('#battlefield > .card', ['Command zone', 'Move to command zone']);
  await motion('no-preference');
  await ev(`(() => { const c = document.getElementById('effects-on'); c.checked = false; c.dispatchEvent(new Event('change')); })()`);
  await menuTo('#command .card', ['Play', 'Battlefield', 'Cast']);
  await sleep(200);
  check('with Effects off in Settings: no burst and no sound', (await pieces()).all === 0 && (await plays()).length === 0 && (await ev(`JSON.parse(localStorage.getItem('overloaded.effects')).on`)) === false);
  await ev(`(() => { const c = document.getElementById('effects-on'); c.checked = true; c.dispatchEvent(new Event('change')); })()`);

  // sorting the hand: A-Z, then Sort once
  const sorted = await ev(`(() => { const az = [...document.querySelectorAll('.hand-bar button')].find((b) => b.textContent.startsWith('A-Z')); if (!az) return 'no A-Z'; az.click(); const once = [...document.querySelectorAll('.hand-bar button')].find((b) => /^Sort the hand once/.test(b.title ?? '')); if (!once || once.hidden) return 'auto'; once.click(); return 'once'; })()`);
  // (the most cards seen hopping in any frame of 600 ms: one look at 120 ms missed the short hop when the whole suite ran at once, 2026-12-07)
  await ev(`window.__hop = 0; (() => { const t0 = performance.now(); const f = () => { window.__hop = Math.max(window.__hop, [...document.querySelectorAll('#hand > .card > .face')].filter((x) => x.style.translate && x.style.translate !== '0px 0px' && x.style.translate !== 'none').length); if (performance.now() - t0 < 600) requestAnimationFrame(f); }; f(); })()`);
  await sleep(650);
  const hopping = await ev('window.__hop');
  await sleep(1200);
  const after = await ev(`[...document.querySelectorAll('#hand > .card > .face')].filter((f) => f.style.translate).length`);
  check('sorting the hand makes the cards hop, and they settle with no style left on them', hopping > 0 && after === 0, JSON.stringify({ sorted, hopping, after }));

  // a changed life total (2026-12-08): the arrow keys on the number, Shift for 5
  const lifeKey = (key, shiftKey = false) => ev(`document.getElementById('life').dispatchEvent(new KeyboardEvent('keydown', { key: '${key}', shiftKey: ${shiftKey}, bubbles: true, cancelable: true }))`);
  const lifeLook = () => ev(`(() => { const n = document.getElementById('life'); const d = document.querySelector('.vfx-life-delta'); return { text: n.textContent, classes: [...n.classList].filter((c) => c.startsWith('life-fx')).sort(), roll: n.dataset.roll ?? null, delta: d ? { text: d.textContent, kind: d.className, moved: d.style.translate !== '' } : null, deltas: document.querySelectorAll('.vfx-life-delta').length, inline: [n.style.translate, n.style.transform, n.style.getPropertyValue('--life-base')].join('|') }; })()`);
  await motion('no-preference');
  const lifeAt = Number(await ev(`document.getElementById('life').textContent`));
  await lifeKey('ArrowDown', true);
  await sleep(120);
  const hit = await lifeLook();
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-life.png');
  check('losing 5 life: the number flashes red and rolls, the text is already the new total, and a big "-5" floats up from it',
    hit.text === String(lifeAt - 5) && hit.classes.includes('life-fx-loss') && hit.classes.includes('life-fx-rolling') && Number(hit.roll) <= lifeAt && Number(hit.roll) >= lifeAt - 5 && hit.deltas === 1 && hit.delta.text === `${String.fromCharCode(0x2212)}5` && /loss big/.test(hit.delta.kind) && hit.delta.moved, JSON.stringify({ lifeAt, hit }));
  await sleep(1600);
  const settled = await lifeLook();
  check('the life effect leaves nothing behind: no class, no rolling number, no style, no floating change', settled.classes.length === 0 && settled.roll === null && settled.deltas === 0 && settled.inline === '||' && settled.text === String(lifeAt - 5), JSON.stringify(settled));
  await lifeKey('ArrowUp');
  await sleep(120);
  const gain = await lifeLook();
  check('gaining 1 life: a green flash and a small "+1"', gain.classes.includes('life-fx-gain') && gain.delta?.text === '+1' && /gain/.test(gain.delta.kind) && !/big/.test(gain.delta.kind), JSON.stringify(gain));
  await sleep(1600);
  await motion('reduce');
  await lifeKey('ArrowDown', true);
  await sleep(120);
  const still = await lifeLook();
  check('under reduced motion: the flash and the change, which fades in place; no roll, no shake', still.classes.join() === 'life-fx-loss' && still.roll === null && still.delta?.text === `${String.fromCharCode(0x2212)}5` && !still.delta.moved && still.inline === '||', JSON.stringify(still));
  await sleep(1600);
  await motion('no-preference');
  await ev(`(() => { const c = document.getElementById('effects-on'); c.checked = false; c.dispatchEvent(new Event('change')); })()`);
  await lifeKey('ArrowDown');
  await sleep(120);
  const off = await lifeLook();
  check('with Effects off: the life total changes with no effect', off.classes.length === 0 && off.deltas === 0 && off.roll === null && off.text === String(lifeAt - 10), JSON.stringify(off));
  await ev(`(() => { const c = document.getElementById('effects-on'); c.checked = true; c.dispatchEvent(new Event('change')); })()`);

  // the turn handoff (2026-12-08): Next turn sweeps "Your turn" and the turn number across the board
  const sweepLook = () => ev(`(() => { const s = [...document.querySelectorAll('.vfx-turn')]; const b = document.getElementById('my-board').getBoundingClientRect(); return { count: s.length, classes: s[0]?.className ?? '', text: s[0] ? [...s[0].querySelectorAll('strong, span')].map((n) => n.textContent) : [], across: s[0] ? Math.abs(s[0].getBoundingClientRect().width - b.width) < 2 : false, anim: s[0] ? getComputedStyle(s[0]).animationName : '', letters: s[0] ? s[0].querySelectorAll('strong > i').length : 0, turn: document.getElementById('turn').textContent }; })()`);
  const nextTurnClick = () => ev(`(() => { const t = document.getElementById('turn').textContent; const b = document.getElementById('next-turn'); b.click(); if (document.getElementById('turn').textContent === t) b.click(); })()`); // (the button first skips to the End step)
  await motion('no-preference');
  await nextTurnClick();
  await sleep(350);
  const sweep = await sweepLook();
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-turn.png');
  check('Next turn: one band sweeps across the board with "Your turn" and the new turn number', sweep.count === 1 && /\bmine\b/.test(sweep.classes) && JSON.stringify(sweep.text) === JSON.stringify(['Your turn', `Turn ${sweep.turn}`]) && sweep.across && sweep.anim === 'vfx-turn-wipe-mine' && sweep.letters === 9, JSON.stringify(sweep));
  if (process.argv.includes('--screenshot')) { await sleep(650); await browser.screenshot('scratch-turn-held.png'); await sleep(1650); } else await sleep(2300);
  check('the band is gone after its sweep', (await sweepLook()).count === 0);
  await motion('reduce');
  await nextTurnClick();
  await sleep(200);
  const stillSweep = await sweepLook();
  check('under reduced motion the band only fades in place', stillSweep.count === 1 && /\bstill\b/.test(stillSweep.classes) && stillSweep.anim === 'vfx-turn-fade', JSON.stringify(stillSweep));
  await sleep(1600);
  await motion('no-preference');
  await ev(`(() => { const c = document.getElementById('effects-on'); c.checked = false; c.dispatchEvent(new Event('change')); })()`);
  await nextTurnClick();
  await sleep(200);
  check('with Effects off: no band', (await sweepLook()).count === 0);
  await ev(`(() => { const c = document.getElementById('effects-on'); c.checked = true; c.dispatchEvent(new Event('change')); })()`);

  // death and exile (2026-12-08): a card of the hand is played, then sent from the battlefield to the graveyard or exile with its menu
  const NOT_COMMANDER = '#battlefield > .card:not([aria-label^="Krenko"])';
  const ghostLook = () => ev(`(() => { const g = [...document.querySelectorAll('.vfx-ghost')]; const c = (x) => { const r = x.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }; return { ghosts: g.map((x) => x.className), pictures: g.filter((x) => x.querySelector('img')?.getAttribute('src')).length, embers: document.querySelectorAll('.vfx-ember').length, rings: document.querySelectorAll('.vfx-ring').length, at: g[0] ? c(g[0]) : null, pile: g[0] ? c(document.getElementById(/exile/.test(g[0].className) ? 'pile-exile' : 'pile-graveyard')) : null }; })()`);
  const playOne = async () => { await menuTo('#hand > .card', ['Play', 'Battlefield', 'Cast']); await sleep(300); return ev(`document.querySelectorAll(${JSON.stringify(NOT_COMMANDER)}).length`); };
  const far = (look) => (look.at && look.pile ? Math.hypot(look.at[0] - look.pile[0], look.at[1] - look.pile[1]) : null);
  await motion('no-preference');
  const played = await playOne();
  const moved = await menuTo(NOT_COMMANDER, ['Graveyard']);
  await sleep(120);
  const dying = await ghostLook();
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-death.png');
  await sleep(480);
  const landing = await ghostLook();
  check('a card put into the graveyard leaves a ghost with its picture where it was, with embers, and the ghost flies toward the graveyard',
    played > 0 && moved === true && dying.ghosts.length === 1 && /graveyard/.test(dying.ghosts[0]) && dying.pictures === 1 && dying.embers === 12 && far(landing) !== null && far(landing) < far(dying) - 40, JSON.stringify({ played, moved, dying, landing: { at: landing.at, far: far(landing), from: far(dying) } }));
  await sleep(900);
  check('the ghost leaves nothing behind', JSON.stringify(await ghostLook()).includes('"ghosts":[],"pictures":0,"embers":0,"rings":0'));
  await playOne();
  await menuTo(NOT_COMMANDER, ['Exile']);
  await sleep(150);
  const exiled = await ghostLook();
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-exile.png');
  check('a card exiled: a white ghost with a ring and no embers', exiled.ghosts.length === 1 && /exile/.test(exiled.ghosts[0]) && exiled.rings === 1 && exiled.embers === 0, JSON.stringify(exiled));
  await sleep(1300);
  await motion('reduce');
  await playOne();
  await menuTo(NOT_COMMANDER, ['Graveyard']);
  await sleep(150);
  check('under reduced motion: no ghost (the card simply goes)', (await ghostLook()).ghosts.length === 0);
  await motion('no-preference');
  await ev(`(() => { const c = document.getElementById('effects-on'); c.checked = false; c.dispatchEvent(new Event('change')); })()`);
  await playOne();
  await menuTo(NOT_COMMANDER, ['Exile']);
  await sleep(150);
  check('with Effects off: no ghost', (await ghostLook()).ghosts.length === 0);
  await ev(`(() => { const c = document.getElementById('effects-on'); c.checked = true; c.dispatchEvent(new Event('change')); })()`);
  const errors = browser.logs.filter((line) => /exception|uncaught|error/i.test(line));
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally {
  await closeAllBrowsers();
  await server?.close();
}
if (failures.length) { console.log(`${failures.length} of ${checks} effects checks FAILED.`); process.exit(1); }
console.log(`All ${checks} effects checks passed.`);
