// Tests for shared/table-sounds.mjs: which of the tutorial's move sounds a change on the tables makes (one check per kind of move).
import { zoneSounds, stackSounds, combatSounds, soundsToPlay, MAX_SOUNDS } from '../shared/table-sounds.mjs';

let checks = 0;
const same = (label, actual, expected) => {
  checks++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) { console.log(`FAILED CHECK: ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); process.exit(1); }
};
const forest = { uid: 'c1', n: 'Forest', t: 'Basic Land — Forest' };
const bears = { uid: 'c2', n: 'Grizzly Bears', t: 'Creature — Bear' };
const ring = { uid: 'c3', n: 'Sol Ring', t: 'Artifact' };
const side = (battlefield = [], graveyard = [], exile = [], life = 20) => ({ zones: { battlefield, graveyard, exile }, life });

same('a land played: the land sound', zoneSounds(side(), side([forest])), ['tut-land']);
same('a creature cast onto the battlefield: no land sound', zoneSounds(side(), side([bears])), []);
same('a creature from the battlefield to the graveyard: dies', zoneSounds(side([bears]), side([], [bears])), ['tut-die']);
same('a creature exiled from the battlefield: dies', zoneSounds(side([bears]), side([], [], [bears])), ['tut-die']);
same('a creature discarded (not from the battlefield): no die sound', zoneSounds(side(), side([], [bears])), []);
same('an artifact to the graveyard: no die sound', zoneSounds(side([ring]), side([], [ring])), []);
same('life goes down: hit', zoneSounds(side([], [], [], 20), side([], [], [], 17)), ['tut-hit']);
same('life goes up: heal', zoneSounds(side([], [], [], 20), side([], [], [], 23)), ['tut-heal']);
same('no life on one side: no life sound', zoneSounds({ zones: {} }, side()), []);
same('nothing changed: nothing', zoneSounds(side([forest], [bears]), side([forest], [bears])), []);
same('a first look (no before): nothing', zoneSounds(null, side([forest])), []);
same('a card added to the stack: cast', stackSounds(0, 1), ['tut-cast']);
same('a card leaving the stack: resolve', stackSounds(2, 1), ['tut-resolve']);
same('the stack unchanged, or a first look: nothing', [stackSounds(1, 1), stackSounds(null, 1)], [[], []]);
same('a new attack: attack', combatSounds({ attacks: 0, blocks: 0 }, { attacks: 2, blocks: 0 }), ['tut-attack']);
same('a new block: block', combatSounds({ attacks: 2, blocks: 0 }, { attacks: 2, blocks: 1 }), ['tut-block']);
same('combat ended: nothing', combatSounds({ attacks: 2, blocks: 1 }, { attacks: 0, blocks: 0 }), []);
same('each sound once, at most three', soundsToPlay(['tut-land', 'tut-land', 'tut-die', 'tut-hit', 'tut-heal']), ['tut-land', 'tut-die', 'tut-hit']);
same('the most a moment plays', MAX_SOUNDS, 3);

console.log(`All ${checks} table sound checks passed.`);
