// The tutorial page (/tutorial and /tutorial/<lesson-id>; docs/tutorial-plan.md, log entry 532) in real headless Chrome: the picker shows its
// groups, a deep link opens its lesson, a click on a card that isn't the next step is refused and changes nothing, the highlighted steps
// finish a guided lesson, the done mark survives a reload, and dividing Dreadmaw's damage 1 and 5 leaves the opponent at 15.
// The lessons carry their own cards, so the card list is not needed. Run from the repo root: node scripts/check-tutorial-ui.mjs [--shots DIR]
// (--shots saves screenshots of the picker, a locked step, the assignment panel and Done into DIR; never into the repo).
import { join } from 'node:path';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';

const PORT = 5218;
const BASE = `http://127.0.0.1:${PORT}`;
const shotsAt = process.argv.indexOf('--shots');
const SHOTS = shotsAt > 0 ? process.argv[shotsAt + 1] : null;
let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; console.log(`${pass ? 'ok  ' : 'FAIL'}  ${label}${detail && !pass ? '  (' + detail + ')' : ''}`); if (!pass) failures.push(label); };
const art = () => ({ type: 'image/svg+xml', text: '<svg xmlns="http://www.w3.org/2000/svg" width="146" height="204"><rect width="146" height="204" fill="#3a6"/></svg>' });

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('tutorial-ui', { width: 1280, height: 900 });
  const ev = (expression) => browser.eval(expression);
  const shot = async (name) => { if (SHOTS) await browser.screenshot(join(SHOTS, `tutorial-${name}.png`)); };
  await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await browser.fakeImages('https://cards.scryfall.io/*', art);
  const shown = (id) => ev(`!document.getElementById('${id}').hidden`);
  const lessonOpen = (id) => waitFor(async () => (await ev(`window.__tutorial?.lesson === '${id}' && !document.getElementById('lesson').hidden`)) || null, 15000, 50);

  // the picker
  await browser.goto(`${BASE}/tutorial`);
  await waitFor(async () => (await ev("document.querySelectorAll('.tut-category').length")) || null, 15000, 50);
  check('the picker shows the lesson groups', (await ev("document.querySelectorAll('.tut-category').length")) >= 3);
  check('each lesson is a real link to /tutorial/<id>', await ev("[...document.querySelectorAll('.tut-lesson-link')].every((a) => /^\\/tutorial\\/[a-z0-9-]+$/.test(a.getAttribute('href')))"));
  await shot('picker');

  // a deep link opens its lesson
  await browser.goto(`${BASE}/tutorial/table-draw-tap`);
  await lessonOpen('table-draw-tap');
  check('a deep link opens its lesson', (await ev("document.getElementById('lesson-title').textContent")).length > 0 && !(await shown('picker')));
  check('the first step is highlighted', await ev("document.getElementById('do-draw').classList.contains('tut-target')"));

  // the library pile draws too
  await ev("document.getElementById('pile-library').click()");
  await sleep(200);
  check('a click on the library draws a card', await ev("window.__tutorial.state.you.hand.length === 1 && document.querySelectorAll('#hand > .card').length === 1"));
  await browser.goto(`${BASE}/tutorial/table-draw-tap`);
  await lessonOpen('table-draw-tap');

  // a wrong click is refused and changes nothing
  const before = await ev('JSON.stringify(window.__tutorial.state)');
  await ev("document.querySelector('#battlefield .card').click()");
  await sleep(200);
  check('a card that is not the next step is refused', (await ev("document.getElementById('coach-refused').textContent")).length > 0);
  check('the refused click changes nothing', (await ev('JSON.stringify(window.__tutorial.state)')) === before);
  await shot('locked-step');

  // the highlighted steps finish the lesson
  for (let i = 0; i < 10 && !(await ev('window.__tutorial.state.done')); i++) {
    await ev("document.querySelector('.tut-target')?.click()");
    await sleep(150);
  }
  check('clicking the highlights finishes the guided lesson', await ev('window.__tutorial.state.done === true'));
  check('it shows Done', (await shown('result')) && (await ev("document.getElementById('result-title').textContent")) === 'Lesson done');
  await shot('done');

  // the done mark survives a reload
  await browser.goto(`${BASE}/tutorial`);
  await waitFor(async () => (await ev("document.querySelectorAll('.tut-lesson-link').length")) || null, 15000, 50);
  check('the done mark survives a reload', await ev("document.querySelector('.tut-lesson-link[data-lesson=\"table-draw-tap\"]').classList.contains('done')"));

  // deathtouch and trample: assign 1 to the Giant and 5 to the player
  await browser.goto(`${BASE}/tutorial/trick-deathtouch-trample`);
  await lessonOpen('trick-deathtouch-trample');
  check('the assignment panel shows', await shown('assign'));
  check('it says lethal is 1 for the Giant', await ev("[...document.querySelectorAll('.tut-lethal')].some((x) => x.textContent === 'Lethal: 1')"));
  const put = (key, n) => ev(`(() => { const input = document.querySelector('#assign input[data-key="${key}"]'); input.value = '${n}'; input.dispatchEvent(new Event('input')); })()`);
  await put('giant', 1);
  await put('player', 5);
  await shot('assign');
  await ev("document.getElementById('assign-go').click()");
  await sleep(150);
  await ev("document.getElementById('do-next').click()");
  await sleep(200);
  check('the opponent ends at 15', (await ev("document.getElementById('opp-life').textContent")) === '15', await ev("document.getElementById('opp-life').textContent"));
  check('the drill is done', await ev('window.__tutorial.state.done === true'));

  // a guided lesson hides the assignment panel until assigning is its step (Dreadmaw's trample would otherwise show it at "Tap a Mountain")
  await browser.goto(`${BASE}/tutorial/trick-blocked-stays-blocked`);
  await lessonOpen('trick-blocked-stays-blocked');
  check('a guided lesson hides the assignment panel until it is the step', !(await shown('assign')));

  // a guided lesson that casts from the fanned hand finishes by clicking the highlights
  await browser.goto(`${BASE}/tutorial/basics-cast-creature`);
  await lessonOpen('basics-cast-creature');
  check('the hand card is in the fan', await ev("document.querySelectorAll('#hand > .card').length === 1"));
  for (let i = 0; i < 8 && !(await ev('window.__tutorial.state.done')); i++) { await ev("document.querySelector('.tut-target:not(#do-draw)')?.click()"); await sleep(200); }
  check('casting from the hand by clicking finishes the lesson', await ev('window.__tutorial.state.done === true'));

  // "All lessons" returns to the picker, at /tutorial
  await ev("document.getElementById('back').click()");
  await sleep(300);
  check('All lessons returns to the picker', (await shown('picker')) && (await ev('location.pathname')) === '/tutorial');

  // a hand card dragged onto the table with the mouse (Kevin, 2026-12-11: 'i also can't drag cards from my hand like i normally can in shared view')
  const drag = async (uid) => {
    const from = JSON.parse(await ev(`(() => { const r = document.querySelector('#hand > .card[data-uid="${uid}"]').getBoundingClientRect(); return JSON.stringify({ x: r.left + r.width / 2, y: Math.min(r.top + 20, innerHeight - 4) }); })()`));
    const to = JSON.parse(await ev("(() => { const r = document.getElementById('battlefield').getBoundingClientRect(); return JSON.stringify({ x: r.left + r.width / 2, y: r.top + r.height / 2 }); })()"));
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x, y: from.y });
    await browser.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: from.x, y: from.y, button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i <= 8; i++) { await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x + (to.x - from.x) * i / 8, y: from.y + (to.y - from.y) * i / 8, button: 'left', buttons: 1 }); await sleep(20); }
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: to.x, y: to.y, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(300);
  };
  const zoneOf = (uid) => ev(`['hand', 'battlefield', 'graveyard'].find((zone) => window.__tutorial.state.you[zone].some((card) => card.uid === '${uid}')) ?? 'stack'`);

  // a guided lesson: dragging Raging Goblin casts it, and its haste means no SICK badge (Kevin, 2026-12-11: it had haste and showed SICK)
  await browser.goto(`${BASE}/tutorial/kw-haste`);
  await lessonOpen('kw-haste');
  await ev("document.querySelector('.tut-target')?.click()"); // Tap the Mountain
  await sleep(200);
  await drag('goblin');
  check('dragging a hand card onto the table casts it', (await zoneOf('goblin')) !== 'hand', await zoneOf('goblin'));
  for (let i = 0; i < 4 && (await zoneOf('goblin')) !== 'battlefield'; i++) { await ev("document.querySelector('.tut-target')?.click()"); await sleep(200); } // resolve it
  check('a creature with haste shows no SICK', await ev(`window.__tutorial.state.you.battlefield.find((card) => card.uid === 'goblin')?.sick === true && !document.querySelector('#battlefield .card[data-uid="goblin"] .badge-sick')`),
    await ev(`JSON.stringify({ sick: window.__tutorial.state.you.battlefield.find((card) => card.uid === 'goblin')?.sick, badge: Boolean(document.querySelector('#battlefield .card[data-uid="goblin"] .badge-sick')) })`));

  // a drill: dragging Shock casts it, or opens a menu of its casts at the drop
  await browser.goto(`${BASE}/tutorial/kw-hexproof`);
  await lessonOpen('kw-hexproof');
  await ev("document.querySelector('#battlefield .card[data-uid=\"mountain\"]').click()");
  await sleep(200);
  await ev("[...document.querySelectorAll('.card-menu [role=\"menuitem\"]')].find((item) => /^Tap/.test(item.textContent.trim()))?.click()");
  await sleep(200);
  await drag('shock');
  const lines = JSON.parse(await ev("JSON.stringify([...document.querySelectorAll('.card-menu [role=\"menuitem\"]')].map((item) => item.textContent.replace(/\\s+/g, ' ').trim()))"));
  check('in a drill, dragging a spell casts it or offers only its casts', (await zoneOf('shock')) !== 'hand' || (lines.length > 0 && lines.every((line) => /^Cast/.test(line))), JSON.stringify({ zone: await zoneOf('shock'), lines }));
} catch (error) {
  console.log(`FAIL  the check crashed: ${error.stack ?? error}`);
  failures.push('crash');
} finally {
  await closeAllBrowsers();
  await server?.close();
}
if (failures.length) { console.log(`${failures.length} of ${checks} tutorial page checks FAILED.`); process.exit(1); }
console.log(`All ${checks} tutorial page checks passed.`);
