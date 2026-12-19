// The tap key E and the attack key A on the lesson table (Kevin, 2026-12-19: E on Prodigal Pyromancer in a main phase said "Not now."; "if tapping a creature
// has more than one ability or action that revolves from them, pop-out options should appear"). shared/tutorial/choices.mjs tapChoices is what E offers.
// First a few cases by hand, then every lesson (or with --puzzles every puzzle, which only npm run test:puzzles runs) along its solution: each move that taps
// one of your cards (mana, a {T} ability, an attack) is one E offers, each attack is one A offers, and E or A on a card of yours that can't says why in a few words.
// Run: node scripts/test-tutorial-tap-key.mjs [--puzzles]
import { LESSONS, lessonById } from '../shared/tutorial/lessons/index.mjs';
import { start, act, locate } from '../shared/tutorial/runner.mjs';
import { choicesFor, tapChoices, tapsIt, abilityWords, whyNoTap, whyNoAttack } from '../shared/tutorial/choices.mjs';

const PUZZLES_TOO = process.argv.includes('--puzzles');
const SHORT = 40; // (Kevin, 2026-11-18: UI text a few words)
let checks = 0;
function ok(label, pass, detail = '') {
  checks++;
  if (!pass) { console.error(`FAILED: ${label}${detail ? `: ${detail}` : ''}`); process.exit(1); }
}
const kinds = (options) => options.map((option) => option.action.kind).join(' ');
// the same move: every field of the solution's move as the option has it (a land of one color offers Tap with no mana named)
const same = (option, action) => JSON.stringify(option.action) === JSON.stringify(action) || Object.keys(option.action).every((key) => JSON.stringify(option.action[key]) === JSON.stringify(action[key]));

if (!PUZZLES_TOO) {
  // by hand: Prodigal Pyromancer (its only ability is {T}: 1 damage to any target), with the Collar, two Mountains and Grizzly Bears beside it
  const ping = lessonById('trick-deathtouch-ping');
  const main = start(ping);
  ok('E on Prodigal Pyromancer in a main phase: its ping, at each target', tapChoices(main, 'pyromancer').length > 1 && tapChoices(main, 'pyromancer').every((option) => option.action.kind === 'activate'), kinds(tapChoices(main, 'pyromancer')));
  ok('its menu line says what it does', abilityWords(locate(main, 'pyromancer').card) === '{T}: 1 damage to any target', abilityWords(locate(main, 'pyromancer').card));
  const attackers = { ...structuredClone(main), step: 'attackers', active: 'you' };
  const both = tapChoices(attackers, 'pyromancer');
  ok('E on it in the Attackers step: Attack or its ping', both.some((option) => option.action.kind === 'attack') && both.some((option) => option.action.kind === 'activate'), kinds(both));
  ok('A on it in the Attackers step: Attack only', choicesFor(attackers, 'pyromancer').filter((option) => option.action.kind === 'attack').length === 1);
  ok('E on a Mountain: Tap for red', tapChoices(main, 'mountain-1').length === 1 && tapChoices(main, 'mountain-1')[0].action.kind === 'tap');
  ok('E on the Collar: nothing, it doesn\u2019t tap', tapChoices(main, 'collar').length === 0 && whyNoTap(main, 'collar') === 'Basilisk Collar doesn\u2019t tap.', whyNoTap(main, 'collar'));
  const tapped = act(structuredClone(main), { kind: 'tap', ref: 'mountain-1' }, ping);
  ok('E on a tapped Mountain says so', tapChoices(tapped, 'mountain-1').length === 0 && whyNoTap(tapped, 'mountain-1') === 'Mountain 1 is already tapped.', whyNoTap(tapped, 'mountain-1'));
  const bears = start(lessonById('combat-win-this-turn'));
  ok('E on Grizzly Bears in a main phase: nothing, and why', tapChoices(bears, 'bears').length === 0 && whyNoTap(bears, 'bears') === 'Grizzly Bears taps when it attacks.', whyNoTap(bears, 'bears'));
  ok('A on it in a main phase: why', whyNoAttack(bears, 'bears') === 'Attack in the Attackers step.', whyNoAttack(bears, 'bears'));
  ok('A on a land: it can\u2019t attack', whyNoAttack(main, 'mountain-1') === 'Mountain 1 can\u2019t attack.', whyNoAttack(main, 'mountain-1'));
  const pod = start(lessonById('cmd-attack-everyone'));
  ok('E on a creature at a table of four, in the Attackers step: Attack, at each player (the arrow picks one)', tapChoices(pod, 'bears').length === 3 && tapChoices(pod, 'bears').every((option) => option.action.kind === 'attack' && option.action.target), kinds(tapChoices(pod, 'bears')));
}

// every lesson, or every puzzle, along its solution
const list = PUZZLES_TOO ? (await import('../shared/puzzles/index.mjs')).PUZZLES : LESSONS;
let tapMoves = 0; let menus = 0; let reasons = 0;
for (const lesson of list) {
  const tools = lesson.tools ?? [];
  let state = start(lesson);
  for (const [index, action] of lesson.solution.entries()) {
    const step = `${lesson.id} move ${index + 1} (${action.kind}${action.ref ? ` ${action.ref}` : ''})`;
    const found = action.ref ? locate(state, action.ref) : null;
    if (found?.who === 'you' && found.zone === 'battlefield' && tapsIt(state, { action })) {
      const offered = tapChoices(state, action.ref, tools);
      ok(`${step}: E offers it`, offered.some((option) => same(option, action)), kinds(offered));
      tapMoves++;
      if (new Set(offered.map((option) => option.action.kind)).size > 1 || (offered.length > 1 && !offered.every((option) => option.action.target))) menus++;
      if (action.kind === 'attack') ok(`${step}: A offers it`, choicesFor(state, action.ref, tools).some((option) => option.action.kind === 'attack' && same(option, action)));
    }
    // E and A on every card of yours that can't: a reason of a few words, never "Not now."
    for (const card of state.you.battlefield) {
      if (!tapChoices(state, card.uid, tools).length) { const why = whyNoTap(state, card.uid); ok(`${step}: E on ${card.uid} says why`, why && why.length <= SHORT && why !== 'Not now.', why); reasons++; }
      if (!choicesFor(state, card.uid, tools).some((option) => option.action.kind === 'attack')) { const why = whyNoAttack(state, card.uid); ok(`${step}: A on ${card.uid} says why`, why && why.length <= SHORT && why !== 'Not now.', why); }
    }
    state = act(structuredClone(state), action, lesson);
  }
}
console.log(`${list.length} ${PUZZLES_TOO ? 'puzzles' : 'lessons'}: ${tapMoves} moves that tap a card, all reachable with E (${menus} through a menu of choices); ${reasons} times E says why it can't.`);
console.log(`All ${checks} tap key checks passed.`);
