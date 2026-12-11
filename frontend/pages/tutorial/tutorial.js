// The tutorial page (/tutorial and /tutorial/<lesson-id>; docs/tutorial-plan.md, log entry 532). The picker lists every lesson by category;
// a lesson opens on a small table of its own. Every click becomes an action ({ kind: 'tap', ref }) that goes through the runner's gate
// (shared/tutorial/runner.mjs allowed), so a locked lesson refuses everything but its next step and says why. Progress is kept in the
// browser under overloaded.tutorialDone.
import { LESSONS, CATEGORIES, lessonById, lessonsIn } from '../../../shared/tutorial/lessons/index.mjs';
import { start, act, allowed, expected, progress, locate, statsNow, STEPS, STEP_WORDS } from '../../../shared/tutorial/runner.mjs';
import { choicesFor, assignNeeds } from '../../../shared/tutorial/choices.mjs';
import { isCreature } from '../../../shared/tutorial/combat.mjs';
import { poolWords } from '../../../shared/tutorial/effects.mjs';
import { DONE_KEY, readDone, writeDone, markDone } from '../../../shared/tutorial/progress.mjs';
import { lessonFromPath, lessonPath } from '../../../shared/tutorial/route.mjs';
import { makeCardNodes } from '../../src/card-nodes.js';
import { openCardMenu, closeCardMenu } from '../../src/card-menu.js';
import { makeSafeStore } from '../../src/safe-store.js';
import { mountCardHover } from '../../src/card-hover.js';
import '../../src/tooltip.js';

const $ = (id) => document.getElementById(id);
const make = (tag, className, text) => { const element = document.createElement(tag); if (className) element.className = className; if (text !== undefined) element.textContent = text; return element; };
const store = makeSafeStore();
const ids = LESSONS.map((lesson) => lesson.id);
let done = readDone(store.get(DONE_KEY), ids);
const KIND_WORDS = { locked: 'Guided', drill: 'Drill', quiz: 'Quiz' };

// ---- the picker ----
function renderPicker() {
  const box = $('categories');
  box.replaceChildren();
  for (const category of CATEGORIES) {
    const lessons = lessonsIn(category.id);
    if (!lessons.length) continue; // (a category with no lessons yet is hidden)
    const group = make('section', 'tut-category');
    group.dataset.category = category.id;
    const head = make('div', 'tut-category-head');
    head.append(make('h2', '', category.title), make('span', 'tut-category-count', `${lessons.filter((lesson) => done.includes(lesson.id)).length}/${lessons.length}`));
    group.append(head, make('p', 'tut-category-blurb', category.blurb));
    const list = make('ol', 'tut-lesson-list');
    for (const lesson of lessons) {
      const item = make('li');
      const link = make('a', 'tut-lesson-link');
      link.href = lessonPath(lesson.id);
      link.dataset.lesson = lesson.id;
      if (done.includes(lesson.id)) link.classList.add('done');
      const mark = make('span', 'tut-done-mark', done.includes(lesson.id) ? '✓' : '');
      mark.setAttribute('aria-hidden', 'true');
      const words = make('span', 'tut-lesson-words');
      words.append(make('span', 'tut-lesson-title', lesson.title), make('span', 'tut-lesson-teaches', lesson.teaches));
      const tag = make('span', `tut-kind tut-kind-${lesson.kind}`, KIND_WORDS[lesson.kind]);
      const level = make('span', 'tut-level', '●'.repeat(lesson.level) + '○'.repeat(3 - lesson.level));
      level.setAttribute('aria-label', `Level ${lesson.level} of 3`);
      link.append(mark, words, tag, level);
      if (done.includes(lesson.id)) link.setAttribute('aria-label', `${lesson.title}, done`);
      link.addEventListener('click', (event) => { if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return; event.preventDefault(); go(lesson.id); });
      item.append(link);
      list.append(item);
    }
    group.append(list);
    box.append(group);
  }
  $('picker-count').textContent = `${done.length} of ${LESSONS.length} done`;
}

// ---- one lesson ----
let lesson = null;
let state = null;
let hintsShown = 0;
const yours = makeCardNodes({ onSelect: (uid, event) => clickCard(uid, event), onMenu: (uid, at) => menuFor(uid, at) });
const theirs = makeCardNodes({ onSelect: (uid) => clickTheirs(uid) });

