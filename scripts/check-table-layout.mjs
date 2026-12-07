// Checks the Seats table's layout (frontend/src/style.css, "the Seats table, version 3"; Kevin, 2026-11-20; the shell of the redesign, src/styles/game-shell.css, 2026-11-24) in a real headless Chrome
// at several window sizes with 1 to 3 other players, in Grid view, with the top bar and the rail (Players, history, stack, your console) on the right.
// The real page and style sheet are loaded; the game itself is not (that needs a database), so the page is put into the playing state and filled with busy content built like the page's own:
// full battlefields, a hand of 7, card backs for the others' hands, counters. Short on purpose: per size and count, the page does not scroll, every player has an area of their own in the window,
// in each area the battlefield is under the head and nothing of the area rests on it (piles, the resting hand), and the cards are big enough to see.
// Run from the repo root: node scripts/check-table-layout.mjs [--screenshot]
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, sleep, waitFor } from './lib/browser.mjs';

const PORT = 5203;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const SIZES = [[1366, 650], [1366, 768], [1280, 720], [1600, 900], [1920, 950]];
let checks = 0;
const failures = [];
function check(label, pass, detail = '') {
  checks++;
  if (!pass) { failures.push(label); console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); }
}

// The page's own structure for the other players (frontend/pages/table/table.js opponentPanel), with busy content, and cards in your own battlefield and hand.
const FILL = (opponents) => `(() => {
  const make = (tag, className, text) => { const e = document.createElement(tag); if (className) e.className = className; if (text !== undefined) e.textContent = text; return e; };
  const card = (n, tapped) => { const b = make('button', 'card' + (tapped ? ' tapped' : '')); b.type = 'button'; const face = make('span', 'face'); face.append(make('span', 'fallback', 'Card ' + n)); b.append(face); return b; };
  // a battlefield is a 112 by 50 grid, a card 7 by 10 (shared/board-grid.mjs): lands from the bottom-left, the rest from the top-left
  const board = (grid, lands, others) => { grid.replaceChildren(); const put = (n, col, row, kind) => { const b = card(n, false); b.dataset.col = String(col); b.dataset.row = String(row); b.dataset.kind = kind; grid.append(b); }; for (let i = 0; i < lands; i++) put(i, (i % 16) * 7, 40 - 10 * Math.floor(i / 16), 'land'); for (let i = 0; i < others; i++) put(100 + i, (i % 16) * 7, 10 * Math.floor(i / 16), 'other'); };
  const pile = (zone, label, count) => { const b = make('button', 'opp-pile pile-stack'); b.type = 'button'; b.dataset.zone = zone; b.dataset.label = label; b.dataset.count = String(count); b.dataset.empty = 'false'; const layers = make('span', 'stack-layers'); layers.append(make('span', 'stack-layer'), make('span', 'stack-layer'), make('span', 'stack-face' + (zone === 'library' ? ' back' : ''))); b.append(layers); return b; };
  document.body.classList.add('playing', 'seats', 'rail-on');
  // the rail as the page fills it in Grid view (frontend/src/tool-dock.js layout('grid')): Players, the history, the stack and your console, top to bottom
  const rail = document.querySelector('.tool-dock[data-dock="rail"]'); rail.hidden = false;
  for (const tool of [document.getElementById('players-panel'), document.getElementById('history-bar'), document.getElementById('stack-window'), document.querySelector('.actions-panel')]) { tool.classList.add('tool-docked'); rail.append(tool); }
  document.getElementById('players-panel').hidden = false;
  document.body.dataset.seats = String(${opponents} + 1);
  document.body.dataset.view = 'grid';
  document.getElementById('game').hidden = false;
  document.getElementById('opponents').hidden = false;
  document.getElementById('blocked').hidden = true;
  const list = document.getElementById('opponent-list');
  list.replaceChildren();
  if (${opponents} === 3) document.getElementById('seat-me').dataset.corner = 'br'; else delete document.getElementById('seat-me').dataset.corner;
  document.body.dataset.facing = 'turned'; // (this check measures where things are in each area, so only the battlefields are turned, not whole areas: the default since 2026-11-28 turns the areas across from you)
  for (let n = 1; n <= ${opponents}; n++) {
    const section = make('section', 'opponent seat-area' + (n === 1 ? ' active' : ''));
    section.dataset.slot = 'o' + n;
    if (${opponents} === 3) section.dataset.corner = ['bl', 'tl', 'tr'][n - 1]; // (four players sit as the page seats them: you, seat 1, bottom right; seat 2 beside you; 3 across from you, 4 across from 2; Kevin 2026-11-28)
    const title = make('h3', 'seat-name', 'Seat ' + (n + 1) + ': Opponent number ' + n);
    const life = make('strong', 'opp-life', '40');
    const counters = make('div', 'opponent-counters counter-chips'); for (const text of ['3', '21']) { const chip = make('span', 'counter-chip'); chip.append(make('strong', 'chip-count', text)); counters.append(chip); }
    const lifeBox = make('div', 'opp-life-box'); lifeBox.append(life, counters);
    const head = make('div', 'seat-head opp-info'); head.append(lifeBox, title);
    const grid = make('div', 'battlefield'); board(grid, 12, 14);
    const field = make('div', 'opp-field'); field.append(grid);
    const backs = make('div', 'opp-backs'); for (let i = 0; i < 7; i++) { const b = make('span', 'opp-back'); b.style.setProperty('--i', String(i - 3)); backs.append(b); }
    const hand = make('div', 'opp-hand'); hand.append(backs);
    const command = make('div', 'row opp-command'); command.append(card(900, false));
    const commandBox = make('div', 'opp-command-zone'); commandBox.append(command, make('span', 'opp-zone-label', 'CMD'));
    const zones = make('div', 'opp-zones'); zones.append(pile('library', 'Library', 61), pile('graveyard', 'Graveyard', 12), pile('exile', 'Exile', 3), commandBox);
    const body = make('div', 'opp-body'); body.append(field, hand, make('span', 'hand-pill opp-hand-pill', 'Hand 7'), zones);
    section.append(head, make('p', 'hint opp-stats', 'Hand 7 · Library 61'), body);
    list.append(section);
  }
  board(document.getElementById('battlefield'), 12, 20);
  const myHand = document.getElementById('hand'); for (let i = 0; i < 7; i++) myHand.append(card(500 + i, false)); document.getElementById('hand-count').textContent = '7';
  document.getElementById('status').textContent = 'Back at your game.';
  window.dispatchEvent(new Event('resize'));
  return true;
})()`;

