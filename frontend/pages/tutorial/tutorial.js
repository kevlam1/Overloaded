// The tutorial page (/tutorial and /tutorial/<lesson-id>; docs/tutorial-plan.md, log entries 532 to 534). The picker lists every lesson by
// group; a lesson opens on the multiplayer table's Shared view (the same elements and classes as frontend/pages/table/index.html, drawn by
// src/styles/game-shell.css): you and a practice opponent on one plane, each with a home, a pile column and a life pill, your hand in the
// real fan (src/hand-view.js), and the rail on the right (src/tool-dock.js) with Players, the coach, the stack and your buttons. The table is
// sized for a lesson and the camera stays put, showing all of it. Mana written {G} in any lesson text is drawn as the mana symbol.
// Every click becomes an action ({ kind: 'tap', ref }) that goes through the runner's gate (shared/tutorial/runner.mjs allowed), so a guided
// lesson refuses everything but its next step and says why. Progress is kept in the browser under overloaded.tutorialDone.
import { LESSONS, CATEGORIES, lessonById, lessonsIn } from '../../../shared/tutorial/lessons/index.mjs';
import { start, act, allowed, expected, progress, locate, statsNow, STEP_WORDS, battlefield, playersOf, isPlaneswalker, loyaltyOf, defendersOf } from '../../../shared/tutorial/runner.mjs';
import { choicesFor, assignNeeds, twinNumber, tapsIt, abilityWords, whyNoTap, whyNoAttack } from '../../../shared/tutorial/choices.mjs';
import { isCreature, isLand, has, attachedTo } from '../../../shared/tutorial/combat.mjs';
import { tuckedOn, tuckCells, drawOrder, tuckKey } from '../../../shared/tutorial/tucked.mjs';
import { attachSide } from '../../src/attach-setting.js';
import { cardNotes } from '../../../shared/card-notes.mjs';
import { DONE_KEY, readDone, writeDone, markDone } from '../../../shared/tutorial/progress.mjs';
import { lessonFromPath, lessonPath } from '../../../shared/tutorial/route.mjs';
import { PUZZLES, puzzleById } from '../../../shared/puzzles/index.mjs';
import { goalOf } from '../../../shared/puzzles/format.mjs';
import { isPuzzlePath, puzzleFromPath, puzzlePath } from '../../../shared/puzzles/route.mjs';
import { imageUrl, cardBackUrl } from '../../../shared/card-image.mjs';
import { CARD_COLS, CARD_ROWS } from '../../../shared/board-grid.mjs';
import { PHASES } from '../../../shared/phase.mjs';
import { makeCardNodes } from '../../src/card-nodes.js';
import { openCardMenu, closeCardMenu, menuKey } from '../../src/card-menu.js';
import { makeSafeStore } from '../../src/safe-store.js';
import { mountCardHover, mountAltModeSetting } from '../../src/card-hover.js';
import { mountHand } from '../../src/hand-view.js';
import { manaNode } from '../../src/mana-pips.js';
import { mountPileStack } from '../../src/pile-stack.js';
import { mountPhaseStrip } from '../../src/phase-strip.js';
import { mountPlayersPanel } from '../../src/players-panel.js';
import { mountCounterChips } from '../../src/counter-chips.js';
import { chipEntries } from '../../../shared/player-counters.mjs';
import { createToolDocks } from '../../src/tool-dock.js';
import { mountBoardDrag } from '../../src/board-drag.js';
import { tableUse, PILES } from '../../../shared/tutorial/table-use.mjs';
import { mountTargetArrows } from '../../src/target-arrows.js';
import { mountCombatLanes } from '../../src/combat-lanes.js';
import { mountManaPool, POOL_COLORS } from '../../src/mana-pool.js';
import { cardPlace, cardExit, cardExitsShown, MAX_EXITS, commanderBurst, turnSweep, stepSweep, clearSweeps, effectsMoving } from '../../src/vfx.js';
import { play, playYourTurn, mountSoundSettings } from '../../src/sound.js';
// a finished lesson always plays the second victory sound (Kevin, 2026-12-12: "only use victory2 sfx for tutorial"); the table picks one of the two at random
const TUTORIAL_VICTORY = 'victory2';
import { soundsFor, MAX_SOUNDS } from '../../../shared/tutorial/sounds.mjs';
import { cardFrame } from '../../src/card-frame.js';
import { mountGuide } from '../../src/tutorial-guide.js';
import { frameLook } from '../../../shared/card-frame.mjs';
import { flyDraw } from '../../src/card-fly.js';
import { showLife } from '../../../shared/life-moves.mjs';
import { cardExits } from '../../../shared/card-exits.mjs';
import { openCardDetails } from '../../src/card-details.js';
import { makeRulesLoader } from '../../src/card-rules.js';
import { makeRulingsLoader } from '../../src/card-rulings.js';
import { mountHistoryBar } from '../../src/history-bar.js';
import { writePlace, MARGIN } from '../../../shared/bar-place.mjs';
import { keybinds } from '../../src/keybinds.js';
import { keyHintLines, fillKeyList } from '../../src/key-hints.js';
import '../../src/tooltip.js';

const $ = (id) => document.getElementById(id);
const make = (tag, className, text) => { const element = document.createElement(tag); if (className) element.className = className; if (text !== undefined) element.textContent = text; return element; };
const store = makeSafeStore();
// The page's two books (2026-12-19): the lessons at /tutorial, and the puzzles at /puzzles (docs/puzzles-plan.md), which play on the same table. A puzzle is a
// drill with stars, the opponents' answers and their best blocks (shared/puzzles/reactions.mjs); which puzzles are solved is kept in this browser.
const SOLVED_KEY = 'overloaded.puzzlesSolved';
const PUZZLE_MODE = isPuzzlePath(location.pathname);
const BOOK = PUZZLE_MODE
  ? { list: PUZZLES, byId: puzzleById, pathOf: puzzlePath, fromPath: puzzleFromPath, doneKey: SOLVED_KEY, title: 'Overloaded: puzzles' }
  : { list: LESSONS, byId: lessonById, pathOf: lessonPath, fromPath: lessonFromPath, doneKey: DONE_KEY, title: 'Overloaded: tutorial' };
const ids = BOOK.list.map((lesson) => lesson.id);
let done = readDone(store.get(BOOK.doneKey), ids);
const KIND_WORDS = { locked: 'Guided', drill: 'Drill', quiz: 'Quiz' };
const KIND_TIPS = { locked: 'Follow the highlight', drill: 'Goal', quiz: 'Pick an answer' };
const FIRST_TIP = 'Click a card to see its moves.'; // (a drill, before the first move: Kevin, 2026-12-11, "from a new players point of view" the goal was never said)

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
// ({T} is drawn as the real tap symbol by the shared mana drawing since 2026-12-17: shared/mana-cost.mjs, kind 'tap'; the tables show it too.)

// The card a lesson is about (for its picture in the picker): the first non-land card you hold, then on your battlefield, then theirs.
function keyCard(lesson) {
  if (lesson.study) return lesson.cards[lesson.study.card] ?? null; // (Read a card has no cards in play)
  try {
    const state = start(lesson);
    const pools = [state.you.hand, state.you.command, state.you.battlefield, state.opp.battlefield, state.you.library];
    if (lesson.picture) { const named = [...pools.flat(), ...state.stack.map((item) => item.card)].find((c) => c.n === lesson.picture); if (named) return named; } // (a lesson can name its key card: Liliana, not the Bears that attack her)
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
  if (shownGroup === null || !groupShown(shownGroup)) shownGroup = groupShown(location.hash.slice(1)) ? location.hash.slice(1) : lessonById(next).category;
  if (location.pathname === lessonPath(null) && location.hash !== `#${shownGroup}`) history.replaceState(null, '', `${lessonPath(null)}#${shownGroup}`);
  renderGroupList();
  renderPanel();
}

// The picker's left column (2026-12-15, Kevin: "reorganize the tutorials page to be more easier to navigate given that we have so much"): every group
// with its done count, a search box and Hide done. Only the chosen group's lessons show on the right; the address keeps it (/tutorial#combat), and coming
// back from a lesson shows that lesson's group. A search looks through every lesson's title and what it teaches.
let shownGroup = null;
let query = '';
const HIDE_DONE_KEY = 'overloaded.tutorialHideDone';
const groupsShown = () => CATEGORIES.filter((category) => lessonsIn(category.id).length); // (a group with no lessons yet is hidden)
const groupShown = (id) => groupsShown().some((category) => category.id === id);
const searchText = (text) => text.replace(/\{[^}]*\}/g, ' ').replace(/[“”"]/g, '').toLowerCase(); // (mana symbols and quote marks out)
const doneIn = (lessons) => lessons.filter((each) => done.includes(each.id)).length;
function renderGroupList() {
  const list = $('group-list');
  const focused = document.activeElement?.closest?.('.tut-group')?.dataset.category;
  list.replaceChildren();
  for (const category of groupsShown()) {
    const lessons = lessonsIn(category.id);
    const finished = doneIn(lessons);
    const button = make('button', 'tut-group');
    button.type = 'button';
    button.dataset.category = category.id;
    button.append(make('span', 'tut-group-title', category.title), make('span', `tut-category-count${finished === lessons.length ? ' all' : ''}`, `${finished}/${lessons.length}`));
    button.setAttribute('aria-label', `${category.title}, ${finished} of ${lessons.length} done`);
    button.addEventListener('click', () => showGroup(category.id));
    const item = make('li');
    item.append(button);
    list.append(item);
  }
  markShownGroup();
  if (focused) list.querySelector(`.tut-group[data-category="${focused}"]`)?.focus();
}
function markShownGroup() {
  for (const button of document.querySelectorAll('.tut-group')) button.setAttribute('aria-current', String(!query && button.dataset.category === shownGroup));
}
function showGroup(id) {
  shownGroup = id;
  query = '';
  $('lesson-search').value = '';
  history.replaceState(null, '', `${lessonPath(null)}#${id}`);
  markShownGroup();
  renderPanel();
}
// The right side: the chosen group (or the search's results) as a list of lessons, two columns wide.
function renderPanel() {
  const next = firstOpen();
  const hideDone = $('hide-done').checked;
  const box = $('categories');
  box.replaceChildren();
  const group = make('section', 'tut-category');
  const head = make('div', 'tut-category-head');
  const words = make('div');
  let lessons;
  const category = CATEGORIES.find((each) => each.id === shownGroup);
  if (query) {
    const wanted = searchText(query);
    lessons = LESSONS.filter((each) => searchText(`${each.title} ${each.teaches}`).includes(wanted));
    group.dataset.search = query;
    words.append(make('h2', '', 'Search'), make('p', 'tut-category-blurb', `${lessons.length} ${lessons.length === 1 ? 'lesson' : 'lessons'}`));
    head.append(words);
    group.append(head);
  } else {
    lessons = lessonsIn(category.id);
    const finished = doneIn(lessons);
    group.dataset.category = category.id;
    words.append(make('h2', '', category.title), make('p', 'tut-category-blurb', category.blurb));
    head.append(words, make('span', `tut-category-count${finished === lessons.length ? ' all' : ''}`, `${finished}/${lessons.length}`));
    const meter = make('div', 'tut-meter small');
    const fill = make('span');
    fill.style.width = `${Math.round((finished / lessons.length) * 100)}%`;
    meter.append(fill);
    meter.setAttribute('aria-hidden', 'true');
    group.append(head, meter);
  }
  const shown = hideDone ? lessons.filter((each) => !done.includes(each.id)) : lessons;
  if (!shown.length) group.append(make('p', 'tut-empty', query && !lessons.length ? 'No lessons found.' : 'All done here.'));
  else {
    const list = make('ol', 'tut-lesson-list');
    for (const each of shown) { const item = make('li'); item.append(lessonRow(each, next, Boolean(query))); list.append(item); }
    group.append(list);
  }
  if (!query) { // (the next group, so a group can be followed by the next without going back up)
    const groups = groupsShown();
    const after = groups[groups.findIndex((each) => each.id === shownGroup) + 1];
    if (after) {
      const onward = make('button', 'tut-next-group', `Next group: ${after.title}`);
      onward.type = 'button';
      onward.addEventListener('click', () => { showGroup(after.id); $('categories').scrollIntoView({ block: 'nearest' }); });
      group.append(onward);
    }
  }
  box.append(group);
}
// One lesson in the list: a link to /tutorial/<id> with its picture, title, what it teaches, its kind and level. In search results it also names its group.
function lessonRow(lesson, next, withGroup) {
  const isDone = done.includes(lesson.id);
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
  if (withGroup) text.append(make('span', 'tut-lesson-group', CATEGORIES.find((each) => each.id === lesson.category)?.title ?? ''));
  return link;
}

// ---- one lesson: the Shared view's table ----
let lesson = null;
let state = null;
let hintsShown = 0;
// Every seat a lesson can have: you and an opponent, and at a Commander table of four (cmd-attack-everyone, 2026-12-15) a second and third opponent
const SEATS = ['you', 'opp', 'opp2', 'opp3'];
const SEAT = { you: '1', opp: '2', opp2: '3', opp3: '4' };
const COLOR = { you: 'var(--seat-1)', opp: 'var(--seat-2)', opp2: 'var(--seat-3)', opp3: 'var(--seat-4)' };
const NAME = { you: 'You', opp: 'Opponent', opp2: 'Opponent 2', opp3: 'Opponent 3' };
const playerName = (who) => state?.[who]?.name ?? NAME[who]; // (a lesson can name its players: Ana, Bo and Cy)
const isPlayerId = (id) => SEATS.includes(id);
const CELL = 16; // px: one cell of the plane at a zoom of 1 (the table page's PLANE_CELL_PX)
const yours = makeCardNodes({ onSelect: (uid, event) => clickCard(uid, event), onMenu: (uid, at) => menuFor(uid, { ...at, details: true }) });
const theirs = makeCardNodes({ onSelect: (uid, event) => clickTheirs(uid, event), onMenu: (uid, at) => showDetails(uid, at.element) });
// A card's rules and rulings in the table's details window (src/card-details.js): Details on a right-click menu, or a right-click on a card with nothing to do (theirs)
const rulesLoader = makeRulesLoader();
const rulingsLoader = makeRulingsLoader();
function showDetails(uid, element = null) {
  const card = locate(state, uid)?.card;
  // (info carries the card list's color identity, keywords and stats: without them Details said "Colorless" for every lesson card, 2026-12-17)
  if (card) openCardDetails({ card: view(card), info: { ...view(card), ci: card.ci, k: card.k, pt: card.pt }, loader: rulesLoader, rulingsLoader, returnFocus: element ?? null });
}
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
const toolDocks = createToolDocks({ elements: { players: $('players-panel'), history: $('coach'), keys: $('key-hints'), bar: document.querySelector('#lesson .actions-panel') }, store, key: 'overloaded.tutorialDocks' });

// What a card button shows: only the fields the card drawing reads (the tutorial's own fields, such as eo, mean other things there).
// SICK only when the creature really can't attack yet: a creature with haste (its own or given by another card) shows none, as on the table (shared/zones.mjs, entersSick; Kevin, 2026-12-11: the Raging Goblin had haste and showed SICK).
const view = (card) => ({ uid: card.uid, i: card.i, n: card.n, t: card.t, m: card.m, tapped: card.tapped === true, sick: card.sick === true && isCreature(card) && !(state && has(card, 'haste', battlefield(state))) });

function refuse(reason, element) {
  const line = $('coach-refused');
  line.classList.remove('tut-aim-note');
  setRich(line, reason);
  historyBar?.note(reason, { error: true });
  line.classList.remove('shake');
  void line.offsetWidth; // (starts the shake again)
  line.classList.add('shake');
  // (a refused button shakes; a card doesn't, and nothing gets a red outline: it stayed on the card for good and said nothing, Kevin 2026-12-19: "i dont like the red outlines")
  if (element && !element.classList.contains('card')) { element.classList.remove('tut-no'); void element.offsetWidth; element.classList.add('tut-no'); }
  guide.shake();
  play('poke'); // (a soft no: that move isn't allowed here)
}

function tryAct(action, element = null, { solution = false } = {}) {
  closeCardMenu();
  if (watching && !solution) { refuse('Watching the solution.', element); return false; }
  const check = allowed(state, action, lesson);
  if (!check.ok) { refuse(check.reason, element); return false; }
  const before = state;
  const after = act(before, action, lesson);
  const exits = exitsBetween(before, after); // (where the cards that leave are now: read before the move is drawn)
  const was = tuckNow(before) !== tuckNow(after) ? placesNow() : null; // (a card went under another or came out: the cards glide to their new places)
  state = after;
  $('coach-refused').replaceChildren();
  if (state.done && !watching && !done.includes(lesson.id)) { done = markDone(done, lesson.id); store.set(BOOK.doneKey, writeDone(done)); } // (a shown solution doesn't count)
  renderLesson();
  if (was) glideCards(was);
  showEffects(before, state, exits);
  return true;
}
// What sits under what on each side, and where each battlefield card is in the plane's own pixels (offsetLeft and offsetTop leave out the camera's zoom, a tap's turn
// and any slide): after the move, each card that moved slides from its old place, overshooting a little, as a card put on a stack does. Nothing moves under reduced
// motion or with Effects off.
const tuckNow = (at) => SEATS.filter((who) => at[who]).map((who) => tuckKey(at[who].battlefield)).join('|');
const BOARD_CARDS = '#battlefield > .card, .plane-layer > .card';
const placesNow = () => new Map([...document.querySelectorAll(BOARD_CARDS)].map((card) => [card.dataset.uid, [card.offsetLeft, card.offsetTop]]));
function glideCards(was) {
  if (!effectsMoving()) return;
  for (const card of document.querySelectorAll(BOARD_CARDS)) {
    const old = was.get(card.dataset.uid);
    const dx = old ? old[0] - card.offsetLeft : 0;
    const dy = old ? old[1] - card.offsetTop : 0;
    if (dx || dy) card.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }], { duration: 420, easing: 'cubic-bezier(.2, .9, .3, 1.15)', composite: 'add' }); // (added to a pile's own offset, never in place of it)
  }
}

