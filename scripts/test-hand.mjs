// Tests for the hand: shared/hand-sort.mjs (the three sorts, the type order), shared/hand-layout.mjs (the fan, the places while a card is carried, and which place the carried card is over) and reorderHand in shared/zones.mjs.
import { SORT_KEYS, TYPE_KEYS, DEFAULT_TYPE_ORDER, noSorts, anySortOn, cleanSorts, nextSortState, sortWords, normalizeTypeOrder, moveType, sortKeysOf, sortHand, landColors, isLandLine, COLOR_KEYS, DEFAULT_COLOR_ORDER, normalizeColorOrder, moveColor, LAND_KEYS, DEFAULT_LAND_ORDER, normalizeLandOrder, moveLand, isBasicLandLine, applyPins } from '../shared/hand-sort.mjs';
import { handLayout, handLayoutSelected, layoutAround, holeAt, cardStep, MAX_ANGLE, SPREAD, MAX_WIDE_CARDS, STEP_SHARE } from '../shared/hand-layout.mjs';
import { reorderHand } from '../shared/zones.mjs';

let checks = 0;
const fail = (label, detail) => { console.log(`FAILED CHECK: ${label}: ${detail}`); process.exit(1); };
const same = (label, actual, expected) => { checks++; if (JSON.stringify(actual) !== JSON.stringify(expected)) fail(label, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); };
const check = (label, condition, detail = '') => { checks++; if (!condition) fail(label, detail); };
const DASH = String.fromCharCode(0x2014);

// ---- the sort buttons: off, the first way, the other way, off ----
same('the four sorts', SORT_KEYS, ['color', 'type', 'cost', 'name']);
same('all off to start', noSorts(), { color: 0, type: 0, cost: 0, name: 0 });
let state = noSorts();
const seen = [];
for (let n = 0; n < 4; n++) { state = nextSortState(state, 'cost'); seen.push(state.cost); }
same('a click goes off, first way, other way, off, and round again', seen, [1, 2, 0, 1]);
same('a click changes only its own sort', nextSortState({ color: 1, type: 2, cost: 0 }, 'cost'), { color: 1, type: 2, cost: 1, name: 0 });
same('an unknown key changes nothing', nextSortState({ color: 1, type: 0, cost: 0 }, 'weight'), { color: 1, type: 0, cost: 0, name: 0 });
same('a damaged saved state is cleaned: only 1 and 2 count', cleanSorts({ color: 3, type: '1', cost: 2, name: 1, extra: 1 }), { color: 0, type: 0, cost: 2, name: 1 });
same('nothing, a string and null are all off', [cleanSorts(undefined), cleanSorts('x'), cleanSorts(null)], [noSorts(), noSorts(), noSorts()]);
same('any sort on', [anySortOn(noSorts()), anySortOn({ color: 0, type: 0, cost: 2 }), anySortOn(null)], [false, true, false]);
check('the words say what a click does in each state', /Click again to reverse/.test(sortWords('cost', 0)) && /low to high/.test(sortWords('cost', 1)) && /Click for high to low/.test(sortWords('cost', 1)) && /Click to turn it off/.test(sortWords('cost', 2)) && /your color order/.test(sortWords('color', 1)));

// ---- the type order ----
same('the default order is the one Kevin listed', DEFAULT_TYPE_ORDER, ['creature', 'instant', 'sorcery', 'enchantment', 'artifact', 'planeswalker', 'land']);
same('a saved order keeps its order and gets the missing types at the end', normalizeTypeOrder(['land', 'creature']), ['land', 'creature', 'instant', 'sorcery', 'enchantment', 'artifact', 'planeswalker']);
same('repeats, unknown names and junk are dropped', normalizeTypeOrder(['creature', 'creature', 'dragon', 7, null]), ['creature', 'instant', 'sorcery', 'enchantment', 'artifact', 'planeswalker', 'land']);
same('not a list gives the default', [normalizeTypeOrder(undefined), normalizeTypeOrder('x')], [DEFAULT_TYPE_ORDER, DEFAULT_TYPE_ORDER]);
same('moving a pill', moveType(DEFAULT_TYPE_ORDER, 6, 0), ['land', 'creature', 'instant', 'sorcery', 'enchantment', 'artifact', 'planeswalker']);
same('moving a pill forward', moveType(DEFAULT_TYPE_ORDER, 0, 2), ['instant', 'sorcery', 'creature', 'enchantment', 'artifact', 'planeswalker', 'land']);
same('a bad index or the same place changes nothing', [moveType(DEFAULT_TYPE_ORDER, 9, 0), moveType(DEFAULT_TYPE_ORDER, 2, 2), moveType(DEFAULT_TYPE_ORDER, -1, 2), moveType(DEFAULT_TYPE_ORDER, 1.5, 2)], [DEFAULT_TYPE_ORDER, DEFAULT_TYPE_ORDER, DEFAULT_TYPE_ORDER, DEFAULT_TYPE_ORDER]);
const before = [...DEFAULT_TYPE_ORDER];
moveType(DEFAULT_TYPE_ORDER, 0, 3);
same('the order given is not changed', DEFAULT_TYPE_ORDER, before);
same('every type has a place', TYPE_KEYS.length, 7);

