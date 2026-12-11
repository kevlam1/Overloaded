// Checks shared/card-menu.mjs: which choices a card's right-click menu offers in each zone, and what each choice does to a real game.
// Run from the repo root:  node scripts/test-card-menu.mjs
import { phaseLabel } from '../shared/card-menu.mjs';
import { menuItems, menuAction, turnLabel, turnMessage, playBackLabel, PLAY_BACK_ZONES, noUntapLabel, sickLabel, untapMessage, ZONE_NAMES, MOVE_TARGETS, COUNTER_ASK, STACK_ZONES } from '../shared/card-menu.mjs';
import { commanderUids, makeGame, moveCard, createToken, changeCounter, seededRandom, ZONES, checkGame, createEmblem, isLandCard, battlefieldRows, setTapped, setNoUntap, untapAll } from '../shared/zones.mjs';

let checks = 0;
const fail = (label, detail) => { console.log(`FAILED CHECK: ${label}: ${detail}`); process.exit(1); };
const check = (label, condition, detail = '') => { checks++; if (!condition) fail(label, detail); };
const same = (label, actual, expected) => { checks++; if (JSON.stringify(actual) !== JSON.stringify(expected)) fail(label, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); };
const refused = (label, run, words) => {
  checks++;
  try { run(); } catch (error) { if (error instanceof Error && (!words || words.test(error.message))) return; fail(label, `wrong message: ${error.message}`); }
  fail(label, 'was accepted');
};
const deepFreeze = (value) => { if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.freeze(value); Object.values(value).forEach(deepFreeze); } return value; };

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const deck = { cards: [{ i: id(1), n: 'Forest', qty: 30, section: 'main' }, { i: id(2), n: 'Goblin Guide', qty: 10, section: 'main' }], commander: [] };
const lookup = (card) => ({ t: card.i === id(1) ? 'Basic Land - Forest' : 'Creature - Goblin', m: '', k: [] });
const fresh = () => makeGame(deck, lookup, { random: seededRandom(5) });
const cardOf = (game, uid) => ZONES.flatMap((zone) => game.zones[zone]).find((card) => card.uid === uid);
const zoneOf = (game, uid) => ZONES.find((zone) => game.zones[zone].some((card) => card.uid === uid));
function onBattlefield() {
  let game = fresh();
  const uid = game.zones.hand[0].uid;
  game = moveCard(game, uid, 'battlefield');
  return { game: deepFreeze(game), uid, card: cardOf(game, uid) };
}

// ---- the constants are what the design says ----
same('the move targets', MOVE_TARGETS.map(([to]) => to), ['hand', 'battlefield', 'graveyard', 'exile', 'command', 'sideboard']);
same('the counter box asks a question and has no limit but the game limit', [COUNTER_ASK.max, COUNTER_ASK.title], [1e12, 'Add how many +1/+1 counters?']);
same('every zone has words', ZONES.every((zone) => typeof ZONE_NAMES[zone] === 'string'), true);

