// The solo table: your saved deck, dealt to a table you play alone (goldfishing). The thinking is in shared/zones.mjs (zones
// and moves, tested in Node); this file reads the buttons and draws the result. Pictures come from Scryfall's picture server
// (shared/card-image.mjs) and are only requested when a card is on the page. Card names go into the page as text, never as
// markup. Nothing here is saved: a refresh deals a new game.
import { mountSnapSetting, snapToCards } from '../../src/snap-setting.js';
import { pickClick, isMacPlatform as isMacForPick } from '../../../shared/platform-keys.mjs';
import '../../src/tooltip.js'; // (styled hover tips in place of the browser's own)
import { mountLookSettings } from '../../src/look-settings.js';
import { commanderBurst, sortHop, mountEffectSettings, turnSweep, stepSweep, cardPlace, cardExitsShown, MAX_EXITS } from '../../src/vfx.js';
import { stepSeen } from '../../../shared/turn-handoff.mjs';
import { cardExits } from '../../../shared/card-exits.mjs';
import { commanderArrivals } from '../../../shared/effects.mjs';
import { askConfirm } from '../../src/confirm-box.js';
import { makeSafeStore } from '../../src/safe-store.js';
import { play, mountSoundSettings, playMoveSounds } from '../../src/sound.js';
import { zoneSounds, stackSounds } from '../../../shared/table-sounds.mjs';
import { placesOf, glideFrom } from '../../src/gather-glide.js';
import { mountPileStyle } from '../../src/pile-style.js';
import { mountPtSetting } from '../../src/pt-setting.js';
import { mountAttachSetting, attachSide } from '../../src/attach-setting.js';
import { mountManaPool } from '../../src/mana-pool.js';
import { mountTapMana, mountLandManaSetting } from '../../src/tap-mana.js';
import { mountCastGlow, mountCastGlowSetting } from '../../src/cast-glow.js';
import { restHiddenIn, mountHandRestSetting } from '../../src/hand-rest.js';
import { mountHandSizeSetting } from '../../src/hand-size.js';
import { mountPileViewer } from '../../src/pile-viewer.js';
import { mountStackWindow } from '../../src/stack-window.js';
import { mountHistoryBar } from '../../src/history-bar.js';
import { drawPause } from '../../../shared/draw-pace.mjs';
import { mountSettingsMenu } from '../../src/settings-menu.js';
import { keybinds } from '../../src/keybinds.js';
import { makeKeyHints, mountKeyHintsSetting } from '../../src/key-hints.js';
import { mountKeybindSettings } from '../../src/keybind-settings.js';
import { mountRailSlim } from '../../src/rail-slim.js';
import { createHandSort } from '../../src/hand-sort-ui.js';
import { sortHand, anySortOn, applyPins } from '../../../shared/hand-sort.mjs';
import { mountPileStack } from '../../src/pile-stack.js';
import { mountCommandZone } from '../../src/command-zone.js';
import { taxAction, autoTax } from '../../../shared/commander-zone.mjs';
import { pileMenuItems, pileAction } from '../../../shared/pile-menu.mjs';
import { revealMenuItems, commanderColors } from '../../../shared/library-reveal.mjs';
import { runLibraryLine } from '../../src/library-reveal-ui.js';
import { handMenuItems, handAction, moveAllGroupId } from '../../../shared/hand-menu.mjs';
import { takeMulligan, readMulligan, MULLIGAN_KEY, MULLIGANS, keepHand } from '../../../shared/mulligans.mjs';
import { mainDeckCount, readSavedDeck } from '../../../shared/deck-preview.mjs';
import { mountOpeningHand } from '../../src/opening-hand.js';
import { handGroupItems, groupAction, needsOrder } from '../../../shared/group-menu.mjs';
import { openOrderWindow } from '../../src/order-window.js';
import { mountViewerReorder } from '../../src/viewer-reorder.js';
import { mountAutoTaxSetting, autoTaxOn } from '../../src/auto-tax-setting.js';
import { openCardDetails } from '../../src/card-details.js';
import { askText, askTag } from '../../src/text-box.js';
import { openNoteEditor } from '../../src/note-editor.js';
import { slugOf, counterLabel } from '../../../shared/counter-catalog.mjs';
import { makeRulesLoader } from '../../src/card-rules.js';
import { makeRulingsLoader } from '../../src/card-rulings.js';
import { applyScry, topCards } from '../../../shared/scry.mjs';
import { openScryWindow } from '../../src/scry-window.js';
import { mountAltModeSetting, mountCardHover, bigPictureShown } from '../../src/card-hover.js';
import { mountMarksPop, mountMarksPopSetting } from '../../src/marks-pop.js';
import { mountStackFloat, mountStackFloatSetting } from '../../src/stack-float.js';
import { cardNotes } from '../../../shared/card-notes.mjs';
import { mountBoardDrag } from '../../src/board-drag.js';
import { mountHand } from '../../src/hand-view.js';
import { stepFrom, setBoardSize, anchorAtPoint, BOARD_ROWS, CARD_COLS, CARD_ROWS } from '../../../shared/board-grid.mjs';
import { openCounterPicker } from '../../src/counter-picker.js';
import { wholePiles } from '../../../shared/stacks.mjs';
import { createDealer, SHUFFLE_PAUSE_MS } from '../../../shared/deal-sequence.mjs';
import { loadCardList } from '../../src/card-list.js';
import { LIBRARY_KEY, LEGACY_KEY, SOLO_PRECON_KEY, readLibrary, selectedEntry } from '../../../shared/deck-library.mjs';
import { makeLookup } from '../../../shared/card-lookup.mjs';
import { cardBackUrl } from '../../../shared/card-image.mjs';
import { makeCardNodes, setDamageTurn } from '../../src/card-nodes.js';
import { withDamage, damageOn } from '../../../shared/damage.mjs';
import { mountMarksPanel } from '../../src/marks-panel.js';
import { openCardMenu, closeCardMenu, menuKey } from '../../src/card-menu.js';
import { loadTokens } from '../../src/token-data.js';
import { isDayNightToken, dayNightTokens } from '../../../shared/day-night.mjs';
import { monarchMarkChange } from '../../../shared/monarch.mjs';
import { dayNightWatcher } from '../../src/day-night.js';
import { openTokenPicker } from '../../src/token-picker.js';
import { mountCounterChips } from '../../src/counter-chips.js';
import { mountLifeControl } from '../../src/life-control.js';
import { mountFloatingBar } from '../../src/floating-bar.js';
import { openDiceWindow, showRoll, announce } from '../../src/dice.js';
import { rollText, newRolls } from '../../../shared/dice.mjs';
import { attachKind, attachCard, attachmentsOf, carryAttachments } from '../../../shared/attach.mjs';
import { mountAttachUi } from '../../src/attach-ui.js';
import { flyAway, flyDraw, shuffleAnimation, gatherIntoPile, reducedMotion } from '../../src/card-fly.js';
import { menuItems, menuAction, turnLabel, turnMessage, playBackLabel, PLAY_BACK_ZONES, noUntapLabel, sickLabel, untapMessage } from '../../../shared/card-menu.mjs';
import { marksSentence, markClick, printedOf, statsOf } from '../../../shared/marks.mjs';
import { chipEntries, counterPanelRows, stepAction } from '../../../shared/player-counters.mjs';
import { createCounterPanel } from '../../src/counter-panel.js';
import { createTrackerWindow } from '../../src/trackers.js';
import { enterDungeon, enterRoom, completeDungeon, leaveDungeon, setRingBearer, dungeonOf, readTracker, trackersWanted, withTrackerTokens, initiativeTokens } from '../../../shared/trackers.mjs';
import { showLife, lifeMenuItems, lifeChanges, lifeWords, forgetLifeShown } from '../../../shared/life-moves.mjs';
import { changePlayerCounter, NOTEPAD_ID, noteLook, createNotepad, editNotepad, MAX_NOTEPAD_TEXT, gatherCards, mayEnterCommand, NOT_A_COMMANDER, NOT_A_COMMANDER_TOAST, rotateCard, reorderZone, canDelete, deleteCard, setNote, addCard, createToken, createEmblem, changeCounter, setFaceDown, makeGame, draw, moveCard, shuffleLibrary, setTapped, turnOver, untapAll, heldTapped, adjustLife, nextTurn, boardCells, placeCard, placeStack, placeGroup, zoneCounts, reorderHand, effectOnCards } from '../../../shared/zones.mjs';
import { createToolDocks } from '../../src/tool-dock.js';
import { emptyUndo, remember, canUndo, takeBack, undoWords } from '../../../shared/undo.mjs';
import { nextStep, PHASES, LAST_PHASE } from '../../../shared/phase.mjs';
import { mountPhaseStrip } from '../../src/phase-strip.js';
import { mountTurnPiece } from '../../src/turn-piece.js';
import { showHelpOnce, mountHelpSettings } from '../../src/view-help.js';
import { openCardAdder } from '../../src/card-adder.js';

const $ = (id) => document.getElementById(id);
const store = makeSafeStore();

let deck = null;
let lookup = null;
let listCards = null;
let game = null;
let selected = null; // the uid of the selected card
let deckEnd = null; // the first uid that is not a card of the deck (the game's nextUid right after makeGame): only cards from there on, tokens and emblems can be deleted
let multiZone = null; // the zone the picked cards are in ('battlefield' for a rectangle, 'hand' for Shift and a click): a group is picked in ONE zone and is let go when a card leaves it, so cards moved together are not left looking picked
const multi = new Set(); // the uids of the cards picked up by dragging a rectangle over the battlefield (E, Q and F then act on all of them)
// (The card preview at the right of the screen was taken out of the solo table on 2026-11-14 and will come back for the table page: the card is read from the picture on hover, with Alt.)
let modifyOpen = false; // the counters and power/toughness panel is shown (from Modify, in the card menu or the selected-card buttons)
let viewing = null; // the pile being looked at: 'library', 'graveyard', 'exile' or 'sideboard'
let viewTop = null; // when only the top few cards of the library are being looked at: how many
let viewBottom = false; // the cards shown are the bottom few of the library, not the top
let viewReveal = false; // the cards in the viewer are revealed (Reveal top X): the window says so
const rulingsLoader = makeRulingsLoader(); // (the rulings of a card, the same way: one small file, fetched when its details are opened)
const rulesLoader = makeRulesLoader(); // the rules of a card come from the site's own files, one small file per group of cards, fetched when a card's details are opened
const peeking = new Set(); // uids of two-sided cards in the hand that are shown on their back face (only a look, for you: not saved, nothing changes in the game)
let topRevealed = false; // "Play with top revealed": the top card of the library is shown face up on its pile (not saved; a new game turns it off)

const ZONE_WORDS = { library: 'your library', hand: 'your hand', battlefield: 'the battlefield', graveyard: 'your graveyard', exile: 'exile', command: 'the command zone', sideboard: 'your sideboard' };
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

// The news line (hidden during a game) and, once the history bar exists, its Messages tab (Kevin, 2026-11-21)
let noteMessage = null;
function say(message, isError = false) {
  $('status').textContent = message;
  $('status').classList.toggle('error', isError);
  noteMessage?.(message, { error: isError });
}

function make(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}

// ---- cards on the page ----
// The buttons and pictures are in src/card-nodes.js (the live table draws cards the same way).
// What a player has on them (src/counter-chips.js, shared/player-counters.mjs): chips next to the life total, and a right-click on the life area adds or removes any of them. Commander damage needs opponents, so it is on the live table only.
// Both open ONE panel of buttons that work like the mana tracker's, and the chips themselves can be clicked the same way (2026-12-04 feedback; src/counter-panel.js).
const stepCounter = (id, delta) => { if (!game) return; const action = stepAction(id, delta, game); if (action) apply(() => action.run(game), action.message); };
const lifeChips = mountCounterChips($('life-chips'), { onStep: stepCounter, onOpen: () => trackerWindow.open() });
const counterPanel = createCounterPanel({
  anchor: $('life-counters'),
  groups: () => (game ? counterPanelRows(game, { flags: true }) : []),
  onStep: stepCounter,
});
// The Dungeon and Ring window (src/trackers.js, shared/trackers.mjs; Kevin, 2026-12-09, log entry 485): my dungeon and Ring-bearer are game.tr; the initiative and the Ring's
// level are my player counters. The same window as the table page's, with no one else.
const creatureOf = (card) => { if (card.faceDown) return false; const type = lookup?.(card)?.t; return typeof type === 'string' ? type.includes('Creature') : card.tok === true; };
const numberedNames = (cards) => { const seen = new Map(); return cards.map((card) => { const n = (seen.get(card.n) ?? 0) + 1; seen.set(card.n, n); return { uid: card.uid, name: n > 1 ? `${card.n} (${n})` : card.n }; }); };
// (log entry 501) Make Ring-bearer from a creature's menu: the Ring tempts you and that creature is your Ring-bearer, in one step (one Undo), as rule 701.54a has it.
// Offered on my own creatures on the battlefield, once the game uses the Ring (the Dungeon and Ring button shows).
const ringOption = (found) => (found.zone === 'battlefield' && trackersShown && creatureOf(found.card) ? { bearer: readTracker(game?.tr).bearer === found.card.uid } : null);
function makeRingBearer(uid) {
  const card = game?.zones.battlefield.find((each) => each.uid === uid);
  if (!card) return;
  const tempt = stepAction('counter:ring', 1, game);
  apply(() => setRingBearer(tempt ? tempt.run(game) : game, uid), `The Ring tempts you. Ring-bearer: ${card.n}.`);
}
function trackerAct(kind, value) {
  if (!game) return;
  const now = readTracker(game.tr);
  const name = dungeonOf(kind === 'enter' ? value : now.dungeon)?.name ?? 'the dungeon';
  if (kind === 'enter') apply(() => enterDungeon(game, value), `Ventured into ${name}.`);
  else if (kind === 'room') {
    const room = value.layout.rooms[value.room];
    const last = value.layout.mapped && room?.next.length === 0;
    apply(() => enterRoom(game, value.room, value.layout), last ? `${room.name}. Completed ${name}.` : `Entered ${room?.name ?? 'a room'}.`);
  } else if (kind === 'complete') apply(() => completeDungeon(game), `Completed ${name}.`);
  else if (kind === 'leave') apply(() => leaveDungeon(game), `Left ${name}.`);
  else if (kind === 'tempt') stepCounter('counter:ring', 1);
  else if (kind === 'bearer') { const card = game.zones.battlefield.find((each) => each.uid === value); apply(() => setRingBearer(game, value), card ? `Ring-bearer: ${card.n}.` : 'No Ring-bearer.'); }
  else if (kind === 'initiative' && !(Number(game.pc?.initiative) > 0)) stepCounter('counter:initiative', 1);
}
// The Dungeon and Ring button shows once this game can use it (shared/trackers.mjs trackersWanted, log entry 487), then stays for the visit.
let trackersShown = false;
function showTrackerButton() {
  if (trackersShown || !game) return;
  if (!trackersWanted({ cards: Object.values(game.zones).flat(), info: (card) => lookup?.(card) ?? null, players: [game] })) return;
  trackersShown = true;
  $('trackers-button').hidden = false;
}
const trackerWindow = createTrackerWindow({
  anchor: $('trackers-button'),
  loadRules: (name) => rulesLoader.load(name),
  read: () => ({ tr: game?.tr ?? null, pc: game?.pc ?? {}, creatures: numberedNames((game?.zones.battlefield ?? []).filter(creatureOf)), others: [] }),
  act: trackerAct,
});
$('life-area').addEventListener('contextmenu', (event) => {
  if (!game || event.target.closest('#life-counters, .counter-chip')) return;
  event.preventDefault();
  const box = event.currentTarget.getBoundingClientRect();
  const fromKeyboard = event.clientX === 0 && event.clientY === 0;
  counterPanel.openAt(fromKeyboard ? box.left + box.width / 2 : event.clientX, fromKeyboard ? box.top + box.height / 2 : event.clientY, event.currentTarget);
});

