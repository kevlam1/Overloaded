// The tutorial page (/tutorial and /tutorial/<lesson-id>; docs/tutorial-plan.md, log entries 532 to 534). The picker lists every lesson by
// group; a lesson opens on the multiplayer table's Shared view (the same elements and classes as frontend/pages/table/index.html, drawn by
// src/styles/game-shell.css): you and a practice opponent on one plane, each with a home, a pile column and a life pill, your hand in the
// real fan (src/hand-view.js), and the rail on the right (src/tool-dock.js) with Players, the coach, the stack and your buttons. The table is
// sized for a lesson and the camera stays put, showing all of it. Mana written {G} in any lesson text is drawn as the mana symbol.
// Every click becomes an action ({ kind: 'tap', ref }) that goes through the runner's gate (shared/tutorial/runner.mjs allowed), so a guided
// lesson refuses everything but its next step and says why. Progress is kept in the browser under overloaded.tutorialDone.
import { LESSONS, CATEGORIES, lessonById, lessonsIn } from '../../../shared/tutorial/lessons/index.mjs';
import { start, act, allowed, expected, progress, locate, statsNow, STEP_WORDS, battlefield } from '../../../shared/tutorial/runner.mjs';
import { choicesFor, assignNeeds, twinNumber } from '../../../shared/tutorial/choices.mjs';
import { isCreature, isLand, has } from '../../../shared/tutorial/combat.mjs';
import { DONE_KEY, readDone, writeDone, markDone } from '../../../shared/tutorial/progress.mjs';
import { lessonFromPath, lessonPath } from '../../../shared/tutorial/route.mjs';
import { imageUrl } from '../../../shared/card-image.mjs';
import { CARD_COLS, CARD_ROWS } from '../../../shared/board-grid.mjs';
import { PHASES } from '../../../shared/phase.mjs';
import { makeCardNodes } from '../../src/card-nodes.js';
import { openCardMenu, closeCardMenu } from '../../src/card-menu.js';
import { makeSafeStore } from '../../src/safe-store.js';
import { mountCardHover } from '../../src/card-hover.js';
import { mountHand } from '../../src/hand-view.js';
import { manaNode } from '../../src/mana-pips.js';
import { mountPileStack } from '../../src/pile-stack.js';
import { mountPhaseStrip } from '../../src/phase-strip.js';
import { mountPlayersPanel } from '../../src/players-panel.js';
import { createToolDocks } from '../../src/tool-dock.js';
import { mountBoardDrag } from '../../src/board-drag.js';
import { tableUse, PILES } from '../../../shared/tutorial/table-use.mjs';
import '../../src/tooltip.js';

const $ = (id) => document.getElementById(id);
const make = (tag, className, text) => { const element = document.createElement(tag); if (className) element.className = className; if (text !== undefined) element.textContent = text; return element; };
const store = makeSafeStore();
const ids = LESSONS.map((lesson) => lesson.id);
let done = readDone(store.get(DONE_KEY), ids);
const KIND_WORDS = { locked: 'Guided', drill: 'Drill', quiz: 'Quiz' };
const KIND_TIPS = { locked: 'Follow the highlight', drill: 'Your way: reach the goal', quiz: 'Pick an answer' };

// ---- text with mana symbols: "Tap for {G}" shows the green mana symbol ----
const SYMBOL = /(\{[^{}]{1,4}\})/;
function rich(text) {
  const out = document.createDocumentFragment();
  for (const part of String(text ?? '').split(SYMBOL)) {
    if (!part) continue;
    if (SYMBOL.test(part) && part.length <= 6) { const node = manaNode(part); node.classList.add('tut-inline-mana'); out.append(node); } else out.append(document.createTextNode(part));
  }
  return out;
}
const setRich = (element, text) => element.replaceChildren(rich(text));

// The card a lesson is about (for its picture in the picker): the first non-land card you hold, then on your battlefield, then theirs.
function keyCard(lesson) {
  try {
    const state = start(lesson);
    const pools = [state.you.hand, state.you.command, state.you.battlefield, state.opp.battlefield, state.you.library];
    for (const pool of pools) { const card = pool.find((c) => !isLand(c)); if (card) return card; }
    return pools.flat()[0] ?? null;
  } catch { return null; }
}

