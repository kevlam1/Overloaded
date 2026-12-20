// The stack (Kevin, 2026-11-17; a visual aid: nothing here changes the game). This module KEEPS it: its items, Undo, the arrows and aiming, and on the live table every change stored
// and every stored stack shown (onChange, replace). Since 2026-12-19 it draws no list of its own (log entry 602; Kevin: "you may also now remove the stack dock ui. the new stack ui will
// now officially replace it."): the stack floating over the table (src/stack-float.js) shows it and changes it through `controls`. Until then this was the stack window in the right
// column (src/stack-window.js). The rules are in shared/stack.mjs (plain logic, tested in Node).
import { openCardMenu } from './card-menu.js';
import { emptyStack, addCard, addText, setText, moveItem, removeItem, resolveTop, clearStack, undo, canUndo, cardCount, summary, addArrow, removeArrow, removeArrowsOf, arrowsOf, cleanText } from '../../shared/stack.mjs';
import { arrowPath, visible, routePoints } from '../../shared/arrow-geometry.mjs';
import { ribbonOf } from '../../shared/ribbon.mjs';
import { mountArrowMask, hitDash } from './arrow-mask.js';

const make = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };
const SVG_NS = 'http://www.w3.org/2000/svg';
const svgEl = (name, attributes = {}) => { const element = document.createElementNS(SVG_NS, name); for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value)); return element; };
const nameOfCard = (element) => (element?.getAttribute?.('aria-label') ?? '').split(/[,.]/)[0] || 'a card';