// A copy of a card (a token whose picture is a real card of the list) shows a COPY mark (Kevin, 2026-12-02).
const isCopyCard = (card) => card?.tok === true && Boolean(lookup?.({ i: card.i, n: card.n }));
const cardNodeOptions = { onSelect: (uid, event) => { if (!marqueeEnded) select(uid, event); }, isSelected: (uid) => uid === selected || multi.has(uid), onMark: (uid, hit) => markOnCard(uid, hit), onMenu: (uid, where) => openMenuFor(uid, where), onBadge: (uid, kind) => clearBadge(uid, kind), printedStats: (card) => printedOf(card, lookup), isCopy: (card) => isCopyCard(card), isBearer: (card) => card.uid === readTracker(game?.tr).bearer };
const cardNodes = makeCardNodes(cardNodeOptions);
const handViewNodes = makeCardNodes(cardNodeOptions); // (the cards of the hand as the pile window shows them, "View hand": copies, so the hand keeps its own, Kevin 2026-11-28)
const place = cardNodes.place;
// The piles as stacks of cards (src/pile-stack.js) and the command zone with its two outlined slots and the commander tax (src/command-zone.js).
const stacks = Object.fromEntries([['library', 'Library'], ['graveyard', 'Graveyard'], ['exile', 'Exile']].map(([zone, label]) => [zone, mountPileStack($(`pile-${zone}`), { zone, label })]));
const commandSlots = new Map(); // uid -> 1 or 2: the slot of the command zone a commander was dragged into (not saved: a refresh puts them in order)
const commandZone = mountCommandZone({ root: $('command'), place, showTax: true, keepTaxRoom: true, onTax: (uid, delta) => { if (!game) return; const action = taxAction(game, uid, delta); if (action) apply(() => action.run(game), action.message); } });

// The opening-hand screen (src/opening-hand.js, 2026-12-01): shown at every new game until the hand is kept.
const opening = mountOpeningHand({
  onDealCard: () => play('draw'), // (each card of an opening hand as it leaves the library: log entry 518)
  onShuffle: () => shuffleAnimation($('pile-library'), cardBackUrl('small'), { over: document.querySelector('.opening') }), // (inside the mulligan screen, under its buttons: log entry 519)
  identity: () => (game?.zones.command ?? []).map((card) => lookup?.(card)?.ci ?? '').join(''), // (the commanders' colors, shown on the opening screen; 2026-12-02)
  inspect: (card) => openCardDetails({ card, info: lookup?.(card) ?? null, loader: rulesLoader, rulingsLoader }), // (a right click on a card there)
  onMulligan: () => doMulligan(true),
  onKeep: (uids) => {
    const kind = readMulligan(store.get(MULLIGAN_KEY));
    try { game = keepHand(game, kind, uids); } catch (error) { say(error.message, true); return false; }
    undoState = emptyUndo();
    record(uids.length ? `Kept the hand, ${plural(uids.length, 'card', 'cards')} on the bottom.` : 'Kept the hand.');
    say(uids.length ? `Kept your hand. ${plural(uids.length, 'card', 'cards')} went to the bottom.` : 'Kept your hand.');
    render();
    return true;
  },
  source: () => $('pile-library')?.getBoundingClientRect() ?? null,
  handTarget: (uid) => { // (each card's own place in the hidden hand: its box unturned and its turn, src/opening-hand.js)
    const node = uid ? [...$('hand').children].find((child) => child.dataset.uid === uid) : null;
    if (!node || !node.offsetHeight) return $('hand-section')?.getBoundingClientRect() ?? null;
    const r = node.getBoundingClientRect();
    return { left: r.left + r.width / 2 - node.offsetWidth / 2, top: r.top + r.height / 2 - node.offsetHeight / 2, width: node.offsetWidth, height: node.offsetHeight, angle: parseFloat(node.style.getPropertyValue('--ha')) || 0 };
  },
  onClosed: () => { render(); showHelpOnce('solo'); }, // (the help waits until the hand is kept, 2026-12-01)
});
// The first game of the page glides in from above (src/match-intro.js); the whole window is your part of the table, so there is no pan.
let dealCount = 0; // (a deal waiting for the glide is dropped when another game is dealt)

// The hand is shown one card at a time with the draw sound for each (shared/deal-sequence.mjs). Only what is SHOWN is staged: the game was dealt all at once, so
// what is saved and what other players see never waits for the animation. A refresh in the middle just shows the whole hand.
const dealer = createDealer({
  onChange() {
    if (!game) return;
    const newest = dealer.dealt();
    const dealtCard = newest ? dealer.visible(game.zones.hand)[newest - 1] : null; // (found by its uid: the hand may be shown sorted)
    render();
    if (dealtCard) flyDrawn(dealtCard.uid); // the card comes out of the library and turns face up as it lands
  },
  onCard: () => play('draw'),
  reducedMotion: () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true,
});

// A card just put in the hand (a draw, a deal) flies out of the library and turns face up on the way (src/card-fly.js); the real card is hidden until it lands.
function flyDrawn(uid) {
  const node = [...$('hand').children].find((child) => child.dataset.uid === uid);
  if (node) flyDraw(node, $('pile-library'), cardBackUrl('small'));
}

function findCard(uid) {
  for (const zone of Object.keys(game.zones)) {
    const card = game.zones[zone].find((c) => c.uid === uid);
    if (card) return { card, zone };
  }
  return null;
}

// The hand as it is shown: the cards dealt so far, in the order of the sorts that are on (a view: the hand's own order is not changed, shared/hand-sort.mjs).
// A card moved by hand in a sorted hand is pinned where it was put (pins: uid to place) until the sorts are changed: it no longer follows them, the others do.
const pins = new Map();
let shownSorted = null; // the cards of the hand as they were last shown while a sort was in force (null when none was): turning the sort off keeps that order
function shownHand() {
  let cards = dealer.visible(game.zones.hand);
  for (const uid of [...peeking]) if (!game.zones.hand.some((card) => card.uid === uid)) peeking.delete(uid); // (a card that has left the hand shows its front again)
  if (peeking.size) cards = cards.map((card) => (peeking.has(card.uid) && card.b === 1 ? { ...card, turned: true } : card));
  const sorts = handSort.sorts();
  if (!anySortOn(sorts)) { shownSorted = null; return cards; }
  for (const uid of [...pins.keys()]) if (!cards.some((card) => card.uid === uid)) pins.delete(uid); // (a card that has left the hand is not pinned any more)
  const shown = applyPins(sortHand(cards, sorts, { typeOrder: handSort.typeOrder(), colorOrder: handSort.colorOrder(), landOrder: handSort.landOrder(), info: (card) => lookup?.(card) ?? null }), pins);
  shownSorted = shown.map((card) => card.uid);
  return shown;
}
// The sort has been turned off (the switch, or the last button): the hand keeps the order it was shown in, it is not put back the way it was before the sorting (Kevin, 2026-11-13).
function keepShownOrder() {
  if (!game || !shownSorted || shownSorted.length !== game.zones.hand.length) return;
  let next = game;
  shownSorted.forEach((uid, index) => { if (next.zones.hand.some((card) => card.uid === uid)) next = reorderHand(next, uid, index); });
  game = next;
  say('The hand stays in the order it was sorted in.');
}

// ---- drawing the whole table ----
function render() {
  setDamageTurn(game?.turn); // (damage marked this turn shows; shared/damage.mjs)
  if (opening.isOpen()) opening.update(game); // (the opening-hand screen follows the hand)
  if (multi.size > 0 && [...multi].some((each) => findCard(each)?.zone !== multiZone)) multi.clear(); // (a picked card has left the zone it was picked in, with the others or alone: the group is over)
  $('turn').textContent = String(game.turn);
  $('undo').disabled = !canUndo(undoState);
  phaseStrip.update({ step: phaseStep, mine: true });
  { const stepped = stepSeen(stepBandSeen, { match: soloMatch, turn: game.turn, uid: 'me', step: phaseStep }); stepBandSeen = stepped.seen; if (stepped.show) stepSweep($('my-board'), { title: PHASES[phaseStep].name, color: 'var(--gold)' }); } // (the step band, Kevin 2026-12-17: a new step of this turn)
  $('next-step').querySelector('.act-label').textContent = `${PHASES[phaseStep].name} »`; // (the step you are on; a click moves to the next: Kevin's friends, 2026-11-26)
  $('next-step').disabled = phaseStep >= LAST_PHASE;
  { const words = phaseStep < LAST_PHASE ? 'Skip to end step' : 'Next turn'; const label = $('next-turn').querySelector('.act-label'); if (label) label.textContent = words; $('next-turn').title = words; }
  showLife($('life'), game.life);
  lifeChips.update(chipEntries(game.pc, null, [], game.tr));
  if (counterPanel.isOpen()) counterPanel.update();
  if (trackerWindow.isOpen()) trackerWindow.update();
  showTrackerButton();
  place($('battlefield'), game.zones.battlefield, { battlefield: true, cells: boardCells(game), sharp: true });
  place($('hand'), shownHand());
  handView.arrange();
  commandZone.update(game, { slotOf: (uid) => commandSlots.get(uid) ?? null });
  for (const picture of $('command').querySelectorAll('.card .face img')) { // the command zone cards are larger than a battlefield card: the normal size, so they stay sharp
    if ((picture.getAttribute('src') ?? '').includes('/small/')) { picture.dataset.sharp = '1'; picture.dataset.size = 'normal'; picture.src = picture.getAttribute('src').replace('/small/', '/normal/'); }
  }
  $('hand-count').textContent = String(dealer.visible(game.zones.hand).length);
  $('hand').classList.toggle('is-empty', game.zones.hand.length === 0); // (the hint "Your hand is empty" is for a hand that really is empty, not for one that is being dealt or gathered)
  const counts = zoneCounts(game);
  for (const zone of ['library', 'graveyard', 'exile']) {
    stacks[zone].update({ count: counts[zone] + (zone === 'library' ? dealer.waiting(game.zones.hand) : 0), top: zone === 'library' ? (topRevealed ? game.zones.library[0] ?? null : null) : game.zones[zone][0] ?? null, reveal: zone === 'library' && topRevealed }); // cards not yet dealt still count as library; the top of the graveyard and exile is the newest card
  }
  $('pile-sideboard').textContent = `View sideboard (${counts.sideboard})`;
  for (const zone of ['library', 'graveyard', 'exile', 'sideboard']) $(`pile-${zone}`).setAttribute('aria-pressed', String(viewing === zone));
  renderViewer();
  renderSelected();
  noteDayNight(); // (the table's light: shared/day-night.mjs)
  noteInitiative(); // (The Initiative token on my board gives me the initiative: log entry 491)
  castGlow?.update();
}

function renderViewer() {
  if (!viewing) { viewer.hide(); return; }
  const all = game.zones[viewing];
  const cards = viewTop ? (viewBottom ? all.slice(Math.max(0, all.length - viewTop)) : all.slice(0, viewTop)) : all;
  const label = viewReveal && viewing === 'library' ? 'Revealed' : `${ZONE_WORDS[viewing][0].toUpperCase()}${ZONE_WORDS[viewing].slice(1)}`;
  for (const tab of document.querySelectorAll('#viewer .viewer-tab')) tab.setAttribute('aria-pressed', String(tab.dataset.view === viewing));
  $('viewer-tabs').hidden = !(viewing === 'graveyard' || viewing === 'exile'); // (the graveyard and exile windows switch between each other; the library is only itself)
  viewer.show({
    label,
    cards,
    depth: viewing === 'library',
    total: all.length,
    from: viewBottom ? 'bottom' : 'top',
    offset: viewBottom ? all.length - cards.length : 0,
    ends: viewing !== 'hand',
    noteText: viewing === 'library' ? 'Top card first. Right-click a card to move it.' : viewing === 'graveyard' ? 'Newest first. Right-click a card to move it.' : 'Right-click a card to move it.', // (short: Kevin, 2026-11-25)
  });
}

function renderSelected() {
  const found = selected ? findCard(selected) : null;
  if (!found) {
    selected = null;
    $('selected-line').textContent = 'Click a card to select it; right-click it for what you can do.';
    closeModify();
    return;
  }
  const { card, zone } = found;
  const marks = marksSentence(zone === 'battlefield' ? withDamage(card, game.turn) : card, printedOf(card, lookup));
  // The details of the selected card are for a screen reader (this line is not drawn); the picture on hover is how they are seen, and everything you can do with the card is in its right-click menu.
  $('selected-line').textContent = `${card.n}${card.t ? `: ${card.t}` : ''}, in ${ZONE_WORDS[zone]}${card.turned && !card.tok ? ' (turned over)' : ''}${card.tapped ? ' (tapped)' : ''}.${marks ? ` ${marks}` : ''}`;
  if (zone !== 'battlefield') modifyOpen = false; // counters and the power/toughness change belong to a card on the battlefield
  $('marks').hidden = !modifyOpen;
  if (modifyOpen) placeModify();
}

// The Modify window (counters and power/toughness change, src/marks-panel.js): a small floating panel next to the selected card, opened from "Modify..." in the card's right-click menu.
function closeModify() {
  modifyOpen = false;
  $('marks').hidden = true;
  delete $('marks').dataset.moved; // (dragged by its title: it opens next to its card again next time)
}
function placeModify() {
  const panel = $('marks');
  if (panel.dataset.moved === '1') return; // (the player dragged it by its title: it stays there until it is closed, entry 412)
  const card = document.querySelector('.card.selected');
  const box = card ? card.getBoundingClientRect() : { left: 20, right: 20, top: 80, bottom: 80 };
  panel.style.left = '0px';
  panel.style.top = '0px';
  const size = panel.getBoundingClientRect();
  const room = window.innerWidth - box.right - 8 >= size.width;
  panel.style.left = `${Math.max(8, Math.min(room ? box.right + 8 : box.left - size.width - 8, window.innerWidth - size.width - 8))}px`;
  panel.style.top = `${Math.max(8, Math.min(box.top, window.innerHeight - size.height - 8))}px`;
}