// ---- the picker ----
function firstOpen() { return ids.find((id) => !done.includes(id)) ?? ids[0]; }
function renderHero() {
  const cards = $('hero-cards');
  if (cards.childElementCount) return;
  for (const name of ['Colossal Dreadmaw', 'Basilisk Collar', 'Shock']) {
    const id = LESSONS[0].cards[name]?.i;
    if (!id) continue;
    const image = make('img', 'tut-hero-card');
    image.src = imageUrl(id, 'normal'); image.alt = ''; image.width = 244; image.height = 340; image.loading = 'lazy';
    cards.append(image);
  }
}
function renderPicker() {
  renderHero();
  const next = firstOpen();
  const go1 = $('continue');
  go1.href = lessonPath(next);
  go1.dataset.lesson = next;
  go1.textContent = done.length === 0 ? 'Start the first lesson' : done.length >= ids.length ? 'Play them again' : `Continue: ${lessonById(next).title}`;
  $('picker-count').textContent = `${done.length} of ${LESSONS.length} done`;
  $('picker-meter').style.width = `${Math.round((done.length / LESSONS.length) * 100)}%`;
  const box = $('categories');
  box.replaceChildren();
  CATEGORIES.forEach((category) => {
    const lessons = lessonsIn(category.id);
    if (!lessons.length) return; // (a group with no lessons yet is hidden)
    const finished = lessons.filter((lesson) => done.includes(lesson.id)).length;
    const group = make('section', 'tut-category');
    group.dataset.category = category.id;
    const head = make('div', 'tut-category-head');
    const words = make('div');
    words.append(make('h2', '', category.title), make('p', 'tut-category-blurb', category.blurb));
    head.append(words, make('span', `tut-category-count${finished === lessons.length ? ' all' : ''}`, `${finished}/${lessons.length}`));
    const meter = make('div', 'tut-meter small');
    const fill = make('span');
    fill.style.width = `${Math.round((finished / lessons.length) * 100)}%`;
    meter.append(fill);
    meter.setAttribute('aria-hidden', 'true');
    group.append(head, meter);
    const list = make('ol', 'tut-lesson-list');
    for (const lesson of lessons) {
      const isDone = done.includes(lesson.id);
      const item = make('li');
      const link = make('a', `tut-lesson-link${isDone ? ' done' : ''}${lesson.id === next ? ' next' : ''}`);
      link.href = lessonPath(lesson.id);
      link.dataset.lesson = lesson.id;
      const thumb = make('span', 'tut-thumb');
      const card = keyCard(lesson);
      if (card?.i) { const image = make('img'); image.src = imageUrl(card.i, 'art_crop'); image.alt = ''; image.loading = 'lazy'; image.width = 64; image.height = 47; thumb.append(image); }
      if (isDone) { const mark = make('span', 'tut-done-mark', '✓'); mark.setAttribute('aria-hidden', 'true'); thumb.append(mark); }
      const text = make('span', 'tut-lesson-words');
      const title = make('span', 'tut-lesson-title', lesson.title);
      const teaches = make('span', 'tut-lesson-teaches');
      setRich(teaches, lesson.teaches);
      text.append(title, teaches);
      const meta = make('span', 'tut-lesson-meta');
      meta.append(make('span', `tut-kind tut-kind-${lesson.kind}`, KIND_WORDS[lesson.kind]));
      const level = make('span', 'tut-level');
      for (let i = 1; i <= 3; i++) level.append(make('span', i <= lesson.level ? 'on' : ''));
      level.setAttribute('aria-label', `Level ${lesson.level} of 3`);
      level.title = `Level ${lesson.level} of 3`;
      meta.append(level);
      link.append(thumb, text, meta);
      link.setAttribute('aria-label', `${lesson.title}: ${lesson.teaches}${isDone ? ', done' : ''}`);
      link.addEventListener('click', (event) => { if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return; event.preventDefault(); go(lesson.id); });
      item.append(link);
      list.append(item);
    }
    group.append(list);
    box.append(group);
  });
}

// ---- one lesson: the Shared view's table ----
let lesson = null;
let state = null;
let hintsShown = 0;
const SEAT = { you: '1', opp: '2' };
const COLOR = { you: 'var(--seat-1)', opp: 'var(--seat-2)' };
const NAME = { you: 'You', opp: 'Opponent' };
const CELL = 16; // px: one cell of the plane at a zoom of 1 (the table page's PLANE_CELL_PX)
const yours = makeCardNodes({ onSelect: (uid, event) => clickCard(uid, event), onMenu: (uid, at) => menuFor(uid, at) });
const theirs = makeCardNodes({ onSelect: (uid, event) => clickTheirs(uid, event) });
const stackNodes = makeCardNodes({ readOnly: true });
// How much of a hand card rests below the window. Hovering raises the hand by that share of a card plus 2.8rem (the room for the "Hand" line under it,
// src/hand-view.js), so with small cards (a short window) a half-lowered card jumped out from under the pointer and a click hit nothing. The share is the most
// that still leaves the card under a pointer 3rem below its resting top, and at most half, the table's default.
const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
const handCardHeight = () => $('hand').clientHeight - 2.8 * remPx();
const handRest = () => { const card = handCardHeight(); return card > 0 ? Math.max(0, Math.min(0.5, 1 - (5.8 * remPx()) / card)) : 0.5; };
const handView = mountHand({ container: $('hand'), restHidden: handRest, costOf: (uid) => (state ? locate(state, uid)?.card.m ?? '' : '') });
const piles = Object.fromEntries([['library', 'Library'], ['graveyard', 'Graveyard'], ['exile', 'Exile']].map(([zone, label]) => [zone, mountPileStack($(`pile-${zone}`), { zone, label })]));
const phaseStrip = mountPhaseStrip({ root: $('phase-strip'), onPick: () => {} });
const playersPanel = mountPlayersPanel({ root: $('players-panel'), store });
const toolDocks = createToolDocks({ elements: { players: $('players-panel'), history: $('coach'), stack: $('stack-window'), bar: document.querySelector('#lesson .actions-panel') }, stackWindow: { pin: () => {} }, store, key: 'overloaded.tutorialDocks' });

// What a card button shows: only the fields the card drawing reads (the tutorial's own fields, such as eo, mean other things there).
// SICK only when the creature really can't attack yet: a creature with haste (its own or given by another card) shows none, as on the table (shared/zones.mjs, entersSick; Kevin, 2026-12-11: the Raging Goblin had haste and showed SICK).
const view = (card) => ({ uid: card.uid, i: card.i, n: card.n, t: card.t, m: card.m, tapped: card.tapped === true, sick: card.sick === true && isCreature(card) && !(state && has(card, 'haste', battlefield(state))) });

function refuse(reason, element) {
  const line = $('coach-refused');
  setRich(line, reason);
  line.classList.remove('shake');
  void line.offsetWidth; // (starts the shake again)
  line.classList.add('shake');
  if (element) { element.classList.remove('tut-no'); void element.offsetWidth; element.classList.add('tut-no'); }
}