// say(message, isError): the status line of the page. The live table shares one stack (shared/stack-sync.mjs): onChange(stack) is called after every change (the page stores it), replace(stack)
// shows a stack that came from the database, realCard(target) finds the element of a real card an arrow points at, and targetOf(element) says which real card an element is ({ card, owner });
// on the solo table these are only your own battlefield. onDrawn(stack): told after every change (the floating stack shows it). anchor(itemId): the floating stack's element for an item (an
// arrow starts or ends there); floatShowing(): whether the floating stack shows (the arrows are drawn only then).
export function mountStackKeeper({ onDrawn = null, anchor = null, floatShowing = () => false, say = () => {}, onChange = null, realCard = null, targetOf = null, realCardSelector = '#battlefield .card[data-uid]' } = {}) {
  let stack = emptyStack();
  // every change goes through here: it is shown, and on the live table it is stored
  const set = (next) => { stack = next; draw(); onChange?.(stack); };
  // (the floating stack's Resolve, Undo and Clear: controls, below)
  const resolveNow = () => { const result = resolveTop(stack); if (!result.resolved) return false; say(`Resolved ${result.resolved.n}.`); set(result.stack); return true; };
  const undoNow = () => { if (!canUndo(stack)) return false; say('Undone.'); set(undo(stack)); return true; };
  const clearNow = () => { if (stack.items.length === 0) return false; say('Cleared.'); set(clearStack(stack)); return true; };
  // what a screen reader hears after every change ("2 cards on the stack, Llanowar Elves on top."): the stack window's spoken line, kept on the page
  const live = make('p', 'sr-only stack-live');
  live.setAttribute('role', 'status');
  live.setAttribute('aria-live', 'polite');
  document.body.append(live);

  // ---- the arrows (Kevin, 2026-11-17): one SVG layer over the page, drawn again every animation frame while there is an arrow (or one is being drawn) and the floating stack
  // shows, so an arrow follows its cards when they move. The path comes from shared/arrow-geometry.mjs. An arrow whose card is not on screen (a real card that left the table) is hidden.
  const layer = svgEl('svg', { class: 'stack-arrows', width: window.innerWidth, height: window.innerHeight, fill: 'none', 'aria-hidden': 'true' });
  document.body.append(layer);
  const mask = mountArrowMask(layer); // (log entry 484: under the hand, the bars and the panels; src/arrow-mask.js)
  let covers = { rects: [], key: '' };
  window.addEventListener('resize', () => { layer.setAttribute('width', String(window.innerWidth)); layer.setAttribute('height', String(window.innerHeight)); });
  const groups = new Map(); // arrow id -> { g, line, origin, body, marks, hit }
  let draft = null; // an arrow being drawn: { from, x, y, path }
  let frameId = 0;
  let hoverTarget = null; // the element the arrow being drawn would point at (it gets a mark)
  // Since 2026-12-06 (log entry 441) each arrow is a ribbon like the target arrows (shared/ribbon.mjs) along the same square-cornered route: thin at the card, a large head,
  // chevrons flowing toward the target, still under reduced motion. .stack-arrow-line stays as the invisible centre path (the checks read it).
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const ribbonParts = (className) => {
    const g = svgEl('g', { class: className });
    const line = svgEl('path', { class: 'stack-arrow-line', fill: 'none', stroke: 'none' });
    const origin = svgEl('circle', { class: 'stack-arrow-origin', fill: 'currentColor' });
    const body = svgEl('path', { class: 'stack-arrow-body', fill: 'currentColor' });
    const marks = svgEl('path', { class: 'stack-arrow-marks', fill: '#ffffff' });
    g.append(line, origin, body, marks);
    return { g, line, origin, body, marks };
  };
  const drawRibbon = (parts, path, phase) => {
    const ribbon = path ? ribbonOf(routePoints(path.points), { phase, size: 0.35 }) : null; // (thin, Kevin 2026-12-06)
    parts.line.setAttribute('d', path?.d ?? '');
    parts.hit?.setAttribute('d', path?.d ?? '');
    if (parts.hit && path) parts.hit.setAttribute('stroke-dasharray', hitDash(parts.hit, {}, covers)); // (no right-click strip over the hand or a panel)
    parts.body.setAttribute('d', ribbon?.body ?? '');
    parts.marks.setAttribute('d', ribbon?.marks ?? '');
    if (ribbon) { parts.origin.setAttribute('cx', String(ribbon.origin.x)); parts.origin.setAttribute('cy', String(ribbon.origin.y)); parts.origin.setAttribute('r', String(ribbon.origin.r)); }
    parts.origin.style.display = ribbon ? '' : 'none';
  };
  const draftParts = ribbonParts('stack-arrow-draft');
  const draftPath = draftParts.g;
  draftPath.style.display = 'none';
  mask.group.append(draftPath);

  const realCardEl = (target) => (realCard ? realCard(target) : document.querySelector(`#battlefield .card[data-uid="${CSS.escape(target.card)}"]`));
  const floated = (itemId) => anchor?.(itemId) ?? null; // (the floating stack's element for an item)
  const drawing = () => floatShowing(); // (arrows are drawn while the stack floats over the table)
  // An item's box for an arrow: what shows of its floating card (its strip behind a newer one, or the bar when it waits past the tenth or the pile is folded: src/stack-float.js anchorOf)
  function edgeOf(itemId) {
    const r = floated(itemId)?.getBoundingClientRect();
    return r && visible(r) ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height } : null;
  }
  function pathFor(arrow) {
    const source = edgeOf(arrow.from);
    if (!source) return null;
    if (arrow.to.item !== undefined) {
      const rect = edgeOf(arrow.to.item);
      if (!rect) return null;
      return arrowPath(source, { kind: 'item', rect });
    }
    const rect = realCardEl(arrow.to)?.getBoundingClientRect();
    if (!rect || !visible(rect)) return null;
    return arrowPath(source, { kind: 'card', rect });
  }
  function frame(now = performance.now()) {
    frameId = 0;
    if (!drawing()) return;
    const phase = still.matches ? 0 : (now / 1000) * 38;
    covers = mask.update(now, []);
    for (const arrow of stack.arrows) {
      const parts = groups.get(arrow.id);
      if (!parts) continue;
      const path = pathFor(arrow);
      parts.g.classList.toggle('arrow-gone', !path); // (fades out and in, rather than popping)
      if (path) drawRibbon(parts, path, phase);
    }
    if (draft) {
      const edge = edgeOf(draft.from);
      const path = edge ? arrowPath(edge, { kind: 'point', x: draft.x, y: draft.y }) : null;
      draftPath.style.display = path ? '' : 'none';
      if (path) drawRibbon(draftParts, path, phase);
    } else draftPath.style.display = 'none';
    if (stack.arrows.length > 0 || draft) frameId = requestAnimationFrame(frame);
  }
  const scheduleFrame = () => { if (!frameId && drawing()) frameId = requestAnimationFrame(frame); };
  function syncArrows() {
    const wanted = new Set(stack.arrows.map((arrow) => arrow.id));
    for (const [arrowId, parts] of groups) if (!wanted.has(arrowId)) { parts.g.remove(); groups.delete(arrowId); }
    for (const arrow of stack.arrows) {
      if (groups.has(arrow.id)) continue;
      const parts = ribbonParts('stack-arrow');
      const { g } = parts;
      g.dataset.id = arrow.id;
      const hit = svgEl('path', { class: 'stack-arrow-hit', fill: 'none' });
      hit.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        openCardMenu({ title: 'Arrow', items: [{ id: 'remove', label: 'Remove' }], x: event.clientX, y: event.clientY, returnFocus: document.getElementById('battlefield'), onPick: () => act((s) => removeArrow(s, arrow.id), 'Arrow removed.') });
      });
      g.append(hit);
      mask.group.insertBefore(g, draftPath);
      groups.set(arrow.id, { ...parts, hit });
    }
    scheduleFrame();
  }

  // What an arrow being drawn would point at under the pointer: another card of the floating stack, or a real card on the battlefield (never the card it starts from).
  function targetAt(x, y, fromId) {
    const element = document.elementFromPoint(x, y);
    if (!element) return null;
    const floatCard = element.closest('.stack-float .sf-card[data-kind="card"]:not(.leaving)'); // (a card of the floating stack)
    if (floatCard) return floatCard.dataset.id === fromId ? null : { target: { item: floatCard.dataset.id }, element: floatCard, name: floatCard.dataset.name || 'a card' };
    const real = element.closest(realCardSelector);
    if (real) return { target: targetOf ? targetOf(real) : { card: real.dataset.uid }, element: real, name: nameOfCard(real) };
    return null;
  }
  const markTarget = (element) => { if (hoverTarget === element) return; hoverTarget?.classList.remove('stack-target'); hoverTarget = element; hoverTarget?.classList.add('stack-target'); };
  function endDraft() {
    markTarget(null);
    const ended = draft;
    if (ended) floated(ended.from)?.classList.remove('stack-arrow-source');
    draft = null;
    document.body.classList.remove('stack-aiming');
    ended?.onEnd?.(); // (whoever started the arrow stops listening for its end)
  }
  // Starts drawing an arrow from a card of the stack. The pointer moves it; the caller ends it with finish(event) (an arrow when the pointer is on a card, nothing otherwise) or cancel(); Escape and a right
  // click cancel it too. Returns { finish, cancel }, or null when there is no such card.
  function startArrow(fromId, x, y, onEnd = null) {
    endDraft();
    const source = floated(fromId); // (its floating card)
    if (!source) return null;
    const box = source.getBoundingClientRect();
    const mine = { from: fromId, x: x ?? box.right, y: y ?? (box.top + box.bottom) / 2, onEnd };
    draft = mine;
    source.classList.add('stack-arrow-source');
    document.body.classList.add('stack-aiming');
    scheduleFrame();
    const sourceName = stack.items.find((item) => item.id === fromId)?.card?.n ?? (source.dataset.name || 'a card');
    const move = (event) => { if (draft !== mine) return; draft.x = event.clientX; draft.y = event.clientY; markTarget(targetAt(event.clientX, event.clientY, fromId)?.element ?? null); scheduleFrame(); };
    const stop = () => { document.removeEventListener('pointermove', move, true); document.removeEventListener('keydown', key, true); document.removeEventListener('contextmenu', cancel, true); };
    const finish = (event) => {
      if (draft !== mine) return false; // (it was cancelled already: Escape, a right click, or the floating stack went)
      const hit = targetAt(event.clientX, event.clientY, fromId);
      stop(); endDraft();
      if (!hit) { say('No target.'); return false; }
      try { const made = addArrow(stack, fromId, hit.target); say(`Arrow: ${sourceName} to ${hit.name}.`); set(made.stack); } catch (error) { say(error.message, true); }
      return true;
    };
    const cancel = () => { if (draft !== mine) return; stop(); endDraft(); };
    const key = (event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancel(); say('Cancelled.'); } };
    document.addEventListener('pointermove', move, true);
    document.addEventListener('keydown', key, true);
    document.addEventListener('contextmenu', cancel, true);
    return { finish, cancel };
  }

  // The menu line "Point an arrow at...": the arrow follows the pointer from the card, and the next click on a card ends it (a click anywhere else, Escape or a right click draws nothing). That click
  // belongs to the arrow: the page does not also select or drag the card it landed on.
  function aimByClick(fromId) {
    let aim = null;
    const down = (event) => {
      if (event.button !== 0) return;
      event.preventDefault(); event.stopPropagation();
      // the click that ends this press is the arrow's too: it is swallowed once (or dropped when another press comes first, or after a moment), so the next click on anything works
      const drop = () => { document.removeEventListener('click', swallow, true); document.removeEventListener('pointerdown', drop, true); };
      const swallow = (click) => { click.preventDefault(); click.stopImmediatePropagation(); drop(); };
      document.addEventListener('click', swallow, true);
      document.addEventListener('pointerdown', drop, true);
      setTimeout(drop, 400);
      aim.finish(event);
    };
    aim = startArrow(fromId, null, null, () => document.removeEventListener('pointerdown', down, true));
    if (!aim) return;
    say('Click a target. Esc cancels.');
    document.addEventListener('pointerdown', down, true);
  }

  // A change to the stack: the new stack, and an optional message.
  const act = (run, message = '') => { try { const next = run(stack); if (message) say(message); set(next); } catch (error) { say(error.message, true); draw(); } };
  const indexOf = (itemId) => stack.items.findIndex((entry) => entry.id === itemId);

  function draw() {
    live.textContent = summary(stack);
    syncArrows();
    onDrawn?.(stack);
  }
  // the floating stack came or went: the arrows follow it
  function refresh() { layer.style.display = drawing() ? '' : 'none'; if (drawing()) scheduleFrame(); else if (draft) endDraft(); }
  refresh();
  draw();

  return {
    // Puts a copy of the card on top of the stack (the floating stack shows it).
    add(card) {
      try { const next = addCard(stack, card); say(`Stacked ${card.n}.`); set(next); return true; } catch (error) { say(error.message, true); return false; }
    },
    // A stack that came from the database (another player changed it, or it is what this page stored coming back): shown as it is, keeping this page's own Undo. A note being
    // written in the floating stack is not interrupted (src/stack-float.js keeps it while it is edited).
    replace(next) {
      if (!next) return;
      stack = { ...next, past: stack.past };
      draw();
    },
    current: () => stack,
    // New items are numbered from at least n (the page passes the number above every stored priority answer, shared/priority.mjs nextAboveAnswers). Nothing is drawn or stored.
    bumpNext(n) { if (Number.isInteger(n) && n > stack.next) stack = { ...stack, next: n }; },
    summary: () => summary(stack),
    cardCount: () => cardCount(stack),
    // What the floating stack does with the stack (src/stack-float.js).
    controls: {
      current: () => stack,
      resolve: resolveNow,
      undo: undoNow,
      canUndo: () => canUndo(stack),
      clear: clearNow,
      move: (itemId, toIndex) => act((s) => moveItem(s, itemId, toIndex)),
      remove(itemId) { const item = stack.items.find((entry) => entry.id === itemId); if (item) act((s) => removeItem(s, itemId), item.kind === 'card' ? `Removed ${item.card.n}.` : 'Removed note.'); },
      // A note at a place in the list (0 is in front). With words it is kept at once; an empty one is kept only on this page until it has words. Returns its id.
      addNote(index, text = '') {
        try {
          const made = addText(stack, index, text);
          if (cleanText(text)) set(made.stack); else { stack = made.stack; draw(); }
          return made.id;
        } catch (error) { say(error.message, true); return null; }
      },
      // Left empty, the note goes. False when it is not on the stack any more (another player's change took it away while it was written).
      setNote(itemId, text) {
        const item = stack.items[indexOf(itemId)];
        if (!item) return false;
        if (!cleanText(text)) act((s) => removeItem(s, itemId)); else if (cleanText(text) !== item.text) act((s) => setText(s, itemId, text)); // (the same words are not a change: nothing is stored)
        return true;
      },
      aim: (itemId, x, y) => startArrow(itemId, x, y),
      aimByClick: (itemId) => aimByClick(itemId),
      hasArrows: (itemId) => arrowsOf(stack, itemId).length > 0,
      removeArrows: (itemId) => act((s) => removeArrowsOf(s, itemId), 'Arrows removed.'),
      refresh,
    },
  };
}
