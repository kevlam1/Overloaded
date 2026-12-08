// Short browser check of the game-over banner and the recap window (frontend/src/recap.js, Kevin 2026-12-08), drawn from a made-up three-player match that
// shared/match-recap.mjs gathers here in Node: one check per thing a player does. Real headless Chrome; the window is the same one the table and the lobby open.
// The two-browser check of the whole flow (concede, the banner on both pages, the recap in the lobby after End match) is in check-lobby-deck-live.mjs.
// Run from the repo root: node scripts/check-recap-ui.mjs [--screenshot]
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { newRecap, noteRecap, endRecap, recapView } from '../shared/match-recap.mjs';

const PORT = 5208;
const PAGE = `http://127.0.0.1:${PORT}/pages/solo/index.html`; // (any page that loads overlays.css; recap.js is imported into it below)
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) { failures.push(label); console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); } };

// Alice wins on turn 8; Bob is marked dead on turn 6 after going below 0; Cy, whose name is markup, concedes on turn 7
const MARKUP = '<img src=x onerror="window.__ran = 1">Cy';
const lives = { a: [40, 40, 37, 37, 30, 30, 28, 28], b: [40, 33, 33, 20, 12, -2, -2, -2], c: [40, 40, 40, 35, 35, 31, 31, 31] };
let recap = newRecap(1, 0);
for (let turn = 1; turn <= 8; turn++) {
  recap = noteRecap(recap, { turn, players: [
    { uid: 'a', name: 'Alice', color: '#d9b45f', life: lives.a[turn - 1], battlefield: Array.from({ length: turn }, (_, n) => `c${n}`), cd: 0 },
    { uid: 'b', name: 'Bob', color: '#4fb3a5', life: lives.b[turn - 1], battlefield: [], cd: turn >= 4 ? 7 : 0, out: turn >= 6 ? 'dead' : null },
    { uid: 'c', name: MARKUP, color: '#9b8cf0', life: lives.c[turn - 1], battlefield: ['x1'], out: turn >= 7 ? 'conceded' : null },
  ] });
}
const view = recapView(endRecap(recap, 23 * 60000, 'a'), ['a', 'b', 'c']);

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('recap-ui', { width: 1366, height: 800 });
  const ev = (expression) => browser.eval(expression);
  const mouse = (type, x, y) => browser.send('Input.dispatchMouseEvent', { type, x, y, button: 'none', buttons: 0 });
  const key = async (name, code) => { await browser.send('Input.dispatchKeyEvent', { type: 'keyDown', key: name, code, windowsVirtualKeyCode: { ArrowLeft: 37, Escape: 27 }[name] }); await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code }); await sleep(80); };
  await browser.goto(PAGE);
  await ev(`localStorage.clear(); ${process.argv.includes('--light') ? "localStorage.setItem('overloaded.theme', 'light');" : ''}`); // (--light: the light theme)
  await browser.goto(PAGE);
  await waitFor(async () => (await ev("document.readyState === 'complete'")) || null, 15000, 50);
  await ev(`import('/src/recap.js').then((m) => { window.__recap = m; window.__closed = 0; m.showRecap(${JSON.stringify(view)}, { onClose: () => { window.__closed++; } }); return true; })`);

  // opening it: a row per player in seat order, the result of each, their numbers, and names put in as text
  const rows = await ev(`[...document.querySelectorAll('.recap-window tbody tr')].map((r) => [...r.querySelectorAll('td')].map((td) => td.textContent))`);
  check('the recap opens with the winner and the length of the match', (await ev(`document.querySelector('.recap-title')?.textContent + ' / ' + document.querySelector('.recap-sub')?.textContent`)) === `Alice wins / 8 turns ${String.fromCharCode(0x00b7)} 23 min`);
  const minus = String.fromCharCode(0x2212);
  check('a row per player in seat order: life, biggest hit, commander damage, cards played and how each ended', JSON.stringify(rows.map((r) => [r[0], r[2], r[3], r[4], r[5], r[6]])) === JSON.stringify([['Alice', '28', `${minus}7 (turn 5)`, '0', '7', 'Winner'], ['Bob', `${minus}2`, `${minus}14 (turn 6)`, '7', '0', 'Died, turn 6'], [MARKUP, '31', `${minus}5 (turn 4)`, '0', '0', 'Conceded, turn 7']]), JSON.stringify(rows));
  check('a name that is markup is shown as text: no picture is made and nothing runs', (await ev(`document.querySelectorAll('.recap-window img').length`)) === 0 && (await ev('window.__ran')) === undefined);
  const lines = await ev(`[...document.querySelectorAll('.recap-chart')].map((c) => ({ stroke: c.querySelector('path')?.getAttribute('stroke'), zero: Boolean(c.querySelector('.recap-zero')), w: c.getAttribute('width'), h: c.getAttribute('height'), fill: c.getAttribute('fill') }))`);
  check("each row has a life line in its player's color, a hairline at 0 life (someone went below it), and the chart's size and fill set on it", JSON.stringify(lines.map((l) => l.stroke)) === JSON.stringify(['#d9b45f', '#4fb3a5', '#9b8cf0']) && lines.every((l) => l.zero && l.w && l.h && l.fill === 'none'), JSON.stringify(lines));

  // pointing at turn 4 on Bob's chart: one readout with every player's life at that turn, and the hairline on every chart
  const at = await ev(`(() => { const c = document.querySelectorAll('.recap-chart')[1].getBoundingClientRect(); return { x: c.left + 5 + (3 / 7) * (c.width - 10), y: c.top + c.height / 2 }; })()`);
  await mouse('mouseMoved', at.x - 40, at.y - 60); await sleep(60);
  await mouse('mouseMoved', at.x, at.y); await sleep(120);
  const tip = () => ev(`(() => { const t = document.querySelector('.recap-tip'); return t && !t.hidden ? { head: t.querySelector('.recap-tip-head').textContent, rows: [...t.querySelectorAll('.recap-tip-row')].map((r) => r.querySelector('strong').textContent + ' ' + r.querySelector('.recap-tip-name').textContent), crosses: [...document.querySelectorAll('.recap-cross')].filter((c) => c.getAttribute('visibility') === 'visible').length } : null; })()`);
  const pointed = await tip();
  check("pointing at turn 4 on a chart shows one readout with every player's life at that turn, and a hairline on every chart", JSON.stringify(pointed) === JSON.stringify({ head: 'Turn 4', rows: ['37 Alice', '20 Bob', `35 ${MARKUP}`], crosses: 3 }), JSON.stringify(pointed));
  if (process.argv.includes('--screenshot')) await browser.screenshot('scratch-recap-ui.png');
  await mouse('mouseMoved', 20, 20); await sleep(100);
  check('moving away hides the readout and the hairlines', (await tip()) === null);

  // the keyboard: a chart takes focus and the arrow keys read each turn
  await ev(`document.querySelectorAll('.recap-chart')[0].focus()`); await sleep(60);
  const focused = await tip();
  await key('ArrowLeft', 'ArrowLeft');
  const stepped = await tip();
  check('a chart with the keyboard focus reads the turn last pointed at (one turn for the window), and the left arrow the turn before', focused?.head === 'Turn 4' && stepped?.head === 'Turn 3' && stepped.rows[1] === '33 Bob', JSON.stringify({ focused, stepped }));
  await key('Escape', 'Escape');
  check('Escape closes the window and tells the page once', (await ev(`document.querySelectorAll('.recap-layer').length`)) === 0 && (await ev('window.__closed')) === 1);

  // the banner: made once, left alone when nothing changed, and Hide takes it away
  const banner = await ev(`(() => { window.__hid = 0; const words = { title: 'Bob wins', line: 'The host ends the match.', color: '#4fb3a5', onHide: () => { window.__hid++; } }; const first = window.__recap.showGameOver(words); const again = window.__recap.showGameOver(words); return { first: Boolean(first), again: again === null, count: document.querySelectorAll('.game-over').length, end: Boolean(document.querySelector('.game-over-end')), text: document.querySelector('.game-over-title').textContent }; })()`);
  check('the banner is made once and left alone when nothing changed; a player who is not the host has no End the match', banner.first && banner.again && banner.count === 1 && !banner.end && banner.text === 'Bob wins', JSON.stringify(banner));
  await ev(`document.querySelector('.game-over-hide').click()`);
  check('Hide takes the banner away and tells the page', (await ev(`document.querySelectorAll('.game-over').length`)) === 0 && (await ev('window.__hid')) === 1);
  check('no page errors', !browser.logs.some((l) => /^exception:/.test(l)), browser.logs.filter((l) => /^exception:/.test(l)).join(' | ').slice(0, 300));
  await closeAllBrowsers();
} catch (error) {
  check('the check script itself ran without an error', false, error.message);
} finally {
  await closeAllBrowsers().catch(() => {});
  if (server) await server.close();
}
if (failures.length) { console.log(`${failures.length} of ${checks} recap checks FAILED.`); process.exit(1); }
console.log(`All ${checks} recap checks passed.`);
