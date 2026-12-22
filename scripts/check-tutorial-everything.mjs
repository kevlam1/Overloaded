// Tries everything a player can do in every lesson, not only the highlighted step (Kevin, 2026-12-11: the free Sacrifice, a hand card left over the battlefield by a drag
// and keys that did nothing were all missed by scripts/check-tutorial-flow.mjs, which only clicks what the lesson highlights). For each lesson, at each moment of its
// solution (worked out with the engine, shared/tutorial/runner.mjs), the page is put back at that moment (window.__tutorial.load) before every try:
//   a left click and a right click on every card that can be seen, then each item of the menu that opens; the keys for tap, view and attack over every card;
//   four drags of every hand card (within the hand, onto the table, onto the rail, and Escape while carrying it); the Draw, Resolve and Next step buttons.
// After each try the page must agree with the engine (hand, battlefield, stack, life), leave no card out of its place and no picture of a drag behind, keep the table
// where it was when nothing changed, and throw no error. A click on a card that did nothing and said nothing is listed apart, as a question, not a failure.
// node scripts/check-tutorial-everything.mjs [--sizes 1366x768,490x955x1.2] [--lessons id,id] [--motion]
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { LESSONS } from '../shared/tutorial/lessons/index.mjs';
import { start, act } from '../shared/tutorial/runner.mjs';

const PORT = 5226;
const BASE = `http://127.0.0.1:${PORT}`;
const arg = (name, fallback) => { const at = process.argv.indexOf(name); return at > 0 ? process.argv[at + 1] : fallback; };
const SIZES = arg('--sizes', '1366x768').split(',').map((size) => { const [w, h, zoom = 1] = size.split('x').map(Number); return { w, h, zoom }; });
const ONLY = arg('--lessons', '') ? arg('--lessons', '').split(',') : null;
const MOTION = process.argv.includes('--motion');
const SETTLE = MOTION ? 650 : 160; // ms after a try before the page is looked at (flights and glides end first with motion on)

let checks = 0;
const failures = [];
const silent = new Set();
const fail = (label) => { failures.push(label); console.log(`FAIL  ${label}`); };

// The moments of a lesson: its start and the state after each step of its solution.
function moments(lesson) {
  const list = [start(lesson)];
  for (const action of lesson.solution ?? []) list.push(act(list.at(-1), action, lesson));
  return list;
}