// ---- sorting a hand ----
const card = (name, t, m) => ({ uid: name, n: name, t, m });
const info = (c) => ({ t: c.t, m: c.m });
const hand = [
  card('Forest', 'Basic Land ' + DASH + ' Forest', ''),
  card('Bolt', 'Instant', '{R}'),
  card('Growth', 'Instant', '{G}'),
  card('Elf', 'Creature ' + DASH + ' Elf', '{G}'),
  card('Dragon', 'Creature ' + DASH + ' Dragon', '{4}{R}{R}'),
  card('Ring', 'Artifact', '{1}'),
  card('Charm', 'Instant', '{R}{W}'),
  card('Wrath', 'Sorcery', '{2}{W}{W}'),
  card('Jace', 'Legendary Planeswalker ' + DASH + ' Jace', '{2}{U}{U}'),
  card('Aura', 'Enchantment ' + DASH + ' Aura', '{1}{W}'),
  card('Counter', 'Instant', '{U}{U}'),
  card('Ritual', 'Instant', '{B}'),
];
const names = (cards) => cards.map((c) => c.n).join(' ');
const view = (sorts, typeOrder, colorOrder) => names(sortHand(hand, sorts, { typeOrder, colorOrder, info }));
same('no sort leaves the hand in the player\'s own order', view(noSorts()), names(hand));
same('by cost: low to high, a tie keeps the hand\'s own order, lands are 0', view({ color: 0, type: 0, cost: 1 }), 'Forest Bolt Growth Elf Ring Ritual Charm Aura Counter Wrath Jace Dragon');
same('by cost the other way round: high to low, ties still in the hand\'s own order', view({ color: 0, type: 0, cost: 2 }), 'Dragon Wrath Jace Charm Aura Counter Bolt Growth Elf Ring Ritual Forest');
same('by type, in the default order (creatures, instants, sorceries, enchantments, artifacts, planeswalkers, lands: the first is the left-most), ties in the hand\'s order', view({ color: 0, type: 1, cost: 0 }), 'Elf Dragon Bolt Growth Charm Counter Ritual Wrath Aura Ring Jace Forest');
same('by type reversed', view({ color: 0, type: 2, cost: 0 }), 'Forest Jace Ring Aura Wrath Bolt Growth Charm Counter Ritual Elf Dragon');
same('by type with the player\'s own order (lands first, then planeswalkers)', view({ color: 0, type: 1, cost: 0 }, ['land', 'planeswalker']), 'Forest Jace Elf Dragon Bolt Growth Charm Counter Ritual Wrath Aura Ring');
same('by color: white, blue, black, red, green, two colors, colorless; the Forest is a green land, so it is with the green cards, after them; ties keep the hand\'s order', view({ color: 1, type: 0, cost: 0 }), 'Wrath Aura Jace Counter Ritual Bolt Dragon Growth Elf Forest Charm Ring');
same('type decides first, then color, then cost: all three on (creatures: red before green; instants: blue, black, red, green, then two colors)', view({ color: 1, type: 1, cost: 1 }), 'Dragon Elf Counter Ritual Bolt Growth Charm Wrath Aura Ring Jace Forest');
const first = sortHand(hand, { color: 1, type: 1, cost: 1 }, { info });
const rank = (c) => sortKeysOf(info(c), DEFAULT_TYPE_ORDER);
let ordered = true;
for (let i = 1; i < first.length; i++) {
  const a = rank(first[i - 1]); const b = rank(first[i]);
  const ka = [a.type, a.color, a.colors, a.cost]; const kb = [b.type, b.color, b.colors, b.cost];
  for (let k = 0; k < ka.length; k++) { if (ka[k] < kb[k]) break; if (ka[k] > kb[k]) { ordered = false; break; } }
}
check('with all three on, every card is no later than the next by (type, then color, then cost)', ordered, names(first));
const reversedColor = sortHand(hand, { color: 2, type: 1, cost: 1 }, { info });
same('color the other way round runs the colors backwards inside each type (two colors, green, red, black, blue), and the types stay in their order', names(reversedColor), 'Elf Dragon Charm Growth Bolt Ritual Counter Wrath Aura Ring Jace Forest');
same('a card the card list does not know sorts as colorless, typeless and free (after the other types)', names(sortHand([{ uid: 'x', n: 'Mystery' }, card('Elf', 'Creature', '{G}')], { color: 0, type: 1, cost: 0 }, { info: (c) => (c.n === 'Mystery' ? null : info(c)) })), 'Elf Mystery');
const copy = [...hand];
sortHand(hand, { color: 1, type: 1, cost: 1 }, { info });
same('the hand given is never changed', hand, copy);
same('not a list gives an empty hand', [sortHand(null, { color: 1 }), sortHand(undefined, noSorts())], [[], []]);
same('a drawn card goes where the sort puts it at once: a one-mana card drawn last lands after the other five one-mana cards (place 6, after the land)', names(sortHand([...hand, card('Zap', 'Instant', '{R}')], { color: 0, type: 0, cost: 1 }, { info })).split(' ').indexOf('Zap'), 6);