function tryAct(action, element = null) {
  closeCardMenu();
  const check = allowed(state, action, lesson);
  if (!check.ok) { refuse(check.reason, element); return false; }
  state = act(state, action, lesson);
  $('coach-refused').replaceChildren();
  if (state.done && !done.includes(lesson.id)) { done = markDone(done, lesson.id); store.set(DONE_KEY, writeDone(done)); }
  renderLesson();
  return true;
}

const sameAction = (a, b) => Boolean(a && b) && JSON.stringify(a) === JSON.stringify({ ...b, ...a }) && Object.keys(b).every((key) => JSON.stringify(a[key]) === JSON.stringify(b[key]));
const cardButton = (uid) => document.querySelector(`#lesson .card[data-uid="${CSS.escape(uid)}"]:not(.tut-stack-card)`);

function clickCard(uid, event) {
  const want = expected(state, lesson);
  const element = event?.currentTarget ?? cardButton(uid);
  const options = choicesFor(state, uid);
  if (lesson.kind === 'locked') {
    // a guided lesson: the highlighted card does its step; any other card is refused with the step's words
    const match = options.find((option) => want && sameAction(option.action, want));
    if (match) { tryAct(match.action, element); return; }
    if (want && want.ref === uid && !options.length) { tryAct(want, element); return; }
    // (a second card with the same name, such as the other Forest: the step's own words would only repeat "Tap a Forest")
    const twin = want?.ref && want.ref !== uid && locate(state, want.ref)?.card.n === locate(state, uid)?.card.n;
    refuse(twin ? 'Use the highlighted one.' : want ? lesson.steps[state.at].say : 'Lesson done.', element);
    return;
  }
  if (lesson.kind === 'quiz') { refuse('Pick an answer on the right.', element); return; }
  if (!options.length) { refuse('Nothing to do with it now.', element); return; }
  if (options.length === 1) { tryAct(options[0].action, element); return; }
  const box = element?.getBoundingClientRect();
  menuFor(uid, { x: box ? box.left + box.width / 2 : 200, y: box ? box.top + box.height / 3 : 200, element });
}
// A card of the hand dragged onto the table (Kevin, 2026-12-11: 'i also can't drag cards from my hand like i normally can in shared view'): the same as clicking it, except that
// in a drill a card with several things to do is played or cast (its Play or Cast line), and only casts with a choice still open the menu, at the drop.
// Cards already on the battlefield stay where the lesson puts them, so dragging one does nothing.
function dropFromHand(uid, at) {
  if (!lesson || state.done || locate(state, uid)?.zone !== 'hand') return;
  if (lesson.kind === 'locked' || lesson.kind === 'quiz') { clickCard(uid); return; }
  const plays = choicesFor(state, uid).filter((option) => option.action.kind === 'play' || option.action.kind === 'cast');
  if (plays.length === 1) { tryAct(plays[0].action, cardButton(uid)); return; }
  if (!plays.length) { clickCard(uid); return; }
  const card = locate(state, uid)?.card;
  openCardMenu({ title: card?.n ?? 'Card', items: plays.map((option, index) => ({ id: String(index), label: option.label })), x: at.x, y: at.y, onPick: (id) => tryAct(plays[Number(id)].action, cardButton(uid)) });
}
function menuFor(uid, { x, y, element }) {
  const options = choicesFor(state, uid);
  if (!options.length) return;
  const card = locate(state, uid)?.card;
  openCardMenu({ title: card?.n ?? 'Card', items: options.map((option, index) => ({ id: String(index), label: option.label })), x, y, returnFocus: element, onPick: (id) => tryAct(options[Number(id)].action, element) });
  for (const item of document.querySelectorAll('.card-menu [role="menuitem"]')) if (SYMBOL.test(item.textContent)) setRich(item, item.textContent); // (mana symbols in "Tap for {G}")
}
function clickTheirs(uid, event) {
  const want = expected(state, lesson);
  const element = event?.currentTarget ?? cardButton(uid);
  if (lesson.kind === 'locked' && want) refuse(lesson.steps[state.at].say, element);
  else refuse('That is their card. Target it from your spell.', element);
}

// Extra marks the card drawing doesn't have: power and toughness now, damage, attacking or blocking, what an Equipment is on, a number for twins.
function decorate(button, card) {
  for (const old of button.querySelectorAll(':scope > .tut-mark')) old.remove();
  const add = (className, text) => { const mark = make('span', `tut-mark ${className}`, text); button.append(mark); return mark; };
  const onField = locate(state, card.uid)?.zone === 'battlefield';
  if (isCreature(card) && onField) {
    const now = statsNow(state, card.uid);
    const changed = card.pt && `${now.power}/${now.toughness}` !== card.pt;
    add(`tut-pt${changed ? ' changed' : ''}`, `${now.power}/${now.toughness}`);
  }
  if (card.dm) add('tut-dmg', `${card.dm} damage`);
  const twin = onField ? twinNumber(state, card.uid) : 0;
  if (twin) add('tut-twin', String(twin)); // (two cards with one name: the menus and the damage panel say "Hill Giant 2")
  const attacking = Boolean(state.combat?.attacks[card.uid]) && onField;
  button.classList.toggle('tut-attacking', attacking);
  if (attacking) add('tut-role tut-attacking-tag', 'Attacking');
  const blocking = state.combat?.blocks[card.uid];
  button.classList.toggle('tut-blocking', Boolean(blocking) && onField);
  if (blocking && onField) add('tut-role tut-blocking-tag', Object.keys(state.combat.attacks).length > 1 ? `Blocks ${locate(state, blocking)?.card.n ?? ''}` : 'Blocking');
  if (card.att) add('tut-att', `On ${locate(state, card.att)?.card.n ?? ''}`);
}