const RECTS = `(() => {
  const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height }; };
  const tall = (sel) => [...document.querySelectorAll(sel)].map((c) => { const b = c.getBoundingClientRect(); return Math.max(b.width, b.height); });
  const areas = [...document.querySelectorAll('.seat-area')].map((a) => ({
    mine: a.id === 'seat-me', area: r(a), overflow: Math.max(a.scrollHeight - a.clientHeight, a.scrollWidth - a.clientWidth),
    board: r(a.querySelector('.battlefield')), head: r(a.querySelector('.seat-head')),
    piles: [...a.querySelectorAll('.opp-pile, .opp-command > *, #piles-section .pile-stack, #command .cmd-slot, #command-zone .cmd-slot')].map(r).filter((p) => p.width > 0), // (the command places themselves: their boxes are flattened in the four-player Grid column, entry 449)
    resting: [...a.querySelectorAll('#hand > .card, .opp-back')].map(r),
  }));
  return {
    myCols: Number(getComputedStyle(document.getElementById('battlefield')).getPropertyValue('--cols')) || null,
    // the spacing of the drawn cell lines, in px: the first two numbers of the computed background-size (percentages of the board)
    lines: (() => { const b = document.getElementById('battlefield'); const parts = (getComputedStyle(b).backgroundSize.match(/-?[0-9.]+(?:e-?[0-9]+)?%/g) ?? []).slice(0, 2).map(parseFloat); return parts.length === 2 ? { x: parts[0] / 100 * b.clientWidth, y: parts[1] / 100 * b.clientHeight, raw: getComputedStyle(b).backgroundSize.slice(0, 80) } : { raw: getComputedStyle(b).backgroundSize.slice(0, 80) }; })(),
    win: { w: innerWidth, h: innerHeight }, scroll: { docH: document.documentElement.scrollHeight, docW: document.documentElement.scrollWidth },
    areas, life: r(document.getElementById('life-area')), bar: r(document.querySelector('.actions-panel')), hud: r(document.querySelector('.seats-hud')),
    rail: r(document.querySelector('.tool-dock[data-dock="rail"]')), gameBar: r(document.getElementById('game-bar')), turn: r(document.getElementById('turn')), save: r(document.getElementById('save-chip')),
    handCardH: tall('#hand > .card'), mineCardH: tall('#battlefield > .card'), oppCardH: tall('.opponent .battlefield > .card'), pileW: [...document.querySelectorAll('#piles-section .pile-stack .stack-layers, .opp-pile .stack-layers')].map((e) => e.getBoundingClientRect().width),
  };
})()`;