// ---- lands go by their colours ----
const land = (name, t, ci) => ({ uid: name, n: name, t, m: '', ci });
const landInfo = (c) => ({ t: c.t, m: c.m, ci: c.ci });
const landView = (cards, sorts) => names(sortHand(cards, sorts, { info: landInfo }));
const LAND = 'Land';
same('a basic land has its colour (from the colour identity, and from its basic land type when the list has no identity)', [landColors({ t: 'Basic Land ' + DASH + ' Forest', ci: 'G' }), landColors({ t: 'Basic Land ' + DASH + ' Island' }), landColors({ t: 'Basic Snow Land ' + DASH + ' Mountain', ci: 'R' })], ['G', 'U', 'R']);
same('a dual land is both colours, in WUBRG order, from its type line or its identity, with no repeats', [landColors({ t: LAND + ' ' + DASH + ' Swamp Mountain', ci: 'BR' }), landColors({ t: LAND + ' ' + DASH + ' Swamp Forest' }), landColors({ t: LAND, ci: 'GW' }), landColors({ t: LAND + ' ' + DASH + ' Plains Island', ci: 'WU' })], ['BR', 'BG', 'WG', 'WU']);
same('a triome and a three-colour land have three colours', [landColors({ t: LAND + ' ' + DASH + ' Mountain Forest Plains', ci: 'WRG' }), landColors({ t: LAND, ci: 'WUB' })], ['WRG', 'WUB']);
same('a land that names no colour is colourless: Wastes, Ancient Tomb, and a land that makes any colour (the list has no identity for it)', [landColors({ t: 'Basic Land' }), landColors({ t: LAND }), landColors({ t: LAND, ci: '' }), landColors(null), landColors(undefined)], ['', '', '', '', '']);
same('a land creature and an artifact land are lands for the colours', [isLandLine('Land Creature ' + DASH + ' Forest Dryad'), isLandLine('Artifact Land'), isLandLine('Legendary Land'), isLandLine('Creature ' + DASH + ' Elf'), isLandLine('Artifact ' + DASH + ' Equipment'), isLandLine('Land // Land'), isLandLine('Instant // Land'), isLandLine('Creature ' + DASH + ' Land Mimic')], [true, true, true, false, false, true, false, false]);
const lands = [
  land('Command Tower', 'Land'), land('Wastes', 'Basic Land'), land('Island', 'Basic Land ' + DASH + ' Island', 'U'), land('Forest', 'Basic Land ' + DASH + ' Forest', 'G'),
  land('Blood Crypt', 'Land ' + DASH + ' Swamp Mountain', 'BR'), land('Plains', 'Basic Land ' + DASH + ' Plains', 'W'), land('Arcane Sanctum', 'Land', 'WUB'), land('Swamp', 'Basic Land ' + DASH + ' Swamp', 'B'),
  land('Mountain', 'Basic Land ' + DASH + ' Mountain', 'R'), land('Dryad Arbor', 'Land Creature ' + DASH + ' Forest Dryad', 'G'),
];
same('with the colour sort on, every land is sorted: white, blue, black, red, green, then the lands of several colours, then colourless ones (the one the list has no colours for, too); ties keep the hand\'s order', landView(lands, { color: 1, type: 0, cost: 0, name: 0 }), 'Plains Island Swamp Mountain Dryad Arbor Forest Blood Crypt Arcane Sanctum Command Tower Wastes');
same('and the other way round', landView(lands, { color: 2, type: 0, cost: 0, name: 0 }), 'Wastes Command Tower Arcane Sanctum Blood Crypt Forest Dryad Arbor Mountain Swamp Island Plains');
const mixed = [land('Forest', 'Basic Land ' + DASH + ' Forest', 'G'), card('Elf', 'Creature ' + DASH + ' Elf', '{G}'), land('Island', 'Basic Land ' + DASH + ' Island', 'U'), card('Growth', 'Instant', '{G}')];
same('a land comes after the spells of its colour when only the colour is on', names(sortHand(mixed, { color: 1, type: 0, cost: 0, name: 0 }, { info: landInfo })), 'Island Elf Growth Forest');

