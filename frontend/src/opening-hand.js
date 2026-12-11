// The opening-hand screen (Kevin, 2026-12-01): at the start of a game your hand is shown large over the dimmed table, with
// View battlefield, Mulligan (M) and Keep hand (Enter). After a mulligan that owes cards, you click the cards that go to the bottom
// and Keep hand stays off until exactly that many are picked. The rules are in shared/mulligans.mjs; the page does the mulligan and the keep.
// The cards (redone the same day): they come out of your library one at a time, turn face up, and settle on the hand's own arc
// (shared/hand-layout.mjs). Every card has a place and a position, and the position closes on the place by the same share each frame,
// as the hand does (src/hand-view.js). A mulligan sends them back into the library first; on Keep the picked ones go to the library and
// the rest down into the hand. Under prefers-reduced-motion everything is where it belongs at once.
import { imageUrl, cardBackUrl } from '../../shared/card-image.mjs';
import { bottomOwed, canMulligan, mulliganLabel } from '../../shared/mulligans.mjs';
import { handLayout } from '../../shared/hand-layout.mjs';
import { handStats } from '../../shared/hand-stats.mjs';
import { manaNode } from './mana-pips.js';

const ORIGIN_Y = 1.4; // the 140% of .opening-card's transform-origin
const CARD_RATIO = 0.716; // a card's width over its height (as in size())
const SPRING = 110; // how hard a card is pulled to its place (2026-12-02: a little under-damped, like the reference game's cards, so it settles with a small overshoot in about 0.6 s)
const DRAW_GAP = 190; // ms between two cards leaving the library
const FLIP_AFTER = 160; // ms after a card leaves the library before it turns face up
// When a turning card's face starts to show: .opening-inner turns in 0.38 s on cubic-bezier(0.3, 0.7, 0.3, 1) (styles/overlays.css), which passes the halfway angle
// (edge on) at about 20% of the time, 78 ms (log entry 515). Change it with that transition.
const FACE_SHOWS_MS = 95; // (78 ms, and about a frame for the turn to start after the class is set: measured best of 80, 95 and 110)
const TRAVEL = 700; // ms a card takes to get where it goes (near enough; it keeps easing after)
const MIN_STEP = 1.08; // of a card's width: how close the cards may come before they are made smaller (never overlapping: Kevin, 2026-12-02, the sides were cut; 8% leaves room for the turned corners)
const HOVER_LIFT = 0.06; // of a card's height
const PICK_LIFT = 0.14;
const make = (tag, className, text) => { const element = document.createElement(tag); element.className = className; if (text !== undefined) element.textContent = text; return element; };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((done) => setTimeout(done, reduced() ? 0 : ms));