// ---- doing things ----
let droppedOnPile = false; // the next apply() is a card let go over a pile: its picture already flies in (dropOnPile), so no ghost
// Runs a move on the game; the old game is never changed, so a refused move leaves everything as it was.
// Returns whether the move was made (a refused move leaves the game as it was).
let tapMana = null; // (src/tap-mana.js, mounted with the mana box)
let castGlow = null; // (src/cast-glow.js: the hand cards my untapped mana can pay for, log entry 508)
function apply(run, message = '') {
  let made = true;
  const before = game;
  try {
    game = run();
    if (autoTaxOn()) game = autoTax(before, game); // (a commander moved out of the command zone counts a cast: a setting, on by default)
    if (game !== before) undoState = remember(undoState, before, message); // (Undo puts the game from before this move back)
    if (message) { say(message); record(message); }
  } catch (error) {
    made = false;
    say(error.message, true);
  }
  // cards that left the battlefield for the graveyard or exile: their places, read before the move is drawn (src/vfx.js cardExit; not for a card dropped on a pile, which flies in already)
  const exits = made && before && game && !droppedOnPile ? cardExits(before.zones, game.zones).slice(0, MAX_EXITS).map((exit) => ({ ...exit, place: cardPlace(document.querySelector(`#battlefield > .card[data-uid="${exit.uid}"]`)), pile: exit.to === 'gone' ? null : $(`pile-${exit.to}`) })) : [];
  droppedOnPile = false;
  render();
  if (made) tapMana?.seen(before, game); // (a land I tapped adds its mana; one I untapped takes it back)
  if (made && before) celebrate(before, game);
  if (made && before && game) playMoveSounds(zoneSounds(before, game)); // (the tutorial's sounds, Kevin 2026-12-17: a land played, a creature dying, life down or up; shared/table-sounds.mjs)
  cardExitsShown(exits);
  return made;
}
// A commander came from the command zone onto the battlefield: its effect and sound (src/vfx.js), once the card is drawn in its place.
function celebrate(before, after) {
  for (const uid of commanderArrivals(before.zones, after.zones)) {
    const card = after.zones.battlefield.find((each) => each.uid === uid);
    commanderBurst(document.querySelector(`#battlefield > .card[data-uid="${uid}"]`), { name: card?.n ?? '' });
  }
}
const hopHand = () => sortHop([...document.querySelectorAll('#hand > .card')]); // (the hand was sorted: the cards hop one after another)

// Shift and a click on a card of the hand adds it to the picked cards or takes it out again (Kevin, 2026-11-15); a right-click on a picked card then acts on all of them (openGroupMenu). A click without Shift on a card of
// the hand picks just that card. The picked cards of the battlefield (a rectangle) and of the hand are never mixed.
const inHand = (uid) => game.zones.hand.some((card) => card.uid === uid);
const MAC_PICK = isMacForPick(globalThis.navigator);
function select(uid, event = null) {
  // Shift and a click in the hand, or Ctrl and a click (Command on a Mac) on a card of the hand or the battlefield (List 9, log entry 417), adds it to the picked cards or takes it out
  const zoneOf = (each) => { const at = findCard(each)?.zone; return at === 'hand' || at === 'battlefield' ? at : null; };
  const zone = zoneOf(uid);
  if (zone && ((event?.shiftKey && zone === 'hand') || pickClick(event, MAC_PICK))) {
    if ([...multi].some((each) => zoneOf(each) !== zone)) multi.clear();
    multiZone = zone;
    if (multi.size === 0 && selected && selected !== uid && zoneOf(selected) === zone) multi.add(selected);
    if (multi.has(uid)) multi.delete(uid); else multi.add(uid);
    if (multi.size <= 1) { selected = multi.size === 1 ? [...multi][0] : null; multi.clear(); say(''); } else { selected = multi.has(uid) ? uid : [...multi].at(-1); say(`${multi.size} cards picked. Right-click one for all of them.`); }
    modifyOpen = false;
    render();
    return;
  }
  if (uid !== selected) modifyOpen = false;
  if (!multi.has(uid) || inHand(uid)) multi.clear(); // (a click on a card that is not in the group leaves the group; a plain click on a card of the hand picks just that one)
  selected = uid;
  render();
}

// Where a token or copy made from a right-click menu goes (2026-12-04 feedback): at the point the menu was opened, a copy one card higher so it does not hide the card
// it copies. null: the usual place.
let menuPoint = null;
function menuCell(above) {
  const point = menuPoint;
  if (!point) return null;
  const rect = $('battlefield').getBoundingClientRect();
  return (above ? anchorAtPoint(rect, point.x, point.y - (rect.height * CARD_ROWS) / BOARD_ROWS) : null) ?? anchorAtPoint(rect, point.x, point.y);
}
// The right-click menu of one of your cards (src/card-menu.js, shared/card-menu.mjs). It selects the card too, so the buttons above show it.
function openMenuFor(uid, where) {
  const found = findCard(uid);
  if (!found) return;
  if (found.zone === 'hand' && multi.size > 1 && multi.has(uid)) { openGroupMenu(where); return; } // (several cards of the hand picked: the menu is for all of them)
  select(uid);
  menuPoint = Number.isFinite(where?.x) && Number.isFinite(where?.y) ? { x: where.x, y: where.y } : null;
  openCardMenu({ title: found.card.n, items: menuItems(found.card, found.zone, { ring: ringOption(found), damage: damageOption(found), deletable: canDelete(found.card, deckEnd), peek: true, details: true, counters: true, stack: true }), x: where.x, y: where.y, returnFocus: where.element, onPick: (id, amount) => pickFromMenu(uid, id, amount) });
}

// "Mark damage..." in a card's menu (shared/damage.mjs): a card on the battlefield with a printed power and toughness.
function damageOption(found) {
  if (found.zone !== 'battlefield' || !(game?.turn >= 1) || !statsOf(found.card, printedOf(found.card, lookup))) return null;
  return { marked: damageOn(found.card, game.turn) };
}

// The menu of the picked cards of the hand: Play, Discard, Exile, Top and Bottom of library (each asks for the order first) and Move to. The cards go in the order they have in the hand.
function openGroupMenu(where) {
  const picked = game.zones.hand.filter((card) => multi.has(card.uid));
  if (picked.length < 2) return;
  const uids = picked.map((card) => card.uid);
  openCardMenu({ title: `${picked.length} cards`, items: handGroupItems(), x: where.x, y: where.y, returnFocus: where.element, onPick: (id) => pickFromGroupMenu(id, uids) });
}
function pickFromGroupMenu(id, uids) {
  const run = (order = null) => {
    try {
      const action = groupAction(id, uids, { order });
      if (!action) return;
      if (id === 'group:top' || id === 'group:bottom') play('shuffle');
      multi.clear(); selected = null;
      apply(() => action.run(game), action.message);
    } catch (error) { say(error.message, true); }
  };
  if (!needsOrder(id)) { run(); return; }
  const cards = uids.map((uid) => game.zones.hand.find((card) => card.uid === uid)).filter(Boolean);
  const top = id === 'group:top';
  openOrderWindow({
    title: top ? 'Put on top of your library' : 'Put on the bottom of your library',
    note: top ? 'The left card ends up as the top card. Drag a card to move it, or use its arrows.' : 'The right card ends up as the very bottom card. Drag a card to move it, or use its arrows.',
    cards,
    places: (index, count) => (top ? (index === 0 ? 'Top' : `#${index + 1}`) : (index === count - 1 ? 'Bottom' : `#${index + 1}`)),
    onDone: (order) => run(order),
  });
}

function pickFromMenu(uid, id, amount) {
  const found = findCard(uid);
  if (!found) return;
  if (id === 'ring-bearer') { makeRingBearer(uid); return; }
  if (id.startsWith('trackers:')) { trackerWindow.open(document.querySelector(`.card[data-uid="${uid}"]`) ?? undefined, { at: id.slice(9) }); return; } // (Open dungeon, Open the Ring: log entry 491)
  if (id === 'stack') { stackWindow.add(found.card); return; } // a copy of the card as it is now goes on top of the stack window
  if (id === 'modify') { delete $('marks').dataset.moved; modifyOpen = true; render(); $('marks-amount').focus(); return; } // opens the Modify window next to the card
  if (id === 'notepad-edit') { // (List 9, entry 411) new words for a note on the battlefield
    const element = document.querySelector(`.card[data-uid="${uid}"]`);
    // (log entry 419) the note shown big in the middle of my screen, typed on directly, with its shape and size
    openNoteEditor({ title: 'Edit note', text: found.card.n, look: noteLook(found.card), maxLength: MAX_NOTEPAD_TEXT, returnFocus: element })
      .then((got) => { if (!got || !findCard(uid)) return; apply(() => editNotepad(game, uid, got.text, got.look), 'Note changed.'); });
    return;
  }
  if (id === 'tag') { // (Kevin, 2026-11-29) a tag on a card in a graveyard or exile: why it is there
    const element = document.querySelector(`#viewer .card[data-uid="${uid}"]`) ?? document.querySelector(`.card[data-uid="${uid}"]`);
    const box = element?.getBoundingClientRect();
    askTag({ card: found.card, x: box ? box.left : 100, y: box ? box.top : 100, returnFocus: element })
      .then((text) => { if (text === null || !findCard(uid)) return; apply(() => setNote(game, uid, text), text ? `Tagged ${found.card.n}: ${text}` : `Took the tag off ${found.card.n}.`); });
    return;
  }
  if (id === 'counteradd:more') { // every counter, in a window (src/counter-picker.js); the one chosen is added like a line of the menu
    openCounterPicker({ title: `Add counter: ${found.card.n}` }).then((chosen) => { if (chosen && findCard(uid)) pickFromMenu(uid, chosen, amount); });
    return;
  }
  if (id === 'counteradd:custom') { // a counter with a name of your own: ask for the name, then add one
    const box = document.querySelector(`.card[data-uid="${uid}"]`)?.getBoundingClientRect();
    askText({ title: 'Name of the counter', x: box ? box.left : 100, y: box ? box.top : 100, hint: 'Letters, numbers, spaces and hyphens, up to 24.', returnFocus: document.querySelector(`.card[data-uid="${uid}"]`),
      check: (text) => { const key = slugOf(text); return key ? { ok: true, value: key } : { ok: false, message: 'Use 2 to 24 letters, numbers, spaces or hyphens.' }; } })
      .then((key) => { if (key === null || !findCard(uid)) return; apply(() => changeCounter(game, uid, key, 1), `Added a ${counterLabel(key)} counter to ${found.card.n}.`); });
    return;
  }
  if (id === 'details') { openCardDetails({ card: found.card, info: lookup?.(found.card) ?? null, loader: rulesLoader, rulingsLoader, returnFocus: document.activeElement instanceof HTMLElement ? document.activeElement : null }); return; } // the rules, mana value, type and the rest of the card (frontend/src/card-details.js)
  if (id === 'peek') { // a look at the other face of a two-sided card in the hand
    if (found.zone !== 'hand' || found.card.b !== 1) return;
    if (peeking.has(uid)) peeking.delete(uid); else peeking.add(uid);
    render();
    say(peeking.has(uid) ? `Showing the back of ${found.card.n} (only a look: it is still in your hand as it was).` : `Showing the front of ${found.card.n} again.`);
    return;
  }
  // (Kevin, 2026-12-02) with several cards picked, a menu line for one of them is for all of them (Move to, Tap, Flip, Rotate, Delete, the counters, the marks)
  if (multi.size > 1 && multi.has(uid) && (id === 'copy' || id === 'copy-exact') && found.zone === 'battlefield') { pasteCopies([...multi].filter((each) => findCard(each)?.zone === 'battlefield'), id); return; } // a copy of every picked card (List 9, entry 403)
  if (multi.size > 1 && multi.has(uid) && /^(move:|tap$|flip$|rotate$|delete$|counter$|counteradd:|sick$|nountap$)/.test(id) && id !== 'counteradd:custom') {
    const picked = [...multi].map((each) => findCard(each)).filter((each) => each && each.zone === found.zone);
    try {
      const made = apply(() => picked.reduce((next, each) => { const card = next.zones[each.zone].find((c) => c.uid === each.card.uid); if (!card || (id === 'delete' && !canDelete(card, deckEnd))) return next; const action = menuAction(id, card, amount, { printed: printedOf(card, lookup), deckEnd }); if (!action) return next; return action.run(next); }, game), id.startsWith('move:') ? `Moved ${picked.length} cards.` : id === 'delete' ? `Deleted the cards that can go.` : `Changed ${picked.length} cards.`);
      if (made && id === 'tap') play('tap');
      if (made && id.startsWith('move:')) multi.clear();
    } catch (error) { say(error.message, true); }
    render();
    return;
  }
  try {
    const near = /^copy/.test(id) ? menuCell(true) : null;
    menuPoint = null; // (used once)
    const action = menuAction(id, found.card, amount, { printed: printedOf(found.card, lookup), deckEnd, near, turn: game.turn });
    if (!action) return;
    const made = apply(() => action.run(game), action.message);
    if (!made && id === 'move:command' && !mayEnterCommand(game, found.card)) cardNodes.flash(uid, NOT_A_COMMANDER_TOAST); // (the reason, on the card: entry 402)
    if (made && id === 'tap') play('tap');
    if (made && action.toast) cardNodes.flash(uid, action.toast);
  } catch (error) {
    say(error.message, true);
  }
}

// A click on a badge of one of your cards on the battlefield (SICK or the lock) clears it: the one-click fix when haste, or an untap, comes from
// somewhere the card data cannot see (src/card-nodes.js).
function clearBadge(uid, kind) {
  const found = findCard(uid);
  if (!found || found.zone !== 'battlefield') return;
  const action = menuAction(kind === 'sick' ? 'sick' : 'nountap', found.card);
  if (action) apply(() => action.run(game), action.message);
}

// A click on a chip or on the change label of one of your cards on the battlefield (see src/card-nodes.js and shared/marks.mjs).
// Returns false when nothing changed (the card or the click was refused), so the card shows its floating text only for real changes.
function markOnCard(uid, hit) {
  const found = findCard(uid);
  if (!found || found.zone !== 'battlefield') return false;
  try {
    const click = markClick(hit);
    return apply(() => click.run(game, uid), click.message(found.card.n));
  } catch (error) {
    say(error.message, true);
    return false;
  }
}