// ---- the order of the colour groups ----
same('the default colour order is the five colours, then more than one colour, then colourless', [COLOR_KEYS, DEFAULT_COLOR_ORDER], [['W', 'U', 'B', 'R', 'G', 'multi', 'none'], ['W', 'U', 'B', 'R', 'G', 'multi', 'none']]);
same('a saved colour order keeps its order and gets the missing groups at the end; junk and repeats are dropped', [normalizeColorOrder(['none', 'W']), normalizeColorOrder(['G', 'G', 'X', 7, null]), normalizeColorOrder('x'), normalizeColorOrder(undefined)], [['none', 'W', 'U', 'B', 'R', 'G', 'multi'], ['G', 'W', 'U', 'B', 'R', 'multi', 'none'], DEFAULT_COLOR_ORDER, DEFAULT_COLOR_ORDER]);
same('moving a colour pill (colorless to the front), and a bad move changes nothing', [moveColor(DEFAULT_COLOR_ORDER, 6, 0), moveColor(DEFAULT_COLOR_ORDER, 9, 0), moveColor(DEFAULT_COLOR_ORDER, 2, 2)], [['none', 'W', 'U', 'B', 'R', 'G', 'multi'], DEFAULT_COLOR_ORDER, DEFAULT_COLOR_ORDER]);
same('by color in the player\'s own order: colorless first, then two colors, then green, red, black, blue, white', view({ color: 1, type: 0, cost: 0 }, undefined, ['none', 'multi', 'G', 'R', 'B', 'U', 'W']), 'Ring Charm Growth Elf Forest Bolt Dragon Ritual Jace Counter Wrath Aura');
same('and the other way round', view({ color: 2, type: 0, cost: 0 }, undefined, ['none', 'multi', 'G', 'R', 'B', 'U', 'W']), 'Wrath Aura Jace Counter Ritual Bolt Dragon Forest Growth Elf Charm Ring');
same('the colour order is not changed by sorting', DEFAULT_COLOR_ORDER, ['W', 'U', 'B', 'R', 'G', 'multi', 'none']);

// ---- basic and non-basic lands ----
same('a basic land is one with Basic before the dash (snow basics too), and no other land is', [isBasicLandLine('Basic Land ' + DASH + ' Forest'), isBasicLandLine('Basic Snow Land ' + DASH + ' Island'), isBasicLandLine('Basic Land'), isBasicLandLine('Land'), isBasicLandLine('Land ' + DASH + ' Swamp Mountain'), isBasicLandLine('Legendary Land'), isBasicLandLine(undefined)], [true, true, true, false, false, false, false]);
same('the land order: non-basic first, then basic, made whole and moved like the others', [LAND_KEYS, DEFAULT_LAND_ORDER, normalizeLandOrder(['basic']), normalizeLandOrder('x'), moveLand(DEFAULT_LAND_ORDER, 1, 0), moveLand(DEFAULT_LAND_ORDER, 5, 0)], [['nonbasic', 'basic'], ['nonbasic', 'basic'], ['basic', 'nonbasic'], ['nonbasic', 'basic'], ['basic', 'nonbasic'], ['nonbasic', 'basic']]);
const kinds = [land('Forest', 'Basic Land ' + DASH + ' Forest', 'G'), land('Command Tower', 'Land'), land('Island', 'Basic Land ' + DASH + ' Island', 'U'), land('Blood Crypt', 'Land ' + DASH + ' Swamp Mountain', 'BR'), card('Elf', 'Creature ' + DASH + ' Elf', '{G}')];
const kindView = (sorts, landOrder) => names(sortHand(kinds, sorts, { landOrder, info: landInfo }));
same('with the type sort on, the lands are ordered non-basic then basic (each in the hand\'s order), after the creature', kindView({ color: 0, type: 1, cost: 0, name: 0 }), 'Elf Command Tower Blood Crypt Forest Island');
same('...and basic first when the player puts them that way', kindView({ color: 0, type: 1, cost: 0, name: 0 }, ['basic', 'nonbasic']), 'Elf Forest Island Command Tower Blood Crypt');
same('with type and color on, the basic and non-basic lands are split first and each group goes by color', kindView({ color: 1, type: 1, cost: 0, name: 0 }), 'Elf Blood Crypt Command Tower Island Forest');
same('with only the color on, the kind orders the lands of one color (a green non-basic before the Forest)', names(sortHand([land('Forest', 'Basic Land ' + DASH + ' Forest', 'G'), land('Dryad Arbor', 'Land Creature ' + DASH + ' Forest Dryad', 'G')], { color: 1, type: 0, cost: 0, name: 0 }, { info: landInfo })), 'Dryad Arbor Forest');