// ---- what is offered ----
const ids = (items) => items.map((item) => item.id);
// View details (Kevin, 2026-11-15): only where the page asks for it, for every card of the list in every zone, never for a token; the page opens the window, so menuAction has nothing to run
for (const zone of ['hand', 'battlefield', 'graveyard', 'exile', 'command', 'sideboard', 'library']) {
  same(`View details is not in the menu unless the page asks (${zone})`, ids(menuItems({ n: 'Sol Ring' }, zone)).includes('details'), false);
  same(`...and is there when it does (${zone})`, menuItems({ n: 'Sol Ring' }, zone, { details: true }).filter((i) => i.id === 'details').map((i) => i.label), ['View details']);
  same(`...but not for a token (${zone})`, ids(menuItems({ n: 'Goblin', tok: 1 }, zone, { details: true })).includes('details'), false);
}
same('View details is second on the battlefield, after Tap, and the last line in the hand (log entry 526)', [ids(menuItems({ n: 'A' }, 'battlefield', { details: true })).slice(0, 2), ids(menuItems({ n: 'A' }, 'hand', { details: true })).at(-1)], [['tap', 'details'], 'details']);
same('choosing it is the page job: menuAction has nothing to run', menuAction('details', { n: 'A' }), null);
const HAND = ['move:battlefield', 'playdown', 'flip', 'move:graveyard', 'move:exile', 'move:command', 'move:library-top', 'move:library-bottom']; // (the lines of a card in the hand: no Move to and no sideboard, Kevin 2026-11-15)
same('on the battlefield (log entry 526): Tap, Modify, Flip, Card state, the counter, Create copy, Move to', ids(menuItems({ tapped: false }, 'battlefield')), ['tap', 'modify', 'flip', 'state', 'counter', 'counter', 'copies', 'move']);
same('an untapped card offers Tap, a tapped one Untap', [menuItems({ tapped: false }, 'battlefield')[0].label, menuItems({ tapped: true }, 'battlefield')[0].label], ['Tap', 'Untap']);
same('the counter has a plain line (one) and a line that asks for a number (X...), and each call gets its own copy of the ask', (() => { const items = menuItems({}, 'battlefield'); const one = items.find((i) => i.label === '+1/+1 counter'); const many = items.find((i) => i.label === '+1/+1 counters X...'); many.ask.max = 1; return [one.label, one.ask ?? null, many.label, menuItems({}, 'battlefield').find((i) => i.label === '+1/+1 counters X...').ask]; })(), ['+1/+1 counter', null, '+1/+1 counters X...', COUNTER_ASK]);
for (const zone of ['command', 'sideboard', 'library']) same(`in ${zone} only Move to is offered`, ids(menuItems({}, zone)), ['move']);
for (const zone of ['graveyard', 'exile']) same(`in ${zone}: Add tag, then Move to (Kevin, 2026-11-29)`, ids(menuItems({}, zone)), ['tag', 'move']);
same('a tagged card offers Edit tag and Remove tag', menuItems({ nt: 'x' }, 'exile').filter((i) => i.id === 'tag' || i.id === 'untag').map((i) => i.label), ['Edit tag...', 'Remove tag']);
same('in the hand: Play, Play face down, Flip face down, Discard, Exile, Move to command zone, Move to top of library, Move to bottom of library (no Move to heading, no sideboard)', [ids(menuItems({}, 'hand')), menuItems({}, 'hand').map((i) => i.label)], [HAND, ['Play', 'Play face down', 'Flip face down', 'Discard', 'Exile', 'Move to command zone', 'Move to top of library', 'Move to bottom of library']]);
same('moves from the battlefield: every zone but the battlefield, then the two library places', ids(menuItems({}, 'battlefield').at(-1).items), ['move:hand', 'move:graveyard', 'move:exile', 'move:command', 'move:sideboard', 'move:library-top', 'move:library-bottom']);
same('moves from the graveyard: not to the graveyard', ids(menuItems({}, 'graveyard').at(-1).items), ['move:hand', 'move:battlefield', 'move:exile', 'move:command', 'move:sideboard', 'move:library-top', 'move:library-bottom']);
same('from the library you can still put it on the top or bottom of it', ids(menuItems({}, 'library')[0].items).slice(-2), ['move:library-top', 'move:library-bottom']);
same('a card that is not there still gets a menu', ids(menuItems(null, 'battlefield')), ['tap', 'modify', 'flip', 'state', 'counter', 'counter', 'copies', 'move']);
// Ping card (shared/ping.mjs): only on a live table (other players to ping), only for a card in a public zone, and the page sends it (menuAction has nothing to run)
for (const zone of ['battlefield', 'graveyard', 'exile', 'command', 'hand', 'library', 'sideboard']) same('the solo menu never offers Ping card (' + zone + ')', ids(menuItems({}, zone)).includes('ping'), false);
for (const zone of ['battlefield', 'graveyard', 'exile', 'command']) same('a live table offers Ping card for a card in the ' + zone + ', just before Move to (on the battlefield the two arrow lines come between, log entry 428)', (() => { const list = ids(menuItems({}, zone, { live: true })).filter((id) => id !== 'aim' && id !== 'block'); return [list.includes('ping'), list.at(-2), list.at(-1)]; })(), [true, 'ping', 'move']);
for (const zone of ['hand', 'library', 'sideboard']) same('a live table does not offer Ping card for a card in the ' + zone + ' (it is hidden: a ping would reveal it)', ids(menuItems({}, zone, { live: true })).includes('ping'), false);
same('the label is plain words', menuItems({}, 'battlefield', { live: true }).find((item) => item.id === 'ping').label, 'Ping card');
same('a card with arrows going out from it offers Clear arrows after the two arrow lines (Kevin, 2026-12-06)', menuItems({}, 'battlefield', { live: true, arrows: 2 }).filter((item) => ['aim', 'block', 'clear-card-arrows'].includes(item.id)).map((item) => item.label), ['Choose Target', 'Block Target', 'Clear arrows']);
same('...and a card with none does not', ids(menuItems({}, 'battlefield', { live: true, arrows: 0 })).includes('clear-card-arrows'), false);
same('on the battlefield of a live table: the target lines after the counters, then Create copy and Ping card, then Move to', ids(menuItems({}, 'battlefield', { live: true })), ['tap', 'modify', 'flip', 'state', 'counter', 'counter', 'aim', 'block', 'copies', 'ping', 'move']);
// combat lanes (2026-12-08): Attack, with the players and "A planeswalker or battle...", before the arrow lines; Stop attacking only on a card that attacks
const attackMenu = menuItems({}, 'battlefield', { live: true, defenders: [{ uid: 'bob', name: 'Bob' }, { uid: 'cat', name: 'Cat' }] });
same('with defenders, Attack comes just before Choose Target', ids(attackMenu).slice(ids(attackMenu).indexOf('attack'), ids(attackMenu).indexOf('attack') + 2), ['attack', 'aim']);
same('...and lists each player, then a planeswalker or battle', attackMenu.find((item) => item.id === 'attack').items.map((item) => [item.id, item.label]), [['attack:bob', 'Bob'], ['attack:cat', 'Cat'], ['attack:pw', 'A planeswalker or battle...']]);
same('Stop attacking only for a card that attacks', [ids(attackMenu).includes('attack-stop'), ids(menuItems({}, 'battlefield', { live: true, defenders: [], attacking: true })).includes('attack-stop')], [false, true]);
same('no Attack without defenders (the solo table, or no match), nor off the battlefield', [ids(menuItems({}, 'battlefield', { live: true })).includes('attack'), ids(menuItems({}, 'graveyard', { live: true, defenders: [] })).includes('attack')], [false, false]);
same('the options object may be left out or empty', [ids(menuItems({}, 'graveyard', {})).includes('ping'), ids(menuItems({}, 'graveyard', undefined)).includes('ping')], [false, false]);
same('menuAction has nothing to run for ping (the page sends it)', menuAction('ping', { uid: 'c1', n: 'X' }), null);
same('labels are plain words', menuItems({}, 'graveyard').at(-1).items.map((item) => item.label), ['Hand', 'Battlefield', 'Exile', 'Command zone', 'Sideboard', 'Top of library', 'Bottom of library']);