// ---- day and night (Kevin, 2026-12-08; shared/day-night.mjs, src/day-night.js): the Day/Night token lights the table, and the page offers to turn my daybound cards ----
let soloMatch = 0; // (a new game starts day and night over)
const dayNight = dayNightWatcher({
  turn: (uids, words) => apply(() => uids.reduce((next, uid) => turnOver(next, uid), game), words.done),
  place: () => { placeDayNight(); },
});
function noteDayNight() {
  if (!game) return;
  const [token] = dayNightTokens({ me: game.zones.battlefield });
  dayNight.note(token ?? null, game.zones.battlefield, soloMatch);
}
// The Initiative token (log entry 491): on my board, I have the initiative (only when it arrives; taking it off does not clear the mark, as with the Monarch at the table).
let initiativeSeen;
function noteInitiative() {
  if (!game) return;
  const holder = initiativeTokens({ me: game.zones.battlefield }).length ? 'me' : null;
  const change = monarchMarkChange(initiativeSeen, holder, 'me');
  initiativeSeen = holder;
  if (change !== true || Boolean(game.pc?.initiative)) return;
  queueMicrotask(() => { if (game && !game.pc?.initiative) apply(() => changePlayerCounter(game, 'initiative', 1), 'You have the initiative.'); });
}
async function placeDayNight() {
  const data = await loadTokens();
  const row = data?.tokens.find((each) => isDayNightToken({ tok: true, n: each.name, t: each.type }));
  if (!row || !game) { say('Tokens didn\u2019t load. Check your connection.', true); return; }
  if (dayNightTokens({ me: game.zones.battlefield }).length) return;
  apply(() => createToken(game, { n: row.name, tt: row.type, i: row.printings[0].id }).game, 'It is day: placed the Day/Night token.');
}
function deal({ pause = 0 } = {}) {
  game = makeGame(deck, lookup);
  soloMatch += 1;
  deckEnd = game.nextUid;
  undoState = emptyUndo();
  phaseStep = 0;
  topRevealed = false; // a new game: the top card is face down again
  peeking.clear();
  selected = null;
  viewing = null;
  commandSlots.clear();
  cardNodes.clear();
  forgetLifeShown($('life')); // (a new game's life total is not a gain or a loss: no life effect for it)
  $('game').hidden = false;
  document.body.classList.add('playing', 'solo'); // the one-screen layout (src/style.css)
  shell(true);
  requestAnimationFrame(() => { if (fitBoard()) requestAnimationFrame(() => { if (fitBoard() && game) render(); }); }); // (the board's place and grid, once the table shows)
  $('blocked').hidden = true;
  opening.hold(); // (the hand stays hidden until it is kept: the opening screen draws it out of the library)
  render();
  historyBar.clear();
  record(`New game: ${plural(game.zones.hand.length, 'card', 'cards')} dealt.`);
  const dealt = ++dealCount;
  const glide = Promise.resolve(); // (no zoom onto the solo table: Kevin, 2026-12-02)
  glide.then(() => new Promise((done) => setTimeout(done, pause))).then(() => {
    if (dealt !== dealCount || !game) return; // (another game was dealt meanwhile)
    // the first time in this browser the help shows once the hand is kept (2026-11-26 feedback); without the opening screen (the browser checks) at once
    if (!opening.open({ name: 'Your opening hand', kind: readMulligan(store.get(MULLIGAN_KEY)), game })) { render(); showHelpOnce('solo'); }
  });
  say(`Dealt ${plural(game.zones.hand.length, 'card', 'cards')}. ${game.zones.command.length ? `Your commander is in the command zone. Life is ${game.life}.` : `Life is ${game.life}.`}`);
}

function drawOne() {
  const result = draw(game, 1);
  if (!result.short) undoState = remember(undoState, game, 'Drew a card.');
  game = result.game;
  if (!result.short) play('draw');
  say(result.short ? 'Your library is empty.' : `Drew ${game.zones.hand.find((c) => c.uid === result.drawn[0]).n}.`, result.short);
  if (!result.short) record(`Drew ${game.zones.hand.find((c) => c.uid === result.drawn[0]).n}.`);
  render();
  if (!result.short) flyDrawn(result.drawn[0]);
}

// Draw X from the library menu: one card after another, each flying out of the library like the Draw button's (a small pause between them, shorter every 5 cards after the first 10; under reduced motion they come at once).
let drawing = false;
async function drawCards(n) {
  if (n <= 1) { drawOne(); return; }
  if (drawing) return;
  drawing = true;
  try {
    let drawn = 0;
    undoState = remember(undoState, game, `Drew ${n} cards.`); // (one Undo takes all of them back)
    for (let i = 0; i < n; i++) {
      const result = draw(game, 1);
      if (result.short) break;
      game = result.game;
      drawn++;
      play('draw');
      render();
      flyDrawn(result.drawn[0]);
      if (i < n - 1 && !reducedMotion()) await new Promise((resolve) => setTimeout(resolve, drawPause(i + 1))); // (faster every 5 cards after the first 10)
    }
    if (drawn > 0) record(`Drew ${plural(drawn, 'card', 'cards')}.`);
    say(drawn === 0 ? 'Your library is empty.' : drawn < n ? `Drew ${drawn} cards: your library ran out.` : `Drew ${drawn} cards.`, drawn < n);
  } finally { drawing = false; }
}

function goNextTurn() {
  const held = heldTapped(game);
  const result = nextTurn(game);
  game = result.game;
  undoState = emptyUndo(); // (Undo never crosses a turn)
  phaseStep = 0; // (a new turn starts at Untap)
  if (!result.short) play('draw');
  const drewName = result.short ? null : game.zones.hand.find((c) => c.uid === result.drawn[0]).n;
  const untapped = held ? `everything untapped except ${held} that do not untap` : 'everything untapped';
  record(`Turn ${game.turn}${drewName ? `: drew ${drewName}` : ''}.`);
  say(`Turn ${game.turn}: ${untapped}${drewName ? ` and you drew ${drewName}` : '. Your library is empty, so nothing was drawn'}.`, result.short);
  render();
  if (!result.short) flyDrawn(result.drawn[0]);
  turnSweep($('my-board'), { mine: true, title: 'Your turn', line: `Turn ${game.turn}` }); // (the turn handoff, src/vfx.js; 2026-12-08)
}

let mulliganing = false; // the animation is running: another click waits
// fromOpening: the mulligan screen's own button (its M key presses that button: src/opening-hand.js). Anything else while that screen is up (the library's menu, M
// while the battlefield is looked at) is refused: it took a mulligan the screen didn't show, and a card went missing from it (Kevin, 2026-12-10, log entry 519).
async function doMulligan(fromOpening = false) {
  if (opening.isOpen() && !fromOpening) { say('Use the mulligan screen.', true); return; }
  if (mulliganing) return;
  handView.clearLift();
  const kind = readMulligan(store.get(MULLIGAN_KEY)); // the choice in Settings > General (shared/mulligans.mjs)
  if (opening.isOpen()) { // the opening screen moves its own cards (back into the library, then the new hand out of it)
    let result;
    try { result = takeMulligan(game, kind); } catch (error) { say(error.message, true); return; }
    game = result.game; undoState = emptyUndo();
    if (kind !== 'drawthree') play('shuffle'); // (Houston's three cards each play the draw sound as they come out: onDealCard, log entry 518)
    record(kind === 'drawthree' ? 'Houston: drew 3.' : `Mulligan ${game.mulligans}.`);
    render();
    say(result.message);
    return;
  }
  if (kind === 'drawthree') { // Houston: the hand is kept and 3 cards are drawn; the player then picks 3 for the bottom (the opening screen, keepHand)
    let result;
    try { result = takeMulligan(game, kind); } catch (error) { say(error.message, true); return; }
    game = result.game; undoState = emptyUndo();
    play('draw');
    record('Houston: drew 3.');
    render();
    say(result.message);
    return;
  }
  try { takeMulligan(game, kind); } catch (error) { say(error.message, true); return; } // refused (no smaller Paris hand) before the hand flies away
  mulliganing = true;
  const nodes = [...$('hand').children].filter((child) => child.classList.contains('card'));
  if (nodes.length && !reducedMotion()) { // the hand gathers, goes into the library and the library is shuffled, and then the new hand comes out of it
    $('hand').style.visibility = 'hidden';
    try { await gatherIntoPile(nodes, $('hand').getBoundingClientRect(), $('pile-library'), cardBackUrl('small')); play('shuffle'); await shuffleAnimation($('pile-library'), cardBackUrl('small')); } finally { $('hand').style.visibility = ''; }
  } else play('shuffle');
  mulliganing = false;
  let result;
  try { result = takeMulligan(game, kind); game = result.game; undoState = emptyUndo(); } catch (error) { say(error.message, true); render(); return; } // (a mulligan cannot be undone: the new hand is dealt)
  dealer.start(game.zones.hand.length, { pause: reducedMotion() ? SHUFFLE_PAUSE_MS : 0 }); // (under reduced motion the shuffle sound still gets its pause; otherwise the animation was the pause) then the new hand one card at a time
  record(`Mulligan ${game.mulligans}.`);
  say(result.message);
}

function togglePile(zone) {
  if (viewing === zone && !viewTop) { viewer.close(); return; }
  openPile(zone);
}

// ---- starting ----
function showBlocked(message, { link = true, retry = false } = {}) {
  $('game').hidden = true;
  document.body.classList.remove('playing', 'solo');
  shell(false);
  $('blocked').hidden = false;
  $('blocked-message').textContent = message;
  $('blocked-link').hidden = !link;
  $('blocked-sample').hidden = !link; // the sample deck is another way to get a deck, so it shows with the import link
  $('retry').hidden = !retry;
}

async function start() {
  // The deck that is selected on the deck page (an older single saved deck counts as the first deck, see shared/deck-library.mjs).
  const saved = readLibrary(store.get(LIBRARY_KEY), store.get(LEGACY_KEY));
  // /solo?precon: a precon opened on the deck page and played without adding it to your decks (Kevin, 2026-12-02)
  const precon = new URLSearchParams(location.search).has('precon') ? readSavedDeck(store.get(SOLO_PRECON_KEY) ?? '') : null;
  deck = precon ?? selectedEntry(saved.library)?.deck ?? null;
  if (!deck) {
    $('deck-line').textContent = ''; // (it said "No deck." above a box that says so too: review, log entry 433)
    showBlocked(saved.source === 'damaged' || saved.skipped > 0 ? 'Your saved deck could not be read, so it was ignored. Import it again.' : 'You have no deck yet. Play a precon, or import your own.');
    return;
  }
  const total = mainDeckCount(deck);
  $('deck-line').textContent = `${deck.name}: ${plural(total, 'card', 'cards')}. Your hand is dealt, and a refresh deals a new game.`;
  try {
    listCards = await loadCardList(); // (kept for the dungeons in Create token: shared/trackers.mjs withTrackerTokens)
    lookup = makeLookup(listCards);
  } catch {
    showBlocked('The card list could not be loaded, so the table cannot tell lands from other cards. Check your connection and try again.', { link: false, retry: true });
    return;
  }
  deal();
}

// ---- wiring ----
mountMarksPanel($('marks'), {
  target: () => { // the selected card, or every picked card of the battlefield when the selected one is among them (List 9, 2026-12-05)
    const found = selected ? findCard(selected) : null;
    if (!found || found.zone !== 'battlefield') return null;
    if (multi.size > 1 && multi.has(selected)) return game.zones.battlefield.filter((card) => multi.has(card.uid)).map((card) => ({ uid: card.uid, name: card.n }));
    return { uid: found.card.uid, name: found.card.n };
  },
  onChange: (change, message) => apply(() => change(game), message),
  onEffect: (cards, change) => { // until end of turn (shared/end-of-turn.mjs): this game's turn; Next turn ends it (beginTurn)
    if (!game) return;
    let made;
    try { made = effectOnCards(game, cards, change, game.turn); } catch (error) { say(error.message, true); return; }
    apply(() => made.game, made.message);
  },
  say,
});
{ const close = make('button', 'secondary modify-close', '×'); close.type = 'button'; close.setAttribute('aria-label', 'Close'); close.title = 'Close'; close.addEventListener('click', () => { closeModify(); const card = document.querySelector('.card.selected'); card?.focus(); }); ($('marks').querySelector('.marks-head') ?? $('marks')).append(close); }
$('draw').addEventListener('click', () => { const step = phaseStep; drawOne(); if (step === 2) { phaseStep = 3; render(); } }); // (Draw during the Draw step moves on to Main 1)
$('draw').addEventListener('contextmenu', (event) => { event.preventDefault(); drawCards(3); }); // (a right-click draws 3: Kevin's friends, 2026-11-26)
$('draw').title = 'Draw. Right-click: draw 3';
$('next-turn').addEventListener('click', () => { if (phaseStep < LAST_PHASE) { phaseStep = LAST_PHASE; if (game) render(); return; } goNextTurn(); }); // (first to the End step, then the next turn: 2026-12-03 feedback; the Next turn key passes at once)
$('untap-all').addEventListener('click', () => { const step = phaseStep; play('tap'); apply(() => untapAll(game), untapMessage(game)); if (step === 0) { phaseStep = 1; render(); } }); // (Untap all during Untap moves on to Upkeep: Kevin's friends, 2026-11-26)
$('next-step').addEventListener('click', () => { if (phaseStep === 0 && game) { $('untap-all').click(); return; } phaseStep = nextStep(phaseStep); if (game) render(); }); // (in Untap it untaps, Kevin 2026-11-28; in Draw it only moves on, it does not draw, Kevin 2026-11-28 later)
mountLookSettings($('look-settings'));
mountEffectSettings($('look-settings'));
mountKeyHintsSetting($('look-settings'), { onChange: (on) => { keyHints.hidden = !on; } });
mountMarksPopSetting($('look-settings'));
mountStackFloatSetting($('look-settings'));
// (the stack, big, over the board's right side, doing everything the stack window does: src/stack-float.js, 2026-12-18. A card put on the stack flies there from the hand or the battlefield.)
const stackFloat = mountStackFloat({ area: () => $('battlefield'), sourceOf: (item) => (item.card?.src ? document.querySelector(`#hand > .card[data-uid="${CSS.escape(item.card.src)}"], #battlefield > .card[data-uid="${CSS.escape(item.card.src)}"]`) : null) });
mountMarksPop({ blocked: () => bigPictureShown() || Boolean(document.querySelector('.card-menu')) }); // (a card's marks spring out beside it under the pointer: src/marks-pop.js)
mountSoundSettings($('sound-settings'));
// ---- piles drawn diagonally or horizontally (shared/pile-style.mjs), a double click taps a card, a click on empty space deselects ----
mountPileStyle($('pile-style-settings'));
mountLandManaSetting($('pile-style-settings'));
mountCastGlowSetting($('pile-style-settings'), () => castGlow?.update());
mountPtSetting($('pile-style-settings'));
mountAttachSetting($('pile-style-settings'));
mountAutoTaxSetting($('pile-style-settings'));
mountSnapSetting($('pile-style-settings')); // (snap to other cards, off by default: log entry 441)
// The kind of mulligan for the solo table (Kevin, 2026-12-01): a choice kept in this browser, with what it does written under it.
{
  const host = $('mulligan-settings');
  const wrap = document.createElement('label');
  const select = document.createElement('select');
  select.id = 'mulligan-kind';
  const tip = document.createElement('p');
  tip.className = 'hint mulligan-tip';
  const show = () => { const kind = MULLIGANS.find((m) => m.id === readMulligan(select.value)); select.title = kind.tip; tip.textContent = kind.tip; };
  for (const kind of MULLIGANS) {
    const option = document.createElement('option');
    option.value = kind.id;
    option.textContent = kind.label;
    option.title = kind.tip;
    option.selected = kind.id === readMulligan(store.get(MULLIGAN_KEY));
    select.append(option);
  }
  select.addEventListener('change', () => { store.set(MULLIGAN_KEY, readMulligan(select.value)); show(); });
  wrap.append('Kind ', select);
  host.replaceChildren(wrap, tip);
  show();
}
// ---- Undo and the step of the turn (the redesign, step 4: shared/undo.mjs, shared/phase.mjs) ----
let undoState = emptyUndo();
let phaseStep = 0; // the step of the turn you are on (solo: kept in the page)
let stepBandSeen = null; // the step render() last drew, for the step band (shared/turn-handoff.mjs stepSeen)
function doUndo() {
  if (!game) return;
  const back = takeBack(undoState);
  if (!back) { say('Nothing to undo.'); return; }
  const before = game;
  undoState = back.undo;
  game = back.game;
  say(undoWords(back.label));
  record(undoWords(back.label));
  render();
  tapMana?.seen(before, game);
}
const phaseStrip = mountPhaseStrip({ root: $('phase-strip'), onPick: (step) => { phaseStep = step; if (game) render(); } });
$('undo').addEventListener('click', doUndo);

