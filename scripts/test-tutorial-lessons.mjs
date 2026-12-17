// The gate every tutorial lesson must pass (shared/tutorial/lessons/*.mjs, docs/tutorial-plan.md): its shape, its setup, its solution played
// through the runner to the end, every wrong move of a locked lesson refused without changing anything, and every wrong quiz answer leaving it
// unfinished. Run: node scripts/test-tutorial-lessons.mjs
import { LESSONS, CATEGORIES, CARDS } from '../shared/tutorial/lessons/index.mjs';
import { start, act, allowed, candidates, expected } from '../shared/tutorial/runner.mjs';
import { LESSON_ID } from '../shared/tutorial/route.mjs';
import { choicesFor } from '../shared/tutorial/choices.mjs';
import { tableUse } from '../shared/tutorial/table-use.mjs';

// What the page does with a click on a card in a guided lesson (frontend/pages/tutorial/tutorial.js clickCard): one of the card's offered
// actions that matches the expected step, or the step itself when the card offers nothing. A step a click can't do can only be done with Enter.
const clickDoes = (state, want, tools = []) => { const options = choicesFor(state, want.ref, tools); // (tools: the lesson's table tools, 2026-12-17)
 return options.some((option) => Object.keys(want).every((key) => JSON.stringify(option.action[key]) === JSON.stringify(want[key]))) || options.length === 0; };

let checks = 0;
function ok(label, pass, detail = '') {
  checks++;
  if (!pass) { console.error(`FAILED: ${label}${detail ? `: ${detail}` : ''}`); process.exit(1); }
}
const KINDS = ['locked', 'drill', 'quiz'];
const SHORT = 40; // (Kevin, 2026-11-18: UI text a few words)
const categoryIds = CATEGORIES.map((category) => category.id);
const seen = new Set();

