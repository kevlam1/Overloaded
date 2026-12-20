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
  await waitFor(async () => (await ev("document.querySelectorAll('.tut-group').length")) || null, 15000, 50);
  check('the picker lists the lesson groups', (await ev("document.querySelectorAll('.tut-group').length")) >= 3);
  check('it shows one group: the next lesson\'s', (await ev("document.querySelectorAll('.tut-category').length")) === 1 && (await ev("document.querySelector('.tut-category').dataset.category")) === 'table' && (await ev("document.querySelector('.tut-group[aria-current=\"true\"]').dataset.category")) === 'table');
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
  // the picker's groups, search and Hide done (2026-12-15)
  const tap = async (js) => { await ev(`${js}.click()`); await sleep(150); }; // (clickEl is defined further down)
  await tap("document.querySelector('.tut-group[data-category=\"cards\"]')");
  await sleep(200);
  check('a group click shows only its lessons, and the address keeps it', (await ev("[...document.querySelectorAll('.tut-lesson-link')].map((a) => a.dataset.lesson).join(' ')")) === 'cards-read-a-card cards-colorless cards-hybrid cards-phyrexian' && (await ev('location.hash')) === '#cards');
  check('Read a card has a picture in the list', await ev("Boolean(document.querySelector('.tut-lesson-link[data-lesson=\"cards-read-a-card\"] .tut-thumb img'))"));
  await ev("(() => { const box = document.getElementById('lesson-search'); box.value = 'hexproof'; box.dispatchEvent(new Event('input')); })()");
  await sleep(200);
  check('a search finds lessons in every group', (await ev("[...document.querySelectorAll('.tut-lesson-link')].map((a) => a.dataset.lesson).sort().join(' ')")) === 'kw-hexproof trick-each-not-target trick-edict trick-hexproof-vs-shroud', await ev("[...document.querySelectorAll('.tut-lesson-link')].map((a) => a.dataset.lesson).join(' ')"));
  await ev("(() => { const box = document.getElementById('lesson-search'); box.value = 'zzz'; box.dispatchEvent(new Event('input')); })()");
  await sleep(200);
  check('a search with no match says so', (await ev("document.querySelector('.tut-empty')?.textContent")) === 'No lessons found.');
  await tap("document.querySelector('.tut-group[data-category=\"table\"]')");
  await tap("document.getElementById('hide-done')");
  await sleep(200);
  check('Hide done hides a finished lesson', (await ev("[...document.querySelectorAll('.tut-lesson-link')].map((a) => a.dataset.lesson).join(' ')")) === 'table-steps table-move-zones table-life-counters table-tokens-copies table-stack-library' && (await ev("document.getElementById('lesson-search').value")) === '');
  await tap("document.getElementById('hide-done')");
  await ev("(() => { const box = document.getElementById('lesson-search'); box.value = 'respond to a spell'; box.dispatchEvent(new Event('input')); })()");
  await sleep(200);
  await tap("document.querySelector('.tut-lesson-link[data-lesson=\"stack-lifo\"]')");
  await lessonOpen('stack-lifo');
  await tap("document.getElementById('back')");
  await waitFor(async () => (await ev("!document.getElementById('picker').hidden")) || null, 5000, 50);
  check('back from a lesson found by a search, the search is still there', (await ev("document.getElementById('lesson-search').value")) === 'respond to a spell' && (await ev("[...document.querySelectorAll('.tut-lesson-link')].map((a) => a.dataset.lesson).join(' ')")) === 'stack-lifo');
  await browser.goto(`${BASE}/tutorial/stack-lifo`); // (a fresh page, so only the lesson can choose the group)
  await lessonOpen('stack-lifo');
  await tap("document.getElementById('back')");
  await waitFor(async () => (await ev("!document.getElementById('picker').hidden")) || null, 5000, 50);
  check('back from a lesson, the picker shows that lesson\'s group', (await ev("document.querySelector('.tut-category').dataset.category")) === 'stack' && (await ev('location.hash')) === '#stack');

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

  // a real mouse click at the middle of an element (the target arrow listens for the press, which element.click() never makes)
  const clickEl = async (js) => {
    // (scrolled into view first, as a player would: since log entry 602 Keys is a section of its own under the coach, so the coach is shorter and its open Settings box
    // runs past its foot; a click at a hidden switch's place pressed the Keys head instead)
    const p = JSON.parse(await ev(`(() => { const e = (${js}); e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return JSON.stringify({ x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 30) }); })()`));
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y });
    await browser.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', buttons: 1, clickCount: 1 });
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(300);
  };
  const aiming = () => ev('window.__tutorial.aiming');
  const count = (selector) => ev(`document.querySelectorAll('${selector}').length`);
  const stackSize = () => ev('window.__tutorial.state.stack.length');

  // a drill: dragging Shock starts the target arrow (Kevin, 2026-12-12: "allow players to at least do drag targetting"; it used to be cast at a target the page picked)
  await browser.goto(`${BASE}/tutorial/kw-hexproof`);
  await lessonOpen('kw-hexproof');
  // the sounds the page starts, by file name (Kevin, 2026-12-12: sound effects "in every possible scenario"; which move makes which sound: test-tutorial-sounds)
  await ev("window.__heard = []; const realPlay = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.__heard.push(this.src.split('/').pop()); return realPlay.call(this); }");
  const heard = async (file) => { const list = await ev('JSON.stringify(window.__heard.splice(0))'); return JSON.parse(list).includes(file) || list; };
  await ev("document.querySelector('#battlefield .card[data-uid=\"mountain\"]').click()");
  await sleep(200);
  await ev("[...document.querySelectorAll('.card-menu [role=\"menuitem\"]')].find((item) => /^Tap/.test(item.textContent.trim()))?.click()");
  await sleep(200);
  await drag('shock');
  check('lifting a spell to aim it plays the lift sound', (await heard('tut-lift.wav')) === true);
  check('dragging a spell with a target starts the arrow, and casts nothing', (await aiming()) && (await stackSize()) === 0 && (await zoneOf('shock')) === 'hand');
  check('the spell being aimed floats over the table, out of the hand', (await count('.tut-float-card.aiming[data-uid="shock"]')) === 1 && (await count('#hand > .card[data-uid="shock"]')) === 0); // (Kevin, 2026-12-12: "look like its floating and waiting for me to choose a target")
  await clickEl("document.querySelector('.plane-layer .card[data-uid=\"scout\"]')");
  check('a refused move plays the soft no', (await heard('negative.wav')) === true);
  check('aiming at a hexproof creature is refused', !(await aiming()) && (await stackSize()) === 0 && /hexproof/i.test(await ev("document.getElementById('coach-refused').textContent")));
  await clickEl("document.querySelector('#hand > .card[data-uid=\"shock\"]')");
  await clickEl("document.querySelector('.plane-layer .card[data-uid=\"piker\"]')");
  check('casting the spell plays the cast sound', (await heard('tut-cast.wav')) === true);
  check('a cast spell floats over the table until it resolves', (await count('.tut-float-card[data-uid="shock"]:not(.aiming)')) === 1);
  check('aiming at a legal creature casts the spell at it', JSON.stringify(await ev("JSON.stringify(window.__tutorial.state.stack.map((item) => item.target))")) === JSON.stringify(JSON.stringify(['piker'])));
  // one table for every lesson (Kevin, 2026-12-12: "the table looks so different every lesson. i'd rather the table look consistent")
  const tableSize = () => ev("JSON.stringify([document.getElementById('battlefield').getBoundingClientRect(), document.querySelector('#battlefield > .card, .plane-layer > .card').getBoundingClientRect()].map((r, i) => (i ? [Math.min(r.width, r.height), Math.max(r.width, r.height)] : [r.width, r.height]).map(Math.round)))"); // (a card's two sides in either order: a tapped card is turned)
  const hexproofTable = await tableSize();
  await browser.goto(`${BASE}/tutorial/basics-whole-turn`); // (a lesson whose own-sized table was taller: two lines on your side, one on theirs)
  await lessonOpen('basics-whole-turn');
  check('every lesson has the same table and card size', (await tableSize()) === hexproofTable, `${hexproofTable} vs ${await tableSize()}`);
  // the menu offers one Cast line, not one per target
  await browser.goto(`${BASE}/tutorial/kw-hexproof`);
  await lessonOpen('kw-hexproof');
  await clickEl("document.querySelector('#battlefield .card[data-uid=\"mountain\"]')"); // (mana first: a spell you can't pay for isn't aimed)
  await sleep(200);
  await ev("(() => { const card = document.querySelector('#hand > .card[data-uid=\"shock\"]'); const box = card.getBoundingClientRect(); card.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: box.left + 10, clientY: box.top + 10 })); })()");
  await sleep(250);
  const lines = JSON.parse(await ev("JSON.stringify([...document.querySelectorAll('.card-menu [role=\"menuitem\"]')].map((item) => item.textContent.replace(/\\s+/g, ' ').trim()))"));
  check('a spell\'s menu has one Cast line, not a line per target', lines.filter((line) => /^Cast/.test(line)).length === 1 && lines.includes('Cast'), JSON.stringify(lines));
  await ev("document.querySelector('.card-menu [role=\"menuitem\"]')?.click()");
  await sleep(200);
  check('Cast in the menu starts the arrow', await aiming());
  await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  // Details shows the card list's color identity (it said Colorless for every lesson card until 2026-12-17)
  await sleep(150);
  await ev("(() => { const card = document.querySelector('#hand > .card[data-uid=\"shock\"]'); const box = card.getBoundingClientRect(); card.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: box.left + 10, clientY: box.top + 10 })); })()");
  await sleep(250);
  await ev("[...document.querySelectorAll('.card-menu [role=\"menuitem\"]')].find((item) => /Details/.test(item.textContent))?.click()");
  await sleep(300);
  const identity = await ev("[...document.querySelectorAll('.details-overlay .details-row')].find((row) => /Color identity/.test(row.textContent))?.textContent ?? ''");
  check('Details names the Shock\'s color identity, Red', /Red/.test(identity) && !/Colorless/.test(identity), identity);
  await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(200);
  check('Esc cancels the arrow and its note', !(await aiming()) && (await stackSize()) === 0 && (await ev("document.getElementById('coach-refused').textContent")) === '');

  // the table's pieces in a lesson (Kevin, 2026-12-11: "you aren't using the many features the shared tables have like targeting arrows, attacking arrows")
  // (does the highlighted step: a spell with a target starts the arrow, and the glowing target is clicked)
  const follow = async (times) => { for (let i = 0; i < times; i++) { await ev("document.querySelector('.tut-target')?.click()"); await sleep(200); if (await aiming()) await clickEl("document.querySelector('.tut-aim-target')"); await sleep(200); } };
  // the guide (Kevin, 2026-12-12: "an interactive bubbly animated pop up on the screen or guide lines pointing the players in the right direction")
  const guideNow = () => ev("JSON.stringify((() => { const layer = document.querySelector('.guide-layer'); if (!layer || layer.hidden) return null; const b = document.querySelector('.guide-bubble').getBoundingClientRect(); const ring = document.querySelector('.guide-ring'); const r = ring.getBoundingClientRect(); const t = document.querySelector('.tut-target')?.getBoundingClientRect(); return { text: document.querySelector('.guide-text').textContent, chip: document.querySelector('.guide-chip').textContent, tone: layer.dataset.tone, ringOn: !ring.hidden, ringAroundTarget: Boolean(t) && r.left <= t.left && r.top <= t.top && r.right >= t.right && r.bottom >= t.bottom, overlapsTarget: Boolean(t) && b.left < t.right && t.left < b.right && b.top < t.bottom && t.top < b.bottom }; })())");
  await browser.goto(`${BASE}/tutorial/basics-tap-mana`);
  await lessonOpen('basics-tap-mana');
  await sleep(300);
  let seen = JSON.parse(await guideNow());
  check('a guided step shows the guide: the step\'s words, Step 1 of 5, a ring around the thing to click, the bubble beside it', seen && /Tap the Mountain/.test(seen.text) && seen.chip === 'Step 1 of 5' && seen.ringOn && seen.ringAroundTarget && !seen.overlapsTarget, JSON.stringify(seen));
  await follow(1);
  await sleep(300);
  seen = JSON.parse(await guideNow());
  check('the guide moves on with the lesson', seen && seen.chip === 'Step 2 of 5', JSON.stringify(seen));

  await clickEl("document.querySelector('.guide-close')");
  check('its close button hides it', Boolean(seen) && (await guideNow()) === 'null'); // (seen: it was showing just before)
  await browser.goto(`${BASE}/tutorial/kw-menace`);
  await lessonOpen('kw-menace');
  await sleep(300);
  seen = JSON.parse(await guideNow());
  check('a drill\'s guide says its goal', seen && seen.chip === 'Goal' && seen.tone === 'goal' && /Boggart Brute/.test(seen.text), JSON.stringify(seen));
  await browser.goto(`${BASE}/tutorial/basics-play-land`);
  await lessonOpen('basics-play-land');
  await follow(3);
  await sleep(300);
  seen = JSON.parse(await guideNow());
  // the line's tip stays outside the wide button it points at, so it never covers its words (Kevin, 2026-12-12, on "Next: Trample" and "Deal damage")
  const tipInside = await ev("(() => { const tip = document.querySelector('.guide-tip'); const t = document.getElementById('next-lesson').getBoundingClientRect(); const x = Number(tip.getAttribute('cx')); const y = Number(tip.getAttribute('cy')); return x > t.left && x < t.right && y > t.top && y < t.bottom; })()");
  check('the guide line ends outside the button it points at', tipInside === false, String(tipInside));
  check('a finished lesson\'s guide says done and points at the next lesson', seen && seen.tone === 'done' && /Lesson done/.test(seen.text) && (await ev("(() => { const r = document.querySelector('.guide-ring').getBoundingClientRect(); const n = document.getElementById('next-lesson').getBoundingClientRect(); return n.width > 0 && r.left <= n.left && r.right >= n.right; })()")), JSON.stringify(seen));

  // a finished lesson plays victory2, never victory1 (Kevin, 2026-12-12: "only use victory2 sfx for tutorial")
  await browser.goto(`${BASE}/tutorial/basics-play-land`);
  await lessonOpen('basics-play-land');
  await ev("window.__heard = []; const realPlay = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.__heard.push(this.src.split('/').pop()); return realPlay.call(this); }");
  await follow(3);
  await sleep(1200);
  const won = JSON.parse(await ev('JSON.stringify(window.__heard)'));
  check('a finished lesson plays victory2 only', won.includes('victory2.mp3') && !won.includes('victory1.mp3'), JSON.stringify(won));

  // the turn passing to you shows the tables' banner with its sound (Kevin, 2026-12-12: "the random yourturn sfx did jumpscare me a bit since i had no idea of what to expect")
  await browser.goto(`${BASE}/tutorial/basics-whole-turn`);
  await lessonOpen('basics-whole-turn');
  await follow(1);
  check('your turn starting shows the Your turn banner', /Your turn/.test(await ev("document.querySelector('.vfx-turn.mine')?.textContent ?? ''")));
  // a step changing inside the turn shows the slimmer step band over the active board (Kevin, 2026-12-17), never with the turn's band
  const stepBand = () => ev("JSON.stringify((() => { const s = document.querySelectorAll('.vfx-step'); const b = document.getElementById('my-board').getBoundingClientRect(); const r = s[0]?.getBoundingClientRect(); return { count: s.length, words: s[0] ? [...s[0].querySelectorAll('span, strong')].map((n) => n.textContent) : [], across: r ? Math.abs(r.width - b.width) < 2 : false, slim: r ? r.height < 60 : false, anim: s[0] ? getComputedStyle(s[0]).animationName : '' }; })())");
  await sleep(1400); // (the turn's band is gone)
  await follow(1);
  let band = JSON.parse(await stepBand());
  check('the next step shows one step band across your board with its name', band.count === 1 && JSON.stringify(band.words) === '["Upkeep"]' && band.across && band.slim && ['vfx-step-band', 'vfx-turn-fade'].includes(band.anim) && (await ev("document.querySelectorAll('.vfx-turn').length")) === 0, JSON.stringify(band));
  await follow(5);
  band = JSON.parse(await stepBand());
  check('a step inside Combat names the phase above the step', band.count === 1 && JSON.stringify(band.words) === '["Combat","Attackers"]', JSON.stringify(band));

  // damage shows as the toughness left, in red (Kevin, 2026-12-12: "consider dropping the P/T where it says 3/1 and the 1 side is red")
  await browser.goto(`${BASE}/tutorial/basics-damage-wears-off`);
  await lessonOpen('basics-damage-wears-off');
  await follow(3);
  await sleep(300);
  const hurt = JSON.parse(await ev("JSON.stringify([...document.querySelectorAll('.tut-pt')].filter((pt) => pt.querySelector('.tut-pt-hurt')).map((pt) => pt.textContent + ' red ' + pt.querySelector('.tut-pt-hurt').textContent))"));
  check('a damaged Hill Giant shows 3/1 with the 1 in red', hurt.length === 1 && hurt[0] === '3/1 red 1', JSON.stringify(hurt));
  const marksMeet = await ev("(() => { const pt = document.querySelector('.tut-pt:has(.tut-pt-hurt)')?.getBoundingClientRect(); const dmg = pt && document.querySelector('.tut-pt:has(.tut-pt-hurt)').parentElement.querySelector('.tut-dmg')?.getBoundingClientRect(); if (!pt || !dmg) return null; return pt.left < dmg.right && dmg.left < pt.right && pt.top < dmg.bottom && dmg.top < pt.bottom; })()");
  check('its damage tag doesn\'t cover the 3/1', marksMeet === false, String(marksMeet));

  // the ring hugs the card, turned with it, and follows the lifted copy while the card is hovered (Kevin, 2026-12-12: "i like the blinking glow, just needs some adjustments")
  const ringFit = (selector) => ev(`JSON.stringify((() => { const ring = document.querySelector('.guide-ring'); const card = document.querySelector("${selector}"); if (!ring || ring.hidden || !card) return null; const r = ring.getBoundingClientRect(); const c = card.getBoundingClientRect(); const m = new DOMMatrixReadOnly(getComputedStyle(card).transform); return { off: Math.round(Math.hypot(r.left + r.width / 2 - c.left - c.width / 2, r.top + r.height / 2 - c.top - c.height / 2)), turn: Math.abs(Number.parseFloat(ring.style.rotate || '0') - Math.atan2(m.b, m.a) * 180 / Math.PI) }; })())`);
  await browser.goto(`${BASE}/tutorial/basics-play-land`);
  await lessonOpen('basics-play-land');
  await sleep(300);
  let fit = JSON.parse(await ringFit('#hand > .card.tut-target'));
  check('the ring sits on the hand card', fit && fit.off <= 2 && fit.turn < 0.5, JSON.stringify(fit));
  const handCard = JSON.parse(await ev("JSON.stringify((() => { const r = document.querySelector('#hand > .card.tut-target').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 16 }; })())"));
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: handCard.x, y: handCard.y });
  await sleep(300);
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: handCard.x, y: handCard.y + 24 }); // (the hand lifts a card once the pointer moves over it)
  await sleep(1200);
  fit = JSON.parse(await ringFit('.hand-lift-layer > .card'));
  check('the ring follows the hovered card as it lifts and tilts (the hand fans out under the pointer)', fit && fit.off <= 2 && fit.turn < 0.5, JSON.stringify(fit));
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 });

  // the tutorial's target arrow starts at the spell's edge and its ring sits on the middle of the player's pill, which lights up (Kevin, 2026-12-13: "center on the center of the pill with the pill being highlighted")
  await browser.goto(`${BASE}/tutorial/basics-tap-mana`);
  await lessonOpen('basics-tap-mana');
  await follow(2);
  await sleep(400);
  const arrowEnds = JSON.parse(await ev("JSON.stringify((() => { const d = document.querySelector('.target-arrow-line')?.getAttribute('d'); if (!d) return null; const n = d.match(/-?[\\d.]+/g).map(Number); const spell = document.querySelector('.tut-float-card:not(.leaving)')?.getBoundingClientRect(); const pill = document.querySelector('.tut-pill:not(.mine)')?.getBoundingClientRect(); if (!spell || !pill) return { d, spell: Boolean(spell), pill: Boolean(pill) }; const inside = (x, y, r, pad = 0) => x > r.left - pad && x < r.right + pad && y > r.top - pad && y < r.bottom + pad; return { startOnEdge: !inside(n[0], n[1], spell, -3), lineToRing: Math.abs(n.at(-2) - (pill.left + pill.width / 2)) < 3 && Math.abs(n.at(-1) - (pill.top + pill.height / 2)) < 3, lineEnd: n.slice(-2), pillMiddle: [Math.round(pill.left + pill.width / 2), Math.round(pill.top + pill.height / 2)], lines: document.querySelectorAll('.target-arrow-line').length, endOnMiddle: ((m) => Boolean(m) && Math.abs(m[0] + m[2] - (pill.left + pill.width / 2)) < 3 && Math.abs(m[1] - (pill.top + pill.height / 2)) < 3)(document.querySelector('.target-arrow-marks')?.getAttribute('d')?.match(/-?[\\d.]+/g)?.map(Number)), lit: document.querySelector('.tut-pill:not(.mine)').classList.contains('arrow-targeted') && getComputedStyle(document.querySelector('.tut-pill:not(.mine)')).boxShadow !== 'none' }; })())"));
  check('the arrow starts at the spell\'s edge and its ring sits on the middle of the player\'s pill', arrowEnds && arrowEnds.startOnEdge === true && arrowEnds.endOnMiddle === true, JSON.stringify(arrowEnds));
  check('the targeted player\'s pill lights up', arrowEnds?.lit === true, JSON.stringify(arrowEnds));
  check('the line runs on to the ring, not just to the pill\'s edge', arrowEnds?.lineToRing === true, JSON.stringify(arrowEnds));

  // Settings (Kevin, 2026-12-12: "Add settings to tutorial for things like toggle preview option etc, simple ones are fine")
  await browser.goto(`${BASE}/tutorial/basics-tap-mana`);
  await lessonOpen('basics-tap-mana');
  await ev("document.getElementById('tut-settings').open = true");
  await clickEl("document.getElementById('guide-on')");
  await sleep(200);
  check('Settings: Guide bubble off hides the guide', (await guideNow()) === 'null');
  await browser.goto(`${BASE}/tutorial/basics-play-land`);
  await lessonOpen('basics-play-land');
  await sleep(200);
  check('...and it stays off in the next lesson, after a reload', (await guideNow()) === 'null' && (await ev("document.getElementById('guide-on').checked")) === false);
  await ev("document.getElementById('tut-settings').open = true");
  await clickEl("document.getElementById('guide-on')");
  await sleep(200);
  check('...and on again shows it', (await guideNow()) !== 'null');
  await ev("(() => { const pick = document.getElementById('alt-mode-pick'); pick.value = 'toggle'; pick.dispatchEvent(new Event('change')); })()");
  check('Settings: the big card picture choice is the table\'s (Toggle saved)', (await ev("localStorage.getItem('overloaded.altMode')")) === 'toggle');
  await ev("(() => { const pick = document.getElementById('alt-mode-pick'); pick.value = 'hold'; pick.dispatchEvent(new Event('change')); })()");
  check('Settings: only Sound and Volume', (await ev("document.querySelectorAll('#tut-sound input').length")) === 2, String(await ev("document.querySelectorAll('#tut-sound input').length")));
  await clickEl("document.getElementById('sound-on')");
  check('Settings: Sound off is saved for the table too', (await ev("JSON.parse(localStorage.getItem('overloaded.sound') ?? '{}').on")) === false, await ev("localStorage.getItem('overloaded.sound')"));
  await clickEl("document.getElementById('sound-on')");

  // the key hints (Kevin, 2026-12-12: "simple keybind hints in the bottom corner ... most important is alt to see the card")
  await browser.goto(`${BASE}/tutorial/basics-tap-mana`);
  await lessonOpen('basics-tap-mana');
  const keyLines = JSON.parse(await ev("JSON.stringify([...document.querySelectorAll('#key-list dt')].map((term) => term.textContent + ' ' + term.nextElementSibling.textContent))"));
  check('key hints: Alt to see a card first, then the table\'s own keys', (keyLines[0] ?? '') === 'Alt Enlarge card (hold)' && keyLines.includes('E Tap / untap') && (await ev("!document.getElementById('key-hints').hidden")), JSON.stringify(keyLines));
  await ev("document.getElementById('tut-settings').open = true");
  await clickEl("document.getElementById('keys-on')");
  await browser.goto(`${BASE}/tutorial/basics-tap-mana`);
  await lessonOpen('basics-tap-mana');
  check('Settings: Key hints off hides them, after a reload too', await ev("document.getElementById('key-hints').hidden"));
  await ev("document.getElementById('tut-settings').open = true");
  await clickEl("document.getElementById('keys-on')");
  // (Kevin, 2026-12-19, log entry 602: "only appears for lessons/puzzle; make it its own section") Keys is its own section of the right column, out of the coach, and folds like Game history
  const keysPlace = await ev("(() => { const k = document.getElementById('key-hints'); return { inRail: Boolean(k.parentElement?.matches('.tool-dock[data-dock=\"rail\"]')), inCoach: Boolean(k.closest('#coach')), head: document.getElementById('keys-head')?.textContent ?? null, open: document.getElementById('keys-head')?.getAttribute('aria-expanded'), shown: k.getBoundingClientRect().height > 0 }; })()");
  check('Keys is its own section in the right column, not in the coach, with a Keys head', keysPlace.inRail && !keysPlace.inCoach && keysPlace.head === 'Keys' && keysPlace.open === 'true' && keysPlace.shown, JSON.stringify(keysPlace));
  await clickEl("document.getElementById('keys-head')"); await sleep(150);
  await browser.goto(`${BASE}/tutorial/basics-tap-mana`);
  await lessonOpen('basics-tap-mana');
  const keysFolded = await ev("({ list: document.getElementById('key-list').hidden, open: document.getElementById('keys-head').getAttribute('aria-expanded') })");
  await clickEl("document.getElementById('keys-head')"); await sleep(150);
  check('a click on its head folds it, it stays folded after a reload, and another click opens it', keysFolded.list && keysFolded.open === 'false' && !(await ev("document.getElementById('key-list').hidden")), JSON.stringify(keysFolded));

  // a spell you can't pay for stays in the hand and says why, before any arrow (combat-win-this-turn, 2026-12-12)
  await browser.goto(`${BASE}/tutorial/combat-win-this-turn`);
  await lessonOpen('combat-win-this-turn');
  await clickEl("document.querySelector('#hand .card[data-uid=\"growth\"]')");
  await sleep(300);
  check('a drill\'s spell with no mana: refused at once, not aimed', (await ev("document.getElementById('coach-refused').textContent")) === 'Not enough mana.' && !(await ev('window.__tutorial.aiming')), await ev("document.getElementById('coach-refused').textContent"));

  // the stack over the table (Kevin, 2026-12-12: the stack "is a bit confusing too especially how it looks and how compressed it is"; he chose "tutorial first")
  await browser.goto(`${BASE}/tutorial/stack-lifo`);
  await lessonOpen('stack-lifo');
  await follow(2); // (a Forest tapped, Giant Growth cast in response to their Shock)
  const numbers = () => ev("JSON.stringify([...document.querySelectorAll('.tut-float-card:not(.leaving)')].map((card) => card.dataset.uid + ' ' + card.querySelector('.tut-float-num').textContent))");
  check('each spell on the stack shows its number: the newest is 1', (await numbers()) === JSON.stringify(['shock 2', 'growth 1']), await numbers());
  check('the stack over the table has its heading', (await ev("document.querySelector('.tut-stack-head:not([hidden])')?.textContent")) === 'The stack1 resolves first');
  check('a lesson has no stack window: the stack over the table is the only one (log entry 602)', await ev("!document.getElementById('stack-window') && !document.querySelector('.stack-panel, .stack-tab')"));
  await follow(1); // (Resolve: Giant Growth)
  check('a resolved spell leaves the stack and the next one becomes 1', (await numbers()) === JSON.stringify(['shock 1']), await numbers());
  // an ability on the stack (2026-12-15): a tile, not its source's card, with the tap symbol drawn; the source stays on the battlefield
  await browser.goto(`${BASE}/tutorial/stack-ability-outlives`);
  await lessonOpen('stack-ability-outlives');
  const tile = JSON.parse(await ev("JSON.stringify((() => { const t = document.querySelector('.tut-float-card.ability'); return t && { text: t.querySelector('.tut-float-strip').textContent, card: Boolean(t.querySelector('.card-frame')), tap: t.querySelector('.tut-ability-words img.pip-img')?.src ?? null, tapSize: Math.round(t.querySelector('.tut-ability-words img.pip-img')?.getBoundingClientRect().width ?? 0), wordsSize: Math.round(parseFloat(getComputedStyle(t.querySelector('.tut-ability-words')).fontSize)) }; })())"));
  check('an ability on the stack is a tile that says Ability and its source', tile?.text === '1AbilityProdigal Pyromancer' && !tile.card, JSON.stringify(tile));
  check('its {T} is the tap symbol, as big as its words', /card-symbols\/T\.svg$/.test(tile?.tap ?? '') && tile.tapSize > 0 && tile.tapSize <= tile.wordsSize * 1.3, JSON.stringify(tile));
  check('its source stays on the battlefield', (await count('.plane-layer > .card[data-uid="pyromancer"]')) === 1);
  // Read a card (2026-12-15): the card large over the table, a click on each part in turn
  await browser.goto(`${BASE}/tutorial/cards-read-a-card`);
  await lessonOpen('cards-read-a-card');
  check('a study lesson shows the card with a click area on each of its 8 parts', (await count('.tut-study .tut-spot')) === 8 && (await count('.tut-spot.tut-target[data-part="name"]')) === 1);
  const landsOn = (x, y) => ev(`(() => { const r = document.querySelector('.tut-study-card').getBoundingClientRect(); return document.elementFromPoint(r.left + r.width * ${x} / 100, r.top + r.height * ${y} / 100)?.dataset.part ?? null; })()`);
  check('the step\'s part is marked by its own outline only (no stretched page outline)', (await ev("getComputedStyle(document.querySelector('.tut-part-shape.tut-target')).outlineStyle")) === 'none'); // (it grew to a fat gold oval inside the SVG, 2026-12-15)
  check('each label\'s line runs into the card, so it never shows a gap', await ev("(() => { const card = document.querySelector('.tut-study-card').getBoundingClientRect(); return [...document.querySelectorAll('.tut-part-leader')].every((line) => { const r = line.getBoundingClientRect(); return r.left < card.left || r.right > card.right; }); })()"));
  check('a click on the subtype lands on the subtype, not the card type', (await landsOn(40, 59)) === 'subtype' && (await landsOn(18, 59)) === 'type');
  check('the flavor text steps around the power and toughness', (await landsOn(70, 90)) === 'flavor' && (await landsOn(85, 90)) === 'pt' && (await landsOn(85, 85)) === 'flavor' && (await landsOn(76, 90)) === null); // (76, 90: the gap between the two, which neither may take)
  check('a study lesson has no turn buttons', await ev("['do-draw', 'do-pass', 'do-next'].every((id) => document.getElementById(id).disabled)"));
  await clickEl("document.querySelector('.tut-spot[data-part=\"pt\"]')");
  await sleep(150);
  check('a click on the wrong part is refused and finds nothing', (await count('.tut-spot.found')) === 0 && (await ev("document.getElementById('coach-refused').textContent")) === 'Its name is at the top. Click it.', await ev("document.getElementById('coach-refused').textContent"));
  await clickEl("document.querySelector('.tut-spot[data-part=\"name\"]')");
  await sleep(150);
  check('the right part is found and its label shows', (await count('.tut-spot.found[data-part="name"]')) === 1 && (await ev("getComputedStyle(document.querySelector('.tut-spot-tag.shown')).opacity")) === '1' && (await count('.tut-spot.tut-target[data-part="cost"]')) === 1);
  await browser.goto(`${BASE}/tutorial/trick-blocked-stays-blocked`);
  await lessonOpen('trick-blocked-stays-blocked');
  await follow(1); // (a Mountain tapped)
  await ev("document.querySelector('.tut-target')?.click()"); // (Shock, the step: the arrow starts)
  await sleep(200);
  check('in a guided lesson, the step\'s spell starts the arrow instead of casting itself', (await aiming()) && (await stackSize()) === 0);
  check('in a guided lesson, the step\'s target glows while aiming', (await count('.tut-aim-target')) === 1 && (await ev("document.querySelector('.tut-aim-target').dataset.uid")) === 'bears');
  await clickEl("document.querySelector('.tut-aim-target')");
  await sleep(300);
  check('each attacker draws a combat lane', (await count('svg.combat-lanes g[data-card]')) === (await ev('Object.keys(window.__tutorial.state.combat.attacks).length')) && (await count('svg.combat-lanes g[data-card]')) > 0);
  check('each block draws a Block arrow', (await count('svg.target-arrows g[data-kind="b"]')) === (await ev('Object.keys(window.__tutorial.state.combat.blocks).length')) && (await count('svg.target-arrows g[data-kind="b"]')) > 0);
  check('a spell on the stack draws a Target arrow', (await count('svg.target-arrows g[data-kind="t"]')) === 1 && (await ev('window.__tutorial.state.stack.length')) === 1);
  check('the stack over the table shows the lesson stack', (await count('.tut-float-card:not(.leaving, .aiming)')) === (await ev('window.__tutorial.state.stack.length')));
  check('the history bar lists each move', (await count('#history-bar .history-row')) === (await ev('window.__tutorial.state.log.length')) && (await count('#history-bar .history-row')) > 0);
  await ev("(() => { const card = document.querySelector('.plane-layer .card[data-uid]'); const box = card.getBoundingClientRect(); card.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: box.left + 10, clientY: box.top + 10 })); })()");
  await sleep(300);
  check('a right-click on their card opens its details', (await count('.details-window')) === 1);
  await browser.goto(`${BASE}/tutorial/basics-tap-mana`);
  await lessonOpen('basics-tap-mana');
  await follow(1); // (tap the Mountain)
  check('tapping a land puts its mana in the mana box', (await ev("document.querySelector('#mana-pool .mana-total').textContent")) === '1' && (await ev('window.__tutorial.state.you.pool.R')) === 1);

  // the table's keys (Kevin, 2026-12-11: "my keybinds for tap/untap dont work"): the defaults E, V and D, with the pointer over the card
  const press = async (letter) => { for (const type of ['keyDown', 'keyUp']) await browser.send('Input.dispatchKeyEvent', { type, key: letter, code: `Key${letter.toUpperCase()}`, text: type === 'keyDown' ? letter : undefined, windowsVirtualKeyCode: letter.toUpperCase().charCodeAt(0) }); await sleep(250); };
  const hover = async (uid) => { const p = JSON.parse(await ev(`(() => { const r = document.querySelector('#battlefield > .card[data-uid="${uid}"]').getBoundingClientRect(); return JSON.stringify({ x: r.left + r.width / 2, y: r.top + r.height / 2 }); })()`)); await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y }); await sleep(150); };
  await browser.goto(`${BASE}/tutorial/kw-hexproof`);
  await lessonOpen('kw-hexproof');
  await hover('mountain');
  await press('e');
  check('E taps the land under the pointer', await ev("window.__tutorial.state.you.battlefield.find((card) => card.uid === 'mountain').tapped === true"));
  await press('v');
  check('V opens the details of the card under the pointer', (await count('.details-window')) === 1);
  // E does what tapping the card means now (Kevin, 2026-12-19: E on Prodigal Pyromancer in a main phase said "Not now."; "if tapping a creature has more than one
  // ability or action that revolves from them, pop-out options should appear"): its {T} ability, Attack in the Attackers step, or a few words on why not
  const escape = async () => { for (const type of ['rawKeyDown', 'keyUp']) await browser.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(250); };
  await browser.goto(`${BASE}/tutorial/trick-deathtouch-ping`);
  await lessonOpen('trick-deathtouch-ping');
  await follow(3); // (both Mountains, then the Collar onto the Pyromancer: the step is its ping)
  await hover('pyromancer');
  await press('e');
  check('E on Prodigal Pyromancer in a main phase aims its ping', (await ev('window.__tutorial.aimKind')) === 'activate' && (await ev('window.__tutorial.aimFrom')) === 'pyromancer');
  await escape();
  await ev("window.__tutorial.load({ ...window.__tutorial.state, step: 'attackers' })");
  await hover('pyromancer');
  await press('e');
  const eLines = JSON.parse(await ev("JSON.stringify([...document.querySelectorAll('.card-menu [role=\"menuitem\"]')].map((line) => line.textContent))"));
  check('E on it in the Attackers step: a menu of its ping and Attack', eLines.length === 2 && eLines.includes('Attack') && eLines.some((line) => /1 damage to any target$/.test(line)), JSON.stringify(eLines));
  // the key on a line of the open menu does that line and closes the menu (Kevin, 2026-12-19: "tapping e or q should close the options menu"; E opened it again)
  await press('e');
  check('E again, with that menu open, does its ping line (the line marked E / Q) and the menu closes', !(await ev("Boolean(document.querySelector('.card-menu'))")) && (await ev('window.__tutorial.aimKind')) === 'activate' && (await ev('window.__tutorial.aimFrom')) === 'pyromancer');
  await escape();
  await browser.goto(`${BASE}/tutorial/combat-win-this-turn`);
  await lessonOpen('combat-win-this-turn');
  await hover('bears');
  await press('e');
  check('E on a creature in a main phase says why, with no red outline', (await ev("document.getElementById('coach-refused').textContent")) === 'Grizzly Bears taps when it attacks.' && (await ev("getComputedStyle(document.querySelector('#battlefield > .card[data-uid=\"bears\"]')).outlineStyle")) === 'none');
  await browser.goto(`${BASE}/tutorial/kw-defender`);
  await lessonOpen('kw-defender');
  await hover('bears');
  await press('e');
  check('E on a creature in the Attackers step attacks with it', await ev("Boolean(window.__tutorial.state.combat?.attacks?.bears)"));
  // Attack picked from a menu starts the arrow in a duel too (Kevin, 2026-12-19: "yes"), here on a creature that also makes mana, as Llanowar Elves does
  await browser.goto(`${BASE}/tutorial/kw-defender`);
  await lessonOpen('kw-defender');
  await ev("(() => { const next = structuredClone(window.__tutorial.state); next.you.battlefield.find((card) => card.uid === 'bears').mn = ['G']; window.__tutorial.load(next); })()");
  await hover('bears');
  await press('e');
  await press('a');
  check('A, with its menu open (Attack, Tap for {G}), does the Attack line: the menu closes and the arrow starts', !(await ev("Boolean(document.querySelector('.card-menu'))")) && (await ev('window.__tutorial.aimKind')) === 'attack');
  await escape();
  await hover('bears');
  await press('e');
  await clickEl("document.querySelector('.card-menu [data-aim=\"attack\"]')");
  check('Attack from its menu starts the arrow in a duel', (await ev('window.__tutorial.aimKind')) === 'attack');
  await clickEl("window.__tutorial.aimEl('opp')");
  check('a click on the opponent attacks them', (await ev('window.__tutorial.state.combat?.attacks?.bears ?? null')) === 'opp');
  // Equip: one line, then the arrow to a creature of yours, and the Equipment goes under it, 1 cell out, as on the tables (Kevin, 2026-12-19: "option should be "Equip"
  // and you get a targeting arrow to target whatever creature you have under your control. the equipment should move to under the card like outside of lessons/puzzles")
  await browser.goto(`${BASE}/tutorial/trick-equipment-stays`);
  await lessonOpen('trick-equipment-stays');
  await clickEl("document.getElementById('do-pass')"); // (their Shock resolves: the Bears die, and the Collar stays, unattached)
  const withMana = "(() => { const next = structuredClone(window.__tutorial.state); next.you.pool = { G: 2 }; window.__tutorial.load(next); })()";
  await ev(withMana);
  await sleep(200);
  const collarAt = JSON.parse(await ev("(() => { const r = document.querySelector('#battlefield > .card[data-uid=\"collar\"]').getBoundingClientRect(); return JSON.stringify({ x: r.left + r.width / 2, y: r.top + r.height / 2 }); })()"));
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await browser.send('Input.dispatchMouseEvent', { type, x: collarAt.x, y: collarAt.y, button: 'right', clickCount: 1 });
  await sleep(250);
  const equipLines = JSON.parse(await ev("JSON.stringify([...document.querySelectorAll('.card-menu [role=\"menuitem\"]')].map((line) => line.textContent))"));
  check('an Equipment\'s menu has one Equip line, not one for each creature', JSON.stringify(equipLines) === JSON.stringify(['Equip', 'Details']), JSON.stringify(equipLines));
  // the menu's lines on a dotted arc beside the card, low and close (Kevin, 2026-12-19: design E2 of the card menu canvas, then "reduce the height and reduce the distance
  // of the arc to the side of the card"; src/menu-arc.js)
  const ARC_SHAPE = (uid) => `JSON.stringify((() => { const menu = document.querySelector('.card-menu'); const card = document.querySelector('#battlefield > .card[data-uid="${uid}"]').getBoundingClientRect();
    const lines = [...menu.querySelectorAll('[role="menuitem"]')].map((line) => line.getBoundingClientRect()); const left = menu.dataset.side === 'left';
    return { arc: menu.classList.contains('arc'), dots: Boolean(menu.querySelector('svg.arc-line path[mask]')), icons: menu.querySelectorAll('[role="menuitem"] > .arc-glyph').length, lines: lines.length,
      gap: Math.round(Math.min(...lines.map((r) => (left ? card.left - r.right : r.left - card.right)))), height: Math.round(lines[0].height), apart: lines.length > 1 ? Math.round(lines[1].top - lines[0].top) : null,
      inside: lines.every((r) => r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight) }; })())`;
  const collarArc = JSON.parse(await ev(ARC_SHAPE('collar')));
  check('its lines sit on a dotted arc beside the card, each with an icon', collarArc.arc && collarArc.dots && collarArc.icons === collarArc.lines, JSON.stringify(collarArc));
  check('the arc is low and close: lines 34px high, 40px apart, 8px from the card, all on screen', collarArc.height === 34 && collarArc.apart === 40 && Math.abs(collarArc.gap - 8) <= 1 && collarArc.inside, JSON.stringify(collarArc));
  await clickEl("document.querySelector('.card-menu [data-aim=\"equip\"]')");
  check('Equip starts the arrow from it, and the creatures it can go on glow', (await ev('window.__tutorial.aimKind')) === 'equip' && (await ev('window.__tutorial.aimFrom')) === 'collar' && (await ev("[...document.querySelectorAll('#battlefield > .card.attach-target')].map((card) => card.dataset.uid).join()")) === 'elves');
  await clickEl("window.__tutorial.aimEl('elves')");
  const tucked = JSON.parse(await ev(`JSON.stringify((() => { const card = (uid) => document.querySelector('#battlefield > .card[data-uid="' + uid + '"]'); const gear = card('collar').getBoundingClientRect(); const body = card('elves').getBoundingClientRect();
    const middle = document.elementFromPoint(body.left + body.width / 2, body.top + body.height / 2)?.closest('.card')?.dataset.uid; const strip = card('collar').querySelector('.tut-peek')?.getBoundingClientRect();
    return { on: window.__tutorial.state.you.battlefield.find((each) => each.uid === 'collar').att, left: Math.round(gear.left - body.left), up: Math.round(body.top - gear.top), cell: Math.round(body.height / 10), middle,
      strip: strip ? document.elementFromPoint(strip.left + strip.width / 2, strip.top + strip.height / 2)?.closest('.card')?.dataset.uid : null, mark: Boolean(card('collar').querySelector('.tut-att')) }; })())`));
  check('a click on your creature equips it, and the Collar sits under it, 1 cell up, its top strip showing', tucked.on === 'elves' && tucked.left === 0 && Math.abs(tucked.up - tucked.cell) <= 1 && tucked.middle === 'elves' && tucked.strip === 'collar' && !tucked.mark, JSON.stringify(tucked));
  // (a puzzle with other creatures it can move to: with the Elves alone, the Collar on them has nothing to do)
  await browser.goto(`${BASE}/puzzles/a-deadly-ping`);
  await lessonOpen('a-deadly-ping');
  await ev("(() => { const next = structuredClone(window.__tutorial.state); next.you.battlefield.find((card) => card.uid === 'collar').att = 'pyromancer'; next.you.pool = { R: 2 }; window.__tutorial.load(next); })()");
  await sleep(200);
  await clickEl("window.__tutorial.aimEl('collar')"); // (its strip)
  await clickEl("window.__tutorial.aimEl('pyromancer')");
  check('aimed at the creature it is on: refused, and the mana stays', (await ev("document.getElementById('coach-refused').textContent")) === 'It’s already on that one.' && (await ev('window.__tutorial.state.you.pool.R')) === 2);
  // with motion on, the arc draws itself and the lines slide down it; closing slides them back up before the menu goes (Kevin, 2026-12-19: "have a menu closing animation too")
  const rightClick = async (uid) => { const at = JSON.parse(await ev(`(() => { const r = document.querySelector('#battlefield > .card[data-uid="${uid}"]').getBoundingClientRect(); return JSON.stringify({ x: r.left + r.width / 2, y: r.top + r.height / 2 }); })()`));
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await browser.send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'right', clickCount: 1 }); };
  const escapeNow = async () => { for (const type of ['rawKeyDown', 'keyUp']) await browser.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); }; // (escape() waits 250 ms after: the closing would be over)
  const RUNNING = "[...(document.querySelector('.card-menu.arc')?.getAnimations({ subtree: true }) ?? [])].filter((animation) => animation.playState === 'running').length";
  await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await ev('window.__overloadedNoFade = false');
  await rightClick('pyromancer');
  await sleep(60);
  check('with motion on, the arc draws itself and its lines slide in', (await ev(RUNNING)) >= 4, String(await ev(RUNNING)));
  await sleep(900);
  await escapeNow();
  await sleep(60);
  const closing = JSON.parse(await ev(`JSON.stringify({ running: ${RUNNING}, inert: document.querySelector('.card-menu.arc')?.inert === true })`));
  await sleep(700);
  check('closing slides the lines back up the arc, then the menu is gone', closing.running >= 3 && closing.inert && !(await ev("Boolean(document.querySelector('.card-menu'))")), JSON.stringify(closing));
  await ev('window.__overloadedNoFade = true');
  await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  // a drill says its goal, and the card preview explains keywords (Kevin, 2026-12-11: "i dont know what to do or what the goal is"; "the hexproof card has no tooltip info")
  await browser.goto(`${BASE}/tutorial/kw-hexproof`);
  await lessonOpen('kw-hexproof');
  check('a drill opens with its goal', (await ev("document.getElementById('coach-say').textContent")) === 'Destroy one of their creatures.');
  const scout = JSON.parse(await ev("(() => { const r = document.querySelector('.plane-layer .card[data-uid=\"scout\"]').getBoundingClientRect(); return JSON.stringify({ x: r.left + r.width / 2, y: r.top + r.height / 2 }); })()"));
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: scout.x, y: scout.y });
  await sleep(150);
  await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18, modifiers: 1 });
  await sleep(500);
  check('the card preview explains Hexproof', await ev("[...document.querySelectorAll('.card-hover-notes .hover-note')].some((note) => /^Hexproof/.test(note.textContent))"));
  await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18 });
  await browser.goto(`${BASE}/tutorial/table-draw-tap`);
  await lessonOpen('table-draw-tap');
  await press('d');
  check('D draws in the draw step', await ev('window.__tutorial.state.you.hand.length === 1'));

  // the legend rule (trick-legend-rule, 2026-12-16): a second Isamaru opens the Keep panel; its button keeps one and the lesson is done
  await browser.goto(`${BASE}/tutorial/trick-legend-rule`);
  await lessonOpen('trick-legend-rule');
  const clickUid = (uid) => ev(`document.querySelector('#lesson .card[data-uid="${uid}"]:not(.tut-stack-card)').click()`);
  await clickUid('plains'); await sleep(200);
  await clickUid('isamaru-new'); await sleep(300);
  await ev("document.getElementById('do-pass').click()"); await sleep(400);
  check('two Isamarus open the Keep panel with a button for each', (await shown('keep')) && (await ev("document.querySelectorAll('#keep button[data-ref]').length")) === 2, await ev("document.getElementById('keep').textContent"));
  await shot('keep');
  await ev("document.querySelector('#keep button[data-ref=\"isamaru-new\"]').click()"); await sleep(300);
  check('keeping the new one closes the panel and finishes the drill', !(await shown('keep')) && (await ev('window.__tutorial.state.done === true')));

  // ward (kw-ward, 2026-12-16): the ward trigger resolves into the same panel; Pay, after tapping two Mountains, lets the Shock resolve
  await browser.goto(`${BASE}/tutorial/kw-ward`);
  await lessonOpen('kw-ward');
  await clickUid('mountain-1'); await sleep(200);
  await drag('shock'); await sleep(200);
  await clickEl("window.__tutorial.aimEl('guard')"); await sleep(300);
  await ev("document.getElementById('do-pass').click()"); await sleep(400);
  check('ward asks to pay {2}, with Pay and Don’t pay', (await shown('keep')) && (await ev("document.querySelectorAll('#keep button[data-choice]').length")) === 2, await ev("document.getElementById('keep').textContent"));
  await clickUid('mountain-2'); await sleep(200); await clickUid('mountain-3'); await sleep(200);
  await shot('ward');
  await ev("document.querySelector('#keep button[data-choice=\"pay\"]').click()"); await sleep(300);
  await ev("document.getElementById('do-pass').click()"); await sleep(400);
  check('Pay, then the Shock resolves and the drill is done', !(await shown('keep')) && (await ev('window.__tutorial.state.done === true')));

  // scry (extras-scry): Opt shows the top card; Put on the bottom draws the Shock under it
  await browser.goto(`${BASE}/tutorial/extras-scry`);
  await lessonOpen('extras-scry');
  await clickUid('island'); await sleep(200);
  await clickEl("document.querySelector('#hand > .card[data-uid=\"opt\"]')"); await sleep(300);
  await ev("document.getElementById('do-pass').click()"); await sleep(400);
  check('Opt shows the Forest on top, with its picture', (await shown('keep')) && (await ev("Boolean(document.querySelector('#keep img.tut-scry-card'))")) && /Forest/.test(await ev("document.getElementById('keep').textContent")));
  await shot('scry');
  await ev("document.querySelector('#keep button[data-choice=\"bottom\"]').click()"); await sleep(300);
  check('Put on the bottom draws the Shock', !(await shown('keep')) && (await ev("window.__tutorial.state.you.hand.map((card) => card.uid).join() === 'shock'")));

  // poison (kw-infect): their 8 poison counters show as a chip on their life pill
  await browser.goto(`${BASE}/tutorial/kw-infect`);
  await lessonOpen('kw-infect');
  check('their 8 poison counters show on their life pill', /8/.test(await ev("document.querySelector('.plane-pill:not(.mine) .plane-counters')?.textContent ?? ''")) && (await ev("!document.querySelector('.plane-pill:not(.mine) .plane-counters').hidden")));

  // partners (cmd-partner, 2026-12-17): two commanders fit under the Library and the Graveyard (the second pushed the Graveyard aside and the first lay over the board)
  await browser.goto(`${BASE}/tutorial/cmd-partner`);
  await lessonOpen('cmd-partner');
  const partnersFit = JSON.parse(await ev(`(() => { const box = (el) => el.getBoundingClientRect(); const cards = [...document.querySelectorAll('#command .card')].map(box);
    const lib = box(document.querySelector('#piles-section [data-zone="library"]')); const grave = box(document.querySelector('#piles-section [data-zone="graveyard"]'));
    return JSON.stringify({ n: cards.length, left: Math.min(...cards.map((r) => r.left)) - lib.left, right: Math.max(...cards.map((r) => r.right)) - grave.right }); })()`));
  check('two commanders fit under the Library and the Graveyard', partnersFit.n === 2 && partnersFit.left >= -2 && partnersFit.right <= 2, JSON.stringify(partnersFit));

  // the table's tools (2026-12-17) only in the lessons about them: the life buttons, the library's menu, the battlefield's Create token
  const lifeButtonsShown = () => ev("[...document.querySelectorAll('.tut-life-step')].filter((button) => getComputedStyle(button).display !== 'none').length");
  await browser.goto(`${BASE}/tutorial/table-life-counters`);
  await lessonOpen('table-life-counters');
  check('the life lesson shows your − and +', (await lifeButtonsShown()) === 2);
  await browser.goto(`${BASE}/tutorial/basics-paying-costs`);
  await lessonOpen('basics-paying-costs');
  check('another lesson shows no life buttons', (await lifeButtonsShown()) === 0);
  await ev("document.getElementById('battlefield').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 500 }))");
  check('another lesson has no Create token', !(await ev("Boolean(document.querySelector('.card-menu'))")));
  await browser.goto(`${BASE}/tutorial/table-stack-library`);
  await lessonOpen('table-stack-library');
  await ev("document.getElementById('pile-library').click()");
  check('the library lesson’s Library opens its menu', /Scry/.test(await ev("document.querySelector('.card-menu')?.textContent ?? ''")));

  // pop-ups above the guide (Kevin, 2026-12-17: the pulsing ring drew over a card's menu): the open menu, and each pop-up the page can show, stack over the guide layer
  const guideZ = Number(await ev("getComputedStyle(document.querySelector('.guide-layer')).zIndex"));
  check('an open menu is above the guide’s ring', Number(await ev("getComputedStyle(document.querySelector('.card-menu')).zIndex")) > guideZ);
  const popupZ = JSON.parse(await ev(`JSON.stringify(['card-peek', 'details-overlay', 'number-box', 'card-hover-notes', 'confirm-overlay', 'tip-bubble'].map((name) => { const box = document.createElement('div'); box.className = name; document.body.append(box); const z = Number(getComputedStyle(box).zIndex); box.remove(); return [name, z]; }))`));
  check('every pop-up is above the guide', popupZ.every(([, z]) => z > guideZ), JSON.stringify(popupZ));

  // in a guided lesson, Cast that isn't the step is refused with the step's words (it used to start the arrow and say nothing, 2026-12-17)
  await browser.goto(`${BASE}/tutorial/table-move-zones`);
  await lessonOpen('table-move-zones');
  for (const uid of ['bears', 'giant', 'elves']) {
    await clickEl(`document.querySelector('#lesson .card[data-uid="${uid}"]')`);
    await clickEl(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((item) => item.textContent.trim() === 'Move to')`);
    await clickEl(`[...document.querySelectorAll('.card-menu-sub:not([hidden]) [role="menuitem"]')].find((item) => item.textContent.trim() === '${uid === 'bears' ? 'Graveyard' : uid === 'giant' ? 'Exile' : 'Top of library'}')`);
  }
  await clickEl(`document.querySelector('#lesson .card[data-uid="shock"]')`);
  await clickEl(`[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((item) => item.textContent.trim() === 'Cast')`);
  check('a guided lesson refuses Cast that isn’t the step, with its words', !(await aiming()) && (await ev("document.getElementById('coach-refused').textContent")) === 'Shock: Move to, Bottom of library.', await ev("document.getElementById('coach-refused').textContent"));

  // dragging is Move to, in a lesson about moving cards (Kevin, 2026-12-17: "allow dragging since thats also a feature along side right click card -> move to")
  const dragBetween = async (fromJs, toJs) => {
    const at = async (js) => JSON.parse(await ev(`(() => { const r = (${js}).getBoundingClientRect(); return JSON.stringify({ x: r.left + r.width / 2, y: Math.min(r.top + r.height / 2, innerHeight - 4) }); })()`));
    const from = /#hand/.test(fromJs) ? JSON.parse(await ev(`(() => { const r = (${fromJs}).getBoundingClientRect(); return JSON.stringify({ x: r.left + r.width * 0.3, y: Math.min(r.top + 20, innerHeight - 4) }); })()`)) : await at(fromJs); // (a hand card: near its top left, the part the next card doesn't cover)
    const to = await at(toJs);
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x, y: from.y });
    await browser.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: from.x, y: from.y, button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i <= 10; i++) { await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x + (to.x - from.x) * i / 10, y: from.y + (to.y - from.y) * i / 10, button: 'left', buttons: 1 }); await sleep(20); }
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: to.x, y: to.y, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(400);
  };
  const where = (uid) => ev(`['hand', 'battlefield', 'graveyard', 'exile', 'library'].find((zone) => window.__tutorial.state.you[zone].some((card) => card.uid === '${uid}')) ?? 'none'`);
  const onBoard = (uid) => `document.querySelector('#battlefield > .card[data-uid="${uid}"]')`;
  await browser.goto(`${BASE}/tutorial/table-move-zones`);
  await lessonOpen('table-move-zones');
  await dragBetween(onBoard('bears'), "document.getElementById('pile-graveyard')");
  check('dragging the Bears onto the Graveyard moves them there', (await where('bears')) === 'graveyard', await where('bears'));
  await dragBetween(onBoard('giant'), "document.getElementById('pile-graveyard')");
  check('a drag that isn’t the step is refused, and the card stays', (await where('giant')) === 'battlefield' && (await ev("document.getElementById('coach-refused').textContent")) === 'Giant: Move to, Exile.' && (await ev(`Boolean(${onBoard('giant')})`)));
  await dragBetween(onBoard('giant'), "document.getElementById('pile-exile')");
  check('dragging the Giant onto Exile exiles it', (await where('giant')) === 'exile', await where('giant'));
  await dragBetween(`document.querySelector('#hand > .card[data-uid="elves"]')`, "document.getElementById('pile-library')");
  check('dragging the Elves from the hand onto the Library puts them on top', (await ev("window.__tutorial.state.you.library[0]?.uid")) === 'elves', `${await where('elves')} | ${await ev("document.getElementById('coach-refused').textContent")}`);
  await browser.goto(`${BASE}/tutorial/basics-paying-costs`);
  await lessonOpen('basics-paying-costs');
  await dragBetween(`document.querySelector('#battlefield > .card[data-uid="mountain"]')`, "document.getElementById('pile-graveyard')");
  check('in another lesson a battlefield card can’t be dragged to a pile', (await where('mountain')) === 'battlefield');

  // a Commander table of four (cmd-attack-everyone, 2026-12-15): a pill for each player, and back to two in the next lesson opened from the list
  const pillsShown = () => ev("[...document.querySelectorAll('.plane-pill')].filter((pill) => getComputedStyle(pill).display !== 'none').length");
  await browser.goto(`${BASE}/tutorial/cmd-attack-everyone`);
  await lessonOpen('cmd-attack-everyone');
  check('a table of four shows four life pills', (await pillsShown()) === 4);
  await ev("document.getElementById('back').click()");
  await waitFor(async () => (await ev("Boolean(document.getElementById('lesson-search')) && document.getElementById('lesson').hidden")) || null, 15000, 50);
  await ev("document.getElementById('lesson-search').value = 'Chump'; document.getElementById('lesson-search').dispatchEvent(new Event('input', { bubbles: true }))");
  await waitFor(async () => (await ev("Boolean(document.querySelector('a[href=\"/tutorial/combat-chump-block\"]'))")) || null, 15000, 50);
  await ev("document.querySelector('a[href=\"/tutorial/combat-chump-block\"]').click()");
  await lessonOpen('combat-chump-block');
  check('the next two-player lesson shows two again', (await pillsShown()) === 2);
} catch (error) {
  console.log(`FAIL  the check crashed: ${error.stack ?? error}`);
  failures.push('crash');
} finally {
  await closeAllBrowsers();
  await server?.close();
}
if (failures.length) { console.log(`${failures.length} of ${checks} tutorial page checks FAILED.`); process.exit(1); }
console.log(`All ${checks} tutorial page checks passed.`);
