// Every tutorial lesson played through the page the way a player would (log entry 536): each step of its solution done with a real mouse click
// (on the card, then its menu line; or on Draw, Resolve, Next step; or the damage panel; or a quiz answer, a wrong one first). After each click the
// page's game must be exactly what the engine gives for that step, so a click that does something else fails. Each step also checks the screen:
// in a guided lesson the highlight is on the thing the step needs; what is clicked is on screen and on top; the buttons are on screen; nothing of
// the table is outside the board; and the camera has not moved. At the end the lesson says Done and offers the next one.
// Run from the repo root: node scripts/check-tutorial-flow.mjs [--sizes 1366x768,1280x720x1.25,...] [--only lesson-id] [--shots DIR]
// A size is WIDTHxHEIGHT[xZOOM]; a zoom of 1.25 is a browser zoomed to 125% (the page sees a window 1.25 times smaller).
import { join } from 'node:path';
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep } from './lib/browser.mjs';
import { LESSONS } from '../shared/tutorial/lessons/index.mjs';
import { act } from '../shared/tutorial/runner.mjs';
import { choicesFor } from '../shared/tutorial/choices.mjs';

const PORT = 5222;
const BASE = `http://127.0.0.1:${PORT}`;
const arg = (name, fallback) => { const at = process.argv.indexOf(name); return at > 0 ? process.argv[at + 1] : fallback; };
const SIZES = arg('--sizes', '1366x768').split(',').map((size) => { const [w, h, zoom = 1] = size.split('x').map(Number); return { w, h, zoom }; });
const ONLY = arg('--only', null);
const SHOTS = arg('--shots', null);
const CHAIN = process.argv.includes('--chain'); // reach each lesson by its Next lesson button, as a player does, instead of loading its page
const MOTION = process.argv.includes('--motion'); // animations on (the default run asks for reduced motion)
const lessons = LESSONS.filter((lesson) => !ONLY || lesson.id === ONLY);
let checks = 0;
const failures = [];
const fail = (label) => { failures.push(label); console.log(`FAIL  ${label}`); };
const check = (label, pass, detail = '') => { checks++; if (!pass) fail(`${label}${detail ? `  (${detail})` : ''}`); return pass; };
const art = () => ({ type: 'image/svg+xml', text: '<svg xmlns="http://www.w3.org/2000/svg" width="146" height="204"><rect width="146" height="204" fill="#3a6"/></svg>' });

// What is on screen: a box, whether the point a player would click is inside the window, and whether that point hits the element (not something over it).
const SEEN = `(element) => { if (!element) return { why: 'missing' }; const r = element.getBoundingClientRect(); if (!r.width || !r.height) return { why: 'not shown' };
  const x = r.left + r.width / 2; const y = r.top + Math.min(r.height / 2, 18);
  if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return { why: 'off screen' };
  const hit = document.elementFromPoint(x, y); if (!hit || !(hit === element || element.contains(hit))) return { why: 'covered by ' + (hit?.id || String(hit?.className || hit?.tagName).split(' ')[0]) };
  return { x, y }; }`;