// ---- the plane: a lesson's own small table ----
// The table page's plane is sized for four players (homes of 112 by 50 cells, 30 rows between them), far too big for a lesson with a few cards: a camera
// that fit it showed tiny cards, and one that came closer cut the homes and piles off. A lesson draws the same pieces (homes, pile columns, life pills, the
// opponent's layer) on a plane of its own size, and the camera shows ALL of it. No lesson puts more than 4 cards in a line (checked 2026-12-11), so a home
// holds two lines of 4 places. Cells are the plane's (0-based col, row) and 16 px each at a zoom of 1, as on the table page.
// Each lesson gets a table its own size (Kevin, 2026-12-11, log entry 538: one Forest was a small card among eight empty boxes): shared/tutorial/table-use.mjs
// says how many cards each side can put in a line and which piles the lesson uses. Both homes are as wide as the widest line (3 to 4 places), a home has
// one line when its side has only lands or only other permanents, and a pile column shows only the piles in use, two to a row.
const PILE_W = 15; // a pile column: two piles side by side (the life pill above it needs this width too)
const LINE_PLACES = 4; // the most places in a line of a home
// the fewest places in a line: 2 in a wide board, so the table still reads as one, and 1 in a tall one (a narrow window), where width is what runs out
const minPlaces = () => { const board = $('my-board'); return board && board.clientHeight > board.clientWidth ? 1 : 2; };
const GAP = 2; // cells between places; each place is CARD_ROWS wide, so a card turned sideways when tapped still fits in it
const LINE_H = CARD_ROWS + GAP; // one line of a home
const COMMONS = 5; // rows between the homes, for the life pills and an attacker stepping out
const STEP_OUT = 4; // rows an attacker moves toward the middle
const PILE_AREA = { exile: 'exile', command: 'cmd', library: 'library', graveyard: 'graveyard' }; // (the grid areas of game-shell.css)
function planeFor(use) {
  const places = Math.max(minPlaces(), ...['you', 'opp'].flatMap((who) => [use[who].lands, use[who].others]));
  const homeW = places * (CARD_ROWS + GAP) + 4;
  const lines = (who) => Math.max(use[who].lands && use[who].others ? 2 : 1, Math.ceil(use[who].piles.length / 2));
  const homeH = (who) => 2 + lines(who) * LINE_H - GAP;
  const homeX = 1 + PILE_W + 1;
  const oppY = 1; const youY = oppY + homeH('opp') + COMMONS;
  return {
    minPlaces: minPlaces(),
    cols: homeX + homeW + 1 + PILE_W + 1,
    rows: youY + homeH('you') + 1,
    commons: { y: oppY + homeH('opp'), h: COMMONS },
    opp: { lines: lines('opp'), piles: use.opp.piles, home: { x: homeX, y: oppY, w: homeW, h: homeH('opp') }, pileBox: { x: 1, y: oppY, w: PILE_W, h: homeH('opp') } },
    you: { lines: lines('you'), piles: use.you.piles, home: { x: homeX, y: youY, w: homeW, h: homeH('you') }, pileBox: { x: homeX + homeW + 1, y: youY, w: PILE_W, h: homeH('you') } },
  };
}
let PLANE = null;
const FACING = { you: 0, opp: 2 }; // the opponent sits across the table: their cards face them, as in the Shared view

// Each player's other permanents in a line toward the middle of the table and lands in a line behind, centered in the home.
function linePlaces(cards, y, home) {
  const width = cards.length * CARD_ROWS + Math.max(0, cards.length - 1) * GAP;
  const x0 = home.x + Math.max(0, Math.floor((home.w - width) / 2));
  return cards.map((card, index) => [card.uid, { col: x0 + index * (CARD_ROWS + GAP) + Math.floor((CARD_ROWS - CARD_COLS) / 2), row: y }]);
}
function planeCells(who) {
  const { home } = PLANE[who];
  const field = state[who].battlefield;
  const lands = field.filter(isLand);
  const others = field.filter((card) => !isLand(card));
  const toMiddle = who === 'you' ? -1 : 1; // (your home is at the bottom: the middle of the table is up)
  const nearRow = who === 'you' ? home.y + 1 : home.y + home.h - 1 - CARD_ROWS;
  const farRow = nearRow - toMiddle * (CARD_ROWS + GAP);
  // (a home of one line holds a side that has only lands or only other permanents: they go in it)
  const cells = PLANE[who].lines === 1 ? new Map(linePlaces(field, nearRow, home)) : new Map([...linePlaces(others, nearRow, home), ...linePlaces(lands, farRow, home)]);
  for (const card of others) if (state.combat?.attacks[card.uid]) { const cell = cells.get(card.uid); cells.set(card.uid, { ...cell, row: cell.row + toMiddle * STEP_OUT }); }
  return cells;
}