// onMulligan(): the page takes one mulligan and then calls update(game). onKeep(uids): the page keeps the hand with those cards on the bottom (false: refused).
// source(): the rectangle of your library on screen (cards come out of it and go back into it). handTarget(uid): where that card sits in your hand (the hand is laid
// out underneath, only hidden): { left, top, width, height, angle } of the card unturned, or the rectangle of the hand when it is not there.
// beforeHand(): after Keep hand, before the cards go down into the hand (the page moves the view back). onClosed(): once they are there.
export function mountOpeningHand({ identity = () => '', inspect = null, onMulligan, onKeep, source = () => null, handTarget = () => null, beforeHand = async () => {}, onClosed = () => {} }) {
  const root = document.createElement('div');
  root.className = 'opening';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'opening-title');
  root.innerHTML = `
    <h2 class="opening-title" id="opening-title"></h2>
    <p class="opening-sub"></p>
    <p class="opening-stats" aria-live="polite"></p>
    <div class="opening-fan" role="group" aria-label="Your opening hand"></div>
    <div class="opening-actions">
      <button type="button" class="opening-view">View battlefield</button>
      <button type="button" class="opening-mulligan">Mulligan <kbd>M</kbd></button>
      <button type="button" class="opening-keep">Keep hand <kbd>Enter</kbd></button>
    </div>`;
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'opening-back';
  back.hidden = true;
  back.textContent = 'Back to your hand';
  document.body.append(root, back);
  const $ = (selector) => root.querySelector(selector);
  const fan = $('.opening-fan');

  let state = null; // { name, kind, game, picked: [uid], busy }
  const cards = new Map(); // uid -> { node, card, x, y, a, s, tx, ty, ta, ts, out: true while still in the library, leaving, hover }
  const owed = () => (state ? bottomOwed(state.kind, state.game.mulligans) : 0);

  // ---- where everything goes ----
  // The cards are as tall as the room for them, but smaller when the whole hand, side by side with a small gap, would not fit in 90% of the width.
  function size() {
    const box = fan.getBoundingClientRect();
    const n = Math.max(1, state?.game.zones.hand.length ?? 7);
    const usable = (box.width || window.innerWidth) * 0.9;
    const cardH = Math.min(box.height || window.innerHeight * 0.44, usable / ((1 + MIN_STEP * (n - 1)) * 0.716));
    return { box, usable, cardH, cardW: cardH * 0.716 };
  }
  // A card in or at the given rectangle (the library, the hand): centred on it, as tall as it (at most a card).
  function at(rect, cardW, cardH, scale = null) {
    if (!rect || !rect.width) return { x: window.innerWidth / 2 - cardW / 2, y: window.innerHeight + cardH, a: 0, s: 0.4 };
    const s = scale ?? Math.max(0.12, Math.min(1, rect.height / cardH));
    // a card turns and shrinks about a point under it (transform-origin 50% 140%, for the fan), so a shrunk card is drawn higher than its box: put the box
    // so the card it draws is centred on the pile (Kevin, 2026-12-02: the cards landed below and beside the library)
    return { x: rect.left + rect.width / 2 - cardW / 2, y: rect.top + rect.height / 2 - ORIGIN_Y * cardH + (ORIGIN_Y - 0.5) * cardH * s, a: 0, s };
  }
  function layout() {
    if (!state || root.hidden) return; // (while the battlefield is being looked at the room for the cards has no size: they stay where they are)
    const { box, usable, cardH, cardW } = size();
    const hand = state.game.zones.hand.filter((card) => cards.has(card.uid) && !cards.get(card.uid).leaving);
    const placed = hand.filter((card) => !cards.get(card.uid).out);
    // The hand's arc (its turns and drops), but spread so every card shows whole while there is room: you are reading them to decide
    const n = placed.length;
    const slots = handLayout({ count: n, width: box.width, cardWidth: cardW, cardHeight: cardH }).slots;
    const step = n > 1 ? Math.min(cardW * MIN_STEP, (usable - cardW) / (n - 1)) : 0;
    const startX = (box.width - (cardW + step * (n - 1))) / 2;
    placed.forEach((card, k) => {
      const entry = cards.get(card.uid);
      const lift = state.picked.includes(card.uid) ? PICK_LIFT : entry.hover ? HOVER_LIFT : 0;
      Object.assign(entry, { tx: box.left + startX + k * step, ty: box.top + slots[k].y - lift * cardH, ta: slots[k].angle, ts: 1 });
      // a card still face down (coming up from the library, or going back into it) passes UNDER the cards that show their faces (Kevin, 2026-12-10, log entry 514:
      // "if its being drawn from beneath me, it shouldn't be above already"); once it turns face up it takes its place in the row
      entry.node.style.zIndex = String(k + 1 + (entry.revealed ? 100 : 0)); // (revealed: its face shows, past the middle of its turn, not just begun: log entry 515)
    });
    for (const entry of cards.values()) entry.th = cardH; // (the size the cards are drawn at glides too: Kevin, 2026-12-07, the Houston mulligan's three new cards made the seven on screen jump smaller in one frame)
    if (reduced()) for (const entry of cards.values()) Object.assign(entry, { x: entry.tx, y: entry.ty, a: entry.ta, s: entry.ts, h: entry.th });
    for (const entry of cards.values()) paint(entry);
    kick();
  }
  // Each card keeps the size it was made at (base); the size it is drawn at (h, a card's height in pixels) is one more value pulled to its place, so a change of size is a glide.
  // x, y and s are worked out for a card of height h; the node is moved and scaled so that it draws exactly that card (it turns about 50% 140% of its own box).
  // In flight (Kevin, 2026-12-10, log entry 515: "the animation seems weaker than your reworked one", the draw of entry 513): over each card's flight it rises and comes
  // down once (a little larger, with a deeper, softer shadow: --up on the card) and leans toward where it is going, on one smooth curve of the time since it left
  // (launch). Log entry 516: they were read from the spring's speed and distance, which swing as it settles, and the cards shook ("the cards are so shaky").
  const launch = (entry) => { entry.flight = { begin: performance.now(), dir: Math.sign((entry.tx ?? entry.x) - entry.x) }; };
  const paint = (entry) => {
    const k = entry.h / entry.baseH;
    const x = entry.x + (entry.h - entry.baseH) * CARD_RATIO / 2;
    const y = entry.y + ORIGIN_Y * (entry.h - entry.baseH);
    const p = entry.flight && !reduced() ? Math.min(1, (performance.now() - entry.flight.begin) / TRAVEL) : 1;
    if (p >= 1) entry.flight = null;
    const up = Math.sin(Math.PI * p);
    const lean = (entry.flight?.dir ?? 0) * 7 * up;
    entry.node.style.transform = `translate(${x}px, ${y}px) rotate(${entry.a + lean}deg) scale(${entry.s * k * (1 + 0.07 * up)})`;
    entry.node.style.setProperty('--up', up.toFixed(3));
  };

  // ---- the motion: every card is pulled to its place by a critically damped spring (smooth to start, no overshoot), worked out in small steps so the frame rate does not matter ----
  let frame = 0;
  let last = 0;
  const DAMP = 1.5 * Math.sqrt(SPRING); // (2 would be no overshoot at all; 1.5 gives about 3%. Log entry 515 tried 1.3, about 6%: with it the cards wobbled as they landed, entry 516)
  function tick(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    let moving = false;
    for (const entry of cards.values()) {
      entry.v ??= { x: 0, y: 0, a: 0, s: 0, h: 0 };
      for (const [p, rest] of [['x', 0.3], ['y', 0.3], ['a', 0.05], ['s', 0.002], ['h', 0.3]]) {
        const target = entry[`t${p}`];
        for (let left = dt; left > 0; left -= 1 / 240) {
          const h = Math.min(left, 1 / 240);
          entry.v[p] += (SPRING * (target - entry[p]) - DAMP * entry.v[p]) * h;
          entry[p] += entry.v[p] * h;
        }
        if (Math.abs(target - entry[p]) <= rest && Math.abs(entry.v[p]) <= rest * 4) { entry[p] = target; entry.v[p] = 0; } else moving = true;
      }
      paint(entry);
    }
    frame = moving || [...cards.values()].some((entry) => entry.flight) ? requestAnimationFrame(tick) : 0; // (a card still in flight keeps the frames going, so its lean comes back to 0)
  }
  function kick() {
    if (frame || reduced() || typeof requestAnimationFrame !== 'function') return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  // ---- cards ----
  function makeCard(card) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = 'opening-card';
    node.dataset.uid = card.uid;
    node.setAttribute('aria-label', card.n);
    const inner = document.createElement('span');
    inner.className = 'opening-inner';
    const front = document.createElement('span');
    front.className = 'opening-front';
    const img = document.createElement('img');
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    img.src = imageUrl(card.p ?? card.i, 'large');
    img.addEventListener('error', () => { img.remove(); node.classList.add('no-picture'); }, { once: true });
    const name = document.createElement('span');
    name.className = 'opening-name';
    name.textContent = card.n;
    const mark = document.createElement('span');
    mark.className = 'opening-mark';
    front.append(img, name, mark);
    const backFace = document.createElement('span');
    backFace.className = 'opening-cardback';
    const backImg = document.createElement('img');
    backImg.alt = '';
    backImg.draggable = false;
    backImg.src = cardBackUrl('normal');
    backFace.append(backImg);
    inner.append(front, backFace);
    node.append(inner);
    node.addEventListener('contextmenu', (event) => { if (!inspect) return; event.preventDefault(); inspect(card); }); // (a right click shows the card's details, 2026-12-02)
    node.addEventListener('click', () => {
      if (!state || state.busy || owed() === 0) return;
      const where = state.picked.indexOf(card.uid);
      if (where >= 0) state.picked.splice(where, 1);
      else if (state.picked.length < owed()) state.picked.push(card.uid);
      draw();
    });
    node.addEventListener('pointerenter', () => { const entry = cards.get(card.uid); if (entry) { entry.hover = true; layout(); } });
    node.addEventListener('pointerleave', () => { const entry = cards.get(card.uid); if (entry) { entry.hover = false; layout(); } });
    fan.append(node);
    return node;
  }
  // Cards come out of the library one at a time, face down, and turn face up on the way.
  async function drawIn(hand) {
    if (!hand.length) return;
    const { cardH, cardW } = size();
    const start = at(source(), cardW, cardH);
    for (const card of hand) {
      const node = makeCard(card);
      node.style.width = `${cardW}px`; node.style.height = `${cardH}px`;
      cards.set(card.uid, { node, card, ...start, tx: start.x, ty: start.y, ta: start.a, ts: start.s, h: cardH, th: cardH, baseH: cardH, out: true, leaving: false, hover: false });
      paint(cards.get(card.uid));
    }
    draw();
    for (const card of hand) {
      const entry = cards.get(card.uid);
      if (!entry || !state) return;
      entry.out = false;
      layout();
      launch(entry);
      // it turns over, and only once its face shows does it go above the cards before it (layout); it was raised as the turn began, back still showing (log entry 515)
      const flip = () => { entry.node.classList.add('face-up'); setTimeout(() => { if (!entry.leaving) { entry.revealed = true; layout(); } }, reduced() ? 0 : FACE_SHOWS_MS); };
      if (reduced()) flip(); else setTimeout(flip, FLIP_AFTER);
      await wait(DRAW_GAP);
    }
    await wait(TRAVEL - DRAW_GAP);
  }
  // Cards go to a rectangle (the library face down, or the hand) and are taken away when they get there.
  async function sendAway(uids, rect, { faceDown = true, scale = null } = {}) {
    if (!uids.length) return;
    const { cardH, cardW } = size();
    const end = at(rect, cardW, cardH, scale);
    for (const uid of uids) {
      const entry = cards.get(uid);
      if (!entry) continue;
      entry.leaving = true;
      if (faceDown) { entry.node.classList.remove('face-up'); entry.revealed = false; entry.node.style.zIndex = String(Number(entry.node.style.zIndex || 0) % 100); } // (face down again: under any card that still shows)
      Object.assign(entry, { tx: end.x, ty: end.y, ta: 0, ts: end.s });
      launch(entry);
      entry.node.classList.add('leaving');
    }
    layout();
    await wait(TRAVEL);
    for (const uid of uids) { cards.get(uid)?.node.remove(); cards.delete(uid); }
    layout();
  }
  // Kept: each card goes to its own place in the hand, at the hand's size and turn, so the hand shows exactly where they land (Kevin, 2026-12-02: they shrank into
  // one point and then the hand popped up).
  async function sendToHand(uids) {
    if (!uids.length) return;
    const { cardH, cardW } = size();
    for (const uid of uids) {
      const entry = cards.get(uid);
      if (!entry) continue;
      const spot = handTarget(uid);
      const end = at(spot, cardW, cardH, spot?.angle !== undefined && spot.height ? spot.height / cardH : 0.35);
      entry.leaving = true;
      Object.assign(entry, { tx: end.x, ty: end.y, ta: spot?.angle ?? 0, ts: end.s });
      launch(entry);
      entry.node.classList.add('leaving', 'to-hand');
    }
    layout();
    await wait(TRAVEL);
    for (const uid of uids) { cards.get(uid)?.node.remove(); cards.delete(uid); }
  }
  // Brings the cards on screen in line with the hand: cards no longer in it go back to the library, new ones are drawn.
  async function follow() {
    if (!state) return;
    const hand = state.game.zones.hand;
    const gone = [...cards.keys()].filter((uid) => !cards.get(uid).leaving && !hand.some((card) => card.uid === uid));
    const fresh = hand.filter((card) => !cards.has(card.uid));
    if (gone.length) await sendAway(gone, source());
    if (fresh.length) await drawIn(fresh);
    layout();
  }

  // ---- the words and buttons ----
  function draw() {
    if (!state) return;
    const need = state.kept ? 0 : owed(); // (once kept, the title stops asking while the cards go)
    $('.opening-title').textContent = state.kept ? 'Hand kept' : need ? `Select ${state.picked.length} / ${need} ${need === 1 ? 'card' : 'cards'} to put on the bottom` : 'Mulligan?';
    const taken = state.game.mulligans;
    $('.opening-sub').textContent = `${mulliganLabel(state.kind)} mulligan${taken ? ` · ${plural(taken, 'mulligan', 'mulligans')} taken` : ''}`;
    // the hand's numbers (2026-12-02): lands, the average mana value of the rest, and the colors their costs ask for, as mana symbols
    const stats = handStats(state.game.zones.hand);
    const line = $('.opening-stats');
    // (a panel of big numbers with small labels, 2026-12-02: lands in red when there are fewer than 2 or more than 5; every color of the commanders is shown and only those
    // the hand's costs ask for are lit)
    const stat = (value, label, warn = false) => { const box = make('span', `opening-stat${warn ? ' warn' : ''}`); box.append(make('strong', 'opening-stat-value', String(value)), make('span', 'opening-stat-label', label)); return box; };
    line.replaceChildren(stat(stats.lands, stats.lands === 1 ? 'Land' : 'Lands', stats.lands < 2 || stats.lands > 5), stat(stats.early, 'Plays by T3'), stat(stats.average, 'Avg MV'));
    const shown = [...new Set([...String(identity() ?? '').toUpperCase(), ...stats.colors])].filter((c) => 'WUBRG'.includes(c)).sort((a, b) => 'WUBRG'.indexOf(a) - 'WUBRG'.indexOf(b));
    if (shown.length) {
      const colors = make('span', 'opening-stat opening-colors');
      const row = make('span', 'opening-stat-value');
      for (const color of shown) { const symbol = manaNode(`{${color}}`); symbol.classList.toggle('lit', stats.colors.includes(color)); symbol.dataset.color = color; row.append(symbol); }
      colors.append(row, make('span', 'opening-stat-label', 'Colors'));
      colors.setAttribute('aria-label', `Colors in hand: ${stats.colors.join(', ') || 'none'}`);
      line.append(colors);
    }
    $('.opening-mulligan').disabled = state.busy || !canMulligan(state.game, state.kind);
    $('.opening-keep').disabled = state.busy || state.picked.length !== need;
    for (const [uid, entry] of cards) {
      const where = state.picked.indexOf(uid);
      entry.node.classList.toggle('picked', where >= 0);
      entry.node.setAttribute('aria-pressed', String(where >= 0));
      entry.node.querySelector('.opening-mark').textContent = where < 0 ? '' : state.kind === 'drawthree' ? 'Bottom' : `Bottom ${where + 1}`; // (Houston's go in a random order: no number)
      entry.node.disabled = need === 0 || state.busy;
    }
    layout();
  }

  function setPeek(on) {
    root.hidden = on;
    back.hidden = !on;
    if (!on) { layout(); $('.opening-keep').focus({ preventScroll: true }); }
  }
  async function busyWhile(job) {
    state.busy = true;
    draw();
    try { await job(); } finally { if (state) { state.busy = false; draw(); } }
  }

  $('.opening-view').addEventListener('click', () => setPeek(true));
  back.addEventListener('click', () => setPeek(false));
  $('.opening-mulligan').addEventListener('click', () => {
    if (!state || state.busy || !canMulligan(state.game, state.kind)) return;
    state.picked = [];
    busyWhile(async () => {
      // A new hand: the cards go back into the library first (Houston keeps them: only its 3 new ones come out)
      if (state.kind !== 'drawthree') await sendAway([...cards.keys()], source());
      await onMulligan();
      await follow();
    });
  });
  $('.opening-keep').addEventListener('click', () => {
    if (!state || state.busy || state.picked.length !== owed()) return;
    const picked = [...state.picked];
    busyWhile(async () => {
      if (onKeep(picked) === false) return;
      state.kept = true;
      root.classList.add('closing'); // (the words, the buttons and the dimming fade away while the cards go)
      await sendAway(picked.filter((uid) => cards.has(uid)), source()); // to the bottom of the library
      await beforeHand();
      await sendToHand([...cards.keys()]); // and the rest down into the hand, each to its own place there
      close();
      onClosed();
    });
  });
  // M and Enter while the screen is up; every other game key waits until the hand is kept (Tab and Escape still work)
  window.addEventListener('keydown', (event) => {
    if (!state || document.querySelector('.details-overlay')) return; // (a card's details window open over it takes the keys)
    if (!back.hidden) { if (event.key === 'Escape' || event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); setPeek(false); } return; }
    if (event.key === 'Tab' || event.key === 'Escape' || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]')) return;
    event.stopPropagation();
    if (event.key === 'm' || event.key === 'M') { event.preventDefault(); $('.opening-mulligan').click(); }
    else if (event.key === 'Enter' && !(event.target instanceof Element && event.target.closest('.opening-card, .opening-view'))) { event.preventDefault(); $('.opening-keep').click(); }
  }, true);
  window.addEventListener('resize', () => { if (state) layout(); });

  function open({ name, kind, game }) {
    if (window.__overloadedNoOpening) { document.body.classList.remove('opening-on'); return false; } // (the browser checks, whose clicks it would block: scripts/lib/browser.mjs)
    for (const entry of cards.values()) entry.node.remove();
    cards.clear();
    state = { name, kind, game, picked: [], busy: false };
    document.body.classList.add('opening-on'); // (the hand underneath stays hidden until the hand is kept)
    root.classList.toggle('still', reduced());
    root.classList.remove('closing');
    setPeek(false);
    draw();
    busyWhile(() => drawIn(game.zones.hand));
    return true;
  }
  // Hides the hand before the screen opens (while the table glides in): open() or close() shows it again.
  const hold = () => { if (!window.__overloadedNoOpening) document.body.classList.add('opening-on'); };
  // A new game state while the screen is up (after a mulligan, or a save coming back): picks of cards no longer in the hand are dropped.
  function update(game) {
    if (!state || !game) return;
    state.game = game;
    state.picked = state.picked.filter((uid) => game.zones.hand.some((card) => card.uid === uid)).slice(0, owed());
    draw();
  }
  function close() {
    state = null;
    root.hidden = true;
    back.hidden = true;
    for (const entry of cards.values()) entry.node.remove();
    cards.clear();
    document.body.classList.remove('opening-on');
  }
  return { open, hold, update, close, isOpen: () => state !== null };
}