// ---- a card moved by hand in a sorted hand stays where it was put ----
const row5 = ['a', 'b', 'c', 'd', 'e'].map((n) => ({ uid: n, n }));
const ids = (list) => list.map((c) => c.uid).join('');
same('no pins: the list as it is', [ids(applyPins(row5, new Map())), ids(applyPins(row5, undefined)), ids(applyPins(null, new Map([['a', 2]])))], ['abcde', 'abcde', '']);
same('a pinned card goes to its place and the others keep their order round it', [ids(applyPins(row5, new Map([['a', 3]]))), ids(applyPins(row5, new Map([['e', 0]]))), ids(applyPins(row5, new Map([['c', 4]])))], ['bcdae', 'eabcd', 'abdec']);
same('two pinned cards each at their place (the left-most place first)', [ids(applyPins(row5, new Map([['a', 4], ['e', 0]]))), ids(applyPins(row5, new Map([['b', 3], ['d', 1]])))], ['ebcda', 'adcbe']);
same('a place past the end is the end, a bad place is the start, and the list given is not changed', [ids(applyPins(row5, new Map([['a', 99]]))), ids(applyPins(row5, new Map([['c', -3]]))), ids(applyPins(row5, new Map([['c', 'x']]))), ids(row5)], ['bcdea', 'cabde', 'cabde', 'abcde']);
same('a pin for a card that is not in the list does nothing', ids(applyPins(row5, new Map([['z', 1]]))), 'abcde');

// ---- A to Z ----
const abc = [card('Zap', 'Instant', '{R}'), card('apple', 'Instant', '{G}'), card('\u00c9owyn', 'Creature', '{W}'), card('Bolt', 'Instant', '{R}'), card('Bolt', 'Instant', '{R}')];
same('A to Z: capitals and accents do not matter, and the same name keeps the hand\'s order', names(sortHand(abc, { color: 0, type: 0, cost: 0, name: 1 }, { info })), 'apple Bolt Bolt \u00c9owyn Zap');
same('Z to A', names(sortHand(abc, { color: 0, type: 0, cost: 0, name: 2 }, { info })), 'Zap \u00c9owyn Bolt Bolt apple');
same('the name is the finest sort: it settles a tie in type, colour and cost', names(sortHand([card('Zap', 'Instant', '{R}'), card('Bolt', 'Instant', '{R}'), card('Elf', 'Creature', '{R}'), card('Arc', 'Instant', '{G}')], { color: 1, type: 1, cost: 1, name: 1 }, { info })), 'Elf Bolt Zap Arc');
same('the words for the A-Z button', [sortWords('name', 0), sortWords('name', 1), sortWords('name', 2)], ['Sort by a-z (A to Z). Click again to reverse it, and again to turn it off.', 'A-Z: A to Z. Click for Z to A.', 'A-Z: Z to A. Click to turn it off.']);