// What a card button shows: only the fields the card drawing reads (the tutorial's own fields, such as eo, mean other things there).
const view = (card) => ({ uid: card.uid, i: card.i, n: card.n, t: card.t, m: card.m, tapped: card.tapped === true, sick: card.sick === true && isCreature(card) });

function refuse(reason, element) {
  const line = $('coach-refused');
  line.textContent = reason;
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
  $('coach-refused').textContent = '';
  if (state.done && !done.includes(lesson.id)) { done = markDone(done, lesson.id); store.set(DONE_KEY, writeDone(done)); }
  renderLesson();
  return true;
}

const sameAction = (a, b) => Boolean(a && b) && JSON.stringify(a) === JSON.stringify({ ...b, ...a }) && Object.keys(b).every((key) => JSON.stringify(a[key]) === JSON.stringify(b[key]));

function clickCard(uid, event) {
  const want = expected(state, lesson);
  const element = event?.currentTarget ?? null;
  const options = choicesFor(state, uid);
  if (lesson.kind === 'locked') {
    // a locked lesson: the highlighted card does its step; any other card is refused with the step's words
    const match = options.find((option) => want && sameAction(option.action, want));
    if (match) { tryAct(match.action, element); return; }
    if (want && (want.ref === uid) && !options.length) { tryAct(want, element); return; }
    refuse(want ? lesson.steps[state.at].say : 'Lesson done.', element);
    return;
  }
  if (!options.length) { refuse('Nothing to do with it.', element); return; }
  if (options.length === 1) { tryAct(options[0].action, element); return; }
  const box = element?.getBoundingClientRect();
  menuFor(uid, { x: box ? box.left + box.width / 2 : 200, y: box ? box.top + box.height / 2 : 200, element });
}
function menuFor(uid, { x, y, element }) {
  const options = choicesFor(state, uid);
  if (!options.length) return;
  const card = locate(state, uid)?.card;
  openCardMenu({ title: card?.n ?? 'Card', items: options.map((option, index) => ({ id: String(index), label: option.label })), x, y, returnFocus: element, onPick: (id) => tryAct(options[Number(id)].action, element) });
}
function clickTheirs(uid) {
  const want = expected(state, lesson);
  if (lesson.kind === 'locked' && want) refuse(lesson.steps[state.at].say, document.querySelector(`[data-uid="${CSS.escape(uid)}"]`));
  else refuse('Their card.', null);
}

// Extra marks the card drawing doesn't have: power and toughness now, damage, attacking or blocking, what an Equipment is on.
function decorate(button, card) {
  for (const old of button.querySelectorAll(':scope > .tut-mark')) old.remove();
  const add = (className, text, title) => { const mark = make('span', `tut-mark ${className}`, text); if (title) mark.title = title; button.append(mark); };
  if (isCreature(card) && locate(state, card.uid)?.zone === 'battlefield') {
    const now = statsNow(state, card.uid);
    const changed = card.pt && `${now.power}/${now.toughness}` !== card.pt;
    add(`tut-pt${changed ? ' changed' : ''}`, `${now.power}/${now.toughness}`, changed ? `Printed ${card.pt}` : null);
  }
  if (card.dm) add('tut-dmg', `${card.dm} dmg`, card.dt ? 'Damage from deathtouch' : 'Damage marked until end of turn');
  if (state.combat?.attacks[card.uid]) add('tut-role tut-attacking', 'Attacking');
  const blocking = state.combat?.blocks[card.uid];
  if (blocking) add('tut-role tut-blocking', `Blocks ${locate(state, blocking)?.card.n ?? ''}`);
  if (card.att) add('tut-att', `On ${locate(state, card.att)?.card.n ?? ''}`);
}

function drawZone(nodes, container, cards) {
  nodes.place(container, cards.map(view));
  for (const card of cards) { const button = nodes.nodeFor(view(card)); decorate(button, card); }
}

function highlight() {
  for (const old of document.querySelectorAll('.tut-target')) old.classList.remove('tut-target');
  const want = expected(state, lesson);
  if (!want) return;
  let element = null;
  if (want.kind === 'next') element = $('do-next');
  else if (want.kind === 'pass') element = $('do-pass');
  else if (want.kind === 'draw') element = $('do-draw');
  else if (want.kind === 'assign') element = $('assign-go');
  else if (want.ref) element = document.querySelector(`#board .card[data-uid="${CSS.escape(want.ref)}"]`);
  element?.classList.add('tut-target');
}