// The rail on the right (the redesign, 2026-11-25, as on the multiplayer table: src/tool-dock.js): the game history, the stack and your console.
// Each can be dragged out by its header to float, and dropped back on the rail. The floating tools keep out of the rail.
const floatingBars = [];
let stackWindowRef = null;
const toolDocks = createToolDocks({
  elements: { stack: $('stack-window'), history: $('history-bar'), bar: document.querySelector('.actions-panel') },
  stackWindow: { pin: (on) => stackWindowRef?.pin(on) },
  onFloat: () => { for (const bar of floatingBars) bar.relayout(); },
  store,
});
// The battlefield's grid fits its box (the redesign, 2026-11-25): square cells about as wide as the solo table always had (112 across, 16 cards), and as many whole rows of cards
// as the height holds, so a taller window gives more rows instead of bigger cards (and no empty band above the hand). A card stored past the edge of a smaller grid is drawn
// at its edge (shared/board-grid.mjs). Nothing is saved on the solo table, so nothing else changes.
const SOLO_COLS = 112;
// The battlefield ends just above whichever is taller: the part of a resting hand card that shows (your Resting hand setting), or the row of piles (with their names).
// A card on the bottom row is then never under the hand, where a click would reach the hand instead.
function boardBottom() {
  const box = $('hand'); const style = getComputedStyle(box); const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const cardHeight = Math.max(0, box.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - 2.8 * rem); // (from the hand's box, as src/hand-view.js sizes its cards: steady while cards are dealt, picked or carried)
  const handShows = cardHeight * (1 - Number(restHiddenIn(box)())); // (capped for small cards, as the hand rests: src/hand-rest.js)
  const piles = document.querySelector('.side-panels').getBoundingClientRect();
  const pileRow = piles.height ? window.innerHeight - piles.top : 0;
  return Math.round(Math.max(handShows, pileRow) + 6);
}
// Sets the board's bottom; true when it moved. Called when a size changes (the window, the hand's box, the piles) and when a game starts, never on every drawing (moving the board mid-click lost clicks).
function placeBoardBottom() {
  if (!document.body.classList.contains('playing')) return false;
  const zonesLeft = `${Math.round(document.querySelector('.side-panels').getBoundingClientRect().left)}px`; // (the hand ends where the piles begin)
  if (document.body.style.getPropertyValue('--zones-left') !== zonesLeft) document.body.style.setProperty('--zones-left', zonesLeft);
  const bottom = `${boardBottom()}px`;
  if ($('my-board').style.bottom === bottom) return false;
  $('my-board').style.bottom = bottom;
  document.body.style.setProperty('--tray-h', bottom); // (the tray under the battlefield, in src/styles/game-shell.css)
  return true;
}
function fitBoard() {
  const element = $('battlefield');
  if (placeBoardBottom()) return false; // (the board's size changes: the observer comes back)
  const width = element.clientWidth; const height = element.clientHeight;
  if (!width || !height) return false;
  const rows = Math.max(CARD_ROWS, Math.floor(height / (width / SOLO_COLS) / CARD_ROWS + 0.001) * CARD_ROWS);
  const cols = Math.max(CARD_COLS, Math.floor(width / (height / rows) + 0.001));
  if (element.style.getPropertyValue('--cols') !== String(cols)) element.style.setProperty('--cols', String(cols));
  if (element.style.getPropertyValue('--rows') !== String(rows)) element.style.setProperty('--rows', String(rows));
  return setBoardSize({ cols, rows });
}
if (typeof ResizeObserver === 'function') {
  let frame = 0;
  const observer = new ResizeObserver(() => { if (frame) return; frame = requestAnimationFrame(() => { frame = 0; if (fitBoard() && game) render(); }); });
  for (const id of ['battlefield', 'hand']) observer.observe($(id));
  observer.observe(document.querySelector('.side-panels'));
}
const railRoom = () => ({ right: document.body.classList.contains('rail-on') ? document.querySelector('.tool-dock[data-dock="rail"]')?.offsetWidth ?? 0 : 0 });
// While a game shows: the rail, and the line of news in the top bar (it goes back to the top of the page otherwise).
function shell(on) {
  const mode = on ? 'solo' : 'none';
  const changed = toolDocks.mode() !== mode;
  document.body.classList.toggle('rail-on', on);
  toolDocks.layout(mode);
  const topbar = document.querySelector('.topbar');
  if (on) { if (topbar.parentElement !== $('topbar-slot')) $('topbar-slot').append(topbar); }
  else if (topbar.parentElement === $('topbar-slot')) $('blocked').before(topbar);
  if (changed) for (const bar of floatingBars) bar.relayout();
}
const historyBar = mountHistoryBar({ root: $('history-bar'), store, room: railRoom, docking: toolDocks.dockingFor('history') }); // (Kevin, 2026-11-18: the moves of this game; in the rail since the redesign)
floatingBars.push(historyBar);
floatingBars.push(mountTurnPiece({ piece: $('turn-piece'), grip: $('turn-grip'), bar: $('game-bar'), before: $('topbar-slot'), floatHost: $('game'), store, key: 'overloaded.turnPlace', room: railRoom })); // (the turn and its steps: dragged out of the top bar to float, 2026-11-26 feedback)
const record = (message) => historyBar.add(message, game?.turn);
// The life options of the battlefield menu (shared/life-moves.mjs): on the solo table only the lines about my own life.
function lifeMove(id, x) {
  if (!game) return;
  const changes = lifeChanges(id, { me: 'me', lives: { me: game.life }, x });
  if (changes?.me === undefined) return;
  apply(() => adjustLife(game, changes.me - game.life), `You ${lifeWords(id, x)}.`);
}
// Roll dice / Flip coin (2026-12-02): the dice tumble on the battlefield, a banner says the result, and the history keeps it.
const rollOnTable = () => openDiceWindow({ returnFocus: $('battlefield'), onRoll: (roll) => { const text = `You ${rollText(roll)}.`; showRoll(roll, $('my-board')).then(() => { announce(text); record(text); }); } });
noteMessage = (message, options) => { if (document.body.classList.contains('playing')) historyBar.note(message, options); }; // (outside a game the line itself shows)
let stackCount = 0; // (how many items the stack held: one more plays the cast sound, one fewer the resolve sound)
const keyHints = makeKeyHints({ attack: false }); // (no Attack: the solo table has no combat; the Keys box at the foot of the stack window: src/key-hints.js, Kevin 2026-12-17)
const stackWindow = stackWindowRef = mountStackWindow({ root: $('stack-window'), foot: keyHints, onDrawn: (stack) => stackFloat.show(stack), anchor: (id) => stackFloat.anchorOf(id), floatShowing: () => stackFloat.showing(), onChange: (stack) => { playMoveSounds(stackSounds(stackCount, stack.items.length)); stackCount = stack.items.length; }, printedStats: (card) => printedOf(card, lookup), say, store, docking: toolDocks.dockingFor('stack'), room: railRoom });
floatingBars.push(stackWindow); // (Kevin, 2026-11-17: a window that slides out from the left with copies of cards, text boxes and arrows; a visual aid, the game is not touched)
stackFloat.connect(stackWindow.controls); // (the floating stack changes the stack through the window, which keeps it)
mountHandRestSetting($('hand-rest-settings'), { onChange: () => { handView.arrange(); if (fitBoard() && game) render(); } }); // (the hand is made further down, but the slider only works after it is)
mountHandSizeSetting($('hand-rest-settings'), { onChange: () => handView.arrange() });
mountAltModeSetting($('alt-mode-settings'));
mountHelpSettings($('help-settings'), { views: ['solo'] });
const viewer = mountPileViewer({ root: $('viewer'), nodeFor: (card) => (viewing === 'hand' ? handViewNodes : cardNodes).nodeFor(card, false), onClose: () => { viewing = null; viewTop = null; viewBottom = false; viewReveal = false; if (game) render(); } });
for (const tab of document.querySelectorAll('#viewer .viewer-tab')) tab.addEventListener('click', () => { if (game) openPile(tab.dataset.view); });
viewer.onSearch(() => { if (game && viewing) renderViewer(); });
// ---- the piles: a click opens the viewer (the cards and a search bar), a right-click opens the menu of the pile (search, shuffle, draw, look, mill, move all) ----
function openPile(zone, { look = null, search = false, reveal = false, bottom = false } = {}) {
  viewer.peek(false); // (a window hidden with the eye button comes back when a pile is opened)
  viewing = zone;
  viewTop = look;
  viewBottom = bottom;
  viewReveal = reveal;
  if (!search) viewer.clearSearch();
  render();
  if (search) viewer.focusSearch();
}
// Mulligan on the library's menu, on every table (Kevin, 2026-12-02; the solo table's Mulligan button is gone)
const MULLIGAN_LINE = { id: 'mulligan', sec: 'mulligan', label: 'Mulligan', tip: 'Shuffle your hand back and draw a new one.' };
function pickFromPileMenu(zone, id, amount) {
  if (id === 'mulligan') { doMulligan(); return; }
  if (id === 'search') { openPile(zone, { search: true }); return; }
  if (id === 'look') { openPile(zone, { look: amount ?? 1 }); return; }
  if (id === 'lookbottom') { openPile(zone, { look: amount ?? 1, bottom: true }); return; }
  if (id === 'draw' && zone === 'library') { drawCards(amount ?? 1); return; } // (the same flight of the card out of the library as the Draw button)
  if (id === 'reveal') { openPile(zone, { look: amount ?? 1, reveal: true }); return; }
  if (id === 'scry' || id === 'surveil') {
    openScryWindow({
      kind: id,
      cards: topCards(game, amount ?? 1),
      nodeFor: (card) => cardNodes.nodeFor(card, false),
      onDone: ({ order, choices }) => {
        try { const result = applyScry(game, { kind: id, order, choices }); play('shuffle'); apply(() => result.game, result.message); } catch (error) { say(error.message, true); }
      },
    });
    return;
  }
  if (id === 'toprevealed') { topRevealed = !topRevealed; render(); say(topRevealed ? 'The top card of your library is face up now.' : 'The top card of your library is face down again.'); return; }
  if (zone === 'library' && /^(cascade$|revealuntil:|basic:)/.test(id)) { runLibraryLine(id, amount, libraryPage); return; }
  const action = pileAction(id, zone, amount);
  if (!action) return;
  if (id === 'shuffle') { play('shuffle'); if (zone === 'library') shuffleAnimation($('pile-library'), cardBackUrl('small')); } else if (id === 'intolibrary') play('shuffle'); else if (id === 'draw') play('draw');
  apply(() => action.run(game), action.message);
}
// Cascade, Reveal until and Get basic land (src/library-reveal-ui.js, 2026-12-02)
const libraryPage = {
  getGame: () => game,
  commit: (next, message) => apply(() => next, message),
  shuffled: () => shuffleAnimation($('pile-library'), cardBackUrl('small')),
  get anchor() { return $('pile-library'); },
  get board() { return $('battlefield'); },
  targets: () => ({ battlefield: $('battlefield'), hand: $('hand'), graveyard: $('pile-graveyard') }),
  nodeOf: (uid) => [...$('battlefield').children].find((child) => child.dataset.uid === uid) ?? null,
  inspect: (card) => openCardDetails({ card, info: lookup?.(card) ?? null, loader: rulesLoader, rulingsLoader }), // (a right click on a revealed card)
  say,
  play,
};
function openPileMenu(zone, where) {
  const caret = $(`pile-caret-${zone}`); // the arrow beside the pile's name turns while the menu is open
  caret?.setAttribute('aria-expanded', 'true');
  openCardMenu({ title: `${ZONE_WORDS[zone][0].toUpperCase()}${ZONE_WORDS[zone].slice(1)}`, items: [...pileMenuItems(zone, game.zones[zone].length, { scry: true, reveal: true, topRevealed, downExile: true }), ...(zone === 'library' ? [...revealMenuItems(game.zones.library.length, commanderColors(game, (card) => lookup?.(card)?.ci)), ...(opening.isOpen() ? [] : [MULLIGAN_LINE])] : [])], x: where.x, y: where.y, returnFocus: where.element, toggleOn: caret, avoid: where.avoid ?? null, onPick: (id, amount) => pickFromPileMenu(zone, id, amount), onClose: () => caret?.setAttribute('aria-expanded', 'false') });
}
// The name of each pile is above it, like the command zone's, with a small arrow that opens the pile's menu (the same one a right-click opens: search, shuffle, draw, look, mill, move all).
for (const [zone, name] of [['library', 'Library'], ['graveyard', 'Graveyard'], ['exile', 'Exile']]) {
  const pile = $(`pile-${zone}`);
  const slot = document.createElement('div');
  slot.className = 'pile-slot';
  const head = document.createElement('div');
  head.className = 'pile-head';
  const label = document.createElement('span');
  label.className = 'pile-name';
  label.textContent = name;
  const caret = document.createElement('button');
  caret.type = 'button';
  caret.className = 'pile-caret';
  caret.id = `pile-caret-${zone}`;
  caret.setAttribute('aria-haspopup', 'menu');
  caret.setAttribute('aria-expanded', 'false');
  caret.setAttribute('aria-label', `${name} options`);
  caret.title = `${name} options`;
  caret.innerHTML = '<svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true"><path d="M1 3l4 4 4-4z"/></svg>';
  caret.addEventListener('click', () => { if (!game) return; if (caret.getAttribute('aria-expanded') === 'true') { closeCardMenu(); return; } const box = caret.getBoundingClientRect(); openPileMenu(zone, { x: box.left, y: box.bottom + 4, element: caret, avoid: box }); });
  head.append(label, caret);
  pile.before(slot);
  slot.append(head, pile);
}
for (const zone of ['library', 'graveyard', 'exile', 'sideboard']) {
  $(`pile-${zone}`).addEventListener('contextmenu', (event) => {
    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    const fromKeyboard = event.clientX === 0 && event.clientY === 0;
    openPileMenu(zone, { x: fromKeyboard ? box.left + box.width / 2 : event.clientX, y: fromKeyboard ? box.top + box.height / 2 : event.clientY, element: event.currentTarget });
  });
}
const settings = mountSettingsMenu({ button: $('settings-button'), panel: $('settings-menu') });
mountKeybindSettings($('keybind-settings'), { keybinds, page: 'solo' });
mountRailSlim({ store }); // the tab that folds the right column to names, life and icons (List 9, entry 409)
// your console (your life and the action buttons) is in the rail; drag it out by its grip to float it, and back onto the rail (src/floating-bar.js, src/tool-dock.js)
floatingBars.push(mountFloatingBar({ bar: document.querySelector('.actions-panel'), grip: $('bar-grip'), store, key: 'overloaded.soloConsole', defaultPlace: { dock: 'bottom', fx: 0, fy: 1 }, room: railRoom, docking: toolDocks.dockingFor('bar') }));
const manaBox = mountManaPool({ // (the mana pool, 2026-12-03 feedback: src/mana-pool.js)
  parent: document.querySelector('main.table'), store, room: railRoom });
