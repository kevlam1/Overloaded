// How much table a lesson needs (Kevin, 2026-12-11, log entry 538: every lesson had a table sized for the busiest one, so one Forest
// was a small card among eight empty boxes). The tutorial page sizes each home and shows each pile from this.
// - lands and others: the most cards each side can ever put in its line of lands and its line of other permanents, at most `cap` (the widest
//   line a home has). In a drill, every card the side owns at the start, in any zone (a drill can play cards its solution doesn't); in a
//   guided lesson or a quiz, which allow only their own steps, the most its solution puts on the table.
// - piles: the piles that hold a card at some point of the lesson's solution. The page also shows any pile that holds a card right now, so
//   a card put somewhere unplanned is never hidden.
import { start, act, playersOf } from './runner.mjs';
import { isLand } from './combat.mjs';

export const PILES = ['library', 'graveyard', 'exile', 'command'];
const OWNED = ['hand', 'battlefield', 'library', 'graveyard', 'exile', 'command'];

export function tableUse(lesson, { cap = 4 } = {}) {
  let state = start(lesson);
  const out = {};
  const players = playersOf(state);
  for (const who of players) {
    const cards = OWNED.flatMap((zone) => state[who][zone]).filter((card) => !/\b(Instant|Sorcery)\b/.test(card.t ?? '')); // (an instant or sorcery never stays on the table)
    const lands = cards.filter(isLand).length;
    out[who] = { lands: Math.min(cap, lands), others: Math.min(cap, cards.length - lands), piles: new Set() };
  }
  // A guided lesson or a quiz allows only its own steps, so what its solution puts on the table is all it ever will: its lines are measured from that run.
  const fixedPath = lesson.kind === 'locked' || lesson.kind === 'quiz';
  const most = Object.fromEntries(players.map((who) => [who, { lands: 0, others: 0 }]));
  const note = () => {
    for (const who of players) {
      for (const zone of PILES) if (state[who][zone].length) out[who].piles.add(zone);
      const lands = state[who].battlefield.filter(isLand).length;
      most[who].lands = Math.max(most[who].lands, lands);
      most[who].others = Math.max(most[who].others, state[who].battlefield.length - lands);
    }
  };
  note();
  for (const action of lesson.solution ?? []) {
    try { state = act(state, action, lesson); } catch { break; } // (a solution that stops early still counts what it reached)
    note();
  }
  if (fixedPath) for (const who of players) Object.assign(out[who], { lands: Math.min(cap, most[who].lands), others: Math.min(cap, most[who].others) });
  // (a drill counts what its solution puts down too: a creature taken from the other side isn't owned, 2026-12-16, Control Magic)
  else for (const who of players) Object.assign(out[who], { lands: Math.max(out[who].lands, Math.min(cap, most[who].lands)), others: Math.max(out[who].others, Math.min(cap, most[who].others)) });
  for (const who of players) out[who].piles = PILES.filter((zone) => out[who].piles.has(zone));
  return out;
}