// ---- what each choice does ----
{
  const { game, uid, card } = onBattlefield();
  const tap = menuAction('tap', card);
  check('Tap taps the card and says so', cardOf(tap.run(game), uid).tapped === true && tap.message === `Tapped ${card.n}.`, tap.message);
  const tapped = tap.run(game);
  const untap = menuAction('tap', cardOf(tapped, uid));
  check('Untap untaps it', cardOf(untap.run(tapped), uid).tapped === false && untap.message === `Untapped ${card.n}.`);
  for (const amount of [1, 2, 3, 5, 7, 99]) {
    const add = menuAction('counter', card, amount);
    same(`the counter item adds ${amount}`, [cardOf(add.run(game), uid).ct, add.message, add.toast], [{ p: amount }, `Added ${amount} +1/+1 counter${amount === 1 ? '' : 's'} to ${card.n}.`, { text: `+${amount}/+${amount}`, tone: 'up' }]);
  }
  same('the counter item with no amount adds one', cardOf(menuAction('counter', card).run(game), uid).ct, { p: 1 });
  for (const bad of [0, 1e12 + 1, -1, 2.5, '2', NaN, null]) refused(`the counter item refuses ${String(bad)}`, () => menuAction('counter', card, bad), /from 1 to /);
  const minus = changeCounter(game, uid, 'm', 3);
  same('a +1/+1 counter from the menu cancels -1/-1 counters first, as the rules do', [cardOf(menuAction('counter', card, 2).run(minus), uid).ct, cardOf(menuAction('counter', card, 5).run(minus), uid).ct], [{ m: 1 }, { p: 2 }]);
  for (const [to, label] of [['hand', 'Hand'], ['graveyard', 'Graveyard'], ['exile', 'Exile'], ['command', 'Command zone'], ['sideboard', 'Sideboard']]) {
    const move = menuAction(`move:${to}`, card);
    const after = move.run(to === 'command' ? { ...game, cmd: [...(game.cmd ?? []), uid] } : game); // (a commander: only commanders go in the command zone)
    check(`Move to ${label} moves the card there and says so`, zoneOf(after, uid) === to && move.message === `Moved ${card.n} to ${ZONE_NAMES[to]}.` && checkGame(after).length === 0, move.message);
  }
  const top = menuAction('move:library-top', card).run(game);
  const bottom = menuAction('move:library-bottom', card).run(game);
  check('Top of library puts it first', top.zones.library[0].uid === uid && zoneOf(top, uid) === 'library');
  check('Bottom of library puts it last', bottom.zones.library.at(-1).uid === uid && zoneOf(bottom, uid) === 'library');
  same('and the messages say which', [menuAction('move:library-top', card).message, menuAction('move:library-bottom', card).message], [`Put ${card.n} on top of your library.`, `Put ${card.n} on the bottom of your library.`]);
  const handCard = cardOf(game, game.zones.hand[0].uid);
  const play = menuAction('move:battlefield', handCard);
  check('a card in the hand goes to the battlefield', zoneOf(play.run(game), handCard.uid) === 'battlefield' && play.message === `Moved ${handCard.n} to the battlefield.`);
  check('a game after a menu choice is still a whole game', [menuAction('tap', card), menuAction('counter', card, 3), menuAction('move:exile', card)].every((action) => checkGame(action.run(game)).length === 0));
  refused('Tap on a card that is not on the battlefield is refused by the game', () => menuAction('tap', handCard).run(game), /battlefield/);
  refused('a counter on a card in the hand is refused by the game', () => menuAction('counter', handCard, 2).run(game), /battlefield/);
  refused('a card that is not in the game is refused', () => menuAction('tap', { uid: 'c99999', n: 'Ghost' }).run(game), /not in the game/);
}
{
  // a token that leaves the battlefield is gone, and the message says so
  let game = fresh();
  const made = createToken(game, { n: 'Goblin', i: id(70), tt: 'Token Creature - Goblin', pt: '1/1' });
  const token = cardOf(made.game, made.uid);
  const gone = menuAction('move:graveyard', token);
  check('a token moved off the battlefield is gone, and the message says so', zoneOf(gone.run(made.game), made.uid) === undefined && gone.message === 'Goblin is a token, so it is gone.', gone.message);
  check('a token moved to the battlefield keeps its normal message', menuAction('move:battlefield', token).message === 'Moved Goblin to the battlefield.');
}

// ---- things that are not choices ----
same('Modify and the Move to heading are the page\'s own business', [menuAction('modify', { n: 'x', uid: 'c1' }), menuAction('move', { n: 'x', uid: 'c1' })], [null, null]);
for (const bad of ['', 'nothing', 'move:', 'move:nowhere', 'move:library', 'move:__proto__', 'constructor', '__proto__', 'toString', 'hasOwnProperty', 5, null, undefined, {}]) same(`${JSON.stringify(bad)} is not a choice`, menuAction(bad, { n: 'x', uid: 'c1' }), null);
same('no card, no action', [menuAction('tap', null), menuAction('tap', undefined)], [null, null]);

