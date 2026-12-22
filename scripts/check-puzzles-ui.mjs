// The puzzles page (/puzzles and /puzzles/<id>; docs/puzzles-plan.md, step 7) in real headless Chrome at 1366x768, one check per player action:
// the list, today's puzzle and its Play button, a wrong line (passing the turn) failing, a hint, a restart, a solve by clicking, and the solve kept
// after a reload. Then every puzzle's solution played by real clicks (scripts/lib/lesson-clicks.mjs, as check-tutorial-flow.mjs plays the lessons):
// every card starts inside its player's frame, each click does what the engine does, and the solution wins.
// Run from the repo root: node scripts/check-puzzles-ui.mjs [--shots DIR] (screenshots of the list, a failed puzzle, a hint and a solve; never into
// the repo). It runs in npm run test:puzzles only.
import { join } from 'node:path';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { lessonClicks } from './lib/lesson-clicks.mjs';
import { PUZZLES } from '../shared/puzzles/index.mjs';
import { act, start } from '../shared/tutorial/runner.mjs';
import { goalOf } from '../shared/puzzles/format.mjs';

const PORT = 5232;
const BASE = `http://127.0.0.1:${PORT}`;
const shotsAt = process.argv.indexOf('--shots');
const SHOTS = shotsAt > 0 ? process.argv[shotsAt + 1] : null;
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; console.log(`${pass ? 'ok  ' : 'FAIL'}  ${label}${detail && !pass ? '  (' + detail + ')' : ''}`); if (!pass) failures.push(label); return pass; };
const art = () => ({ type: 'image/svg+xml', text: '<svg xmlns="http://www.w3.org/2000/svg" width="146" height="204"><rect width="146" height="204" fill="#3a6"/></svg>' });
const FIRST = PUZZLES[0]; // (the easiest: failed, hinted, restarted and solved by hand below)
// The cards of each player that are not inside that player's frame on the table (the frames are .plane-home, after the shared strip, in seat order).
const OUTSIDE = `(() => { const state = window.__tutorial.state; const homes = document.querySelector('.plane-homes'); const seats = ['you', 'opp', 'opp2', 'opp3']; const out = [];
  for (const who of seats) { if (!state[who] || (state.left ?? []).includes(who)) continue; const frame = homes.children[1 + seats.indexOf(who)].getBoundingClientRect();
    for (const card of state[who].battlefield) { if (state.combat?.attacks?.[card.uid] || (card.att && state.combat?.attacks?.[card.att])) continue; /* (an attacker steps out toward the middle, on purpose, with its Auras and Equipment) */ const element = document.querySelector('#lesson .card[data-uid="' + card.uid + '"]:not(.tut-stack-card)'); if (!element) { out.push(card.uid + ' not drawn'); continue; }
      const r = element.getBoundingClientRect(); if (r.left < frame.left - 1 || r.right > frame.right + 1 || r.top < frame.top - 1 || r.bottom > frame.bottom + 1) out.push(who + ' ' + card.uid); } }
  return out; })()`;
// What covers something on the table (the QA round of 2026-12-19): the floating stack over a battlefield card, the guide bubble over a card or a life pill, and
// an "On ..." label sticking out of its own card.
const COVERS = `(() => { const out = []; const box = (e) => e.getBoundingClientRect(); const meets = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
  const cards = [...document.querySelectorAll('#battlefield > .card, .plane-layer > .card')].filter((card) => box(card).width);
  for (const float of document.querySelectorAll('.tut-float:not([hidden]) .tut-float-card:not(.leaving)')) for (const card of cards) if (meets(box(float), box(card))) out.push('the stack covers ' + card.dataset.uid);
  const bubble = document.querySelector('.guide-layer:not([hidden]) .guide-bubble');
  if (bubble && box(bubble).width) for (const thing of [...cards, ...document.querySelectorAll('#lesson .plane-pill')]) if (meets(box(bubble), box(thing))) out.push('the guide covers ' + (thing.dataset.uid ?? 'a life pill'));
  for (const label of document.querySelectorAll('#battlefield .card .tut-att')) { const r = box(label); const card = box(label.closest('.card')); if (r.left < card.left - 1 || r.right > card.right + 1) out.push(label.textContent + ' sticks out of its card'); }
  return out; })()`;
