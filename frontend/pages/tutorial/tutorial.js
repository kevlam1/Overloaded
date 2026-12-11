// The tutorial page (/tutorial and /tutorial/<lesson-id>; docs/tutorial-plan.md, log entries 532 and 533). The picker lists every lesson by
// group; a lesson opens on a small table laid out like the solo table: a top bar with the turn's steps, the battlefield in rows (lands, other
// permanents) for each player, your hand in a fan (src/hand-view.js, as on the real table), your piles, and a right column with the coach,
// the stack, the rules, your life, your mana and the buttons. Mana written {G} in any lesson text is drawn as the mana symbol.
// Every click becomes an action ({ kind: 'tap', ref }) that goes through the runner's gate (shared/tutorial/runner.mjs allowed), so a guided
// lesson refuses everything but its next step and says why. Progress is kept in the browser under overloaded.tutorialDone.
import { LESSONS, CATEGORIES, lessonById, lessonsIn } from '../../../shared/tutorial/lessons/index.mjs';
import { start, act, allowed, expected, progress, locate, statsNow, STEP_WORDS } from '../../../shared/tutorial/runner.mjs';
import { choicesFor, assignNeeds, twinNumber } from '../../../shared/tutorial/choices.mjs';
import { isCreature, isLand } from '../../../shared/tutorial/combat.mjs';
import { DONE_KEY, readDone, writeDone, markDone } from '../../../shared/tutorial/progress.mjs';
import { lessonFromPath, lessonPath } from '../../../shared/tutorial/route.mjs';
import { imageUrl, cardBackUrl } from '../../../shared/card-image.mjs';
import { makeCardNodes } from '../../src/card-nodes.js';
import { openCardMenu, closeCardMenu } from '../../src/card-menu.js';
import { makeSafeStore } from '../../src/safe-store.js';
import { mountCardHover } from '../../src/card-hover.js';
import { mountHand } from '../../src/hand-view.js';
import { manaNode } from '../../src/mana-pips.js';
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

// ---- one lesson ----
let lesson = null;
let state = null;
let hintsShown = 0;
const yours = makeCardNodes({ onSelect: (uid, event) => clickCard(uid, event), onMenu: (uid, at) => menuFor(uid, at) });
const theirs = makeCardNodes({ onSelect: (uid, event) => clickTheirs(uid, event) });
const stackNodes = makeCardNodes({ readOnly: true });
const handView = mountHand({ container: $('hand'), restHidden: () => 0, costOf: (uid) => (state ? locate(state, uid)?.card.m ?? '' : '') });

// What a card button shows: only the fields the card drawing reads (the tutorial's own fields, such as eo, mean other things there).
const view = (card) => ({ uid: card.uid, i: card.i, n: card.n, t: card.t, m: card.m, tapped: card.tapped === true, sick: card.sick === true && isCreature(card) });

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

// Extra marks the card drawing doesn't have: power and toughness now, damage, attacking or blocking, what an Equipment is on.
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
  const attacking = Boolean(state.combat?.attacks[card.uid]);
  button.classList.toggle('tut-attacking', attacking && onField);
  if (attacking && onField) add('tut-role tut-attacking-tag', 'Attacking');
  const blocking = state.combat?.blocks[card.uid];
  button.classList.toggle('tut-blocking', Boolean(blocking) && onField);
  if (blocking && onField) add('tut-role tut-blocking-tag', Object.keys(state.combat.attacks).length > 1 ? `Blocks ${locate(state, blocking)?.card.n ?? ''}` : 'Blocking'); // (the attacker's name only when there is a choice: two lines of it hid the card)
  if (card.att) add('tut-att', `On ${locate(state, card.att)?.card.n ?? ''}`);
}

function drawRow(nodes, container, cards) {
  nodes.place(container, cards.map(view));
  for (const card of cards) decorate(nodes.nodeFor(view(card)), card);
  container.classList.toggle('is-empty', cards.length === 0);
}
const landsOf = (cards) => cards.filter(isLand);
const othersOf = (cards) => cards.filter((card) => !isLand(card));

function highlight() {
  for (const old of document.querySelectorAll('.tut-target')) old.classList.remove('tut-target');
  const want = expected(state, lesson);
  if (!want) return;
  let element = null;
  if (want.kind === 'next') element = $('do-next');
  else if (want.kind === 'pass') element = $('do-pass');
  else if (want.kind === 'draw') { element = $('do-draw'); $('you-library').classList.add('tut-target'); } // (the library itself draws too)
  else if (want.kind === 'assign') element = $('assign-go');
  else if (want.ref) element = cardButton(want.ref);
  element?.classList.add('tut-target');
}