function renderSteps() {
  const list = $('steps');
  list.replaceChildren();
  const whose = make('li', 'tut-turn', state.active === 'you' ? 'Your turn' : 'Their turn');
  list.append(whose);
  for (const step of STEPS) {
    if (step === 'first-damage' && state.step !== 'first-damage') continue; // (only shown when a first strike step happens)
    const item = make('li', 'tut-step', STEP_WORDS[step]);
    if (step === state.step) { item.classList.add('now'); item.setAttribute('aria-current', 'step'); }
    list.append(item);
  }
}

const pileWords = (side) => `Library ${side.library.length} · Graveyard ${side.graveyard.length}${side.exile.length ? ` · Exile ${side.exile.length}` : ''}`;
const pileTitle = (side) => [side.graveyard.length ? `Graveyard: ${side.graveyard.map((c) => c.n).join(', ')}` : '', side.exile.length ? `Exile: ${side.exile.map((c) => c.n).join(', ')}` : ''].filter(Boolean).join('\n');

function renderAssign() {
  const box = $('assign');
  // (in a guided lesson only while assigning is its step: before that the panel offered a move the lesson would refuse)
  const guidedElsewhere = lesson.kind === 'locked' && expected(state, lesson)?.kind !== 'assign';
  const needs = guidedElsewhere ? [] : assignNeeds(state).filter((need) => !need.done);
  box.hidden = needs.length === 0;
  box.replaceChildren();
  const need = needs[0];
  if (!need) return;
  box.append(make('p', 'tut-assign-title', `${need.n}: assign ${need.power}`));
  const inputs = [];
  const row = (key, label, lethal) => {
    const line = make('label', 'tut-assign-row');
    const words = make('span', 'tut-assign-name', label);
    const input = make('input');
    input.type = 'number'; input.min = '0'; input.max = String(need.power); input.step = '1'; input.value = '0'; input.dataset.key = key;
    line.append(words);
    if (lethal !== null) line.append(make('span', 'tut-lethal', `Lethal: ${lethal}`));
    line.append(input);
    inputs.push(input);
    box.append(line);
  };
  for (const blocker of need.blockers) row(blocker.uid, blocker.n, blocker.lethal);
  if (need.trample) row('player', 'Opponent', null);
  const total = make('p', 'tut-assign-total');
  const go = make('button', '', 'Assign');
  go.type = 'button'; go.id = 'assign-go';
  const read = () => Object.fromEntries(inputs.map((input) => [input.dataset.key, Number(input.value)]).filter(([, n]) => n !== 0));
  const update = () => { const sum = inputs.reduce((n, input) => n + (Number(input.value) || 0), 0); total.textContent = `${sum} of ${need.power}`; total.classList.toggle('off', sum !== need.power); };
  for (const input of inputs) input.addEventListener('input', update);
  go.addEventListener('click', () => tryAct({ kind: 'assign', ref: need.uid, to: read() }, go));
  update();
  box.append(total, go);
}

function renderQuiz() {
  const box = $('quiz');
  box.hidden = lesson.kind !== 'quiz';
  if (box.hidden) return;
  $('quiz-question').textContent = lesson.question;
  const choices = $('quiz-choices');
  choices.replaceChildren();
  lesson.choices.forEach((choice, index) => {
    const button = make('button', 'secondary tut-choice', choice);
    button.type = 'button';
    button.dataset.pick = String(index);
    if (state.wrong === index) button.classList.add('wrong');
    if (state.done && index === lesson.answer) button.classList.add('right');
    button.disabled = state.done;
    button.addEventListener('click', () => tryAct({ kind: 'answer', pick: index }, button));
    choices.append(button);
  });
}

function nextLessonId() {
  const at = ids.indexOf(lesson.id);
  return ids.slice(at + 1).find((id) => !done.includes(id)) ?? ids[at + 1] ?? null;
}