// The table's effects for a move (src/vfx.js, src/sound.js, src/card-fly.js): a card that dies or is exiled leaves a ghost that flies to its pile, a drawn card flies out of the
// library with the draw sound, a tap clicks. The life flash comes from showLife in renderLesson. All of it is off under reduced motion or with Effects off, as on the table.
const pileButton = (who, zone) => (who === 'you' ? $(`pile-${zone}`) : built?.wraps.opp.querySelector(`.opp-pile[data-zone="${zone}"]`) ?? null);
function exitsBetween(before, after) {
  return SEATS.filter((who) => before[who] && after[who]).flatMap((who) => cardExits(before[who], after[who]).slice(0, MAX_EXITS).map((exit) => ({ ...exit, place: cardPlace(cardEl(who, aliasOf(exit.uid))), pile: exit.to === 'gone' || !['you', 'opp'].includes(who) ? null : pileButton(who, exit.to) }))); // (the other opponents have no piles drawn)
}
function showEffects(before, after, exits) {
  for (const exit of exits) cardExit(exit.place, exit);
  cardExitsShown(exits);
  const had = new Set(before.you.hand.map((card) => card.uid));
  const drawn = after.you.hand.filter((card) => !had.has(card.uid) && before.you.library.some((each) => each.uid === card.uid));
  for (const card of drawn) flyDraw(cardButton(card.uid), $('pile-library'), cardBackUrl('small'));
  // the turn passed: the tables' banner over the table, with the your-turn sound (Kevin, 2026-12-12: "for lessons like "A whole turn" consider using the "your turn" banner from
  // the live tables; the random yourturn sfx did jumpscare me a bit since i had no idea of what to expect")
  if (after.active !== before.active) turnSweep(after.active === 'you' ? $('my-board') : built?.frames.opp ?? $('my-board'), after.active === 'you' ? { mine: true, title: 'Your turn', line: `Turn ${after.turn}` } : { title: 'Opponent’s turn', color: colorOf('opp') });
  // the step changed inside the same turn: a slimmer band over the active player's board with the step's name (Kevin, 2026-12-17). Several steps in one move show the last.
  else if (after.step !== before.step && after.turn === before.turn) {
    const phase = PHASES.find((each) => each.id === PHASE_OF[after.step])?.name ?? '';
    stepSweep(after.active === 'you' ? $('my-board') : built?.frames[after.active] ?? built?.frames.opp ?? $('my-board'), { title: STEP_WORDS[after.step] ?? after.step, phase, color: colorOf(after.active) });
  }
  playMoveSounds(soundsFor(before, after, commanders));
}

// The move's sounds (shared/tutorial/sounds.mjs, Kevin 2026-12-12: sound effects "in every possible scenario"): at most MAX_SOUNDS, a moment apart so each is heard, and the
// lesson's victory sound after them. A commander entering plays the table's commander effect (its sound and burst, as Settings choose). Sound off in Settings means none.
let commanders = new Set(); // (the uids that start in a command zone: set when a lesson opens)
const soundTimers = [];
function playMoveSounds(names) {
  const playOne = (name) => {
    if (name === 'victory') play(TUTORIAL_VICTORY);
    else if (name === 'yourturn') playYourTurn();
    else if (name === 'commander') { const uid = [...commanders].find((each) => battlefield(state).some((card) => card.uid === each)); commanderBurst(uid ? cardEl(locate(state, uid)?.who ?? 'you', aliasOf(uid)) : null, { color: COLOR[locate(state, uid ?? '')?.who ?? 'you'] }); }
    else play(name);
  };
  const moves = names.filter((name) => name !== 'victory').slice(0, MAX_SOUNDS);
  moves.forEach((name, at) => (at ? soundTimers.push(setTimeout(() => playOne(name), at * 130)) : playOne(name)));
  if (names.includes('victory')) soundTimers.push(setTimeout(() => playOne('victory'), moves.length ? 650 : 0));
}
const stopSounds = () => { for (const timer of soundTimers.splice(0)) clearTimeout(timer); };

const sameAction = (a, b) => Boolean(a && b) && JSON.stringify(a) === JSON.stringify({ ...b, ...a }) && Object.keys(b).every((key) => JSON.stringify(a[key]) === JSON.stringify(b[key]));
const cardButton = (uid) => document.querySelector(`#lesson .card[data-uid="${CSS.escape(uid)}"]:not(.tut-stack-card)`);

