// Tests for shared/day-night.mjs: the Day/Night token, the table's light, and which daybound cards a page offers to turn.
import { DAY_NIGHT_NAME, isDayNightToken, dayNightTokens, lightOf, isDaybound, dayboundToTurn, dayNightLook, turnWords } from '../shared/day-night.mjs';
import { createToken, turnOver, faceName, makeGame, seededRandom } from '../shared/zones.mjs';
import { packCard, unpackCard } from '../shared/game-sync.mjs';

let checks = 0;
const same = (label, actual, expected) => {
  checks++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) { console.log(`FAILED CHECK: ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); process.exit(1); }
};

// the token
same('the token as the list names it (its front face) is one', isDayNightToken({ tok: true, n: 'Day', t: 'Card' }), true);
same('as a made one is named', isDayNightToken({ tok: true, n: DAY_NIGHT_NAME, t: 'Card' }), true);
same('a real card named Day is not (only a token)', isDayNightToken({ n: 'Day', t: 'Card' }), false);
same('a token named Day with another type line is not', isDayNightToken({ tok: true, n: 'Day', t: 'Creature' }), false);
const day = { uid: 'c9', tok: true, n: DAY_NIGHT_NAME, t: 'Card', b: 1 };
same('every one on the table, with its owner and face', dayNightTokens({ a: [{ uid: 'c1', n: 'Forest' }, day], b: [] }), [{ owner: 'a', uid: 'c9', night: false }]);
same('turned over, it is night', dayNightTokens({ a: [{ ...day, turned: true }] }), [{ owner: 'a', uid: 'c9', night: true }]);
same('face down, it counts as neither', dayNightTokens({ a: [{ ...day, faceDown: true }] }), []);
same('two at once: both found, in seat order', dayNightTokens({ a: [day], b: [{ ...day, uid: 'c4', turned: true }] }).map((t) => t.owner), ['a', 'b']);
same('the light: day, night, none', [lightOf({ night: false }), lightOf({ night: true }), lightOf(null)], ['day', 'night', null]);

// making one and turning it over (the zones and the database read-back: no change to the database rules)
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const game = makeGame({ cards: [{ i: id(1), n: 'Forest', qty: 40, section: 'main' }] }, () => ({ t: 'Basic Land - Forest', m: '', k: [] }), { random: seededRandom(7) });
const made = createToken(game, { n: 'Day', tt: 'Card', i: '9c0f7843-4cbb-4d0f-8887-ec823a9238da' });
const token = made.game.zones.battlefield.find((card) => card.uid === made.uid);
same('a made one is named Day // Night and has a back face', [token.n, token.b], [DAY_NIGHT_NAME, 1]);
same('its name reads Day', faceName(token), 'Day');
const turned = turnOver(made.game, made.uid);
const night = turned.zones.battlefield.find((card) => card.uid === made.uid);
same('turned over: it reads Night', [night.turned, faceName(night)], [true, 'Night']);
const treasure = createToken(game, { n: 'Treasure', tt: 'Token Artifact — Treasure', i: '9c0f7843-4cbb-4d0f-8887-ec823a9238da' });
same('another token gets no back face', 'b' in treasure.game.zones.battlefield[0], false);

// daybound cards
const cathar = { uid: 'c2', n: 'Brutal Cathar // Moonrage Brute', b: 1, k: ['Transform', 'Daybound', 'Nightbound'] };
const werewhat = { uid: 'c3', n: 'Werewhat', k: ['Transform', 'Daybound'] };
same('a two-sided daybound card turns', isDaybound(cathar), true);
same('a daybound card with no back does not (Werewhat)', isDaybound(werewhat), false);
same('a face-down one does not', isDaybound({ ...cathar, faceDown: true }), false);
same('at night: the ones on their front', dayboundToTurn([cathar, { ...cathar, uid: 'c5', turned: true }, werewhat], 'night'), ['c2']);
same('by day: the ones on their back', dayboundToTurn([cathar, { ...cathar, uid: 'c5', turned: true }], 'day'), ['c5']);
same('no light: none', dayboundToTurn([cathar], null), []);

// what a page does when it looks again
const first = dayNightLook(undefined, 'night', [cathar]);
same('the first look (a refresh) asks nothing', [first.turn, first.entered, first.place], [[], [], false]);
same('day becomes night: turn my front ones', dayNightLook({ light: 'day', daybound: ['c2'] }, 'night', [cathar]).turn, ['c2']);
same('night becomes day: turn my back ones', dayNightLook({ light: 'night', daybound: ['c2'] }, 'day', [{ ...cathar, turned: true }]).turn, ['c2']);
same('still night and nothing new: nothing', dayNightLook({ light: 'night', daybound: ['c2'] }, 'night', [cathar]).turn.length + dayNightLook({ light: 'night', daybound: ['c2'] }, 'night', [cathar]).entered.length, 0);
same('night, and a daybound card comes in on its front: offer that one', dayNightLook({ light: 'night', daybound: [] }, 'night', [cathar]).entered, ['c2']);
same('day, and one comes in on its front: nothing to turn', dayNightLook({ light: 'day', daybound: [] }, 'day', [cathar]).entered, []);
same('no token, and a daybound card comes in: offer the token', dayNightLook({ light: null, daybound: [] }, null, [cathar]).place, true);
same('no token and nothing new: no offer', dayNightLook({ light: null, daybound: ['c2'] }, null, [cathar]).place, false);
same('the token goes away: nothing to turn', dayNightLook({ light: 'night', daybound: ['c2'] }, null, [cathar]).turn, []);

// the words
same('one card at night', turnWords('night', 1, 'Brutal Cathar'), { title: 'It is night', message: 'Turn Brutal Cathar to the night side?', confirm: 'Turn it', done: 'Turned 1 card to night.' });
same('three by day', turnWords('day', 3).message, 'Turn your 3 daybound cards back to the day side?');

// the database read-back keeps the back face and the turned mark of the token (another page sees Night)
const back = unpackCard(packCard(night), () => null);
same('read back by another page: Day // Night, turned, with a back face', [back.n, back.turned, back.b, back.tok], [DAY_NIGHT_NAME, true, 1, true]);
const plainBack = unpackCard(packCard(treasure.game.zones.battlefield[0]), () => null);
same('another token read back has no back face', 'b' in plainBack, false);

console.log(`All ${checks} day and night checks passed.`);