// ---- the fan ----
const W = 800; const CW = 80; const CH = 112;
same('the step is three quarters of a card when the cards fit (the hand takes a quarter less room: Kevin, 2026-11-13)', [cardStep({ slots: 5, width: W, cardWidth: CW }), STEP_SHARE], [CW * 0.75, 0.75]);
same('the step shrinks to fit a hand in a narrow room', cardStep({ slots: 20, width: 300, cardWidth: CW }), (300 - CW) / 19);
same('a single card or none has no step', [cardStep({ slots: 1, width: W, cardWidth: CW }), cardStep({ slots: 0, width: W, cardWidth: CW })], [0, 0]);
const row = handLayout({ count: 7, width: W, cardWidth: CW, cardHeight: CH });
same('seven cards: they overlap a little, like a real hand (a step of 54 of 80, three quarters of 72)', row.slots.map((s, i) => i === 0 ? 0 : Math.round(s.x - row.slots[i - 1].x)), [0, 54, 54, 54, 54, 54, 54]);
same('six cards are spaced evenly (a step of 0.75 of a card) and the step is continuous at the change', [cardStep({ slots: 6, width: W, cardWidth: CW }), cardStep({ slots: 7, width: W, cardWidth: CW }) < CW * 0.75, cardStep({ slots: 7, width: W, cardWidth: CW }) > cardStep({ slots: 20, width: W, cardWidth: CW })], [CW * 0.75, true, true]);
const rowOf = (n, width = 2000) => Math.round((CW + cardStep({ slots: n, width, cardWidth: CW }) * (n - 1)) / CW * 100) / 100;
same('the hand stops growing at 7 cards: 7 cards are 5.05 cards wide (6.4 until 2026-11-13), and so are 8, 10, 15 and 40 (more cards overlap more)', [rowOf(7), rowOf(8), rowOf(10), rowOf(15), rowOf(40)], [5.05, 5.05, 5.05, 5.05, 5.05]);
same('below 7 the row still grows with each card: 4, 5, 6 and 7 cards are 3.25, 4, 4.75 and 5.05 cards wide', [rowOf(4), rowOf(5), rowOf(6), rowOf(7)], [3.25, 4, 4.75, 5.05]);
same('the number of cards the width stops growing at is 7', MAX_WIDE_CARDS, 7);
same('a card more or fewer than 7 does not change the width after 7, but the step gets smaller: 10 cards are squeezed to 0.45 of a card a step', Math.round(cardStep({ slots: 10, width: 2000, cardWidth: CW }) / CW * 1000) / 1000, 0.45);
same('a narrow room still squeezes the overlapping row to fit', Math.round(CW + cardStep({ slots: 10, width: 400, cardWidth: CW }) * 9), 400);
same('five cards in a narrow room are squeezed to fit too', Math.round(CW + cardStep({ slots: 5, width: 240, cardWidth: CW }) * 4), 240);
check('the row is centred in its width', Math.abs(row.slots[0].x - (W - (CW + 54 * 6)) / 2) < 0.01 && Math.abs((W - (row.slots[6].x + CW)) - row.slots[0].x) < 0.01);
check('the middle card is straight and the ends lean outward by the full turn', row.slots[3].angle === 0 && row.slots[0].angle === -MAX_ANGLE && row.slots[6].angle === MAX_ANGLE, JSON.stringify(row.slots.map((s) => s.angle)));
check('the ends sit lower than the middle', row.slots[0].y > row.slots[3].y && row.slots[6].y > row.slots[3].y && row.slots[3].y === 0);
const few = handLayout({ count: 2, width: W, cardWidth: CW, cardHeight: CH });
check('two cards fan only a little (at most 40% of the full turn)', Math.abs(few.slots[0].angle) <= MAX_ANGLE * 0.4 && Math.abs(few.slots[1].angle) <= MAX_ANGLE * 0.4 && Math.abs(few.slots[0].angle) > 0, JSON.stringify(few.slots));
same('one card is straight and centred', handLayout({ count: 1, width: W, cardWidth: CW, cardHeight: CH }).slots, [{ x: 360, y: 0, angle: 0 }]);
same('no cards, no slots', handLayout({ count: 0, width: W, cardWidth: CW, cardHeight: CH }).slots, []);
const full = handLayout({ count: 20, width: W, cardWidth: CW, cardHeight: CH });
check('twenty cards overlap evenly and still fit inside the width', full.slots[0].x >= -0.01 && full.slots[19].x + CW <= W + 0.01 && full.step < CW, JSON.stringify([full.slots[0], full.slots[19], full.step]));
// ---- carrying a card: the places never change, only which place is the hole ----
const base = handLayout({ count: 7, width: W, cardWidth: CW, cardHeight: CH });
const around = (hole, total = 7) => layoutAround({ total, width: W, cardWidth: CW, cardHeight: CH, hole });
same('with a card carried the other cards are one fewer', [around(0).slots.length, around(3).slots.length, around(6).slots.length], [6, 6, 6]);
check('the places are exactly the places of the whole hand whichever place the hole is at (so nothing moves under the pointer when the hole moves)', [0, 1, 2, 3, 4, 5, 6].every((hole) => around(hole).slots.every((s, k) => s.x === base.slots[k >= hole ? k + 1 : k].x && s.y === base.slots[k >= hole ? k + 1 : k].y)), JSON.stringify(around(3).slots.map((s) => s.x)));
check('the step does not change either', [0, 3, 6].every((hole) => around(hole).step === base.step));
const lean3 = around(3);
// the hole at place 3: the card before it (place 2) is card 2, the one after it (place 4) is card 3
same('the card beside the hole leans 7 degrees away from it (left of it counter-clockwise, right of it clockwise)', [Math.round((lean3.slots[2].angle - base.slots[2].angle) * 100) / 100, Math.round((lean3.slots[3].angle - base.slots[4].angle) * 100) / 100], [-7, 7]);
same('two places from the hole it leans half as much', [Math.round((lean3.slots[1].angle - base.slots[1].angle) * 100) / 100, Math.round((lean3.slots[4].angle - base.slots[5].angle) * 100) / 100], [-3.5, 3.5]);
same('three places from the hole it does not lean', [lean3.slots[0].angle - base.slots[0].angle, lean3.slots[5].angle - base.slots[6].angle], [0, 0]);
same('a hole at the start or the end is allowed, below 0 is the start and past the end is the end', [around(-5).slots.map((s) => s.x).join() === around(0).slots.map((s) => s.x).join(), around(99).slots.map((s) => s.x).join() === around(6).slots.map((s) => s.x).join()], [true, true]);
same('a hand of one carried card has no other cards, and nothing has none', [layoutAround({ total: 1, width: W, cardWidth: CW, cardHeight: CH, hole: 0 }).slots, layoutAround({ total: 0, width: W, cardWidth: CW, cardHeight: CH, hole: 0 }).slots], [[], []]);
check('every number is finite, also for bad input', [handLayout({ count: -2, width: 0, cardWidth: 0, cardHeight: 0 }), layoutAround({ total: 3, width: 10, cardWidth: 80, cardHeight: 100, hole: 1 }), layoutAround({ total: 3, width: 10, cardWidth: 80, cardHeight: 100, hole: 'x' })].every((l) => l.slots.every((s) => Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.angle))));