const tools = () => lesson?.tools ?? []; // (the table's own tools, only in the "Using the table" lessons, 2026-12-17)
function clickCard(uid, event) {
  const want = expected(state, lesson);
  const element = event?.currentTarget ?? cardButton(uid);
  const options = choicesFor(state, uid, tools());
  if (state.choice?.options?.includes(uid) && lesson.kind !== 'locked') { tryAct({ kind: 'keep', ref: uid }, element); return; } // (the legend rule: a click on one of the two keeps it, as its button does)
  if (lesson.kind === 'locked' && tools().length && want?.ref === uid && options.length) { const box = element?.getBoundingClientRect(); menuFor(uid, { x: box ? box.left + box.width / 2 : 200, y: box ? box.top + box.height / 3 : 200, element }); return; } // (a lesson about the table's menus opens the menu, as the table does, instead of doing the step at once)
  if (lesson.kind === 'locked') {
    // a guided lesson: the highlighted card does its step (a spell with a target is aimed); any other card is refused with the step's words
    if (isAimed({ action: want ?? {} }) && want.ref === uid) { startAim(uid, want.kind); return; }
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
  if (options.every(isAimed)) { startAim(uid, options[0].action.kind); return; } // (Cast, or its one ability, is its only move: aim it)
  if (options.length === 1) { tryAct(options[0].action, element); return; }
  const box = element?.getBoundingClientRect();
  menuFor(uid, { x: box ? box.left + box.width / 2 : 200, y: box ? box.top + box.height / 3 : 200, element });
}
// A card of the hand dragged onto the table (Kevin, 2026-12-11: 'i also can't drag cards from my hand like i normally can in shared view'): the same as clicking it, except that
// in a drill a card with several things to do is played or cast (its Play or Cast line), and only casts with a choice still open the menu, at the drop.
// Cards already on the battlefield stay where the lesson puts them, so dragging one does nothing.
function dropFromHand(uid, at) {
  if (!lesson || state.done || locate(state, uid)?.zone !== 'hand') return;
  if (dragMoves()) { dropMove(uid, { to: 'battlefield' }); return; } // (a lesson about moving cards: a drop is Move to, Battlefield)
  if (lesson.kind === 'locked' || lesson.kind === 'quiz') { clickCard(uid); return; }
  const plays = choicesFor(state, uid).filter((option) => option.action.kind === 'play' || option.action.kind === 'cast');
  if (plays.length && plays.every(isAimed)) { startAim(uid); return; } // (a spell with a target: aim it from where it was dropped)
  if (plays.length === 1) { tryAct(plays[0].action, cardButton(uid)); return; }
  if (!plays.length) { clickCard(uid); return; }
  const card = locate(state, uid)?.card;
  openCardMenu({ title: card?.n ?? 'Card', items: plays.map((option, index) => ({ id: String(index), label: option.label, ...lineLook(option, card) })), x: at.x, y: at.y, around: cardButton(uid), words: richWords, onPick: (id) => tryAct(plays[Number(id)].action, cardButton(uid)) });
}
// In a guided lesson, Cast (or an ability, or Attack) that isn't the step is refused with the step's words, as a click on the wrong card is; it used to start the
// arrow and say nothing (Kevin, 2026-12-17). A drill keeps it: casting is a move worth trying there.
function aimOrRefuse(uid, kind, element) {
  const want = lesson.kind === 'locked' ? expected(state, lesson) : null;
  if (lesson.kind === 'locked' && !(want && want.ref === uid && want.kind === kind && (isAimed({ action: want }) || kind === 'attack'))) { refuse(want ? lesson.steps[state.at].say : 'Lesson done.', element); return; }
  startAim(uid, kind);
}
// The card menu's lines on a dotted arc beside the card (Kevin, 2026-12-19: design E2 of the card menu canvas; src/menu-arc.js), each with an icon and a colour for
// its kind of move (mana in its own colour) and the key that does it here (E or Q taps, A attacks, V shows the details: keyOnCard).
const LOOKS = { play: ['land', '#c9b27c'], cast: ['cast', '#b48cff'], attack: ['attack', '#ff7a6e'], block: ['block', '#6fb7ff'], equip: ['equip', '#e2c16f'], counter: ['counter', '#7fd3c8'], copy: ['copy', '#c3c6d1'], move: ['move', '#a8adbd'], details: ['details', '#c3c6d1'] };
const MANA_TONES = { W: '#f3e7b5', U: '#8ec5f0', B: '#c2b0d6', R: '#f3a083', G: '#5fd896', C: '#cbc2bf' };
function lineLook(option, card) {
  const { kind, mana, to } = option.action;
  const keys = kind === 'attack' ? ['attack'] : tapsIt(state, option) ? ['tap'] : undefined; // (Attack taps the creature too, but A is its key)
  if (kind === 'tap') return { glyph: card?.sacMana ? 'sacrifice' : 'tap', tone: MANA_TONES[mana ?? card?.mn?.[0]] ?? '#d9b45f', keys };
  if (kind === 'activate') return { glyph: /\{T\}/.test(card?.ability?.cost ?? '') ? 'tap' : 'ability', tone: '#ffa463', keys };
  if (kind === 'move' && to === 'graveyard' && !option.under) return { glyph: 'discard', tone: '#ff8f87' };
  const [glyph, tone] = LOOKS[kind] ?? LOOKS.move;
  return { glyph, tone, keys };
}
// (mana symbols in "Tap for {G}"; an ability whose whole cost is {T} shows the tap icon in front, so its words leave out "{T}:", as the canvas design did)
const richWords = (element, item) => { const words = item.glyph === 'tap' ? item.label.replace(/^\{T\}:\s*/, '') : item.label; if (SYMBOL.test(words)) setRich(element, words); else element.textContent = words; };
function menuFor(uid, { x, y, element, details = false, only = null }) {
  const options = choicesFor(state, uid, tools()).filter((option) => !only || only(option)); // (only: the tap key's lines, keyOnCard)
  if (!options.length) { if (details) showDetails(uid, element); return; }
  const card = locate(state, uid)?.card;
  const items = [];
  options.forEach((option, index) => { // (a line with "under" goes in a submenu of that name, as the table's Move to)
    if (aimsInMenu(option)) return;
    const line = { id: String(index), label: option.label, ...lineLook(option, card) };
    if (!option.under) { items.push(line); return; }
    let head = items.find((item) => item.label === option.under && item.items);
    if (!head) { head = { id: `under:${option.under}`, label: option.under, items: [], glyph: LOOKS.move[0], tone: LOOKS.move[1] }; items.push(head); }
    head.items.push(line);
  });
  // one aiming line for each kind of aimed move, first (then the target is chosen with the arrow). Both can be there: in the Attackers step, Prodigal Pyromancer
  // attacks or pings (only the first was offered before 2026-12-19)
  const aimKinds = [...new Set(options.filter(aimsInMenu).map((option) => option.action.kind))];
  items.unshift(...aimKinds.map((kind) => ({ id: `aim:${kind}`, label: kind === 'activate' ? abilityWords(card) : kind === 'attack' ? 'Attack' : kind === 'equip' ? 'Equip' : 'Cast', ...lineLook({ action: { kind, ref: uid } }, card) })));
  if (details) items.push({ id: 'details', label: 'Details', glyph: LOOKS.details[0], tone: LOOKS.details[1], keys: ['view'] }); // (a right-click, as on the table: the card's rules)
  openCardMenu({ title: card?.n ?? 'Card', items, x, y, returnFocus: element, around: element, words: richWords, onPick: (id) => (id === 'details' ? showDetails(uid, element) : id.startsWith('aim:') ? aimOrRefuse(uid, id.slice(4), element) : tryAct(options[Number(id)].action, element)) });
  const lines = document.querySelectorAll('.card-menu [role="menuitem"]');
  aimKinds.forEach((kind, index) => { if (lines[index]) lines[index].dataset.aim = kind; }); // (the aiming lines come first: a check finds one by its kind)
}
function clickTheirs(uid, event) {
  const want = expected(state, lesson);
  const element = event?.currentTarget ?? cardButton(uid);
  if (lesson.kind === 'locked' && want) refuse(lesson.steps[state.at].say, element);
  else refuse('That is their card. Target it from your spell.', element);
}

// Extra marks the card drawing doesn't have: power and toughness now, damage, counters, what an Equipment or Aura is on, a number for twins.
function decorate(button, card) {
  for (const old of button.querySelectorAll(':scope > .tut-mark')) old.remove();
  const add = (className, text) => { const mark = make('span', `tut-mark ${className}`, text); button.append(mark); return mark; };
  const onField = locate(state, card.uid)?.zone === 'battlefield';
  if (isCreature(card) && onField) {
    const now = statsNow(state, card.uid);
    const changed = card.pt && `${now.power}/${now.toughness}` !== card.pt;
    // damage shows as the toughness left, in red (Kevin, 2026-12-12: "consider dropping the P/T where it says 3/1 and the 1 side is red"; by the rules the toughness stays 3
    // and the damage is marked on it, rule 120.6, so the "2 damage" tag stays beside it)
    const pt = add(`tut-pt${changed ? ' changed' : ''}`, `${now.power}/`);
    const left = make('span', card.dm ? 'tut-pt-hurt' : '', String(card.dm ? now.toughness - card.dm : now.toughness));
    pt.append(left);
  }
  if (isPlaneswalker(card) && onField) { const mark = add('tut-pt tut-loyalty', String(loyaltyOf(card))); mark.title = 'Loyalty'; } // (306.5c: its loyalty; damage to it removes loyalty, 120.3c)
  if (card.dm) add('tut-dmg', `${card.dm} damage`);
  // +1/+1 and -1/-1 counters (2026-12-16: wither and the counters lesson; view() gives the card drawing no counters, so its chips never showed here)
  if (onField) for (const [key, label, kind] of [['p', '+1/+1', 'plus'], ['m', '-1/-1', 'minus']]) if (card.ct?.[key] > 0) { const mark = add(`tut-counter ${kind}`, `${label} \u00d7${card.ct[key]}`); mark.title = `${card.ct[key]} ${label} counter${card.ct[key] > 1 ? 's' : ''}`; }
  const twin = onField ? twinNumber(state, card.uid) : 0;
  if (twin) add('tut-twin', String(twin)); // (two cards with one name: the menus and the damage panel say "Hill Giant 2")
  // (attacking and blocking are drawn by the combat lanes and Block arrows, as on the table: src/combat-lanes.js gives the cards .attacking and .blocking)
  // an Equipment or Aura under the card it is on gets the strip that shows of it (an arrow from it starts there: arrowEl); one on another player's card says what it is on
  button.querySelector(':scope > .tut-peek')?.remove();
  const who = onField ? locate(state, card.uid)?.who : null;
  if (who && tuckedOn(card, state[who].battlefield)) { const peek = make('span', 'tut-peek'); peek.dataset.side = tuckSide(who); peek.setAttribute('aria-hidden', 'true'); button.append(peek); }
  else if (card.att) add('tut-att', `On ${locate(state, card.att)?.card.n ?? ''}`);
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
// At a table of four the opponents' life pills hang under their homes, in the commons, over the lane where your attackers step out: there the commons is taller, so
// an attacker that steps out stops short of the pills (2026-12-21: the Baloth covered Bo's pill in Stop the leader, and a Control Magic covered it in A loan from Bo).
const POD_COMMONS = 9;
// Kevin, 2026-12-21, on the table of four: "make the four pod scenarios opponent's boards less square and more centered to the whole table ... i dont like how shifted to the
// left of my pov they are." So the plane is wider, your home sits in its middle, and the opponents' homes share its whole width above it (they stopped short of the column over
// your piles, kept free for the floating stack, which goes left of your home instead: placeOpponents). They start lower, clear of the Game history bar at the top right.
const POD_COLS = 114;
const POD_TOP = 3;
const STEP_OUT = 4; // rows an attacker moves toward the middle
const PILE_AREA = { exile: 'exile', command: 'cmd', library: 'library', graveyard: 'graveyard' }; // (the grid areas of game-shell.css)
function planeFor(use) {
  const places = Math.max(minPlaces(), ...['you', 'opp'].flatMap((who) => [use[who].lands, use[who].others]));
  const homeW = places * (CARD_ROWS + GAP) + 4;
  const lines = (who) => Math.max(use[who].lands && use[who].others ? 2 : 1, Math.ceil(use[who].piles.length / 2));
  const homeH = (who) => 2 + lines(who) * LINE_H - GAP;
  const pod = use.pod > 2;
  const homeX = pod ? Math.floor((POD_COLS - homeW) / 2) : 1 + PILE_W + 1;
  const commonsH = pod ? POD_COMMONS : COMMONS;
  const oppY = pod ? POD_TOP : 1; const youY = oppY + homeH('opp') + commonsH;
  return {
    minPlaces: minPlaces(),
    cols: pod ? POD_COLS : homeX + homeW + 1 + PILE_W + 1,
    rows: youY + homeH('you') + 1,
    commons: { y: oppY + homeH('opp'), h: commonsH },
    opp: { lines: lines('opp'), piles: use.opp.piles, home: { x: homeX, y: oppY, w: homeW, h: homeH('opp') }, pileBox: { x: 1, y: oppY, w: PILE_W, h: homeH('opp') } },
    you: { lines: lines('you'), piles: use.you.piles, home: { x: homeX, y: youY, w: homeW, h: homeH('you') }, pileBox: { x: homeX + homeW + 1, y: youY, w: PILE_W, h: homeH('you') } },
  };
}
let PLANE = null;
// One table for every lesson (Kevin, 2026-12-12: "the table looks so different every lesson. i'd rather the table look consistent"; he picked "same size, fewer boxes"):
// both homes LINE_PLACES wide with two lines, so the table and its cards are the same size in every lesson; Library and Graveyard always, in the same places; Exile and
// Command only in a lesson that uses them, in the pile column's second row, where they move nothing else. (It replaces a table sized for each lesson, log entry 538.)
const ALWAYS_PILES = ['library', 'graveyard'];
// A table of three or four has one more place in a line, so your home is not much narrower than the row of opponents above it. Its plane is wider and taller too (POD_COLS, POD_COMMONS).
function fixedTable(used) {
  const pod = SEATS.filter((who) => who === 'you' || who === 'opp' || lesson.setup?.[who]).length;
  const places = pod > 2 ? LINE_PLACES + 1 : LINE_PLACES;
  return { pod, ...Object.fromEntries(['you', 'opp'].map((who) => [who, { lands: places, others: places, piles: PILES.filter((zone) => ALWAYS_PILES.includes(zone) || used[who].piles.includes(zone)) }])) };
}
const FACING = { you: 0, opp: 2 }; // the opponent sits across the table: their cards face them, as in the Shared view

// Each player's other permanents in a line toward the middle of the table and lands in a line behind, centered in the home. A line too long for the home
// (a puzzle with six lands) steps its cards closer, so it stays inside: at six, untapped cards still don't touch.
function linePlaces(cards, y, home, who = 'you') {
  const fits = cards.length * CARD_ROWS + Math.max(0, cards.length - 1) * GAP <= home.w;
  const step = fits || cards.length < 2 ? CARD_ROWS + GAP : Math.max(3, Math.floor((home.w - CARD_ROWS) / (cards.length - 1)));
  const width = cards.length ? (cards.length - 1) * step + CARD_ROWS : 0;
  const x0 = home.x + Math.max(0, Math.floor((home.w - width) / 2));
  // (a card turned sideways when tapped reaches 3 cells past its right edge, or past its left edge on an opponent's side, which faces the other way: in a squeezed
  // line, which fills the home, the cards sit at the side that keeps the last one inside. 2026-12-19: Every mana counts tapped seven Mountains and the last stuck out)
  const offset = fits || cards.length < 2 ? Math.floor((CARD_ROWS - CARD_COLS) / 2) : who === 'you' ? 0 : CARD_ROWS - CARD_COLS;
  return cards.map((card, index) => [card.uid, { col: x0 + index * step + offset, row: y }]);
}
function planeCells(who) {
  const { home } = PLANE[who];
  const field = state[who].battlefield;
  const free = field.filter((card) => !tuckedOn(card, field)); // (an Equipment or Aura on a card of this side sits under it, not in a line: shared/tutorial/tucked.mjs)
  const lands = free.filter(isLand);
  const others = free.filter((card) => !isLand(card));
  const toMiddle = who === 'you' ? -1 : 1; // (your home is at the bottom: the middle of the table is up)
  const nearRow = who === 'you' ? home.y + 1 : home.y + home.h - 1 - CARD_ROWS;
  const farRow = nearRow - toMiddle * (CARD_ROWS + GAP);
  // (a home of one line holds a side that has only lands or only other permanents: they go in it)
  const cells = PLANE[who].lines === 1 ? new Map(linePlaces(free, nearRow, home, who)) : new Map([...linePlaces(others, nearRow, home, who), ...linePlaces(lands, farRow, home, who)]);
  for (const card of others) if (state.combat?.attacks[card.uid]) { const cell = cells.get(card.uid); cells.set(card.uid, { ...cell, row: cell.row + toMiddle * STEP_OUT }); }
  for (const [uid, cell] of tuckCells(field, cells, { side: tuckSide(who), facing: FACING[who] ?? 2 })) cells.set(uid, cell); // (1 cell out from the card it is on, so it goes with an attacker too)
  return cells;
}
// The side an attached card peeks out from: yours from Settings, Attachments (the tables' setting, kept in this browser), the opponent's the default, Top
const tuckSide = (who) => (who === 'you' ? attachSide() : 'top');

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
  for (const who of SEATS) {
    const frame = make('div', `plane-home${who === 'you' ? ' mine' : ''}`);
    frame.style.setProperty('--seat-color', COLOR[who]);
    frame.dataset.facing = String(FACING[who]);
    frame.dataset.name = NAME[who];
    frames[who] = frame;
  }
  homes.append(commons, frames.you, frames.opp, frames.opp2, frames.opp3);
  const layer = make('div', 'plane-layer battlefield plane-keep');
  layer.dataset.owner = 'opp';
  layer.dataset.facing = String(FACING.opp);
  layer.style.setProperty('--seat-color', COLOR.opp);
  // the life pills: in the strip between the homes, each beside its player's piles, and upright for both (a turned "20" reads as "0Z")
  const centre = make('div', 'plane-centre plane-keep');
  const pills = {};
  const pillBoxes = {};
  const counterBoxes = {};
  for (const who of SEATS) {
    const pill = make('div', `plane-pill tut-pill${who === 'you' ? ' mine' : ''}`);
    pillBoxes[who] = pill;
    const lifeBox = make('span', 'plane-pill-lifebox');
    const number = make('span', 'plane-pill-life num');
    number.id = `${who}-life`;
    lifeBox.append(number);
    if (who === 'you') for (const sign of [-1, 1]) { // (the table's life buttons, shown only in a lesson with the life tool)
      const button = make('button', 'plane-life-step tut-life-step', sign < 0 ? '−' : '+');
      button.type = 'button'; button.dataset.delta = String(sign); button.hidden = true;
      button.setAttribute('aria-label', `${sign < 0 ? 'Lose' : 'Gain'} 1 life`);
      button.addEventListener('click', (event) => tryAct({ kind: 'life', delta: sign }, event.currentTarget));
      if (sign < 0) lifeBox.prepend(button); else lifeBox.append(button);
    }
    const counterBox = make('span', 'plane-counters'); // (poison, as on the table's pill: shared/player-counters.mjs chips, 2026-12-16)
    counterBoxes[who] = { box: counterBox, chips: mountCounterChips(counterBox) };
    pill.append(make('span', 'plate-dot'), make('span', 'tut-pill-name', NAME[who]), lifeBox, counterBox);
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
  const float = make('div', 'tut-float'); // (the spells on the stack and the one being aimed, floating over the table: renderFloat)
  float.hidden = true;
  centre.append(float);
  board.append(wraps.you, wraps.opp, centre);
  built = { layer, pills, frames, oppPiles, commons, pillBoxes, counterBoxes, wraps, oppZones, float };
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
    // each life pill in its own player's row, beside their home, at the end of the pile column nearest the middle: the opponent's at the bottom of theirs (left), yours
    // at the top of yours (right), with the piles at the far end (Kevin, 2026-12-21, "the layout of the player healths": both pills sat in the strip between the
    // homes, one at each end, so neither read as part of its player's side). Placed by the home's edge, since a pill keeps its size as the camera zooms.
    // (a column with two rows of piles, Exile or Command in use, has no room for the pill: it goes just past the column's end, in the commons, still against its home)
    const full = piles.length > 2;
    placePill(who, { x: pileBox.x + pileBox.w / 2, y: who === 'you' ? home.y : home.y + home.h, edge: (who === 'you') === !full ? 'top' : 'bottom' });
    if (who === 'you') { // (the float: beside the opponent's home, above your pile column, a place no lesson puts anything)
      built.float.style.left = `${((pileBox.x + pileBox.w / 2) / PLANE.cols) * 100}%`;
      built.float.style.top = `${((PLANE.opp.home.y + PLANE.opp.home.h / 2) / PLANE.rows) * 100}%`;
      built.float.style.width = `${(FLOAT_COLS / PLANE.cols) * 100}%`;
    }
    const grid = who === 'you' ? $('piles-section') : built.oppZones;
    const areas = piles.map((zone) => PILE_AREA[zone]);
    const rows = [];
    const partners = (lesson.setup?.[who]?.command ?? []).length > 1; // (two commanders, partners: their place spans both columns, or the second pushed the Graveyard aside, 2026-12-17)
    for (let at = 0; at < areas.length; at += 2) rows.push(`"${areas[at]} ${areas[at + 1] ?? (areas[at] === 'cmd' && partners ? 'cmd' : '.')}"`);
    grid.style.gridTemplateAreas = rows.join(' ') || 'none';
    const pieces = who === 'you'
      ? [...grid.querySelectorAll('.pile-slot')].map((slot) => [slot, slot.querySelector('[data-zone]')?.dataset.zone]).concat([[$('command-zone'), 'command']])
      : [...grid.querySelectorAll('.opp-pile')].map((button) => [button, button.dataset.zone]).concat([[grid.querySelector('.opp-command-zone'), 'command']]);
    for (const [element, zone] of pieces) element.classList.toggle('tut-unused', !piles.includes(zone));
  }
  placeOpponents();
}
// A life pill at a point of the plane (cells): edge 'top' hangs it below the point, 'bottom' stands it on the point (tutorial.css).
function placePill(who, { x, y, edge }) {
  const pill = built.pillBoxes[who];
  pill.style.left = `${(x / PLANE.cols) * 100}%`;
  pill.style.top = `${(y / PLANE.rows) * 100}%`;
  pill.dataset.edge = edge;
}
// A table of three or four (cmd-attack-everyone): the opponents' homes side by side across the top of the plane, each with its life pill under it,
// and the first opponent's pile column left out (their piles are empty there; test-tutorial-lessons.mjs checks that the others hold no cards).
function placeOpponents() {
  const foes = SEATS.filter((who) => who !== 'you' && (who === 'opp' || lesson.setup?.[who]));
  const show = (element, on) => { element.style.display = on ? '' : 'none'; };
  for (const who of ['opp2', 'opp3']) { show(built.frames[who], foes.includes(who)); show(built.pillBoxes[who], foes.includes(who)); }
  show(built.wraps.opp, foes.length === 1);
  for (const who of SEATS) {
    built.frames[who].dataset.name = playerName(who);
    built.pillBoxes[who].dataset.name = playerName(who);
    built.pillBoxes[who].title = `${playerName(who)}: life`;
    built.pillBoxes[who].querySelector('.tut-pill-name').textContent = playerName(who);
  }
  if (foes.length === 1) return;
  // (your pill stays where it is at a table of two: at the top of your pile column, beside your home. Until 2026-12-21 it sat alone in the empty column left of your home)
  const gap = 2;
  const w = Math.floor((PLANE.cols - 2 - gap * (foes.length - 1)) / foes.length);
  foes.forEach((who, index) => {
    const home = { x: 1 + index * (w + gap), y: PLANE.opp.home.y, w, h: PLANE.opp.home.h };
    PLANE[who] = { ...PLANE.opp, piles: [], home };
    area(built.frames[who], home);
    placePill(who, { x: home.x + home.w / 2, y: home.y + home.h, edge: 'top' }); // (under its home, as the name plate of that home)
  });
  // the floating stack: left of your home, where no lesson puts anything at this table (above your piles, its place at a table of two, is Cy's home here)
  const { home } = PLANE.you;
  built.float.style.left = `${((home.x - 2 - FLOAT_COLS / 2) / PLANE.cols) * 100}%`;
  built.float.style.top = `${((home.y + home.h / 2) / PLANE.rows) * 100}%`;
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
  else if (want.kind === 'life') element = document.querySelector(`.tut-life-step[data-delta="${want.delta}"]`);
  else if (want.kind === 'library') element = $('pile-library');
  else if (want.kind === 'token') element = $('battlefield');
  else if (want.kind === 'scry' || want.kind === 'surveil') element = document.querySelector(`#keep button[data-choice="${want.kind === 'scry' ? (want.bottom?.length ? 'bottom' : 'top') : (want.grave?.length ? 'graveyard' : 'top')}"]`);
  else if (want.kind === 'keep') element = document.querySelector(`#keep button[data-ref="${CSS.escape(want.ref)}"]`);
  else if (want.kind === 'look') { element = document.querySelector(`.tut-spot[data-part="${want.part}"]`); document.querySelector(`.tut-part-shape[data-part="${want.part}"]`)?.classList.add('tut-target'); } // (a part of the card in a study lesson: its click area, and its outline glows)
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
  const row = (who) => ({ uid: who, seat: SEAT[who], color: COLOR[who], name: playerName(who), mine: who === 'you', life: state[who].life, active: state.active === who, next: state.active !== who, focused: false, clickable: false,
    status: { short: '', long: '' }, commanders: [], hand: state[who].hand.length, library: state[who].library.length, chips: chipEntries(state[who].poison ? { poison: state[who].poison } : {}), summary: '' });
  playersPanel.update([...playersOf(state).filter((who) => who !== 'you').map(row), row('you')]);
}

// The table's mana box (src/mana-pool.js), showing the lesson engine's pool: mana a tap adds glows as on the table, and a click on a symbol is put back, since the engine's
// pool is what pays for a spell. It keeps its fold and place in a store of its own, so a lesson never changes where the box sits on the real table.
// (open on a wide screen; folded in a narrow one, where open it covers the coach)
const lessonStore = (() => { const kept = new Map([['overloaded.manaFolded', matchMedia('(min-width: 1000px)').matches ? '0' : '1']]); return { get: (key) => kept.get(key) ?? null, set: (key, value) => kept.set(key, String(value)), remove: (key) => kept.delete(key) }; })();
// (it moves only over the board: the rail on the right of a wide window and the coach below a narrow one are kept free)
const dockRoom = () => { const dock = document.querySelector('.tool-dock[data-dock="rail"]'); if (!dock || !document.body.classList.contains('tut-in-lesson')) return { right: 0, bottom: 0 }; const box = dock.getBoundingClientRect(); const below = box.top > window.innerHeight / 2; return { right: below ? 0 : box.width, bottom: below ? box.height : 0 }; };
const manaBox = mountManaPool({ parent: $('lesson'), store: lessonStore, room: dockRoom });
let syncingPool = false;
function renderPool() {
  if (!state) return;
  const want = state.you.pool ?? {};
  const have = manaBox.pool();
  const more = {}; const less = {};
  for (const color of POOL_COLORS) { const gap = (want[color] ?? 0) - (have[color] ?? 0); if (gap > 0) more[color] = gap; else if (gap < 0) less[color] = -gap; }
  syncingPool = true;
  manaBox.take(less); manaBox.add(more);
  syncingPool = false;
}
// The table's Game history bar (src/history-bar.js) in place of the coach's old "What happened" list: the lesson's moves, each with the turn it was made on, and the lesson's
// refusals in its Messages tab. Its lines may hold mana symbols ({R}), drawn as on the rest of the page.
const historyRoot = document.createElement('section');
historyRoot.id = 'history-bar'; historyRoot.className = 'history-panel'; historyRoot.setAttribute('aria-label', 'Game history');
$('lesson').append(historyRoot);
let historyBar = null; // (made when the first lesson opens, placed by placeHistory: the floating bar reads its place once, when it is made)
// Where it starts: the top right corner of the board, just under the top bar, which is empty in every lesson (the bar's own place, a little lower, covered the
// opponent's second card in a narrow window). Worked out when the first lesson has opened and the rail or the coach is in place.
function makeHistoryBar() {
  if (historyBar) return;
  const room = dockRoom();
  const free = window.innerHeight - room.bottom - 40 - 2 * MARGIN; // (40: about the folded bar's height)
  const top = ($('game-bar')?.getBoundingClientRect().bottom ?? 0) + 6;
  lessonStore.set('tutorial.historyBar', writePlace({ dock: 'right', fx: 1, fy: free > 0 ? Math.min(1, Math.max(0, (top - MARGIN) / free)) : 0 }));
  historyBar = mountHistoryBar({ root: historyRoot, store: lessonStore, key: 'tutorial.historyBar', room: dockRoom });
}
let historyLines = []; // { turn, text }, one for each line of state.log
function renderHistory() {
  if (state.log.length < historyLines.length || state.log.slice(0, historyLines.length).some((text, index) => text !== historyLines[index].text)) historyLines = []; // (a new lesson, or Reset)
  for (const text of state.log.slice(historyLines.length)) historyLines.push({ turn: state.turn, text });
  historyBar?.set(historyLines.map((line) => ({ ...line, mine: true })));
  for (const text of historyRoot.querySelectorAll('.history-row .history-text')) if (SYMBOL_IN.test(text.textContent)) setRich(text, text.textContent);
}
const SYMBOL_IN = /\{[^}]+\}/;
manaBox.listen(() => { if (!syncingPool && lesson) queueMicrotask(renderPool); });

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