// The homes, the commons, the life pills, the pile columns and the opponent's layer, built as table.js renderPlane builds them.
let built = null;
const area = (element, box) => { element.style.gridColumn = `${box.x + 1} / span ${box.w}`; element.style.gridRow = `${box.y + 1} / span ${box.h}`; };
function buildPlane() {
  const board = $('battlefield');
  board.dataset.facing = '0';
  const homes = make('div', 'plane-homes plane-keep');
  homes.setAttribute('aria-hidden', 'true');
  const commons = make('div', 'plane-commons');
  const frames = {};
  for (const who of ['you', 'opp']) {
    const frame = make('div', `plane-home${who === 'you' ? ' mine' : ''}`);
    frame.style.setProperty('--seat-color', COLOR[who]);
    frame.dataset.facing = String(FACING[who]);
    frame.dataset.name = NAME[who];
    frames[who] = frame;
  }
  homes.append(commons, frames.you, frames.opp);
  const layer = make('div', 'plane-layer battlefield plane-keep');
  layer.dataset.owner = 'opp';
  layer.dataset.facing = String(FACING.opp);
  layer.style.setProperty('--seat-color', COLOR.opp);
  // the life pills: in the strip between the homes, each beside its player's piles, and upright for both (a turned "20" reads as "0Z")
  const centre = make('div', 'plane-centre plane-keep');
  const pills = {};
  const pillBoxes = {};
  for (const who of ['you', 'opp']) {
    const pill = make('div', `plane-pill tut-pill${who === 'you' ? ' mine' : ''}`);
    pillBoxes[who] = pill;
    const lifeBox = make('span', 'plane-pill-lifebox');
    const number = make('span', 'plane-pill-life num');
    number.id = `${who}-life`;
    lifeBox.append(number);
    pill.append(make('span', 'plate-dot'), make('span', 'tut-pill-name', NAME[who]), lifeBox);
    pill.style.setProperty('--seat-color', COLOR[who]);
    pill.dataset.name = NAME[who];
    pill.title = `${NAME[who]}: life`;
    centre.append(pill);
    pills[who] = number;
  }
  // your piles in your pile column (the same elements as off the plane), and the opponent's in theirs
  const wraps = {};
  for (const who of ['you', 'opp']) {
    const wrap = make('div', `plane-piles plane-keep${who === 'you' ? ' mine' : ''}`);
    if (who === 'opp') wrap.dataset.owner = 'opp';
    wrap.dataset.facing = '0'; // (upright: their labels and counts are read by you)
    wraps[who] = wrap;
  }
  wraps.you.append($('piles-section'));
  const oppZones = make('div', 'opp-zones');
  const oppPiles = {};
  for (const [zone, label] of [['library', 'Library'], ['graveyard', 'Graveyard'], ['exile', 'Exile']]) {
    const button = make('button', 'opp-pile');
    button.type = 'button'; button.dataset.owner = 'opp'; button.dataset.zone = zone; button.tabIndex = -1;
    oppPiles[zone] = mountPileStack(button, { zone, label });
    oppZones.append(button);
  }
  const oppCommand = make('div', 'opp-command-zone');
  oppCommand.append(make('div', 'row opp-command'), make('span', 'opp-zone-label', 'CMD'));
  oppZones.append(oppCommand);
  wraps.opp.append(oppZones);
  board.prepend(homes);
  homes.after(layer);
  board.append(wraps.you, wraps.opp, centre);
  built = { layer, pills, frames, oppPiles, commons, pillBoxes, wraps, oppZones };
}

// Sizes and places the plane's pieces for a lesson (planeFor), and shows only the piles it uses: each side's piles two to a row, the rest left out.
function applyPlane(use) {
  PLANE = planeFor(use);
  const board = $('battlefield');
  board.style.setProperty('--cols', String(PLANE.cols));
  board.style.setProperty('--rows', String(PLANE.rows));
  area(built.commons, { x: 0, y: PLANE.commons.y, w: PLANE.cols, h: PLANE.commons.h });
  for (const who of ['you', 'opp']) {
    const { home, pileBox, piles } = PLANE[who];
    area(built.frames[who], home);
    area(built.wraps[who], pileBox);
    built.pillBoxes[who].style.left = `${((pileBox.x + pileBox.w / 2) / PLANE.cols) * 100}%`;
    built.pillBoxes[who].style.top = `${((PLANE.commons.y + PLANE.commons.h / 2) / PLANE.rows) * 100}%`;
    const grid = who === 'you' ? $('piles-section') : built.oppZones;
    const areas = piles.map((zone) => PILE_AREA[zone]);
    const rows = [];
    for (let at = 0; at < areas.length; at += 2) rows.push(`"${areas[at]} ${areas[at + 1] ?? '.'}"`);
    grid.style.gridTemplateAreas = rows.join(' ') || 'none';
    const pieces = who === 'you'
      ? [...grid.querySelectorAll('.pile-slot')].map((slot) => [slot, slot.querySelector('[data-zone]')?.dataset.zone]).concat([[$('command-zone'), 'command']])
      : [...grid.querySelectorAll('.opp-pile')].map((button) => [button, button.dataset.zone]).concat([[grid.querySelector('.opp-command-zone'), 'command']]);
    for (const [element, zone] of pieces) element.classList.toggle('tut-unused', !piles.includes(zone));
  }
}
// A pile the plan left out that now holds a card (a drill played another way) comes back, so a card never goes somewhere unseen.
function showNewPiles() {
  let grew = false;
  for (const who of ['you', 'opp']) for (const zone of PILES) {
    if (state[who][zone].length && !planUse[who].piles.includes(zone)) { planUse[who].piles = PILES.filter((z) => z === zone || planUse[who].piles.includes(z)); grew = true; }
  }
  if (grew) { applyPlane(planUse); fitCamera(); }
}
let planUse = null;

