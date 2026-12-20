// Playing a lesson or a puzzle through the page as a player does: a real mouse click on something that is on screen and on top (a card, then its menu
// line; Draw, Resolve, Next step; a panel's button), one engine action at a time. Used by scripts/check-tutorial-flow.mjs (every lesson) and
// scripts/check-puzzles-ui.mjs (every puzzle). Moved here from check-tutorial-flow.mjs on 2026-12-19, unchanged.
import { sleep } from './browser.mjs';
import { choicesFor } from '../../shared/tutorial/choices.mjs';
import { defendersOf } from '../../shared/tutorial/runner.mjs';

// What is on screen: a box, whether the point a player would click is inside the window, and whether that point hits the element (not something over it).
export const SEEN = `(element) => { if (!element) return { why: 'missing' }; const r = element.getBoundingClientRect(); if (!r.width || !r.height) return { why: 'not shown' };
  const x = r.left + r.width / 2; const y = r.top + Math.min(r.height / 2, 18);
  if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return { why: 'off screen' };
  const hit = document.elementFromPoint(x, y); if (!hit || !(hit === element || element.contains(hit))) return { why: 'covered by ' + (hit?.id || String(hit?.className || hit?.tagName).split(' ')[0]) };
  return { x, y }; }`;
export const CARD = (uid) => `document.querySelector('#lesson .card[data-uid="${uid}"]:not(.tut-stack-card)')`;

// check(label, pass, detail) is the script's own; motion: animations are on, so a card that is still flying in is looked for again.
export function lessonClicks(browser, { check, motion = false }) {
  const MOTION = motion;
  const ev = (expression) => browser.eval(expression);
  const pageState = async () => JSON.parse(await ev('JSON.stringify(window.__tutorial.state)'));
  const seen = (selectorJs) => ev(`(${SEEN})(${selectorJs})`);
  const mouse = async ({ x, y }, button = 'left') => {
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await browser.send('Input.dispatchMouseEvent', { type, x, y, button, clickCount: 1 });
    await sleep(60);
  };
  // a click as a player makes it: only on something on screen and on top
  // (with motion on, a drawn card is hidden while its copy flies out of the library, about half a second: look again for up to 1.5 s, as a player waits for it to land)
  // (with motion on, a card menu's lines slide along their arc for about half a second: wait for them to stop, as a player waits to click one; src/menu-arc.js)
  const MENU_STILL = "Promise.all([...document.querySelectorAll('.card-menu')].flatMap((menu) => menu.getAnimations({ subtree: true })).map((animation) => animation.finished.catch(() => null))).then(() => true)";
  // (and the thing to click stops moving first: after a move the hand's cards glide to their new places, and a click measured mid-glide lands beside the card, 2026-12-19)
  const STILL = (selectorJs) => `new Promise((done) => { let last = null; let same = 0; let frames = 0; const look = () => { const r = (${selectorJs})?.getBoundingClientRect(); const key = r ? [r.left, r.top, r.width, r.height].map(Math.round).join() : 'none'; same = key === last ? same + 1 : 0; last = key; if (same >= 4 || ++frames > 120) done(true); else requestAnimationFrame(look); }; requestAnimationFrame(look); })`;
  const settled = async (selectorJs) => { if (MOTION) { await ev(MENU_STILL); await ev(STILL(selectorJs)); } let at = await seen(selectorJs); for (let i = 0; MOTION && at.why && i < 15; i++) { await sleep(100); at = await seen(selectorJs); } return at; };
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
  // One action of a solution, done by clicking (the quiz's answers stay in check-tutorial-flow.mjs, which tries a wrong one first). true when it was done.
  async function perform(lesson, action, before, step) {
    let done = false;
    if (action.kind === 'next' || action.kind === 'pass' || action.kind === 'draw') done = await press(step, `document.getElementById('do-${action.kind}')`);
    else if (action.kind === 'look') { // (a part of the card in a study lesson, Read a card)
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
      if (!check(`${step}: the card offers this`, index !== -1, options.map((o) => o.label).join(' | '))) return false;
      // (a drill's Attack picked from a menu starts the arrow in a duel too, at the one player it can attack; Kevin 2026-12-19)
      const viaMenu = action.kind === 'attack' && !action.target && options.length > 1 && lesson.kind !== 'locked';
      const aimAt = action.kind === 'equip' ? action.on : action.target ?? (viaMenu ? defendersOf(before)[0] : null);
      const aimedCast = (['cast', 'activate', 'attack'].includes(action.kind) && Boolean(action.target)) || viaMenu || (action.kind === 'equip' && Boolean(action.on)); // (Equip: the arrow, then a click on the creature, Kevin 2026-12-19) // (an attack at a table of four is aimed at a player too, 2026-12-15; a spell or an ability with a target: Cast, or the ability's line, starts the arrow, and the target is clicked, Kevin 2026-12-12)
      if (aimedCast) {
        if (await press(step, CARD(action.ref))) {
          await sleep(80);
          // (the aiming lines come first in the menu, one for each kind: Attack, an ability, Cast; the page marks each with its kind, 2026-12-19)
          if (await ev("Boolean(document.querySelector('.card-menu'))")) await press(`${step} (menu: aim)`, `document.querySelector('.card-menu [data-aim="${action.kind}"]') ?? document.querySelector('.card-menu [role="menuitem"]')`);
          await sleep(80);
          if (check(`${step}: it starts the arrow, not the move`, (await ev('window.__tutorial.aiming')) && JSON.stringify(await pageState()) === JSON.stringify(before))) done = await press(`${step} (target)`, `window.__tutorial.aimEl(${JSON.stringify(aimAt)})`);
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
          const aimed = (option) => (['cast', 'activate', 'attack'].includes(option.action.kind) && Boolean(option.action.target)) || (option.action.kind === 'equip' && Boolean(option.action.on));
          const aimLine = (option) => aimed(option) || option.action.kind === 'attack'; // (Attack is an aiming line in a menu, in a duel too)
          const place = options.filter((option) => !aimLine(option)).indexOf(options[index]) + new Set(options.filter(aimLine).map((option) => option.action.kind)).size; // (the aiming lines, one for each kind, come first)
          const line = /\{/.test(options[index].label) ? `document.querySelectorAll('.card-menu [role="menuitem"]')[${place}]` : `[...document.querySelectorAll('.card-menu [role="menuitem"]')].find((item) => item.textContent.replace(/\\s+/g, ' ').trim().startsWith(${JSON.stringify(label.replace(/\s+/g, ' ').split(' ').slice(0, 3).join(' '))}) && item.textContent.replace(/\\s+/g, ' ').includes(${JSON.stringify(label.replace(/\s+/g, ' ').split(' ').slice(-1)[0])}))`;
          done = await press(`${step} (menu: ${options[index].label})`, line);
        } else done = true;
      }
    }
    return done;
  }
  return { ev, pageState, seen, mouse, press, screenOk, perform };
}