// The legend rule (704.5j, 2026-12-16): two legendary permanents with one name on your side, and you choose which stays. Nothing else can happen until you do,
// so the panel shows one button per card ("Isamaru 1", numbered as on the cards) and both cards glow; a click on either card keeps it too.
// The same panel asks the other choices made in the middle of a spell (2026-12-16): ward's payment (702.21a: "Pay {2}" once the mana is tapped, or let the
// spell be countered) and scry (701.22a: the top card shown, kept on top or put on the bottom).
const choiceButton = (label, key, action) => { const button = make('button', 'secondary', label); button.type = 'button'; button.dataset.choice = key; button.addEventListener('click', () => tryAct(action, button)); return button; };
function renderKeep() {
  const box = $('keep');
  const choice = state.choice ?? null;
  for (const old of document.querySelectorAll('.tut-keep-card')) old.classList.remove('tut-keep-card');
  box.hidden = !choice;
  box.replaceChildren();
  box.dataset.kind = choice?.kind ?? '';
  if (!choice) return;
  if (choice.kind === 'ward') {
    box.append(make('p', 'tut-assign-title', `Pay {${choice.cost}} for ward?`), make('p', 'tut-assign-total', 'Tap lands first. If not, it’s countered.'));
    setRich(box.firstChild, `Pay {${choice.cost}} for ward?`);
    box.append(choiceButton('Pay', 'pay', { kind: 'ward', pay: true }), choiceButton('Don’t pay', 'decline', { kind: 'ward', pay: false }));
    requestAnimationFrame(() => box.scrollIntoView({ block: 'nearest' }));
    return;
  }
  if (choice.kind === 'scry' || choice.kind === 'surveil') { // (surveil, 701.25a: the same panel, with the graveyard instead of the bottom)
    const top = state.you.library.find((card) => card.uid === choice.cards[0]);
    box.append(make('p', 'tut-assign-title', `${choice.kind === 'scry' ? 'Scry' : 'Surveil'} ${choice.cards.length}: ${top?.n ?? ''}`));
    if (top?.i) { const picture = make('img', 'tut-scry-card'); picture.src = imageUrl(top.i, 'normal'); picture.alt = top.n; picture.width = 244; picture.height = 340; box.append(picture); }
    if (choice.kind === 'scry') box.append(choiceButton('Keep on top', 'top', { kind: 'scry', bottom: [] }), choiceButton('Put on the bottom', 'bottom', { kind: 'scry', bottom: choice.cards }));
    else box.append(choiceButton('Keep on top', 'top', { kind: 'surveil', grave: [] }), choiceButton('Put in the graveyard', 'graveyard', { kind: 'surveil', grave: choice.cards }));
    requestAnimationFrame(() => box.scrollIntoView({ block: 'nearest' }));
    return;
  }
  const short = (locate(state, choice.options[0])?.card.n ?? '').split(',')[0];
  box.append(make('p', 'tut-assign-title', `Keep which ${short}?`), make('p', 'tut-assign-total', 'The other goes to the graveyard.'));
  for (const uid of choice.options) {
    const button = make('button', 'secondary', `Keep ${short} ${twinNumber(state, uid)}`); // ("Keep Isamaru 1": the number on the card; the full name made each button two lines)
    button.type = 'button'; button.dataset.ref = uid;
    button.addEventListener('click', () => tryAct({ kind: 'keep', ref: uid }, button));
    box.append(button);
    cardButton(uid)?.classList.add('tut-keep-card');
  }
  requestAnimationFrame(() => box.scrollIntoView({ block: 'nearest' }));
}

