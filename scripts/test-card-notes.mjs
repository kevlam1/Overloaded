// The notes beside the Alt picture (shared/card-notes.mjs, shared/keyword-glossary.mjs). One check per behavior.
import { cardNotes } from '../shared/card-notes.mjs';
import { keywordNotes, GLOSSARY_ICONS } from '../shared/keyword-glossary.mjs';
import { manaIconUrl } from '../shared/mana-icons.mjs';
import { COUNTER_ICONS, KEYWORD_COUNTERS } from '../shared/counter-catalog.mjs';

let checks = 0;
const same = (label, got, want) => { checks += 1; if (JSON.stringify(got) !== JSON.stringify(want)) { console.log('FAILED CHECK:', label, JSON.stringify(got), 'expected', JSON.stringify(want)); process.exit(1); } };

same('a keyword the card does not explain, like Flying, gets its meaning and its icon', cardNotes({ k: ['Flying'] }).map((n) => [n.name, Boolean(n.text), n.icon]), [['Flying', true, 'ability-flying']]);
same('a keyword with no entry keeps its name, after the known ones', keywordNotes(['Gelato', 'Haste']).map((n) => [n.name, n.text === null]), [['Haste', false], ['Gelato', true]]);
same('Jump beside Jump-start shows only Jump-start, and Commander ninjutsu says what it does (2026-12-03 feedback)', [keywordNotes(['Jump', 'Jump-start']).map((n) => n.name), /unblocked attacker/.test(keywordNotes(['Commander ninjutsu'])[0].text)], [['Jump-start'], true]);
same('Populate has a note (2026-12-03 feedback)', keywordNotes(['Populate'])[0].text !== null, true);
same('every typecycling and landwalk has the note of its family, and a one-card name ending in Walk does not', keywordNotes(['Swampcycling', 'Basic landcycling', 'Islandwalk', 'Nonbasic landwalk', 'Wind Walk']).map((n) => n.text === null), [false, false, false, false, true]);
same('the state comes first: summoning sick, then the counters, then the keywords', cardNotes({ sick: true, ct: { p: 2 }, k: ['Trample'] }).map((n) => n.name), ['Summoning sick', '+1/+1 counters ×2', 'Trample']);
same('a keyword counter says which keyword it gives', cardNotes({ ct: { flying: 1 } })[0].text.startsWith('Gives it flying'), true);
same('a face-down card shows nothing', cardNotes({ faceDown: true, k: ['Flying'], sick: true }), []);
same('every icon the glossary names has a file (a Mana icon, or one drawn for the site)', GLOSSARY_ICONS.every((icon) => manaIconUrl(`ability-${icon}`) !== null), true);
// (log entry 502: Kevin, "card previous kw tooltips isnt using the first strike and double strike icons ... go through keywords to ensure they are also updated as the counters icons too")
same('first strike and double strike counters show their icons and say what they give', ['first-strike', 'double-strike'].map((kind) => { const note = cardNotes({ ct: { [kind]: 1 } })[0]; return [note.icon, /^Gives it /.test(note.text ?? '')]; }), [['ability-firststrike', true], ['ability-doublestrike', true]]);
same('every counter with an icon on its chip has the same icon in its note', Object.keys(COUNTER_ICONS).filter((kind) => cardNotes({ ct: { [kind]: 1 } })[0]?.icon !== COUNTER_ICONS[kind]), []);
same('every keyword counter has an icon with a file, as a counter, until end of turn, and printed on a card', KEYWORD_COUNTERS.filter((kind) => ![cardNotes({ ct: { [kind]: 1 } })[0], cardNotes({ eo: { k: [kind] } })[0], cardNotes({ k: [kind.replace(/-/g, ' ')] })[0]].every((note) => manaIconUrl(note?.icon) !== null)), []);

// (log entry 503: icons for +1/+0 and the rest; a line only for counters with a rule of their own)
same('+1/+0, +0/+1, -1/-0 and -0/-1 have icons of their own in the notes, and +1/+1 has its menu icon', ['p10', 'p01', 'm10', 'm01', 'p'].map((kind) => cardNotes({ ct: { [kind]: 1 } })[0].icon), ['counter-p10', 'counter-p01', 'counter-m10', 'counter-m01', 'counter-plus']);
same('lore, stun, shield and finality say what they do; oil, with no rule of its own, has no line', ['lore', 'stun', 'shield', 'finality', 'oil'].map((kind) => cardNotes({ ct: { [kind]: 1 } })[0].text !== null), [true, true, true, true, false]);
console.log(`All ${checks} card note checks passed.`);
