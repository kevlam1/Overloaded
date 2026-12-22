// Puzzles (docs/puzzles-plan.md; Kevin, 2026-12-19): a fixed board where a win exists this turn, played on the lesson engine
// (shared/tutorial/runner.mjs). A puzzle is a drill lesson with the fields below added. Plain JavaScript with no browser code, so Node tests load it.
//
// A puzzle: { id, kind: 'drill', title, stars (1 to 6; 6 is Master), pod (2: you and one opponent; 4: you and three), aim (what goalOf says: "Take them from 4 to 0."),
//   ideas: [the key ideas of the solution, a few words each, never shown before it is solved], answers: [what an opponent will do, shown before
//   you start, a few words each: "Counters your first spell."], setup (as a lesson's), goal(state), fail(state), react?(state, action) (built from
//   `reactions`, step 2 of the plan), hints, explain, solution: [actions], bait: [{ ref, why, line: [actions] }] (each bait card, why it looks
//   right, and a line with it that must lose), picture? (the card the list shows) }.
import { CARD_DATA } from '../tutorial/card-data.mjs';

// The stars (Kevin: "1-5 stars, ensure proper difficulty scaling. 1-2 stars probably shouldn't need bait cards, especially #1"). Each star adds one
// kind of difficulty to the one below. [least, most] of: the key ideas, the actions (the solution's real choices: not Next, not passing priority,
// not tapping a land for mana), the bait cards, and the opponents' answers (a lock counts as one).
export const STAR_RULES = {
  1: { ideas: [1, 1], actions: [3, 6], bait: [0, 0], answers: [0, 0] },
  2: { ideas: [2, 2], actions: [5, 8], bait: [0, 0], answers: [0, 0] },
  3: { ideas: [2, 2], actions: [6, 10], bait: [1, 1], answers: [1, 1] },
  4: { ideas: [3, 3], actions: [8, 13], bait: [2, 2], answers: [1, 2] },
  5: { ideas: [3, 9], actions: [10, 60], bait: [3, 9], answers: [2, 9] },
  // Master (Kevin, 2026-12-21): more ideas, bait and answers to combine, but no more moves than 5 stars: the solver's BUDGET is the real ceiling, and
  // drafts with 11 to 14 moves and four answers ran past it.
  6: { ideas: [4, 9], actions: [10, 80], bait: [4, 9], answers: [3, 9] },
};
const MEASURES = { ideas: 'key ideas', actions: 'actions', bait: 'bait cards', answers: 'answers' };

const SEAT_KEYS = ['you', 'opp', 'opp2', 'opp3'];
const ZONES = ['hand', 'battlefield', 'library', 'graveyard', 'exile', 'command'];
const refOf = (entry) => (typeof entry === 'string' ? null : entry?.ref ?? null);
const nameOf = (entry) => (typeof entry === 'string' ? entry : entry?.name ?? null);

// Every card the setup puts down: [{ who, zone, ref, name }].
export function setupCards(setup = {}) {
  const out = [];
  for (const who of SEAT_KEYS) for (const zone of ZONES) for (const entry of setup[who]?.[zone] ?? []) out.push({ who, zone, ref: refOf(entry), name: nameOf(entry) });
  return out;
}

const isLandName = (name, cards = null) => /\bLand\b/.test((cards?.[name] ?? CARD_DATA[name])?.t ?? '');

// The solution's real choices: not Next, not passing priority, not tapping a land for mana (the solver's default key actions too).
export function realActions(puzzle) {
  const lands = new Set(setupCards(puzzle.setup).filter((card) => card.ref && isLandName(card.name, puzzle.cards)).map((card) => card.ref));
  return (puzzle.solution ?? []).filter((action) => action && !['next', 'pass'].includes(action.kind) && !(action.kind === 'tap' && lands.has(action.ref)));
}
// How the puzzle measures up against STAR_RULES.
export function measure(puzzle) {
  return { ideas: (puzzle.ideas ?? []).length, actions: realActions(puzzle).length, bait: (puzzle.bait ?? []).length, answers: (puzzle.answers ?? []).length };
}