// ---- turning a two-sided card over (a card with b: 1, list format 5) ----
{
  const backDeck = { cards: [{ i: id(1), n: 'Forest', qty: 30, section: 'main' }, { i: id(3), n: 'Delver of Secrets // Insectile Aberration', qty: 10, section: 'main' }], commander: [] };
  const backLookup = (card) => (card.i === id(3) ? { t: 'Creature — Human Wizard // Creature — Human Insect', m: '{U}', k: [], b: 1 } : { t: 'Basic Land - Forest', m: '', k: [] });
  let game = makeGame(backDeck, backLookup, { random: seededRandom(5) });
  const delverUid = game.zones.hand.find((card) => card.b === 1)?.uid ?? game.zones.library.find((card) => card.b === 1).uid;
  game = deepFreeze(moveCard(game, delverUid, 'battlefield'));
  const delver = cardOf(game, delverUid);
  same('a card with a back face offers Turn over, after Flip and before Card state', ids(menuItems(delver, 'battlefield')), ['tap', 'modify', 'flip', 'turn', 'state', 'counter', 'counter', 'copies', 'move']);
  same('its label says what it will do', [menuItems(delver, 'battlefield').find((i) => i.id === 'turn').label, menuItems({ ...delver, turned: true }, 'battlefield').find((i) => i.id === 'turn').label], ['Flip double-faced card', 'Flip double-faced card']);
  same('the label function says the same', [turnLabel(delver), turnLabel({ ...delver, turned: true })], ['Flip double-faced card', 'Flip double-faced card']);
  for (const zone of ['hand', 'graveyard', 'exile', 'command', 'sideboard', 'library']) same(`in ${zone} it is not offered, even for a card with a back`, ids(menuItems(delver, zone)), zone === 'hand' ? HAND : zone === 'graveyard' || zone === 'exile' ? ['tag', 'move'] : ['move']);
  for (const bad of [0, true, '1', 2, null]) same(`b that is ${JSON.stringify(bad)} offers no Turn over`, ids(menuItems({ ...delver, b: bad }, 'battlefield')), ['tap', 'modify', 'flip', 'state', 'counter', 'counter', 'copies', 'move']);
  same('a card with no back, and no card, offer none', [ids(menuItems(onBattlefield().card, 'battlefield')).includes('turn'), ids(menuItems(null, 'battlefield')).includes('turn')], [false, false]);
  const turn = menuAction('turn', delver);
  same('Turn over says what it did', turn.message, `Turned ${delver.n} over.`);
  const turned = turn.run(game);
  check('and turns the card', cardOf(turned, delverUid).turned === true);
  same('turned again it says it went back, and turns it back', [menuAction('turn', cardOf(turned, delverUid)).message, 'turned' in cardOf(menuAction('turn', cardOf(turned, delverUid)).run(turned), delverUid)], [`Turned ${delver.n} back to its front.`, false]);
  same('the message function agrees', [turnMessage(delver), turnMessage({ ...delver, turned: true })], [`Turned ${delver.n} over.`, `Turned ${delver.n} back to its front.`]);
  same('the turned game is consistent', checkGame(turned), []);
  check('the game it started from is not changed (it is frozen)', !('turned' in cardOf(game, delverUid)));
  const plain = onBattlefield();
  refused('Turn over on a card with no back is refused in words, and the game is as it was', () => menuAction('turn', plain.card).run(plain.game), /no back face/);
  const inHand = fresh();
  refused('Turn over on a card that is not on the battlefield is refused', () => menuAction('turn', { ...delver, uid: inHand.zones.hand[0].uid }).run(inHand), /battlefield|no back face/);
  // Flip: face down (the sleeve shows), for every card on the battlefield, two-sided or not
  const flip = menuAction('flip', delver);
  same('Flip says it turned the card face down', flip.message, `Flipped ${delver.n} face down.`);
  const down = flip.run(game);
  check('and the card is face down', cardOf(down, delverUid).faceDown === true);
  same('flipped again it goes face up and says so', [menuAction('flip', cardOf(down, delverUid)).message, 'faceDown' in cardOf(menuAction('flip', cardOf(down, delverUid)).run(down), delverUid)], [`Flipped ${delver.n} face up.`, false]);
  same('the flipped game is consistent, and the frozen game it came from is unchanged', [checkGame(down), 'faceDown' in cardOf(game, delverUid)], [[], false]);
  same('a card with no back face also offers Flip, and the label is plain', [ids(menuItems(plain.card, 'battlefield')).includes('flip'), menuItems(plain.card, 'battlefield').find((item) => item.id === 'flip').label], [true, 'Flip']);
  same('Flip is offered only on the battlefield and in the hand', ['graveyard', 'exile', 'command', 'sideboard', 'library'].map((zone) => ids(menuItems(delver, zone)).includes('flip')), Array(5).fill(false));
  refused('Flip on a card that is in neither the hand nor the battlefield is refused', () => menuAction('flip', { ...delver, uid: inHand.zones.library[0].uid }).run(inHand), /battlefield|face-down/);
}