// ---- which place the carried card is over ----
const over = (x, previous = null, total = 5) => holeAt({ total, width: W, cardWidth: CW, x, previous });
// five cards in 800: the step is 60, the row is 320 wide and starts at 240, so the middles of the places are 280, 340, 400, 460 and 520
same('left of all the places is place 0, right of all is the last', [over(0), over(W)], [0, 4]);
same('the pointer is over the place whose middle is nearest', [over(280), over(330), over(395), over(450), over(530)], [0, 1, 2, 3, 4]);
same('a hand of one or none has only place 0', [holeAt({ total: 1, width: W, cardWidth: CW, x: 700 }), holeAt({ total: 0, width: W, cardWidth: CW, x: 700 })], [0, 0]);
same('moving right one pixel at a time, the place only ever goes up, and visits every place', (() => { let previous = null; const seen = []; for (let x = 0; x <= W; x++) { previous = over(x, previous); seen.push(previous); } return [seen.every((v, i) => i === 0 || v >= seen[i - 1]), [...new Set(seen)].join()]; })(), [true, '0,1,2,3,4']);
same('moving left one pixel at a time, the place only ever goes down', (() => { let previous = 4; const seen = []; for (let x = W; x >= 0; x--) { previous = over(x, previous); seen.push(previous); } return seen.every((v, i) => i === 0 || v <= seen[i - 1]); })(), true);
// the line between place 1 (middle 340) and place 2 (middle 400) is at 370; a hole that is on place 1 stays there until the pointer is more than 0.75 of a step (45) from its middle, that is a quarter of a step past the line
same('the hole stays on place 1 a little past the line (380) when it was there, but a pointer that was never there is over place 2', [over(380, 1), over(380)], [1, 2]);
same('...and leaves it once the pointer is a quarter of a step beyond the half way line (386)', [over(385, 1), over(386, 1)], [1, 2]);
same('...and the same going back: a hole on place 2 stays at 360 and leaves at 354', [over(360, 2), over(354, 2)], [2, 1]);
same('a pointer shaking 3 pixels either side of the line between two places changes the hole at most once', (() => { let previous = null; let changes = 0; let last = null; for (let i = 0; i < 200; i++) { previous = over(360 + (i % 2 ? 3 : -3), previous); if (last !== null && previous !== last) changes++; last = previous; } return changes <= 1; })(), true);
same('an old place that does not exist is ignored', [over(240, 99), over(240, -1), over(240, 1.5)], [0, 0, 0]);


// ---- rearranging the hand ----
const game = { zones: { hand: [{ uid: 'a' }, { uid: 'b' }, { uid: 'c' }, { uid: 'd' }], library: [{ uid: 'z' }], battlefield: [], graveyard: [], exile: [], command: [], sideboard: [] } };
const order = (g) => g.zones.hand.map((c) => c.uid).join('');
same('a card moves to the left end', order(reorderHand(game, 'd', 0)), 'dabc');
same('a card moves to the right end', order(reorderHand(game, 'a', 3)), 'bcda');
same('a card moves to the middle', order(reorderHand(game, 'a', 2)), 'bcad');
same('an index past the end is the end, below 0 is the start', [order(reorderHand(game, 'a', 99)), order(reorderHand(game, 'd', -5))], ['bcda', 'dabc']);
check('the same place gives the same game back, not a copy', reorderHand(game, 'b', 1) === game && reorderHand(game, 'b', 1.5) === game);
check('the other zones are untouched and the old game is not changed', reorderHand(game, 'a', 3).zones.library === game.zones.library && order(game) === 'abcd');
let threw = false; try { reorderHand(game, 'z', 0); } catch (error) { threw = /not in your hand/.test(error.message); }
check('a card that is not in the hand is refused in words', threw);
const frozen = JSON.parse(JSON.stringify(game)); Object.freeze(frozen.zones.hand);
check('it works on a frozen hand (nothing is changed in place)', order(reorderHand(frozen, 'c', 0)) === 'cabd');