const inside = (a, b, slack = 1) => a.left >= b.left - slack && a.top >= b.top - slack && a.right <= b.right + slack && a.bottom <= b.bottom + slack;
const apart = (a, b, slack = 0) => a.right <= b.left + slack || b.right <= a.left + slack || a.bottom <= b.top + slack || b.bottom <= a.top + slack;

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  for (const [w, h] of SIZES) {
    const browser = await openBrowser('table-layout', { width: w, height: h });
    await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    for (const opponents of [1, 2, 3]) {
      const label = `${w}x${h}, ${opponents + 1} players`;
      await browser.goto(`${ORIGIN}/table/ABCDEF`);
      await waitFor(async () => (await browser.eval("Boolean(document.querySelector('.tool-dock[data-dock=\"rail\"]'))")) || null, 10000, 50); // (the page makes its rail when its script has run: about 300 ms on a cold load, so a fixed wait was a race)
      await browser.eval(FILL(opponents));
      await sleep(250);
      const m = await browser.eval(RECTS);
      const win = { left: 0, top: 0, right: m.win.w, bottom: m.win.h };
      const mine = m.areas.find((a) => a.mine);
      check(`${label}: the page does not scroll`, m.scroll.docH <= m.win.h + 1 && m.scroll.docW <= m.win.w + 1, JSON.stringify(m.scroll));
      check(`${label}: every player has an area in the window, none overlapping, yours at the bottom`, m.areas.length === opponents + 1 && m.areas.every((a) => inside(a.area, win)) && m.areas.every((a, i) => m.areas.every((b, j) => i === j || apart(a.area, b.area, 1))) && Math.abs(mine.area.bottom - m.win.h) <= 6, JSON.stringify(m.areas.map((a) => a.area)));
      check(`${label}: the areas are under the top bar and left of the rail, which runs to the bottom of the window and is at least 240 px wide (narrower in Grid view since entry 448)`, m.areas.every((a) => a.area.top >= m.gameBar.bottom - 1 && a.area.right <= m.rail.left + 1) && m.rail.right >= m.win.w - 1 && m.rail.bottom >= m.win.h - 1 && m.rail.top >= m.gameBar.bottom - 1 && m.rail.width >= 240, JSON.stringify({ bar: m.gameBar, rail: m.rail }));
      check(`${label}: my battlefield's cells are square: 30 rows and as many columns as its width holds (${m.myCols} columns)`, Number.isInteger(m.myCols) && Math.abs(m.myCols - mine.board.width / (mine.board.height / 30)) < 1.5, JSON.stringify({ cols: m.myCols, board: mine.board })); // (the page measures whole pixels, this the exact box: up to one column apart)
      check(`${label}: ...and the marks drawn on it (one per cell) are square too (${m.lines.x?.toFixed(2)} by ${m.lines.y?.toFixed(2)} px)`, Number.isFinite(m.lines.x) && Number.isFinite(m.lines.y) && Math.abs(m.lines.x - m.lines.y) / m.lines.y < 0.02, JSON.stringify(m.lines));
      if (opponents === 3) check(`${label}: in every area the battlefield fills it from the top and from its inner edge to its pile column, which stands at the outer edge beside it (Kevin, 2026-12-06, entry 446)`, m.areas.every((a) => inside(a.board, a.area, 1) && a.board.top - a.area.top <= 10 && a.board.width > 150 && Math.min(a.board.left - a.area.left, a.area.right - a.board.right) <= 10 && a.piles.length >= 4 && (a.piles.every((p) => p.right <= a.board.left + 1) || a.piles.every((p) => p.left >= a.board.right - 1))), JSON.stringify(m.areas.map((a) => [a.board, Math.min(...a.piles.map((p) => p.left)), Math.max(...a.piles.map((p) => p.right))])));
      else check(`${label}: in every area the battlefield fills it from edge to edge from the top, and the piles are under it (Kevin, 2026-11-23)`, m.areas.every((a) => inside(a.board, a.area, 1) && a.board.top - a.area.top <= 10 && a.board.left - a.area.left <= 10 && a.area.right - a.board.right <= 10 && a.board.width > 150 && Math.min(...a.piles.map((p) => p.top)) >= a.board.bottom - 1), JSON.stringify(m.areas.map((a) => [a.board, Math.min(...a.piles.map((p) => p.left))])));
      check(`${label}: in every area the piles are whole, inside it and off the battlefield`, m.areas.every((a) => a.piles.length >= 4 && a.piles.every((p) => inside(p, a.area, 1) && apart(p, a.board, 1))), JSON.stringify(m.areas.map((a) => a.piles.filter((p) => !apart(p, a.board, 1)))));
      check(`${label}: no resting hand card (yours or a back of theirs) covers more than 3 px of a battlefield`, m.areas.every((a) => a.resting.every((c) => apart(c, a.board, 3))), JSON.stringify(m.areas.map((a) => [a.board.bottom, Math.min(...a.resting.map((c) => c.top))])));
      check(`${label}: the top bar holds the turn, the save state and the menu; your console (life and buttons) is whole, at the bottom of the rail`, inside(m.turn, m.gameBar, 1) && inside(m.save, m.gameBar, 1) && inside(m.hud, m.gameBar, 1) && inside(m.bar, m.rail, 1) && inside(m.life, m.bar, 1) && m.rail.bottom - m.bar.bottom <= 2, JSON.stringify({ bar: m.bar, life: m.life, rail: m.rail }));
      const minHand = Math.min(...m.handCardH); const minMine = Math.min(...m.mineCardH); const minOpp = Math.min(...m.oppCardH); const minPile = Math.min(...m.pileW);
      check(`${label}: cards are big enough to see: hand ${Math.round(minHand)} px, yours ${Math.round(minMine)} px, theirs ${Math.round(minOpp)} px, piles ${Math.round(minPile)} px wide (at least 60, 28, 28 and 28)`, minHand >= 60 && minMine >= 28 && minOpp >= 28 && minPile >= 28);
      if (process.argv.includes('--screenshot') && (w === 1366 || w === 1920) && h !== 650) await browser.screenshot(`scratch-layout-${w}x${h}-${opponents + 1}.png`);
    }
    // Sidebar view (picked in the lobby): your area large, the others hidden (their seat cards are in the rail); the battlefield reaches the area's right edge, over the row of piles
    {
      const label = `${w}x${h}, Sidebar view`;
      await browser.goto(`${ORIGIN}/table/ABCDEF`);
      await waitFor(async () => (await browser.eval("Boolean(document.querySelector('.tool-dock[data-dock=\"rail\"]'))")) || null, 10000, 50); // (the page makes its rail when its script has run: about 300 ms on a cold load, so a fixed wait was a race)
      await browser.eval(FILL(3));
      await browser.eval(`(() => { document.body.dataset.view = 'sidebar'; document.getElementById('seat-me').classList.add('focused'); document.querySelectorAll('#opponent-list .opponent').forEach((o) => o.classList.add('offstage')); window.dispatchEvent(new Event('resize')); })()`);
      await sleep(300);
      const m = await browser.eval(RECTS);
      const mine = m.areas.find((a) => a.mine);
      check(`${label}: only your area shows, between the top bar and the bottom, left of the rail`, m.areas.filter((a) => a.area.width > 0).length === 1 && mine.area.top >= m.gameBar.bottom - 1 && mine.area.right <= m.rail.left + 1 && Math.abs(mine.area.bottom - m.win.h) <= 6, JSON.stringify(mine.area));
      const pilesTop = Math.min(...mine.piles.map((p) => p.top));
      check(`${label}: the battlefield runs from the left edge of the large area to its right edge, the piles under it`, mine.board.left - mine.area.left <= 10 && mine.area.right - mine.board.right <= 10 && pilesTop >= mine.board.bottom - 1 && mine.piles.every((p) => inside(p, mine.area, 1)), JSON.stringify({ area: mine.area, board: mine.board, pilesTop }));
      check(`${label}: ...its cells are square, 40 rows in Sidebar view (Kevin, 2026-11-26; ${m.myCols} columns) and no resting hand card covers it`, Number.isInteger(m.myCols) && Math.abs(m.myCols - mine.board.width / (mine.board.height / 40)) < 1.5 && Math.abs(m.lines.x - m.lines.y) / m.lines.y < 0.02 && mine.resting.every((c) => apart(c, mine.board, 3)), JSON.stringify({ cols: m.myCols, lines: m.lines, handTop: Math.min(...mine.resting.map((c) => c.top)), boardBottom: mine.board.bottom }));
      if (process.argv.includes('--screenshot') && w === 1366 && h === 768) await browser.screenshot('scratch-layout-sidebar.png');
    }
    await closeAllBrowsers();
  }
  console.log(`checked ${SIZES.length} window sizes with 2 to 4 players each, and Sidebar view`);
} finally {
  await closeAllBrowsers();
  if (server) await server.close();
}

if (failures.length) { console.log(`\n${failures.length} of ${checks} table layout checks FAILED.`); process.exit(1); }
console.log(`All ${checks} table layout checks passed.`);