// A study lesson (Read a card, 2026-12-15): the lesson's card shown large over the table, with a click area on each of its parts (lesson.study.parts, measured on the
// picture in percent: a box, or points for a part that isn't a box). A click is the action { kind: 'look', part } and goes through the same gate as any move, so a
// guided step refuses the wrong part with its words. The outlines and the lines to the labels are one SVG over the card, drawn exactly on the measured edges
// (Kevin: "The boxes are not organized well and overlap"); each click area is an invisible button cut to its part's shape. A part found keeps its outline, its label
// beside the card and the line from the label to it. The table under it is dimmed.
const SVG_NS = 'http://www.w3.org/2000/svg';
const partPoints = (part) => part.points ?? ((x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]])(...part.box);
function partBounds(part) {
  const points = partPoints(part);
  const xs = points.map(([x]) => x), ys = points.map(([, y]) => y);
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
}
// The line from a part's label (at the card's edge, at the label's height) to the part: straight across when the label is level with it, else across to
// above or below the part's middle and then down or up to it.
function leaderPoints(part) {
  const edge = part.label.side === 'left' ? -1.5 : 101.5; // (starts just outside the card, under the label's own line, so the two never show a gap between them)
  const at = part.label.at;
  const box = partBounds(part);
  if (at >= box.top && at <= box.bottom) return [[edge, at], [part.label.side === 'left' ? box.left : box.right, at]];
  const middle = (box.left + box.right) / 2;
  return [[edge, at], [middle, at], [middle, at < box.top ? box.top : box.bottom]];
}
const pointsText = (points) => points.map(([x, y]) => `${x},${y}`).join(' ');
function renderStudy() {
  const board = $('my-board');
  let box = board.querySelector(':scope > .tut-study');
  if (!lesson.study) { box?.remove(); return; }
  if (!box || box.dataset.lesson !== lesson.id) {
    box?.remove();
    box = make('div', 'tut-study');
    box.dataset.lesson = lesson.id;
    const card = make('div', 'tut-study-card');
    const known = lesson.cards[lesson.study.card];
    const picture = make('img');
    picture.src = imageUrl(known.i, 'large'); picture.alt = lesson.study.card; picture.width = 488; picture.height = 680;
    const lines = document.createElementNS(SVG_NS, 'svg');
    lines.setAttribute('class', 'tut-study-lines');
    for (const [name, value] of Object.entries({ viewBox: '0 0 100 100', preserveAspectRatio: 'none', width: '100%', height: '100%', fill: 'none', 'aria-hidden': 'true' })) lines.setAttribute(name, value);
    card.append(picture, lines);
    for (const part of lesson.study.parts) {
      const shape = document.createElementNS(SVG_NS, 'polygon');
      shape.setAttribute('class', 'tut-part-shape');
      shape.setAttribute('points', pointsText(partPoints(part)));
      shape.setAttribute('fill', 'none');
      shape.dataset.part = part.id;
      const leader = document.createElementNS(SVG_NS, 'polyline');
      leader.setAttribute('class', 'tut-part-leader');
      leader.setAttribute('points', pointsText(leaderPoints(part)));
      leader.setAttribute('fill', 'none');
      leader.dataset.part = part.id;
      lines.append(leader, shape);
      const bounds = partBounds(part);
      const spot = make('button', 'tut-spot');
      spot.type = 'button';
      spot.dataset.part = part.id;
      spot.setAttribute('aria-label', part.tag.replace(/\{[^}]*\}/g, '').replace(/:\s*$/, ''));
      spot.style.cssText = `left: ${bounds.left}%; top: ${bounds.top}%; width: ${bounds.right - bounds.left}%; height: ${bounds.bottom - bounds.top}%;`;
      if (part.points) spot.style.clipPath = `polygon(${part.points.map(([x, y]) => `${(((x - bounds.left) / (bounds.right - bounds.left)) * 100).toFixed(2)}% ${(((y - bounds.top) / (bounds.bottom - bounds.top)) * 100).toFixed(2)}%`).join(', ')})`; // (the click area has the part's own shape)
      spot.addEventListener('click', () => tryAct({ kind: 'look', part: part.id }, spot));
      for (const [on, off] of [['pointerenter', 'pointerleave'], ['focus', 'blur']]) {
        spot.addEventListener(on, () => shape.classList.add('hover'));
        spot.addEventListener(off, () => shape.classList.remove('hover'));
      }
      const tag = make('span', `tut-spot-tag ${part.label.side}`);
      tag.dataset.part = part.id;
      tag.append(rich(part.tag));
      tag.style.top = `${part.label.at}%`;
      card.append(spot, tag);
    }
    box.append(card);
    board.append(box);
  }
  const looked = new Set(state.looked ?? []);
  for (const element of box.querySelectorAll('.tut-spot, .tut-part-shape, .tut-part-leader')) element.classList.toggle('found', looked.has(element.dataset.part));
  for (const tag of box.querySelectorAll('.tut-spot-tag')) tag.classList.toggle('shown', looked.has(tag.dataset.part));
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

// ---- the table's stack window, target arrows and combat lanes (Kevin, 2026-12-11: "you aren't using the many features the shared tables have like targeting arrows, attacking arrows") ----
// They draw what the lesson's engine holds: its stack (item 0 on top, 405.2), each spell's target, the attacks and the blocks. The table's modules name cards 'c12' and players by id
// (shared/target-arrows.mjs); a lesson's cards are named 'bears' or 'goblin', so each gets a stand-in 'cN' here, and cardEl turns it back into the card on the page.
const alias = new Map(); const aliasBack = new Map();
const aliasOf = (uid) => { if (!alias.has(uid)) { const name = `c${alias.size + 1}`; alias.set(uid, name); aliasBack.set(name, uid); } return alias.get(uid); };
function cardEl(owner, name) {
  const uid = aliasBack.get(name);
  if (!uid) return null;
  const floating = built?.float.querySelector(`.tut-float-card[data-uid="${CSS.escape(uid)}"]:not(.leaving)`);
  if (floating) return floatAnchor(floating); // (a spell on the stack or being aimed: its floating card, or the strip that shows of it)
  return owner === 'you' ? document.querySelector(`#battlefield > .card[data-uid="${CSS.escape(uid)}"]`) : built?.layer.querySelector(`.card[data-uid="${CSS.escape(uid)}"]`) ?? null;
}
const playerEl = (owner) => built?.pillBoxes[owner] ?? null;
// where an arrow leaves a card or ends at one: the card, or for an Equipment or Aura under another card the strip of it that shows
const arrowEl = (owner, name) => { const element = cardEl(owner, name); return element?.querySelector(':scope > .tut-peek') ?? element; };
const ref = (target) => (isPlayerId(target) ? target : `${locate(state, target)?.who ?? 'opp'}:${aliasOf(target)}`);
// every spell's target (a Target arrow from its copy in the stack window) and every block (a dashed Block arrow from the blocker to the attacker it blocks)
function arrowsNow() {
  if (!state) return [];
  const list = state.stack.filter((item) => item.target).map((item, index) => ({ owner: item.by, slot: `a${index}`, f: aliasOf(item.card.uid), t: ref(item.target), k: 't' }));
  for (const [blocker, attacker] of Object.entries(state.combat?.blocks ?? {})) {
    const found = locate(state, blocker);
    if (found?.zone === 'battlefield') list.push({ owner: found.who, slot: `a${list.length}`, f: aliasOf(blocker), t: ref(attacker), k: 'b' });
  }
  return list;
}
// one lane for each player attacked: the attacking cards and whom they attack
function lanesNow() {
  const lanes = new Map();
  for (const [uid, defender] of Object.entries(state?.combat?.attacks ?? {})) {
    const found = locate(state, uid);
    if (found?.zone !== 'battlefield') continue;
    const walker = isPlayerId(defender) ? null : locate(state, defender); // (a planeswalker attacked: the lane ends at its card)
    if (!lanes.has(defender)) lanes.set(defender, { owner: found.who, target: walker ? { owner: walker.who, card: aliasOf(defender) } : { owner: defender }, text: defender, cards: [] });
    lanes.get(defender).cards.push(aliasOf(uid));
  }
  return [...lanes.values()];
}
const blocksNow = () => arrowsNow().filter((arrow) => arrow.k === 'b').map(({ owner, f, t }) => ({ owner, f, t }));
const powerOf = (owner, name) => { const uid = aliasBack.get(name); return uid && locate(state, uid)?.zone === 'battlefield' ? statsNow(state, uid).power : null; };
const colorOf = (owner) => COLOR[owner] ?? 'var(--accent)';
const targetArrows = mountTargetArrows({ arrows: arrowsNow, cardEl: arrowEl, playerEl, colorOf, targetAt: aimTargetAt, onAim: aimed, onRemove: () => {}, me: () => 'you', tidy: true }); // (tidy: from the card's edge, a gentle bow, the ring beside a player's pill; Kevin 2026-12-12)

// Choosing a target with the table's arrow (Kevin, 2026-12-12: "allow players to at least do drag targetting so they know or get an idea of what to do. if the game does too many
// things automatically i'll overstimulate them and confuse them"). A spell that needs a target is never cast at one the page picked: Cast (its one menu line, a click on it when it
// is the step, or a drop from the hand) starts the arrow from the card, the arrow follows the pointer, and a click on a creature, a player's life pill or a spell on the stack casts it
// there. The engine checks the target (runner.mjs targetProblem), so the hexproof Scout is refused with the reason. Esc or a right click cancels. In a guided lesson the step's target glows.
const AIM_NOTE = 'Click a target. Esc cancels.';
const ATTACK_NOTE = 'Click a player. Esc cancels.'; // (an attack at a table of four: which player)
const WALKER_NOTE = 'Click a player or planeswalker.'; // (an attack with a planeswalker to choose, 508.1b)
const attackNote = () => (defendersOf(state).some((each) => !isPlayerId(each)) ? WALKER_NOTE : ATTACK_NOTE);
const EQUIP_NOTE = 'Click your creature. Esc cancels.'; // (Equip: "Attach to target creature you control", 702.6a)
const aimNote = (kind) => (kind === 'attack' ? attackNote() : kind === 'equip' ? EQUIP_NOTE : AIM_NOTE);