floatingBars.push(manaBox.bar);
tapMana = mountTapMana({ pool: manaBox, info: (card) => lookup?.(card) ?? null, cardOf: (uid) => document.querySelector(`#battlefield > .card[data-uid="${uid}"]`), say: (words) => say(words), onSacrifice: (uid) => { const card = game?.zones.battlefield.find((each) => each.uid === uid); if (!card) return; const kept = undoState; if (apply(() => moveCard(game, uid, 'graveyard'), `Sacrificed ${card.n ?? 'it'}.`)) undoState = kept; } }); // (log entry 505: rocks, creatures and Treasure too; a Treasure's sacrifice joins its tap's Undo, so one Undo takes back both)
castGlow = mountCastGlow({ read: () => ({ game, fields: { me: game?.zones.battlefield ?? [] }, me: 'me' }), info: (card) => lookup?.(card) ?? null, rules: rulesLoader, pool: manaBox }); // (log entry 508)
$('pile-sideboard').addEventListener('click', () => settings.close()); // the viewer opens over the table; the Settings panel would only be in the way

// A right click on empty battlefield offers to make a token (Kevin, 2026-11-19): the window of tokens is src/token-picker.js, the list of them /data/tokens.json (shared/card-tokens.mjs).
// "Add a card" (2026-11-26 feedback): any card from the card list onto your battlefield, a real card (src/card-adder.js, shared/zones.mjs addCard).
function openAdder() {
  if (!game) return;
  const near = menuCell(false); // (where the battlefield menu was opened, like a token: log entry 510)
  menuPoint = null;
  openCardAdder({ returnFocus: $('battlefield'), onAdd: (card) => {
    if (!apply(() => addCard(game, card, lookup ?? (() => null), { near }).game, `Added ${card.n}.`)) throw new Error(`Could not add ${card.n}.`);
    return `Added ${card.n}.`;
  } });
}
async function openTokens(returnFocus, kind = 'token') {
  if (!game) return;
  say(`Loading the ${kind}s...`);
  const data = withTrackerTokens(await loadTokens(), listCards); // (plus the dungeons, The Initiative, and The Ring under tokens too: log entry 491)
  if (!data) { say('Tokens didn’t load. Check your connection.', true); return; }
  say('');
  const near = menuCell(false); // (where the battlefield menu was opened, 2026-12-04 feedback)
  menuPoint = null;
  const deckNames = Object.values(game.zones).flat().filter((card) => !card.tok).map((card) => card.n);
  openTokenPicker({ data, deckNames, kind, returnFocus, onCreate: ({ token, printing, count = 1 }) => {
    if (kind === 'emblem' || token.asEmblem) { // an emblem goes in the command zone and stays
      if (!apply(() => createEmblem(game, { n: token.name, tt: token.type, i: printing.id }).game, `Made ${token.name}.`)) throw new Error(`Could not make ${token.name}.`);
      return `Made ${token.name}.`;
    }
    const spec = { n: token.name, tt: token.type, i: printing.id, ...(token.pt ? { pt: token.pt } : {}), ...(token.colors ? { cl: token.colors } : {}) };
    if (token.back) { // The Initiative: the Undercity token made turned to its back, one only (log entry 491)
      if (initiativeTokens({ me: game.zones.battlefield }).length) return 'The Initiative is already on your board.';
      if (!apply(() => { const made = createToken(game, { n: 'Undercity', tt: token.madeType, i: printing.id }, { near }); return turnOver(made.game, made.uid); }, 'Made The Initiative.')) throw new Error('Could not make The Initiative.');
      return 'Made The Initiative.';
    }
    if (isDayNightToken({ tok: true, n: token.name, t: token.type })) { // (one Day/Night token: shared/day-night.mjs)
      if (dayNightTokens({ me: game.zones.battlefield }).length) return 'Day and night is already on your board.';
      count = 1;
    }
    const words = count > 1 ? `Created ${count} ${token.name} tokens.` : `Created a ${token.name} token.`;
    if (!apply(() => { let next = game; for (let made = 0; made < count; made += 1) next = createToken(next, spec, { near }).game; return next; }, words)) throw new Error(`Could not make ${token.name}.`);
    return words.replace('Created', 'Made');
  } });
}
// Create note (List 9, 2026-12-05, log entry 411): a note on the battlefield with any words, where the menu was opened.
function makeNotepad() {
  const near = menuCell(false);
  menuPoint = null;
  // (log entry 419) a blank note big in the middle of the screen, typed on directly, then put where the menu was opened
  openNoteEditor({ title: 'New note', maxLength: MAX_NOTEPAD_TEXT, returnFocus: $('battlefield') })
    .then((got) => { if (!got || !game) return; apply(() => createNotepad(game, got.text, { near, look: got.look }).game, 'Made a note.'); });
}
$('battlefield').addEventListener('contextmenu', (event) => {
  if (event.defaultPrevented || event.target.closest('.card, [data-mark], [data-badge]') || !game) return;
  event.preventDefault();
  menuPoint = { x: event.clientX, y: event.clientY };
  openCardMenu({ title: 'Battlefield', items: [{ id: 'token', label: 'Create token...', sec: 'create' }, { id: 'emblem', label: 'Create emblem...', sec: 'create' }, { id: 'notepad', label: 'Create note...', sec: 'create' }, { id: 'card', label: 'Add a card...', sec: 'create' }, { id: 'dice', label: 'Roll dice / Flip coin...', sec: 'table' }, ...lifeMenuItems().map((line) => ({ ...line, sec: 'table' }))], x: event.clientX, y: event.clientY, returnFocus: $('battlefield'), onPick: (id, x) => { if (id === 'token' || id === 'emblem') openTokens($('battlefield'), id); else if (id === 'notepad') makeNotepad(); else if (id === 'card') openAdder(); else if (id === 'dice') rollOnTable(); else if (id.startsWith('life:')) lifeMove(id, x); } });
});
// A right click on the command zone (not on a card) offers an emblem too.
$('command-zone').addEventListener('contextmenu', (event) => {
  if (event.defaultPrevented || event.target.closest('.card, button') || !game) return;
  event.preventDefault();
  openCardMenu({ title: 'Command zone', items: [{ id: 'emblem', label: 'Create emblem...' }], x: event.clientX, y: event.clientY, returnFocus: $('command-zone'), onPick: (id) => { if (id === 'emblem') openTokens($('command-zone'), 'emblem'); } });
});

// Two clicks close together in time and place tap or untap the card under the second one. This is counted here rather than taken from the browser's own double click event, which fires only for
// the second click of a run (a third and fourth quick click are not double clicks) and so made fast tapping unreliable. A pair is used up, so four quick clicks are two taps. No waiting time.
const TAP_PAIR_MS = 450;
const TAP_PAIR_PX = 14;
let lastBoardClick = { at: 0, x: 0, y: 0 };
$('battlefield').addEventListener('click', (event) => {
  if (!game || event.detail === 0 || event.target.closest('[data-mark], [data-badge]')) return; // detail 0: a click made by the keyboard or by a script, not by the mouse
  const button = event.target.closest('.card');
  const now = performance.now();
  const pair = button && now - lastBoardClick.at < TAP_PAIR_MS && Math.hypot(event.clientX - lastBoardClick.x, event.clientY - lastBoardClick.y) <= TAP_PAIR_PX;
  if (!pair) { lastBoardClick = { at: button ? now : 0, x: event.clientX, y: event.clientY }; return; }
  lastBoardClick = { at: 0, x: 0, y: 0 };
  const found = findCard(button.dataset.uid);
  if (!found || found.zone !== 'battlefield') return;
  if (found.card.i === NOTEPAD_ID && found.card.tok) { pickFromMenu(found.card.uid, 'notepad-edit'); return; } // (a double click on a note opens it to write on, it does not tap it: Kevin, 2026-12-05, log entry 420)
  toggleTapped(found);
});
// The cards a key acts on: the group picked with a rectangle when the pointer is on one of them (or on no card), else just the card under the pointer.
function keyTargets(found) {
  if (multi.size > 0 && (!found || multi.has(found.card.uid))) return [...multi].map((uid) => findCard(uid)).filter((entry) => entry && entry.zone === 'battlefield');
  return found ? [found] : [];
}
// What the keys do to picked cards, in the player's own keys ("E or Q taps them, F flips them."), or nothing when those actions have no key.
function keyHint() {
  const part = (id, verb) => { const keys = keybinds.labels(id); return keys.length ? `${keys.join(' or ')} ${verb} them` : ''; };
  const words = [part('tap', 'taps'), part('flip', 'flips')].filter(Boolean);
  return words.length ? ` ${words.join(', ')}.` : '';
}
// Press E or Q while the pointer is over a card of yours on the battlefield and it taps or untaps (Kevin, 2026-11-12 and 13). The same change as a double click. With a group picked it is the whole group,
// all set the way the first one is not.
function toggleTapped(found) {
  const targets = keyTargets(found);
  if (targets.length === 0) return;
  const want = !targets[0].card.tapped;
  apply(() => { const next = targets.reduce((game_, entry) => setTapped(game_, entry.card.uid, want), game); play('tap'); return next; }, targets.length > 1 ? `${want ? 'Tapped' : 'Untapped'} ${targets.length} cards.` : `${want ? 'Tapped' : 'Untapped'} ${targets[0].card.n}.`);
}
// (where the pointer is, not which card it was over: a tap changes the card under a pointer that has not moved, since the pile it is over has a new top card, so the card is looked up when E is pressed)
let pointerAt = null;
document.addEventListener('pointermove', (event) => { pointerAt = { x: event.clientX, y: event.clientY }; }, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { pointerAt = null; });
const cardUnderPointer = () => (pointerAt ? document.elementFromPoint(pointerAt.x, pointerAt.y)?.closest('#battlefield > .card') ?? null : null);
// R turns the card a quarter turn, like the menu's Rotate 90° (Kevin, 2026-12-03); with a group picked, each card of the group.
function rotateCards(found) {
  const targets = keyTargets(found);
  if (targets.length === 0) return;
  apply(() => targets.reduce((game_, entry) => rotateCard(game_, entry.card.uid), game), targets.length > 1 ? `Rotated ${targets.length} cards.` : `Rotated ${targets[0].card.n}.`);
}
// F flips the card face down (to the sleeve) or face up again, the same way (Kevin, 2026-11-12)
function flipFaceDown(found) {
  const targets = keyTargets(found);
  if (targets.length === 0) return;
  const down = !targets[0].card.faceDown;
  apply(() => targets.reduce((game_, entry) => setFaceDown(game_, entry.card.uid, down), game), targets.length > 1 ? `Flipped ${targets.length} cards face ${down ? 'down' : 'up'}.` : `Flipped ${targets[0].card.n} face ${down ? 'down' : 'up'}.`);
}
// The other actions a key can do (Settings > Keybinds): the same as pressing the button or menu line; false when there is nothing to press.
const GAME_KEYS = new Set(['undo', 'nextPhase', 'mulligan', 'shuffle', 'lifeUp', 'lifeDown', 'viewLibrary', 'viewGraveyard', 'viewExile', 'sortType', 'sortColor', 'sortCost', 'sortName', 'autoSort', 'history', 'stack', 'resolveStack']);
const CLICKS = { viewLibrary: '#pile-library', viewGraveyard: '#pile-graveyard', viewExile: '#pile-exile', sortType: '.hand-sort[data-sort="type"]', sortColor: '.hand-sort[data-sort="color"]', sortCost: '.hand-sort[data-sort="cost"]', sortName: '.hand-sort[data-sort="name"]', autoSort: '.hand-sort-toggle', history: '#history-bar .history-head', stack: '.stack-tab' };
function runGameKey(action) {
  if (action === 'undo') { doUndo(); return true; }
  if (action === 'resolveStack') return stackWindow.controls.resolve(); // (like the Resolve button of the stack)
  if (action === 'mulligan') { if (!game) return false; doMulligan(); return true; } // (no button since 2026-12-02: it is on the library's menu)
  if (action === 'nextPhase') { phaseStep = nextStep(phaseStep); render(); return true; }
  if (action === 'shuffle') { pickFromPileMenu('library', 'shuffle'); return true; }
  if (action === 'viewLibrary') { if (!game) return false; openPile('library', { search: true }); return true; } // (a click on the library does nothing here, so the key opens it like the menu's View library; Kevin 2026-11-24)
  if (action === 'lifeUp' || action === 'lifeDown') { apply(() => adjustLife(game, action === 'lifeUp' ? 1 : -1), ''); return true; }
  const target = document.querySelector(CLICKS[action]);
  if (!target || target.disabled) return false;
  target.click();
  return true;
}
// The keys come from the player's own choices (src/keybinds.js, Settings > Keybinds): tap, flip, draw, untap all and next turn. Settings itself is opened by src/settings-menu.js.
// Ctrl+C and Ctrl+V (List 9, 2026-12-05, log entry 403): Ctrl+C remembers the picked cards of your battlefield (else the selected one, else the one under the pointer); Ctrl+V makes a token copy of
// each that is still there (a copy is a token copy, as in the game: entry 389), in the next free places, and picks the copies so they can be dragged together. Ctrl only (never Command: CLAUDE.md).
let copied = [];
const COPIED_TOAST = { text: 'Copied', tone: 'up' };
function copyPasteKey(event) {
  if (!game || !event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || event.repeat) return false;
  const key = String(event.key).toLowerCase();
  if (key !== 'c' && key !== 'v') return false;
  if (event.target instanceof Element && event.target.closest('input, select, textarea, [contenteditable]')) return false;
  if (key === 'c' && String(window.getSelection?.() ?? '').trim()) return false; // (copying words the player selected on the page)
  const onField = (uid) => game.zones.battlefield.some((card) => card.uid === uid);
  if (key === 'c') {
    const under = pointerAt ? document.elementFromPoint(pointerAt.x, pointerAt.y)?.closest('#battlefield > .card') : null;
    const picked = [...multi].filter(onField);
    const uids = picked.length ? picked : selected && onField(selected) ? [selected] : under && onField(under.dataset.uid) ? [under.dataset.uid] : [];
    if (!uids.length) return false;
    event.preventDefault();
    copied = uids;
    for (const uid of uids) cardNodes.flash(uid, COPIED_TOAST);
    say(uids.length === 1 ? `Copied ${findCard(uids[0]).card.n}.` : `Copied ${uids.length} cards.`);
    return true;
  }
  event.preventDefault();
  const still = copied.filter(onField);
  if (!still.length) { say(copied.length ? 'The copied cards left the battlefield.' : 'Pick cards, then Ctrl+C.', true); return true; }
  pasteCopies(still, 'copy', pointerAt); // (at the pointer, like a token made from the menu: Kevin, 2026-12-05, log entry 418)
  return true;
}
// A token copy of each of these battlefield cards (Ctrl+V, and "Create copy" with several cards picked); the copies are picked afterwards. With a point (Ctrl+V, log entry 418) the
// copy of the first card goes where a token made there would (centred on the point) and the others keep their places around it; without one, the next free places.
function pasteCopies(uids, id = 'copy', point = null) {
  const before = game;
  const base = point ? anchorAtPoint($('battlefield').getBoundingClientRect(), point.x, point.y) : null;
  const origin = findCard(uids[0])?.card;
  const nearOf = (card) => (base && origin && Number.isInteger(card.px) && Number.isInteger(origin.px) ? { col: base.col + card.px - origin.px, row: base.row + card.py - origin.py } : null);
  const first = findCard(uids[0])?.card;
  const message = uids.length === 1 ? `Made ${id === 'copy' ? 'a token' : 'an exact'} copy of ${first?.n ?? 'a card'}.` : `Made ${uids.length} ${id === 'copy' ? 'token' : 'exact'} copies.`;
  const made = apply(() => uids.reduce((next, each) => { const card = next.zones.battlefield.find((c) => c.uid === each); const action = card ? menuAction(id, card, 1, { printed: printedOf(card, lookup), deckEnd, near: nearOf(card) }) : null; return action ? action.run(next) : next; }, game), message);
  if (!made) return false;
  const fresh = game.zones.battlefield.filter((card) => !before.zones.battlefield.some((old) => old.uid === card.uid)).map((card) => card.uid);
  multi.clear(); for (const uid of fresh) multi.add(uid);
  multiZone = fresh.length > 1 ? 'battlefield' : null; if (fresh.length < 2) multi.clear();
  selected = fresh.at(-1) ?? selected;
  render();
  return true;
}
document.addEventListener('keydown', (event) => {
  if (event.key === 'Delete' && game && !(event.target instanceof Element && event.target.closest('input, select, textarea, [contenteditable]'))) { deleteKey(event); return; }
  if (copyPasteKey(event)) return;
  const action = keybinds.match('table', event);
  if (action === null || action === 'settings') return;
  if (event.target instanceof Element && event.target.closest('input, select, textarea, [contenteditable]')) return; // typing a number or a search is not a tap
  if ((action === 'tap' || action === 'attack') && menuKey(action)) { event.preventDefault(); return; } // a card menu is open: the key does the line it shows and the menu closes (src/card-menu.js menuKey)
  if (action === 'draw') { if (game) { event.preventDefault(); drawOne(); } return; }
  if (action === 'nextTurn') { if (game && !$('next-turn').disabled) { event.preventDefault(); goNextTurn(); } return; }
  if (action === 'untapAll') { const button = $('untap-all'); if (game && button && !button.disabled) { event.preventDefault(); button.click(); } return; }
  if (GAME_KEYS.has(action)) { if (game && runGameKey(action)) event.preventDefault(); return; }
  if (action === 'toCommand') { // the card under the pointer, from the battlefield or the hand, to the command zone (a key of its own, unbound at first)
    const under = pointerAt ? document.elementFromPoint(pointerAt.x, pointerAt.y)?.closest('#battlefield > .card, #hand > .card') : null;
    const card = under && game ? findCard(under.dataset.uid) : null;
    if (!card || card.zone === 'command') return;
    event.preventDefault();
    apply(() => moveCard(game, card.card.uid, 'command', {}), `${card.card.n} to the command zone.`);
    return;
  }
  if (action === 'gather') { // G (List 9, 2026-12-05, log entries 407 and 415): the picked cards of your battlefield on one spot, over the picked one under the pointer, else the first (shared/zones.mjs gatherCards)
    const picked = game ? [...multi].filter((uid) => game.zones.battlefield.some((card) => card.uid === uid)) : [];
    if (picked.length < 2) { say('Pick 2 or more cards on the battlefield first.'); return; } // (List 9 follow-up, entry 412: G did nothing and said nothing)
    event.preventDefault();
    const under = cardUnderPointer()?.dataset.uid;
    const places = placesOf(picked); // (where they were, so they slide to the stack: src/gather-glide.js, log entry 520)
    if (apply(() => carryAttachments(game, gatherCards(game, picked, picked.includes(under) ? under : null), attachable), `Put ${picked.length} cards on one spot.`)) glideFrom(places);
    return;
  }
  // F on a card of the hand flips it there; V shows the details of your card under the pointer, or opens the pile under it (2026-12-03 feedback)
  if (action === 'flip' || action === 'view') {
    const under = pointerAt ? document.elementFromPoint(pointerAt.x, pointerAt.y) : null;
    const handCard = under?.closest('#hand > .card');
    if (action === 'flip' && handCard) { const card = game ? findCard(handCard.dataset.uid) : null; if (card) { event.preventDefault(); flipFaceDown(card); } return; }
    if (action === 'view') {
      const pile = under?.closest('#pile-library, #pile-graveyard, #pile-exile');
      if (pile && game && !pile.disabled) { event.preventDefault(); pile.click(); return; }
      const mine = under?.closest('#battlefield > .card, #hand > .card, #command-zone .card[data-uid]'); // (only your own: every player's cards are numbered from c1)
      const card = mine && game ? findCard(mine.dataset.uid) : null;
      if (card) { event.preventDefault(); openCardDetails({ card: card.card, info: lookup?.(card.card) ?? null, loader: rulesLoader, rulingsLoader }); }
      return;
    }
  }
  const hovered = cardUnderPointer();
  const found = hovered ? findCard(hovered.dataset.uid) : null;
  if (!game || (!found && multi.size === 0)) return;
  if (found && found.zone !== 'battlefield') return;
  event.preventDefault();
  if (action === 'flip') flipFaceDown(found); else if (action === 'rotate') rotateCards(found); else toggleTapped(found);
});
// (Tab opens and closes Settings, and does nothing else: src/settings-menu.js)

