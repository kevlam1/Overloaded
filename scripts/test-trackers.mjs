// Tests for shared/trackers.mjs: dungeons (rooms from the rules text, the map's rows, venturing, completing), the Ring-bearer and the Ring's level, and who holds the initiative.
// The dungeon text below is Lost Mine of Phandelver's, copied from the card list's rules file (Scryfall's Oracle text, 2026-12-09).
import { DUNGEONS, parseRooms, roomRows, readTracker, isTracker, enterDungeon, enterRoom, completeDungeon, leaveDungeon, setRingBearer, nextRooms, ventureChoices, ringAbilities, ringLevel, holdersOf, mentionsTrackers, trackersWanted, withTrackerTokens, isInitiativeToken, initiativeTokens, trackerShortcut } from '../shared/trackers.mjs';
import { createToken, turnOver, makeGame, seededRandom, moveCard } from '../shared/zones.mjs';
import { packCard, unpackCard } from '../shared/game-sync.mjs';

let checks = 0;
const same = (label, actual, expected) => {
  checks++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) { console.log(`FAILED CHECK: ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); process.exit(1); }
};
const throws = (label, run) => { checks++; try { run(); } catch { return; } console.log(`FAILED CHECK: ${label}: expected an error`); process.exit(1); };

const LOST_MINE = 'Cave Entrance — Scry 1. (Leads to: Goblin Lair, Mine Tunnels)\nGoblin Lair — Create a 1/1 red Goblin creature token. (Leads to: Storeroom, Dark Pool)\nMine Tunnels — Create a Treasure token. (Leads to: Dark Pool, Fungi Cavern)\nStoreroom — Put a +1/+1 counter on target creature. (Leads to: Temple of Dumathoin)\nDark Pool — Each opponent loses 1 life and you gain 1 life. (Leads to: Temple of Dumathoin)\nFungi Cavern — Target creature gets -4/-0 until your next turn. (Leads to: Temple of Dumathoin)\nTemple of Dumathoin — Draw a card.';
const mine = parseRooms(LOST_MINE);
same('the rooms of a dungeon, with where each leads', mine.rooms.map((room) => [room.name, room.next]), [['Cave Entrance', [1, 2]], ['Goblin Lair', [3, 4]], ['Mine Tunnels', [4, 5]], ['Storeroom', [6]], ['Dark Pool', [6]], ['Fungi Cavern', [6]], ['Temple of Dumathoin', []]]);
same('a room keeps its effect without the "Leads to"', mine.rooms[0].text, 'Scry 1.');
same('the map has four rows', roomRows(mine), [[0], [1, 2], [3, 4, 5], [6]]);
same('a line that is not a room is left out (Undercity\'s first line)', parseRooms('You can\'t enter this dungeon unless you "venture into Undercity."\nSecret Entrance — Search. (Leads to: Forge)\nForge — Put.').rooms.map((room) => room.name), ['Secret Entrance', 'Forge']);
const open = parseRooms('Crash Landing — Search.\nGoblin Camp — Create a Treasure token.\nEmerald Grove — Create a Knight.');
same('a dungeon with no paths is not mapped, has no rows, and any later room but the one I am in can be next', [open.mapped, roomRows(open), nextRooms(1, open)], [false, null, [2]]);

// venturing
const fresh = { life: 20 };
same('in no dungeon, venture offers every dungeon but Undercity', ventureChoices(fresh), { enter: DUNGEONS.filter((d) => d.key !== 'under').map((d) => d.key) });
same('...and venture into Undercity only Undercity', ventureChoices(fresh, null, { undercity: true }), { enter: ['under'] });
const entered = enterDungeon(fresh, 'lmp');
same('entering puts me in its first room', readTracker(entered.tr), { dungeon: 'lmp', room: 0, completed: 0, bearer: null });
throws('entering a second dungeon is refused', () => enterDungeon(entered, 'mad'));
same('then venture offers the rooms the entrance leads to', ventureChoices(entered, mine), { rooms: [1, 2] });
throws('a room that is not next is refused', () => enterRoom(entered, 4, mine));
const deeper = enterRoom(enterRoom(entered, 2, mine), 5, mine);
same('two rooms on, I am in Fungi Cavern', readTracker(deeper.tr).room, 5);
const done = enterRoom(deeper, 6, mine);
same('entering the last room completes the dungeon: out of it, one completed', readTracker(done.tr), { dungeon: null, room: null, completed: 1, bearer: null });
same('completing by hand counts one more', readTracker(completeDungeon(enterDungeon(done, 'tomb')).tr).completed, 2);
same('leaving puts me out without completing it, and an empty tr is taken away', leaveDungeon(entered), { life: 20 });

// the Ring
same('a Ring-bearer is kept, and can be taken away', [readTracker(setRingBearer(fresh, 'c12').tr).bearer, setRingBearer(setRingBearer(fresh, 'c12'), null)], ['c12', { life: 20 }]);
throws('a Ring-bearer must be a card', () => setRingBearer(fresh, 'Bob'));
{ // (log entry 501, rule 701.54a) a Ring-bearer that leaves the battlefield stops being it, and is not it again when it comes back; a move on the battlefield keeps it
  const bear = createToken(makeGame({ cards: [], commander: [] }, () => null, { random: seededRandom(1) }), { n: 'Bear', tt: 'Creature — Bear', i: '00000000-0000-4000-8000-000000000072' });
  const uid = bear.game.zones.battlefield[0].uid;
  const made = makeGame({ cards: [{ i: '00000000-0000-4000-8000-000000000073', n: 'Grizzly Bears', qty: 1, section: 'main' }] }, () => null, { random: seededRandom(2), handSize: 1 });
  const card = made.zones.hand[0].uid;
  const held = setRingBearer(moveCard(made, card, 'battlefield'), card);
  same('a creature card that leaves the battlefield is no longer the Ring-bearer, and coming back does not make it one', [readTracker(moveCard(held, card, 'graveyard').tr).bearer, readTracker(moveCard(moveCard(held, card, 'hand'), card, 'battlefield').tr).bearer], [null, null]);
  same('a token Ring-bearer that leaves stops being it too', readTracker(moveCard(setRingBearer(bear.game, uid), uid, 'exile').tr).bearer, null);
  same('moving it to another spot on the battlefield keeps it', readTracker(moveCard(held, card, 'battlefield', { cell: { col: 30, row: 10 } }).tr).bearer, card);
  same('another card leaving does not touch it', readTracker(moveCard(setRingBearer(moveCard(made, card, 'battlefield'), 'c99'), card, 'graveyard').tr).bearer, 'c99');
}
same('the Ring\'s abilities are its lines, four at most', ringAbilities('A.\nB.\n\nC.\nD.\nE.'), ['A.', 'B.', 'C.', 'D.']);
same('the level is the times tempted, up to 4', [0, 1, 3, 4, 9, -1].map(ringLevel), [0, 1, 3, 4, 4, 0]);

// stored data
same('a stored tr is checked', [isTracker({ dg: 'lmp:3', dgc: 2, rb: 'c1' }), isTracker({ dg: 'nope:3' }), isTracker({ dg: 'lmp:0' }), isTracker({ dgc: 0 }), isTracker({ rb: 'x' }), isTracker({ other: 1 }), isTracker({}), isTracker(null)], [true, false, false, false, false, false, false, false]);
same('who holds a mark', holdersOf({ a: { initiative: 1 }, b: {}, c: { initiative: 1, ring: 2 }, d: null }, 'initiative'), ['a', 'c']);

// when the Dungeon and Ring button shows (log entry 487)
same('rules text that uses the window', ['Venture into the dungeon.', 'You take the initiative.', 'The Ring tempts you.', 'Your Ring-bearer is legendary.', 'Draw a card.', 'Sol Ring'].map(mentionsTrackers), [true, true, true, true, false, false]);
const marked = (card) => (card.n === 'Dungeon Map' ? { tk: 1 } : null);
same('not for a deck of bears', trackersWanted({ cards: [{ n: 'Grizzly Bears' }], info: marked }), false);
same('for a marked card, or a dungeon or The Ring by name', [trackersWanted({ cards: [{ n: 'Dungeon Map' }], info: marked }), trackersWanted({ cards: [{ n: 'Undercity' }] }), trackersWanted({ cards: [{ n: 'The Ring' }] })], [true, true, true]);
same('for a player who has started', [{ tr: { dg: 'lmp:1' } }, { tr: { dgc: 1 } }, { pc: { ring: 1 } }, { pc: { initiative: 1 } }, { pc: { poison: 2 } }].map((player) => trackersWanted({ players: [player] })), [true, true, true, true, false]);

// the tracker tokens (log entry 491)
const tokenData = { tokens: [{ index: 0, name: 'Undercity', type: 'Dungeon — Undercity', pt: '', colors: '', text: '', emblem: false, printings: [{ id: 'u1', set: 'tclb', number: '20', year: '2022' }] }, { index: 1, name: 'The Ring', type: 'Emblem', pt: '', colors: '', text: '', emblem: false, printings: [{ id: 'r1', set: 'tltr', number: '38', year: '2023' }] }], links: new Map() };
const listCards = DUNGEONS.filter((dungeon) => !dungeon.initiative).map((dungeon, at) => ({ n: dungeon.name, t: 'Dungeon', i: `d${at}` }));
const withExtra = withTrackerTokens(tokenData, listCards);
same('The Ring (a token typed Emblem in the file) is made as the emblem, and listed under Create emblem too', [withExtra.tokens[1].asEmblem, withExtra.tokens[2].name, withExtra.tokens[2].emblem], [true, 'The Ring', true]);
same('Create token gains the four dungeons and The Initiative', withExtra.tokens.slice(3).map((token) => [token.name, token.type, token.emblem, Boolean(token.back)]), [['Lost Mine of Phandelver', 'Dungeon', false, false], ['Dungeon of the Mad Mage', 'Dungeon', false, false], ['Tomb of Annihilation', 'Dungeon', false, false], ["Baldur's Gate Wilderness", 'Dungeon', false, false], ['The Initiative', 'Card', false, true]]);
same('The Initiative is made as Undercity, with its picture', [withExtra.tokens[7].madeType, withExtra.tokens[7].printings[0].id], ['Dungeon — Undercity', 'u1']);
same('adding twice adds nothing more', withTrackerTokens(withExtra, listCards).tokens.length, withExtra.tokens.length);
const undercityToken = { tok: true, n: 'Undercity // The Initiative', uid: 'c5' };
same('the Initiative token is the Undercity token turned over', [isInitiativeToken(undercityToken), isInitiativeToken({ ...undercityToken, turned: true }), isInitiativeToken({ ...undercityToken, turned: true, faceDown: true })], [false, true, false]);
same('who has it: the first in seat order', initiativeTokens({ a: [{ ...undercityToken, turned: true }], b: [{ ...undercityToken, uid: 'c9', turned: true }] }), [{ owner: 'a', uid: 'c5' }, { owner: 'b', uid: 'c9' }]);
same('the window opens from a dungeon, the Undercity token or The Ring', [trackerShortcut({ n: 'Tomb of Annihilation' }), trackerShortcut(undercityToken), trackerShortcut({ n: 'The Ring', emb: true }), trackerShortcut({ n: 'The Ring', tok: true, t: 'Emblem' }), trackerShortcut({ n: 'The Ring' }), trackerShortcut({ n: 'Sol Ring' })], ['dungeon', 'dungeon', 'ring', 'ring', null, null]);
same('the Undercity token counts for the button', trackersWanted({ cards: [undercityToken] }), true);
{
  const made = createToken(makeGame({ cards: [], commander: [] }, () => null, { random: seededRandom(1) }), { n: 'Undercity', tt: 'Dungeon — Undercity', i: '00000000-0000-4000-8000-000000000071' });
  const initiative = turnOver(made.game, made.uid).zones.battlefield[0];
  const back = unpackCard(packCard(initiative), () => null);
  same('made, turned and read back by another page: still The Initiative', [initiative.b, isInitiativeToken(initiative), back.n, back.b, back.turned, isInitiativeToken(back)], [1, true, 'Undercity // The Initiative', 1, true, true]);
}

console.log(`All ${checks} tracker checks passed.`);