// The guide over the table (src/tutorial-guide.js; Kevin, 2026-12-12: "an interactive bubbly animated pop up on the screen or guide lines pointing the players in the right
// direction"). It says what the coach panel says, where you are looking: a guided lesson's step beside the thing to click (the target while you aim), a drill's goal until
// your first move, a quiz's "pick an answer" at the answers, and at the end "Lesson done!" at the next lesson (with confetti) or "Not this time" at Reset. Its close
// button hides it until the next lesson opens.
// (the guide keeps off the life pills, the cards on the table and the spells on the stack, 2026-12-21: src/tutorial-guide.js avoid)
const guide = mountGuide({ onClose: () => { guideOff = true; }, avoid: () => [...document.querySelectorAll('#lesson .plane-pill, #battlefield > .card, #lesson .plane-layer > .card, #lesson .tut-float-card:not(.leaving)')].map((thing) => thing.getBoundingClientRect()), area: () => { const rail = document.querySelector('.tool-dock[data-dock="rail"]')?.getBoundingClientRect(); return rail && rail.width > 0 && rail.left > innerWidth / 2 ? { left: 0, top: 0, right: rail.left, bottom: innerHeight } : null; } }); // (left of the side panel)
let guideOff = false;
let cheered = false;
// Settings: the guide bubble on or off for every lesson, kept in this browser (its x hides it for one lesson only); the big card picture and the sound use the table's controls
const GUIDE_KEY = 'overloaded.tutorial.guide';
const settingsStore = makeSafeStore();
let guideOn = settingsStore.get(GUIDE_KEY) !== 'off';
$('guide-on').checked = guideOn;
$('guide-on').addEventListener('change', () => { guideOn = $('guide-on').checked; settingsStore.set(GUIDE_KEY, guideOn ? 'on' : 'off'); if (guideOn) guideOff = false; updateGuide(); });
mountAltModeSetting($('tut-alt-mode'));
// The Keys section of the right column (src/tool-dock.js puts it between the coach and your buttons): the player's own keys (Settings > Keybinds on the table), Alt first, as Option on
// a Mac; on or off in Settings
const KEYS_KEY = 'overloaded.tutorial.keys';
function renderKeyHints() { fillKeyList($('key-list'), keyHintLines({ doStep: true })); } // (src/key-hints.js)
const keysOn = () => settingsStore.get(KEYS_KEY) !== 'off';
$('keys-on').checked = keysOn();
$('key-hints').hidden = !keysOn();
$('keys-on').addEventListener('change', () => { settingsStore.set(KEYS_KEY, $('keys-on').checked ? 'on' : 'off'); $('key-hints').hidden = !$('keys-on').checked; });
// Keys folds like Game history on the tables (Kevin, 2026-12-19: "make it its own section, A separate foldable KEYS section in the right column, like Game history"): a click on
// its title, kept in the browser
const KEYS_FOLD_KEY = 'overloaded.tutorial.keysFolded';
function foldKeys(folded) { $('key-hints').dataset.folded = String(folded); $('keys-head').setAttribute('aria-expanded', String(!folded)); $('key-list').hidden = folded; }
foldKeys(settingsStore.get(KEYS_FOLD_KEY) === '1');
$('keys-head').addEventListener('click', () => { const folded = $('key-hints').dataset.folded !== 'true'; settingsStore.set(KEYS_FOLD_KEY, folded ? '1' : '0'); foldKeys(folded); });
$('alt-mode-pick')?.addEventListener('change', renderKeyHints);
keybinds.onChange(renderKeyHints);
renderKeyHints();
mountSoundSettings($('tut-sound'), { simple: true });
function updateGuide() {
  if (!lesson || !state || guideOff || !guideOn) { guide.hide(); return; }
  const locked = lesson.kind === 'locked';
  const step = progress(state, lesson);
  if (state.done) {
    const next = !$('next-lesson').hidden ? $('next-lesson') : null;
    const word = PUZZLE_MODE ? (watching ? 'That’s the line.' : 'Solved!') : 'Lesson done!';
    guide.show({ text: next ? `${word} On to the next one.` : word, target: next ?? $('result'), tone: 'done' }); // (with no next one, beside the result: over the table's top it hid the opponent's lands, 2026-12-19)
    if (!cheered) { cheered = true; requestAnimationFrame(() => guide.cheer()); }
    return;
  }
  if (state.failed) { guide.show({ text: `Not this time. Press ${PUZZLE_MODE ? 'Restart' : 'Reset'} to try again.`, target: $('reset'), tone: 'goal' }); return; }
  if (aimingUid || targetArrows.aiming()) { guide.show({ text: aimNote(aimingKind), target: document.querySelector('.tut-aim-target'), chip: locked ? `Step ${step.step} of ${step.of}` : 'Aim', tone: 'step' }); return; }
  if (locked) { guide.show({ text: rich(lesson.steps[state.at].say), target: document.querySelector('.tut-target'), chip: `Step ${step.step} of ${step.of}`, tone: 'step' }); return; }
  if (lesson.kind === 'quiz') { guide.show({ text: 'Pick an answer.', target: $('quiz'), chip: 'Quiz', tone: 'goal' }); return; }
  // (a puzzle shows its goal at the top of the side panel: over the table the bubble hid the opponent's lands, which a puzzle is read from. 2026-12-19)
  if (state.log.length === 0 && !PUZZLE_MODE) { guide.show({ text: rich(lesson.aim), target: null, chip: 'Goal', tone: 'goal' }); return; }
  guide.hide(); // (a drill after your first move: it's up to you)
}
let aimingUid = null; // the spell being aimed: it floats over the table instead of sitting in the hand
let aimingKind = 'cast'; // what the arrow will do: 'cast' a spell, or 'activate' a permanent's ability
let aimFrom = null; // the card the arrow leaves from (for the checks)
const FLOAT_COLS = 10; // a floating card's width in cells, larger than a table card (CARD_COLS 7): it is lifted off the table
// The floating cards (Kevin, 2026-12-12: "while im targeting i'd rather have the card look like its floating and waiting for me to choose a target"): every spell on the stack,
// the oldest at the back, and the one being aimed in front, lifted and glowing in its caster's colour. Arrows start from them.
// The stack over the table (Kevin, 2026-12-12: "the stack is a bit confusing too especially how it looks and how compressed it is"; he chose "tutorial first"): the spells on the
// stack and the one being aimed float beside the opponent's home, the newest in front and each older one a step up behind it, so every name shows. Each spell on the stack has a
// number in its caster's colour (1 resolves first) and its arrow leaves from its own visible strip. A spell that resolves lifts away; one that is countered or has no target
// greys and falls (still under reduced motion: it just goes). The cards are kept and moved, not redrawn, so the rest slide forward. The side panel is hidden in a lesson.
const FLOAT_STEP = 30; // (how far up each older spell sits: percent of a card's height, so its name bar shows)
const FLOAT_STEP_TALL = 20; // (the same with three or more: at 30 the oldest one's name went under the history bar, 2026-12-19)
function renderFloat() {
  const box = built?.float;
  if (!box || !state) return;
  const items = [...state.stack].reverse().map((item) => ({ card: item.card, by: item.by, aiming: false })); // (oldest first, the top of the stack last)
  const aimed = aimingUid && locate(state, aimingUid)?.card;
  if (aimed) items.push({ card: aimed, by: 'you', aiming: true });
  const onStack = state.stack.length;
  box.hidden = items.length === 0;
  box.style.setProperty('--n', String(items.length));
  box.style.setProperty('--step', `${items.length > 2 ? FLOAT_STEP_TALL : FLOAT_STEP}%`);
  let head = box.querySelector('.tut-stack-head');
  if (!head) { head = make('div', 'tut-stack-head'); head.append(make('b', '', 'The stack'), make('span', '', '1 resolves first')); box.prepend(head); }
  head.hidden = onStack === 0;
  const kept = new Map([...box.querySelectorAll('.tut-float-card:not(.leaving)')].map((card) => [card.dataset.uid, card]));
  const fizzled = / is countered\.| has no legal target\./.test(state.said ?? '');
  for (const [uid, card] of kept) {
    if (items.some((item) => item.card.uid === uid)) continue;
    const resolved = !locate(state, uid) || locate(state, uid).zone !== 'hand'; // (back in the hand: an aim was cancelled; anywhere else: it left the stack)
    if (!resolved || !matchMedia('(prefers-reduced-motion: no-preference)').matches) { card.remove(); continue; }
    card.classList.add('leaving', fizzled ? 'fizzled' : 'resolved');
    setTimeout(() => card.remove(), 600);
  }
  items.forEach((item, index) => {
    let card = kept.get(item.card.uid);
    if (!card && item.card.ability) { card = abilityTile(item.card); box.append(card); }
    if (!card) {
      card = make('div', 'tut-float-card');
      card.dataset.uid = item.card.uid;
      const picture = make('img');
      picture.src = imageUrl(item.card.i, 'normal'); picture.alt = item.card.n; picture.width = 244; picture.height = 340;
      const strip = make('div', 'tut-float-strip'); // (the part of the card that shows behind a newer one: its arrow leaves from here)
      strip.append(make('span', 'tut-float-num'));
      picture.addEventListener('error', () => { picture.style.visibility = 'hidden'; }); // (the frame under it shows the card: Scryfall's pictures were down on 2026-12-12)
      card.append(picture, cardFrame(frameLook(item.card)), strip);
      card.title = item.card.n;
      box.append(card);
    }
    const depth = items.length - 1 - index; // (0 in front; each older one a step up)
    card.classList.toggle('aiming', item.aiming);
    card.dataset.by = item.by;
    card.style.setProperty('--seat-color', COLOR[item.by]);
    card.style.setProperty('--i', String(depth));
    card.style.zIndex = String(index + 1);
    card.querySelector('.tut-float-num').textContent = item.aiming ? '' : String(onStack - index); // (the newest spell on the stack is 1: it resolves first)
    card.querySelector('.tut-float-num').hidden = item.aiming;
  });
}
// An ability on the stack (runner.mjs activate) isn't a card, so it doesn't float as one: a tile in the floating stack's place, with "Ability" and its
// source's name in the strip that shows behind a newer item, the source's art, and the ability's own words ("{T}: 1 damage"). It springs out of
// its source card, which glows for a moment (no motion under reduced motion), so a player sees where it came from and that the source stays put.
function abilityTile(item) {
  const tile = make('div', 'tut-float-card ability');
  tile.dataset.uid = item.uid;
  tile.title = item.n;
  const strip = make('div', 'tut-float-strip');
  strip.append(make('span', 'tut-float-num'), make('span', 'tut-ability-kind', 'Ability'), make('span', 'tut-ability-from', item.n.replace(/’s ability$/, '')));
  const art = make('img', 'tut-ability-art');
  art.src = imageUrl(item.i, 'art_crop'); art.alt = ''; art.width = 626; art.height = 457;
  art.addEventListener('error', () => { art.style.visibility = 'hidden'; });
  const words = make('p', 'tut-ability-words');
  words.append(rich(`${item.ability.cost}: ${item.ability.label}`));
  tile.append(strip, art, words);
  const source = cardEl(locate(state, item.source)?.who ?? item.owner, aliasOf(item.source));
  if (source && matchMedia('(prefers-reduced-motion: no-preference)').matches) {
    source.classList.remove('tut-activated'); void source.offsetWidth; source.classList.add('tut-activated');
    source.addEventListener('animationend', () => source.classList.remove('tut-activated'), { once: true });
    requestAnimationFrame(() => { // (measured once the tile has its place: it starts over the source and springs to the stack)
      const from = source.getBoundingClientRect(); const to = tile.getBoundingClientRect();
      if (!from.width || !to.width) return;
      tile.style.setProperty('--from-x', `${from.left + from.width / 2 - (to.left + to.width / 2)}px`);
      tile.style.setProperty('--from-y', `${from.top + from.height / 2 - (to.top + to.height / 2)}px`);
      tile.classList.add('spawning');
      setTimeout(() => tile.classList.remove('spawning'), 600);
    });
  }
  return tile;
}
// The element an arrow leaves from (or points at) for a floating spell: the front card itself, or the strip that shows of one behind it.
const floatAnchor = (card) => (card && card.style.getPropertyValue('--i') !== '0' ? card.querySelector('.tut-float-strip') ?? card : card);
// What the arrow points at: a spell's or an ability's target, or the creature an Equipment goes on (Kevin, 2026-12-19: Equip "and you get a targeting arrow to target
// whatever creature you have under your control"; its menu had a line for each creature)
const aimOf = (action) => (action?.kind === 'equip' ? action.on : action?.target);
const isAimed = (option) => ['cast', 'activate', 'attack', 'equip'].includes(option.action.kind) && Boolean(aimOf(option.action));
// In a card's menu, Attack is aimed with the arrow even in a duel, where it can only go at the opponent (Kevin, 2026-12-19: "Attack and being able to drag the attack
// marker arrow", and yes to the arrow in a duel too). A creature whose only move is Attack still attacks on one click or key, and its arrow is drawn by itself.
const aimsInMenu = (option) => isAimed(option) || option.action.kind === 'attack'; // (an attack has a target only at a table of three or more: which player it attacks, 508.1b) // (a spell or an ability with a target: chosen with the arrow)
let aimGlow = null;
function aimTargetAt(element) {
  const floating = element.closest?.('.tut-float-card:not(.leaving)');
  if (floating) { // (a spell on the stack, floating: Counterspell's target. Not the spell being aimed)
    const item = state.stack.find((each) => each.card.uid === floating.dataset.uid);
    return item ? { target: { owner: item.by, card: aliasOf(item.card.uid) }, element: floating } : null;
  }
  const card = element.closest?.('.card[data-uid]'); // (a spell on the stack is its floating card, above)
  if (card) {
    const id = card.dataset.uid;
    const found = locate(state, id);
    return found?.zone === 'battlefield' && card.closest('#battlefield, .plane-layer') ? { target: { owner: found.who, card: aliasOf(id) }, element: card } : null;
  }
  for (const [owner, box] of Object.entries(built?.pillBoxes ?? {})) if (box.contains(element)) return { target: { owner }, element: box };
  return null;
}
function endAim() {
  if (aimingUid) { aimingUid = null; renderLesson(); } // (back to the hand, or on to the stack)
  aimGlow?.classList.remove('tut-aim-target'); aimGlow = null;
  for (const card of document.querySelectorAll('#lesson .card.attach-target')) card.classList.remove('attach-target');
  if ([AIM_NOTE, ATTACK_NOTE, WALKER_NOTE, EQUIP_NOTE].includes($('coach-refused').textContent)) $('coach-refused').replaceChildren();
  $('coach-refused').classList.remove('tut-aim-note');
  updateGuide();
}
function aimed({ from, target }) {
  const kind = aimingKind;
  endAim();
  const uid = aliasBack.get(from);
  if (!uid) return;
  const at = target.card ? aliasBack.get(target.card) : target.owner;
  if (kind === 'equip') { // (onto the creature it is on already: nothing would change, 701.3b, so it is refused before the mana is spent)
    if (locate(state, uid)?.card.att === at) refuse('It’s already on that one.', cardButton(uid)); else tryAct({ kind, ref: uid, on: at }, cardButton(uid));
    return;
  }
  const only = kind === 'attack' && defendersOf(state).length === 1 && at === defendersOf(state)[0]; // (a duel: the move has no target, as the lesson's step and the engine have it)
  tryAct(only ? { kind, ref: uid } : { kind, ref: uid, target: at }, cardButton(uid));
}
// Why a spell can't be aimed at all now (no mana, or a sorcery outside your main phase), or null: then it stays in the hand and the engine's own words say why,
// before an arrow is drawn (a drill's Giant Growth clicked with no land tapped lifted out to aim and was refused only at its target, combat-win-this-turn, 2026-12-12).
// A refusal about the target itself (hexproof, shroud) still comes after aiming, since drills teach it.
const TARGET_WORDS = /^(Pick |Shroud|Hexproof)/;
function aimProblem(uid, kind) {
  if (lesson.kind === 'locked') return null; // (a guided step is aimed only when it can be done)
  const reasons = choicesFor(state, uid).filter((option) => option.action.kind === kind && aimsInMenu(option)).map((option) => allowed(state, option.action, lesson)).map((check) => (check.ok ? null : check.reason));
  if (!reasons.length || reasons.includes(null)) return null;
  return reasons.find((reason) => !TARGET_WORDS.test(reason)) ?? null;
}
function startAim(uid, kind = 'cast') {
  closeCardMenu();
  const problem = aimProblem(uid, kind);
  if (problem) { refuse(problem, cardEl('you', aliasOf(uid))); return; }
  endAim();
  aimingKind = kind;
  aimFrom = uid;
  if (kind === 'cast') aimingUid = uid; // (a spell leaves the hand and floats over the table: renderFloat; an ability's source stays on the battlefield and the arrow leaves from it)
  renderLesson();
  play('tut-lift');
  const box = arrowEl('you', aliasOf(uid))?.getBoundingClientRect();
  targetArrows.start(aliasOf(uid), 't', box ? box.left + box.width / 2 : innerWidth / 2, box ? box.top + box.height / 2 : innerHeight / 2);
  setRich($('coach-refused'), aimNote(kind));
  $('coach-refused').classList.add('tut-aim-note'); // (an instruction, not a refusal: not red)
  const want = lesson.kind === 'locked' ? expected(state, lesson) : null;
  const glowAt = aimOf(want) ?? (kind === 'attack' ? defendersOf(state)[0] : null); // (a duel's attack: the one player it can attack)
  if (want?.kind === kind && want.ref === uid && glowAt) {
    aimGlow = isPlayerId(glowAt) ? playerEl(glowAt) : cardEl(locate(state, glowAt)?.who ?? 'opp', aliasOf(glowAt));
    aimGlow?.classList.add('tut-aim-target');
  }
  // (outside a guided step, the creatures an Equipment can go on breathe, as they do when one is carried on the tables: src/attach-ui.js)
  if (kind === 'equip' && lesson.kind !== 'locked') for (const option of choicesFor(state, uid).filter((each) => each.action.kind === 'equip')) cardEl('you', aliasOf(option.action.on))?.classList.add('attach-target');
  updateGuide();
  // (cancelled by Esc or a right click: the note and the glow go too; watched each frame, since the arrow module stops those events before any other listener hears them)
  const watch = () => (targetArrows.aiming() ? requestAnimationFrame(watch) : endAim());
  requestAnimationFrame(watch);
}
const combatLanes = mountCombatLanes({ lanes: lanesNow, cardEl, playerEl, colorOf, powerOf, blocks: blocksNow });
function renderArrows() { targetArrows.sync(); combatLanes.sync(); }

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
  if (PUZZLE_MODE) { $('lesson-kind').replaceChildren(starsNode(lesson.stars)); $('lesson-kind').className = 'puz-stars'; } else {
    $('lesson-kind').textContent = KIND_WORDS[lesson.kind];
    $('lesson-kind').className = `tut-kind tut-kind-${lesson.kind}`;
  }
  const left = state.left ?? []; // (a player at 0 at a table of four leaves the game, 800.4a: their pill stays, dimmed)
  for (const who of [...playersOf(state), ...left]) { showLife(built.pills[who], state[who].life); built.pills[who].classList.toggle('low', state[who].life <= 5); }
  for (const who of SEATS) built.pillBoxes[who]?.classList.toggle('tut-out', left.includes(who));
  for (const button of document.querySelectorAll('.tut-life-step')) button.hidden = !tools().includes('life');
  for (const who of playersOf(state)) { const counters = built.counterBoxes[who]; if (counters) counters.box.hidden = !counters.chips.update(chipEntries(state[who].poison ? { poison: state[who].poison } : {})); }
  renderPool();
  // the battlefield: your cards are the plane's own children, the opponent's are in their layer (table.js renderPlane)
  yours.place($('battlefield'), drawOrder(state.you.battlefield).map(view), { battlefield: true, cells: planeCells('you'), sharp: 'large' }); // (a card under another is drawn first, so behind it)
  const foes = SEATS.filter((who) => who !== 'you' && state[who] && PLANE[who]); // (at a table of four, each opponent's cards in their own home)
  const theirCards = foes.flatMap((who) => drawOrder(state[who].battlefield));
  theirs.place(built.layer, theirCards.map(view), { battlefield: true, cells: new Map(foes.flatMap((who) => [...planeCells(who)])), sharp: 'large' });
  for (const card of state.you.battlefield) decorate(yours.nodeFor(view(card)), card);
  for (const card of theirCards) decorate(theirs.nodeFor(view(card)), card);
  yours.place($('hand'), state.you.hand.filter((card) => card.uid !== aimingUid).map(view)); // (a spell being aimed floats over the table instead)
  renderFloat();
  $('hand-count').textContent = String(state.you.hand.length);
  $('hand').classList.toggle('is-empty', state.you.hand.length === 0);
  handView.arrange();
  renderPiles();
  renderArrows();
  renderTurn();
  renderPlayers();
  fitCamera();
  // the coach
  const step = progress(state, lesson);
  $('coach-progress').textContent = locked ? `Step ${step.step} of ${step.of}` : PUZZLE_MODE ? `Goal: ${goalOf(lesson).words}` : KIND_TIPS[lesson.kind];
  $('coach-progress').className = PUZZLE_MODE ? `tut-progress puz-goal puz-goal-${goalOf(lesson).kind}` : 'tut-progress'; // (win this turn, take out one player, or survive their attack: Kevin, 2026-12-21)
  const dots = $('coach-dots');
  dots.replaceChildren(...(locked ? lesson.steps.map((_, index) => make('span', index < state.at || state.done ? 'on' : index === state.at ? 'now' : '')) : []));
  dots.hidden = !locked;
  const say = state.done ? (PUZZLE_MODE ? (watching ? 'Solution shown.' : 'Solved!') : 'Done!') : state.failed ? 'Not this time.' : locked ? lesson.steps[state.at].say : quiz ? lesson.teaches : lesson.aim;
  setRich($('coach-say'), say);
  // what the lesson is about, under a guided lesson's step (a drill or a quiz already says it as its step)
  // (a drill: its goal is the step, and what it teaches goes under it, with how to start until the first move)
  $('coach-teaches').hidden = quiz || state.done || PUZZLE_MODE; // (a puzzle's ideas are its answer)
  if (PUZZLE_MODE) renderPuzzleInfo();
  if (!quiz && !PUZZLE_MODE) setRich($('coach-teaches'), lesson.kind === 'drill' && state.log.length === 0 && !state.failed ? `${lesson.teaches} ${FIRST_TIP}` : lesson.teaches);
  renderQuiz();
  renderStudy();
  renderAssign();
  renderKeep();
  const result = $('result');
  const resultWasHidden = result.hidden;
  result.hidden = !state.done && !state.failed;
  if (resultWasHidden && !result.hidden) requestAnimationFrame(() => result.scrollIntoView({ block: 'nearest' })); // (the same in a short window)
  result.classList.toggle('failed', Boolean(state.failed));
  $('result-title').textContent = PUZZLE_MODE ? (state.done ? (watching ? 'Solution shown' : 'Solved') : 'Not this time') : state.done ? 'Lesson done' : 'Try again: press Reset';
  setRich($('result-explain'), state.done ? lesson.explain : PUZZLE_MODE ? (solutionOpen() ? 'Restart, or see the solution.' : 'Restart, or take a hint.') : (lesson.hints?.[0] ?? ''));
  const next = state.done ? nextLessonId() : null;
  $('next-lesson').hidden = !next;
  if (next) { $('next-lesson').href = BOOK.pathOf(next); $('next-lesson').dataset.lesson = next; $('next-lesson').textContent = `Next: ${BOOK.byId(next).title}`; }
  $('hint').hidden = !(lesson.hints?.length) || state.done;
  $('solution').hidden = !PUZZLE_MODE || Boolean(watching);
  $('solution').disabled = !solutionOpen(); // (locked until this puzzle is solved once in this browser: Kevin, 2026-12-21)
  $('solution').title = solutionOpen() ? 'Watch the solution' : 'Solve it once to unlock';
  $('solution').classList.toggle('puz-locked', !solutionOpen());
  $('hint').disabled = hintsShown >= (lesson.hints?.length ?? 0);
  $('hint-text').hidden = hintsShown === 0 || state.done;
  setRich($('hint-text'), (lesson.hints ?? []).slice(0, hintsShown).join(' '));
  $('rules').replaceChildren(...lesson.rules.map((rule) => { const item = make('li'); item.append(make('strong', '', rule.cr), rich(` ${rule.quote}`)); return item; }));
  renderHistory();
  for (const id of ['do-draw', 'do-pass', 'do-next']) $(id).disabled = quiz || Boolean(lesson.study) || state.done; // (a quiz or a study lesson has no turn to play)
  $('do-draw').disabled ||= !(state.active === 'you' && state.step === 'draw' && !state.drawn); // (504.1: you draw once, in your draw step; shared/tutorial/runner.mjs refuses any other draw)
  $('do-pass').disabled ||= state.stack.length === 0 && !(locked && expected(state, lesson)?.kind === 'pass');
  document.body.classList.toggle('tut-quiz-on', quiz);
  document.body.classList.toggle('tut-study-on', Boolean(lesson.study)); // (the hand and the Mana box mean nothing while the card is studied: tutorial.css hides them)
  highlight();
  updateGuide();
}

