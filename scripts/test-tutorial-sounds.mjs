// Which sounds each tutorial move makes (shared/tutorial/sounds.mjs): one check per kind of move, each played in a real lesson's own solution.
// Run: node scripts/test-tutorial-sounds.mjs
import { existsSync } from 'node:fs';
import { LESSONS, lessonById } from '../shared/tutorial/lessons/index.mjs';
import { start, act } from '../shared/tutorial/runner.mjs';
import { soundsFor } from '../shared/tutorial/sounds.mjs';
import { SOUND_FILES } from '../shared/sound-settings.mjs';

let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) failures.push(`${label}${detail ? `  (${detail})` : ''}`); };

// the sounds of each move of a lesson's solution: [{ kind, sounds }]
function played(id) {
  const lesson = lessonById(id);
  let state = start(lesson);
  const commanders = new Set(['you', 'opp'].flatMap((who) => state[who].command.map((card) => card.uid)));
  return (lesson.solution ?? []).map((action) => { const next = act(state, action, lesson); const sounds = soundsFor(state, next, commanders); state = next; return { kind: action.kind, sounds }; });
}
// the sounds of the move number `at` (from 0) of a lesson's solution
const soundsAt = (id, at) => played(id)[at]?.sounds ?? [];
const expect = (label, id, at, sound) => check(label, soundsAt(id, at).includes(sound), `${id} move ${at}: ${soundsAt(id, at).join('+')}`);

expect('playing a land thuds', 'basics-play-land', 0, 'tut-land');
expect('tapping a land clicks', 'basics-tap-mana', 0, 'tap');
expect('casting a spell plays the cast sound', 'basics-tap-mana', 1, 'tut-cast');
expect('a spell resolving rings', 'basics-tap-mana', 2, 'tut-resolve');
expect('damage to a player thumps', 'basics-tap-mana', 2, 'tut-hit');
expect('drawing a card plays the draw sound', 'table-draw-tap', 0, 'draw');
expect('the next step ticks when nothing else sounds', 'table-steps', 0, 'tick');
expect('attacking swooshes', 'basics-attack', 2, 'tut-attack');
expect('blocking knocks', 'basics-block', 1, 'tut-block');
expect('a creature dying plays the death sound', 'basics-instant-vs-sorcery', 2, 'tut-die');
expect('gaining life plays the heal sound', 'kw-lifelink', 2, 'tut-heal');
expect('a countered spell fizzles', 'stack-counterspell', 3, 'tut-fizzle');
expect('a spell whose target is gone fizzles', 'stack-fizzle', 3, 'tut-fizzle');
check('a spell that fizzles does not also ring', !soundsAt('stack-fizzle', 3).includes('tut-resolve'));
expect('finding a part of the card ticks', 'cards-read-a-card', 0, 'tick');
expect('an ability going on the stack plays the cast sound', 'trick-deathtouch-ping', 3, 'tut-cast');
expect('paying 2 life for {G/P} thumps', 'cards-phyrexian', 0, 'tut-hit');
expect('your turn starting plays the your-turn sound', 'basics-whole-turn', 0, 'yourturn');
expect('a commander entering plays the commander effect', 'cmd-cast-commander', 2, 'commander');
check('finishing a lesson plays victory, once, last', LESSONS.every((lesson) => { const all = played(lesson.id).map((move) => move.sounds); const wins = all.flat().filter((name) => name === 'victory').length; return wins === 1 && all.at(-1).at(-1) === 'victory'; }));
{ const lesson = lessonById('basics-combat-damage'); const state = start(lesson); const wrong = [0, 1, 2, 3].find((pick) => pick !== lesson.answer); const next = act(state, { kind: 'answer', pick: wrong }, lesson); check('a wrong answer pokes', soundsFor(state, next).includes('poke'), soundsFor(state, next).join('+')); }
check('what you did sounds before what it caused (attack before damage)', ((list) => list.indexOf('tut-attack') < list.indexOf('tut-hit'))(soundsAt('kw-vigilance', 0)));
check('every sound named has a file (victory, yourturn and commander pick theirs)', LESSONS.every((lesson) => played(lesson.id).every((move) => move.sounds.every((name) => ['victory', 'yourturn', 'commander'].includes(name) || (Object.hasOwn(SOUND_FILES, name) && existsSync(`frontend/public${SOUND_FILES[name]}`))))));

if (failures.length) { for (const failure of failures) console.log(`FAIL  ${failure}`); console.log(`${failures.length} of ${checks} tutorial sound checks FAILED.`); process.exit(1); }
console.log(`All ${checks} tutorial sound checks passed.`);