function renderLesson() {
  $('lesson-title').textContent = lesson.title;
  $('lesson-teaches').textContent = lesson.teaches;
  $('opp-life').textContent = `${state.opp.life} life`;
  $('you-life').textContent = `${state.you.life} life`;
  $('you-pool').textContent = `Mana: ${poolWords(state.you.pool)}`;
  $('opp-piles').textContent = pileWords(state.opp); $('opp-piles').title = pileTitle(state.opp);
  $('you-piles').textContent = pileWords(state.you); $('you-piles').title = pileTitle(state.you);
  drawZone(theirs, $('opp-battlefield'), state.opp.battlefield);
  drawZone(yours, $('you-battlefield'), state.you.battlefield);
  drawZone(yours, $('you-hand'), state.you.hand);
  drawZone(yours, $('you-command'), state.you.command);
  $('you-command-wrap').hidden = state.you.command.length === 0;
  const onStack = state.stack.map((item) => ({ ...item.card, uid: item.card.uid }));
  drawZone(theirs, $('stack-cards'), onStack);
  $('stack').hidden = onStack.length === 0;
  renderSteps();
  // the coach
  const quiz = lesson.kind === 'quiz';
  const locked = lesson.kind === 'locked';
  const step = progress(state, lesson);
  $('coach-progress').textContent = locked ? `Step ${step.step} of ${step.of}` : KIND_WORDS[lesson.kind];
  $('coach-say').textContent = state.done ? 'Done!' : state.failed ? 'Not this time.' : locked ? lesson.steps[state.at].say : quiz ? 'Pick an answer.' : lesson.teaches;
  if (state.said && !state.done && !locked) $('coach-say').textContent = `${state.said} ${lesson.teaches}`;
  renderQuiz();
  renderAssign();
  const result = $('result');
  result.hidden = !state.done && !state.failed;
  result.classList.toggle('failed', Boolean(state.failed));
  $('result-title').textContent = state.done ? 'Lesson done' : 'Try again: press Reset';
  $('result-explain').textContent = state.done ? lesson.explain : (lesson.hints?.[0] ?? '');
  const next = state.done ? nextLessonId() : null;
  $('next-lesson').hidden = !next;
  if (next) { $('next-lesson').href = lessonPath(next); $('next-lesson').dataset.lesson = next; }
  $('hint').hidden = !(lesson.hints?.length) || state.done;
  $('hint').disabled = hintsShown >= (lesson.hints?.length ?? 0);
  $('hint-text').hidden = hintsShown === 0;
  $('hint-text').textContent = (lesson.hints ?? []).slice(0, hintsShown).join(' ');
  const rules = $('rules');
  rules.replaceChildren(...lesson.rules.map((rule) => { const item = make('li'); item.append(make('strong', '', rule.cr), document.createTextNode(` ${rule.quote}`)); return item; }));
  $('log').replaceChildren(...state.log.map((line) => make('li', '', line)));
  for (const id of ['do-draw', 'do-pass', 'do-next']) $(id).disabled = quiz || state.done;
  $('board').classList.toggle('tut-quiet', quiz);
  highlight();
}

function openLesson(id) {
  lesson = lessonById(id);
  if (!lesson) { showPicker(); $('picker-count').textContent = 'No such lesson.'; return; }
  state = start(lesson);
  hintsShown = 0;
  $('coach-refused').textContent = '';
  for (const nodes of [yours, theirs]) nodes.clear();
  for (const id2 of ['opp-battlefield', 'you-battlefield', 'you-hand', 'you-command', 'stack-cards']) $(id2).replaceChildren();
  $('picker').hidden = true;
  $('lesson').hidden = false;
  document.title = `Overloaded: ${lesson.title}`;
  renderLesson();
}
function showPicker() {
  lesson = null;
  closeCardMenu();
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
$('reset').addEventListener('click', () => openLesson(lesson.id));
$('hint').addEventListener('click', () => { hintsShown += 1; renderLesson(); });
$('back').addEventListener('click', (event) => { if (event.button !== 0 || event.ctrlKey || event.metaKey) return; event.preventDefault(); go(null); });
$('next-lesson').addEventListener('click', (event) => { if (event.button !== 0 || event.ctrlKey || event.metaKey) return; event.preventDefault(); go(event.currentTarget.dataset.lesson); });
// Enter does the highlighted step (a keyboard path through a guided lesson), unless a button or a box has the focus.
document.addEventListener('keydown', (event) => {
  if (!lesson || event.key !== 'Enter' || event.target.closest?.('button, input, a, select, textarea, [role="menu"]')) return;
  const want = expected(state, lesson);
  if (want && want.kind !== 'assign') { event.preventDefault(); tryAct(want, document.querySelector('.tut-target')); }
});
window.addEventListener('popstate', () => go(lessonFromPath(location.pathname), { push: false }));
mountCardHover(document);

// a test hook: the browser check reads the state (never used by the page itself)
window.__tutorial = { get state() { return state; }, get lesson() { return lesson?.id ?? null; } };

go(lessonFromPath(location.pathname), { push: false });