// ---- a clicked card comes up and the whole of each side moves aside ----
const sel = (n, index, width = 1200) => handLayoutSelected({ count: n, width, cardWidth: 80, cardHeight: 112, index });
const plain5 = handLayout({ count: 5, width: 1200, cardWidth: 80, cardHeight: 112 });
const sel5 = sel(5, 2);
same('with room, every card to the left of the clicked one moves left by 0.275 of a card (22, it was 0.55: half as much) and every card to the right moves right by 22; the clicked one stays where it was', sel5.slots.map((spot, k) => Math.round((spot.x - plain5.slots[k].x) * 100) / 100), [-22, -22, 0, 22, 22]);
same('the heights and the turns are those of the same places in the plain hand', sel5.slots.every((spot, k) => spot.y === plain5.slots[k].y && spot.angle === plain5.slots[k].angle), true);
same('the clicked card at the left end: it stays and all the others move right by 22', sel(5, 0).slots.map((spot, k) => Math.round((spot.x - plain5.slots[k].x) * 100) / 100), [0, 22, 22, 22, 22]);
{ // the whole hand is wider by two shifts when there is room, and stays centred
  const xs = sel5.slots.map((spot) => spot.x);
  same('the hand stays centred: the room left of the first card and right of the last card are the same', Math.round((xs[0] - (1200 - (xs.at(-1) + 80))) * 100) / 100, 0);
}
{ // a hand that fills the width: nothing leaves it, the sides close up, and the clicked card has a full gap on each side
  const full = sel(12, 5, 900); const cw = 80;
  const xs = full.slots.map((spot) => spot.x);
  same('in a hand that fills its width every card stays inside it (the sides close up to make the room)', xs[0] >= -0.01 && xs.at(-1) + cw <= 900.01, true);
  const stepAside = xs[5] - xs[4]; const stepAfter = xs[6] - xs[5];
  same('the clicked card is at least 0.6 of a card from each neighbour in a crowded hand (it can be read; 0.7 until the hand took a quarter less width on 2026-11-13, as the step between cards is smaller)', [stepAside >= cw * 0.6, stepAfter >= cw * 0.6], [true, true]);
  same('the cards on each side keep one step between them (the whole side moves, not a few)', [Math.abs((xs[1] - xs[0]) - (xs[4] - xs[3])) < 0.02, Math.abs((xs[8] - xs[7]) - (xs[11] - xs[10])) < 0.02], [true, true]);
  same('the order of the cards never changes', xs.every((x, k) => k === 0 || x > xs[k - 1]), true);
}
// several picked cards (Shift and a click): cards next to each other are one group that keeps the resting step, the room is at the two ends of the group
{
  const many = (indices, n = 7, width = 1200) => handLayoutSelected({ count: n, width, cardWidth: 80, cardHeight: 112, indices });
  const gaps = (xs) => xs.slice(1).map((x, k) => Math.round((x - xs[k]) * 100) / 100);
  const plain7 = handLayout({ count: 7, width: 1200, cardWidth: 80, cardHeight: 112 });
  const restStep = Math.round((plain7.slots[1].x - plain7.slots[0].x) * 100) / 100;
  const adjacent = gaps(many([2, 3, 4]).slots.map((spot) => spot.x));
  const wide = adjacent.map((gap) => Math.round((gap - restStep) * 100) / 100);
  same('three picked cards in a row keep the step they have at rest between them (they overlap as in the resting hand); the room is a shift on each side of the group', wide, [0, 22, 0, 0, 22, 0]);
  const apart = gaps(many([1, 4]).slots.map((spot) => spot.x)).map((gap) => Math.round((gap - restStep) * 100) / 100);
  same('two picked cards that are not next to each other each get room on both sides (the old way)', apart, [22, 22, 0, 22, 22, 0]);
  same('a group at the end of the hand has room only on its inner side', gaps(many([5, 6]).slots.map((spot) => spot.x)).map((gap) => Math.round((gap - restStep) * 100) / 100), [0, 0, 0, 0, 22, 0]);
  same('the hand stays centred whatever is picked', [many([2, 3]), many([0, 6]), many([1, 3, 5])].map((r) => { const xs = r.slots.map((spot) => spot.x); return Math.abs(xs[0] - (1200 - (xs.at(-1) + 80))) < 0.02; }), [true, true, true]);
  same('in a hand that fills its width a picked group still stays inside it', (() => { const xs = many([4, 5, 6], 12, 900).slots.map((spot) => spot.x); return xs[0] >= -0.01 && xs.at(-1) + 80 <= 900.01; })(), true);

}
same('a place that is not one of the cards, or a hand of one, is the plain hand', [sel(5, 99).slots.map((s2) => s2.x).join() === plain5.slots.map((s2) => s2.x).join(), sel(5, -1).slots.length, sel(1, 0).slots.length, sel(0, 0).slots.length], [true, 5, 1, 0]);
same('the constant is what the tests assume', SPREAD, 0.275);
// wide (four players in Grid view, Kevin 2026-12-06: "a dynamic limit would be preferred"): no cap at MAX_WIDE_CARDS, the row grows until the room is full, then the cards overlap more
same('wide: 10 cards with room keep three quarters of a card apart (not squeezed to a 7-card width), and the normal hand is unchanged', [cardStep({ slots: 10, width: 5000, cardWidth: CW, wide: true }), cardStep({ slots: 10, width: 5000, cardWidth: CW }) < CW * 0.5], [CW * 0.75, true]);
same('wide: in a narrow room the row is exactly as wide as the room', cardStep({ slots: 10, width: 600, cardWidth: CW, wide: true }), (600 - CW) / 9);

console.log(`All ${checks} hand checks passed.`);