// ---- Create copy, and playing a modal card as its back face (list format 6, md) ----
{
  const VALAKUT = { i: id(4), n: 'Valakut Awakening // Valakut Stoneforge', t: 'Instant // Land', m: '{2}{R}', k: [], b: 1, md: 1 };
  const DELVER = { i: id(3), n: 'Delver of Secrets // Insectile Aberration', t: 'Creature — Human Wizard // Creature — Human Insect', m: '{U}', k: ['Flying', 'Transform'], b: 1 };
  const known = { [id(2)]: { t: 'Creature - Goblin', m: '', k: [] }, [id(3)]: DELVER, [id(4)]: VALAKUT };
  const look = (card) => (card.i === id(1) ? { t: 'Basic Land - Forest', m: '', k: [] } : known[card.i]);
  const copyDeck = { cards: [{ i: id(1), n: 'Forest', qty: 20, section: 'main' }, { i: id(2), n: 'Goblin Guide', qty: 1, section: 'main' }, { i: id(3), n: DELVER.n, qty: 1, section: 'main' }, { i: id(4), n: VALAKUT.n, qty: 1, section: 'main' }], commander: [] };
  const start = makeGame(copyDeck, look, { random: seededRandom(3) });
  const all = (game) => ZONES.flatMap((zone) => game.zones[zone]);
  const byName = (game, prefix) => all(game).find((card) => card.n.startsWith(prefix));
  const put = (game, uid, zone) => moveCard(zone === 'command' ? { ...game, cmd: [...commanderUids(game), uid] } : game, uid, zone); // (into the command zone as a commander: only commanders go there, entry 402)

  // Create copy
  let game = start;
  for (const name of ['Delver', 'Valakut', 'Goblin']) game = put(game, byName(game, name).uid, 'battlefield');
  const delverCard = byName(game, 'Delver');
  same('Create copy is offered on the battlefield, after the counter and before Move to', ids(menuItems(delverCard, 'battlefield')).slice(-3), ['counter', 'copies', 'move']);
  for (const zone of ['hand', 'graveyard', 'exile', 'command', 'sideboard', 'library']) check(`Create copy is not offered in ${zone}`, !ids(menuItems(delverCard, zone)).includes('copy'));
  const front = menuAction('copy', delverCard, 1, { printed: '1/1' });
  same('a copy of a card showing its front says so, with the front face\'s name', front.message, 'Made a token copy of Delver of Secrets.');
  const copiedFront = front.run(game);
  const frontToken = copiedFront.zones.battlefield.find((card) => card.tok);
  check('it is a token with the front\'s name, type line and printed numbers, and does not show the back', frontToken.n === 'Delver of Secrets' && frontToken.t === 'Creature — Human Wizard' && frontToken.pt === '1/1' && !('turned' in frontToken) && !('b' in frontToken), JSON.stringify(frontToken));
  same('the game with the copy is consistent', checkGame(copiedFront), []);
  check('the type line it carries fits what a stored token may hold (60 characters)', frontToken.t.length <= 60);
  const turnedGame = menuAction('turn', delverCard).run(game);
  const turnedDelver = byName(turnedGame, 'Delver');
  const back = menuAction('copy', turnedDelver, 1, { printed: '3/2' });
  same('a copy of a turned-over card says the back face\'s name', back.message, 'Made a token copy of Insectile Aberration.');
  const copiedBack = back.run(turnedGame);
  const backToken = copiedBack.zones.battlefield.find((card) => card.tok);
  check('it is the BACK face: its name, type line, numbers and picture, with no cost and no back face of its own', backToken.n === 'Insectile Aberration' && backToken.t === 'Creature — Human Insect' && backToken.pt === '3/2' && backToken.turned === true && backToken.m === '' && !('b' in backToken) && !('md' in backToken), JSON.stringify(backToken));
  same('and the game with it is consistent', checkGame(copiedBack), []);
  refused('the copy of a turned card cannot itself be turned over (it is no two-sided card)', () => menuAction('turn', backToken).run(copiedBack), /no back face/);
  const copyOfCopy = menuAction('copy', backToken, 1, { printed: '9/9' }).run(copiedBack);
  const grandToken = copyOfCopy.zones.battlefield.filter((card) => card.tok)[1];
  check('a copy of that copy keeps its numbers (not the printed ones passed in), its back picture and its face\'s name', grandToken.pt === '3/2' && grandToken.turned === true && grandToken.n === 'Insectile Aberration' && checkGame(copyOfCopy).length === 0, JSON.stringify(grandToken));
  const goblin = byName(game, 'Goblin');
  for (const [label, printed, expected] of [['no numbers', null, undefined], ['numbers that cannot be stored (3.5/3.5)', '3.5/3.5', undefined], ['joke numbers (?/?)', '?/?', undefined], ['infinity (∞/5)', '∞/5', undefined], ['a star (*/1+*)', '*/1+*', '*/1+*'], ['text that is not numbers', 'big', undefined], ['not text', 7, undefined], ['a negative modifier-like value (-1/-1)', '-1/-1', '-1/-1']]) {
    const token = menuAction('copy', goblin, 1, { printed }).run(game).zones.battlefield.find((card) => card.tok);
    same(`a copy with printed ${label} gets ${expected ?? 'no numbers'}`, token.pt, expected);
  }
  check('a copy of a card with no options at all still works', menuAction('copy', goblin).run(game).zones.battlefield.some((card) => card.tok && !('pt' in card)));
  const counters = menuAction('counter', goblin, 3).run(game);
  check('a copy has no counters of the card it copies', !('ct' in menuAction('copy', byName(counters, 'Goblin'), 1, { printed: '2/2' }).run(counters).zones.battlefield.find((card) => card.tok)));
  refused('a card in the hand cannot be copied', () => menuAction('copy', byName(start, 'Goblin')).run(start), /battlefield/);
  // A card the list does not know has no type line, so a copy of it would be a token with an empty one: refused, in words (the database rules
  // refuse an empty token type, and a refused zone write would stop every save of that player).
  const unknownGame = moveCard(makeGame(copyDeck, () => null, { random: seededRandom(3) }), makeGame(copyDeck, () => null, { random: seededRandom(3) }).zones.hand[0].uid, 'battlefield');
  const unknownCard = unknownGame.zones.battlefield[0];
  refused('a card whose type is unknown cannot be copied', () => menuAction('copy', unknownCard, 1, { printed: '2/2' }).run(unknownGame), /type is not known/);
  check('and the refusal leaves the game as it was', unknownGame.zones.battlefield.length === 1 && checkGame(unknownGame).length === 0);
  const blank = { ...unknownCard, t: '   ' };
  refused('a type line of only spaces is no type either', () => menuAction('copy', blank).run({ ...unknownGame, zones: { ...unknownGame.zones, battlefield: [blank] } }), /type is not known/);
  const frozen = deepFreeze(game);
  check('works on a frozen game', menuAction('copy', byName(frozen, 'Goblin'), 1, { printed: '2/2' }).run(frozen).zones.battlefield.length === 4);

  // Play the back face of a modal card
  const modal = byName(start, 'Valakut');
  same('a modal card in the hand offers its back face by name, with the flip lines (log entry 526)', ids(menuItems(modal, 'hand')), [...HAND.slice(0, 3), 'playback', ...HAND.slice(3)]);
  same('with the back face\'s name in the label', menuItems(modal, 'hand').find((i) => i.id === 'playback').label, 'Play Valakut Stoneforge');
  same('the label function says the same', playBackLabel(modal), 'Play Valakut Stoneforge');
  same('where a card can be cast from: the hand, graveyard, exile and the command zone', PLAY_BACK_ZONES, ['hand', 'graveyard', 'exile', 'command']);
  for (const zone of PLAY_BACK_ZONES) check(`it is offered in ${zone}`, ids(menuItems(modal, zone)).includes('playback'));
  for (const zone of ['battlefield', 'library', 'sideboard']) check(`and not in ${zone}`, !ids(menuItems(modal, zone)).includes('playback'));
  const transform = byName(start, 'Delver');
  check('a transform card has a back but cannot be played as it', !ids(menuItems(transform, 'hand')).includes('playback') && transform.b === 1 && !('md' in transform));
  same('a card with no back is not offered it either', ids(menuItems(byName(start, 'Goblin'), 'hand')), HAND);
  // the hand look at the other face (Kevin, 2026-11-15): only where the page asks for it (peek), only for a card with a back, only in the hand; it changes nothing in the game
  same(`a two-sided card in the hand offers Flip double-faced card when the page asks for it`, [ids(menuItems(modal, 'hand', { peek: true })).includes('peek'), menuItems(modal, 'hand', { peek: true }).find((i) => i.id === 'peek').label], [true, 'Flip double-faced card']);
  same(`...and not when the page does not (the table page has no look)`, ids(menuItems(modal, 'hand')).includes('peek'), false);
  same(`...a card with no back is not offered it, and no zone but the hand offers it`, [ids(menuItems(byName(start, 'Goblin'), 'hand', { peek: true })).includes('peek'), ['graveyard', 'exile', 'command', 'battlefield', 'library', 'sideboard'].some((z) => ids(menuItems(modal, z, { peek: true })).includes('peek'))], [false, false]);
  same(`choosing it is the page job: menuAction has nothing to run`, menuAction('peek', modal), null);
  for (const bad of [0, true, '1', 2, null]) check(`md that is ${JSON.stringify(bad)} offers nothing`, !ids(menuItems({ ...modal, md: bad }, 'hand')).includes('playback'));
  check('md without b offers nothing', !ids(menuItems({ ...modal, b: undefined }, 'hand')).includes('playback'));
  same('a saved name with no two halves gets words instead of a face name', playBackLabel({ ...modal, n: 'Valakut Awakening' }), 'Play its back face');
  const play = menuAction('playback', modal);
  same('it says what was played', play.message, 'Played Valakut Stoneforge (the back of Valakut Awakening).');
  const played = play.run(deepFreeze(start));
  const stoneforge = byName(played, 'Valakut');
  check('the card is on the battlefield, turned over, with its entry turn', played.zones.battlefield.includes(stoneforge) && stoneforge.turned === true && stoneforge.turnEntered === played.turn);
  check('and it is a land (the back face shows), so it goes in the lands row', isLandCard(stoneforge) && battlefieldRows(played).lands.some((card) => card.uid === stoneforge.uid));
  same('the game is consistent', checkGame(played), []);
  check('the start is not changed (it is frozen)', byName(start, 'Valakut').turnEntered === null);
  for (const zone of ['graveyard', 'exile', 'command']) {
    const from = put(start, modal.uid, zone);
    const result = menuAction('playback', byName(from, 'Valakut')).run(from);
    check(`played from ${zone} it comes onto the battlefield turned over`, byName(result, 'Valakut').turned === true && result.zones.battlefield.some((card) => card.uid === modal.uid) && checkGame(result).length === 0);
  }
  refused('a transform card cannot be played as its back face', () => menuAction('playback', transform).run(start), /cannot be played as its back face/);
  refused('a card with no back at all cannot', () => menuAction('playback', byName(start, 'Goblin')).run(start), /cannot be played as its back face/);
  refused('a card already on the battlefield cannot', () => menuAction('playback', byName(played, 'Valakut')).run(played), /already on the battlefield/);
  const onField = put(start, modal.uid, 'battlefield');
  refused('and not even when it is not turned yet', () => menuAction('playback', byName(onField, 'Valakut')).run(onField), /already on the battlefield/);
}