// The turn's steps as the solo table shows them: Untap, Upkeep, Draw, Main 1, Combat, Main 2, End. In combat and at the end the step
// inside it is named too ("Combat: Blockers"), since the lessons teach them.
const PHASES = [
  { id: 'untap', words: 'Untap', steps: ['untap'] },
  { id: 'upkeep', words: 'Upkeep', steps: ['upkeep'] },
  { id: 'draw', words: 'Draw', steps: ['draw'] },
  { id: 'main1', words: 'Main 1', steps: ['main1'] },
  { id: 'combat', words: 'Combat', steps: ['begin-combat', 'attackers', 'blockers', 'first-damage', 'damage', 'end-combat'] },
  { id: 'main2', words: 'Main 2', steps: ['main2'] },
  { id: 'end', words: 'End', steps: ['end', 'cleanup'] },
];
function renderSteps() {
  const mine = state.active === 'you';
  $('turn-whose').textContent = `Turn ${state.turn}: ${mine ? 'your turn' : 'their turn'}`;
  $('turn-whose').dataset.mine = String(mine);
  const strip = $('steps');
  strip.replaceChildren();
  const at = PHASES.findIndex((phase) => phase.steps.includes(state.step));
  PHASES.forEach((phase, index) => {
    const item = make('span', `phase-step${index < at ? ' done' : ''}${index === at ? ' current' : ''}`, phase.words);
    item.setAttribute('role', 'listitem');
    if (index === at) {
      item.setAttribute('aria-current', 'step');
      if (phase.steps.length > 1) item.append(make('span', 'tut-substep', STEP_WORDS[state.step]));
    }
    strip.append(item);
  });
}

function drawPile(container, cards, { back = false } = {}) {
  container.replaceChildren();
  container.title = back ? '' : cards.map((card) => card.n).join(', ');
  if (!cards.length) { container.classList.add('is-empty'); return; }
  container.classList.remove('is-empty');
  const image = make('img');
  image.alt = back ? 'Card back' : cards[cards.length - 1].n;
  image.src = back ? cardBackUrl('normal') : imageUrl(cards[cards.length - 1].i, 'normal');
  container.append(image);
}
const pileWords = (side) => [side.hand.length ? `Hand ${side.hand.length}` : '', `Library ${side.library.length}`, `Graveyard ${side.graveyard.length}`, side.exile.length ? `Exile ${side.exile.length}` : ''].filter(Boolean).join(' · ');
const pileTitle = (side) => [side.graveyard.length ? `Graveyard: ${side.graveyard.map((c) => c.n).join(', ')}` : '', side.exile.length ? `Exile: ${side.exile.map((c) => c.n).join(', ')}` : ''].filter(Boolean).join('\n');

function renderPool() {
  const box = $('you-pool');
  box.replaceChildren();
  const pool = state.you.pool ?? {};
  const symbols = Object.entries(pool).filter(([, n]) => n > 0).flatMap(([color, n]) => Array.from({ length: n }, () => `{${color}}`)).join('');
  if (symbols) box.append(manaNode(symbols)); else box.append(make('span', 'tut-pool-empty', 'none'));
  box.classList.toggle('has-mana', Boolean(symbols));
}

function renderAssign() {
  const box = $('assign');
  // (in a guided lesson only while assigning is its step: before that the panel offered a move the lesson would refuse)
  const guidedElsewhere = lesson.kind === 'locked' && expected(state, lesson)?.kind !== 'assign';
  const needs = guidedElsewhere ? [] : assignNeeds(state).filter((need) => !need.done);
  box.hidden = needs.length === 0;
  box.replaceChildren();
  const need = needs[0];
  if (!need) return;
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
  const items = state.stack;
  $('stack').hidden = items.length === 0;
  const box = $('stack-cards');
  const cards = items.map((item) => view(item.card)); // (item 0 is the top of the stack, 405.2: the runner puts a new spell first)
  stackNodes.place(box, cards);
  items.forEach((item, index) => {
    const button = stackNodes.nodeFor(view(item.card));
    button.classList.add('tut-stack-card');
    for (const old of button.querySelectorAll(':scope > .tut-mark')) old.remove();
    const target = item.target ? (item.target === 'opp' ? 'Opponent' : item.target === 'you' ? 'You' : locate(state, item.target)?.card.n ?? 'gone') : '';
    const tag = make('span', 'tut-mark tut-stack-tag', `${index === 0 ? 'Top' : `${index + 1}`}${target ? ` → ${target}` : ''}${item.by === 'opp' ? ' (theirs)' : ''}`);
    button.append(tag);
  });
}