// Delete (Kevin, 2026-12-02): tokens, copies, emblems and added cards go; the cards of your own deck stay.
function deleteKey(event) {
  const hovered = cardUnderPointer();
  const uids = multi.size > 0 ? [...multi] : selected ? [selected] : hovered ? [hovered.dataset.uid] : [];
  const cards = uids.map((uid) => findCard(uid)).filter(Boolean);
  if (cards.length === 0) return;
  event.preventDefault();
  const gone = cards.filter((found) => canDelete(found.card, deckEnd));
  if (gone.length === 0) { say(cards.length === 1 ? `${cards[0].card.n} is from your deck, so it can't be deleted.` : "Cards from your deck can't be deleted.", true); return; }
  if (apply(() => gone.reduce((next, found) => deleteCard(next, found.card.uid, deckEnd), game), gone.length === 1 ? `Deleted ${gone[0].card.n}.` : `Deleted ${gone.length} cards.`)) { multi.clear(); if (gone.some((found) => found.card.uid === selected)) selected = null; render(); }
}
// Dragging a rectangle over the empty part of the battlefield picks up every card it touches (Kevin, 2026-11-13). E, Q and F then act on all of them; a click on empty space, Escape or a click on another card lets the group go.
// A rectangle that starts in the area of the hand picks the cards of the HAND it touches instead (Kevin, 2026-11-18); the two are never mixed.
// (Moving the group together is not built.)
// The picked cards widened to whole piles (a pile hides all but its top cards): shared/stacks.mjs wholePiles, with the cells the board is drawn in
function withWholePiles(uids) {
  const cells = new Map([...$('battlefield').querySelectorAll(':scope > .card[data-col]')].map((node) => [node.dataset.uid, { col: Number(node.dataset.col), row: Number(node.dataset.row) }]));
  return wholePiles(game?.zones.battlefield ?? [], cells, uids);
}

