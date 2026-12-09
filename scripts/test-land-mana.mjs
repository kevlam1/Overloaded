// Tests for shared/land-mana.mjs: the mana a land makes when tapped, read from its rules text (the texts below are copied from Scryfall's Oracle file, 2026-11-05).
import { landManaChoices, manaChoicesFor, manaCounts, manaWords, isManaChoice, tapChanges, arcPlaces, manaPickSize } from '../shared/land-mana.mjs';

let checks = 0;
const same = (label, actual, expected) => {
  checks++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) { console.log(`FAILED CHECK: ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); process.exit(1); }
};

same('a basic land (its rules in parentheses)', landManaChoices('Basic Land — Forest', '({T}: Add {G}.)'), ['G']);
same('a dual land: one or the other', landManaChoices('Land — Forest Island', '({T}: Add {G} or {U}.)'), ['G', 'U']);
same('two at once (Simic Growth Chamber)', landManaChoices('Land', "This land enters tapped.\nWhen this land enters, return a land you control to its owner's hand.\n{T}: Add {G}{U}."), ['GU']);
same('two colorless at once (Ancient Tomb)', landManaChoices('Land', '{T}: Add {C}{C}. This land deals 2 damage to you.'), ['CC']);
same('a pain land: colorless, or one of two colors', landManaChoices('Land', '{T}: Add {C}.\n{T}: Add {W} or {U}. This land deals 1 damage to you.'), ['C', 'W', 'U']);
same('a filter land: colorless, or two of a mix', landManaChoices('Land', '{T}: Add {C}.\n{W/U}, {T}: Add {W}{W}, {W}{U}, or {U}{U}.'), ['C', 'WW', 'WU', 'UU']);
same('any color (Command Tower)', landManaChoices('Land', "{T}: Add one mana of any color in your commander's color identity."), ['W', 'U', 'B', 'R', 'G']);
same('a chosen color offers all five (a Thriving land)', landManaChoices('Land', 'This land enters tapped. As it enters, choose a color other than white.\n{T}: Add {W} or one mana of the chosen color.'), ['W', 'U', 'B', 'R', 'G']);
same('Dryad Arbor (its ability in quotes)', landManaChoices('Land Creature — Forest Dryad', '(This land isn\'t a spell, it\'s affected by summoning sickness, and it has "{T}: Add {G}.")'), ['G']);
same('an amount that depends on the game gives nothing (Gaea\'s Cradle)', landManaChoices('Legendary Land', '{T}: Add {G} for each creature you control.'), []);
same('mana that depends on other lands gives nothing (Reflecting Pool)', landManaChoices('Land', '{T}: Add one mana of any type that a land you control could produce.'), []);
same('the first sentence only (Urza\'s Tower)', landManaChoices("Land — Urza's Tower", '{T}: Add {C}. If you control an Urza\'s Mine and an Urza\'s Power-Plant, add {C}{C}{C} instead.'), ['C']);
same('a reminder that is not an ability is dropped (Crumbling Vestige)', landManaChoices('Land', 'This land enters tapped.\nWhen this land enters, add one mana of any color.\n{T}: Add {C}. ({C} represents colorless mana.)'), ['C']);
same('a card that is not a land makes nothing here (Llanowar Elves)', landManaChoices('Creature — Elf Druid', '{T}: Add {G}.'), []);
same('a land with no mana ability makes nothing (Evolving Wilds)', landManaChoices('Land', '{T}, Sacrifice this land: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.'), []);

same('the face shown: front from mn, back from bmn', [manaChoicesFor({ mn: ['G'], bmn: ['U'] }), manaChoicesFor({ mn: ['G'], bmn: ['U'] }, true), manaChoicesFor({ bmn: ['R'] }), manaChoicesFor(null)], [['G'], ['U'], [], []]);
same('a damaged choice in the list is left out', manaChoicesFor({ mn: ['G', 'X', 7, '', 'GGGGGGG'] }), ['G']);
same('counts and words', [manaCounts('CC'), manaCounts('GU'), manaWords('G'), manaWords('GU'), manaWords('CC')], [{ C: 2 }, { G: 1, U: 1 }, 'G', 'G and U', '2 C']);
same('a choice is one to six mana letters', ['G', 'WUBRGC', '', 'GX', 'g', 5].map(isManaChoice), [true, true, false, false, false, false]);

// what a move did to my taps
const field = (...cards) => cards.map(([uid, tapped, more = {}]) => ({ uid, tapped, ...more }));
same('a land I tap is found', tapChanges(field(['c1', false], ['c2', false]), field(['c1', true], ['c2', false])).tapped.map((card) => card.uid), ['c1']);
same('a card that arrives tapped makes no mana', tapChanges(field(['c1', false]), field(['c1', false], ['c2', true])).tapped, []);
same('a card face down is not tapped for mana', tapChanges(field(['c1', false, { faceDown: true }]), field(['c1', true, { faceDown: true }])).tapped, []);
same('an untap (an Undo) is found', tapChanges(field(['c1', true], ['c2', true]), field(['c1', false], ['c2', true])).untapped, ['c1']);
same('nothing changed, or no snapshot: nothing', [tapChanges(field(['c1', true]), field(['c1', true])), tapChanges(null, field(['c1', true]))], [{ tapped: [], untapped: [] }, { tapped: [], untapped: [] }]);

// the picker's arc (log entry 492): wider and further out with more choices, left to right, and below the card when there is no room above
const spread = (places) => places[places.length - 1].x - places[0].x;
const reach = (places) => Math.max(...places.map((at) => Math.hypot(at.x, at.y)));
const two = arcPlaces(2, { x: 500, y: 500 }); const five = arcPlaces(5, { x: 500, y: 500 });
same('five choices fan wider and reach further than two', [spread(five) > spread(two), reach(five) > reach(two)], [true, true]);
same('above the card, left to right, the middle one highest', [five.every((at) => at.y < 0), five.every((at, i) => i === 0 || at.x > five[i - 1].x), Math.min(...five.map((at) => at.y)) === five[2].y], [true, true, true]);
same('no room above: below the card, still left to right', (() => { const low = arcPlaces(3, { x: 500, y: 40 }); return [low.every((at) => at.y > 0), low[0].x < low[2].x]; })(), [true, true]);
// (log entry 494) the symbols follow the land's size on screen: a board zoomed to 60% gives smaller symbols, closer to the card
{ const full = { width: 99, height: 71 }; const small = { width: 59, height: 43 };
  same('a zoomed-out land gets smaller symbols, nearer the card', [manaPickSize(small) < manaPickSize(full), reach(arcPlaces(5, { x: 500, y: 500 }, small)) < reach(arcPlaces(5, { x: 500, y: 500 }, full))], [true, true]);
  const five = arcPlaces(5, { x: 500, y: 500 }, full); const size = manaPickSize(full);
  same('neighbours sit a symbol apart, no more than 1.2 symbols', five.slice(1).every((at, i) => { const d = Math.hypot(at.x - five[i].x, at.y - five[i].y); return d >= size && d <= size * 1.2; }), true); }
console.log(`All ${checks} land mana checks passed.`);