// ---- the puzzles (docs/puzzles-plan.md) ----
const STAR_WORDS = { 1: 'Warm-up', 2: 'Easy', 3: 'Tricky', 4: 'Hard', 5: 'Expert', 6: 'Master' };
const podWords = (puzzle) => (puzzle.pod === 4 ? 'Pod of 4' : '1 vs 1');
const SVG = 'http://www.w3.org/2000/svg';
// Five stars, the puzzle's number of them filled and the rest hollow. A Master puzzle has six, all filled, the sixth red (Kevin, 2026-12-21: "six
// stars, the sixth star is red", only on Master; 1 to 5 stars keep their five).
function starsNode(count) {
  const box = make('span', 'puz-star-row');
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', count === 6 ? 'Master: 6 stars' : `${count} of 5 stars`);
  for (let n = 1; n <= Math.max(5, count); n++) {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('width', '14'); svg.setAttribute('height', '14'); svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', n <= count ? 'currentColor' : 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('puz-star', n <= count ? 'on' : 'off');
    if (n === 6) svg.classList.add('master');
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', 'M12 2.6l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.4l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z');
    if (n > count) { path.setAttribute('stroke', 'currentColor'); path.setAttribute('stroke-width', '1.8'); path.setAttribute('stroke-linejoin', 'round'); }
    svg.append(path);
    box.append(svg);
  }
  return box;
}
// The coach's puzzle facts: the opponents' answers, their hands face up, and how they block.
function renderPuzzleInfo() {
  $('puzzle-info').hidden = state.done;
  const answers = lesson.answers ?? [];
  $('puzzle-answers').hidden = answers.length === 0;
  $('puzzle-answer-list').replaceChildren(...answers.map((line) => { const item = make('li'); setRich(item, line); return item; }));
  const foes = playersOf(state).filter((who) => who !== 'you');
  $('their-hands').replaceChildren(...foes.filter((who) => state[who].hand.length).map((who) => {
    const box = make('div', 'puz-hand');
    box.append(make('p', 'puz-info-title', foes.length > 1 ? `${playerName(who)}’s hand` : 'Their hand'));
    const row = make('div', 'puz-hand-row');
    for (const card of state[who].hand) {
      const button = make('button', 'puz-hand-card');
      button.type = 'button';
      button.dataset.uid = card.uid;
      button.title = card.n;
      button.setAttribute('aria-label', `${card.n}, in ${playerName(who)}’s hand`);
      const image = make('img');
      image.src = imageUrl(card.i, 'small'); image.alt = ''; image.width = 146; image.height = 204; image.loading = 'lazy';
      button.append(image);
      button.addEventListener('click', () => showDetails(card.uid, button));
      row.append(button);
    }
    box.append(row);
    return box;
  }));
  $('puzzle-blocks').hidden = lesson.blocks === 'none' || !foes.some((who) => state[who].battlefield.some(isCreature));
}
// The solution, played from the start one move at a time (a shown solution doesn't count as solved).
const SOLUTION_MS = 750;
let watching = null;
// A puzzle's solution opens once that puzzle is solved in this browser (Kevin, 2026-12-21: "make it so solution button is disabled and is only enabled if that
// particular puzzle is completed at least once"). A shown solution never counts as solved (tryAct), so it can't open itself.
const solutionOpen = () => PUZZLE_MODE && Boolean(lesson) && done.includes(lesson.id);
function stopSolution() { if (watching?.timer) clearTimeout(watching.timer); watching = null; }
function showSolution() {
  if (!lesson || !solutionOpen()) return;
  openLesson(lesson.id);
  watching = { at: 0, timer: null };
  const step = () => {
    if (!watching || !lesson) return;
    const move = lesson.solution[watching.at++];
    if (!move || state.done || state.failed || !tryAct(move, null, { solution: true })) { watching.timer = null; renderLesson(); return; }
    watching.timer = setTimeout(step, SOLUTION_MS);
  };
  renderLesson();
  watching.timer = setTimeout(step, SOLUTION_MS);
}
// The list: every puzzle by its stars, with a mark on each one solved in this browser (no daily puzzle since 2026-12-19: Kevin, remove the "today's Puzzle").
function puzzleLink(puzzle, className) {
  const link = make('a', `tut-lesson-link puz-link ${className}`);
  link.href = puzzlePath(puzzle.id);
  link.dataset.lesson = puzzle.id;
  const solved = done.includes(puzzle.id);
  link.classList.toggle('done', solved);
  const thumb = make('span', 'tut-thumb');
  const card = keyCard(puzzle);
  if (card?.i) { const image = make('img'); image.src = imageUrl(card.i, 'art_crop'); image.alt = ''; image.width = 64; image.height = 47; image.loading = 'lazy'; thumb.append(image); }
  if (solved) thumb.append(make('span', 'tut-done-mark', '✓'));
  const words = make('span', 'tut-lesson-words');
  const goal = goalOf(puzzle);
  const aim = make('span', 'tut-lesson-teaches puz-aim');
  aim.append(make('span', `puz-goal-chip puz-goal-${goal.kind}`, goal.words), make('span', '', puzzle.aim));
  words.append(make('span', 'tut-lesson-title', puzzle.title), aim);
  const meta = make('span', 'tut-lesson-meta');
  meta.append(starsNode(puzzle.stars), make('span', 'puz-pod', podWords(puzzle)));
  link.append(thumb, words, meta);
  return link;
}
function renderPuzzlePicker() {
  const solved = done.length;
  $('puzzle-count').textContent = PUZZLES.length ? `${solved} of ${PUZZLES.length} solved` : 'No puzzles yet.';
  $('puzzle-meter').style.width = `${PUZZLES.length ? Math.round((solved / PUZZLES.length) * 100) : 0}%`;
  const groups = [1, 2, 3, 4, 5, 6].map((stars) => [stars, PUZZLES.filter((puzzle) => puzzle.stars === stars)]).filter(([, list]) => list.length);
  $('puzzle-list').replaceChildren(...groups.map(([stars, list]) => {
    const section = make('section', 'tut-category puz-group');
    const head = make('div', 'tut-category-head');
    const title = make('h2', 'puz-group-title');
    title.append(starsNode(stars), make('span', '', STAR_WORDS[stars]));
    const count = make('span', `tut-category-count${list.every((each) => done.includes(each.id)) ? ' all' : ''}`, `${list.filter((each) => done.includes(each.id)).length} / ${list.length}`);
    head.append(title, count);
    const items = make('ul', 'tut-lesson-list');
    items.append(...list.map((puzzle) => { const item = make('li'); item.append(puzzleLink(puzzle, '')); return item; }));
    section.append(head, items);
    return section;
  }));
}

