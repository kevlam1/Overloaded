// How much table each lesson needs (shared/tutorial/table-use.mjs): the tutorial page sizes each home and shows each pile from it.
// Run: node scripts/test-tutorial-table.mjs
import { LESSONS, lessonById } from '../shared/tutorial/lessons/index.mjs';
import { tableUse } from '../shared/tutorial/table-use.mjs';
import { start, act } from '../shared/tutorial/runner.mjs';
import { isLand } from '../shared/tutorial/combat.mjs';

let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) failures.push(`${label}${detail ? `  (${detail})` : ''}`); };
const same = (label, actual, expected) => check(label, JSON.stringify(actual) === JSON.stringify(expected), `got ${JSON.stringify(actual)}`);

same('Draw, tap, untap: one land of yours, and only the two libraries', tableUse(lessonById('table-draw-tap')), { you: { lands: 1, others: 0, piles: ['library'] }, opp: { lands: 0, others: 0, piles: ['library'] } });
same('a drill counts every permanent card a side owns, and never an instant or sorcery (Hexproof: your Mountain, not your Shock)', [tableUse(lessonById('kw-hexproof')).you.lands, tableUse(lessonById('kw-hexproof')).you.others], [1, 0]);
check('a Commander lesson uses your command zone', tableUse(lessonById('cmd-tax')).you.piles.includes('command'));
check('a lesson with no graveyard in its run shows none', !tableUse(lessonById('table-draw-tap')).you.piles.includes('graveyard'));

// the safety check: at every step of every lesson's solution, each side's lines hold no more cards than its home was sized for
for (const lesson of LESSONS) {
  const use = tableUse(lesson);
  let state = start(lesson);
  let worst = null;
  const look = () => {
    for (const who of ['you', 'opp']) {
      const lands = state[who].battlefield.filter(isLand).length;
      const others = state[who].battlefield.length - lands;
      if (lands > use[who].lands || others > use[who].others) worst = `${who}: ${lands} lands and ${others} others, sized ${use[who].lands} and ${use[who].others}`;
      for (const zone of ['library', 'graveyard', 'exile', 'command']) if (state[who][zone].length && !use[who].piles.includes(zone)) worst = `${who}'s ${zone} holds a card but is left out`;
    }
  };
  look();
  for (const action of lesson.solution) { state = act(state, action, lesson); look(); }
  check(`${lesson.id}: its table holds everything its solution puts down`, worst === null, worst ?? '');
}

if (failures.length) { console.error(`FAILED: ${failures.length} of ${checks} tutorial table checks:\n${failures.join('\n')}`); process.exit(1); }
console.log(`All ${checks} tutorial table checks passed (${LESSONS.length} lessons).`);