// ---- the two marks: "doesn't untap" and "summoning sick" (set by hand, because the card data cannot tell) ----
{
  const known = { [id(2)]: { t: 'Creature - Elf', m: '', k: [] }, [id(3)]: { t: 'Artifact', m: '{1}', k: [] }, [id(4)]: { t: 'Instant // Creature - Elf', m: '{G}', k: [], b: 1, md: 1 }, [id(5)]: { t: 'Creature - Elf // Instant', m: '{G}', k: [], b: 1, md: 1 } };
  const look = (card) => (card.i === id(1) ? { t: 'Basic Land - Forest', m: '', k: [] } : known[card.i]);
  const marksDeck = { cards: [{ i: id(1), n: 'Forest', qty: 20, section: 'main' }, { i: id(2), n: 'Elf', qty: 1, section: 'main' }, { i: id(3), n: 'Ring', qty: 1, section: 'main' }, { i: id(4), n: 'Spell // Elf Back', qty: 1, section: 'main' }, { i: id(5), n: 'Elf Front // Spell Back', qty: 1, section: 'main' }], commander: [] };
  const start = makeGame(marksDeck, look, { random: seededRandom(4), handSize: 23 });
  const byName = (game, name) => ZONES.flatMap((zone) => game.zones[zone]).find((card) => card.n === name);
  let game = moveCard(moveCard(start, byName(start, 'Elf').uid, 'battlefield'), byName(start, 'Ring').uid, 'battlefield');
  const elf = byName(game, 'Elf'), ring = byName(game, 'Ring');
  const stateLine = (card, id) => menuItems(card, 'battlefield').find((i) => i.id === 'state').items.find((i) => i.id === id).label; // (the marks are under Card state since log entry 526)
  same('Card state has Rotate 90, the two marks and Phase out', menuItems(elf, 'battlefield').find((i) => i.id === 'state').items.map((i) => i.id), ['rotate', 'nountap', 'sick', 'phase']);
  same('a creature that came in is offered "Not summoning sick" and the other card "Summoning sick"', [stateLine(elf, 'sick'), stateLine(ring, 'sick')], ['Not summoning sick', 'Summoning sick']);
  same('both cards offer "Doesn\'t untap" until it is set', [stateLine(elf, 'nountap'), stateLine({ ...ring, noUntap: true }, 'nountap')], ["Doesn't untap", 'Untaps normally']);
  same('the label functions say the same', [noUntapLabel(ring), noUntapLabel({ ...ring, noUntap: true }), sickLabel(ring), sickLabel(elf)], ["Doesn't untap", 'Untaps normally', 'Summoning sick', 'Not summoning sick']);
  for (const zone of ['hand', 'graveyard', 'exile', 'command', 'sideboard', 'library']) check(`neither is offered in ${zone}`, !ids(menuItems(elf, zone)).includes('nountap') && !ids(menuItems(elf, zone)).includes('sick'));
  const held = menuAction('nountap', ring);
  same('it says what it did', held.message, 'Ring will not untap in the untap step.');
  const marked = held.run(game);
  check('and marks the card', byName(marked, 'Ring').noUntap === true && checkGame(marked).length === 0);
  same('chosen again it undoes it and says so', [menuAction('nountap', byName(marked, 'Ring')).message, 'noUntap' in byName(menuAction('nountap', byName(marked, 'Ring')).run(marked), 'Ring')], ['Ring untaps normally again.', false]);
  const clear = menuAction('sick', elf);
  same('clearing summoning sickness says so', clear.message, 'Elf is no longer marked summoning sick.');
  check('and clears it', !('sick' in byName(clear.run(game), 'Elf')));
  same('marking says so', menuAction('sick', ring).message, 'Ring is marked summoning sick.');
  check('and marks a card that is not a creature (a crewed Vehicle)', byName(menuAction('sick', ring).run(game), 'Ring').sick === true);
  refused('a card in the hand cannot be marked either way', () => menuAction('nountap', byName(start, 'Elf')).run(start), /battlefield/);
  refused('...nor made sick', () => menuAction('sick', byName(start, 'Elf')).run(start), /battlefield/);
  check('the old game is not changed (it is frozen)', !('noUntap' in byName(deepFreeze(JSON.parse(JSON.stringify(game))), 'Ring')));

  // What "Untap all" and a new turn say when marked cards stay tapped.
  const tappedBoth = setTapped(setTapped(game, byName(game, 'Elf').uid, true), byName(game, 'Ring').uid, true);
  same('nothing held back: "Untapped everything."', untapMessage(tappedBoth), 'Untapped everything.');
  const oneHeld = setNoUntap(tappedBoth, byName(tappedBoth, 'Ring').uid, true);
  same('one card held back says so, in the singular', untapMessage(oneHeld), 'Untapped everything except 1 card that does not untap.');
  const twoHeld = setNoUntap(oneHeld, byName(oneHeld, 'Elf').uid, true);
  same('two cards held back say so, in the plural', untapMessage(twoHeld), 'Untapped everything except 2 cards that do not untap.');
  same('the first words can be changed (the new turn uses its own)', untapMessage(oneHeld, 'everything untapped'), 'everything untapped except 1 card that does not untap.');
  // phasing (log entry 522)
  same('Phase out, then Phase in', [phaseLabel(ring), phaseLabel({ ...ring, phased: true })], ['Phase out', 'Phase in']);
  const phasedOut = menuAction('phase', byName(game, 'Ring')).run(game);
  check('Phase out marks the card and the game stays whole', byName(phasedOut, 'Ring').phased === true && checkGame(phasedOut).length === 0);
  check('Phase in takes the mark off', !('phased' in byName(menuAction('phase', byName(phasedOut, 'Ring')).run(phasedOut), 'Ring')));
  const phasedTapped = setTapped(phasedOut, byName(phasedOut, 'Ring').uid, true);
  const afterUntap = untapAll(phasedTapped);
  check('the untap step phases it in and untaps it', !('phased' in byName(afterUntap, 'Ring')) && !byName(afterUntap, 'Ring').tapped);
  same('a marked card that is not tapped is not held back', untapMessage(setNoUntap(game, byName(game, 'Ring').uid, true)), 'Untapped everything.');

  // Play the back face: the mark follows the face that ends up showing.
  const spellFront = byName(start, 'Spell // Elf Back');
  check('a modal card with a creature on its back is not sick as its front (a spell is not a creature), but is when played as the creature', (() => {
    const front = moveCard(start, spellFront.uid, 'battlefield');
    const back = menuAction('playback', spellFront).run(start);
    return !('sick' in byName(front, 'Spell // Elf Back')) && byName(back, 'Spell // Elf Back').sick === true && byName(back, 'Spell // Elf Back').turned === true && checkGame(back).length === 0;
  })());
  const creatureFront = byName(start, 'Elf Front // Spell Back');
  check('a modal card with a creature on its front is sick as its front, and not when played as its spell side', (() => {
    const front = moveCard(start, creatureFront.uid, 'battlefield');
    const back = menuAction('playback', creatureFront).run(start);
    return byName(front, 'Elf Front // Spell Back').sick === true && !('sick' in byName(back, 'Elf Front // Spell Back')) && byName(back, 'Elf Front // Spell Back').turned === true;
  })());
}