// The camera stays put (there is no pan or zoom in a lesson): the whole small table, as large as fits above the resting hand, centered.
function fitCamera() {
  const viewport = $('my-board');
  const board = $('battlefield');
  const view = viewport.getBoundingClientRect();
  // the room the resting hand takes at the bottom: the part of a hand card above the window's edge (handRest) and the cost line over it. A hand card is as tall as the
  // hand's box less 2.8rem (style.css), and the box keeps its size, so the room is the same with no cards and the camera never moves during a lesson.
  const handRoom = Math.max(60, handCardHeight() * (1 - handRest()) + 1.8 * remPx());
  const w = viewport.clientWidth - 16;
  const h = Math.max(200, view.height - handRoom - 8);
  const planeW = PLANE.cols * CELL; const planeH = PLANE.rows * CELL;
  const scale = Math.min(w / planeW, h / planeH, 1.5);
  const x = (viewport.clientWidth - planeW * scale) / 2;
  const y = 4 + (h - planeH * scale) / 2;
  board.style.transformOrigin = '0 0';
  board.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) scale(${scale})`;
  board.style.setProperty('--zoom', String(scale));
}

function highlight() {
  for (const old of document.querySelectorAll('.tut-target')) old.classList.remove('tut-target');
  const want = expected(state, lesson);
  if (!want) return;
  let element = null;
  if (want.kind === 'next') element = $('do-next');
  else if (want.kind === 'pass') element = $('do-pass');
  else if (want.kind === 'draw') { element = $('do-draw'); $('pile-library').classList.add('tut-target'); } // (the library itself draws too)
  else if (want.kind === 'assign') element = $('assign-go');
  else if (want.ref) element = cardButton(want.ref);
  element?.classList.add('tut-target');
}

// The turn piece: the turn, whose it is, the table's seven steps, and the step inside Combat or End named beside them.
const PHASE_OF = { 'begin-combat': 'combat', attackers: 'combat', blockers: 'combat', 'first-damage': 'combat', damage: 'combat', 'end-combat': 'combat', cleanup: 'end' };
function renderTurn() {
  const mine = state.active === 'you';
  $('turn').textContent = String(state.turn);
  $('turn-whose').textContent = mine ? 'Your turn' : 'Opponent’s turn';
  $('turn-piece').dataset.mine = String(mine);
  $('turn-piece').style.setProperty('--turn-color', COLOR[state.active]);
  const at = PHASES.findIndex((phase) => phase.id === (PHASE_OF[state.step] ?? state.step));
  phaseStrip.update({ step: at, mine: false, whose: mine ? 'your turn' : 'their turn' });
  const inner = Boolean(PHASE_OF[state.step]);
  $('turn-step').textContent = inner ? STEP_WORDS[state.step] : '';
  $('turn-step').hidden = !inner;
  // (a narrow window hides the strip and shows this instead: the phase, and the step inside it)
  const phaseName = PHASES[at]?.name ?? '';
  $('turn-step').dataset.phase = inner ? `${phaseName} · ${STEP_WORDS[state.step]}` : phaseName;
}

function renderPlayers() {
  const row = (who) => ({ uid: who, seat: SEAT[who], color: COLOR[who], name: NAME[who], mine: who === 'you', life: state[who].life, active: state.active === who, next: state.active !== who, focused: false, clickable: false,
    status: { short: '', long: '' }, commanders: [], hand: state[who].hand.length, library: state[who].library.length, chips: [], summary: '' });
  playersPanel.update([row('opp'), row('you')]);
}

function renderPool() {
  const box = $('you-pool');
  box.replaceChildren();
  const pool = state.you.pool ?? {};
  const symbols = Object.entries(pool).filter(([, n]) => n > 0).flatMap(([color, n]) => Array.from({ length: n }, () => `{${color}}`)).join('');
  if (symbols) box.append(manaNode(symbols)); else box.append(make('span', 'tut-pool-empty num', '0'));
  $('tut-mana').classList.toggle('has-mana', Boolean(symbols));
}

function renderAssign() {
  const box = $('assign');
  // (in a guided lesson only while assigning is its step: before that the panel offered a move the lesson would refuse)
  const guidedElsewhere = lesson.kind === 'locked' && expected(state, lesson)?.kind !== 'assign';
  const needs = guidedElsewhere ? [] : assignNeeds(state).filter((need) => !need.done);
  box.hidden = needs.length === 0;
  box.replaceChildren();
  const need = needs[0];
  if (!need) { delete box.dataset.shown; return; }
  box.append(make('p', 'tut-assign-title', `Divide ${need.n}'s ${need.power} damage`));
  const inputs = [];
  const total = make('p', 'tut-assign-total');
  const go = make('button', '', 'Deal damage');
  go.type = 'button'; go.id = 'assign-go';
  const update = () => { const sum = inputs.reduce((n, input) => n + (Number(input.value) || 0), 0); total.textContent = `${sum} of ${need.power} assigned`; total.classList.toggle('off', sum !== need.power); go.disabled = sum !== need.power; };
  const row = (key, label, lethal) => {
    const line = make('div', 'tut-assign-row');
    line.append(make('span', 'tut-assign-name', label));
    line.append(make('span', 'tut-lethal', lethal === null ? '' : `Lethal: ${lethal}`));
    const stepper = make('div', 'tut-stepper');
    const input = make('input');
    input.type = 'number'; input.min = '0'; input.max = String(need.power); input.step = '1'; input.value = '0'; input.dataset.key = key;
    input.setAttribute('aria-label', `Damage to ${label}`);
    const bump = (by) => { input.value = String(Math.max(0, Math.min(need.power, (Number(input.value) || 0) + by))); update(); };
    const minus = make('button', 'secondary', '−'); minus.type = 'button'; minus.setAttribute('aria-label', `One less to ${label}`); minus.addEventListener('click', () => bump(-1));
    const plus = make('button', 'secondary', '+'); plus.type = 'button'; plus.setAttribute('aria-label', `One more to ${label}`); plus.addEventListener('click', () => bump(1));
    input.addEventListener('input', update);
    stepper.append(minus, input, plus);
    line.append(stepper);
    inputs.push(input);
    box.append(line);
  };
  for (const blocker of need.blockers) row(blocker.uid, blocker.n, blocker.lethal);
  if (need.trample) row('player', 'Opponent', null);
  const read = () => Object.fromEntries(inputs.map((input) => [input.dataset.key, Number(input.value)]).filter(([, n]) => n !== 0));
  go.addEventListener('click', () => tryAct({ kind: 'assign', ref: need.uid, to: read() }, go));
  update();
  box.append(total, go);
  // (in a short window the coach scrolls: bring the panel and its button into view, so a player sees it without knowing to scroll)
  if (box.dataset.shown !== need.uid) { box.dataset.shown = need.uid; requestAnimationFrame(() => go.scrollIntoView({ block: 'nearest' })); }
}