// What the page shows against what the engine holds, and anything left out of place: run in the page, it returns a list of problems.
const PAGE_PROBLEMS = `(() => {
  const s = window.__tutorial.state; const problems = [];
  const ids = (selector) => [...document.querySelectorAll(selector)].map((card) => card.dataset.uid).sort().join();
  const want = (cards) => cards.map((card) => card.uid).sort().join();
  // (a spell being aimed floats over the table instead of sitting in the hand, Kevin 2026-12-12: the hand shows the rest, and the float shows it and every spell on the stack)
  const aimed = [...document.querySelectorAll('.tut-float-card.aiming')].map((card) => card.dataset.uid);
  if (aimed.length > 1 || (aimed.length && !window.__tutorial.aiming)) problems.push('floating as aimed: ' + aimed.join() + (window.__tutorial.aiming ? '' : ' with no aim'));
  const inHand = s.you.hand.filter((card) => !aimed.includes(card.uid));
  if (ids('#hand > .card') !== want(inHand)) problems.push('hand on the page ' + ids('#hand > .card') + ' but the lesson has ' + want(inHand));
  const floating = [...document.querySelectorAll('.tut-float-card:not(.aiming, .leaving)')].map((card) => card.dataset.uid).sort().join();
  if (floating !== s.stack.map((item) => item.card.uid).sort().join()) problems.push('floating spells ' + floating + ' but the stack has ' + s.stack.map((item) => item.card.uid).sort().join());
  if (ids('#battlefield > .card') !== want(s.you.battlefield)) problems.push('your battlefield on the page ' + ids('#battlefield > .card') + ' but the lesson has ' + want(s.you.battlefield));
  if (ids('.plane-layer > .card') !== want(s.opp.battlefield)) problems.push('their battlefield on the page ' + ids('.plane-layer > .card') + ' but the lesson has ' + want(s.opp.battlefield));
  // (the stack window's count went with the window in log entry 602: the floating spells above are the stack)
  for (const who of ['you', 'opp']) { const shown = document.getElementById(who + '-life')?.textContent; if (shown !== String(s[who].life)) problems.push(who + ' life shows ' + shown + ' not ' + s[who].life); }
  if (document.body.classList.contains('dragging-card')) problems.push('the page still thinks a card is carried');
  const left = document.querySelectorAll('.card.dragging, .drag-ghost, .fly-ghost').length; if (left) problems.push(left + ' drag pictures left on the page');
  const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const hand = document.getElementById('hand-section').getBoundingClientRect();
  for (const card of document.querySelectorAll('#hand > .card')) if (!overlap(card.getBoundingClientRect(), hand)) problems.push('hand card ' + card.dataset.uid + ' is out of the hand');
  const board = document.getElementById('battlefield').getBoundingClientRect();
  for (const card of document.querySelectorAll('#battlefield > .card')) if (!overlap(card.getBoundingClientRect(), board)) problems.push('your card ' + card.dataset.uid + ' is off your battlefield');
  return problems;
})()`;
const CAMERA = "document.getElementById('battlefield').style.transform + '|' + (document.querySelector('.plane-layer')?.style.transform ?? '')";
// The cards that can be seen, each with a point where a click lands on it (null when something covers all of it).
// (the last two points: an Equipment or Aura under its creature shows only a strip about 9 px tall at one end, log entry 593)
const PROBES = `(() => [...document.querySelectorAll('#hand > .card, #battlefield > .card, .plane-layer > .card')].map((card) => {
  const r = card.getBoundingClientRect();
  const top = Math.max(r.top, 0), bottom = Math.min(r.bottom, innerHeight), leftX = Math.max(r.left, 0), rightX = Math.min(r.right, innerWidth);
  if (bottom - top < 4 || rightX - leftX < 4) return { uid: card.dataset.uid, where: card.parentElement.id || 'theirs', point: null };
  const tries = [[0.5, 0.3], [0.5, 0.15], [0.3, 0.3], [0.7, 0.3], [0.5, 0.6], [0.5, 0.04], [0.5, 0.96]].map(([fx, fy]) => ({ x: leftX + (rightX - leftX) * fx, y: top + (bottom - top) * fy }));
  const point = tries.find((p) => document.elementFromPoint(p.x, p.y)?.closest('.card') === card) ?? null;
  return { uid: card.dataset.uid, where: card.parentElement.id || 'theirs', point };
}))()`;
// Where every card is drawn (uid: left, top, width), to compare before and after a try that changed nothing.
const PLACES = "Object.fromEntries([...document.querySelectorAll('#hand > .card, #battlefield > .card, .plane-layer > .card')].map((card) => { const r = card.getBoundingClientRect(); return [card.dataset.uid, [Math.round(r.left), Math.round(r.top), Math.round(r.width)]]; }))";
// Where the homes and life pills are: they must not move while a card is carried (the drop outline once grew the board's grid mid-drag).
const LAYOUT = "[...document.querySelectorAll('.plane-home, .plane-pill')].map((e) => { const r = e.getBoundingClientRect(); return Math.round(r.left) + ',' + Math.round(r.top) + ',' + Math.round(r.width); }).join(' ')";
const MENU_ITEMS = "[...document.querySelectorAll('.card-menu [role=\"menuitem\"]')].map((item) => item.textContent.replace(/\\s+/g, ' ').trim())";

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  for (const size of SIZES) {
    const tag = `${size.w}x${size.h}${size.zoom !== 1 ? 'x' + size.zoom : ''}`;
    const browser = await openBrowser(`tutorial-everything-${tag}`, { width: size.w, height: size.h });
    await browser.send('Emulation.setDeviceMetricsOverride', { width: Math.round(size.w / size.zoom), height: Math.round(size.h / size.zoom), deviceScaleFactor: size.zoom, mobile: false });
    if (!MOTION) await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    const ev = (expression) => browser.eval(expression);
    const mouse = (type, x, y, button = 'left') => browser.send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mouseReleased' || type === 'mouseMoved' && button === 'none' ? 0 : button === 'right' ? 2 : 1, clickCount: 1 });
    const click = async (p, button = 'left') => { await mouse('mouseMoved', p.x, p.y, 'none'); await mouse('mousePressed', p.x, p.y, button); await mouse('mouseReleased', p.x, p.y, button); };
    const key = async (letter) => { for (const type of ['keyDown', 'keyUp']) await browser.send('Input.dispatchKeyEvent', { type, key: letter, code: letter === 'Escape' ? 'Escape' : `Key${letter.toUpperCase()}`, text: type === 'keyDown' && letter.length === 1 ? letter : undefined, windowsVirtualKeyCode: letter === 'Escape' ? 27 : letter.toUpperCase().charCodeAt(0) }); };
    // A drag of a hand card: the pointer goes over it first (the hand rises under it), presses near the top of the card where it now is, and moves in ten steps.
    // It throws when the page never says a card is carried, so a drag that never started can't pass as one that changed nothing.
    const drag = async (uid, from, to, { escape = false } = {}) => {
      await mouse('mouseMoved', from.x, from.y, 'none'); await sleep(150);
      const at = JSON.parse(await ev(`JSON.stringify((() => { const r = document.querySelector('#hand > .card[data-uid="${uid}"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: Math.min(r.top + 20, innerHeight - 4) }; })())`));
      await mouse('mouseMoved', at.x, at.y, 'none'); await mouse('mousePressed', at.x, at.y);
      const table = await ev(LAYOUT);
      let carried = false; let moved = null;
      for (let i = 1; i <= 10; i++) { await mouse('mouseMoved', at.x + (to.x - at.x) * i / 10, at.y + (to.y - at.y) * i / 10); await sleep(16); carried ||= await ev("document.body.classList.contains('dragging-card')"); if (!moved) { const now = await ev(LAYOUT); if (now !== table) moved = now; } }
      if (moved) { if (escape) await key('Escape'); await mouse('mouseReleased', to.x, to.y); throw new Error(`the table moved while the card was carried: ${table} became ${moved}`); }
      if (escape) await key('Escape');
      await mouse('mouseReleased', to.x, to.y);
      if (!carried) throw new Error('the drag never started');
    };
    let errors = 0;
    // where the cards are once they have stopped moving (the hand glides down after the pointer leaves it when motion is on): two looks 120 ms apart that agree, for up to 3 s
    const steady = async () => { let last = await ev(PLACES); for (let i = 0; i < 25; i++) { await sleep(120); const now = await ev(PLACES); if (JSON.stringify(now) === JSON.stringify(last)) return now; last = now; } return last; };
    // (the pointer away from the hand, which rises under it and lowers on a timer after the pointer leaves: wait for it to be down)
    const park = async () => { await mouse('mouseMoved', 4, Math.round(size.h / size.zoom / 2), 'none'); await waitFor(async () => (await ev("!document.getElementById('hand').classList.contains('raised')")) || null, 3000, 40).catch(() => {}); await sleep(40); };

    for (const lesson of LESSONS.filter((each) => !ONLY || ONLY.includes(each.id))) {
      await browser.goto(`${BASE}/tutorial/${lesson.id}`);
      await waitFor(async () => (await ev(`window.__tutorial?.lesson === '${lesson.id}'`)) || null, 15000, 50);
      const list = moments(lesson);
      for (const [index, moment] of list.entries()) {
        const where = `${tag} ${lesson.id} moment ${index}`;
        const saved = JSON.stringify(moment);
        const load = async () => { await ev(`window.__tutorial.load(${saved})`); await sleep(90); };
        // one try: put the moment back, do it, then look at the page
        const attempt = async (label, run, { quietOk = false } = {}) => {
          await load();
          const camera = await ev(CAMERA);
          await park(); const before = await steady();
          let threw = null;
          try { await run(); } catch (error) { threw = error.message; }
          await sleep(SETTLE);
          checks++;
          if (threw) { errors++; fail(`${where}: ${label} threw: ${threw.split('\n')[0]}`); return; }
          const problems = await ev(PAGE_PROBLEMS);
          if (problems.length) fail(`${where}: ${label}: ${problems.join('; ')}`);
          const changed = (await ev('JSON.stringify(window.__tutorial.state)')) !== saved;
          if (!changed && (await ev(CAMERA)) !== camera) fail(`${where}: ${label}: the table moved though nothing changed`);
          if (!changed) {
            // (a spell still being aimed has left the hand on purpose and floats over the table, so the hand re-centres: it must float, and Escape must put every card back
            // where it was; a pending aim used to read as cards moved for nothing in a hand of two spells, 2026-12-12)
            if (await ev('window.__tutorial.aiming')) {
              // (an ability is aimed from its source, which stays on the battlefield; only a spell floats, 2026-12-15)
              if (['activate', 'attack', 'equip'].includes(await ev('window.__tutorial.aimKind'))) { // (an ability's source, an attacker at a table of four picking its player, or an Equipment, stays on the battlefield)
                const sourceStays = await ev("Boolean([...document.querySelectorAll('#battlefield > .card')].find((card) => card.dataset.uid === window.__tutorial.aimFrom))");
                if (!sourceStays) fail(`${where}: ${label}: aiming an ability, attack or Equip, but its card left the battlefield`);
              }
              else if (!(await ev("Boolean(document.querySelector('.tut-float-card:not(.leaving)'))"))) fail(`${where}: ${label}: aiming, but no spell floats`);
              await key('Escape'); await sleep(SETTLE);
            }
            await park();
            const after = await steady();
            const moved = Object.entries(before).filter(([uid, [x, y, w]]) => { const now = after[uid]; return now && (Math.abs(now[0] - x) > 3 || Math.abs(now[1] - y) > 3 || Math.abs(now[2] - w) > 3); }).map(([uid, [x, y]]) => `${uid} by ${after[uid][0] - x},${after[uid][1] - y}`);
            if (moved.length) fail(`${where}: ${label}: cards moved though nothing changed: ${moved.join(', ')}`);
          }
          if (!changed && !quietOk) {
            const said = await ev("document.getElementById('coach-refused').textContent.trim().length > 0 || Boolean(document.querySelector('.card-menu, .details-window'))");
            if (!said) silent.add(`${lesson.id}: ${label.replace(/ at moment \d+/, '')}`);
          }
        };
        await load();
        const probes = await ev(PROBES);
        for (const probe of probes) {
          if (!probe.point) { if (probe.where !== 'hand') fail(`${where}: ${probe.uid} (${probe.where}) can't be clicked anywhere`); continue; }
          for (const button of ['left', 'right']) {
            await load();
            await click(probe.point, button);
            await sleep(120);
            const items = await ev(MENU_ITEMS);
            if (!items.length) { await attempt(`${button} click on ${probe.uid}`, () => click(probe.point, button)); continue; }
            for (const [n, text] of items.entries()) {
              if (/^(Sacrifice|Tap)$/.test(text)) fail(`${where}: ${probe.uid} offers "${text}"`);
              await attempt(`${button} click on ${probe.uid}, "${text}"`, async () => { await click(probe.point, button); await sleep(120); await ev(`document.querySelectorAll('.card-menu [role="menuitem"]')[${n}]?.click()`); }, { quietOk: text === 'Details' });
            }
          }
          for (const letter of ['e', 'v', 'a']) await attempt(`key ${letter.toUpperCase()} over ${probe.uid}`, async () => { await mouse('mouseMoved', probe.point.x, probe.point.y, 'none'); await key(letter); }, { quietOk: true });
          if (probe.where === 'hand' && !moment.done) { // (a finished lesson lets nothing be dragged)
            const spots = await ev("(() => { const b = document.getElementById('battlefield').getBoundingClientRect(); const r = document.querySelector('.tool-dock[data-dock=\"rail\"]')?.getBoundingClientRect(); return { table: { x: b.left + b.width / 2, y: b.top + b.height / 2 }, rail: r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null }; })()");
            await attempt(`drag ${probe.uid} within the hand`, () => drag(probe.uid, probe.point, { x: probe.point.x + 70, y: probe.point.y - 10 }), { quietOk: true });
            await attempt(`drag ${probe.uid} onto the table`, () => drag(probe.uid, probe.point, spots.table), { quietOk: true });
            if (spots.rail) await attempt(`drag ${probe.uid} onto the rail`, () => drag(probe.uid, probe.point, spots.rail), { quietOk: true });
            await attempt(`drag ${probe.uid} then Escape`, () => drag(probe.uid, probe.point, spots.table, { escape: true }), { quietOk: true });
          }
        }
        for (const id of ['do-draw', 'do-pass', 'do-next']) {
          await attempt(`the ${id.slice(3)} button`, async () => { await ev(`document.getElementById('${id}').click()`); }, { quietOk: true });
        }
      }
      console.log(`${tag} ${lesson.id}: ${list.length} moments tried`);
    }
    console.log(`${tag}: ${errors} page errors`);
  }
} catch (error) {
  fail(`the check crashed: ${error.stack ?? error}`);
} finally {
  await closeAllBrowsers();
  await server?.close();
}
if (silent.size) { console.log(`\n${silent.size} clicks did nothing and said nothing (questions, not failures):`); for (const line of [...silent].sort()) console.log(`  ${line}`); }
if (failures.length) { console.log(`\n${failures.length} of ${checks} tries FAILED.`); process.exit(1); }
console.log(`\nAll ${checks} tries passed.`);
