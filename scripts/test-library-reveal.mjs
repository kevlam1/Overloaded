// Checks of shared/library-reveal.mjs (Cascade, Reveal until a type, Get basic land). Run: node scripts/test-library-reveal.mjs
import { commanderColors, revealUntil, cascadeHit, typeHit, castZone, finishReveal, basicChoices, getBasic, revealMenuItems } from '../shared/library-reveal.mjs';

let checks = 0;
const fail = (label, detail) => { console.log(`FAILED CHECK: ${label}: ${detail}`); process.exit(1); };
const same = (label, got, want) => { checks++; if (JSON.stringify(got) !== JSON.stringify(want)) fail(label, `expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`); };
const card = (uid, n, t, m = '') => ({ uid, i: 'x', n, t, m, k: [], tapped: false, turnEntered: null });
const library = [card('c1', 'Forest', 'Basic Land - Forest'), card('c2', 'Craterhoof Behemoth', 'Creature - Beast', '{5}{G}{G}{G}'), card('c3', 'Lightning Bolt', 'Instant', '{R}'), card('c4', 'Sol Ring', 'Artifact', '{1}'), card('c5', 'Plains', 'Basic Land - Plains')];
const game = { life: 40, turn: 1, nextUid: 6, zones: { library, hand: [], battlefield: [], graveyard: [], exile: [], command: [], sideboard: [] } };
const uids = (list) => list.map((c) => c.uid);

same('cascade 4 skips the land and the 8-drop and stops at Bolt', uids(revealUntil(library, cascadeHit(4)).revealed), ['c1', 'c2', 'c3']);
same('cascade needs LESS than X: cascade 1 skips Bolt (1) and finds nothing', revealUntil(library, cascadeHit(1)).hit, null);
same('reveal until an artifact', revealUntil(library, typeHit('artifact')).hit.uid, 'c4');
same('reveal until nonland', revealUntil(library, typeHit('nonland')).hit.uid, 'c2');
same('a cast instant goes to the graveyard, a creature to the battlefield', [castZone(library[2]), castZone(library[1])], ['graveyard', 'battlefield']);
const cast = finishReveal(game, { uids: ['c1', 'c2', 'c3'], keep: { uid: 'c3', to: 'graveyard' }, random: () => 0 });
same('cast: Bolt in the graveyard, the rest under the library', [uids(cast.zones.graveyard), uids(cast.zones.library)], [['c3'], ['c4', 'c5', 'c2', 'c1']]);
same('declined: all three go to the bottom', uids(finishReveal(game, { uids: ['c1', 'c2', 'c3'], random: () => 0.99 }).zones.library).slice(0, 2), ['c4', 'c5']);
same('a cast creature lands in the middle of the board', (({ px, py }) => [px, py])(finishReveal(game, { uids: ['c1', 'c2'], keep: { uid: 'c2', to: 'battlefield' } }).zones.battlefield[0]), [49, 20]);
same('the rest into the graveyard', uids(finishReveal(game, { uids: ['c1', 'c2'], keep: { uid: 'c2', to: 'hand' }, rest: 'graveyard' }).zones.graveyard), ['c1']);
checks++; try { finishReveal(game, { uids: ['c2'] }); fail('a stale reveal', 'was accepted'); } catch { /* refused */ }
same('basics by the commander colors, Wastes for colorless, all with no commander', [basicChoices('RG'), basicChoices(''), basicChoices(null).length], [['Mountain', 'Forest'], ['Wastes'], 6]);
const got = getBasic(game, 'Plains', 'battlefield', () => 0);
same('Get Plains: on the battlefield, the library one smaller', [uids(got.game.zones.battlefield), got.game.zones.library.length], [['c5'], 4]);
same('no Island in the library', getBasic(game, 'Island'), null);
same('the menu lines', revealMenuItems(5, 'W').map((item) => item.id), ['cascade', 'revealuntil', 'basic']);
same('the colors of a commander on the battlefield, null with none', [commanderColors({ ...game, cmd: ['c4'] }, () => 'R'), commanderColors(game, () => 'R')], ['R', null]);
same('none for an empty library', revealMenuItems(0, 'W'), []);
console.log(`All ${checks} library reveal checks passed.`);