// Add to the stack (Kevin, 2026-11-17): only when the page asks (the solo table), and only for a card of a zone whose cards are in the game and visible to its owner
same('the stack zones are the zones whose cards the player can see and use', STACK_ZONES, ['hand', 'battlefield', 'graveyard', 'exile', 'command']);
for (const zone of ZONES) {
  const asked = menuItems({ n: 'Sol Ring' }, zone, { stack: true }).filter((i) => i.id === 'stack');
  same(`Add to the stack is offered when asked, in ${zone}, only for the stack zones`, asked.map((i) => i.label), STACK_ZONES.includes(zone) ? ['Add to the stack'] : []);
  check(`...and is not in the menu unless the page asks (${zone})`, !menuItems({ n: 'Sol Ring' }, zone).some((i) => i.id === 'stack'));
}
// (log entry 526) every line of every zone names its section, so the menu draws its dividers, and Delete is always the last line
const EVERYTHING = { live: true, details: true, counters: true, stack: true, deletable: true, arrows: 1, defenders: [{ uid: 'b', name: 'Bob' }], attacking: true, peek: true };
same('every line names its section', ['battlefield', 'hand', 'graveyard', 'exile', 'command', 'library'].flatMap((zone) => menuItems({ n: 'A', b: 1, md: 1 }, zone, EVERYTHING).filter((i) => !i.sec).map((i) => `${zone}:${i.id}`)), []);
same('Add counter is laid out in two columns (log entry 527)', menuItems({ n: 'A' }, 'battlefield', { counters: true }).find((i) => i.id === 'counters').columns, 2);
same('Delete is the last line everywhere', ['battlefield', 'hand', 'graveyard', 'exile', 'command', 'library'].map((zone) => menuItems({ n: 'A' }, zone, EVERYTHING).at(-1).id), Array(6).fill('delete'));
same('a missing card gets no stack line', menuItems(null, 'battlefield', { stack: true }).some((i) => i.id === 'stack'), false);
same('the stack line comes before View details in the graveyard, and after it on the battlefield, where View details is near the top (log entry 526)', ['graveyard', 'battlefield'].map((zone) => { const ids = menuItems({ n: 'Sol Ring' }, zone, { stack: true, details: true }).map((i) => i.id); return ids.indexOf('stack') >= 0 && ids.indexOf('stack') < ids.indexOf('details'); }), [true, false]);
same('menuAction has nothing to run for it (the page puts the copy on the stack)', menuAction('stack', { uid: 'c1', n: 'Sol Ring' }), null);
// ---- an emblem in the command zone (2026-11-19): only Remove emblem, which takes it out of the game
{
  const base = makeGame({ cards: [{ i: '00000000-0000-4000-8000-000000000002', n: 'Forest', qty: 10, section: 'main' }] }, () => ({ t: 'Basic Land', m: '', k: [] }), { random: seededRandom(1) });
  const made = createEmblem(base, { n: 'Elspeth Emblem', tt: 'Emblem - Elspeth', i: '00000000-0000-4000-8000-000000000900' });
  const emblem = made.game.zones.command[0];
  same('an emblem in the command zone has one line, Remove emblem, even with every option on', menuItems(emblem, 'command', { details: true, stack: true, counters: true, live: true }).map((i) => i.id), ['emblem-remove']);
  same('Remove emblem takes it out of the command zone, with a message', [menuAction('emblem-remove', emblem).run(made.game).zones.command.length, menuAction('emblem-remove', emblem).message], [0, 'Removed Elspeth Emblem.']);
  const twice = createEmblem(made.game, { n: 'Elspeth Emblem', tt: 'Emblem - Elspeth', i: '00000000-0000-4000-8000-000000000900' });
  const counted = twice.game.zones.command[0];
  same('with two of an emblem the menu has Remove one and Remove all', menuItems(counted, 'command').map((i) => [i.id, i.label]), [['emblem-remove', 'Remove one'], ['emblem-remove-all', 'Remove all']]);
  same('Remove one leaves one, Remove all none, each with its message', [menuAction('emblem-remove', counted).run(twice.game).zones.command[0].ec, menuAction('emblem-remove', counted).message, menuAction('emblem-remove-all', counted).run(twice.game).zones.command.length, menuAction('emblem-remove-all', counted).message], [undefined, 'Removed one Elspeth Emblem (1 left).', 0, 'Removed all 2 of Elspeth Emblem.']);
  same('a real card in the command zone still has its moves', menuItems({ uid: 'c9', n: 'Elspeth' }, 'command').some((i) => i.id === 'move'), true);
}
// ---- the Dungeon and Ring window from a card's menu (log entry 491) ----
same('a dungeon on the battlefield opens the window first', menuItems({ uid: 'c9', n: 'Tomb of Annihilation', t: 'Dungeon' }, 'battlefield')[0], { id: 'trackers:dungeon', label: 'Open dungeon', sec: 'open' });
same('The Ring emblem opens it at the Ring, before Remove', ids(menuItems({ uid: 'c9', n: 'The Ring', t: 'Emblem', emb: true }, 'command')), ['trackers:ring', 'emblem-remove']);
same('other cards and a face-down dungeon have no such line', [menuItems({ n: 'Sol Ring' }, 'battlefield'), menuItems({ n: 'Tomb of Annihilation', faceDown: true }, 'battlefield')].map((items) => ids(items).some((each) => each.startsWith('trackers:'))), [false, false]);
{
  const made = createToken(fresh(), { n: 'Undercity', i: id(71), tt: 'Dungeon — Undercity' });
  same('a made Undercity token is two-sided, The Initiative on its back', [cardOf(made.game, made.uid).n, cardOf(made.game, made.uid).b], ['Undercity // The Initiative', 1]);
}
console.log(`All ${checks} card menu checks passed.`);