// Each life pill nearer its own player's frame than any other (Kevin, 2026-12-21: "the layout of the player healths"; the pills sat in the strip between
// the homes, and at a table of four yours sat alone left of your home): [] when every pill is.
const PILLS = `(() => { const seats = ['you', 'opp', 'opp2', 'opp3']; const state = window.__tutorial.state; const homes = document.querySelector('.plane-homes');
  const pills = [...document.querySelectorAll('#lesson .plane-centre > .plane-pill')]; const out = []; const present = seats.filter((who) => state[who]);
  const gap = (a, b) => Math.hypot(Math.max(0, a.left - b.right, b.left - a.right), Math.max(0, a.top - b.bottom, b.top - a.bottom));
  for (const who of present) { const pill = pills[seats.indexOf(who)].getBoundingClientRect(); const own = gap(pill, homes.children[1 + seats.indexOf(who)].getBoundingClientRect());
    for (const other of present) if (other !== who) { const near = gap(pill, homes.children[1 + seats.indexOf(other)].getBoundingClientRect()); if (near <= own) out.push(who + ' is as near ' + other + ' (' + Math.round(near) + ' px, its own ' + Math.round(own) + ')'); } }
  return out; })()`;
// At a table of four, the opponents' homes: how far the middle of their row is from the middle of the table and of your home, and how wide one is for its height (Kevin,
// 2026-12-21: "less square and more centered to the whole table").
const POD_ROW = `(() => { const homes = [...document.querySelector('.plane-homes').children]; const box = (e) => e.getBoundingClientRect(); const mid = (l, r) => (l + r) / 2;
  const row = homes.slice(2, 5).map(box); const middle = mid(row[0].left, row[2].right); const table = box(homes[0]); const mine = box(homes[1]);
  return { table: Math.abs(middle - mid(table.left, table.right)), mine: Math.abs(middle - mid(mine.left, mine.right)), shape: row[0].width / row[0].height }; })()`;

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('puzzles-ui', { width: 1366, height: 768 });
  await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await browser.fakeImages('https://cards.scryfall.io/*', art);
  const { ev, pageState, press, screenOk, perform } = lessonClicks(browser, { check });
  const shot = async (name) => { if (SHOTS) await browser.screenshot(join(SHOTS, `puzzles-${name}.png`)); };
  const opened = (id) => waitFor(async () => (await ev(`window.__tutorial?.lesson === '${id}' && !document.getElementById('lesson').hidden`)) || null, 15000, 50);
  const listed = () => waitFor(async () => (await ev("document.querySelectorAll('#puzzle-list .puz-link').length")) || null, 15000, 50);
  const resultTitle = () => ev("document.getElementById('result').hidden ? '' : document.getElementById('result-title').textContent");
  // a puzzle's solution, each action by clicking; the page must do exactly what the engine does. true when every action was done.
  const playSolution = async (puzzle) => {
    for (const [index, action] of puzzle.solution.entries()) {
      const step = `${puzzle.id} step ${index + 1} (${action.kind}${action.ref ? ` ${action.ref}` : ''}${action.target ? ` at ${action.target}` : ''})`;
      const before = await pageState();
      const want = act(structuredClone(before), action, puzzle);
      if (!(await perform(puzzle, action, before, step))) return false;
      await sleep(100);
      if (!check(`${step}: the page did what the engine does`, JSON.stringify(await pageState()) === JSON.stringify(want), await ev("document.getElementById('coach-refused').textContent"))) return false;
      const outside = await ev(OUTSIDE); // (after every move, not just at the start: a tapped card in a full line once stuck out, 2026-12-19)
      check(`${step}: every card is inside its player’s frame`, outside.length === 0, outside.join(', '));
      const covered = await ev(COVERS);
      check(`${step}: nothing on the table is covered`, covered.length === 0, covered.join(', '));
    }
    return true;
  };

  // the list, with no daily puzzle (Kevin, 2026-12-19: remove the "today's Puzzle")
  await browser.goto(`${BASE}/puzzles`);
  await listed();
  const ids = JSON.parse(await ev("JSON.stringify([...document.querySelectorAll('#puzzle-list .puz-link')].map((link) => link.dataset.lesson))"));
  check('the list shows every puzzle once', ids.length === PUZZLES.length && new Set(ids).size === PUZZLES.length && PUZZLES.every((puzzle) => ids.includes(puzzle.id)), ids.join(' '));
  check('none is solved yet', (await ev("document.getElementById('puzzle-count').textContent")) === `0 of ${PUZZLES.length} solved`);
  // the stars (Kevin, 2026-12-21): 1 to 5 stars keep five; a Master puzzle has six, all filled, the sixth red
  const groupStars = JSON.parse(await ev(`JSON.stringify([...document.querySelectorAll('#puzzle-list .puz-group')].map((group) => ({ title: group.querySelector('.puz-group-title').textContent,
    rows: [...group.querySelectorAll('.puz-star-row')].map((row) => [...row.querySelectorAll('.puz-star')].map((star) => star.classList.contains('master') ? 'red' : star.classList.contains('on') ? 'on' : 'off').join(' ')),
    red: [...group.querySelectorAll('.puz-star.master')].map((star) => getComputedStyle(star).color) })))`));
  check('the groups are Warm-up to Expert, then Master', groupStars.map((group) => group.title).join(' ') === 'Warm-up Easy Tricky Hard Expert Master', groupStars.map((group) => group.title).join(' '));
  check('every star row from Warm-up to Expert has five stars, none red', groupStars.slice(0, 5).every((group, index) => group.rows.every((row) => row === Array.from({ length: 5 }, (_, n) => (n <= index ? 'on' : 'off')).join(' '))), JSON.stringify(groupStars.slice(0, 5).map((group) => group.rows[0])));
  const master = groupStars.find((group) => group.title === 'Master');
  check('every Master star row has six stars, the sixth red', Boolean(master?.rows.length) && master.rows.every((row) => row === 'on on on on on red') && master.red.every((color) => color === 'rgb(255, 74, 61)'), JSON.stringify(master));
  // what each puzzle asks (Kevin, 2026-12-21: "the goal of each puzzle should be clear. whether its to win that round or survive the round")
  const chips = JSON.parse(await ev("JSON.stringify(Object.fromEntries([...document.querySelectorAll('#puzzle-list .puz-link')].map((link) => [link.dataset.lesson, link.querySelector('.puz-goal-chip')?.textContent ?? ''])))"));
  check('every puzzle in the list says its goal: Win this turn, Survive their attack, or Take out a player', PUZZLES.every((puzzle) => chips[puzzle.id] === goalOf(puzzle).words), PUZZLES.filter((puzzle) => chips[puzzle.id] !== goalOf(puzzle).words).map((puzzle) => `${puzzle.id}: ${chips[puzzle.id]}`).join(', '));
  check('the list has both kinds: to win and to survive', PUZZLES.some((puzzle) => chips[puzzle.id] === 'Win this turn') && PUZZLES.some((puzzle) => chips[puzzle.id] === 'Survive their attack'));
  check('there is no Today’s puzzle box', !(await ev("Boolean(document.querySelector('#daily, .puz-today, .puz-daily'))")));
  await shot('list');
  if (await press('the first puzzle in the list', "document.querySelector('#puzzle-list .puz-link')")) {
    await opened(ids[0]);
    check('a puzzle in the list opens at its own address', (await ev('window.__tutorial.lesson')) === ids[0] && (await ev('location.pathname')) === `/puzzles/${ids[0]}`);
  }

  // a wrong line: passing the turn without the win
  await browser.goto(`${BASE}/puzzles/${FIRST.id}`);
  await opened(FIRST.id);
  check('the coach says the goal first: Goal: Win this turn', (await ev("document.getElementById('coach-progress').textContent")) === `Goal: ${goalOf(FIRST).words}`, await ev("document.getElementById('coach-progress').textContent"));
  // the solution: locked until this puzzle is solved once (Kevin, 2026-12-21: "make it so solution button is disabled and is only enabled if that particular puzzle is completed at least once")
  check('before it is solved, Solution is shown but greyed out, with a lock', await ev("(() => { const b = document.getElementById('solution'); return !b.hidden && b.disabled && b.classList.contains('puz-locked') && getComputedStyle(b, '::before').content !== 'none'; })()"));
  await ev("document.getElementById('solution').click()");
  await sleep(1000);
  check('a click on the locked Solution plays nothing', JSON.stringify(await pageState()) === JSON.stringify(start(FIRST)));
  for (let n = 0; n < 20 && !(await pageState()).failed; n++) { if (!(await press(`${FIRST.id}: Next step`, "document.getElementById('do-next')"))) break; await sleep(100); }
  check('passing the turn without the win fails: Not this time', (await pageState()).failed && (await resultTitle()) === 'Not this time');
  await sleep(150);
  const coveredAtFail = await ev(COVERS);
  check('Not this time: its bubble covers nothing on the table', coveredAtFail.length === 0, coveredAtFail.join(', '));
  await shot('failed');

  // Restart
  if (await press('Restart', "document.getElementById('reset')")) {
    await sleep(150);
    check('Restart puts the puzzle back as it began', JSON.stringify(await pageState()) === JSON.stringify(start(FIRST)) && (await resultTitle()) === '');
    check('Restart clears the old game’s turn and step banners', !(await ev("Boolean(document.querySelector('.vfx-turn, .vfx-step'))")));
  }

  // Hint
  if (await press('Hint', "document.getElementById('hint')")) {
    await sleep(100);
    const words = FIRST.hints[0].split(' ').slice(0, 3).join(' ');
    check('Hint shows the first hint', (await ev("document.getElementById('hint-text').hidden ? '' : document.getElementById('hint-text').textContent")).includes(words), words);
    for (let n = 1; n < FIRST.hints.length; n++) { await press('Hint again', "document.getElementById('hint')"); await sleep(100); }
    check('after every hint, Hint is greyed out', await ev("document.getElementById('hint').disabled"));
    await shot('hint');
  }

  // a solve by clicking, and the solve kept
  await press('Restart', "document.getElementById('reset')");
  await sleep(150);
  check(`${FIRST.id}: its solution, clicked, says Solved`, (await playSolution(FIRST)) && (await pageState()).done && (await resultTitle()) === 'Solved');
  await shot('solved');
  check('once solved, Solution is no longer greyed out or locked', await ev("(() => { const b = document.getElementById('solution'); return !b.hidden && !b.disabled && !b.classList.contains('puz-locked'); })()"));
  if (await press('Solution, now open', "document.getElementById('solution')")) {
    await waitFor(async () => (await resultTitle()) === 'Solution shown' || null, 60000, 200).catch(() => null);
    check('Solution plays the solution through: Solution shown', (await pageState()).done && (await resultTitle()) === 'Solution shown');
  }
  await browser.goto(`${BASE}/puzzles`);
  await listed();
  check('after a reload the list keeps it solved', (await ev(`document.querySelector('#puzzle-list .puz-link[data-lesson="${FIRST.id}"]').classList.contains('done')`)) && (await ev("document.getElementById('puzzle-count').textContent")) === `1 of ${PUZZLES.length} solved`);

  // every puzzle, played by clicking
  for (const puzzle of PUZZLES) {
    await browser.goto(`${BASE}/puzzles/${puzzle.id}`);
    await opened(puzzle.id);
    await sleep(150);
    const outside = await ev(OUTSIDE);
    check(`${puzzle.id}: every card starts inside its player’s frame`, outside.length === 0, outside.join(', '));
    // (the goal is at the top of the side panel, not in a bubble over the opponent's lands; the rules stay folded, since they name the trick: 2026-12-19)
    check(`${puzzle.id}: no bubble over the table at the start, and the rules folded`, (await ev("!document.querySelector('.guide-layer:not([hidden]) .guide-bubble')?.getBoundingClientRect().width")) && !(await ev("document.querySelector('.tut-rules').open")));
    await screenOk(`${puzzle.id} at the start`);
    const pills = await ev(PILLS);
    check(`${puzzle.id}: each life pill sits by its own player’s frame`, pills.length === 0, pills.join(', '));
    if (puzzle.pod === 4) { const row = await ev(POD_ROW); check(`${puzzle.id}: the opponents’ boards are centered over the table and yours, and wider than tall`, row.table < 6 && row.mine < 6 && row.shape > 1.3, JSON.stringify(row)); }
    check(`${puzzle.id}: the coach says its goal`, (await ev("document.getElementById('coach-progress').textContent")) === `Goal: ${goalOf(puzzle).words}`);
    check(`${puzzle.id}: Solution is locked until it is solved`, (await ev("document.getElementById('solution').disabled")) === (puzzle.id !== FIRST.id)); // (the first was solved above)
    check(`${puzzle.id}: its solution, clicked, wins`, (await playSolution(puzzle)) && (await pageState()).done && (await resultTitle()) === 'Solved');
  }
  await browser.goto(`${BASE}/puzzles`);
  await listed();
  check('the list counts every puzzle solved', (await ev("document.getElementById('puzzle-count').textContent")) === `${PUZZLES.length} of ${PUZZLES.length} solved`);
  const errors = browser.logs.filter((line) => line.startsWith('exception'));
  check('no errors on the page', errors.length === 0, errors.slice(0, 2).join(' | '));
} catch (error) {
  check(`the check ran to the end`, false, error.stack ?? String(error));
} finally {
  await closeAllBrowsers();
  await server?.close();
}
console.log(failures.length ? `${failures.length} of ${checks} puzzle page checks FAILED.` : `All ${checks} puzzle page checks passed.`);
process.exitCode = failures.length ? 1 : 0;