const CARD = (uid) => `document.querySelector('#lesson .card[data-uid="${uid}"]:not(.tut-stack-card)')`;

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  for (const { w, h, zoom } of SIZES) {
    const where = `${w}x${h}${zoom !== 1 ? `x${zoom}` : ''}`;
    const browser = await openBrowser(`tutorial-flow-${w}x${h}`, { width: w, height: h });
    await browser.send('Emulation.setDeviceMetricsOverride', { width: Math.round(w / zoom), height: Math.round(h / zoom), deviceScaleFactor: zoom, mobile: false });
    if (!MOTION) await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await browser.fakeImages('https://cards.scryfall.io/*', art);
    const ev = (expression) => browser.eval(expression);
    const pageState = async () => JSON.parse(await ev('JSON.stringify(window.__tutorial.state)'));
    const seen = (selectorJs) => ev(`(${SEEN})(${selectorJs})`);
    const mouse = async ({ x, y }, button = 'left') => {
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await browser.send('Input.dispatchMouseEvent', { type, x, y, button, clickCount: 1 });
      await sleep(60);
    };
    // a click as a player makes it: only on something on screen and on top
    // (with motion on, a drawn card is hidden while its copy flies out of the library, about half a second: look again for up to 1.5 s, as a player waits for it to land)
    const settled = async (selectorJs) => { let at = await seen(selectorJs); for (let i = 0; MOTION && at.why && i < 15; i++) { await sleep(100); at = await seen(selectorJs); } return at; };
    const press = async (label, selectorJs) => { const at = await settled(selectorJs); if (!check(`${label}: can be clicked`, !at.why, at.why)) return false; await mouse(at); return true; };
    const screenOk = async (label, camera) => {
      const bad = await ev(`(() => { const board = document.getElementById('my-board').getBoundingClientRect(); const out = [];
        for (const e of document.querySelectorAll('#battlefield > .card, .plane-layer > .card, .plane-pill, #battlefield .pile-slot, #battlefield .opp-pile, .plane-home')) {
          const r = e.getBoundingClientRect(); if (r.width && (r.left < board.left - 1 || r.right > board.right + 1 || r.top < board.top - 1 || r.bottom > board.bottom + 1)) out.push(String(e.className).split(' ')[0]); }
        for (const id of ['do-draw', 'do-pass', 'do-next']) { const r = document.getElementById(id).getBoundingClientRect(); if (!r.width || r.left < 0 || r.top < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) { out.push('#' + id); continue; }
          // both ends of the button must show: inside the window is not enough, the rail clips what sticks out of it (Kevin, 2026-12-11: Draw was cut off by the rail's edge)
          for (const x of [r.left + 3, r.right - 3]) { const hit = document.elementFromPoint(x, r.top + r.height / 2); if (!hit || !document.getElementById(id).contains(hit)) { out.push('#' + id + ' hidden at its ' + (x < r.left + r.width / 2 ? 'left' : 'right') + ' end'); break; } } }
        return out; })()`);
      check(`${label}: the table and the buttons fit on screen`, bad.length === 0, bad.join(', '));
      if (camera !== undefined) check(`${label}: the camera did not move`, (await ev("document.getElementById('battlefield').style.transform")) === camera);
    };

    for (const lesson of lessons) {
      const name = `${where} ${lesson.id}`;
      if (CHAIN && lesson !== lessons[0]) await press(`${name}: Next lesson`, "document.getElementById('next-lesson')"); else await browser.goto(`${BASE}/tutorial/${lesson.id}`);
      await waitFor(async () => (await ev(`window.__tutorial?.lesson === '${lesson.id}'`)) || null, 15000, 50);
      await sleep(MOTION ? 700 : 150);
      const camera = await ev("document.getElementById('battlefield').style.transform");
      await screenOk(`${name} at the start`);
      check(`${name}: the coach says what to do`, (await ev("document.getElementById('coach-say').textContent.trim().length")) > 0);

      for (const [index, action] of lesson.solution.entries()) {
        const step = `${name} step ${index + 1} (${action.kind}${action.ref ? ` ${action.ref}` : ''})`;
        let before = await pageState();
        let want = act(structuredClone(before), action, lesson);
        if (lesson.kind === 'locked') {
          const TOOL_TARGET = { life: `document.querySelector('.tut-life-step[data-delta="${action.delta}"]')`, library: "document.getElementById('pile-library')", token: "document.getElementById('battlefield')", surveil: `document.querySelector('#keep button[data-choice="${action.grave?.length ? 'graveyard' : 'top'}"]')`, scry: `document.querySelector('#keep button[data-choice="${action.bottom?.length ? 'bottom' : 'top'}"]')` }; // (the table's tools, 2026-12-17)
          const target = TOOL_TARGET[action.kind] ?? (action.kind === 'look' ? `document.querySelector('.tut-spot[data-part="${action.part}"]')` : action.ref && !['assign'].includes(action.kind) ? CARD(action.ref) : `document.getElementById('${{ next: 'do-next', pass: 'do-pass', draw: 'do-draw', assign: 'assign-go' }[action.kind]}')`);
          check(`${step}: the highlight is on it`, await ev(`Boolean(${target}?.classList.contains('tut-target'))`));
        }
        let done = false;
        if (action.kind === 'next' || action.kind === 'pass' || action.kind === 'draw') done = await press(step, `document.getElementById('do-${action.kind}')`);
        else if (action.kind === 'answer') {
          const wrong = lesson.choices.findIndex((_, pick) => pick !== action.pick);
          if (await press(`${step} (a wrong answer)`, `document.querySelector('#quiz-choices [data-pick="${wrong}"]')`)) {
            await sleep(80);
            const after = await pageState();
            check(`${step}: a wrong answer is marked and doesn't finish it`, !after.done && (await ev(`document.querySelector('#quiz-choices [data-pick="${wrong}"]').classList.contains('wrong')`)));
            before = after; want = act(structuredClone(before), action, lesson); // (the wrong answer is kept in the state)
          }
          done = await press(step, `document.querySelector('#quiz-choices [data-pick="${action.pick}"]')`);
        } else if (action.kind === 'look') { // (a part of the card in a study lesson, Read a card)
          done = await press(step, `document.querySelector('.tut-spot[data-part="${action.part}"]')`);
        } else if (action.kind === 'keep') { // (the legend rule, 2026-12-16: the Keep panel's button for that card)
          done = await press(step, `document.querySelector('#keep button[data-ref="${action.ref}"]')`);
        } else if (action.kind === 'ward' || action.kind === 'scry' || action.kind === 'surveil') { // (ward and scry, 2026-12-16: the same panel's Pay / Don't pay, Keep on top / Put on the bottom; surveil's Put in the graveyard, 2026-12-17)
          const key = action.kind === 'ward' ? (action.pay ? 'pay' : 'decline') : action.kind === 'surveil' ? (action.grave.length ? 'graveyard' : 'top') : (action.bottom.length ? 'bottom' : 'top');
          done = await press(step, `document.querySelector('#keep button[data-choice="${key}"]')`);
        } else if (action.kind === 'life') { // (the table's tools, 2026-12-17: your pill's − and +)
          done = await press(step, `document.querySelector('.tut-life-step[data-delta="${action.delta}"]')`);
        } else if (action.kind === 'library') { // (the library's menu: Scry and Surveil lines, or Move top X cards > Graveyard... and its number box)
          if (await press(step, "document.getElementById('pile-library')")) {
            await sleep(80);
            const line = (text, inside = '.card-menu') => `[...document.querySelectorAll('${inside} [role="menuitem"]')].find((item) => item.textContent.trim().startsWith('${text}'))`;
            if (action.what === 'mill') {
              if (await press(`${step} (menu: Move top X cards)`, line('Move top X cards'))) { await sleep(80);
                if (await press(`${step} (menu: Graveyard...)`, line('Graveyard', '.card-menu-sub'))) { await sleep(80);
                  await ev(`(() => { const field = document.querySelector('.number-box-input'); field.value = '${action.count}'; field.dispatchEvent(new Event('input')); })()`);
                  done = await press(`${step} (OK)`, "document.querySelector('.number-box-ok')"); } }
            } else done = await press(`${step} (menu: ${action.what})`, line(action.what === 'scry' ? 'Scry' : 'Surveil'));
          }
        } else if (action.kind === 'token') { // (a right-click on your battlefield where no card is: Create token, then the token)
          const spot = await ev(`(() => { const field = document.getElementById('battlefield'); const r = field.getBoundingClientRect();
            for (let y = r.top + 20; y < r.bottom - 20; y += 24) for (let x = r.left + 20; x < r.right - 20; x += 24) { const hit = document.elementFromPoint(x, y); if (hit && field.contains(hit) && !hit.closest('.card, .pile-slot, .plane-pill, button')) return { x, y }; }
            return null; })()`);
          if (check(`${step}: an empty spot on your battlefield`, Boolean(spot))) {
            await mouse(spot, 'right'); await sleep(80);
            const line = (text) => `[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((item) => item.textContent.trim() === '${text}')`;
            if (await press(`${step} (menu: Create token)`, line('Create token'))) { await sleep(80); done = await press(`${step} (menu: ${action.name})`, line(action.name)); }
          }
        } else if (action.kind === 'assign') {
          await ev(`(() => { for (const input of document.querySelectorAll('#assign input')) { input.value = String(${JSON.stringify(action.to)}[input.dataset.key] ?? 0); input.dispatchEvent(new Event('input')); } })()`);
          done = await press(step, "document.getElementById('assign-go')");
        } else {
          // a card: click it; with more than one thing to do, a menu opens and the line for this step is picked
          const options = choicesFor(before, action.ref, lesson.tools);
          const index = options.findIndex((option) => JSON.stringify(option.action) === JSON.stringify(action) || Object.keys(action).every((key) => JSON.stringify(option.action[key]) === JSON.stringify(action[key])));
          if (!check(`${step}: the card offers this`, index !== -1, options.map((o) => o.label).join(' | '))) break;
          const aimedCast = ['cast', 'activate', 'attack'].includes(action.kind) && Boolean(action.target); // (an attack at a table of four is aimed at a player too, 2026-12-15; a spell or an ability with a target: Cast, or the ability's line, starts the arrow, and the target is clicked, Kevin 2026-12-12)
          if (aimedCast) {
            if (await press(step, CARD(action.ref))) {
              await sleep(80);
              if (await ev("Boolean(document.querySelector('.card-menu'))")) await press(`${step} (menu: aim)`, "document.querySelector('.card-menu [role=\"menuitem\"]')"); // (the aiming line is the menu's first)
              await sleep(80);
              if (check(`${step}: it starts the arrow, not the move`, (await ev('window.__tutorial.aiming')) && JSON.stringify(await pageState()) === JSON.stringify(before))) done = await press(`${step} (target)`, `window.__tutorial.aimEl(${JSON.stringify(action.target)})`);
            }
          } else if (await press(step, CARD(action.ref))) {
            await sleep(80);
            // a guided lesson does its highlighted step at once; a drill opens the menu when the card can do more than one thing
            const moved = JSON.stringify(await pageState()) !== JSON.stringify(before);
            const menuOpen = await ev("Boolean(document.querySelector('.card-menu'))"); // (a lesson about the table's menus opens one even for a card with one line, 2026-12-17)
            if ((options.length > 1 || menuOpen) && !moved && options[index].under) { // (a line in a submenu, the table's Move to: open it, then the line)
              const line = (text, inside) => `[...document.querySelectorAll('${inside} [role="menuitem"]')].find((item) => item.textContent.trim() === '${text}')`;
              if (await press(`${step} (menu: ${options[index].under})`, line(options[index].under, '.card-menu'))) { await sleep(80); done = await press(`${step} (menu: ${options[index].label})`, line(options[index].label, '.card-menu-sub:not([hidden])')); }
            } else if ((options.length > 1 || menuOpen) && !moved) {
              const label = options[index].label.replace(/\{[^}]*\}/g, '').trim();
              // (lines that differ only by a mana symbol, such as a Treasure's five "Sacrifice for" lines: the line at this option's place in the menu, which lists the options in order)
              const aimed = (option) => ['cast', 'activate', 'attack'].includes(option.action.kind) && Boolean(option.action.target);
              const place = options.filter((option) => !aimed(option)).indexOf(options[index]) + (options.some(aimed) ? 1 : 0); // (an aiming line, when there is one, comes first)
              const line = /\{/.test(options[index].label) ? `document.querySelectorAll('.card-menu [role="menuitem"]')[${place}]` : `[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((item) => item.textContent.replace(/\\s+/g, ' ').trim().startsWith(${JSON.stringify(label.replace(/\s+/g, ' ').split(' ').slice(0, 3).join(' '))}) && item.textContent.replace(/\\s+/g, ' ').includes(${JSON.stringify(label.replace(/\s+/g, ' ').split(' ').slice(-1)[0])}))`;
              done = await press(`${step} (menu: ${options[index].label})`, line);
            } else done = true;
          }
        }
        if (!done) break;
        await sleep(100);
        const after = await pageState();
        if (!check(`${step}: the page did what the engine does for this step`, JSON.stringify(after) === JSON.stringify(want), `refused: ${await ev("document.getElementById('coach-refused').textContent")}`)) break;
        await screenOk(step, camera);
      }
      const end = await pageState();
      check(`${name}: finished by clicking`, end.done && !end.lost);
      check(`${name}: says Done`, await ev("!document.getElementById('result').hidden && document.getElementById('result-title').textContent === 'Lesson done'"));
      if (lesson !== LESSONS[LESSONS.length - 1]) check(`${name}: offers the next lesson`, await ev("!document.getElementById('next-lesson').hidden"));
      if (SHOTS) await browser.screenshot(join(SHOTS, `flow-${where}-${lesson.id}.png`));
    }
    const errors = browser.logs.filter((line) => line.startsWith('exception'));
    check(`${where}: no errors on the page`, errors.length === 0, errors.slice(0, 2).join(' | '));
    await closeAllBrowsers();
    console.log(`${where}: ${lessons.length} lessons played.`);
  }
} catch (error) {
  fail(`the check crashed: ${error.stack ?? error}`);
} finally {
  await closeAllBrowsers();
  await server?.close();
}
console.log(failures.length ? `${failures.length} of ${checks} tutorial flow checks FAILED.` : `All ${checks} tutorial flow checks passed.`);
process.exitCode = failures.length ? 1 : 0;
