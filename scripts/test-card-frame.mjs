// What a card shows with no picture (shared/card-frame.mjs): its colours, its tint, and what the frame says. Run: node scripts/test-card-frame.mjs
import { frameColors, frameTint, frameLook } from '../shared/card-frame.mjs';

let checks = 0;
const failures = [];
const same = (label, actual, expected) => { checks++; if (JSON.stringify(actual) !== JSON.stringify(expected)) failures.push(`${label}  (got ${JSON.stringify(actual)})`); };

same('a red spell is red', frameTint({ n: 'Shock', m: '{R}', t: 'Instant' }), 'R');
same('a two-colour spell is gold', frameTint({ n: 'Lightning Helix', m: '{R}{W}', t: 'Instant' }), 'multi');
same('its colours come in WUBRG order', frameColors({ m: '{R}{W}', t: 'Instant' }), ['W', 'R']);
same('a hybrid symbol counts both colours', frameColors({ m: '{R/W}{R/W}', t: 'Creature' }), ['W', 'R']);
same('a Phyrexian symbol counts its colour', frameColors({ m: '{1}{G/P}', t: 'Instant' }), ['G']);
same('generic mana is no colour', frameTint({ n: 'Sol Ring', m: '{1}', t: 'Artifact' }), 'C');
same('a basic land takes its colour from its type', frameTint({ n: 'Mountain', m: '', t: 'Basic Land — Mountain' }), 'R');
same('a dual land with two basic types is gold', frameTint({ n: 'Steam Vents', m: '', t: 'Land — Island Mountain' }), 'multi');
same('a land with no basic type is the land tint', frameTint({ n: 'Command Tower', m: '', t: 'Land' }), 'land');
same('a creature shows its name, cost, type and printed power/toughness', frameLook({ n: 'Grizzly Bears', m: '{1}{G}', t: 'Creature — Bear' }, 'front', '2/2'), { back: false, name: 'Grizzly Bears', cost: '{1}{G}', type: 'Creature — Bear', pt: '2/2', tint: 'G', mark: 'G' });
same('a colourless card gets the colourless symbol', frameLook({ n: 'Sol Ring', m: '{1}', t: 'Artifact' }).mark, 'C');
same('a gold card gets no single symbol', frameLook({ n: 'Lightning Helix', m: '{R}{W}', t: 'Instant' }).mark, '');
same('a face-down card shows only a plain back, never its name', frameLook({ n: 'Secret Card', m: '{B}', t: 'Creature' }, 'sleeve', '2/2'), { back: true });
same('a turned card shows its whole name with no cost, type or stats', ((look) => [look.name, look.cost, look.type, look.pt])(frameLook({ n: 'Delver of Secrets // Insectile Aberration', m: '{U}', t: 'Creature — Human Wizard' }, 'back', '1/1')), ['Delver of Secrets // Insectile Aberration', '', '', '']);
same('a card with no stats shows none', frameLook({ n: 'Shock', m: '{R}', t: 'Instant' }, 'front', null).pt, '');

if (failures.length) { for (const failure of failures) console.log(`FAIL  ${failure}`); console.log(`${failures.length} of ${checks} card frame checks FAILED.`); process.exit(1); }
console.log(`All ${checks} card frame checks passed.`);