function renderQuiz() {
  const box = $('quiz');
  box.hidden = lesson.kind !== 'quiz';
  if (box.hidden) return;
  setRich($('quiz-question'), lesson.question);
  const choices = $('quiz-choices');
  choices.replaceChildren();
  lesson.choices.forEach((choice, index) => {
    const button = make('button', 'secondary tut-choice');
    setRich(button, choice);
    button.type = 'button';
    button.dataset.pick = String(index);
    if (state.wrong === index) button.classList.add('wrong');
    if (state.done && index === lesson.answer) button.classList.add('right');
    button.disabled = state.done;
    button.addEventListener('click', () => tryAct({ kind: 'answer', pick: index }, button));
    choices.append(button);
  });
}

function renderStack() {
  const items = state.stack; // (item 0 is the top of the stack, 405.2: the runner puts a new spell first)
  const box = $('stack-cards');
  stackNodes.place(box, items.map((item) => view(item.card)));
  box.classList.toggle('is-empty', items.length === 0);
  items.forEach((item, index) => {
    const button = stackNodes.nodeFor(view(item.card));
    button.classList.add('tut-stack-card');
    for (const old of button.querySelectorAll(':scope > .tut-mark')) old.remove();
    const target = item.target ? (item.target === 'opp' ? 'Opponent' : item.target === 'you' ? 'You' : locate(state, item.target)?.card.n ?? 'gone') : '';
    button.append(make('span', 'tut-mark tut-stack-tag', `${index === 0 ? 'Top' : `${index + 1}`}${target ? ` → ${target}` : ''}${item.by === 'opp' ? ' (theirs)' : ''}`));
  });
}

function renderPiles() {
  showNewPiles();
  for (const zone of ['library', 'graveyard', 'exile']) {
    const cards = state.you[zone];
    piles[zone].update({ count: cards.length, top: zone === 'library' ? null : cards[cards.length - 1] ?? null });
    $(`pile-${zone}`).title = zone === 'library' ? 'Click to draw' : cards.map((card) => card.n).join(', ');
    const theirsNow = state.opp[zone];
    built.oppPiles[zone].update({ count: theirsNow.length, top: zone === 'library' ? null : theirsNow[theirsNow.length - 1] ?? null });
  }
  yours.place($('command'), state.you.command.map(view));
}

function nextLessonId() {
  const at = ids.indexOf(lesson.id);
  return ids.slice(at + 1).find((id) => !done.includes(id)) ?? ids[at + 1] ?? null;
}

function renderLesson() {
  const quiz = lesson.kind === 'quiz';
  const locked = lesson.kind === 'locked';
  $('lesson-title').textContent = lesson.title;
  $('coach-title').textContent = lesson.title; // (shown in place of the top bar's title in a narrow window)
  $('lesson-kind').textContent = KIND_WORDS[lesson.kind];
  $('lesson-kind').className = `tut-kind tut-kind-${lesson.kind}`;
  for (const who of ['you', 'opp']) { built.pills[who].textContent = String(state[who].life); built.pills[who].classList.toggle('low', state[who].life <= 5); }
  renderPool();
  // the battlefield: your cards are the plane's own children, the opponent's are in their layer (table.js renderPlane)
  yours.place($('battlefield'), state.you.battlefield.map(view), { battlefield: true, cells: planeCells('you'), sharp: 'large' });
  theirs.place(built.layer, state.opp.battlefield.map(view), { battlefield: true, cells: planeCells('opp'), sharp: 'large' });
  for (const card of state.you.battlefield) decorate(yours.nodeFor(view(card)), card);
  for (const card of state.opp.battlefield) decorate(theirs.nodeFor(view(card)), card);
  yours.place($('hand'), state.you.hand.map(view));
  $('hand-count').textContent = String(state.you.hand.length);
  $('hand').classList.toggle('is-empty', state.you.hand.length === 0);
  handView.arrange();
  renderPiles();
  renderStack();
  renderTurn();
  renderPlayers();
  fitCamera();
  // the coach
  const step = progress(state, lesson);
  $('coach-progress').textContent = locked ? `Step ${step.step} of ${step.of}` : KIND_TIPS[lesson.kind];
  const dots = $('coach-dots');
  dots.replaceChildren(...(locked ? lesson.steps.map((_, index) => make('span', index < state.at || state.done ? 'on' : index === state.at ? 'now' : '')) : []));
  dots.hidden = !locked;
  const say = state.done ? 'Done!' : state.failed ? 'Not this time.' : locked ? lesson.steps[state.at].say : quiz ? lesson.teaches : state.said ? `${state.said} ${lesson.teaches}` : lesson.teaches;
  setRich($('coach-say'), say);
  // what the lesson is about, under a guided lesson's step (a drill or a quiz already says it as its step)
  $('coach-teaches').hidden = !locked || state.done;
  if (locked) setRich($('coach-teaches'), lesson.teaches);
  renderQuiz();
  renderAssign();
  const result = $('result');
  const resultWasHidden = result.hidden;
  result.hidden = !state.done && !state.failed;
  if (resultWasHidden && !result.hidden) requestAnimationFrame(() => result.scrollIntoView({ block: 'nearest' })); // (the same in a short window)
  result.classList.toggle('failed', Boolean(state.failed));
  $('result-title').textContent = state.done ? 'Lesson done' : 'Try again: press Reset';
  setRich($('result-explain'), state.done ? lesson.explain : (lesson.hints?.[0] ?? ''));
  const next = state.done ? nextLessonId() : null;
  $('next-lesson').hidden = !next;
  if (next) { $('next-lesson').href = lessonPath(next); $('next-lesson').dataset.lesson = next; $('next-lesson').textContent = `Next: ${lessonById(next).title}`; }
  $('hint').hidden = !(lesson.hints?.length) || state.done;
  $('hint').disabled = hintsShown >= (lesson.hints?.length ?? 0);
  $('hint-text').hidden = hintsShown === 0 || state.done;
  setRich($('hint-text'), (lesson.hints ?? []).slice(0, hintsShown).join(' '));
  $('rules').replaceChildren(...lesson.rules.map((rule) => { const item = make('li'); item.append(make('strong', '', rule.cr), rich(` ${rule.quote}`)); return item; }));
  $('log').replaceChildren(...state.log.map((line) => { const item = make('li'); item.append(rich(line)); return item; }));
  for (const id of ['do-draw', 'do-pass', 'do-next']) $(id).disabled = quiz || state.done;
  $('do-pass').disabled ||= state.stack.length === 0 && !(locked && expected(state, lesson)?.kind === 'pass');
  document.body.classList.toggle('tut-quiz-on', quiz);
  highlight();
}