function openLesson(id) {
  stopSolution();
  lesson = BOOK.byId(id);
  if (lesson && !PUZZLE_MODE) shownGroup = lesson.category; // (back on the picker, its group shows)
  if (!lesson) { showPicker(); $(PUZZLE_MODE ? 'puzzle-count' : 'picker-count').textContent = PUZZLE_MODE ? 'No such puzzle.' : 'No such lesson.'; return; }
  state = start(lesson);
  stopSounds();
  clearSweeps(); // (the last game's turn and step banners: a Restart right after a turn passed left them over the new board)
  commanders = new Set(['you', 'opp'].flatMap((who) => state[who].command.map((card) => card.uid)));
  hintsShown = 0;
  guideOff = false; cheered = false;
  $('coach-refused').replaceChildren();
  closeCardMenu();
  // the Shared view's page flags (table.js: playing and seats, the view, two seats, the plane and the rail)
  document.body.classList.add('playing', 'seats', 'plane-on', 'rail-on', 'tut-in-lesson');
  document.body.dataset.view = 'shared';
  document.body.dataset.seats = '2';
  $('picker').hidden = true;
  $('puzzle-picker').hidden = true;
  $('lesson').hidden = false;
  if (!built) buildPlane();
  for (const who of SEATS) built.pills[who].dataset.exact = ""; // (a new lesson sets the life totals: no flash from the last lesson's)
  planUse = fixedTable(tableUse(lesson, { cap: LINE_PLACES }));
  applyPlane(planUse);
  document.querySelector('.tut-rules').open = !PUZZLE_MODE && matchMedia('(min-width: 1000px)').matches; // (the rail has room for the rules beside the table; a narrow window keeps them folded, and so does a puzzle, whose rules name its trick: hints are asked for, 2026-12-19)
  toolDocks.layout('focus');
  makeHistoryBar();
  for (const nodes of [yours, theirs]) nodes.clear();
  for (const element of [...$('battlefield').querySelectorAll(':scope > .card'), ...built.layer.children, ...$('hand').children, ...$('command').children]) element.remove();
  document.title = `Overloaded: ${lesson.title}`;
  renderLesson();
  requestAnimationFrame(() => manaBox.bar.relayout?.()); // (the coach is in place now: the mana box keeps out of it)
}
function showPicker() {
  stopSolution();
  lesson = null;
  guide.hide();
  closeCardMenu();
  document.body.classList.remove('playing', 'seats', 'plane-on', 'rail-on', 'tut-in-lesson', 'tut-quiz-on', 'tut-study-on');
  delete document.body.dataset.view;
  delete document.body.dataset.seats;
  $('lesson').hidden = true;
  $('picker').hidden = PUZZLE_MODE;
  $('puzzle-picker').hidden = !PUZZLE_MODE;
  document.title = BOOK.title;
  if (PUZZLE_MODE) renderPuzzlePicker(); else renderPicker();
}
function go(id, { push = true } = {}) {
  if (push) history.pushState(null, '', BOOK.pathOf(id));
  if (id) openLesson(id); else showPicker();
  window.scrollTo(0, 0);
}

// Dragging a card of the hand onto the table (src/board-drag.js, as on the table pages). Only the hand starts a drag: a press anywhere else is a plain click.
// In a lesson about moving cards (the move tool), a card of your battlefield can be dragged too, and a drag does what Move to does, as on the table (Kevin, 2026-12-17:
// "allow dragging since thats also a feature along side right click card -> move to"): onto your Graveyard, Exile or Library (on top, as the table puts it), back into
// your hand, or from your hand onto the battlefield.
let pressInHand = false; let pressOnBoard = false; let dropAt = { x: 200, y: 200 };
document.addEventListener('pointerdown', (event) => { pressInHand = Boolean(event.target.closest?.('#hand > .card')); pressOnBoard = Boolean(event.target.closest?.('#battlefield > .card')); }, true);
const dragMoves = () => tools().includes('move');
// (a refused drop redraws the page, so the card goes back to where it was instead of staying where it was let go)
const dropMove = (uid, where) => { if (!tryAct({ kind: 'move', ref: uid, ...where }, cardButton(uid))) renderLesson(); };
function pileUnder(x, y) {
  if (!dragMoves()) return null;
  const element = document.elementsFromPoint(x, y).find((each) => !each.closest('#hand, .hand-lift-layer')); // (a card of the hand over a pile doesn't hide it)
  const pile = element?.closest?.('#piles-section [data-zone]');
  return pile && ['graveyard', 'exile', 'library'].includes(pile.dataset.zone) ? { zone: pile.dataset.zone, element: pile } : null;
}
document.addEventListener('pointerup', (event) => { dropAt = { x: event.clientX, y: event.clientY }; }, true);
// (let go over the hand: the card takes its new place there, as on the table. Without onReorderHand it was left where it was let go, over the battlefield: Kevin, 2026-12-11)
mountBoardDrag({ board: () => $('battlefield'), hand: () => $('hand-section'), isEnabled: () => (pressInHand || (pressOnBoard && dragMoves())) && Boolean(lesson) && !state?.done,
  onDrop: ({ uid, from }) => { if (from === 'hand') dropFromHand(uid, dropAt); else renderLesson(); }, // (a card moved about the battlefield: the lesson places its own cards)
  pileAt: pileUnder, onDropPile: ({ uid, to, flying }) => { flying?.remove(); dropMove(uid, to === 'library' ? { to, bottom: false } : { to }); },
  onDropHand: ({ uid, from }) => { if (from === 'battlefield' && dragMoves()) dropMove(uid, { to: 'hand' }); else renderLesson(); },
  onHandOver: (over) => handView.carry(over), onReorderHand: reorderInHand, handZone: () => handView.zone(), handHit: (x, y) => handView.over(x, y) });
// The order of your hand is yours to choose; it changes nothing in the lesson.
function reorderInHand({ uid, x, picture }) {
  const hand = state?.you.hand ?? [];
  const from = hand.findIndex((card) => card.uid === uid);
  if (from < 0) { handView.arrange(); return; }
  const to = Math.max(0, Math.min(hand.length - 1, handView.holeFor(uid, x)));
  handView.noteDrop(uid, picture);
  if (to === from) { handView.arrange(); return; }
  const next = hand.filter((card) => card.uid !== uid);
  next.splice(to, 0, hand[from]);
  state = { ...state, you: { ...state.you, hand: next } };
  renderLesson();
}
$('do-next').addEventListener('click', (event) => tryAct({ kind: 'next' }, event.currentTarget));
$('do-pass').addEventListener('click', (event) => tryAct({ kind: 'pass' }, event.currentTarget));
$('do-draw').addEventListener('click', (event) => tryAct({ kind: 'draw' }, event.currentTarget));
$('pile-library').addEventListener('click', (event) => {
  if (!lesson || state.done || lesson.kind === 'quiz') return;
  if (tools().includes('library')) { libraryMenu(event.currentTarget); return; }
  tryAct({ kind: 'draw' }, event.currentTarget);
});
$('pile-library').addEventListener('contextmenu', (event) => { if (lesson && tools().includes('library')) { event.preventDefault(); libraryMenu(event.currentTarget); } });
// The table's library menu, its scry and mill lines (shared/pile-menu.mjs): Scry and Surveil with their number box (one card here: the panel shows one), and
// "Move top X cards" > Graveyard... (mill), which asks how many.
function libraryMenu(element) {
  const box = element.getBoundingClientRect();
  const count = state.you.library.length;
  const items = [{ id: 'scry', label: 'Scry', number: { key: 'tut-scry', min: 1, max: 1 } }, { id: 'surveil', label: 'Surveil', number: { key: 'tut-surveil', min: 1, max: 1 } },
    { id: 'movetop', label: 'Move top X cards', items: [{ id: 'mill', label: 'Graveyard...', tip: 'Mill: the top cards go to your graveyard.', ask: { title: 'Mill how many cards?', min: 1, max: Math.max(1, count), unit: 'cards' } }] }];
  openCardMenu({ title: 'Library', items, x: box.left + box.width / 2, y: box.top + box.height / 3, returnFocus: element, onPick: (id, n) => tryAct({ kind: 'library', what: id, count: n ?? 1 }, element) });
}
// The table's battlefield menu (a right-click on your battlefield, not on a card): Create token, here from the lesson's own short list (the table has a search there).
$('battlefield').addEventListener('contextmenu', (event) => {
  if (!lesson || !tools().includes('tokens') || event.target.closest('.card')) return;
  event.preventDefault();
  openCardMenu({ title: 'Battlefield', items: [{ id: 'token', label: 'Create token', items: (lesson.tokens ?? []).map((name) => ({ id: `token:${name}`, label: name })) }], x: event.clientX, y: event.clientY,
    onPick: (id) => tryAct({ kind: 'token', name: id.slice('token:'.length) }, $('battlefield')) });
});
$('reset').addEventListener('click', () => openLesson(lesson.id));
$('solution').addEventListener('click', showSolution);
$('puzzle-picker').addEventListener('click', (event) => {
  const link = event.target.closest?.('a[data-lesson]');
  if (!link || event.button !== 0 || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  go(link.dataset.lesson);
});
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
// The table's keys (src/keybinds.js, the player's own choices in Settings > Keybinds; Kevin, 2026-12-11: "my keybinds for tap/untap dont work"): tap or untap and view act on the
// card under the pointer, attack on the creature under it, draw and next step as their buttons. Each goes through tryAct, so a guided lesson refuses a key as it refuses a click.
let pointerAt = null;
document.addEventListener('pointermove', (event) => { pointerAt = { x: event.clientX, y: event.clientY }; }, { passive: true });
const cardAtPointer = () => (pointerAt ? document.elementFromPoint(pointerAt.x, pointerAt.y)?.closest('#battlefield > .card, .plane-layer > .card, #hand > .card') ?? null : null);
// E and A on your card (Kevin, 2026-12-19: E on Prodigal Pyromancer in a main phase said "Not now."; "if tapping a creature has more than one ability or action that
// revolves from them, pop-out options should appear"). E does what tapping the card means now (shared/tutorial/choices.mjs tapsIt): mana, a {T} ability, or Attack,
// which taps it. A only attacks. One move is done at once, and a move with a target starts the arrow, as a click does. Several open the card's menu with just
// those lines (a land of two colors, or the Pyromancer in the Attackers step: its ping or Attack). Nothing to do says why, in a few words.
function keyOnCard(uid, key, element) {
  const only = key === 'tap' ? (option) => tapsIt(state, option) : (option) => option.action.kind === 'attack';
  const options = choicesFor(state, uid, tools()).filter(only);
  const want = lesson.kind === 'locked' ? expected(state, lesson) : null;
  if (!options.length) {
    if (want && want.ref === uid && only({ action: want })) { tryAct(want, element); return; }
    refuse(want ? lesson.steps[state.at].say : key === 'tap' ? whyNoTap(state, uid) : whyNoAttack(state, uid), element);
    return;
  }
  if (options.every(isAimed) && new Set(options.map((option) => option.action.kind)).size === 1) { aimOrRefuse(uid, options[0].action.kind, element); return; }
  if (options.length === 1) { tryAct(options[0].action, element); return; }
  const box = element.getBoundingClientRect();
  menuFor(uid, { x: box.left + box.width / 2, y: box.top + box.height / 3, element, only });
}
document.addEventListener('keydown', (event) => {
  if (!lesson || event.repeat || event.target.closest?.('input, select, textarea, [contenteditable]')) return;
  const action = keybinds.match('table', event);
  if (!action) return;
  // A card menu is open: the key shown on one of its lines does that line and the menu closes (src/card-menu.js menuKey; E used to open the same menu again)
  if ((action === 'tap' || action === 'attack') && menuKey(action)) { event.preventDefault(); return; }
  const press = (id) => { const button = $(id); if (!button.disabled) { event.preventDefault(); button.click(); } };
  if (action === 'draw') { press('do-draw'); return; }
  if (action === 'nextPhase') { press('do-next'); return; }
  const card = cardAtPointer();
  if (!card) return;
  const uid = card.dataset.uid;
  if (action === 'view') { event.preventDefault(); showDetails(uid, card); return; }
  if (state.done || lesson.kind === 'quiz' || locate(state, uid)?.who !== 'you' || locate(state, uid)?.zone !== 'battlefield') return;
  if (action === 'tap') { event.preventDefault(); keyOnCard(uid, 'tap', card); return; }
  if (action === 'attack') { event.preventDefault(); keyOnCard(uid, 'attack', card); }
});
window.addEventListener('popstate', () => go(BOOK.fromPath(location.pathname), { push: false }));
$('hide-done').checked = store.get(HIDE_DONE_KEY) === '1';
$('hide-done').addEventListener('change', () => { store.set(HIDE_DONE_KEY, $('hide-done').checked ? '1' : '0'); renderPanel(); });
$('lesson-search').addEventListener('input', () => { query = $('lesson-search').value.trim(); markShownGroup(); renderPanel(); });
window.addEventListener('resize', () => {
  if (!lesson) return;
  if (PLANE && PLANE.minPlaces !== minPlaces()) { applyPlane(planUse); renderLesson(); } // (the board turned from wide to tall or back: the homes change width)
  handView.arrange(); fitCamera();
});
// The card preview with the table's notes (Kevin, 2026-12-11: "the hexproof card has no tooltip info"): what each keyword means and whether it is summoning sick, from
// shared/card-notes.mjs as on the table. The keywords are the card's own and those its Equipment gives it (Basilisk Collar).
mountCardHover(document, { notesFor: (button) => {
  const found = button.dataset.uid && state ? locate(state, button.dataset.uid) : null;
  if (!found) return null;
  const k = [...(found.card.k ?? []), ...attachedTo(found.card, battlefield(state)).flatMap((gear) => gear.grant.k ?? [])];
  return cardNotes({ ...view(found.card), k: [...new Set(k)] });
} });

// a test hook: the browser check reads the state (never used by the page itself)
// (load: puts a saved moment of the open lesson back, for scripts/check-tutorial-everything.mjs, which tries every move from one moment)
window.__tutorial = { get state() { return state; }, get lesson() { return lesson?.id ?? null; }, get aiming() { return targetArrows.aiming(); }, get aimKind() { return targetArrows.aiming() ? aimingKind : null; }, get aimFrom() { return targetArrows.aiming() ? aimFrom : null; },
  aimEl(target) { if (isPlayerId(target)) return playerEl(target); return arrowEl(locate(state, target)?.who ?? 'opp', aliasOf(target)); }, // (what a player clicks to aim at a target)
  load(next) { targetArrows.stop(); endAim(); closeCardMenu(); document.querySelector(".details-close")?.click(); state = JSON.parse(JSON.stringify(next)); $("coach-refused").replaceChildren(); renderLesson(); } };

if (PUZZLE_MODE) { // (the page is the puzzles' page: its own top-bar link, back link and Restart)
  $('nav-tutorial').removeAttribute('aria-current');
  $('nav-puzzles').setAttribute('aria-current', 'page');
  $('back').href = puzzlePath(null);
  $('back').setAttribute('aria-label', 'All puzzles');
  $('back').querySelector('span').textContent = 'Puzzles';
  $('reset').textContent = 'Restart';
  document.body.classList.add('puzzles');
}
go(BOOK.fromPath(location.pathname), { push: false });