// What a puzzle asks (Kevin, 2026-12-21: "the goal of each puzzle should be clear. whether its to win that round or survive the round"), from its setup:
//   win: every opponent out this turn (life or 10 poison); out: only the players in `lethal` (a table of four); survive: live to your own turn
//   (the board is set in their turn, their attack declared).
// { kind, words (the label the list and the coach show), aim (what the puzzle's aim must say, word for word, so the numbers match the board) }.
export function goalOf(puzzle) {
  const setup = puzzle?.setup ?? {};
  const life = (who) => setup[who]?.life ?? 20;
  const mine = life('you') === 20 ? '' : ` You have ${life('you')} life.`;
  if (setup.active === 'opp') return { kind: 'survive', words: 'Survive their attack', aim: `They attack. You have ${life('you')} life.` };
  const foes = SEAT_KEYS.filter((who) => who === 'opp' || (who !== 'you' && setup[who]));
  const lethal = puzzle?.lethal ?? foes;
  if (lethal.length < foes.length) {
    const names = lethal.map((who) => setup[who]?.name ?? who).join(' and ');
    return { kind: 'out', words: `Take out ${names} this turn`, aim: lethal.length === 1 ? `Take ${names} from ${life(lethal[0])} to 0.${mine}` : `Take ${names} to 0.${mine}` };
  }
  const poison = setup.opp?.poison;
  const aim = foes.length > 1 ? `Take all ${foes.length === 3 ? 'three' : 'two'} to 0.` : poison ? `Take them from ${poison} to 10 poison.` : `Take them from ${life('opp')} to 0.`;
  return { kind: 'win', words: 'Win this turn', aim: aim + mine };
}

// What is wrong with a puzzle, as short lines; [] when nothing is.
export function puzzleProblems(puzzle) {
  const problems = [];
  const words = (value, most) => typeof value === 'string' && value.trim().length > 0 && value.length <= most;
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(puzzle?.id ?? '')) problems.push('id: lowercase words joined by -');
  if (puzzle?.kind !== 'drill') problems.push('kind: a puzzle is a drill');
  if (!words(puzzle?.title, 40)) problems.push('title: 1 to 40 characters');
  if (!words(puzzle?.aim, 40)) problems.push('aim: 1 to 40 characters');
  else if (puzzle.aim !== goalOf(puzzle).aim) problems.push(`aim: "${goalOf(puzzle).aim}" (it says the numbers on the board)`);
  if (!Number.isInteger(puzzle?.stars) || puzzle.stars < 1 || puzzle.stars > 6) problems.push('stars: 1 to 6');
  if (![2, 4].includes(puzzle?.pod)) problems.push('pod: 2 or 4 players');
  else {
    const seats = SEAT_KEYS.filter((who) => who === 'you' || who === 'opp' || puzzle.setup?.[who]).length;
    if (seats !== puzzle.pod) problems.push(`pod: ${puzzle.pod} players, the setup seats ${seats}`);
  }
  if (typeof puzzle?.goal !== 'function') problems.push('goal: a function');
  if (typeof puzzle?.fail !== 'function') problems.push('fail: a function (when the turn is lost)');
  for (const key of ['ideas', 'answers']) if (!Array.isArray(puzzle?.[key]) || !puzzle[key].every((line) => words(line, 48))) problems.push(`${key}: a list of short lines`);
  if (!Array.isArray(puzzle?.hints) || puzzle.hints.length === 0 || !puzzle.hints.every((line) => words(line, 60))) problems.push('hints: at least one short line');
  if (!words(puzzle?.explain, 600)) problems.push('explain: what the solution does');
  if (!Array.isArray(puzzle?.solution) || puzzle.solution.length === 0) problems.push('solution: a list of actions');
  const mine = new Set(setupCards(puzzle?.setup).filter((card) => card.who === 'you' && card.ref).map((card) => card.ref));
  if (!Array.isArray(puzzle?.bait)) problems.push('bait: a list (empty below 3 stars)');
  else for (const [n, bait] of puzzle.bait.entries()) {
    if (!mine.has(bait?.ref)) problems.push(`bait ${n + 1}: ref must be one of your cards`);
    if (!words(bait?.why, 120)) problems.push(`bait ${n + 1}: why it looks right`);
    if (!Array.isArray(bait?.line) || bait.line.length === 0) problems.push(`bait ${n + 1}: a line that must lose`);
  }
  const rules = STAR_RULES[puzzle?.stars];
  if (rules && problems.length === 0) {
    const has = measure(puzzle);
    for (const [key, [least, most]] of Object.entries(rules)) {
      if (has[key] < least || has[key] > most) problems.push(`${puzzle.stars} stars: ${least === most ? least : `${least} to ${most}`} ${MEASURES[key]}, has ${has[key]}`);
    }
  }
  return problems;
}