function openLesson(id) {
  lesson = lessonById(id);
  if (!lesson) { showPicker(); $('picker-count').textContent = 'No such lesson.'; return; }
  state = start(lesson);
  hintsShown = 0;
  $('coach-refused').replaceChildren();
  closeCardMenu();
  // the Shared view's page flags (table.js: playing and seats, the view, two seats, the plane and the rail)
  document.body.classList.add('playing', 'seats', 'plane-on', 'rail-on', 'tut-in-lesson');
  document.body.dataset.view = 'shared';
  document.body.dataset.seats = '2';
  $('picker').hidden = true;
  $('lesson').hidden = false;
  if (!built) buildPlane();
  planUse = tableUse(lesson, { cap: LINE_PLACES });
  applyPlane(planUse);
  document.querySelector('.tut-rules').open = matchMedia('(min-width: 1000px)').matches; // (the rail has room for the rules beside the table; a narrow window keeps them folded)
  toolDocks.layout('focus');
  for (const nodes of [yours, theirs, stackNodes]) nodes.clear();
  for (const element of [...$('battlefield').querySelectorAll(':scope > .card'), ...built.layer.children, ...$('hand').children, ...$('command').children, ...$('stack-cards').children]) element.remove();
  document.title = `Overloaded: ${lesson.title}`;
  renderLesson();
}
function showPicker() {
  lesson = null;
  closeCardMenu();
  document.body.classList.remove('playing', 'seats', 'plane-on', 'rail-on', 'tut-in-lesson', 'tut-quiz-on');
  delete document.body.dataset.view;
  delete document.body.dataset.seats;
  $('lesson').hidden = true;
  $('picker').hidden = false;
  document.title = 'Overloaded: tutorial';
  renderPicker();
}
function go(id, { push = true } = {}) {
  if (push) history.pushState(null, '', lessonPath(id));
  if (id) openLesson(id); else showPicker();
  window.scrollTo(0, 0);
}

// Dragging a card of the hand onto the table (src/board-drag.js, as on the table pages). Only the hand starts a drag: a press anywhere else is a plain click.
let pressInHand = false; let dropAt = { x: 200, y: 200 };
document.addEventListener('pointerdown', (event) => { pressInHand = Boolean(event.target.closest?.('#hand > .card')); }, true);
document.addEventListener('pointerup', (event) => { dropAt = { x: event.clientX, y: event.clientY }; }, true);
mountBoardDrag({ board: () => $('battlefield'), hand: () => $('hand'), isEnabled: () => pressInHand && Boolean(lesson) && !state?.done, onDrop: ({ uid, from }) => { if (from === 'hand') dropFromHand(uid, dropAt); } });
$('do-next').addEventListener('click', (event) => tryAct({ kind: 'next' }, event.currentTarget));
$('do-pass').addEventListener('click', (event) => tryAct({ kind: 'pass' }, event.currentTarget));
$('do-draw').addEventListener('click', (event) => tryAct({ kind: 'draw' }, event.currentTarget));
$('pile-library').addEventListener('click', (event) => { if (lesson && !state.done && lesson.kind !== 'quiz') tryAct({ kind: 'draw' }, event.currentTarget); });
$('reset').addEventListener('click', () => openLesson(lesson.id));
$('hint').addEventListener('click', () => { hintsShown += 1; renderLesson(); });
for (const id of ['back', 'next-lesson', 'continue']) {
  $(id).addEventListener('click', (event) => { if (event.button !== 0 || event.ctrlKey || event.metaKey) return; event.preventDefault(); go(event.currentTarget.dataset.lesson ?? null); });
}
// Enter does the highlighted step (a keyboard path through a guided lesson), unless a button or a box has the focus.
document.addEventListener('keydown', (event) => {
  if (!lesson || event.key !== 'Enter' || event.target.closest?.('button, input, a, select, textarea, [role="menu"], [role="button"]')) return;
  const want = expected(state, lesson);
  if (want && want.kind !== 'assign') { event.preventDefault(); tryAct(want, document.querySelector('.tut-target')); }
});
window.addEventListener('popstate', () => go(lessonFromPath(location.pathname), { push: false }));
window.addEventListener('resize', () => {
  if (!lesson) return;
  if (PLANE && PLANE.minPlaces !== minPlaces()) { applyPlane(planUse); renderLesson(); } // (the board turned from wide to tall or back: the homes change width)
  handView.arrange(); fitCamera();
});
mountCardHover(document);

// a test hook: the browser check reads the state (never used by the page itself)
window.__tutorial = { get state() { return state; }, get lesson() { return lesson?.id ?? null; } };

go(lessonFromPath(location.pathname), { push: false });