let marquee = null;
let marqueeEnded = false;
document.addEventListener('pointerdown', (event) => { // (on the page, not the board: since the redesign the board ends above the hand, and a rectangle can start in the area of the hand too)
  const handCard = event.shiftKey && event.button === 0 && event.target.closest('#hand > .card'); // (Shift and a drag that starts ON a card of the hand picks cards too: in a fanned hand there is hardly any empty space to start on, 2026-11-26 feedback)
  if (!game || event.button !== 0 || event.pointerType === 'touch' || (!handCard && event.target.closest('.card, .stack-hold-ring, button, input, .tool-dock, .actions-panel, .history-panel, .game-bar, .side-panels, .card-menu, #viewer, #settings-menu'))) return;
  const zone = handCard || handView.over(event.clientX, event.clientY) ? 'hand' : event.target.closest('#battlefield') ? 'battlefield' : null;
  if (!zone) return;
  marquee = { x: event.clientX, y: event.clientY, box: null, zone, hits: new Set(), more: event.shiftKey && multiZone === zone ? new Set(multi) : new Set() };
});
document.addEventListener('pointermove', (event) => {
  if (!marquee) return;
  if (!marquee.box) {
    if (Math.hypot(event.clientX - marquee.x, event.clientY - marquee.y) < 6) return;
    marquee.box = document.createElement('div');
    marquee.box.className = 'marquee';
    document.body.append(marquee.box);
  }
  const left = Math.min(marquee.x, event.clientX); const top = Math.min(marquee.y, event.clientY);
  const right = Math.max(marquee.x, event.clientX); const bottom = Math.max(marquee.y, event.clientY);
  Object.assign(marquee.box.style, { left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px` });
  marquee.hits = new Set(marquee.more);
  for (const card of $(marquee.zone === 'hand' ? 'hand' : 'battlefield').querySelectorAll(':scope > .card')) {
    const r = card.getBoundingClientRect();
    const touches = r.width > 0 && r.left < right && r.right > left && r.top < bottom && r.bottom > top;
    if (touches) marquee.hits.add(card.dataset.uid);
    card.classList.toggle('selected', marquee.hits.has(card.dataset.uid)); // (shown at once; the page draws them again when the rectangle is let go)
  }
});
document.addEventListener('pointerup', () => {
  if (!marquee) return;
  const done = marquee;
  marquee = null;
  if (!done.box) return;
  done.box.remove();
  marqueeEnded = true;
  setTimeout(() => { marqueeEnded = false; }, 0);
  multi.clear();
  multiZone = done.zone;
  for (const uid of done.zone === 'battlefield' ? withWholePiles(done.hits) : done.hits) multi.add(uid);
  selected = null;
  say(multi.size > 1 ? (done.zone === 'hand' ? `${multi.size} cards picked.` : `${multi.size} cards picked.${keyHint()}`) : '');
  render();
});
document.addEventListener('click', (event) => {
  if (marqueeEnded) return;
  if (multi.size > 0 && game && event.target.isConnected && !event.target.closest('.card, button, a, input, select, textarea, summary, label, details, .side-panels, .card-menu, .spotlight, .marks-popover')) { multi.clear(); render(); }
  if (!selected || !game || !event.target.isConnected) return;
  if (event.target.closest('.card, button, a, input, select, textarea, summary, label, details, .side-panels, .card-menu, .spotlight, .marks-popover')) return;
  selected = null;
  render();
});

mountCardHover(document, { notesFor: (button) => { const uid = button.dataset.uid; const found = uid && game ? findCard(uid) : null; return found ? cardNotes(withDamage(found.card, game.turn)) : null; } }); // a larger picture of any card the pointer is on while Alt is held, with what its keywords, counters and state mean
// ---- the battlefield grid: drag and drop and Alt+arrow keys (the Auto-arrange button was taken out on 2026-11-14) (shared/board-grid.mjs, src/board-drag.js) ----
// A card dropped on a cell of your battlefield: from the hand it is played there (a taken cell is refused); from the battlefield it moves there, or swaps places with the card that is there.
// Attaching (2026-12-02): an Aura, Equipment or Fortification let go on a card it can go on is put behind it (shared/attach.mjs); what is attached follows its card.
const typeLineOf = (card) => card?.tt ?? lookup?.(card)?.t ?? '';
const attachable = (card) => attachKind(typeLineOf(card)) !== null;
const attaching = mountAttachUi({ board: () => $('battlefield'), kindOf: (uid) => attachKind(typeLineOf(findCard(uid)?.card)), typeOf: (uid) => typeLineOf(game?.zones.battlefield.find((c) => c.uid === uid)), enabled: () => true });
function dropOnBoard({ uid, from, col, row, whole = false, group = null }) {
  if (!game) return;
  const found = findCard(uid);
  if (!found || found.zone !== from) return;
  try {
    const host = attaching.take();
    if (host && host !== uid && !group && !whole) {
      const placed = from === 'battlefield' ? game : moveCard(game, uid, 'battlefield', { cell: { col, row } });
      const after = attachCard(placed, uid, host, attachable, { side: attachSide() });
      apply(() => after, `Attached ${found.card.n} to ${after.zones.battlefield.find((c) => c.uid === host)?.n ?? 'a card'}.`);
      return;
    }
    if (group && from === 'hand') { // the cards picked with Shift and a click in the hand: the one dragged is put where it was let go, the others on the next free cells
      const ordered = game.zones.hand.filter((card) => group.includes(card.uid)).map((card) => card.uid);
      multi.clear(); selected = null;
      // (the others first, each two columns and a row further up and to the left, so the one dragged is the last and on top: they overlap as the picture carried did)
      const behind = ordered.filter((each) => each !== uid);
      apply(() => moveCard(behind.reduce((next, each, k) => moveCard(next, each, 'battlefield', { cell: { col: Math.max(0, col - 2 * (behind.length - k)), row: Math.max(0, row - (behind.length - k)) } }), game), uid, 'battlefield', { cell: { col, row } }), `Played ${ordered.length} cards.`);
      return;
    }
    if (group && from === 'battlefield') { // the cards picked up with a rectangle, moved together: each keeps its place relative to the others
      const moved = placeGroup(game, group, uid, col, row);
      if (moved.moved === 0) return;
      apply(() => carryAttachments(game, moved.game, attachable), `Moved ${moved.moved} cards.`);
      return;
    }
    if (whole && from === 'battlefield') { // a whole pile (Shift while dragging, or the corner handle)
      const moved = placeStack(game, uid, col, row);
      if (moved.game === game) return;
      apply(() => carryAttachments(game, moved.game, attachable), `Moved the pile of ${moved.moved} ${found.card.n}.`);
      return;
    }
    if (from !== 'battlefield') { apply(() => moveCard(game, uid, 'battlefield', { cell: { col, row } }), from === 'hand' ? `Played ${found.card.n}.` : `Moved ${from === 'library' ? 'the top card of your library' : found.card.n} to the battlefield.`); return; }
    const result = placeCard(game, uid, col, row);
    result.game = carryAttachments(game, result.game, attachable);
    if (result.game === game) return; // dropped on its own cell
    const other = result.swapped ? result.game.zones.battlefield.find((card) => card.uid === result.swapped) : null;
    apply(() => result.game, other ? `Swapped ${found.card.n} with ${other.n}.` : `Moved ${found.card.n}.`);
  } catch (error) {
    say(error.message, true);
  }
}
// The same without a mouse: Alt and an arrow key move the selected card on your battlefield one cell (and swap with the card there).
function nudgeSelected(direction) {
  if (!game || !selected) return false;
  const found = findCard(selected);
  if (!found || found.zone !== 'battlefield') return false;
  const cell = boardCells(game).get(selected);
  const to = cell ? stepFrom(cell, direction) : null;
  if (!to) { say('That is the edge of the battlefield.'); return true; }
  dropOnBoard({ uid: selected, from: 'battlefield', col: to.col, row: to.row });
  return true;
}
document.addEventListener('keydown', (event) => {
  if (!event.altKey || event.ctrlKey || event.metaKey || event.target.closest?.('input, select, textarea')) return;
  const direction = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[event.key];
  if (direction && nudgeSelected(direction)) event.preventDefault();
});
// A card of yours dragged from the battlefield and let go over your hand goes back into the hand (a token that leaves the battlefield stops existing, like every other way of moving it).
function dropOnHand({ uid, from, x, picture, uids = null }) {
  if (!game || from === 'hand') return;
  const found = findCard(uid);
  if (!found || found.zone !== from) return;
  if (from === 'library') play('draw');
  const place = handView.holeFor(uid, x ?? 0, true); // the place that was open in the hand when it was let go
  handView.noteDrop(uid, picture); // the card starts from where its picture was let go and eases into its place
  if (from === 'battlefield' && Array.isArray(uids) && uids.length > 1) { // a whole pile or a group of picked cards: every card of it goes into the hand, one place after another from the place that was open
    apply(() => {
      let next = game; let at = place; let count = 0;
      for (const each of uids) {
        if (!next.zones.battlefield.some((c) => c.uid === each)) continue;
        const moved = moveCard(next, each, 'hand');
        count += 1;
        next = moved.zones.hand.some((c) => c.uid === each) && !anySortOn(handSort.sorts()) ? reorderHand(moved, each, at++) : moved; // (a token that leaves the battlefield stops existing)
      }
      if (count === 0) throw new Error('Nothing to move.');
      return next;
    }, `Moved ${uids.length} cards back to your hand.`);
    multi.clear();
    return;
  }
  apply(() => { const moved = moveCard(game, uid, 'hand'); return moved.zones.hand.some((c) => c.uid === uid) && !anySortOn(handSort.sorts()) ? reorderHand(moved, uid, place) : moved; }, // (a token that leaves the battlefield stops existing: there is nothing to put in its place)
     from === 'battlefield' ? `Moved ${found.card.n} back to your hand.` : `Moved ${from === 'library' ? 'the top card of your library' : found.card.n} to your hand.`);
}
// The piles and the command zone are places a card can be taken from (the top card of the library, the graveyard or the exile, or a card of the command zone) and dropped on (frontend/src/board-drag.js).
function zoneSource(target) {
  if (!game || !(target instanceof Element)) return null;
  const viewed = target.closest('#viewer .card'); // (Kevin, 2026-12-02) a card in the library, graveyard or exile window can be dragged onto the table; the window fades while it is carried
  if (viewed) { const found = findCard(viewed.dataset.uid); return found && !['battlefield', 'hand'].includes(found.zone) ? { button: viewed, uid: found.card.uid, from: found.zone, outside: viewed.closest('.viewer-window') } : null; }
  const stack = target.closest('.pile-stack');
  if (stack) {
    const zone = stack.dataset.zone;
    const top = ['library', 'graveyard', 'exile'].includes(zone) ? game.zones[zone][0] : null; // the top of the library is its first card; of the graveyard and the exile, the newest
    if (!top) return null;
    return { button: stack, uid: top.uid, from: zone, picture: zone === 'library' ? cardBackUrl('small') : null };
  }
  const slot = target.closest('#command .card');
  return slot ? { button: slot, uid: slot.dataset.uid, from: 'command' } : null;
}
function pileAt(x, y) {
  // (entry 444: hand cards up to 200%) a big hand reaches over the piles; its own cards do not hide a pile from a card carried over it, so the first thing under the point that is not part of the hand counts
  const element = document.elementsFromPoint(x, y).find((e) => !e.closest('#hand, .hand-lift-layer'));
  const stack = element?.closest?.('.pile-stack');
  if (stack?.dataset.zone) return { zone: stack.dataset.zone, element: stack };
  const slot = element?.closest?.('.cmd-slot'); // a commander can be put in either slot of the command zone; each slot is its own place to drop on (there is no larger box round both: Kevin, 2026-11-13)
  return slot ? { zone: 'command', slot: Number(slot.dataset.slot), element: slot } : null;
}
function dropOnPile({ uid, from, to, slot = null, element = null, flying = null, uids = null, whole = false }) {
  const found = game ? findCard(uid) : null;
  if (found && to === 'command' && from !== 'command' && (uids ?? [uid]).some((each) => !mayEnterCommand(game, findCard(each)?.card))) { // only the deck's commanders go in the command zone (entry 402): the card goes back, with a note on it
    flying?.remove(); render(); say(NOT_A_COMMANDER, true);
    for (const each of uids ?? [uid]) if (!mayEnterCommand(game, findCard(each)?.card)) cardNodes.flash(each, NOT_A_COMMANDER_TOAST);
    return;
  }
  if (found && uids && from === 'hand' && uids.length > 1 && ZONE_WORDS[to]) { // a group of picked cards of the hand let go over a pile: they all go there (to the library: on top, the first card of the hand highest)
    const ordered = game.zones.hand.filter((card) => uids.includes(card.uid)).map((card) => card.uid);
    const action = groupAction(to === 'library' ? 'group:top' : `group:${to}`, ordered, { order: ordered });
    flying?.remove();
    multi.clear(); selected = null;
    if (action) apply(() => action.run(game), action.message);
    return;
  }
  if (found && uids && from === 'battlefield' && uids.length > 1 && ZONE_WORDS[to] && to !== 'battlefield') { // a whole pile of the battlefield, or picked cards of it, let go over a pile: every card goes there (Kevin, 2026-11-24: only the top card went; List 9, 2026-12-05: the same for picked cards)
    const moving = uids.filter((each) => game.zones.battlefield.some((card) => card.uid === each));
    if (flying) { flyAway(flying, element ?? $(`pile-${to}`)); droppedOnPile = true; }
    selected = null; multi.clear();
    apply(() => moving.reduce((g, each) => moveCard(g, each, to, to === 'command' ? {} : { position: 'top' }), game), whole ? `Moved the pile of ${moving.length} ${found.card.n} to ${ZONE_WORDS[to]}.` : `Moved ${moving.length} cards to ${ZONE_WORDS[to]}.`);
    return;
  }
  if (found && to === 'command' && (slot === 1 || slot === 2)) commandSlots.set(uid, slot);
  if (found && from === 'command' && to === 'command') { flying?.remove(); render(); say(slot ? `Put ${found.card.n} in command zone slot ${slot}.` : ''); return; } // (moved from one slot to the other)
  if (!found || found.zone !== from || from === to || !ZONE_WORDS[to]) { flying?.remove(); return; }
  if (flying) { flyAway(flying, element ?? $(`pile-${to}`)); droppedOnPile = true; } // the picture carried flies into the pile (and no ghost for it)

  if (from === 'library' && to === 'hand') play('draw');
  const name = from === 'library' ? 'the top card of your library' : found.card.n;
  apply(() => moveCard(game, uid, to, to === 'command' ? {} : { position: 'top' }), `Moved ${name} to ${ZONE_WORDS[to]}.`);
}
// Your hand as a fan: the page draws the cards, the hand view places them and shows their mana costs; a card of the hand dragged within it opens a gap and is put there when let go.
const handView = mountHand({ container: $('hand'), restHidden: restHiddenIn($('hand')), costOf: (uid) => { const card = game?.zones.hand.find((c) => c.uid === uid); const known = card ? lookup?.(card) : null; return known?.m ?? ''; } });
function reorderInHand({ uid, x, picture }) {
  if (!game || !game.zones.hand.some((c) => c.uid === uid)) return;
  const to = handView.holeFor(uid, x); // the place it was last shown over
  if (anySortOn(handSort.sorts())) { handView.noteDrop(uid, picture); pins.set(uid, to); render(); say('Pinned until the sorts change.'); return; } // (in a sorted hand a card moved by hand is pinned there)
  handView.noteDrop(uid, picture); // the card starts from where its picture was let go and eases into its place
  const next = reorderHand(game, uid, to);
  if (next === game) { handView.arrange(); return; }
  apply(() => next, '');
}
// The sort buttons are in the bar under the hand, the order of the card types is in Settings (src/hand-sort-ui.js).
// "Sort" (the Auto button off): the hand is put in the order the buttons say, once. The cards ease to their new places; cards drawn later are not sorted until it is pressed again.
function sortNow() {
  if (!game) return;
  const sorts = handSort.buttons();
  if (!anySortOn(sorts)) { say('Pick a sort first.'); return; }
  const hand = game.zones.hand;
  const sorted = sortHand(hand, sorts, { typeOrder: handSort.typeOrder(), colorOrder: handSort.colorOrder(), landOrder: handSort.landOrder(), info: (card) => lookup?.(card) ?? null });
  if (sorted.every((card, index) => card.uid === hand[index].uid)) { say('The hand is already in that order.'); return; }
  pins.clear();
  apply(() => { let next = game; sorted.forEach((card, index) => { next = reorderHand(next, card.uid, index); }); return next; }, 'Sorted the hand.');
  hopHand();
}
const handSort = createHandSort({ onSortNow: sortNow, onChange: () => { if (!anySortOn(handSort.sorts())) keepShownOrder(); pins.clear(); if (game) { render(); if (anySortOn(handSort.sorts())) hopHand(); } } }); // (changing the sorts lets the cards moved by hand go back to being sorted)
handSort.mountButtons(handView.bar);
// The menu of the hand (Kevin, 2026-11-15): an arrow next to the hand count, or a right-click on the bar. Mulligan, Shuffle hand into library, Discard X at random, Discard hand (shared/hand-menu.mjs).
function openHandMenu(where) {
  if (!game) return;
  const caret = $('hand-caret');
  caret?.setAttribute('aria-expanded', 'true');
  openCardMenu({ title: 'Your hand', items: handMenuItems(game.zones.hand.length), x: where.x, y: where.y, returnFocus: where.element, toggleOn: caret, avoid: where.avoid ?? null, onPick: pickFromHandMenu, onClose: () => caret?.setAttribute('aria-expanded', 'false') });
}
function pickFromHandMenu(id, amount) {
  handView.clearLift(); // the card under the pointer was lifted: let it go now, the hand is about to change
  if (id === 'mulligan') { doMulligan(); return; }
  if (id === 'viewhand') { openPile('hand'); return; } // (Kevin, 2026-11-28)
  const group = moveAllGroupId(id); // "Move all to": the whole hand, like the menu of picked cards (the library lines ask for the order first)
  if (group) { pickFromGroupMenu(group, game.zones.hand.map((card) => card.uid)); return; }
  const action = handAction(id, amount);
  if (!action) return;
  if (id === 'shuffleinto') play('shuffle');
  apply(() => action.run(game), action.message);
}
{
  const handCaret = document.createElement('button');
  handCaret.type = 'button';
  handCaret.className = 'pile-caret hand-caret';
  handCaret.id = 'hand-caret';
  handCaret.setAttribute('aria-haspopup', 'menu');
  handCaret.setAttribute('aria-expanded', 'false');
  handCaret.setAttribute('aria-label', 'Hand options');
  handCaret.title = 'Hand options';
  handCaret.innerHTML = '<svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true"><path d="M1 3l4 4 4-4z"/></svg>';
  handCaret.addEventListener('click', () => { if (handCaret.getAttribute('aria-expanded') === 'true') { closeCardMenu(); return; } const box = handCaret.getBoundingClientRect(); openHandMenu({ x: box.left, y: box.bottom + 4, element: handCaret, avoid: box }); }); // (the bar is at the bottom of the window: with no room below, the menu opens above it, exactly, and never over the arrow)
  handView.bar.querySelector('.hand-count').after(handCaret);
  handView.bar.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    const fromKeyboard = event.clientX === 0 && event.clientY === 0;
    const box = event.currentTarget.getBoundingClientRect();
    openHandMenu({ x: fromKeyboard ? box.left + box.width / 2 : event.clientX, y: fromKeyboard ? box.top : event.clientY, element: handCaret });
  });
}
handSort.mountOrders($('hand-order-settings'));
mountViewerReorder({ root: $('viewer'), isEnabled: () => Boolean(game), onMove: (uid, target, after) => { // (Kevin, 2026-12-02) a card dragged within a pile window changes its place in the pile
  const found = findCard(uid); const other = findCard(target);
  if (!found || !other || found.zone !== other.zone || found.zone === 'hand') return;
  const list = game.zones[found.zone]; const from = list.findIndex((card) => card.uid === uid); let to = list.findIndex((card) => card.uid === target) + (after ? 1 : 0); if (from < to) to--;
  apply(() => reorderZone(game, uid, to), `Moved ${found.card.n} in ${ZONE_WORDS[found.zone] ?? found.zone}.`);
} });
mountBoardDrag({ board: () => $('battlefield'), snapOn: snapToCards, followersOf: (uid) => (game ? attachmentsOf(game.zones.battlefield, uid, attachable).map((card) => card.uid) : []), onDrop: dropOnBoard, groupOf: (uid) => (multi.size > 1 && multi.has(uid) ? [...multi] : null), hand: () => $('hand-section'), onDropHand: dropOnHand, onHandOver: (over) => handView.carry(over), onReorderHand: reorderInHand, handZone: () => handView.zone(), handHit: (x, y) => handView.over(x, y), zoneSource, pileAt, onDropPile: dropOnPile, isEnabled: () => Boolean(game) });

$('new-game').addEventListener('click', async () => { if (await askConfirm({ title: 'Start a new game?', message: 'This one will be lost.', confirmLabel: 'New game', returnFocus: $('new-game') })) { play('shuffle'); deal({ pause: SHUFFLE_PAUSE_MS }); } });
// the life total is the number itself: click, right-click, Shift for 5, hold to set (src/life-control.js)
// (the life sits in your console since the redesign; a - and a + beside the number)
for (const [id, sign] of [['life-minus', -1], ['life-plus', 1]]) $(id).addEventListener('click', (event) => apply(() => adjustLife(game, sign * (event.shiftKey ? 5 : 1)), ''));
mountLifeControl({ button: $('life'), say, onDelta: (delta) => apply(() => adjustLife(game, delta), ''), onSet: (value) => apply(() => adjustLife(game, value - game.life), `Life is ${value}.`) });
for (const zone of ['graveyard', 'exile', 'sideboard']) $(`pile-${zone}`).addEventListener('click', () => togglePile(zone)); // (the library is opened from its menu: View library, Kevin 2026-11-15)
$('retry').addEventListener('click', start);
document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && (selected || multi.size > 0)) { selected = null; multi.clear(); if (game) render(); } });

start();
