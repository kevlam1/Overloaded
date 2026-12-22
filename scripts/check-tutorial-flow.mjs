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
import { lessonClicks, CARD } from './lib/lesson-clicks.mjs';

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
// What the guide's bubble covers on the table: cards and life pills, but not its target or a card on it (2026-12-21: the bubble above a Forest hid the Bears a
// lesson's step was about, and once your pill moved to the top of your pile column, the bubble above your Library hid it).
const GUIDE_COVERS = `(() => { const box = (e) => e.getBoundingClientRect(); const meets = (a, c) => a.left < c.right - 1 && a.right > c.left + 1 && a.top < c.bottom - 1 && a.bottom > c.top + 1;
  const bubble = document.querySelector('.guide-layer:not([hidden]) .guide-bubble'); if (!bubble || !box(bubble).width) return [];
  const ring = document.querySelector('.guide-ring:not([hidden])'); const near = ring && box(ring).width ? box(ring) : null;
  return [...document.querySelectorAll('#lesson .plane-pill, #battlefield > .card, #lesson .plane-layer > .card, #lesson .tut-float-card:not(.leaving)')].filter((e) => box(e).width && meets(box(bubble), box(e)) && !(near && meets(near, box(e)))).map((e) => e.dataset.uid ?? e.dataset.name + '’s life pill'); })()`;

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
    const { ev, pageState, press, screenOk, perform } = lessonClicks(browser, { check, motion: MOTION });
    for (const lesson of lessons) {
      const name = `${where} ${lesson.id}`;
      if (CHAIN && lesson !== lessons[0]) await press(`${name}: Next lesson`, "document.getElementById('next-lesson')"); else await browser.goto(`${BASE}/tutorial/${lesson.id}`);
      await waitFor(async () => (await ev(`window.__tutorial?.lesson === '${lesson.id}'`)) || null, 15000, 50);
      await sleep(MOTION ? 700 : 150);
      const camera = await ev("document.getElementById('battlefield').style.transform");
      await screenOk(`${name} at the start`);
      check(`${name}: the coach says what to do`, (await ev("document.getElementById('coach-say').textContent.trim().length")) > 0);
      const covered = await ev(GUIDE_COVERS);
      check(`${name}: the guide covers no card and no life pill`, covered.length === 0, covered.join(', '));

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
        if (action.kind === 'answer') {
          const wrong = lesson.choices.findIndex((_, pick) => pick !== action.pick);
          if (await press(`${step} (a wrong answer)`, `document.querySelector('#quiz-choices [data-pick="${wrong}"]')`)) {
            await sleep(80);
            const after = await pageState();
            check(`${step}: a wrong answer is marked and doesn't finish it`, !after.done && (await ev(`document.querySelector('#quiz-choices [data-pick="${wrong}"]').classList.contains('wrong')`)));
            before = after; want = act(structuredClone(before), action, lesson); // (the wrong answer is kept in the state)
          }
          done = await press(step, `document.querySelector('#quiz-choices [data-pick="${action.pick}"]')`);
        } else done = await perform(lesson, action, before, step);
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