for (const lesson of LESSONS) {
  const name = lesson.id;
  // shape
  ok(`${name}: an id of lowercase words`, LESSON_ID.test(lesson.id));
  ok(`${name}: the id is used once`, !seen.has(lesson.id)); seen.add(lesson.id);
  ok(`${name}: a known category`, categoryIds.includes(lesson.category), lesson.category);
  ok(`${name}: a known kind`, KINDS.includes(lesson.kind), lesson.kind);
  ok(`${name}: level 1 to 3`, [1, 2, 3].includes(lesson.level));
  ok(`${name}: a short title`, typeof lesson.title === 'string' && lesson.title.length > 0 && lesson.title.length <= 32, lesson.title);
  ok(`${name}: a one-line teaches`, typeof lesson.teaches === 'string' && lesson.teaches.length <= 60, lesson.teaches);
  ok(`${name}: an explanation`, typeof lesson.explain === 'string' && lesson.explain.length > 0 && lesson.explain.length <= 300);
  ok(`${name}: at least one rule, each with a number and a short quote`, Array.isArray(lesson.rules) && lesson.rules.length > 0 && lesson.rules.every((rule) => /^\d{3}(\.\d+[a-z]?)?$/.test(rule.cr) && typeof rule.quote === 'string' && rule.quote.length > 10 && rule.quote.length <= 200), JSON.stringify(lesson.rules));
  ok(`${name}: hints are short`, (lesson.hints ?? []).every((hint) => hint.length <= SHORT), JSON.stringify(lesson.hints));
  ok(`${name}: a solution`, Array.isArray(lesson.solution) && lesson.solution.length > 0);
  if (lesson.kind === 'locked') ok(`${name}: locked steps say a few words and expect an action`, Array.isArray(lesson.steps) && lesson.steps.length > 0 && lesson.steps.every((step) => step.say.length <= SHORT && step.expect?.kind), JSON.stringify(lesson.steps?.map((step) => step.say)));
  if (lesson.kind === 'drill') ok(`${name}: a drill has a goal`, typeof lesson.goal === 'function');
  if (lesson.kind === 'locked') ok(`${name}: no step names a button the page lacks`, lesson.steps.every((step) => !/\bPass\b/.test(step.say)), lesson.steps.map((step) => step.say).join(' / ')); // (Kevin, 2026-12-11, new players: the button is Resolve, there is no Pass)
  if (lesson.kind === 'drill') ok(`${name}: a drill says its goal in a few words`, typeof lesson.aim === 'string' && lesson.aim.length > 0 && lesson.aim.length <= SHORT, String(lesson.aim)); // (Kevin, 2026-12-11: the goal was never said)
  if (lesson.kind === 'quiz') ok(`${name}: a quiz has a short question, choices and the right answer`, lesson.question?.length <= 60 && Array.isArray(lesson.choices) && lesson.choices.length >= 2 && lesson.choices.every((choice) => choice.length <= SHORT) && Number.isInteger(lesson.answer) && lesson.answer >= 0 && lesson.answer < lesson.choices.length);

  // setup
  let state;
  try { state = start(lesson); } catch (error) { ok(`${name}: the setup builds`, false, error.message); }
  ok(`${name}: it isn't finished or lost at the start`, !state.done && !state.lost);
  const uids = [...['you', 'opp'].flatMap((who) => ['hand', 'battlefield', 'library', 'graveyard', 'exile', 'command'].flatMap((zone) => state[who][zone].map((card) => card.uid)))];
  ok(`${name}: every card has its own id`, new Set(uids).size === uids.length, uids.join());

  // the solution, step by step; a locked lesson refuses every other move first
  for (const [index, action] of lesson.solution.entries()) {
    if (lesson.kind === 'locked') {
      ok(`${name}: step ${index + 1} of the solution is the expected one`, JSON.stringify(expected(state, lesson)) === JSON.stringify(action), `${JSON.stringify(expected(state, lesson))} vs ${JSON.stringify(action)}`);
      const wrong = candidates(state).filter((each) => JSON.stringify(each) !== JSON.stringify(action));
      const before = JSON.stringify(state);
      ok(`${name}: step ${index + 1} refuses every other move`, wrong.every((each) => !allowed(state, each, lesson).ok), JSON.stringify(wrong.find((each) => allowed(state, each, lesson).ok)));
      ok(`${name}: ...and checking them changes nothing`, JSON.stringify(state) === before);
      if (action.ref && !['assign'].includes(action.kind)) ok(`${name}: step ${index + 1} can be done by clicking its card`, clickDoes(state, action, lesson.tools), JSON.stringify({ action, offered: choicesFor(state, action.ref, lesson.tools).map((o) => o.label) }));
    }
    if (lesson.kind === 'quiz') for (const pick of lesson.choices.keys()) if (pick !== lesson.answer) {
      const after = act(state, { kind: 'answer', pick }, lesson);
      ok(`${name}: the wrong answer ${pick} doesn't finish it`, !after.done && after.wrong === pick);
    }
    const check = allowed(state, action, lesson);
    ok(`${name}: solution step ${index + 1} (${action.kind}) is allowed`, check.ok, check.reason);
    state = act(state, action, lesson);
  }
  ok(`${name}: the solution finishes the lesson`, state.done && !state.lost, JSON.stringify({ done: state.done, lost: state.lost, step: state.step, life: [state.you.life, state.opp.life] }));
}
// 704.5b: drawing from an empty library loses (the runner used to skip the draw)
{
  const lesson = { id: 'empty-draw', kind: 'drill', cards: CARDS, setup: { step: 'upkeep' }, goal: () => false, steps: [] };
  const after = act(start(lesson), { kind: 'next' }, lesson);
  ok('drawing from an empty library loses the game', after.step === 'draw' && after.lost === 'you', JSON.stringify({ step: after.step, lost: after.lost }));
}
// A study lesson's parts never overlap (Kevin, 2026-12-15: "The boxes are not organized well and overlap"): no point of the card, on a 0.2% grid, is inside
// two parts. A part is a box [x, y, w, h] or points (an outline); inside means within the outline (even-odd rule).
{
  const outline = (part) => part.points ?? ((x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]])(...part.box);
  const inside = (points, px, py) => { let hit = false; for (let i = 0, j = points.length - 1; i < points.length; j = i++) { const [xi, yi] = points[i], [xj, yj] = points[j]; if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit; } return hit; };
  for (const lesson of LESSONS.filter((each) => each.study)) {
    const shapes = lesson.study.parts.map((part) => ({ id: part.id, points: outline(part) }));
    const both = [];
    for (let x = 0.1; x < 100; x += 0.2) for (let y = 0.1; y < 100; y += 0.2) { const hits = shapes.filter((shape) => inside(shape.points, x, y)); if (hits.length > 1) both.push(`${hits.map((hit) => hit.id).join('+')} at ${x.toFixed(1)},${y.toFixed(1)}`); }
    ok(`${lesson.id}: no two parts of the card overlap`, both.length === 0, both.slice(0, 3).join('; '));
    ok(`${lesson.id}: every part has a label side and height`, lesson.study.parts.every((part) => ['left', 'right'].includes(part.label?.side) && part.label.at >= 0 && part.label.at <= 100));
  }
}
// A table of more than two (cmd-attack-everyone): the page draws the second and third opponents' homes small and without cards, so no lesson gives them any
// (frontend/pages/tutorial/tutorial.js applyPlane); and the drill isn't won by sending every attacker at one player.
for (const lesson of LESSONS.filter((each) => each.setup?.opp2 || each.setup?.opp3)) {
  const state = start(lesson);
  ok(`${lesson.id}: the other opponents hold no cards`, ['opp2', 'opp3'].every((who) => !state[who] || ['battlefield', 'hand', 'library', 'graveyard', 'exile', 'command'].every((zone) => !state[who][zone].length)));
}
{
  const lesson = LESSONS.find((each) => each.id === 'cmd-attack-everyone');
  const one = [{ kind: 'attack', ref: 'isamaru', target: 'opp' }, { kind: 'attack', ref: 'bears', target: 'opp' }, { kind: 'attack', ref: 'giant', target: 'opp' }, { kind: 'next' }, { kind: 'next' }].reduce((state, action) => act(state, action, lesson), start(lesson));
  ok('cmd-attack-everyone: all three at one player fails the drill', one.failed && !one.done && one.opp.life === 33, JSON.stringify({ failed: one.failed, done: one.done, life: one.opp.life }));
}
// The lessons of 2026-12-16: the tempting wrong move fails each drill (a drill that can't be lost teaches nothing).
{
  const NEXT = { kind: 'next' };
  const play = (id, actions) => { const lesson = LESSONS.find((each) => each.id === id); return actions.reduce((state, action) => act(state, action, lesson), start(lesson)); };
  const wrong = {
    'turn-empty-library': [NEXT], // (on to the draw step without the Shock)
    'kw-flyer-blocks': [NEXT], // (no block)
    'combat-flash-blocker': [NEXT], // (to blockers with the Bear still in hand)
    'combat-attack-planeswalker': [{ kind: 'attack', ref: 'giant', target: 'opp' }, { kind: 'attack', ref: 'bears', target: 'opp' }, NEXT, NEXT], // (both at the player)
    'cmd-counter-commander': [{ kind: 'pass' }], // (Isamaru resolves)
  };
  for (const [id, actions] of Object.entries(wrong)) { const after = play(id, actions); ok(`${id}: the wrong move fails it`, after.failed && !after.done, JSON.stringify({ failed: after.failed, done: after.done, step: after.step })); }
  // (the engine step of 2026-12-16: ideas 8 to 13)
  const more = {
    'trick-legend-rule': [{ kind: 'tap', ref: 'plains' }, { kind: 'cast', ref: 'isamaru-new' }, { kind: 'pass' }, { kind: 'keep', ref: 'isamaru-old' }], // (keeps the one with Pacifism)
    'extras-counters-cancel': [NEXT, { kind: 'block', ref: 'giant', on: 'ram-gang' }, NEXT], // (the 3/3 blocks: three -1/-1 counters kill it)
    'combat-borrowed-giant': [NEXT, NEXT, { kind: 'attack', ref: 'bears' }, NEXT, NEXT], // (attacks without Control Magic: the Giant blocks)
    'extras-treasure': [{ kind: 'pass' }], // (the Shock resolves)
  };
  for (const [id, actions] of Object.entries(more)) { const after = play(id, actions); ok(`${id}: the wrong move fails it`, after.failed && !after.done, JSON.stringify({ failed: after.failed, done: after.done, step: after.step })); }
  const legend = LESSONS.find((each) => each.id === 'trick-legend-rule');
  const choosing = play('trick-legend-rule', [{ kind: 'tap', ref: 'plains' }, { kind: 'cast', ref: 'isamaru-new' }, { kind: 'pass' }]);
  ok('trick-legend-rule: while the choice is open, nothing else is allowed', allowed(choosing, NEXT, legend).reason === 'Choose which to keep.');
  const borrowed = LESSONS.find((each) => each.id === 'combat-borrowed-giant');
  const taken = play('combat-borrowed-giant', [1, 2, 3, 4].map((n) => ({ kind: 'tap', ref: `island-${n}` })).concat([{ kind: 'cast', ref: 'control-magic', target: 'giant' }, { kind: 'pass' }, NEXT, NEXT]));
  ok('combat-borrowed-giant: the Giant just taken can’t attack', allowed(taken, { kind: 'attack', ref: 'giant' }, borrowed).reason === 'Just taken: can’t attack yet.');
  // (the engine step of 2026-12-16, ideas 14 to 18)
  const later = {
    'kw-protection': [NEXT, NEXT], // (no block: the Paladin's first-strike 2 takes your last 2)
    'kw-ward': [{ kind: 'tap', ref: 'mountain-1' }, { kind: 'cast', ref: 'goblin' }, { kind: 'pass' }, { kind: 'tap', ref: 'mountain-2' }, { kind: 'cast', ref: 'shock', target: 'guard' }, { kind: 'pass' }, { kind: 'ward', pay: false }], // (the Goblin first: {2} left short)
    'extras-scry': [{ kind: 'tap', ref: 'island' }, { kind: 'cast', ref: 'opt' }, { kind: 'pass' }, { kind: 'scry', bottom: [] }], // (keeps the Forest and draws it)
    'kw-infect': [{ kind: 'attack', ref: 'elf' }, { kind: 'attack', ref: 'giant' }, NEXT, { kind: 'tap', ref: 'forest' }, { kind: 'cast', ref: 'growth', target: 'giant' }, { kind: 'pass' }, NEXT], // (Growth on the Giant: 6 life, 9 poison)
  };
  for (const [id, actions] of Object.entries(later)) { const after = play(id, actions); ok(`${id}: the wrong move fails it`, after.failed && !after.done, JSON.stringify({ failed: after.failed, done: after.done, step: after.step })); }
  const paladin = LESSONS.find((each) => each.id === 'kw-protection');
  const blocking = play('kw-protection', [NEXT]);
  ok('kw-protection: the red Goblin can’t block it', allowed(blocking, { kind: 'block', ref: 'goblin', on: 'paladin' }, paladin).reason === 'Protection from red: can’t block it.');
  ok('kw-protection: the red Shock can’t target it', allowed(blocking, { kind: 'cast', ref: 'shock', target: 'paladin' }, paladin).reason === 'Protection from red.');
  const ward = LESSONS.find((each) => each.id === 'kw-ward');
  const short = play('kw-ward', later['kw-ward'].slice(0, -1).concat([{ kind: 'tap', ref: 'mountain-3' }]));
  ok('kw-ward: with one Mountain left, paying {2} is refused', allowed(short, { kind: 'ward', pay: true }, ward).reason === 'Tap for {2} first.');
  const scry = LESSONS.find((each) => each.id === 'extras-scry');
  const looking = play('extras-scry', later['extras-scry'].slice(0, -1));
  ok('extras-scry: while you look, Next is refused', allowed(looking, NEXT, scry).reason === 'Top or bottom?');
  // (the tutorial plan's remaining lessons, 2026-12-17)
  const rest = {
    'basics-paying-costs': [{ kind: 'tap', ref: 'forest-1' }, { kind: 'tap', ref: 'mountain' }, { kind: 'cast', ref: 'bears' }], // (the Bears' {1} paid with the only red)
    'combat-tapped-blocker-hits': [{ kind: 'tap', ref: 'plains' }, { kind: 'tap', ref: 'forest' }, { kind: 'cast', ref: 'pressure', target: 'giant' }, { kind: 'pass' }, NEXT], // (the tapped Giant still deals 3)
    'trick-deathtouch-split': [{ kind: 'assign', ref: 'aetherborn', to: { 'bears-1': 2 } }, NEXT], // (2 on one: the other lives)
    'trick-token-bounce': [{ kind: 'tap', ref: 'island' }, { kind: 'cast', ref: 'unsummon', target: 'giant' }, { kind: 'pass' }], // (the Giant only goes to their hand)
    'kw-defender': [NEXT, NEXT], // (no attack)
  };
  for (const [id, actions] of Object.entries(rest)) { const after = play(id, actions); ok(`${id}: the wrong move fails it`, after.failed && !after.done, JSON.stringify({ failed: after.failed, done: after.done, step: after.step })); }
  const defender = LESSONS.find((each) => each.id === 'kw-defender');
  ok('kw-defender: the Wall can’t attack', allowed(play('kw-defender', []), { kind: 'attack', ref: 'wall' }, defender).reason === 'Defender can’t attack.');
  const paying = play('basics-paying-costs', [{ kind: 'tap', ref: 'forest-1' }, { kind: 'tap', ref: 'forest-2' }, { kind: 'tap', ref: 'mountain' }, { kind: 'cast', ref: 'bears' }]);
  ok('basics-paying-costs: with all three tapped, the Bears’ {1} is paid with green and the red stays', paying.you.pool.R === 1 && !paying.failed, JSON.stringify(paying.you.pool));
  const bounced = play('trick-token-bounce', LESSONS.find((each) => each.id === 'trick-token-bounce').solution);
  ok('trick-token-bounce: the Elephant token is in no zone at all', !['battlefield', 'hand', 'graveyard', 'exile', 'library'].some((zone) => bounced.opp[zone].some((card) => card.uid === 'elephant')));
  const collar = LESSONS.find((each) => each.id === 'trick-equipment-stays');
  ok('trick-equipment-stays: equipping before the Shock resolves is refused', !allowed(start(collar), { kind: 'equip', ref: 'collar', on: 'elves', free: true }, collar).ok);
}
// No lesson puts more than 4 cards in a line of a home: the page draws 4 places a line (LINE_PLACES in frontend/pages/tutorial/tutorial.js), and a fifth card
// lay over the Library (2026-12-16: a lesson with five Islands; Claude's screenshot showed it)
for (const lesson of LESSONS) {
  const use = tableUse(lesson, { cap: Infinity });
  ok(`${lesson.id}: at most 4 cards in a line`, Object.values(use).every((side) => side.lands <= 4 && side.others <= 4), JSON.stringify(use));
}
// A lesson's picture (the card the lesson list shows) is a card in the lesson as it starts: in a zone or on the stack
for (const lesson of LESSONS.filter((each) => each.picture)) {
  const state = start(lesson);
  const names = [...['you', 'opp'].flatMap((who) => ['hand', 'battlefield', 'library', 'graveyard', 'exile', 'command'].flatMap((zone) => state[who][zone])), ...state.stack.map((item) => item.card)].map((card) => card.n);
  ok(`${lesson.id}: its picture is a card in the lesson`, names.includes(lesson.picture), lesson.picture);
}
ok('every card in the table has an id, a type and keywords', Object.values(CARDS).every((card) => typeof card.i === 'string' && typeof card.t === 'string' && Array.isArray(card.k)));

console.log(`All ${checks} tutorial lesson checks passed (${LESSONS.length} lessons).`);