function nextLessonId() {
  const at = ids.indexOf(lesson.id);
  return ids.slice(at + 1).find((id) => !done.includes(id)) ?? ids[at + 1] ?? null;
}

function renderLesson() {
  const quiz = lesson.kind === 'quiz';
  const locked = lesson.kind === 'locked';
  $('lesson-title').textContent = lesson.title;
  $('lesson-kind').textContent = KIND_WORDS[lesson.kind];
  $('lesson-kind').className = `tut-kind tut-kind-${lesson.kind}`;
  $('opp-life').textContent = `${state.opp.life}`;
  $('opp-life').classList.toggle('low', state.opp.life <= 5);
  $('you-life').textContent = `${state.you.life}`;
  $('you-life').classList.toggle('low', state.you.life <= 5);
  renderPool();
  $('opp-piles').textContent = pileWords(state.opp); $('opp-piles').title = pileTitle(state.opp);
  drawRow(theirs, $('opp-lands'), landsOf(state.opp.battlefield));
  drawRow(theirs, $('opp-battlefield'), othersOf(state.opp.battlefield));
  drawRow(yours, $('you-battlefield'), othersOf(state.you.battlefield));
  drawRow(yours, $('you-lands'), landsOf(state.you.battlefield));
  yours.place($('hand'), state.you.hand.map(view));
  $('hand').classList.toggle('is-empty', state.you.hand.length === 0);
  handView.arrange();
  drawRow(yours, $('you-command'), state.you.command);
  $('you-command-wrap').hidden = state.you.command.length === 0;
  drawPile($('you-library'), state.you.library, { back: true });
  $('you-library-count').textContent = String(state.you.library.length);
  drawPile($('you-graveyard'), state.you.graveyard);
  $('you-graveyard-count').textContent = String(state.you.graveyard.length);
  drawPile($('you-exile'), state.you.exile);
  $('you-exile-count').textContent = String(state.you.exile.length);
  $('you-exile-wrap').hidden = state.you.exile.length === 0;
  renderStack();
  renderSteps();
  // the coach
  const step = progress(state, lesson);
  $('coach-progress').textContent = locked ? `Step ${step.step} of ${step.of}` : KIND_TIPS[lesson.kind];
  const dots = $('coach-dots');
  dots.replaceChildren(...(locked ? lesson.steps.map((_, index) => make('span', index < state.at || state.done ? 'on' : index === state.at ? 'now' : '')) : []));
  dots.hidden = !locked;
  const say = state.done ? 'Done!' : state.failed ? 'Not this time.' : locked ? lesson.steps[state.at].say : quiz ? lesson.teaches : state.said ? `${state.said} ${lesson.teaches}` : lesson.teaches;
  setRich($('coach-say'), say);
  renderQuiz();
  renderAssign();
  const result = $('result');
  result.hidden = !state.done && !state.failed;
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
  $('board').classList.toggle('tut-quiet', quiz);
  highlight();
}

function openLesson(id) {
  lesson = lessonById(id);
  if (!lesson) { showPicker(); $('picker-count').textContent = 'No such lesson.'; return; }
  state = start(lesson);
  hintsShown = 0;
  $('coach-refused').replaceChildren();
  for (const nodes of [yours, theirs, stackNodes]) nodes.clear();
  for (const id2 of ['opp-lands', 'opp-battlefield', 'you-battlefield', 'you-lands', 'hand', 'you-command', 'stack-cards']) $(id2).replaceChildren();
  document.body.classList.add('playing', 'tut-in-lesson');
  $('picker').hidden = true;
  $('lesson').hidden = false;
  document.title = `Overloaded: ${lesson.title}`;
  renderLesson();
}
function showPicker() {
  lesson = null;
  closeCardMenu();
  document.body.classList.remove('playing', 'tut-in-lesson');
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

$('do-next').addEventListener('click', (event) => tryAct({ kind: 'next' }, event.currentTarget));
$('do-pass').addEventListener('click', (event) => tryAct({ kind: 'pass' }, event.currentTarget));
$('do-draw').addEventListener('click', (event) => tryAct({ kind: 'draw' }, event.currentTarget));
const drawFromPile = (event) => { if (lesson && !state.done && lesson.kind !== 'quiz') tryAct({ kind: 'draw' }, event.currentTarget); };
$('you-library').addEventListener('click', drawFromPile);
$('you-library').addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); drawFromPile(event); } });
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
window.addEventListener('resize', () => { if (lesson) handView.arrange(); });
mountCardHover(document);

// a test hook: the browser check reads the state (never used by the page itself)
window.__tutorial = { get state() { return state; }, get lesson() { return lesson?.id ?? null; } };

go(lessonFromPath(location.pathname), { push: false });
