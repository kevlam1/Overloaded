// The table page, where a started match is played at /table/CODE. It shows who is at the table and plays YOUR game: the same
// moves as the solo table (shared/zones.mjs), but every move is also saved to the live database, only the pieces it changed
// (shared/game-sync.mjs): your hand and library in your private branch (nobody else can read it), the rest in your public one.
// A refresh puts you back at the game you left. Other players' boards are shown beside it, live and read-only (their public
// zones only: shared/game-sync.mjs readPublic). All database calls live in ../../src/db.js.
import { mountSnapSetting, snapToCards } from '../../src/snap-setting.js';
import { pickClick, isMacPlatform as isMacForPick } from '../../../shared/platform-keys.mjs';
import '../../src/tooltip.js'; // (styled hover tips in place of the browser's own)
import { mountLookSettings } from '../../src/look-settings.js';
import { showClosedTable } from '../../src/closed-table.js';
import { setMyColor } from '../../src/accent.js';
import { commanderBurst, sortHop, mountEffectSettings, turnSweep, stepSweep, cardPlace, cardExitsShown, MAX_EXITS, winBurst } from '../../src/vfx.js';
import { cardExits } from '../../../shared/card-exits.mjs';
import { commanderArrivals } from '../../../shared/effects.mjs';
import { handoffStep, stepSeen } from '../../../shared/turn-handoff.mjs';
import { zoneSounds, stackSounds, combatSounds } from '../../../shared/table-sounds.mjs';
import { gameOverState, gameOverWords, newRecap, noteRecap, endRecap, reopenRecap, recapView, readRecap, RECAP_KEY } from '../../../shared/match-recap.mjs';
import { showGameOver, hideGameOver, showRecap } from '../../src/recap.js';
import { isMonarchToken, monarchTokens, monarchHolder, monarchMarkChange } from '../../../shared/monarch.mjs';
import { isDayNightToken, dayNightTokens } from '../../../shared/day-night.mjs';
import { dayNightWatcher } from '../../src/day-night.js';
import { askConfirm } from '../../src/confirm-box.js';
import { poke, watchPokes, sendMove, watchInbox, clearMove, sendEffect, watchEffects, clearSentEffect, markDead, askToSee, watchAsks, answerAsk, watchShown, closeShown, rejoinTable, watchMembers, watchMeta, watchPresence, watchServerOffset, watchConnection, startPresence, heartbeat, watchActivity, saveGame, writeShared, loadGame, watchPublic, saveStack, watchStack, savePlaneMove, clearPlaneEntries, watchPlane, setCarry, armCarry, watchCarry, concede, endMatch, leaveTable, takeOverHost } from '../../src/db.js';
import { startKeepAlive } from '../../src/keep-alive.js';
import { makeSafeStore } from '../../src/safe-store.js';
import { cardBackUrl } from '../../../shared/card-image.mjs';
import { play, playYourTurn, playVictory, mountSoundSettings, playMoveSounds } from '../../src/sound.js';
import { placesOf, glideFrom } from '../../src/gather-glide.js';
import { mountTargetArrows } from '../../src/target-arrows.js';
import { readArrows, addArrow, readTarget, arrowsFrom, targetKey } from '../../../shared/target-arrows.mjs';
import { readAttacks, packAttacks, declareAttack, stillAttacking, combatLanes, attackTaps, untapOnStop, tapWords } from '../../../shared/combat.mjs';
import { mountAttackTapSetting, attackTapsOn } from '../../src/attack-tap-setting.js';
import { mountCombatLanes } from '../../src/combat-lanes.js';
import { mountTurnClock } from '../../src/turn-clock.js';
import { mountPileStyle } from '../../src/pile-style.js';
import { mountPtSetting } from '../../src/pt-setting.js';
import { mountAttachSetting, attachSide } from '../../src/attach-setting.js';
import { mountCdLifeSetting, cdHitsLife } from '../../src/cd-life-setting.js';
import { mountHalfTurnSetting } from '../../src/half-turn-setting.js';
import { mountManaPool } from '../../src/mana-pool.js';
import { mountTapMana, mountLandManaSetting } from '../../src/tap-mana.js';
import { mountCastGlow, mountCastGlowSetting } from '../../src/cast-glow.js';
import { mountPileViewer } from '../../src/pile-viewer.js';
import { mountSettingsMenu } from '../../src/settings-menu.js';
import { keybinds } from '../../src/keybinds.js';
import { makeKeyHints, mountKeyHintsSetting } from '../../src/key-hints.js';
import { mountKeybindSettings } from '../../src/keybind-settings.js';
import { mountRailSlim } from '../../src/rail-slim.js';
import { mountPileStack } from '../../src/pile-stack.js';
import { mountCommandZone, drawEmblemCounts, drawOtherSlots } from '../../src/command-zone.js';
import { autoTax, taxAction, taxEntries, otherCommandSlots, COMMANDER_TAX_PUBLISHED, TAX_PER_CAST } from '../../../shared/commander-zone.mjs';
import { pileMenuItems, pileAction } from '../../../shared/pile-menu.mjs';
import { revealMenuItems, commanderColors } from '../../../shared/library-reveal.mjs';
import { runLibraryLine } from '../../src/library-reveal-ui.js';
import { mountAltModeSetting, mountCardHover, bigPictureShown } from '../../src/card-hover.js';
import { mountMarksPop, mountMarksPopSetting } from '../../src/marks-pop.js';
import { mountStackFloat, mountStackFloatSetting } from '../../src/stack-float.js';
import { priorityDots } from '../../../shared/stack-float.mjs';
import { cardNotes } from '../../../shared/card-notes.mjs';
import { mountBoardDrag } from '../../src/board-drag.js';
import { mountHand } from '../../src/hand-view.js';
import { createSpotlight } from '../../src/spotlight.js';
import { canPing, makePing, newPings, pingSentence, readPing, closedPing, seenBy } from '../../../shared/ping.mjs';
import { createDealer, SHUFFLE_PAUSE_MS } from '../../../shared/deal-sequence.mjs';
import { loadCardList } from '../../src/card-list.js';
import { makeCardNodes, sharpenPicture, setDamageTurn } from '../../src/card-nodes.js';
import { withDamage, damageOn } from '../../../shared/damage.mjs';
import { mountMarksPanel } from '../../src/marks-panel.js';
import { openCardMenu, closeCardMenu, menuKey } from '../../src/card-menu.js';
import { mountFacing } from '../../src/facing.js';
import { loadTokens } from '../../src/token-data.js';
import { openTokenPicker } from '../../src/token-picker.js';
import { mountCounterChips } from '../../src/counter-chips.js';
import { mountLifeControl } from '../../src/life-control.js';
import { restHiddenIn, mountHandRestSetting } from '../../src/hand-rest.js';
import { mountHandSizeSetting, setHandSizeView } from '../../src/hand-size.js';
import { createCounterPanel } from '../../src/counter-panel.js';
import { createTrackerWindow } from '../../src/trackers.js';
import { enterDungeon, enterRoom, completeDungeon, leaveDungeon, setRingBearer, dungeonOf, readTracker, trackersWanted, withTrackerTokens, initiativeTokens } from '../../../shared/trackers.mjs';
import { mountFloatingBar } from '../../src/floating-bar.js';
import { mountHistoryBar } from '../../src/history-bar.js';
import { mountStackWindow } from '../../src/stack-window.js';
import { createToolDocks } from '../../src/tool-dock.js';
import { summarizeBoard } from '../../../shared/board-summary.mjs';
import { tableColors, colorValue, inkOn } from '../../../shared/player-colors.mjs';
import { PLANE_COLS, PLANE_ROWS, HOME_COLS, HOME_ROWS, homeOf, facingOf, cornerOf, pilesOf, pilesNear, underPiles, emptyHomes, readPlaneEntry, planeCell, homeCell, entryFor, runOnPlane, MAX_X, MAX_Y } from '../../../shared/plane.mjs';
import { mountPlaneCamera } from '../../src/plane-camera.js';
import { mountPlaneDrag } from '../../src/plane-drag.js';
import { emptyUndo, remember, canUndo, takeBack, undoWords } from '../../../shared/undo.mjs';
import { readPhase, phaseIn, phaseRecord, nextStep, PHASES, LAST_PHASE } from '../../../shared/phase.mjs';
import { mountPhaseStrip } from '../../src/phase-strip.js';
import { mountTurnPiece } from '../../src/turn-piece.js';
import { showHelpOnce, mountHelpSettings } from '../../src/view-help.js';
import { showFirstReveal } from '../../src/first-reveal.js';
import { askNumber } from '../../src/number-box.js';
import { openCardAdder } from '../../src/card-adder.js';
import { mountPlayersPanel } from '../../src/players-panel.js';
import { holdPress } from '../../src/hold-press.js';
import { packStack, readStack } from '../../../shared/stack-sync.mjs';
import { describeMove, makeEntry, slotFor as logSlotFor, lastK, mergeHistory } from '../../../shared/live-history.mjs';
import { drawPause } from '../../../shared/draw-pace.mjs';
import { createHandSort } from '../../src/hand-sort-ui.js';
import { sortHand, anySortOn, applyPins } from '../../../shared/hand-sort.mjs';
import { handMenuItems, handAction, moveAllGroupId } from '../../../shared/hand-menu.mjs';
import { takeMulligan, readMulligan, keepHand } from '../../../shared/mulligans.mjs';
import { mainDeckCount, readSavedDeck } from '../../../shared/deck-preview.mjs';
import { mountOpeningHand } from '../../src/opening-hand.js';
import { mountCamera, PAN_MS, GLIDE_MS } from '../../src/match-intro.js';
import { handGroupItems, groupAction, needsOrder } from '../../../shared/group-menu.mjs';
import { openOrderWindow } from '../../src/order-window.js';
import { mountViewerReorder } from '../../src/viewer-reorder.js';
import { mountAutoTaxSetting, autoTaxOn } from '../../src/auto-tax-setting.js';
import { applyScry, topCards } from '../../../shared/scry.mjs';
import { openScryWindow } from '../../src/scry-window.js';
import { openDiceWindow, showRoll, announce } from '../../src/dice.js';
import { setLook, watchLooks } from '../../src/db.js';
import { looksOf, lookStyleText, readLook } from '../../../shared/look.mjs';
import { pictureFromFile, myLook, keepMyLook, othersLookOn, mountOthersLookSwitch, mountMatSetting } from '../../src/look-pictures.js';
import { openChatWheel, chatBubble, speakChat, mountChatWheelSetting } from '../../src/quick-chat.js';
import { chatText, chatLine, newSays } from '../../../shared/quick-chat.mjs';
import { priorityRound, asksMe, roundWords, nextAboveAnswers } from '../../../shared/priority.mjs';
import { rollText, newRolls } from '../../../shared/dice.mjs';
import { attachKind, attachCard, attachPlace, attachmentsOf, carryAttachments } from '../../../shared/attach.mjs';
import { mountAttachUi } from '../../src/attach-ui.js';
import { flyAway, flyDraw, shuffleAnimation, gatherIntoPile, reducedMotion } from '../../src/card-fly.js';
import { menuItems, menuAction, turnLabel, turnMessage, playBackLabel, PLAY_BACK_ZONES, noUntapLabel, sickLabel, untapMessage } from '../../../shared/card-menu.mjs';
import { marksSentence, markClick, printedOf, statsOf } from '../../../shared/marks.mjs';
import { nextSeatAfter, currentTurn, passAction, takeBackAction, canTakeBack, turnToStart, whoseWords, turnWords } from '../../../shared/turn-order.mjs';
import { chipEntries, stepAction, commanderDamageSeatsFor, counterPanelRows, damageHitsLife, lifeForDamage } from '../../../shared/player-counters.mjs';
import { presenceStatus, presenceText, ownConnectionText, hostIsGone } from '../../../shared/presence.mjs';
import { tableCodeFromPath } from '../../../shared/lobby-link.mjs';
import { seatDeckText, defaultDeckFor, hasConceded, isMarkedDead } from '../../../shared/lobby-deck.mjs';
import { LIBRARY_KEY, LEGACY_KEY, readLibrary } from '../../../shared/deck-library.mjs';
import { makeLookup } from '../../../shared/card-lookup.mjs';
import { openCardDetails } from '../../src/card-details.js';
import { makeRulesLoader } from '../../src/card-rules.js';
import { makeRulingsLoader } from '../../src/card-rulings.js';
import { friendlyMessage } from '../../../shared/friendly-error.mjs';
import { askText, askTag } from '../../src/text-box.js';
import { openNoteEditor } from '../../src/note-editor.js';
// "Add counter" (flying, stun, a typed name) on the live table: on once Kevin has pasted backend/database.rules.json with named counters (2026-11-29) and check-live-rules confirms it;
// before that the database refuses a named counter, and a refused save can lose the whole battlefield write.
const NAMED_COUNTERS_LIVE = true; // (Kevin pasted the rules 2026-11-29: check-live-rules 148 of 148)
import { slugOf, counterLabel } from '../../../shared/counter-catalog.mjs';
import { showLife, lifeMenuItems, lifeChanges, lifeWords } from '../../../shared/life-moves.mjs';
import { makeAsk, readAsks, makeShown, makeRefusal, readShown } from '../../../shared/peek.mjs';
import { showPeek } from '../../src/peek-window.js';
import { parseLife } from '../../../shared/life-input.mjs';
import { changePlayerCounter, NOTEPAD_ID, noteLook, createNotepad, editNotepad, MAX_NOTEPAD_TEXT, gatherCards, mayEnterCommand, NOT_A_COMMANDER, NOT_A_COMMANDER_TOAST, withDeckCommanders, MAX_LIFE, rotateCard, reorderZone, canDelete, deleteCard, setNote, changeCounter, addCard, changeCommanderDamage, setFaceDown, makeGame, draw, moveCard, shuffleLibrary, setTapped, turnOver, untapAll, beginTurn, adjustLife, boardCells, settleBoard, isLandCard, placeCard, placeStack, placeGroup, arrangeBoard, zoneCounts, reorderHand, createToken, createEmblem, effectOnCards, endEffects, setEffect } from '../../../shared/zones.mjs';
import { gameWrites, joinGame, readPublic, SERVER_TIME, taxToStore, withoutEffects } from '../../../shared/game-sync.mjs';
import { withLiveEffects, addEffect, effectWords } from '../../../shared/end-of-turn.mjs';
import { isPermissionDenied } from '../../../shared/permission-error.mjs';
import { placeAll, stepFrom, setBoardSize, anchorAtPoint, BOARD_ROWS, CARD_COLS, CARD_ROWS } from '../../../shared/board-grid.mjs';
import { openCounterPicker } from '../../src/counter-picker.js';
import { wholePiles, snapToStack } from '../../../shared/stacks.mjs';
const PLANE_SNAP = 6; // (2026-12-03 feedback) how near, in cells, a card let go on the Shared view's table must be to a pile it could join (9, then 7, then 6 on 2026-12-04: the same as elsewhere)

const $ = (id) => document.getElementById(id);
const store = makeSafeStore();
const TABLE_DECK_KEY = 'overloaded.tableDeck'; // { code, id }: the deck brought to that table (the lobby writes it)
let endingMatch = false; // true while this host's End match is being written
let keepAlive = null; // (startKeepAlive's handle, once this page is at its table)
let closedReason = null; // 'age' or 'idle' once the table has closed
// The news line (hidden during a game) and, once the history bar exists, its Messages tab (Kevin, 2026-11-21)
let noteMessage = null;
const say = (message, isError = false) => { $('status').textContent = message; $('status').classList.toggle('error', isError); noteMessage?.(message, { error: isError }); };
const formatTime = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const ZONE_WORDS = { library: 'your library', hand: 'your hand', battlefield: 'the battlefield', graveyard: 'your graveyard', exile: 'exile', command: 'the command zone', sideboard: 'your sideboard' };

function make(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}

let tableCode = null;
let myUid = null;
let members = {};
let lookBranch = null; // everyone's sleeve and playmat as stored (tables/{code}/look): applyLooks
let mySleeve = null; // my sleeve as stored, for the back in the draw and shuffle animations (myBack)
let presence = {};
let meta = null;
let host = null;
let serverOffset = null; // until the database's clock is known, no one is judged disconnected

// ---- who is at the table ----
function renderMatchState() {
  if (meta === null) { $('match-state').textContent = ''; return; }
  $('match-state').textContent = meta.status === 'playing'
    ? 'The match is on.'
    : 'The match has not started, or the host ended it. Go back to the lobby to get ready.';
}

let playersPanel = null; // the Players tool (mounted further down, with the other tools)
function renderPlayers() {
  const list = $('players');
  list.replaceChildren();
  const now = serverOffset === null ? null : Date.now() + serverOffset;
  // Names and commanders come from other people's browsers, so they are put in as text, never as markup.
  for (const [uid, member] of Object.entries(members).sort((a, b) => Number(a[1].seat) - Number(b[1].seat))) {
    const item = document.createElement('li');
    const deckText = seatDeckText(member);
    item.textContent = `Seat ${member.seat}: ${member.name}${uid === host ? ' (host)' : ''}${deckText ? `, ${deckText}` : ''}${hasConceded(member, meta) ? ' (conceded)' : ''}`;
    item.dataset.uid = uid;
    const words = presenceText(presenceStatus(presence[uid], now));
    if (words) {
      const note = document.createElement('span');
      note.className = 'presence';
      note.textContent = words;
      item.append(' ', note);
    }
    list.append(item);
  }
  // The match buttons: only while the match is on; only the host can end it; a concession cannot be taken back.
  $('match-actions').hidden = meta?.status !== 'playing' || myUid === null;
  $('end-match').hidden = host !== myUid;
  $('concede').disabled = hasConceded(members[myUid], meta);
  // A host gone for 5 minutes mid-match can be taken over here too (Kevin, 2026-11-24: it was only on the lobby page, which a match never shows). Same test as the database rule.
  const canTakeOver = meta?.status === 'playing' && Boolean(host) && host !== myUid && Boolean(members[myUid]) && hostIsGone(presence[host], now);
  $('take-over').hidden = !canTakeOver;
  if (canTakeOver && !takeOverSaid) say('The host left. Take over in Settings > Game.', true);
  takeOverSaid = canTakeOver;
  renderStatuses(now);
  renderPlayersPanel();
}
// Other players' connection and concession, shown on their seat and in the Players panel (they were only in the hidden list above); drawn when presence changes and when the seats are drawn
function renderStatuses(now = serverOffset === null ? null : Date.now() + serverOffset) {
  for (const [uid, panel] of opponents) {
    const words = statusWords(uid, now);
    panel.statusTag.textContent = words.short;
    panel.statusTag.title = words.long;
    panel.statusTag.hidden = !words.short;
  }
}
let takeOverSaid = false;
// Short words for another player's state: conceded first, then their connection (the full sentence is the tooltip)
function statusWords(uid, now = serverOffset === null ? null : Date.now() + serverOffset) {
  if (hasConceded(members[uid], meta)) return { short: 'Conceded', long: 'Conceded this match' };
  if (isMarkedDead(members[uid], meta)) return { short: 'Dead', long: 'Marked as dead: turns skip them' }; // (log entry 424)
  const status = presenceStatus(presence[uid], now);
  if (status.state === 'reconnecting') return { short: 'Reconnecting...', long: presenceText(status) };
  if (status.state === 'disconnected') return { short: `Away ${status.minutes} min`, long: presenceText(status) };
  return { short: '', long: '' };
}

// ---- your game ----
// The card list (what the table knows of a card's type) is loaded once and shared by your game and the other players' boards.
let lookupLoad = null;
let listCards = null; // the card list itself, kept for the dungeons in Create token (shared/trackers.mjs withTrackerTokens; the lookup already holds these same objects)
function lookupReady() {
  lookupLoad ??= loadCardList().then((cards) => { listCards = cards; return makeLookup(cards); }).catch((error) => { lookupLoad = null; throw error; });
  return lookupLoad;
}
const rulingsLoader = makeRulingsLoader();
const rulesLoader = makeRulesLoader();
let lookup = null;
let game = null; // your game as you see it now
let lastSaved = null; // the game as the database has it (null: nothing saved for this match yet)
let begun = false; // the game is being set up or is on
let saving = Promise.resolve();
let selected = null; // the uid of the selected card
let deckEnd = null; // the first uid that is not a card of the deck (the game's nextUid right after makeGame): only cards from there on, tokens and emblems can be deleted
let modifyOpen = false; // the counters and power/toughness panel is shown (from Modify, in the card menu or the selected-card buttons)
let viewing = null; // the pile being looked at: 'library', 'graveyard', 'exile' or 'sideboard'
let viewBottom = false; // the cards shown are the bottom few of the library, not the top
let viewTop = null; // when only the top few cards of the library are being looked at: how many
let viewReveal = false; // the cards in the viewer are the top cards of the library being revealed (Reveal top X): the window says so (only you see them: a reveal to the table is not built)
let multiZone = null; // the zone the picked cards are in ('battlefield' for a rectangle, 'hand' for Shift and a click), as on the solo table
// Other players' cards picked in the Shared view (List 9: "Be able to select multiple cards of other players"; Kevin: "Moving okay too", log entry 430), as owner|uid: every
// player's cards are numbered from c1, so the owner comes first. Kept apart from multi (your own cards), so nothing that acts on your cards can reach theirs. E or Q taps them
// all, dragging one moves them all, and a drop on their owner's pile sends them all there.
const theirPicked = new Set();
const pickKey = (owner, uid) => `${owner}|${uid}`;
const theirPickedCards = () => [...theirPicked].map((key) => { const at = key.indexOf('|'); return { owner: key.slice(0, at), uid: key.slice(at + 1) }; });
const theirButton = (owner, uid) => document.querySelector(`.plane-layer[data-owner="${owner}"] > .card[data-uid="${uid}"]`);
const multi = new Set(); // the uids of the picked cards (E, Q and F act on all of them; a right-click on picked hand cards opens the group menu; dragging one carries all)
const peeking = new Set(); // uids of two-sided cards in the hand shown on their back face (only a look, for you: nothing changes in the game)
let topRevealed = false; // "Play with top revealed": the top card of your library is shown face up on YOUR pile (only for you: the others see a library, not its top card)
const commandSlots = new Map(); // uid -> 1 or 2: the command slot a commander was dragged into (not saved)
// What a player has on them (src/counter-chips.js, shared/player-counters.mjs): chips next to the life total, and a right-click on the life area adds or removes any counter the database accepts, and commander damage from each seat that has a commander.
// Your counters: the arrow under the life total and a right-click on it open ONE panel (src/counter-panel.js) of buttons that work like the mana tracker's: commander damage from each
// seat's commander, then poison and the rest, then the marks; your own chips can be clicked the same way (2026-12-04 feedback).
const damageSeats = () => commanderDamageSeatsFor(members, game?.cd, meta?.format);
const seatNames = () => Object.fromEntries(damageSeats().map(({ seat, name }) => [seat, name]));
const stepCounter = (id, delta) => { if (!game) return; const action = stepAction(id, delta, game, { live: true, names: seatNames(), lifeToo: cdHitsLife() }); if (action) apply(() => action.run(game), action.message); };
const lifeChips = mountCounterChips($('life-chips'), { onStep: stepCounter, onOpen: () => trackerWindow.open() });
const counterPanel = createCounterPanel({
  anchor: $('life-counters'),
  groups: () => (game ? counterPanelRows(game, { live: true, seats: damageSeats(), me: myUid, flags: true }) : []),
  onStep: stepCounter,
});
// Another player's counters, changed by me (List 9; Kevin, 2026-12-05: "Other people can change my counters yes", log entry 425): the same panel, built from what their page stored,
// without commander damage (that has its own chips). A change writes their counters; their page takes it in (adoptRemoteChanges).
let theirCounters = null; // the uid whose counters the panel shows
const theirPc = () => { const stored = theirCounters ? publicAll[theirCounters]?.pc : null; return stored && typeof stored === 'object' ? Object.fromEntries(Object.entries(stored).filter(([, v]) => Number.isSafeInteger(v) && v > 0)) : {}; };
const otherCounterPanel = createCounterPanel({
  anchor: null,
  groups: () => (theirCounters ? counterPanelRows({ pc: theirPc(), cd: {}, life: 0, zones: {} }, { live: true, seats: [], me: theirCounters, flags: true }).filter((group) => group.rows.length) : []),
  onStep: (id, delta) => {
    const uid = theirCounters;
    if (!uid || !tableCode) return;
    const action = stepAction(id, delta, { pc: theirPc(), cd: {}, life: 0, zones: {} }, { live: true });
    if (!action) return;
    const pc = action.run({ pc: theirPc(), cd: {}, life: 0, zones: {} }).pc ?? null;
    writeShared(tableCode, { [`public/${uid}/pc`]: pc && Object.keys(pc).length ? pc : null }).then(() => { say(`${members[uid]?.name ?? 'Their'}: ${action.message}`); otherCounterPanel.update(); }).catch((error) => say(`Not changed (${friendlyMessage(error)}).`, true));
  },
  onClose: () => { theirCounters = null; },
});
// The Dungeon and Ring window (src/trackers.js, shared/trackers.mjs; Kevin, 2026-12-09, log entry 485). My dungeon and Ring-bearer are game.tr (public/{uid}/tr: everyone
// sees it); the initiative and the Ring's level are my player counters. Taking the initiative takes it off everyone else, written to their counters as the panel above does.
const creatureOf = (card) => { if (card.faceDown) return false; const type = lookup?.(card)?.t; return typeof type === 'string' ? type.includes('Creature') : card.tok === true; };
const numberedNames = (cards) => { const seen = new Map(); return cards.map((card) => { const n = (seen.get(card.n) ?? 0) + 1; seen.set(card.n, n); return { uid: card.uid, name: n > 1 ? `${card.n} (${n})` : card.n }; }); };
// (log entry 501) Make Ring-bearer from a creature's menu: the Ring tempts you and that creature is your Ring-bearer, in one step (one Undo), as rule 701.54a has it.
// Offered on my own creatures on the battlefield, once the game uses the Ring (the Dungeon and Ring button shows).
const ringOption = (found) => (found.zone === 'battlefield' && trackersShown && creatureOf(found.card) ? { bearer: readTracker(game?.tr).bearer === found.card.uid } : null);
function makeRingBearer(uid) {
  const card = game?.zones.battlefield.find((each) => each.uid === uid);
  if (!card) return;
  const tempt = stepAction('counter:ring', 1, game, { live: true, names: seatNames(), lifeToo: cdHitsLife() });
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
  else if (kind === 'initiative') {
    if (!(Number(game.pc?.initiative) > 0)) stepCounter('counter:initiative', 1);
    if (tableCode) for (const uid of othersInOrder()) if (Number(publicAll[uid]?.pc?.initiative) > 0) writeShared(tableCode, { [`public/${uid}/pc/initiative`]: null }).catch((error) => say(`Not changed (${friendlyMessage(error)}).`, true));
  }
}
const trackerWindow = createTrackerWindow({
  anchor: $('trackers-button'),
  loadRules: (name) => rulesLoader.load(name),
  read: () => ({
    tr: game?.tr ?? null,
    pc: game?.pc ?? {},
    creatures: numberedNames((game?.zones.battlefield ?? []).filter(creatureOf)),
    others: othersInOrder().filter((uid) => members[uid]).map((uid) => {
      const view = opponents.get(uid)?.view;
      const bearer = readTracker(view?.tr).bearer;
      return { name: members[uid].name, tr: view?.tr ?? null, pc: view?.pc ?? {}, bearerName: bearer ? (view?.zones?.battlefield ?? []).find((card) => card.uid === bearer)?.n ?? null : null };
    }),
  }),
  act: trackerAct,
});
$('life-area').addEventListener('contextmenu', (event) => openCountersMenu(event));
// (also from your own pill in the Shared view, where the life piece is hidden: 2026-12-03 feedback)
function openCountersMenu(event) {
  if (!game || event.target.closest('#life-counters, .counter-chip.live, .plane-cd')) return;
  event.preventDefault();
  const box = event.currentTarget.getBoundingClientRect();
  const fromKeyboard = event.clientX === 0 && event.clientY === 0;
  counterPanel.openAt(fromKeyboard ? box.left + box.width / 2 : event.clientX, fromKeyboard ? box.top + box.height / 2 : event.clientY, event.currentTarget);
}
for (const [id, sign] of [['life-minus', -1], ['life-plus', 1]]) $(id).addEventListener('click', (event) => { if (game) apply(() => adjustLife(game, sign * (event.shiftKey ? 5 : 1)), ''); });

// A copy of a card (a token whose picture is a real card of the list) shows a COPY mark (Kevin, 2026-12-02).
const isCopyCard = (card) => card?.tok === true && Boolean(lookup?.({ i: card.i, n: card.n }));
const cardNodeOptions = { onSelect: (uid, event) => { if (!marqueeEnded) select(uid, event); }, isSelected: (uid) => uid === selected || multi.has(uid), onMark: (uid, hit) => markOnCard(uid, hit), onMenu: (uid, where) => openMenuFor(uid, where), onBadge: (uid, kind) => clearBadge(uid, kind), printedStats: (card) => printedOf(card, lookup), isCopy: (card) => isCopyCard(card), isBearer: (card) => card.uid === readTracker(game?.tr).bearer };
const cardNodes = makeCardNodes(cardNodeOptions);
const handViewNodes = makeCardNodes(cardNodeOptions); // (the cards of the hand as the pile window shows them, "View hand": copies, so the hand keeps its own, Kevin 2026-11-28)
const place = cardNodes.place;
// The piles as stacks of cards (src/pile-stack.js) and the command zone with its two outlined slots and the commander tax (src/command-zone.js).
const stacks = Object.fromEntries([['library', 'Library'], ['graveyard', 'Graveyard'], ['exile', 'Exile']].map(([zone, label]) => [zone, mountPileStack($(`pile-${zone}`), { zone, label })]));
const commandZone = mountCommandZone({ root: $('command'), place, showTax: COMMANDER_TAX_PUBLISHED, onTax: (uid, delta) => { if (!game) return; const action = taxAction(game, uid, delta); if (action) apply(() => action.run(game), action.message); } });

// The opening-hand screen (src/opening-hand.js, 2026-12-01): shown at the start of each match until the hand is kept, and again after a refresh before that
// (OPENING_KEY remembers the table and match it is open for, in this browser).
const OPENING_KEY = 'overloaded.opening';
const openingFor = () => `${tableCode}:${meta?.match}`;
const opening = mountOpeningHand({
  onDealCard: () => play('draw'), // (each card of an opening hand as it leaves the library: log entry 518)
  onShuffle: () => shuffleAnimation($('pile-library'), myBack('small'), { over: document.querySelector('.opening') }), // (inside the mulligan screen, under its buttons: log entry 519)
  identity: () => (game?.zones.command ?? []).map((card) => lookup?.(card)?.ci ?? '').join(''), // (the commanders' colors, shown on the opening screen; 2026-12-02)
  inspect: (card) => openCardDetails({ card, info: lookup?.(card) ?? null, loader: rulesLoader, rulingsLoader }), // (a right click on a card there)
  onMulligan: () => doMulligan(true),
  onKeep: (uids) => {
    if (!game) return false;
    const before = game;
    try { game = keepHand(game, readMulligan(meta?.mulligan), uids); } catch (error) { say(error.message, true); return false; }
    undoState = emptyUndo();
    store.remove(OPENING_KEY);
    if (uids.length) logMove(before, game);
    render(); sync();
    say(uids.length ? `Kept your hand. ${plural(uids.length, 'card', 'cards')} went to the bottom.` : 'Kept your hand.');
    return true;
  },
  source: () => $('pile-library')?.getBoundingClientRect() ?? null,
  handTarget: (uid) => { // (each card's own place in the hidden hand: its box unturned and its turn, src/opening-hand.js)
    const node = uid ? [...$('hand').children].find((child) => child.dataset.uid === uid) : null;
    if (!node || !node.offsetHeight) return $('hand-section')?.getBoundingClientRect() ?? null;
    const r = node.getBoundingClientRect();
    return { left: r.left + r.width / 2 - node.offsetWidth / 2, top: r.top + r.height / 2 - node.offsetHeight / 2, width: node.offsetWidth, height: node.offsetHeight, angle: parseFloat(node.style.getPropertyValue('--ha')) || 0 };
  },
  beforeHand: () => camera.release(),
  onClosed: () => { introRunning = false; render(); showHelpOnce(seatsView()); }, // (the help for this view waits until the hand is kept)
});
// The start of a match (src/match-intro.js, 2026-12-01): the table glides in, who goes first is shown, the view pans to your area, then the opening hand.
const camera = mountCamera($('seats-stage')); // (only the table moves: the players' areas, not the bars and pieces round them; Kevin, 2026-12-01)
let introRunning = false; // from the deal until the hand is kept: the reveal and the help wait for their turn
function openOpening() {
  store.set(OPENING_KEY, openingFor());
  if (!opening.open({ name: members[myUid]?.name ?? 'Your opening hand', kind: readMulligan(meta?.mulligan), game })) { introRunning = false; camera.release(); render(); showHelpOnce(seatsView()); }
}
async function startSequence({ glide }) {
  introRunning = true;
  opening.hold(); // (your hand stays hidden until it is kept)
  render();
  const match = meta?.match;
  const still = () => game && meta?.status === 'playing' && meta.match === match;
  const shared = seatsView() === 'shared';
  if (shared && glide) { await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))); await planeCamera?.arrive({ ms: GLIDE_MS }); } // (the plane itself comes down to the whole table: the pan then goes to your home on it)
  else if (glide) await camera.glideIn();
  if (!still()) return;
  const reveal = maybeRevealFirst(currentTurnInfo());
  if (reveal) await reveal.closed;
  if (!still()) return;
  if (shared) { planeCamera?.showMine({ ms: PAN_MS }); await new Promise((done) => setTimeout(done, reducedMotion() ? 0 : PAN_MS)); } // (in the Shared view your area is your home on the plane: its own camera glides there)
  else if (seatsView() === 'grid' && document.body.dataset.seats === '4') await camera.panTo($('seat-me'), { corner: true }); // (your corner stays put and your area grows out of it: Kevin, 2026-12-07) // (Sidebar already shows your board large: no second move, Kevin 2026-12-02; Grid view with 2 or 3 players has none either, and with 4 it fills the window: Kevin, 2026-12-06, entry 444)
  if (!still()) return;
  openOpening();
}

// The hand is shown one card at a time with the draw sound for each (shared/deal-sequence.mjs). Only what is SHOWN is staged: the game was dealt all at once, so
// what is saved and what other players see never waits for the animation. A refresh in the middle just shows the whole hand.
const dealer = createDealer({
  onChange() {
    if (!game) return;
    const newest = dealer.dealt();
    const dealtCard = newest ? dealer.visible(game.zones.hand)[newest - 1] : null; // (found by its uid: the hand may be shown sorted)
    render();
    if (dealtCard) flyDrawn(dealtCard.uid); // the card comes out of the library and turns face up as it lands (src/card-fly.js), as on the solo table
  },
  onCard: () => play('draw'),
  reducedMotion: () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true,
});

// A card just put in the hand (a draw, a deal) flies out of the library and turns face up on the way; the real card is hidden until it lands.
function flyDrawn(uid) {
  const node = [...$('hand').children].find((child) => child.dataset.uid === uid);
  if (node) flyDraw(node, $('pile-library'), myBack('small'));
}

// The hand as it is shown: the cards dealt so far, in the order of the sorts that are on (a view: the hand's own order is not changed, shared/hand-sort.mjs), as on the solo table.
// A card moved by hand in a sorted hand is pinned where it was put until the sorts are changed.
const pins = new Map();
let shownSorted = null; // the cards of the hand as they were last shown while a sort was on (null when none was): turning the sort off keeps that order
function shownHand() {
  let cards = dealer.visible(game.zones.hand);
  for (const uid of [...peeking]) if (!game.zones.hand.some((card) => card.uid === uid)) peeking.delete(uid);
  if (peeking.size) cards = cards.map((card) => (peeking.has(card.uid) && card.b === 1 ? { ...card, turned: true } : card));
  const sorts = handSort.sorts();
  if (!anySortOn(sorts)) { shownSorted = null; return cards; }
  for (const uid of [...pins.keys()]) if (!cards.some((card) => card.uid === uid)) pins.delete(uid);
  const shown = applyPins(sortHand(cards, sorts, { typeOrder: handSort.typeOrder(), colorOrder: handSort.colorOrder(), landOrder: handSort.landOrder(), info: (card) => lookup?.(card) ?? null }), pins);
  shownSorted = shown.map((card) => card.uid);
  return shown;
}
// The sort has been turned off: the hand keeps the order it was shown in (saved, like any change of the hand's order).
function keepShownOrder() {
  if (!game || !shownSorted || shownSorted.length !== game.zones.hand.length) return;
  let next = game;
  shownSorted.forEach((uid, index) => { if (next.zones.hand.some((card) => card.uid === uid)) next = reorderHand(next, uid, index); });
  game = next;
  sync();
  say('The hand stays in the order it was sorted in.');
}

function showBlocked(message, { link = true, retry = false } = {}) {
  $('game').hidden = true;
  document.body.classList.remove('playing', 'seats');
  dockPlayers(false);
  clearCorner();
  $('blocked').hidden = false;
  $('blocked-message').textContent = message;
  $('blocked-link').hidden = !link;
  $('retry').hidden = !retry;
}

function findCard(uid) {
  for (const zone of Object.keys(game.zones)) {
    const card = game.zones[zone].find((c) => c.uid === uid);
    if (card) return { card, zone };
  }
  return null;
}

// The Dungeon and Ring button shows once this game can use it (shared/trackers.mjs trackersWanted, log entry 487), then stays for the visit.
let trackersShown = false;
function showTrackerButton() {
  if (trackersShown || !game) return;
  if (!trackersWanted({ cards: [...Object.values(game.zones).flat(), ...[...opponents.values()].flatMap((panel) => (panel.view ? Object.values(panel.view.zones).flat() : []))], info: (card) => lookup?.(card) ?? null, players: [game, ...[...opponents.values()].map((panel) => panel.view).filter(Boolean)] })) return;
  trackersShown = true;
  $('trackers-button').hidden = false;
}

function renderCounters() {
  if (!game) return;
  lifeChips.update(chipEntries(game.pc, game.cd, commanderDamageSeatsFor(members, game.cd, meta?.format), game.tr));
  if (trackerWindow.isOpen()) trackerWindow.update();
  showTrackerButton();
  if (counterPanel.isOpen()) counterPanel.update(); if (otherCounterPanel.isOpen()) otherCounterPanel.update(); // (another player's counters as they are stored now)
  renderPlayersPanel();
}

function render() {
  setDamageTurn(currentTurnInfo().turn); // (damage marked this turn shows; shared/damage.mjs)
  if (opening.isOpen()) opening.update(game); // (the opening-hand screen follows the hand)
  if (multi.size > 0 && [...multi].some((each) => findCard(each)?.zone !== multiZone)) multi.clear(); // (a picked card has left the zone it was picked in: the group is over)
  renderTurn();
  renderCounters();
  showLife($('life'), game.life);
  showLife($('my-plate-life'), game.life); // (the nameplate on your area)
  if (sharedOn) { const cells = myPlaneCells(); place($('battlefield'), byPlaneZ(game.zones.battlefield, mySeatNow()), { battlefield: true, cells, sharp: 'large' }); renderPlane(); }
  else place($('battlefield'), game.zones.battlefield, { battlefield: true, cells: boardCells(game), sharp: true });
  place($('hand'), shownHand());
  handView.arrange();
  commandZone.update(game, { slotOf: (uid) => commandSlots.get(uid) ?? null });
  if (sharedOn) for (const card of $('command').querySelectorAll('.card')) sharpenPicture(card, 'large'); // (on the shared table it can be zoomed in on)
  for (const picture of $('command').querySelectorAll('.card .face img')) { // the command zone cards are larger than a battlefield card: the normal size, so they stay sharp
    if ((picture.getAttribute('src') ?? '').includes('/small/')) { picture.dataset.sharp = '1'; picture.dataset.size = 'normal'; picture.src = picture.getAttribute('src').replace('/small/', '/normal/'); }
  }
  $('hand-count').textContent = String(dealer.visible(game.zones.hand).length);
  $('hand').classList.toggle('is-empty', game.zones.hand.length === 0);
  const counts = zoneCounts(game);
  for (const zone of ['library', 'graveyard', 'exile']) {
    stacks[zone].update({ count: counts[zone] + (zone === 'library' ? dealer.waiting(game.zones.hand) : 0), top: zone === 'library' ? (topRevealed ? game.zones.library[0] ?? null : null) : game.zones[zone][0] ?? null, reveal: zone === 'library' && topRevealed }); // cards not yet dealt still count as library; the top of the graveyard and exile is the newest card
  }
  $('pile-sideboard').textContent = `View sideboard (${counts.sideboard})`;
  $('plane-sideboard').querySelector('.plane-side-count').textContent = String(counts.sideboard);
  $('plane-sideboard').setAttribute('aria-label', `Sideboard: ${counts.sideboard}`);
  for (const zone of ['library', 'graveyard', 'exile', 'sideboard']) $(`pile-${zone}`).setAttribute('aria-pressed', String(viewing === zone));
  renderViewer();
  renderSelected();
  noteMonarch(); // (who holds The Monarch: shared/monarch.mjs)
  noteInitiative(); // (and The Initiative token, the same way: log entry 491)
  noteDayNight(); // (the table's light: shared/day-night.mjs)
  endOldEffects(); // (until end of turn: shared/end-of-turn.mjs)
  castGlow?.update();
}

function renderViewer() {
  for (const tab of document.querySelectorAll('#viewer .viewer-tab')) tab.setAttribute('aria-pressed', String(tab.dataset.view === (viewingOther?.zone ?? viewing)));
  $('viewer-tabs').hidden = !((viewingOther?.zone ?? viewing) === 'graveyard' || (viewingOther?.zone ?? viewing) === 'exile'); // (the graveyard and exile windows switch between each other)
  if (viewingOther) {
    const panel = opponents.get(viewingOther.uid);
    if (!panel?.view) { viewingOther = null; viewer.hide(); return; } // (they left, or their game is gone)
    const cards = panel.view.zones[viewingOther.zone];
    viewer.show({ label: `${viewingOther.zone === 'graveyard' ? 'Graveyard' : 'Exile'} of ${panel.name}`, cards, total: cards.length, noteText: viewingOther.zone === 'graveyard' ? 'Newest first.' : '' });
    return;
  }
  if (!viewing) { viewer.hide(); return; }
  const all = game.zones[viewing];
  const cards = viewTop ? (viewBottom ? all.slice(Math.max(0, all.length - viewTop)) : all.slice(0, viewTop)) : all;
  const label = viewReveal && viewing === 'library' ? 'Revealed' : `${ZONE_WORDS[viewing][0].toUpperCase()}${ZONE_WORDS[viewing].slice(1)}`;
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

// While a game shows, the list of players sits in the right column under the action buttons; otherwise it is in the page where it was (before the other players' panels).
// The line of news (the topbar) sits in the head of your own area while you play, and at the top of the page otherwise.
function dockPlayers(on) {
  const section = $('players-section');
  const topbar = document.querySelector('.topbar');
  if (on) { $('players-slot').append(section); $('topbar-slot').append(topbar); }
  else { $('blocked').before(section); section.before(topbar); }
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
  const marks = marksSentence(zone === 'battlefield' ? withDamage(card, currentTurnInfo().turn) : card, printedOf(card, lookup));
  // The corner shows the selected card (a ping in it is left alone while the same card stays selected: a new selection replaces it).
  if (selected !== cornerUid || cornerMode === 'selected') showInCorner(card, marks, selected);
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

// ---- saving: only what a move changed, one move after another ----
function saveState(message, isError = false) {
  $('save-state').textContent = message;
  $('save-state').classList.toggle('error', isError);
  // the short version in the top bar (the redesign: a failed save shows where you look, not only in Settings)
  const chip = $('save-chip');
  chip.textContent = isError ? 'Not saved' : /^Saving/.test(message) ? 'Saving' : 'Saved';
  chip.dataset.state = isError ? 'error' : /^Saving/.test(message) ? 'saving' : 'saved';
  chip.title = message;
}

// Sends the pieces of your game that differ from what the database has. Saves go one after another, each one sends the newest
// game, and a failed save is simply tried again with the next move (the difference is always taken against what is saved).
let saveFailing = false;
// Until end of turn (rules batch 5): until those rules are published, a battlefield write that holds an effect is refused, and a refused zone write stops every save. So after one
// refusal this page leaves effects out of its saves (they still show here; the other players don't see them) and says so once.
let effectsRefused = false;
// The dungeon and Ring-bearer (rules batch 6, log entry 485) the same way: until those rules are published, a save holding tr is refused, so after one refusal it is left out.
let trackersRefused = false;
const withoutTracker = (each) => { if (!each?.tr) return each; const { tr: _tr, ...rest } = each; return rest; };
const sent = (each) => { const out = effectsRefused && each ? withoutEffects(each) : each; return trackersRefused ? withoutTracker(out) : out; };
function sync() {
  saving = saving.then(async () => {
    const target = game;
    if (!target || target === lastSaved) return;
    saveState('Saving...');
    try {
      const writesFor = () => {
        const writes = gameWrites(myUid, sent(lastSaved), sent(target));
        // which match this game belongs to; a new match starts an empty history and no commander tax (Kevin's friends, 2026-11-26: the last match's tax was still there)
        if (lastSaved === null) { writes[`public/${myUid}/match`] = meta.match; writes[`public/${myUid}/log`] = null; writes[`public/${myUid}/tax`] = null; writes[`public/${myUid}/ar`] = null; } // (ar: last match's arrows, log entry 428)
        return writes;
      };
      const first = lastSaved === null;
      try { await saveGame(tableCode, writesFor()); } catch (error) {
        if (!isPermissionDenied(error)) throw error;
        const dropTracker = !trackersRefused && Boolean(target.tr || lastSaved?.tr);
        if (!dropTracker && (effectsRefused || withoutEffects(target) === target)) throw error;
        if (dropTracker) { trackersRefused = true; say('Dungeon and Ring not saved: the database rules need updating.', true); }
        else { effectsRefused = true; say('Until end of turn not saved: the database rules need updating.', true); }
        await saveGame(tableCode, writesFor());
      }
      if (first) savedTax = 'null';
      lastSaved = target;
      if (game === target) saveState('Saved.');
      if (saveFailing) { saveFailing = false; say('Saved again.'); }
      await saveTax(target);
    } catch (error) {
      saveState(`Your last move could not be saved (${friendlyMessage(error)}). It will be sent with your next move.`, true);
      if (!saveFailing) { saveFailing = true; say(`Not saved: ${friendlyMessage(error)}`, true); } // (said once per run of failures, in the history's Messages tab: Settings alone hid it during play)
    }
  });
}

// The commander tax goes in its OWN write, after the move (shared/game-sync.mjs taxToStore): until the database's rules accept it, only this write is refused and the game itself still saves.
let savedTax; // what the database has, as text (undefined: not written yet this page)
let taxRefusedSaid = false;
async function saveTax(target) {
  const tax = taxToStore(target);
  const text = JSON.stringify(tax);
  if (text === savedTax || (savedTax === undefined && tax === null)) return;
  try { await saveGame(tableCode, { [`public/${myUid}/tax`]: tax }); savedTax = text; } catch {
    if (!taxRefusedSaid) { taxRefusedSaid = true; say('Commander tax not saved: the database rules need updating.', true); }
  }
}

// ---- the shared game history (shared/live-history.mjs): after each move, one short entry on your own public branch, worked out from what changed (never naming a card in a hand or library) ----
let logK = 0; // the number of your last entry (a refresh carries on from the entries already stored)
const seatName = (seat) => Object.values(members).find((member) => String(member.seat) === String(seat))?.name || `seat ${seat}`;
function logMove(before, after, note = null) {
  if (!before || !after || before === after || !myUid || !tableCode) return;
  const text = describeMove(before, after, { note, seatName });
  if (!text) return;
  logK = Math.max(logK, lastK(publicAll[myUid]?.match === meta?.match ? publicAll[myUid]?.log : null)) + 1;
  const entry = makeEntry({ k: logK, text, turn: after.turn, at: SERVER_TIME });
  saving = saving.then(() => saveGame(tableCode, { [`public/${myUid}/log/${logSlotFor(entry.k)}`]: entry })).catch(() => {}); // (after the game's own save, so the first save of a match, which clears the old history, comes first)
}
// Roll dice / Flip coin (2026-12-02): the roll is one entry of my shared history ("rolled a 17 on a D20"), so the other pages see it with no new database path;
// they show it in a banner when it arrives (newRolls).
function logText(text) {
  if (!myUid || !tableCode || !game) return;
  logK = Math.max(logK, lastK(publicAll[myUid]?.match === meta?.match ? publicAll[myUid]?.log : null)) + 1;
  const entry = makeEntry({ k: logK, text, turn: game.turn, at: SERVER_TIME });
  saving = saving.then(() => saveGame(tableCode, { [`public/${myUid}/log/${logSlotFor(entry.k)}`]: entry })).catch(() => {});
}
const rollOnTable = () => openDiceWindow({ returnFocus: $('battlefield'), onRoll: (roll) => { const text = rollText(roll); logText(text); showRoll(roll, $('my-board')).then(() => announce(`You ${text}.`)); } });
const rollsSeen = new Map();
function announceRolls() {
  for (const { uid, text } of newRolls(rollsSeen, publicAll, { me: myUid, match: meta?.match ?? null })) announce(`${members[uid]?.name ?? 'A player'} ${text}.`);
}
// Quick chat (Kevin, 2026-12-08; rules batch 5, shared/quick-chat.mjs): a preset is public/{me}/say = { i, at: the database's time } and a line of my history, in one write.
// Every page, mine too, shows a bubble by the sender's life (playerElement) when a new one arrives, so what I see is what the others see.
let chatSentAt = 0;
function sendChat(id) {
  const text = chatText(id);
  if (!text || !game || !myUid || !tableCode || meta?.status !== 'playing') return;
  if (Date.now() - chatSentAt < 800) return; // (one at a time)
  chatSentAt = Date.now();
  logK = Math.max(logK, lastK(publicAll[myUid]?.match === meta?.match ? publicAll[myUid]?.log : null)) + 1;
  const entry = makeEntry({ k: logK, text: chatLine(text), turn: game.turn, at: SERVER_TIME });
  saving = saving.then(() => saveGame(tableCode, { [`public/${myUid}/say`]: { i: id, at: SERVER_TIME }, [`public/${myUid}/log/${logSlotFor(entry.k)}`]: entry }))
    .catch((error) => say(isPermissionDenied(error) ? 'Not sent: the database rules need updating.' : `Not sent (${friendlyMessage(error)}).`, true));
}
const chatsSeen = new Map();
function showChats() {
  for (const said of newSays(chatsSeen, publicAll, { match: meta?.match ?? null, now: serverOffset === null ? null : Date.now() + serverOffset })) {
    const mine = said.uid === myUid;
    const name = members[said.uid]?.name ?? 'A player';
    chatBubble(said.uid, playerElement(said.uid), { who: mine ? 'You' : name, text: said.text, color: playerColor(said.uid) });
    if (!mine) speakChat(`${name}: ${said.text}`); // (for a screen reader only: the bubble is the one thing seen)
  }
}
const isChatKey = (event) => keybinds.match('table', event) === 'chat';
$('quick-chat').addEventListener('click', () => openChatWheel({ anchor: $('quick-chat'), isChatKey, color: playerColor(myUid), onPick: sendChat })); // (the chat wheel, 2026-12-17: around the button, a click sends)
function renderHistory() {
  const names = Object.fromEntries(Object.entries(members).map(([uid, member]) => [uid, member.name]));
  historyBar.set(mergeHistory(publicAll, { names, me: myUid, match: meta?.match ?? null }));
}

let droppedOnPile = false; // the next apply() is a card let go over a pile: its picture already flies in (dropOnPile), so no ghost
// Runs a move on the game; the old game is never changed, so a refused move leaves everything as it was.
// Returns whether the move was made (a refused move leaves the game as it was). note: what the history should know that the game does not say ('shuffle').
let tapMana = null; // (src/tap-mana.js, mounted with the mana box)
let castGlow = null; // (src/cast-glow.js: the hand cards my untapped mana can pay for, log entry 508)
function apply(run, message = '', { note = null } = {}) {
  let made = true;
  const before = game;
  try {
    game = run();
    if (autoTaxOn()) game = autoTax(before, game); // (a commander moved out of the command zone counts a cast: a setting, on by default)
    if (game !== before) undoState = remember(undoState, before, message); // (Undo puts the game from before this move back; a change of turn clears it, in renderTurn)
    if (message) say(message);
  } catch (error) {
    made = false;
    say(error.message, true);
  }
  // cards that left my battlefield for the graveyard or exile: their places, read before the move is drawn (src/vfx.js cardExit; not for a card dropped on a pile, which flies in already)
  const exits = made && before && game && !droppedOnPile ? exitsOf(myUid, before.zones, game.zones) : [];
  droppedOnPile = false;
  render();
  sync();
  if (made) tapMana?.seen(before, game); // (a land I tapped adds its mana; one I untapped takes it back)
  if (made) logMove(before, game, note);
  if (made && before && game) celebrate(myUid, before.zones, game.zones);
  if (made && before && game) moveSounds(zoneSounds(before, game)); // (a land played, a creature dying, my life down or up: shared/table-sounds.mjs)
  cardExitsShown(exits);
  return made;
}
// The tutorial's move sounds on the table (Kevin, 2026-12-17: "Everyone's moves"; before, the table played sounds only for a player's own draws and taps): src/sound.js
// playMoveSounds gathers the sounds of one moment (a move of mine, or one change of another player's branch, the stack or combat).
function moveSounds(names) { playMoveSounds(names); } // (a function, not a const: apply() may run before this line is reached)
// Death and exile (2026-12-08): the cards of `owner` that left the battlefield for a graveyard or exile between two snapshots of their zones, each with its place on the
// screen now (so call this BEFORE the move is drawn) and the pile it goes to: mine, or theirs (the same buttons on the Shared view's plane).
const pileOf = (owner, zone) => (owner === myUid ? $(`pile-${zone}`) : document.querySelector(`.opp-pile[data-owner="${owner}"][data-zone="${zone}"]`));
const exitsOf = (owner, before, after) => cardExits(before, after).slice(0, MAX_EXITS).map((exit) => ({ ...exit, place: cardPlace(cardElement(owner, exit.uid)), pile: exit.to === 'gone' ? null : pileOf(owner, exit.to) }));
// A commander came from the command zone onto the battlefield: its effect and sound for everyone at the table (src/vfx.js). My own moves are seen here in apply(); another
// player's are seen when their public branch changes (renderOpponents), by comparing it with the last one this page saw: nothing extra is written, so no rule is needed.
function cardElement(owner, uid) {
  if (owner === myUid) return document.querySelector(`#battlefield > .card[data-uid="${uid}"]`);
  return document.querySelector(`.plane-layer[data-owner="${owner}"] > .card[data-uid="${uid}"]`) // (the Shared view: their cards are on the plane)
    ?? document.querySelector(`.opponent[data-uid="${owner}"] .card[data-uid="${uid}"]`);
}
function celebrate(owner, before, after) {
  for (const uid of commanderArrivals(before, after)) {
    const card = after.battlefield.find((each) => each.uid === uid);
    commanderBurst(cardElement(owner, uid), { color: playerColor(owner), name: card?.n ?? '' });
  }
}
const seenZones = new Map(); // another player's uid -> { match, zones } as last drawn
const hopHand = () => sortHop([...document.querySelectorAll('#hand > .card')]);

// Shift and a click on a card of the hand adds it to the picked cards or takes it out again; a right-click on a picked card then acts on all of them (openGroupMenu). A click without Shift picks just that card.
// The picked cards of the battlefield (a rectangle) and of the hand are never mixed. (As on the solo table.)
const inHand = (uid) => game.zones.hand.some((card) => card.uid === uid);
const MAC_PICK = isMacForPick(globalThis.navigator);
function select(uid, event = null) {
  if (!game) return;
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
  if (!multi.has(uid) || inHand(uid)) multi.clear();
  selected = uid;
  render();
}

// The right-click menu of one of your cards (src/card-menu.js, shared/card-menu.mjs). It selects the card too, so the buttons above show it.
function openMenuFor(uid, where) {
  if (!game) return;
  const found = findCard(uid);
  if (!found) return;
  if (found.zone === 'hand' && multi.size > 1 && multi.has(uid)) { openGroupMenu(where); return; } // (several cards of the hand picked: the menu is for all of them)
  select(uid);
  menuPoint = Number.isFinite(where?.x) && Number.isFinite(where?.y) ? { x: where.x, y: where.y } : null;
  openCardMenu({ title: found.card.n, items: menuItems(found.card, found.zone, { ring: ringOption(found), damage: damageOption(found), deletable: canDelete(found.card, deckEnd), live: true, details: true, peek: true, stack: true, counters: NAMED_COUNTERS_LIVE, arrows: found.zone === 'battlefield' ? arrowsFrom(myArrows(), found.card.uid).length : 0, defenders: found.zone === 'battlefield' && meta?.status === 'playing' ? defendersOf() : null, attacking: found.zone === 'battlefield' && myAttacks().has(found.card.uid) }), x: where.x, y: where.y, returnFocus: where.element, onPick: (id, amount) => pickFromMenu(uid, id, amount) });
}

// "Mark damage..." in a card's menu (shared/damage.mjs): for a card of mine on the battlefield with a printed power and toughness, once the match is on.
function damageOption(found) {
  const turn = currentTurnInfo().turn;
  if (found.zone !== 'battlefield' || meta?.status !== 'playing' || !(turn >= 1) || !statsOf(found.card, printedOf(found.card, lookup))) return null;
  return { marked: damageOn(found.card, turn) };
}

// The menu of the picked cards of the hand (shared/group-menu.mjs): Play, Discard, Exile, Top and Bottom of library (each asks for the order first) and Move to. The cards go in the order they have in the hand.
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
  if (!game) return;
  const found = findCard(uid);
  if (!found) return;
  if (id === 'ring-bearer') { makeRingBearer(uid); return; }
  if (id.startsWith('trackers:')) { trackerWindow.open(document.querySelector(`.card[data-uid="${uid}"]`) ?? undefined, { at: id.slice(9) }); return; } // (Open dungeon, Open the Ring: log entry 491)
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
  if (id === 'counteradd:custom') { // a counter with a name of your own: ask for the name, then add one (as on the solo table)
    const element = document.querySelector(`.card[data-uid="${uid}"]`);
    const box = element?.getBoundingClientRect();
    askText({ title: 'Name of the counter', x: box ? box.left : 100, y: box ? box.top : 100, hint: 'Letters, numbers, spaces and hyphens, up to 24.', returnFocus: element,
      check: (text) => { const key = slugOf(text); return key ? { ok: true, value: key } : { ok: false, message: 'Use 2 to 24 letters, numbers, spaces or hyphens.' }; } })
      .then((key) => { if (key === null || !findCard(uid)) return; apply(() => changeCounter(game, uid, key, 1), `Added a ${counterLabel(key)} counter to ${found.card.n}.`); });
    return;
  }
  if (id === 'stack') { stackWindow.add(found.card); return; } // a copy of the card as it is now goes on top of the table's stack (every player sees it; the real card does not move)
  if (id === 'peek') { // a look at the other face of a two-sided card in the hand (only for you)
    if (found.zone !== 'hand' || found.card.b !== 1) return;
    if (peeking.has(uid)) peeking.delete(uid); else peeking.add(uid);
    render();
    say(peeking.has(uid) ? `Showing the back of ${found.card.n}.` : `Showing the front of ${found.card.n}.`);
    return;
  }
  if (id === 'modify') { delete $('marks').dataset.moved; modifyOpen = true; render(); $('marks-amount').focus(); return; }
  if (id === 'ping') { sendPing(found.card, found.zone); return; }
  if (id === 'clear-card-arrows') { const slots = arrowsFrom(myArrows(), uid); if (slots.length) writeArrows(Object.fromEntries(slots.map((slot) => [`public/${myUid}/ar/${slot}`, null])), `Cleared the arrows from ${found.card.n}.`); return; } // (Kevin, 2026-12-06: on the card the arrows come from)
  if (id.startsWith('attack:') || id === 'attack-stop') { // (combat lanes) with several cards picked, for all of them
    const cards = multi.size > 1 && multi.has(uid) ? [...multi].filter((each) => findCard(each)?.zone === 'battlefield') : [uid];
    if (id === 'attack-stop') { stopAttacking(cards); return; }
    const at = menuPoint ?? centerOf(cardElement(myUid, uid)); menuPoint = null;
    pickAttack(cards, id, at);
    return;
  }
  if (id === 'aim' || id === 'block') { const at = menuPoint ?? centerOf(cardElement(myUid, uid)); menuPoint = null; targetArrows.start(uid, id === 'aim' ? 't' : 'b', at.x, at.y); say(id === 'aim' ? 'Click a card or a player to target. Esc cancels.' : 'Click a card or a player to block. Esc cancels.'); return; }
  if (id === 'details') { openCardDetails({ card: found.card, info: lookup?.(found.card) ?? null, loader: rulesLoader, rulingsLoader, returnFocus: document.activeElement instanceof HTMLElement ? document.activeElement : null }); return; }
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
    const before = game;
    const action = menuAction(id, found.card, amount, { printed: printedOf(found.card, lookup), deckEnd, near: sharedOn ? null : near, turn: currentTurnInfo().turn });
    if (!action) return;
    const made = apply(() => (id === 'tap' ? onPlane(action.run) : action.run(game)), action.message);
    if (made && near) placeMade(before, near);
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
  if (!game) return;
  const found = findCard(uid);
  if (!found || found.zone !== 'battlefield') return;
  const action = menuAction(kind === 'sick' ? 'sick' : 'nountap', found.card);
  if (action) apply(() => action.run(game), action.message);
}

// A click on a chip or on the change label of one of your cards on the battlefield (see src/card-nodes.js and shared/marks.mjs).
// Returns false when nothing changed (the card or the click was refused), so the card shows its floating text only for real changes.
function markOnCard(uid, hit) {
  if (!game) return false;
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

function drawOne() {
  const before = game;
  const result = draw(game, 1);
  if (!result.short) undoState = remember(undoState, before, 'Drew a card.');
  game = result.game;
  if (!result.short) play('draw');
  say(result.short ? 'Your library is empty.' : `Drew ${game.zones.hand.find((c) => c.uid === result.drawn[0]).n}.`, result.short);
  render();
  sync();
  logMove(before, game);
  if (!result.short) flyDrawn(result.drawn[0]);
}

// Draw X from the library menu: one card after another, each flying out of the library (a small pause between them, shorter every 5 cards after the first 10; under reduced motion at once). Each card is saved as it comes.
let drawing = false;
async function drawCards(n) {
  if (n <= 1) { drawOne(); return; }
  if (drawing || !game) return;
  drawing = true;
  const before = game;
  undoState = remember(undoState, before, `Drew ${n} cards.`); // (one Undo takes all of them back)
  try {
    let drawn = 0;
    for (let i = 0; i < n; i++) {
      if (!game) break;
      const result = draw(game, 1);
      if (result.short) break;
      game = result.game;
      drawn++;
      play('draw');
      render();
      sync();
      flyDrawn(result.drawn[0]);
      if (i < n - 1 && !reducedMotion()) await new Promise((resolve) => setTimeout(resolve, drawPause(i + 1)));
    }
    say(drawn === 0 ? 'Your library is empty.' : drawn < n ? `Drew ${drawn} cards: your library ran out.` : `Drew ${drawn} cards.`, drawn < n);
    if (game) logMove(before, game); // (one entry for the whole draw: "drew 3 cards")
  } finally { drawing = false; }
}

// ---- whose turn it is (shared/turn-order.mjs) ----
// Passing the turn writes one small record on YOUR branch (a player can only write their own); every page reads everyone's branch, the newest
// record is the turn, and the player it names starts it here: untap (cards marked "doesn't untap" stay tapped), draw, summoning sickness ends.
// My own record comes from my own game, which is always current, not from the round trip through the database.
function currentTurnInfo() {
  const byUid = {};
  for (const [uid, branch] of Object.entries(publicAll)) if (branch?.match === meta?.match) byUid[uid] = branch;
  if (game && myUid) {
    const echoed = publicAll[myUid]?.pass;
    byUid[myUid] = { pass: game.pass && echoed && echoed.n === game.pass.n && echoed.to === game.pass.to && game.pass.at === undefined ? { ...game.pass, at: echoed.at } : game.pass }; // (the database time of my pass, once it has come back)
  }
  return currentTurn(byUid, members, meta?.opener ?? null);
}
const conceded = (uid) => hasConceded(members[uid], meta) || isMarkedDead(members[uid], meta); // (out of the turn order: conceded, or marked dead, log entry 424)
const baseTitle = document.title;
let turnNote = ''; // what starting my turn did, for the banner
let lastStartTried = null; // the turn my page last tried to start, so a refused start is not tried again in a loop
let lastStartMatch = null; // the match that number belongs to: a new match starts the memory afresh
let stepBandSeen = null; // the step this page last drew, for the step band (shared/turn-handoff.mjs stepSeen; Kevin 2026-12-17: the tutorial's band, on the tables)
let handoffSeen = null; // the turn this page last drew, for the turn handoff (shared/turn-handoff.mjs): the first one is only remembered, so a refresh never replays it
// Where the handoff sweeps: the whole table I can see on the Shared view, else my seat or theirs (the table when their seat is not drawn).
const handoffArea = (uid) => (sharedOn ? $('my-board') : uid === myUid ? $('seat-me') : document.querySelector(`.opponent[data-uid="${uid}"]`) ?? $('seats-stage'));
const capital = (text) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
// A player's color (Kevin, 2026-11-25: picked in the lobby, else their seat's default; shared/player-colors.mjs), as a CSS value.
const playerColor = (uid) => colorValue(tableColors(members)[uid]);

// ---- Undo and the step of the turn (the redesign, step 4: shared/undo.mjs, shared/phase.mjs) ----
let undoState = emptyUndo();
let undoTurn = null; // the table turn the remembered games belong to
let myPhase = null; // my phase record { n, s } (stored on my public branch as its own write, like the commander tax)
// The step of the turn being played: mine from this page, another player's from their branch; a record of an earlier turn is Untap.
const phaseNow = (info) => phaseIn(info.uid === myUid ? myPhase : publicAll[info.uid]?.phase, info.turn);
let phaseRefusedSaid = false;
async function savePhase() {
  try { await saveGame(tableCode, { [`public/${myUid}/phase`]: myPhase }); } catch {
    if (!phaseRefusedSaid) { phaseRefusedSaid = true; say('Step of the turn not saved: the database rules need updating.', true); }
  }
}
function setStep(step) {
  if (!game) return;
  const info = currentTurnInfo();
  if (info.uid !== myUid) return; // (only the player whose turn it is)
  myPhase = phaseRecord(info.turn, step);
  renderTurn();
  savePhase();
}
const phaseStrip = mountPhaseStrip({ root: $('phase-strip'), onPick: setStep });
function doUndo() {
  if (!game) return;
  const back = takeBack(undoState);
  if (!back) { say('Nothing to undo.'); return; }
  const before = game;
  undoState = back.undo;
  game = back.game;
  say(undoWords(back.label));
  render();
  sync();
  tapMana?.seen(before, game);
  logMove(before, game);
}
$('undo').addEventListener('click', doUndo);

// Who goes first, revealed once per match on every page (2026-11-26 feedback; src/first-reveal.js): only while nobody has passed yet, and remembered for this tab so a refresh does not replay it.
function maybeRevealFirst(info) {
  if (!meta?.opener || meta.status !== 'playing' || info.last || !tableCode) return null;
  const key = `overloaded.firstShown.${tableCode}.${meta.match}`;
  try { if (sessionStorage.getItem(key)) return null; sessionStorage.setItem(key, '1'); } catch { /* without storage it may show again after a refresh */ }
  const players = Object.entries(members).filter(([, m]) => ['1', '2', '3', '4'].includes(String(m?.seat))).sort((a, b) => Number(a[1].seat) - Number(b[1].seat))
    .map(([uid, m]) => ({ seat: String(m.seat), name: typeof m.name === 'string' ? m.name : '', color: playerColor(uid) }));
  return showFirstReveal({ players, opener: meta.opener, mine: members[myUid]?.seat === meta.opener });
}
function renderTurn() {
  if (!game) return;
  if (lastStartMatch !== (meta?.match ?? null)) { lastStartMatch = meta?.match ?? null; lastStartTried = null; }
  const info = currentTurnInfo();
  if (!introRunning) maybeRevealFirst(info); // (at the start of a match the sequence shows it, after the glide)
  const mine = Boolean(myUid) && info.uid === myUid;
  const wanted = turnToStart(info, members[myUid]?.seat, game);
  // A player who has conceded does not start turns (a pass can only name them if they conceded after it was written).
  if (wanted !== null && wanted !== lastStartTried && !conceded(myUid)) { lastStartTried = wanted; startMyTurn(wanted); return; } // apply() draws the page again
  const handoff = handoffStep(handoffSeen, { match: meta?.match ?? null, turn: info.turn, uid: info.uid, name: info.name }, myUid);
  handoffSeen = handoff.seen;
  if (handoff.show && !introRunning) turnSweep(handoffArea(handoff.show.uid), { ...handoff.show, color: playerColor(handoff.show.uid) }); // (the turn handoff, src/vfx.js; 2026-12-08)
  // a new step of the same turn, mine or another player's (their step arrives with their public branch): the slimmer step band over that player's area
  const stepped = stepSeen(stepBandSeen, { match: meta?.match ?? null, turn: info.turn, uid: info.uid, step: phaseNow(info) });
  stepBandSeen = stepped.seen;
  if (stepped.show && !handoff.show && !introRunning) stepSweep(handoffArea(stepped.show.uid), { title: PHASES[stepped.show.step]?.name ?? '', color: playerColor(stepped.show.uid) });
  $('turn').textContent = String(info.turn);
  $('turn-whose').textContent = capital(whoseWords(info, myUid));
  const nextSeat = nextSeatAfter(members, info.seat, conceded);
  const nextMember = Object.entries(members).find(([, m]) => m.seat === nextSeat);
  $('turn-next').textContent = nextMember ? `Next: ${nextMember[0] === myUid ? 'you' : nextMember[1].name}` : '';
  $('turn-next').hidden = !nextMember || nextSeat === info.seat;
  $('turn-piece').style.setProperty('--turn-color', playerColor(info.uid)); // (the dot before whose turn it is: that player's color; on the turn piece, which can float out of the top bar)
  $('turn-piece').dataset.mine = String(mine);
  $('game-bar').dataset.mine = String(mine);
  if (info.turn !== undoTurn) { undoTurn = info.turn; undoState = emptyUndo(); } // (Undo never crosses a turn, whoever passed it)
  $('undo').disabled = !canUndo(undoState);
  phaseStrip.update({ step: phaseNow(info), mine, whose: capital(whoseWords(info, myUid)) });
  $('next-step').querySelector('.act-label').textContent = `${PHASES[phaseNow(info)].name} »`; // (the step being played; on your turn a click moves to the next)
  $('next-step').disabled = !mine || phaseNow(info) >= LAST_PHASE;
  const pass = $('pass-turn');
  const passWords = mine ? (phaseNow(info) < LAST_PHASE ? 'Skip to end step' : 'Next turn') : `Skip ${whoseWords(info, myUid).replace(/ \(no one is there\)$/, '')}`; // (the label only: the button keeps its icon for the column of icons)
  pass.querySelector('.act-label').textContent = passWords;
  pass.title = passWords;
  pass.classList.toggle('secondary', !mine);
  pass.hidden = meta?.status !== 'playing';
  $('take-back').hidden = !canTakeBack(info, myUid);
  turnClock.update({ key: `${meta?.match ?? 0}:${info.turn}`, at: info.last?.at ?? null });
  const banner = $('turn-banner');
  banner.hidden = false; // always during a match: whose turn it is, and louder when it is yours
  banner.classList.toggle('mine', mine);
  banner.textContent = mine ? `It is your turn (turn ${info.turn}).${turnNote ? ` ${turnNote}` : ''}` : turnWords(info, myUid);
  if (!mine) turnNote = '';
  document.title = mine ? `Your turn - ${baseTitle}` : baseTitle;
}

// Your turn begins: the turn number is set and summoning sickness ends. Drawing and untapping are NOT done for you (some turns have
// exceptions, Kevin 2026-11-06): the Draw and Untap all buttons are there when you are ready.
function startMyTurn(turn) {
  turnNote = 'Summoning sickness ended. Draw and untap when you are ready.';
  if (apply(() => beginTurn(game, turn), `Your turn (turn ${turn}). ${turnNote}`)) playYourTurn(); // may be blocked by the browser until the page has been clicked once: then it is silent
}

let mulliganing = false; // the animation is running: another click waits
// fromOpening: the mulligan screen's own button (its M key presses that button: src/opening-hand.js). Anything else while that screen is up (the library's menu, M
// while the battlefield is looked at) is refused: it took a mulligan the screen didn't show, and a card went missing from it (Kevin, 2026-12-10, log entry 519).
async function doMulligan(fromOpening = false) {
  if (opening.isOpen() && !fromOpening) { say('Use the mulligan screen.', true); return; }
  if (mulliganing || !game) return;
  handView.clearLift();
  const kind = readMulligan(meta?.mulligan); // the host's choice in the lobby (shared/mulligans.mjs)
  if (opening.isOpen()) { // the opening screen moves its own cards (back into the library, then the new hand out of it)
    const before = game;
    let result;
    try { result = takeMulligan(game, kind); } catch (error) { say(error.message, true); return; }
    game = result.game; undoState = emptyUndo();
    if (kind !== 'drawthree') play('shuffle'); // (Houston's three cards each play the draw sound as they come out: onDealCard, log entry 518)
    logMove(before, game);
    render(); sync();
    say(result.message);
    return;
  }
  if (kind === 'drawthree') { // Houston: the hand is kept and 3 cards are drawn (it does not go back into the library); the player then picks 3 for the bottom
    const before = game;
    let result;
    try { result = takeMulligan(game, kind); } catch (error) { say(error.message, true); return; }
    game = result.game; undoState = emptyUndo();
    play('draw');
    logMove(before, game);
    render(); sync();
    say(result.message);
    return;
  }
  try { takeMulligan(game, kind); } catch (error) { say(error.message, true); return; } // refused (no smaller Paris hand) before the hand flies away
  mulliganing = true;
  const nodes = [...$('hand').children].filter((child) => child.classList.contains('card'));
  if (nodes.length && !reducedMotion()) { // the hand gathers, goes into the library and the library is shuffled, then the new hand comes out of it (as on the solo table)
    $('hand').style.visibility = 'hidden';
    try { await gatherIntoPile(nodes, $('hand').getBoundingClientRect(), $('pile-library'), myBack('small')); play('shuffle'); await shuffleAnimation($('pile-library'), myBack('small')); } finally { $('hand').style.visibility = ''; }
  } else play('shuffle');
  mulliganing = false;
  if (!game) return;
  const beforeMulligan = game;
  let result;
  try { result = takeMulligan(game, kind); game = result.game; undoState = emptyUndo(); } catch (error) { say(error.message, true); render(); return; } // (a mulligan cannot be undone: the new hand is dealt)
  logMove(beforeMulligan, game);
  dealer.start(game.zones.hand.length, { pause: reducedMotion() ? SHUFFLE_PAUSE_MS : 0 }); // then the new hand one card at a time (the game is saved at once)
  sync();
  say(result.message);
}

// ---- starting: put back the game saved for this match, or deal a new one ----
// The deck brought to this table: the one the lobby remembered for it, else the first deck of the table's format.
function deckForThisTable() {
  const library = readLibrary(store.get(LIBRARY_KEY), store.get(LEGACY_KEY)).library;
  try {
    const remembered = JSON.parse(store.get(TABLE_DECK_KEY) ?? 'null');
    // a precon used without saving it (the lobby's Use Deck, 2026-12-01) is kept in the note itself
    if (remembered && remembered.code === tableCode && String(remembered.id).startsWith('precon:') && remembered.borrowed?.format === meta.format) {
      const borrowed = readSavedDeck(JSON.stringify(remembered.borrowed.deck));
      if (borrowed) return borrowed;
    }
    const entry = remembered && remembered.code === tableCode ? library.decks.find((d) => d.id === remembered.id && d.format === meta.format) : null;
    if (entry) return entry.deck;
  } catch { /* an unreadable note: fall through to the default */ }
  return defaultDeckFor(library, meta.format)?.deck ?? null;
}

async function beginGame() {
  begun = true;
  $('blocked').hidden = true;
  try {
    lookup = await lookupReady();
  } catch {
    begun = false;
    showBlocked('The card list could not be loaded, so the table cannot tell lands from other cards. Check your connection and try again.', { link: false, retry: true });
    return;
  }
  let stored;
  let fresh = false;
  try {
    stored = await loadGame(tableCode);
  } catch (error) {
    begun = false;
    showBlocked(`Your game could not be loaded (${friendlyMessage(error)}). Try again.`, { link: false, retry: true });
    return;
  }
  const matchNow = meta.match;
  if (stored.public && stored.public.match === matchNow) {
    game = joinGame(stored.public, stored.private, lookup);
    { const deck = deckForThisTable(); deckEnd = null; if (deck) { try { const dealt = makeGame(deck, lookup); deckEnd = dealt.nextUid; game = withDeckCommanders(game, dealt); } catch { /* (no deck end: only tokens can be deleted) */ } } } // (which cards are from the deck, for Delete; and the deck's commanders, entry 402)
    myPhase = readPhase(stored.public.phase);
    lastSaved = game;
    game = settleBoard(game); // an older game has no cells: every card gets one (what changed is saved by the sync below)
    $('deck-line').textContent = 'Your game from before is back.';
    say('Back at your game.');
  } else {
    const deck = deckForThisTable();
    if (!deck) {
      begun = false;
      showBlocked(`You have no saved ${meta.format === 'standard' ? 'Standard' : 'Commander'} deck in this browser, so there is nothing to deal. Import one, then come back to this table.`, { retry: true });
      return;
    }
    game = makeGame(deck, lookup);
    deckEnd = game.nextUid;
    myPhase = null;
    fresh = true;
    logK = 0; // (a new game, a new history: the first save clears the old one)
    lastSaved = null; // nothing is saved for this match yet: the first save writes everything and clears an older match's cards
    $('deck-line').textContent = `${deck.name}: ${plural(mainDeckCount(deck), 'card', 'cards')}. Your hand is dealt.`;
    say(`Dealt ${plural(game.zones.hand.length, 'card', 'cards')}. Life is ${game.life}.`);
  }
  selected = null;
  viewing = null;
  undoState = emptyUndo();
  cardNodes.clear();
  const opens = fresh || store.get(OPENING_KEY) === openingFor();
  if (opens) { introRunning = true; opening.hold(); } // (before the seats are laid out, which would show the help at once, and before anything draws: log entry 339)
  $('game').hidden = false;
  document.body.classList.add('playing', 'seats'); // the Seats table: every player's area looks like the solo table (src/style.css)
  dockPlayers(true);
  renderMyHead();
  layoutSeats();
  clearCorner();
  render();
  sync();
  if (opens) startSequence({ glide: fresh }); // the table glides in (not after a refresh), who goes first, the pan, then the hand comes out of the library
}

// Called whenever the table's status may have changed: the game is dealt once the match is on, and hidden when it is not.
function checkStart() {
  if (!meta) return;
  if (meta.status === 'playing') { if (!begun) beginGame(); return; }
  begun = false;
  game = null;
  opening.close();
  introRunning = false;
  camera.release();
  $('game').hidden = true;
  document.body.classList.remove('playing', 'seats');
  dockPlayers(false);
  clearCorner();
  $('blocked').hidden = true;
  finishRecap(); // (the match ended: its recap is kept for the lobby)
  // The match is over (the host ended it): everyone goes back to the lobby to get ready for the next one.
  if (meta.status === 'lobby' && !endingMatch) location.assign(`/lobby/${tableCode}`); // (the host who ends it goes once End match has freed the leavers' seats)
}

// ---- other players' boards ----
// Each other player's PUBLIC branch, drawn read-only: life, how many cards they hold, battlefield, command zone, graveyard and exile.
// Their hand and library are not here to draw: only their counts are stored in the public branch, and the private branch is not readable.
// Everything comes through readPublic, which drops anything that is not exactly a card (another player's browser wrote it).
let publicAll = {}; // uid -> what that player's public branch holds now
const opponents = new Map(); // uid -> the panel for that player, kept so card pictures are not loaded again

// Another player's library, graveyard and exile, drawn as stacks like your own (src/pile-stack.js): the library shows its back and its count, the graveyard and the exile their top card. A click on the
// graveyard or the exile opens it in the pile window, read-only. Only your own piles take a dropped card (pileAt looks only in #piles-section).
function otherPile(uid, zone, label) {
  const button = make('button', 'opp-pile');
  button.type = 'button';
  button.dataset.owner = uid; button.dataset.zone = zone; // (a card of theirs dropped here is sent to them: log entry 426)
  const stack = mountPileStack(button, { zone, label });
  if (zone === 'library') { button.title = 'Ask to see library'; button.addEventListener('click', () => askFor(uid, 'library')); button.addEventListener('contextmenu', (event) => askMenu(uid, event)); } // (hidden: its owner is asked first, 2026-12-02)
  else button.addEventListener('click', () => openOtherPile(uid, zone));
  return { button, stack };
}

function opponentPanel(uid) {
  let panel = opponents.get(uid);
  if (panel) return panel;
  const section = make('section', 'opponent');
  section.dataset.uid = uid;
  const board = make('div', 'battlefield');
  const command = make('div', 'row opp-command'); command.dataset.empty = 'Empty.';
  const piles = { library: otherPile(uid, 'library', 'Library'), graveyard: otherPile(uid, 'graveyard', 'Graveyard'), exile: otherPile(uid, 'exile', 'Exile') };
  section.className = 'opponent seat-area';
  panel = { section, title: make('h3', 'seat-name'), life: make('strong', 'opp-life'), stats: make('p', 'hint opp-stats'), waiting: make('p', 'hint opp-waiting', 'Has not been dealt a game yet.'), body: make('div', 'opp-body'), board, command, piles, backs: make('div', 'opp-backs'), handPill: make('span', 'hand-pill opp-hand-pill'), view: null, nodes: makeCardNodes({ readOnly: true, printedStats: (card) => printedOf(card, lookup), isCopy: (card) => isCopyCard(card), isBearer: (card) => card.uid === readTracker(opponents.get(uid)?.view?.tr).bearer }) };
  // Another player's counters and the commander damage they have taken: the same nodes as yours, read-only, shown only once something has happened.
  const countersBox = make('div', 'opponent-counters counter-chips'); countersBox.setAttribute('role', 'group'); countersBox.setAttribute('aria-label', 'Counters and commander damage'); countersBox.hidden = true;
  panel.countersBox = countersBox;
  panel.counterList = mountCounterChips(countersBox, { onOpen: () => trackerWindow.open() });
  // The area is laid out like your own (the solo table's look): life at the top left and the name at the top in the middle, their battlefield (wrapped so the style sheet can turn it to face you),
  // their hand as a fan of card backs along the bottom with its count, and their piles and command zone at the bottom right. Their stats line is for a screen reader.
  const field = make('div', 'opp-field'); field.append(board);
  const commandBox = make('div', 'opp-command-zone'); commandBox.append(command, make('span', 'opp-zone-label', 'CMD'));
  const zones = make('div', 'opp-zones'); zones.append(piles.library.button, piles.graveyard.button, piles.exile.button, commandBox);
  const hand = make('div', 'opp-hand'); hand.setAttribute('aria-hidden', 'true'); hand.append(panel.backs);
  hand.addEventListener('contextmenu', (event) => askMenu(uid, event));
  panel.body.append(field, hand, panel.handPill, zones);
  panel.life.title = 'Life';
  const lifeBox = make('div', 'opp-life-box'); lifeBox.append(panel.life, countersBox);
  panel.statusTag = make('span', 'seat-status'); panel.statusTag.hidden = true; // (Reconnecting..., Away N min, Conceded)
  const head = make('div', 'seat-head opp-info'); head.append(make('span', 'plate-dot'), lifeBox, panel.title, panel.statusTag); // (a nameplate: the seat's dot, the name, the life; src/styles/game-shell.css orders them)
  section.append(head, panel.stats, panel.waiting, panel.body);
  opponents.set(uid, panel);
  return panel;
}

// Their hand: as many card backs as they hold (at most 12 drawn; the count says the rest), in a fan. Only the number is known: the cards themselves are in their private branch.
const MAX_BACKS = 12;
function drawBacks(panel, count) {
  const shown = Math.min(count, MAX_BACKS);
  while (panel.backs.children.length > shown) panel.backs.lastElementChild.remove();
  while (panel.backs.children.length < shown) panel.backs.append(make('span', 'opp-back'));
  [...panel.backs.children].forEach((back, index) => { back.style.setProperty('--i', String(index - (shown - 1) / 2)); });
  panel.backs.style.setProperty('--n', String(shown));
  panel.handPill.textContent = `Hand ${count}`;
}

async function renderOpponents() {
  const on = meta?.status === 'playing' && myUid !== null;
  $('opponents').hidden = !on;
  if (!on) return;
  let known;
  try { known = await lookupReady(); } catch { known = () => null; } // without the list every permanent shows in the "other" row
  lookup ??= known; // the same list answers for your own cards and the printed numbers on theirs
  const others = Object.entries(members).filter(([uid]) => uid !== myUid).sort((a, b) => Number(a[1].seat) - Number(b[1].seat));
  document.querySelector('main').dataset.opponents = String(Math.min(others.length, 3)); // how the boards are placed on the one-screen layout
  $('opponents').style.setProperty('--opp-n', String(Math.max(1, Math.min(others.length, 3)))); // (the Seats table: one area per other player, side by side)
  document.body.dataset.seats = String(Math.min(others.length, 3) + 1); // 2, 3 or 4: the layout of the Seats table
  const panels = [];
  const arrivals = []; // [uid, zones before, zones now] of players whose public branch changed
  const theirExits = []; // their cards that went to a graveyard or exile (src/vfx.js cardExit), shown once everything is drawn
  const turnNow = game !== null ? currentTurnInfo() : null; // worked out once for all the panels, not once per player
  const tableTurnNow = (turnNow ?? currentTurnInfo()).turn;
  setDamageTurn(tableTurnNow);
  for (const [uid, member] of others) {
    const panel = opponentPanel(uid);
    panel.title.textContent = `Seat ${member.seat}: ${member.name}`; // names are other people's text: put in as text, never as markup
    panel.section.style.setProperty('--seat-color', playerColor(uid));
    panel.section.style.setProperty('--seat-ink', inkOn(playerColor(uid))); // (text on their color: dark or light, whichever reads better)
    const theirTurn = turnNow !== null && turnNow.uid === uid;
    panel.section.classList.toggle('active', theirTurn);
    if (theirTurn) panel.title.append(make('span', 'turn-mark', 'their turn'));
    // A public branch left over from an earlier match does not count: this match's game is the one with this match's number.
    // A player with no game for this match (a test bot, or someone still loading) is drawn as a BLANK game: starting life, an empty battlefield grid, empty piles (Kevin, 2026-11-23: so the
    // grid of every seat can be seen and tested with bots). Nothing is written: it is only how this page draws them.
    const dealt = publicAll[uid]?.match === meta.match ? readPublic(publicAll[uid], known) : null;
    const lastSeen = dealt ? seenZones.get(uid) : null; // (death and exile: their cards that left, with their places, read before this redraws their board or the plane)
    if (lastSeen?.match === meta.match) theirExits.push(...exitsOf(uid, lastSeen.zones, dealt.zones));
    if (lastSeen?.match === meta.match) moveSounds(zoneSounds(lastSeen, dealt)); // (their land, their creature dying, their life: the same sounds as mine)
    const view = dealt ?? readPublic({ life: meta?.format === 'commander' ? 40 : 20 }, known);
    view.zones.battlefield = withLiveEffects(view.zones.battlefield, tableTurnNow); // (until end of turn: an effect from an earlier turn is not drawn, even before its owner's page takes it off)
    panel.view = view;
    panel.name = member.name;
    panel.section.toggleAttribute('data-blank', dealt === null);
    panel.waiting.hidden = true;
    panel.body.hidden = false;
    panel.stats.hidden = false;
    panel.life.hidden = false;
    {
      panel.countersBox.hidden = !panel.counterList.update(chipEntries(view.pc, view.cd, commanderDamageSeatsFor(members, view.cd, meta?.format), view.tr));
      if (trackerWindow.isOpen()) trackerWindow.update(); // (what they have shows in its Others part)
      showTrackerButton(); // (their dungeon, Ring or initiative, or a marked card of theirs)
      showLife(panel.life, view.life);
      panel.life.setAttribute('aria-label', `Life ${view.life}`);
      panel.stats.textContent = dealt ? `Hand ${view.counts.hand} · Library ${view.counts.library}` : 'No game yet';
      panel.section.dataset.life = String(view.life);
      const theirCols = fitBoard(panel.board).cols; // (their board on my screen: as many columns as it holds here; a card stored further right than that is drawn at its right edge)
      const cells = placeAll(view.zones.battlefield, isLandCard);
      if (theirCols) for (const [uid, cell] of cells) if (cell.col > theirCols - CARD_COLS) cells.set(uid, { ...cell, col: theirCols - CARD_COLS });
      panel.nodes.place(panel.board, view.zones.battlefield, { battlefield: true, cells, sharp: true }); // their battlefield on the same kind of grid, each card on the cell they stored
      watchBoardSize(panel.board);
      panel.nodes.place(panel.command, view.zones.command, { sharp: sharedOn ? 'large' : true }); // (their commanders sharp too, large on the shared table, 2026-11-28)
      drawEmblemCounts(panel.command, view.zones.command);
      drawOtherSlots(panel.command, otherCommandSlots(view)); // (two slots, each commander with its own tax, also once it is out: Kevin's friends, 2026-11-26)
      panel.piles.library.stack.update({ count: view.counts.library });
      for (const zone of ['graveyard', 'exile']) panel.piles[zone].stack.update({ count: view.zones[zone].length, top: view.zones[zone][0] ?? null });
      drawBacks(panel, view.counts.hand);
    }
    if (viewingOther?.uid === uid) renderViewer(); // their pile is open in the window: show it as it is now
    panels.push(panel.section);
    if (dealt) { // (only a real game of this match; the first one this page sees is only remembered, so a refresh never replays an old cast)
      const seen = seenZones.get(uid);
      if (seen?.match === meta.match) arrivals.push([uid, seen.zones, dealt.zones]);
      seenZones.set(uid, { match: meta.match, zones: dealt.zones, life: dealt.life });
    }
  }
  for (const [uid, panel] of opponents) if (!others.some(([other]) => other === uid)) { opponents.delete(uid); panel.section.remove(); }
  renderMyHead(turnNow);
  renderStatuses();
  renderHistory(); // (everyone's entries come with their public branches)
  announceRolls();
  layoutSeats();
  if (sharedOn && game) renderPlane(); // (the other players' cards on the Shared view's plane come with their public branches)
  for (const [uid, before, after] of arrivals) celebrate(uid, before, after); // (after everything is drawn, so the effect is on the card where it now is)
  cardExitsShown(theirExits); // (after everything is drawn: each ghost starts where the card was and flies to where its pile is now)
  noteMatch(); // (game over and the recap: what every board shows now)
  noteMonarch();
  noteInitiative();
  noteDayNight();
  endOldEffects();
  castGlow?.update(); // (a cost line on their board changes what I can cast: log entry 508)
}

// ---- the Monarch token (Kevin, 2026-12-08; shared/monarch.mjs) ----
// Whoever has "The Monarch" token on their board is the Monarch: in Seats and Grid the player whose battlefield it is on, in the Shared view the player whose home it is over.
// Each page sets or clears only its OWN Monarch mark (pc.monarch), and only when the holder changes, so a player who marked themselves by hand keeps it until a token turns
// up on someone else's board. Only one token is used: making a second one offers to move the one that is out (moveMonarch).
let monarchSeen; // the holder this page saw last (undefined: not looked yet, which counts as a change, so a refresh agrees with the table)
let monarchMatch = null;
// Every seated player's battlefield this page knows, in seat order (the same on every page): { uid: cards }. The Monarch and the Day/Night token look for their token in it.
function battlefieldsNow() {
  const fields = {};
  for (const [uid] of seatedMembers()) {
    if (uid === myUid) { if (game) fields[uid] = game.zones.battlefield; continue; }
    const view = publicAll[uid]?.match === meta?.match ? opponents.get(uid)?.view : null;
    if (view) fields[uid] = view.zones.battlefield;
  }
  return fields;
}
// The first Monarch token on the table, in seat order (the same on every page), with who holds it: { token: { owner, uid } | null, holder: uid | null }.
function monarchNow() { return holderOf(monarchTokens(battlefieldsNow())); }
// The first of these tokens and who holds it (the Monarch and The Initiative alike).
function holderOf([token]) {
  if (!token) return { token: null, holder: null };
  if (!sharedOn) return { token, holder: monarchHolder(token) };
  const homes = Object.fromEntries(seatedMembers().map(([uid, member]) => [uid, homeOf(String(member.seat), seatList())]).filter(([, home]) => home));
  const cell = (token.owner === myUid ? myPlaneCells() : theirPlaneCells(token.owner)).get(token.uid) ?? null;
  return { token, holder: monarchHolder({ ...token, cell }, homes) };
}
// Until end of turn (Kevin, 2026-12-08; shared/end-of-turn.mjs): once the table's turn has passed, my cards' effects from the turn before are taken off and saved, with no history
// line and no Undo step (every other page already leaves them out when it draws).
function endOldEffects() {
  if (meta?.status !== 'playing' || !game || endEffects(game, currentTurnInfo().turn) === game) return;
  queueMicrotask(() => { // (not in the middle of a redraw)
    if (!game) return;
    const ended = endEffects(game, currentTurnInfo().turn);
    if (ended === game) return;
    game = ended;
    render();
    sync();
  });
}
function noteMonarch() {
  if (meta?.status !== 'playing' || !game || !myUid) return;
  if (monarchMatch !== meta.match) { monarchMatch = meta.match; monarchSeen = undefined; }
  const { holder } = monarchNow();
  const change = monarchMarkChange(monarchSeen, holder, myUid);
  monarchSeen = holder;
  if (change === null || Boolean(game.pc?.monarch) === change) return; // (already as it should be: nothing written, no history line)
  queueMicrotask(() => { // (not in the middle of a redraw: apply redraws)
    if (!game || Boolean(game.pc?.monarch) === change) return;
    apply(() => changePlayerCounter(game, 'monarch', change ? 1 : -1), change ? 'You are the Monarch.' : `${members[holder]?.name ?? 'Another player'} is the Monarch now.`);
  });
}
// The Initiative token (Kevin, 2026-12-09, log entry 491: "similar to the monarch token"; he chose that it only moves the mark): whoever has the Undercity token turned to The
// Initiative on their board has the initiative, the same rules as the Monarch above. Venturing stays in the Dungeon and Ring window.
let initiativeSeen;
let initiativeMatch = null;
function noteInitiative() {
  if (meta?.status !== 'playing' || !game || !myUid) return;
  if (initiativeMatch !== meta.match) { initiativeMatch = meta.match; initiativeSeen = undefined; }
  const { holder } = holderOf(initiativeTokens(battlefieldsNow()));
  const change = monarchMarkChange(initiativeSeen, holder, myUid);
  initiativeSeen = holder;
  if (change === null || Boolean(game.pc?.initiative) === change) return;
  queueMicrotask(() => {
    if (!game || Boolean(game.pc?.initiative) === change) return;
    apply(() => changePlayerCounter(game, 'initiative', change ? 1 : -1), change ? 'You have the initiative.' : `${members[holder]?.name ?? 'Another player'} has the initiative now.`);
  });
}
// A second Monarch token was asked for while one is out: say where it is, and offer to move it to the pointer (where the menu was opened). In the Shared view anyone
// moves any card; in Seats and Grid my own token moves on my board, and another player's is sent to their graveyard (a token that leaves the battlefield is gone) and
// a new one made on mine, which comes to the same thing.
async function moveMonarch(there, spec, near) { return moveSingle(there, near, 'The Monarch', (next) => createToken(next, spec, { near }).game); }
// Only one of this token on the table (the Monarch, The Initiative): offer to move the one that is out to my pointer. makeIt(game) makes a new one on my board.
async function moveSingle(there, near, name, makeIt) {
  const whose = there.owner === myUid ? 'your board' : `${members[there.owner]?.name ?? 'another player'}'s board`;
  if (!sharedOn && there.owner === myUid && !near) { say(`${name} is already on your board.`); return; }
  if (!(await askConfirm({ title: `${name} is already out`, message: `It is on ${whose}. Only one is used.`, confirmLabel: 'Move it to my pointer' }))) return;
  if (!game) return;
  if (sharedOn) {
    const seat = String(members[there.owner]?.seat ?? '');
    movePlane(seat, there.uid, near ?? planeCell(null, null, myHomeNow()));
    say(`Moved ${name}.`);
    return;
  }
  if (there.owner === myUid) { apply(() => placeCard(game, there.uid, near.col, near.row), `Moved ${name}.`); return; }
  await act(async () => {
    await sendMove(tableCode, there.owner, there.uid, 'graveyard');
    apply(() => makeIt(game), `Took ${name}.`);
  });
}

// ---- day and night (Kevin, 2026-12-08; shared/day-night.mjs, src/day-night.js) ----
// The Day/Night token that counts (the first in seat order) lights the table for everyone. Each page asks only its own player, about their own daybound cards, and offers to place
// the token when one of theirs comes in and none is out. Only one token is used: asking the picker for a second one says where it is.
const dayNight = dayNightWatcher({
  turn: (uids, words) => apply(() => uids.reduce((next, uid) => turnOver(next, uid), game), words.done),
  place: () => { placeDayNight(); },
});
function noteDayNight() {
  if (meta?.status !== 'playing' || !game) return;
  const [token] = dayNightTokens(battlefieldsNow());
  dayNight.note(token ?? null, game.zones.battlefield, meta.match);
}
async function placeDayNight() {
  const data = await loadTokens();
  const row = data?.tokens.find((each) => isDayNightToken({ tok: true, n: each.name, t: each.type }));
  if (!row || !game) { say('Tokens didn’t load. Check your connection.', true); return; }
  if (dayNightTokens(battlefieldsNow()).length) return; // (someone placed one meanwhile)
  apply(() => createToken(game, { n: row.name, tt: row.type, i: row.printings[0].id }).game, 'It is day: placed the Day/Night token.');
}

// ---- game over and the recap (Kevin, 2026-12-08; shared/match-recap.mjs, src/recap.js) ----
// The game is over when at most one seated player is neither conceded nor marked dead. Every page works that out from the member fields, and gathers its own recap
// of the match from what it already sees (everyone's life, battlefield and commander damage), kept in the tab so a refresh keeps it and the lobby can show it.
let recap = null; // this match's recap, as this page gathered it
let recapText = ''; // what was last kept in the tab (written only when it changes)
let overSeen = null; // whether the game was over at this page's last look (null: not looked yet, so a refresh shows the banner without its burst)
let bannerHidden = false; // Hide was pressed: not again unless the game goes on and ends again
const seatedMembers = () => Object.entries(members).filter(([, member]) => ['1', '2', '3', '4'].includes(String(member?.seat))).sort((a, b) => Number(a[1].seat) - Number(b[1].seat));
const damageTaken = (cd) => Object.values(cd ?? {}).reduce((sum, value) => sum + (Number.isSafeInteger(value) ? value : 0), 0);
function keepRecap() {
  const text = recap ? JSON.stringify(recap) : '';
  if (!recap || text === recapText) return;
  recapText = text;
  try { sessionStorage.setItem(RECAP_KEY(tableCode, recap.match), text); } catch {} // (a full or blocked store: the recap is only on this page)
}
function noteMatch() {
  if (meta?.status !== 'playing' || !game || !Number.isSafeInteger(meta.match)) return;
  if (recap?.match !== meta.match) {
    let kept = null;
    try { kept = readRecap(sessionStorage.getItem(RECAP_KEY(tableCode, meta.match))); } catch {}
    recap = kept?.match === meta.match ? kept : newRecap(meta.match, Date.now());
    recapText = ''; overSeen = null; bannerHidden = false;
  }
  const players = seatedMembers().map(([uid, member]) => {
    const look = { uid, name: member.name ?? '', color: playerColor(uid), out: hasConceded(member, meta) ? 'conceded' : isMarkedDead(member, meta) ? 'dead' : null };
    if (uid === myUid) return { ...look, life: game.life, battlefield: game.zones.battlefield.map((card) => card.uid), cd: damageTaken(game.cd) };
    const view = publicAll[uid]?.match === meta.match ? opponents.get(uid)?.view : null; // (no game of this match yet: only their name and whether they are out)
    return view ? { ...look, life: view.life, battlefield: view.zones.battlefield.map((card) => card.uid), cd: damageTaken(view.cd) } : look;
  });
  recap = noteRecap(recap, { turn: currentTurnInfo()?.turn, players });
  const state = gameOverState(members, meta);
  if (state.over && recap.endedAt === null) recap = endRecap(recap, Date.now(), state.winner);
  else if (!state.over && recap.endedAt !== null) recap = reopenRecap(recap); // (a player marked dead by mistake was unmarked: the game goes on)
  keepRecap();
  renderGameOver(state);
}
function renderGameOver(state) {
  const was = overSeen;
  overSeen = state.over;
  const hosting = host === myUid;
  $('end-match').classList.toggle('ending-ready', state.over && hosting);
  if (!state.over) { hideGameOver(); bannerHidden = false; return; }
  if (bannerHidden) return;
  const names = Object.fromEntries(Object.entries(members).map(([uid, member]) => [uid, member?.name ?? '']));
  const color = state.winner ? playerColor(state.winner) : null;
  const made = showGameOver({ ...gameOverWords(state, names, myUid, hosting), color, host: hosting, onRecap: openMatchRecap, onEnd: () => $('end-match').click(), onHide: () => { bannerHidden = true; } });
  if (made && was === false) winBurst(made, { color: color ?? 'var(--gold)' }); // (only when this page saw the game end: never on a load or a refresh)
  if (made && was === false && state.winner) playVictory(); // one of Kevin's two victory sounds at random, for everyone at the table (log entry 485)
}
function openMatchRecap() {
  if (recap) showRecap(recapView(recap, seatedMembers().map(([uid]) => uid), Date.now()));
}
// The match ended (the host's End match): nothing more is noted, and the recap stays in the tab for the lobby, which shows it once.
function finishRecap() {
  hideGameOver();
  if (!recap) return;
  if (recap.endedAt === null) recap = endRecap(recap, Date.now(), null);
  keepRecap();
}

// ---- the size of a battlefield's grid (Kevin, 2026-11-20): it fills its room from the far left to the piles with SQUARE cells, 40 rows (cards one size up from the solo table's 50) and as many columns as
// the room holds. My own board sets the grid used to place and drop my cards (shared/board-grid.mjs setBoardSize); another player's board only sets how many columns it is drawn with. ----
const TABLE_ROWS = 30; // (Grid and Shared views; Sidebar view uses SIDEBAR_ROWS, one card size smaller: Kevin, 2026-11-26)
const SIDEBAR_ROWS = 40;
const tableRows = () => (document.body.dataset.view === 'sidebar' ? SIDEBAR_ROWS : TABLE_ROWS);
// // (40 until 2026-11-23, when Kevin asked for the cards one size up again: 50 on the solo table, then 40, then 30. It must be a whole number of card heights, 10 rows: setBoardSize refuses anything else and the drag would then work in the old size, as 32 did)
setBoardSize({ cols: 112, rows: TABLE_ROWS });
function fitBoard(element, mine = false) {
  if (mine && sharedOn) { // the Shared view: one plane of a fixed size (shared/plane.mjs), moved and zoomed by its camera
    element.style.setProperty('--cols', String(PLANE_COLS)); element.style.setProperty('--rows', String(PLANE_ROWS));
    return { cols: PLANE_COLS, changed: setBoardSize({ cols: PLANE_COLS, rows: PLANE_ROWS, loose: true }) };
  }
  if (mine) element.style.removeProperty('--rows');
  const width = element?.clientWidth ?? 0; const height = element?.clientHeight ?? 0; // (the size in the layout: a small copy in the Sidebar column is the same size, only scaled)
  if (!width || !height) return { cols: null, changed: false };
  const cols = Math.max(CARD_COLS, Math.floor(width / (height / tableRows()) + 0.001));
  if (element.style.getPropertyValue('--cols') !== String(cols)) element.style.setProperty('--cols', String(cols));
  return { cols, changed: mine ? setBoardSize({ cols, rows: tableRows() }) : false };
}
const watchedBoards = new WeakSet();
let refitFrame = 0;
const boardResized = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
  if (refitFrame) return;
  refitFrame = requestAnimationFrame(() => { refitFrame = 0; if (fitBoard($('battlefield'), true).changed && game) render(); if (meta?.status === 'playing') renderOpponents(); }); // (once a frame at most)
}) : null;
function watchBoardSize(element) { if (boardResized && element && !watchedBoards.has(element)) { watchedBoards.add(element); boardResized.observe(element); } }
watchBoardSize($('battlefield'));

// ---- where the areas are: Grid view (every area at once) or Sidebar view (one large; the seat cards in the rail open the others) ----
// The areas are the same elements in both views; Sidebar view hides the ones that are not shown large (class offstage). Your hand stays yours: when another player is shown large,
// it moves into their area, where their own hand would be.
// Which view is the TABLE's, picked by the host in the lobby (meta/view; Kevin, 2026-11-20): there is no switch on this page.
const seatsView = () => (meta?.view === 'sidebar' || meta?.view === 'shared' ? meta.view : 'grid'); // (Shared: everyone on one plane, 2026-11-25)
let focusUid = null; // in Sidebar view, the player shown large (null: you)
const floatingBars = []; // the history bar and the action bar, once they are mounted (further down)
// The pixels at the right of the window the floating tools keep out of: the rail, while it shows (a tool dragged over it still docks there: the pointer decides that).
const columnRoom = () => ({ right: document.body.classList.contains('rail-on') ? document.querySelector('.tool-dock[data-dock="rail"]')?.offsetWidth ?? 0 : 0 });

// The other players in turn order after you (clockwise from your seat): the first is the one who plays after you.
function othersInOrder() {
  const mine = Number(members[myUid]?.seat ?? 1);
  return [...opponents.keys()].sort((a, b) => ((Number(members[a]?.seat ?? 0) - mine + 8) % 4) - ((Number(members[b]?.seat ?? 0) - mine + 8) % 4));
}
function mySeatTitle() { const me = members[myUid]; return me ? `Seat ${me.seat}: ${me.name}` : 'You'; } // (no "(You)": your own name glows instead, Kevin 2026-11-28)
function renderMyHead(turnNow = game !== null ? currentTurnInfo() : null) {
  $('my-name').textContent = mySeatTitle();
  if (game) showLife($('my-plate-life'), game.life); else $('my-plate-life').textContent = '';
  $('seat-me').classList.toggle('active', turnNow !== null && turnNow.uid === myUid);
  $('seat-me').style.setProperty('--seat-color', playerColor(myUid));
}
// ---- the Shared view (Kevin, 2026-11-25; shared/plane.mjs): every battlefield on ONE plane; anyone moves any card ----
// Your cards are your battlefield's own children (the usual drag and menus); another player's are in their own layer (.plane-layer[data-owner]), moved by src/plane-drag.js.
// A card's place is its plane entry (tables/{code}/plane/{seat}/{uid}) when it has one, else its cell in its owner's area. Only the place is shared: tapping, counters and
// moving a card to a pile stay with its owner, and hands and libraries stay private.
let sharedOn = false;
let planeRaw = {};
let planeWatching = false;
const planeLayers = new Map(); // uid -> { layer, nodes }
const PLANE_CELL_PX = 16;
const seatList = () => Object.values(members).map((member) => String(member.seat));
const mySeatNow = () => String(members[myUid]?.seat ?? '1');
const myHomeNow = () => homeOf(mySeatNow(), seatList()) ?? { x: 0, y: 0, w: HOME_COLS, h: HOME_ROWS };
const planeEntry = (seat, uid) => readPlaneEntry(planeRaw?.[seat]?.[uid], meta?.match);
const byPlaneZ = (cards, seat) => [...cards].sort((a, b) => (planeEntry(seat, a.uid)?.z ?? 0) - (planeEntry(seat, b.uid)?.z ?? 0)); // (moved last, drawn on top)
// Another player's cards on the Shared view's plane: uid -> { col, row } (their stored place, else their cell inside their home).
function theirPlaneCells(uid) {
  const view = opponents.get(uid)?.view;
  const seat = String(members[uid]?.seat ?? '');
  if (!view) return new Map();
  const home = homeOf(seat, seatList());
  const base = placeAll(view.zones.battlefield, isLandCard);
  return new Map(view.zones.battlefield.map((card) => [card.uid, planeCell(base.get(card.uid), planeEntry(seat, card.uid), home)]));
}
function myPlaneCells() {
  const base = boardCells(game);
  const home = myHomeNow();
  const seat = mySeatNow();
  return new Map(game.zones.battlefield.map((card) => [card.uid, planeCell(base.get(card.uid), planeEntry(seat, card.uid), home)]));
}
const nextPlaneZ = () => 1 + Math.max(0, ...Object.values(planeRaw ?? {}).flatMap((cards) => Object.values(cards ?? {}).map((entry) => (Number.isInteger(entry?.z) ? entry.z : 0))));
let planeRefusedSaid = false;
// Moves one card on the plane: shown at once, stored as its plane entry (any member may write it while the match is on).
// Where a token or copy made from a right-click menu goes (2026-12-04 feedback): at the point the menu was opened, a copy one card higher so it does not hide the card
// it copies. In the Shared view that is a place on the table, set with movePlane once the card is made (placeMade); elsewhere a cell of my battlefield. null: the usual place.
let menuPoint = null;
function menuCell(above, point = menuPoint) {
  if (!point) return null;
  const rect = planeFlatRect() ?? $('battlefield').getBoundingClientRect();
  const at = (y) => { const flat = planeFlatten(point.x, y); return anchorAtPoint(rect, flat.x, flat.y); };
  return (above ? at(point.y - (rect.height * CARD_ROWS) / BOARD_ROWS) : null) ?? at(point.y);
}
// The cards a change added to my battlefield, put on the Shared view's table at that cell.
function placeMade(before, cell) {
  if (!sharedOn || !cell || !game || !before) return;
  const known = new Set(before.zones.battlefield.map((card) => card.uid));
  for (const card of game.zones.battlefield) if (!known.has(card.uid)) movePlane(mySeatNow(), card.uid, cell);
}
function movePlane(seat, uid, cell, { draw = true } = {}) {
  const entry = entryFor(cell, nextPlaneZ(), myUid, meta?.match);
  if (!entry) { console.warn('Overloaded: no place on the table for', uid, JSON.stringify(cell)); return; } // (said in the console: a move that cannot be kept used to fail with no word, 2026-12-07)
  planeRaw = { ...planeRaw, [seat]: { ...(planeRaw?.[seat] ?? {}), [uid]: entry } };
  savePlaneMove(tableCode, { seat, uid, entry }).catch((error) => { console.warn('Overloaded: table place refused for', uid, JSON.stringify(entry), error?.message); if (!planeRefusedSaid) { planeRefusedSaid = true; say('Not moved for the others: the database rules need updating.', true); } });
  if (draw && game) render();
}
// Tapping and untapping in the Shared view (2026-12-02): a card shows at its plane entry, not its stored cell, so the solo table's "a tapped card steps out of its pile" is worked
// out on the plane: the game is given its plane cells, the tap runs, and every card it moved is moved on the plane. The stored cells stay as they were. Elsewhere it just runs.
function onPlane(run) {
  if (!sharedOn || !game) return run(game);
  const done = runOnPlane(game, myPlaneCells(), run, { turned: facingOf(mySeatNow(), seatList()) === 2 });
  if (!done) return game;
  const seat = mySeatNow();
  for (const { uid, cell } of done.moves) movePlane(seat, uid, cell, { draw: false });
  return done.game;
}
// Your own cards moved on the plane: one, a pile (Shift or held) or the cards you picked, each by the same number of cells.
// Attaching in the Shared view (2026-12-02): the same rules as elsewhere (shared/attach.mjs), worked out on my cards' plane cells in the order they are drawn.
// The new card goes behind the ones already attached, so they are moved again after it, and the card they are on last: each move draws a card on top.
const PLANE_MAX = { col: MAX_X, row: MAX_Y };
function planeList() {
  const cells = myPlaneCells();
  return byPlaneZ(game.zones.battlefield, mySeatNow()).map((card) => ({ ...card, px: cells.get(card.uid).col, py: cells.get(card.uid).row }));
}
function attachOnPlane(uid, hostUid, name) {
  const place = attachPlace(planeList(), uid, hostUid, attachable, { side: attachSide(), max: PLANE_MAX });
  if (!place) return;
  const seat = mySeatNow();
  const cells = myPlaneCells();
  movePlane(seat, uid, place.cell, { draw: false });
  for (const rider of [...place.riders].reverse()) movePlane(seat, rider.uid, cells.get(rider.uid), { draw: false });
  movePlane(seat, hostUid, cells.get(hostUid), { draw: false });
  say(`Attached ${name} to ${game.zones.battlefield.find((c) => c.uid === hostUid)?.n ?? 'a card'}.`);
  render();
}
function dropOnPlane({ uid, col, row, whole, group, name }) {
  const cells = myPlaneCells();
  const start = cells.get(uid);
  if (!start) return;
  let uids = [uid];
  if (group) uids = group.filter((each) => cells.has(each));
  else if (whole) uids = game.zones.battlefield.filter((card) => { const at = cells.get(card.uid); return at && at.col === start.col && at.row === start.row; }).map((card) => card.uid);
  const seat = mySeatNow();
  const list = planeList(); // (what is attached to a moved card goes with it, behind it: moved first, the farthest first)
  if (!group && !whole) { // one card let go near a pile it could join joins it (2026-12-03 feedback), worked out on the plane; the pile it left does not pull it back
    const card = list.find((each) => each.uid === uid);
    const to = card ? snapToStack(list, card, { col, row }, PLANE_SNAP, start) : { col, row };
    col = to.col; row = to.row;
  }
  const moving = [];
  for (const each of uids) {
    for (const rider of [...attachmentsOf(list, each, attachable, PLANE_MAX)].reverse()) if (!uids.includes(rider.uid) && !moving.includes(rider.uid)) moving.push(rider.uid);
    if (!moving.includes(each)) moving.push(each);
  }
  for (const each of moving) { const at = cells.get(each); movePlane(seat, each, { col: at.col + col - start.col, row: at.row + row - start.row }, { draw: false }); }
  say(uids.length > 1 ? `Moved ${uids.length} cards.` : `Moved ${name}.`);
  render();
}
// ---- test bots get a deck (Kevin, 2026-11-28: for debugging and testing): the host's page, which signed its bots in from the lobby, deals each of them a game of blank
// cards once per match and saves it as that bot (the same first save as a player's). The bot then sits still: nobody plays its cards.
const BLANK_CARD = '00000000-0000-4000-8000-0000000000b1';
const BLANK_COMMANDER = '00000000-0000-4000-8000-0000000000b2';
const BLANK_DECK = { cards: [{ i: BLANK_COMMANDER, n: 'Blank commander', qty: 1, section: 'commander' }, { i: BLANK_CARD, n: 'Blank card', qty: 99, section: 'main' }], commander: [BLANK_COMMANDER] };
const botsDealt = new Set(); // uid:match already dealt (or being dealt) by this page
function dealBots() {
  if (!meta || meta.status !== 'playing' || meta.host !== myUid || !tableCode) return;
  for (const [uid, member] of Object.entries(members)) {
    const seat = String(member?.seat ?? '');
    if (uid === myUid || member?.name !== `Bot ${seat}` || publicAll[uid]?.match === meta.match) continue;
    const key = `${uid}:${meta.match}`;
    if (botsDealt.has(key)) continue;
    botsDealt.add(key);
    const match = meta.match;
    import('../../src/db.js').then(async ({ botClient }) => {
      const bot = botClient(seat);
      if ((await bot.uid()) !== uid) return; // (not a bot of this browser)
      const dealt = makeGame(BLANK_DECK, () => ({ t: '', m: '', k: [] }));
      const writes = gameWrites(uid, null, dealt);
      writes[`public/${uid}/match`] = match; writes[`public/${uid}/log`] = null; writes[`public/${uid}/tax`] = null;
      await bot.save(tableCode, writes);
    }).catch(() => { botsDealt.delete(key); });
  }
}

// ---- the Shared view: anyone taps any card and changes anyone's life (2026-11-26 feedback; the rules allow it only in the Shared view during a match) ----
// Another player's change lands on MY stored branch; my page takes it into my game (it is stored already, so nothing is saved again). My own writes are seen by the
// database's local copy at once, so a stored value that differs from my game is someone else's.
let storedLifeSeen = null; // the last life total of mine read from the database
// ...and, the same way, my commander damage and the tapped state of my cards as last read: only a value that CHANGED in the database is someone else's. Taking any value that differed
// from my screen took back my own taps and damage clicks before my save had gone out, so fast clicks bounced back (2026-12-03 feedback).
let storedCdSeen = null;
let storedPcSeen = null; // (log entry 425)
const storedTapSeen = new Map(); // uid -> tapped, as last read
function adoptRemoteChanges() {
  if (!game || !myUid) return;
  const mine = publicAll[myUid];
  if (!mine || mine.match !== meta?.match) return;
  let changed = false;
  let next = game;
  // (in every view: the life options write other players' life, 2026-12-02). Only a CHANGE of the stored total is someone else's: right after my own move the stored total is
  // still the old one until my save goes out, and taking that in put my life back (found by the live check: Bob drained 3 and stayed at 40).
  if (Number.isSafeInteger(mine.life) && mine.life !== storedLifeSeen) { const first = storedLifeSeen === null; storedLifeSeen = mine.life; if (!first && mine.life !== game.life) { next = { ...next, life: mine.life }; changed = true; } }
  // (counters someone else changed for me, in every view: log entry 425; only a CHANGE of what is stored, as for life)
  const storedPc = mine.pc && typeof mine.pc === 'object' ? Object.fromEntries(Object.entries(mine.pc).filter(([, v]) => Number.isSafeInteger(v) && v > 0)) : {};
  const pcKey = JSON.stringify(Object.fromEntries(Object.entries(storedPc).sort()));
  const pcMine = JSON.stringify(Object.fromEntries(Object.entries(next.pc ?? {}).filter(([, v]) => v > 0).sort()));
  if (storedPcSeen !== null && pcKey !== storedPcSeen && pcKey !== pcMine) { if (Object.keys(storedPc).length) next = { ...next, pc: storedPc }; else { const { pc: _gone, ...rest } = next; next = rest; } changed = true; }
  storedPcSeen = pcKey;
  if (!sharedOn) { if (changed) { game = next; render(); } return; }
  // commander damage someone else set for me (stored as { seat: damage }, none for 0)
  const storedCd = mine.cd && typeof mine.cd === 'object' ? mine.cd : {};
  const cdNow = Object.fromEntries(Object.entries(storedCd).filter(([, v]) => Number.isSafeInteger(v) && v > 0));
  const cdMine = Object.fromEntries(Object.entries(game.cd ?? {}).filter(([, v]) => v > 0));
  const cdKey = JSON.stringify(cdNow);
  if (storedCdSeen !== null && cdKey !== storedCdSeen && cdKey !== JSON.stringify(cdMine)) { next = { ...next, cd: cdNow }; changed = true; }
  storedCdSeen = cdKey;
  const stored = Object.values(mine.battlefield && typeof mine.battlefield === 'object' ? mine.battlefield : {});
  const battlefield = next.zones.battlefield.map((card) => {
    const there = stored.find((each) => each?.u === card.uid);
    if (!there) return card;
    const before = storedTapSeen.get(card.uid);
    storedTapSeen.set(card.uid, there.x === 1);
    if (before === undefined || before === (there.x === 1) || (there.x === 1) === Boolean(card.tapped)) return card;
    changed = true;
    return { ...card, tapped: there.x === 1 };
  });
  if (!changed) return;
  game = { ...next, zones: { ...next.zones, battlefield } };
  render();
}
// Taps or untaps another player's card (its place in their stored battlefield), or changes their life by `delta`.
function tapOthersCard(owner, uid) {
  const list = publicAll[owner]?.battlefield;
  const key = list && typeof list === 'object' ? Object.keys(list).find((k) => list[k]?.u === uid) : null;
  if (key === null || key === undefined) return;
  const tapped = list[key].x === 1;
  stepOutOnPlane(owner, uid, !tapped);
  writeShared(tableCode, { [`public/${owner}/battlefield/${key}/x`]: tapped ? null : 1 }).then(() => say(`${tapped ? 'Untapped' : 'Tapped'} ${members[owner]?.name ?? 'their'}’s ${list[key].n ?? 'card'}.`)).catch((error) => say(`Not tapped (${friendlyMessage(error)}).`, true));
}
// Another player's card tapped or untapped on the plane steps out of its pile (or back) as mine do (onPlane): worked out on their board as I see it, moved by its plane entry.
function stepOutOnPlane(owner, uid, want) {
  const view = opponents.get(owner)?.view;
  const member = members[owner];
  if (!view || !member) return;
  const seat = String(member.seat);
  const home = homeOf(seat, seatList());
  const base = placeAll(view.zones.battlefield, isLandCard);
  const cells = new Map(view.zones.battlefield.map((card) => [card.uid, planeCell(base.get(card.uid), planeEntry(seat, card.uid), home)]));
  try {
    const done = runOnPlane(view, cells, (start) => setTapped(start, uid, want), { turned: facingOf(seat, seatList()) === 2 });
    for (const { uid: each, cell } of done?.moves ?? []) movePlane(seat, each, cell, { draw: false });
  } catch { /* (not on their battlefield as I see it: only the tap is written) */ }
}
function changeOthersLife(owner, delta) {
  const life = publicAll[owner]?.life;
  if (!Number.isSafeInteger(life)) return;
  writeShared(tableCode, { [`public/${owner}/life`]: life + delta }).catch((error) => say(`Not changed (${friendlyMessage(error)}).`, true));
}
// The piles on the plane: each block is moved into a wrapper placed on its seat's pile column (shared/plane.mjs pilesOf), and put back where it was when the Shared view goes.
const planePileWraps = new Map(); // key ('me' or a uid) -> { wrap, element, parent, next }
function placePlanePiles(key, element, seat, seats) {
  const box = pilesOf(seat, seats);
  if (!element || !box) return;
  let entry = planePileWraps.get(key);
  if (!entry) {
    const wrap = make('div', `plane-piles plane-keep${key === 'me' ? ' mine' : ''}`);
    if (key !== 'me') wrap.dataset.owner = key; // (whose piles these are: every player's cards are numbered from c1, see ownerOf)
    entry = { wrap, element, parent: element.parentElement, next: element.nextSibling };
    planePileWraps.set(key, entry);
  }
  if (entry.element.parentElement !== entry.wrap) entry.wrap.append(entry.element);
  const board = $('battlefield');
  if (entry.wrap.parentElement !== board) board.append(entry.wrap);
  entry.wrap.style.gridColumn = `${box.x + 1} / span ${box.w}`;
  entry.wrap.style.gridRow = `${box.y + 1} / span ${box.h}`;
  entry.wrap.dataset.facing = String(facingOf(seat, seats));
  entry.wrap.dataset.near = pilesNear(seat, seats) ?? 'left'; // (the side toward its area: the command slot there, and the piles lined up under it)
}
function returnPlanePiles() {
  for (const [, entry] of planePileWraps) { const next = entry.next && entry.next.parentElement === entry.parent ? entry.next : null; entry.parent.insertBefore(entry.element, next); entry.wrap.remove(); }
  planePileWraps.clear();
}
// The life pills (Kevin, 2026-11-28): a cluster in the middle of the table, each toward its player's corner and turned to face them. A pill shows the player's color and
// life, and beside it, on the side away from the middle of the table, the commander damage they have taken from every other player (0 too), each chip in that player's color.
// ANY player changes anyone's life and commander damage (a shared table): - and + on a pill (shown under the pointer), a click on a chip adds 1 and a right click takes 1 away,
// Shift makes it 5, and holding the number or a chip for half a second asks for a number. The pills are kept between drawings (a click no longer rebuilds them under the pointer).
const planePills = new Map(); // uid -> { pill, number, chipBox, chips: Map(seat -> chip) }
const HOLD_TO_TYPE_MS = 500;
const HOLD_LIFE_MS = 1000; // (holding a life total for 1 second sets it, Kevin 2026-12-02)
// Asks for a new life total for a player, starting from the exact number (a total of 1e15 or more shows in notation), and sets it.
function askLife(uid, event) {
  const life = lifeOf(uid);
  askNumber({ title: `${uid === myUid ? 'Your' : `${members[uid]?.name ?? 'Their'}'s`} life`, x: event.clientX, y: event.clientY, min: -MAX_LIFE, max: MAX_LIFE, start: Number.isSafeInteger(life) ? life : '', parse: (text) => { const value = parseLife(text); return value === null ? { ok: false, message: 'Type a whole number.' } : { ok: true, value }; } })
    .then((value) => { if (Number.isSafeInteger(value)) changeLife(uid, value); });
}
function holdToType(element, ask, ms = HOLD_TO_TYPE_MS) { holdPress(element, ask, ms); } // (src/hold-press.js: a filling circle, and a little wobble is allowed)
// a change of a life total or of the commander damage a player took from a seat: yours changes your game, another player's writes theirs (the rules allow it in the Shared view)
function changeLife(uid, toValue) {
  if (uid === myUid) { if (game) apply(() => adjustLife(game, toValue - game.life), ''); return; }
  writeShared(tableCode, { [`public/${uid}/life`]: toValue }).catch((error) => say(`Not changed (${friendlyMessage(error)}).`, true));
}
// (Settings, "Commander damage changes life", 2026-12-03 feedback: the life changes by the damage that really changed, the other way; none at 0, shared/player-counters.mjs)
function changeDamage(uid, seat, toValue) {
  const value = Math.max(0, Math.min(999, toValue));
  const lifeToo = cdHitsLife();
  if (uid === myUid) { if (game) apply(() => (lifeToo ? damageHitsLife : changeCommanderDamage)(game, seat, value - (Number(game.cd?.[seat]) || 0)), ''); return; }
  const writes = { [`public/${uid}/cd/${seat}`]: value > 0 ? value : null };
  const life = lifeOf(uid);
  const lifeChange = lifeToo && Number.isSafeInteger(life) ? lifeForDamage(damageOf(uid, seat), value) : 0;
  if (lifeChange) writes[`public/${uid}/life`] = Math.min(MAX_LIFE, Math.max(-MAX_LIFE, life + lifeChange));
  writeShared(tableCode, writes).catch((error) => say(`Not changed (${friendlyMessage(error)}).`, true));
}
const lifeOf = (uid) => (uid === myUid ? game?.life : opponents.get(uid)?.view?.life);
// ---- asking to see another player's library or hand (shared/peek.mjs, Kevin 2026-12-02): they are asked, and only if they allow it are the cards written where only I can read them ----
const ZONE_WORD = { library: 'library', hand: 'hand' };
function askFor(uid, zone) {
  if (!game || !tableCode || uid === myUid || meta?.status !== 'playing') return;
  const name = members[uid]?.name ?? 'That player';
  askToSee(tableCode, uid, makeAsk(zone, meta.match)).then(() => say(`Asked ${name} to see their ${ZONE_WORD[zone]}.`)).catch((error) => say(`Not asked (${friendlyMessage(error)}).`, true));
}
// A right click on a player's row in Players, or on another player's life pill: ask to see their library or hand, and mark them dead or not (List 9, log entry 424: "other players and
// yourself may mark yourself as dead by rightclicking your health pill or in the player's section"). Your own row has Counters... ("Player's section should also allow player counters to be
// added or removed too", log entry 425: the panel the life pill opens) and the dead line.
function askMenu(uid, event) {
  if (!members[uid]) return;
  event.preventDefault();
  const playing = meta?.status === 'playing';
  const dead = isMarkedDead(members[uid], meta);
  const deadLine = playing ? [{ id: 'dead', label: dead ? 'Not dead' : 'Mark as dead' }] : [];
  const counterLine = playing ? [{ id: 'counters', label: 'Counters...' }] : [];
  const pokeLine = playing ? [{ id: 'poke', label: 'Poke' }] : []; // (log entry 427: "Poke should be the same yes", the same menu as Mark as dead)
  const arrowLine = uid === myUid && myArrows().length ? [{ id: 'clear-arrows', label: 'Clear my arrows' }] : [];
  const items = uid === myUid ? [...(game ? counterLine : []), ...arrowLine, ...deadLine] : [...pokeLine, { id: 'library', label: 'Ask to see library' }, { id: 'hand', label: 'Ask to see hand' }, ...counterLine, ...deadLine];
  if (!items.length) return;
  const anchor = event.currentTarget instanceof Element ? event.currentTarget : null;
  const at = { x: event.clientX, y: event.clientY };
  openCardMenu({ title: members[uid].name, items, x: event.clientX, y: event.clientY, onPick: (id) => {
    if (id === 'clear-arrows') { clearMyArrows(); return; }
    if (id === 'poke') { act(async () => { await poke(tableCode, uid); say(`Poked ${members[uid]?.name ?? 'them'}.`); }); return; }
    if (id === 'counters' && uid === myUid) { counterPanel.openAt(at.x, at.y, anchor); return; }
    if (id === 'counters') { theirCounters = uid; otherCounterPanel.openAt(at.x, at.y, anchor); return; }
    if (id !== 'dead') { askFor(uid, id); return; }
    act(async () => { await markDead(tableCode, uid, !dead); say(dead ? `${members[uid]?.name ?? 'They'} is not dead.` : `${members[uid]?.name ?? 'They'} is marked as dead.`); });
  } });
}
let asksStored = null;
const asksAnswered = new Set(); // from:k of the requests already put to me on this page
// Moves other players sent me (log entry 426, design B of log entry 392): a card of mine they dropped on one of my piles. My page carries each out at once, with a history line and Undo,
// and deletes it from the inbox. A move from an earlier match, or for a card that is no longer out on the table, is only deleted.
let inboxStored = null;
const inboxTaken = new Set(); // from:card:z:m already carried out on this page (forgotten once the entry is gone, so the same move sent again is carried out again: log entry 506)
const INBOX_FROM = ['battlefield', 'graveyard', 'exile', 'command'];
function takeInbox() {
  if (!game || !tableCode || meta?.status !== 'playing') return;
  const present = new Set();
  for (const [from, moves] of Object.entries(inboxStored && typeof inboxStored === 'object' ? inboxStored : {})) {
    if (!moves || typeof moves !== 'object') continue;
    for (const [card, move] of Object.entries(moves)) {
      const key = `${from}:${card}:${move?.z}:${move?.m}`;
      present.add(key);
      if (inboxTaken.has(key)) continue;
      inboxTaken.add(key);
      const found = findCard(card);
      const to = move?.z === 'bottom' ? 'library' : move?.z;
      if (move?.m === meta.match && found && INBOX_FROM.includes(found.zone) && ZONE_WORDS[to] && found.zone !== to) {
        const who = members[from]?.name ?? 'Another player';
        apply(() => moveCard(game, card, to, { position: move.z === 'bottom' ? 'bottom' : 'top' }), `${who} put ${found.card.n} in ${ZONE_WORDS[to]}.`);
      }
      clearMove(tableCode, from, card).catch(() => {});
    }
  }
  for (const key of inboxTaken) if (!present.has(key)) inboxTaken.delete(key);
}
// Until end of turn on my card from another player (rules batch 5, fx/{me}/{from}/{card} = { eo, m }): the card's whole effect as they worked it out, or only { n } to end it.
// My page puts it on the card for this turn, says who did it, and deletes the entry. One for a later turn waits (their page may have seen the pass before mine); an older one is only deleted.
let fxStored = null;
const fxTaken = new Set(); // from:card:entry already carried out on this page (forgotten once the entry is gone, so the same effect sent again is taken again)
function takeEffects() {
  if (!game || !tableCode || meta?.status !== 'playing' || !fxStored || typeof fxStored !== 'object') return;
  const turn = currentTurnInfo().turn;
  const present = new Set();
  for (const [from, cards] of Object.entries(fxStored)) {
    if (!cards || typeof cards !== 'object') continue;
    for (const [card, entry] of Object.entries(cards)) {
      const key = `${from}:${card}:${JSON.stringify(entry)}`;
      present.add(key);
      if (fxTaken.has(key)) continue;
      const n = entry?.eo?.n;
      if (entry?.m === meta.match && Number.isInteger(n) && n > turn) continue; // (not my turn number yet: tried again when the pass reaches this page)
      fxTaken.add(key);
      const found = findCard(card);
      if (entry?.m === meta.match && found?.zone === 'battlefield' && n === turn) {
        const next = setEffect(game, card, entry.eo, turn);
        if (next !== game) {
          const who = members[from]?.name ?? 'Another player';
          const eo = next.zones.battlefield.find((each) => each.uid === card)?.eo;
          apply(() => setEffect(game, card, entry.eo, turn), eo ? `${who} gave ${found.card.n} ${effectWords(eo).join(', ')} until end of turn.` : `${who} ended the effect on ${found.card.n}.`);
        }
      }
      clearSentEffect(tableCode, from, card).catch(() => {});
    }
  }
  for (const key of fxTaken) if (!present.has(key)) fxTaken.delete(key);
}
function answerAsks() {
  if (!game || !tableCode || meta?.status !== 'playing') return;
  for (const ask of readAsks(asksStored, meta.match)) {
    const key = `${ask.from}:${ask.k}`;
    if (asksAnswered.has(key)) continue;
    asksAnswered.add(key);
    const name = members[ask.from]?.name ?? 'A player';
    askConfirm({ title: `${name} asks to see your ${ZONE_WORD[ask.z]}`, message: 'They see the cards as they are now.', confirmLabel: 'Show' }).then((yes) => {
      const cards = (game?.zones[ask.z] ?? []).map((card) => ({ n: card.n ?? card.name, i: card.i, p: card.p }));
      answerAsk(tableCode, ask.from, yes ? makeShown(ask, meta.match, cards) : makeRefusal(ask, meta.match))
        .then(() => say(yes ? `Showed ${name} your ${ZONE_WORD[ask.z]}.` : `Said no to ${name}.`)).catch((error) => say(`Not answered (${friendlyMessage(error)}).`, true));
    });
  }
}
const shownSeen = new Set(); // from:k of what was shown to me, once each
function showWhatWasShown(value) {
  for (const shown of readShown(value, meta?.match)) {
    const key = `${shown.from}:${shown.k}`;
    if (shownSeen.has(key)) continue;
    shownSeen.add(key);
    const name = members[shown.from]?.name ?? 'That player';
    if (shown.no) { say(`${name} said no.`); closeShown(tableCode, shown.from).catch(() => {}); continue; }
    showPeek({ title: `${name}'s ${ZONE_WORD[shown.z]}${shown.z === 'library' ? ' (top first)' : ''}`, cards: shown.cards, onClose: () => closeShown(tableCode, shown.from).catch(() => {}) });
  }
}
// The life options of the battlefield menu (shared/life-moves.mjs, 2026-12-02): my own total through my game, the others' written to their public branch in one write.
function lifeMove(id, x) {
  if (!game || !myUid || !tableCode) return;
  const others = [...opponents.keys()].filter((uid) => Number.isSafeInteger(lifeOf(uid)));
  const lives = { [myUid]: game.life };
  for (const uid of others) lives[uid] = lifeOf(uid);
  const changes = lifeChanges(id, { me: myUid, lives, opponents: others, x });
  if (!changes) return;
  const them = id.startsWith('life:exchange:') ? members[id.slice('life:exchange:'.length)]?.name ?? 'a player' : '';
  const words = lifeWords(id, x, them);
  const writes = {};
  for (const [uid, life] of Object.entries(changes)) if (uid !== myUid) writes[`public/${uid}/life`] = life;
  if (Object.keys(writes).length) {
    writeShared(tableCode, writes).catch((error) => say(`Not changed (${friendlyMessage(error)}).`, true));
    logText(words);
  }
  if (changes[myUid] !== undefined) apply(() => adjustLife(game, changes[myUid] - game.life), `You ${words}.`); else say(`You ${words}.`);
}
const damageOf = (uid, seat) => Number((uid === myUid ? game?.cd : opponents.get(uid)?.view?.cd)?.[seat]) || 0;
function planePill(uid, member, home, seats) {
  let entry = planePills.get(uid);
  if (!entry) {
    const pill = make('div', `plane-pill${uid === myUid ? ' mine' : ''}`);
    const lifeBox = make('span', 'plane-pill-lifebox');
    const number = make('span', 'plane-pill-life num');
    for (const sign of [-1, 1]) {
      const button = make('button', 'plane-life-step', sign < 0 ? '−' : '+');
      button.type = 'button';
      button.addEventListener('click', (event) => { const life = lifeOf(uid); if (Number.isSafeInteger(life)) changeLife(uid, life + sign * (event.shiftKey ? 5 : 1)); });
      lifeBox.append(button);
    }
    lifeBox.insertBefore(number, lifeBox.lastChild);
    holdToType(number, (event) => askLife(uid, event), HOLD_LIFE_MS);
    const chipBox = make('span', 'plane-cds');
    const counterBox = make('span', 'plane-counters'); // (poison, energy, the monarch and the rest: 2026-12-03 feedback, the Shared view had none)
    pill.addEventListener('contextmenu', (event) => (uid === myUid ? openCountersMenu(event) : askMenu(uid, event))); // (another player's pill: ask, and Mark as dead, log entry 424)
    pill.append(make('span', 'plate-dot'), lifeBox, counterBox, chipBox);
    entry = { pill, number, chipBox, counterChips: mountCounterChips(counterBox, uid === myUid ? { onStep: stepCounter } : {}), counterBox, chips: new Map() };
    planePills.set(uid, entry);
  }
  const { pill, number, chipBox } = entry;
  pill.dataset.name = member.name;
  pill.dataset.owner = uid; // (an arrow can point at this player: log entry 428)
  pill.dataset.dead = String(isMarkedDead(member, meta));
  pill.style.setProperty('--seat-color', playerColor(uid));
  const facing = facingOf(String(member.seat), seats);
  const right = home.x + HOME_COLS / 2 > PLANE_COLS / 2 + 1; const left = home.x + HOME_COLS / 2 < PLANE_COLS / 2 - 1;
  const top = home.y < PLANE_ROWS / 2;
  pill.dataset.side = `${top ? 'top' : 'bottom'}-${right ? 'right' : left ? 'left' : 'middle'}`;
  pill.dataset.facing = String(facing);
  // the chips on the side away from the middle of the table, after the pill is turned to face its player
  pill.dataset.chipsOut = (right && !top) || (left && top) || (!left && !right && !top) ? 'end' : 'start';
  const life = lifeOf(uid);
  if (Number.isFinite(life)) showLife(number, life); else number.textContent = '';
  entry.counterBox.hidden = !entry.counterChips.update(chipEntries(uid === myUid ? game?.pc : opponents.get(uid)?.view?.pc, null, [], uid === myUid ? game?.tr : opponents.get(uid)?.view?.tr));
  number.title = `${member.name}: ${life ?? ''} life. Hold to type a number.`;
  for (const button of pill.querySelectorAll('.plane-life-step')) button.setAttribute('aria-label', `${button.textContent === '+' ? 'Gain' : 'Lose'} 1 life for ${member.name} (Shift: 5)`);
  // a chip for every other player at the table, at 0 too
  const others = Object.entries(members).filter(([other, m]) => other !== uid && ['1', '2', '3', '4'].includes(String(m?.seat))).sort((a, b) => Number(a[1].seat) - Number(b[1].seat));
  const wanted = new Set(others.map(([, m]) => String(m.seat)));
  for (const [seat, chip] of entry.chips) if (!wanted.has(seat)) { chip.remove(); entry.chips.delete(seat); }
  for (const [other, m] of others) {
    const seat = String(m.seat);
    let chip = entry.chips.get(seat);
    if (!chip) {
      chip = make('button', 'plane-cd num');
      chip.type = 'button';
      chip.addEventListener('click', (event) => { if (chip.dataset.held) { delete chip.dataset.held; return; } changeDamage(uid, seat, damageOf(uid, seat) + (event.shiftKey ? 5 : 1)); });
      chip.addEventListener('contextmenu', (event) => { event.preventDefault(); event.stopPropagation(); changeDamage(uid, seat, damageOf(uid, seat) - (event.shiftKey ? 5 : 1)); });
      holdToType(chip, async (event) => {
        const value = await askNumber({ title: `Commander damage from ${members[other]?.name ?? `seat ${seat}`}`, x: event.clientX, y: event.clientY, min: 0, max: 999 });
        if (Number.isSafeInteger(value)) changeDamage(uid, seat, value);
      });
      entry.chips.set(seat, chip);
      chipBox.append(chip);
    }
    const damage = damageOf(uid, seat);
    chip.textContent = String(damage);
    chip.style.setProperty('--cd-color', playerColor(other));
    chip.classList.toggle('lethal', damage >= 21);
    chip.title = `${member.name}: commander damage from ${m.name}: ${damage}. Click +1, right-click -1, Shift 5, hold to type.`;
  }
  return pill;
}
// The homes, the commons and the other players' cards, drawn into the plane (under your own cards).
function renderPlane() {
  const board = $('battlefield');
  const seats = seatList();
  let homes = board.querySelector(':scope > .plane-homes');
  if (!homes) { homes = make('div', 'plane-homes plane-keep'); homes.setAttribute('aria-hidden', 'true'); board.prepend(homes); }
  const commons = make('div', 'plane-commons'); // (no word in it: 2026-11-26 feedback)
  commons.style.gridRow = '51 / span 30'; commons.style.gridColumn = '1 / -1';
  const pills = [];
  const frames = Object.entries(members).map(([uid, member]) => {
    const home = homeOf(String(member.seat), seats);
    if (!home) return null;
    const frame = make('div', `plane-home${uid === myUid ? ' mine' : ''}`);
    frame.style.gridColumn = `${home.x + 1} / span ${home.w}`; frame.style.gridRow = `${home.y + 1} / span ${home.h}`;
    frame.style.setProperty('--seat-color', playerColor(uid));
    const life = uid === myUid ? game?.life : opponents.get(uid)?.view?.life;
    const hand = uid === myUid ? game?.zones.hand.length : opponents.get(uid)?.view?.counts.hand;
    // (Kevin, 2026-11-28) the player's life pill is in a cluster in the middle of the table (pills below); here only their hand: face down just outside their side of the table, with its count
    const facing = facingOf(String(member.seat), seats);
    frame.dataset.facing = String(facing);
    frame.dataset.name = member.name;
    frame.dataset.owner = uid; // (their sleeve and playmat: shared/look.mjs lookStyleText)
    const backs = make('div', 'plane-hand');
    for (let n = 0; n < Math.min(Number(hand) || 0, 15); n++) backs.append(make('span', 'plane-back'));
    if (hand !== undefined) backs.append(make('span', 'plane-hand-count num', String(hand)));
    frame.append(backs);
    pills.push(planePill(uid, member, home, seats));
    return frame;
  }).filter(Boolean);
  const empty = emptyHomes(seats).map((home) => { const frame = make('div', 'plane-home empty'); frame.style.gridColumn = `${home.x + 1} / span ${home.w}`; frame.style.gridRow = `${home.y + 1} / span ${home.h}`; return frame; });
  homes.replaceChildren(commons, ...frames, ...empty);
  let centre = board.querySelector(':scope > .plane-centre'); // (the life pills, all together in the middle of the table; kept, so a pill under the pointer is not rebuilt)
  if (!centre) { centre = make('div', 'plane-centre plane-keep'); board.append(centre); }
  for (const pill of pills) if (pill.parentElement !== centre) centre.append(pill);
  for (const [uid, entry] of planePills) if (!members[uid]) { entry.pill.remove(); planePills.delete(uid); }
  board.dataset.facing = String(facingOf(mySeatNow(), seats)); // (your own cards face your edge of the table)
  // (Kevin, 2026-11-28) every player's piles on the table, in a column at their outer edge: yours are your real piles (the same elements, so clicks, menus and drops work)
  placePlanePiles('me', $('piles-section'), mySeatNow(), seats);
  for (const uid of othersInOrder()) { const zones = opponents.get(uid)?.section.querySelector('.opp-zones') ?? planePileWraps.get(uid)?.wrap.firstElementChild; if (zones && members[uid]) placePlanePiles(uid, zones, String(members[uid].seat), seats); }
  for (const uid of othersInOrder()) {
    const member = members[uid];
    const view = opponents.get(uid)?.view;
    if (!member || !view) continue;
    let entry = planeLayers.get(uid);
    if (!entry) {
      const layer = make('div', 'plane-layer battlefield plane-keep'); // (battlefield: its cards get the battlefield's card rules; src/styles/game-shell.css undoes the board's own look on it)
      layer.dataset.owner = uid;
      entry = { layer, nodes: makeCardNodes({ readOnly: true, printedStats: (card) => printedOf(card, lookup), isCopy: (card) => isCopyCard(card), isBearer: (card) => card.uid === readTracker(opponents.get(uid)?.view?.tr).bearer }) };
      planeLayers.set(uid, entry);
    }
    if (entry.layer.parentElement !== board) homes.after(entry.layer);
    const seat = String(member.seat);
    const cells = theirPlaneCells(uid);
    entry.layer.style.setProperty('--seat-color', playerColor(uid));
    entry.layer.dataset.facing = String(facingOf(seat, seats)); // (their cards face them: 2026-11-26 feedback)
    entry.nodes.place(entry.layer, byPlaneZ(view.zones.battlefield, seat), { battlefield: true, cells, sharp: 'large' });
    for (const button of entry.layer.children) { button.disabled = false; button.tabIndex = -1; button.title = `${member.name}'s. Drag to move it, double-click to tap it.`; button.classList.toggle('selected', theirPicked.has(pickKey(uid, button.dataset.uid))); } // (another player's card: it can be moved and tapped, nothing else)
  }
  for (const [uid, entry] of planeLayers) if (!opponents.has(uid)) { entry.layer.remove(); planeLayers.delete(uid); }
  for (const { owner, uid } of theirPickedCards()) if (!theirButton(owner, uid)) theirPicked.delete(pickKey(owner, uid)); // (a picked card that left the battlefield, or a player who left)
  for (const [key, entry] of planePileWraps) if (key !== 'me' && !opponents.has(key)) { entry.wrap.remove(); planePileWraps.delete(key); } // (a player who left: their piles go too, List 9, 2026-12-05)
  // the entries of your cards that left the battlefield are cleared (only by you, the owner)
  const mine = planeRaw?.[mySeatNow()] ?? {};
  const gone = Object.keys(mine).filter((uid) => !game?.zones.battlefield.some((card) => card.uid === uid));
  if (gone.length) { planeRaw = { ...planeRaw, [mySeatNow()]: Object.fromEntries(Object.entries(mine).filter(([uid]) => !gone.includes(uid))) }; clearPlaneEntries(tableCode, mySeatNow(), gone).catch(() => {}); }
  renderCarries();
}
$('battlefield').addEventListener('click', (event) => {
  if (!sharedOn || !game) return;
  const button = event.target.closest?.('.plane-layer > .card');
  const owner = button?.closest('.plane-layer')?.dataset.owner;
  if (!button || !owner) return;
  const key = pickKey(owner, button.dataset.uid);
  if (!pickClick(event, MAC_PICK)) { if (theirPicked.size && !theirPicked.has(key)) { theirPicked.clear(); render(); } return; }
  event.stopPropagation();
  if (theirPicked.has(key)) theirPicked.delete(key); else theirPicked.add(key);
  button.classList.toggle('selected', theirPicked.has(key));
  say(theirPicked.size ? `${theirPicked.size} of their cards picked.${theirKeyHint()}` : '');
}, true);
const theirKeyHint = () => { const keys = keybinds.labels('tap'); return keys.length ? ` ${keys.join(' or ')} taps them.` : ''; }; // (only tapping: F and R are for your own cards)
// E or Q with other players' cards picked taps them all, or untaps them all if the first is tapped (in one write: shared/table-ops.mjs writeShared)
function tapTheirPicked() {
  const writes = {};
  let want = null;
  let count = 0;
  for (const { owner, uid } of theirPickedCards()) {
    const list = publicAll[owner]?.battlefield;
    const key = list && typeof list === 'object' ? Object.keys(list).find((k) => list[k]?.u === uid) : undefined;
    if (key === undefined) continue;
    if (want === null) want = list[key].x !== 1;
    writes[`public/${owner}/battlefield/${key}/x`] = want ? 1 : null;
    stepOutOnPlane(owner, uid, want);
    count++;
  }
  if (!count) return false;
  play('tap');
  writeShared(tableCode, writes).then(() => say(`${want ? 'Tapped' : 'Untapped'} ${count} of their cards.`)).catch((error) => say(`Not tapped (${friendlyMessage(error)}).`, true));
  return true;
}
// a double click on another player's card taps or untaps it (2026-11-26 feedback)
$('battlefield').addEventListener('dblclick', (event) => {
  if (!sharedOn || !game) return;
  const button = event.target.closest?.('.plane-layer > .card');
  const owner = button?.closest('.plane-layer')?.dataset.owner;
  if (!button || !owner) return;
  event.preventDefault();
  if (button.classList.contains('notepad')) return; // (another player's note: a double click does not tap it, and only its maker writes on it: log entry 420)
  tapOthersCard(owner, button.dataset.uid);
});
// The Shared view on or off: the plane's size, its camera, the watch of the plane, and its layers taken away again when it goes.
function setShared(on) {
  if (on === sharedOn) return;
  sharedOn = on;
  document.body.classList.toggle('plane-on', on);
  if (on && !planeWatching && tableCode) { planeWatching = true; watchPlane(tableCode, (value) => { planeRaw = value && typeof value === 'object' ? value : {}; if (sharedOn && game) render(); }); watchCarry(tableCode, (value) => { carryRaw = value && typeof value === 'object' ? value : {}; if (sharedOn) renderCarries(); }); }
  if (on && !carryArmed && tableCode) { carryArmed = true; armCarry(tableCode).catch(() => { carryArmed = false; }); }
  if (!on) { theirPicked.clear(); returnPlanePiles(); for (const element of $('battlefield').querySelectorAll(':scope > .plane-keep')) element.remove(); planeLayers.clear(); planePills.clear(); delete $('battlefield').dataset.facing; }
  fitBoard($('battlefield'), true);
  planeCamera?.setActive(on);
  if (game) render();
}
const homeBox = (uid) => { const home = homeOf(String(members[uid]?.seat ?? ''), seatList()); return home ? { x: home.x * PLANE_CELL_PX, y: home.y * PLANE_CELL_PX, w: home.w * PLANE_CELL_PX, h: home.h * PLANE_CELL_PX } : null; };
// What Mine (and the start of a match) shows (Kevin, 2026-12-02): your area AND your piles and command zone beside it, with room above for your life pill.
const mineBox = () => { const seat = mySeatNow(); const home = homeOf(seat, seatList()); if (!home) return null; const piles = pilesOf(seat, seatList()) ?? home; const left = Math.min(home.x, piles.x); const right = Math.max(home.x + home.w, piles.x + piles.w); const top = Math.min(home.y, piles.y) - 4; const bottom = Math.max(home.y + home.h, piles.y + piles.h);
  const box = { x0: left * PLANE_CELL_PX, y0: top * PLANE_CELL_PX, x1: right * PLANE_CELL_PX, y1: bottom * PLANE_CELL_PX };
  // and my life pill, which sits by the middle of the table (Kevin, 2026-12-02: Mine cut it off)
  const pill = planePills.get(myUid)?.pill; const plane = pill?.offsetParent;
  if (pill?.isConnected && plane && plane.offsetWidth) {
    const p = pill.getBoundingClientRect(); const r = plane.getBoundingClientRect(); const k = r.width / plane.offsetWidth;
    if (k > 0 && p.width > 0) { box.x0 = Math.min(box.x0, (p.left - r.left) / k - 8); box.y0 = Math.min(box.y0, (p.top - r.top) / k - 8); box.x1 = Math.max(box.x1, (p.right - r.left) / k + 8); box.y1 = Math.max(box.y1, (p.bottom - r.top) / k + 8); }
  }
  return { x: box.x0, y: box.y0, w: box.x1 - box.x0, h: box.y1 - box.y0 }; };
// a click on a player turns the table to their seat and shows their area (2026-11-26 feedback)
function showHomeOf(uid) { const seat = String(members[uid]?.seat ?? ''); const home = homeOf(seat, seatList()); if (home) planeCamera?.turnTo(facingOf(seat, seatList()), home, PLANE_CELL_PX); }
let planeCamera = null;

// ---- a card being carried, seen by the other players (Kevin, 2026-11-26) ----
// While you carry a card on the plane, your page writes where it is (tables/{code}/carry/{you}: its owner's seat, the card, its cell), at most 8 times a second and only when
// the cell changes; the drop removes it, and so does the database if your page disconnects. Every other page lifts that card off the felt, glides it after the carrier, outlines
// the cell it is over with the carrier's name, and refuses to let anyone else pick it up meanwhile. A card from a hand is never reported (it is hidden until it is played).
let carryRaw = {};
let carryArmed = false;
const carryOut = { key: '', last: 0, timer: 0, pending: null };
function flushCarry() {
  carryOut.timer = 0;
  const value = carryOut.pending;
  if (!value) return;
  carryOut.pending = null; carryOut.last = Date.now(); carryOut.key = JSON.stringify(value);
  setCarry(tableCode, value).catch(() => {});
}
function sendCarry(seat, card, cell) {
  if (!sharedOn || !tableCode) return;
  if (!cell) { // dropped, or off the plane: no more record
    clearTimeout(carryOut.timer); carryOut.timer = 0; carryOut.pending = null;
    if (carryOut.key) { carryOut.key = ''; setCarry(tableCode, null).catch(() => {}); }
    return;
  }
  const value = { seat: String(seat), card, x: Math.min(Math.max(cell.col, 0), PLANE_COLS - CARD_COLS), y: Math.min(Math.max(cell.row, 0), PLANE_ROWS - CARD_ROWS), m: meta?.match };
  if (JSON.stringify(value) === carryOut.key) return;
  carryOut.pending = value;
  const wait = 125 - (Date.now() - carryOut.last);
  if (wait <= 0) flushCarry(); else if (!carryOut.timer) carryOut.timer = setTimeout(flushCarry, wait);
}
// the cards other players are carrying right now: lifted, moved to where they are, the cell they are over outlined with the carrier's name
function carriedBy(button) {
  for (const [uid, value] of Object.entries(carryRaw ?? {})) {
    if (uid === myUid || !value || value.m !== meta?.match || value.card !== button.dataset.uid) continue;
    const owner = button.closest('.plane-layer')?.dataset.owner ?? myUid;
    if (String(members[owner]?.seat) === String(value.seat)) return uid;
  }
  return null;
}
function renderCarries() {
  const board = $('battlefield');
  for (const button of board.querySelectorAll('.card.carried-remote')) { button.classList.remove('carried-remote'); button.style.removeProperty('--carry-x'); button.style.removeProperty('--carry-y'); }
  for (const outline of board.querySelectorAll(':scope > .plane-target.remote')) outline.remove();
  if (!sharedOn) return;
  for (const [uid, value] of Object.entries(carryRaw ?? {})) {
    if (uid === myUid || !value || value.m !== meta?.match || !members[uid]) continue;
    const owner = Object.entries(members).find(([, member]) => String(member.seat) === String(value.seat))?.[0];
    if (!owner) continue;
    const scope = owner === myUid ? board : planeLayers.get(owner)?.layer;
    const button = scope?.querySelector(`:scope > .card[data-uid="${value.card}"]`);
    if (!button) continue;
    button.classList.add('carried-remote');
    button.style.setProperty('--carry-x', `${(value.x - Number(button.dataset.col)) * PLANE_CELL_PX}px`);
    button.style.setProperty('--carry-y', `${(value.y - Number(button.dataset.row)) * PLANE_CELL_PX}px`);
    button.style.setProperty('--carrier-color', playerColor(uid));
    const outline = make('div', 'plane-target remote plane-keep');
    outline.style.gridColumnStart = String(value.x + 1); outline.style.gridRowStart = String(value.y + 1);
    outline.style.setProperty('--carrier-color', playerColor(uid));
    outline.append(make('span', 'plane-carrier', members[uid].name));
    board.append(outline);
  }
}

function focusSeat(uid) {
  focusUid = uid === myUid ? null : uid;
  layoutSeats();
}
function layoutSeats() {
  const others = othersInOrder();
  others.forEach((uid, index) => { opponents.get(uid).section.dataset.slot = `o${index + 1}`; });
  // four players in Grid view sit as in the Shared view (Kevin, 2026-11-28): 1 and 2 side by side, 3 and 4 across, your own side at the bottom (shared/plane.mjs cornerOf)
  const seatsNow = seatList();
  for (const [uid, area] of [[myUid, $('seat-me')], ...others.map((uid) => [uid, opponents.get(uid).section])]) {
    const corner = others.length === 3 ? cornerOf(String(members[uid]?.seat ?? ''), seatsNow, mySeatNow()) : null;
    if (corner) area.dataset.corner = corner; else delete area.dataset.corner;
  }
  const viewNow = game !== null ? seatsView() : 'grid';
  const sidebar = viewNow === 'sidebar';
  const shared = viewNow === 'shared'; // (everyone on one plane: only your area shows, and it holds the plane)
  document.body.dataset.view = viewNow;
  setHandSizeView(viewNow); // (each view keeps its own hand card size: entry 444)
  if (game !== null && !introRunning) showHelpOnce(viewNow); // (the first time this view opens in this browser: its main keys and controls, 2026-11-26 feedback)
  const me = $('seat-me');
  const hand = $('hand-section');
  const areaOf = (uid) => (uid === myUid ? me : opponents.get(uid)?.section ?? null);
  if (focusUid !== null && !opponents.has(focusUid)) focusUid = null;
  const focusedArea = sidebar ? areaOf(focusUid ?? myUid) : shared ? me : null;
  const before = { hand: hand.parentElement, focused: focusedArea };
  // the other areas in turn order (the style sheet places them by data-slot); nothing is moved that is already in its place
  // (the redesign: every area stays in the stage; in Sidebar view the ones not shown large are hidden, and the seat cards in the rail take the place of the column of small copies)
  const gridAreas = others.map((uid) => opponents.get(uid).section);
  for (const area of [me, ...gridAreas]) { area.classList.toggle('focused', area === focusedArea); area.classList.remove('mini'); area.classList.toggle('offstage', (sidebar || shared) && area !== focusedArea); }
  placeChildren($('opponent-list'), gridAreas);
  if (me.parentElement !== $('seats-stage')) $('seats-stage').append(me);
  const docked = sidebar && focusedArea !== me;
  if (docked) { if (hand.parentElement !== focusedArea) focusedArea.append(hand); } else if (hand.parentElement !== me) me.append(hand); // (docked: in the large area, where that player's own hand would be)
  hand.classList.toggle('docked', docked);
  $('seats-stage').classList.toggle('hand-docked', docked);
  // The rail (the redesign, Kevin 2026-11-24): the Players section, the history, the stack and your console are docked on the right in both views (src/tool-dock.js);
  // every part can be dragged out to float and back (the console floated by default in Sidebar view until 2026-11-25, over the hand).
  const toolMode = game === null ? 'none' : sidebar || shared ? 'focus' : 'grid';
  setShared(shared);
  const toolsChanged = toolDocks.mode() !== toolMode;
  document.body.classList.toggle('rail-on', toolMode !== 'none');
  toolDocks.layout(toolMode);
  $('players-panel').hidden = toolMode === 'none';
  renderPlayersPanel();
  if (toolsChanged) for (const bar of floatingBars) bar.relayout();
  if (before.hand !== hand.parentElement || before.focused !== focusedArea) handView.arrange();
}

// Puts these children in this parent in this order, touching the page only when they are not already so (moving an element restarts its animations and loses the pointer's hover).
function placeChildren(parent, wanted) {
  const now = [...parent.children];
  if (now.length === wanted.length && now.every((child, index) => child === wanted[index])) return;
  parent.replaceChildren(...wanted);
}

// ---- pinging a card (shared/ping.mjs) ----
// A ping is one record on the pinger's own public branch; every page shows a ping whose number differs from the last one it saw for that player. The first snapshot after the
// page loads is only remembered, so an old ping does not come back after a refresh.
const spotlight = createSpotlight($('spotlight'), { persistent: true, emptyText: 'Select a card to see it here.', onClose: () => bringBackSelectionToCorner() });
// ---- the card corner (frontend/src/spotlight.js): the selected card stays there, after you click away, until you select another; a pinged card replaces it until you select another card, another ping comes or you close it ----
let cornerUid = null; // the card whose picture the corner shows as the selection
let cornerShown = null; // { card, marks } of the last selected card, so closing a ping brings it back
let cornerMode = 'selected'; // 'selected', or 'ping' while a pinged card is showing
function showInCorner(card, marks, uid) {
  cornerUid = uid;
  cornerMode = 'selected';
  $('spotlight').dataset.mode = 'selected';
  cornerShown = { card, marks };
  spotlight.show({ card, detail: marks, closable: false, key: `${uid}:${card.turned ? 1 : 0}:${card.p ?? card.i}:${marks}` });
}
function clearCorner() { cornerUid = null; cornerShown = null; cornerMode = 'selected'; $('spotlight').dataset.mode = 'selected'; spotlight.hide(); }
function bringBackSelectionToCorner() { cornerMode = 'selected'; $('spotlight').dataset.mode = 'selected'; if (cornerShown) spotlight.show({ card: cornerShown.card, detail: cornerShown.marks, closable: false }); }
let pingSeen = null; // uid -> the number of the last ping seen; null until the first snapshot of the table's public branches (and its match number) has arrived
let publicSeen = false;
let lastPingKey = 0; // the number of my own last ping
let lastPingAt = 0;

// The card's glow: for a few seconds the card shows a ring, in its owner's row on every screen (my own cards are in my rows, another player's in their panel).
function glowCard(ownerUid, cardUid) {
  const root = ownerUid === myUid ? $('game') : opponents.get(ownerUid)?.section;
  const node = root ? [...root.querySelectorAll('.card')].find((button) => button.dataset.uid === cardUid) : null;
  if (!node) return;
  node.style.setProperty('--ping-color', playerColor(ownerUid)); // (the glow in the pinger's colour, 2026-12-06, log entry 441; a ping is always of the pinger's own card)
  node.classList.add('pinged');
  setTimeout(() => { node.classList.remove('pinged'); node.style.removeProperty('--ping-color'); }, 4000);
}

// The ping on show ({ uid, k }) and my own last ping record (to close it for everyone). 2026-11-26 feedback: the pinger can close a ping for everyone (the others can still close
// it on their own screen), and the others can say they saw it; the pinger sees who did.
let pingShown = null;
let myPingRecord = null;
const nameOf = (uid) => (typeof members[uid]?.name === 'string' ? members[uid].name : 'A player');
function seenWords() {
  if (!myPingRecord) return '';
  const who = seenBy(publicAll, myUid, myPingRecord.k).map(nameOf);
  return who.length ? `Seen by ${who.join(', ')}` : '';
}
function showPing({ uid, k, card }) {
  const member = members[uid];
  const sentence = pingSentence(nameOf(uid), typeof member?.seat === 'string' ? member.seat : '', card);
  cornerMode = 'ping';
  $('spotlight').dataset.mode = 'ping';
  pingShown = { uid, k };
  const actions = uid === myUid
    ? [{ id: 'ping-close-all', label: 'Close for all', onClick: () => closeMyPing() }]
    : [{ id: 'ping-seen', label: 'Seen', onClick: (button) => ackPing(uid, k, button) }];
  spotlight.show({ card, sentence, detail: marksSentence(card, printedOf(card, lookup)), closable: true, actions, note: uid === myUid ? seenWords() : '' });
  glowCard(uid, card.uid);
}
async function closeMyPing() {
  if (!myPingRecord) return;
  pingShown = null;
  spotlight.hide();
  bringBackSelectionToCorner();
  try { await saveGame(tableCode, { [`public/${myUid}/ping`]: closedPing(myPingRecord) }); say('Ping closed for everyone.'); } catch (error) { say(`Not closed (${friendlyMessage(error)}).`, true); }
}
async function ackPing(uid, k, button) {
  button.disabled = true;
  try { await saveGame(tableCode, { [`public/${myUid}/ack/${uid}`]: k }); button.textContent = 'Seen ✓'; } catch (error) { button.disabled = false; say(`Not sent (${friendlyMessage(error)}).`, true); }
}

// Shows the pings that are new in the table's public branches (this match's branches only: one left over from an earlier match does not count).
function processPings() {
  if (!publicSeen || !meta) return; // nothing is judged until both are known, so the first snapshot is not mistaken for new pings
  const branches = {};
  for (const [uid, branch] of Object.entries(publicAll)) if (branch?.match === meta.match) branches[uid] = branch;
  const result = newPings(branches, pingSeen, lookup ?? (() => null));
  pingSeen = result.seen;
  for (const ping of result.shown) if (ping.uid !== myUid && !readPing(branches[ping.uid]?.ping, () => null)?.closed) showPing(ping); // my own ping was shown when I sent it; one already closed is not shown
  // the ping on show: closed by its pinger (it goes, here too), or mine (who saw it)
  if (pingShown && cornerMode === 'ping') {
    if (pingShown.uid === myUid) spotlight.setNote(seenWords());
    else { const now = readPing(publicAll[pingShown.uid]?.ping, () => null); if (now && now.k === pingShown.k && now.closed) { pingShown = null; spotlight.hide(); bringBackSelectionToCorner(); } }
  }
}

async function sendPing(card, zone) {
  if (!game || !canPing(zone)) return;
  if (Date.now() - lastPingAt < 700) return; // a key held down or a double click is one ping
  let record;
  try { record = makePing(card, zone, { previous: lastPingKey }); } catch (error) { say(error.message, true); return; }
  lastPingAt = Date.now();
  lastPingKey = record.k;
  myPingRecord = record;
  if (pingSeen) pingSeen = { ...pingSeen, [myUid]: record.k }; // so the copy that comes back from the database is not shown a second time
  showPing({ uid: myUid, k: record.k, card });
  try {
    await saveGame(tableCode, { [`public/${myUid}/ping`]: record });
    say(`Pinged ${card.n}.`);
  } catch (error) {
    say(`Ping not sent (${friendlyMessage(error)}).`, true);
  }
}

// ---- starting the page ----
async function start() {
  tableCode = tableCodeFromPath(location.pathname);
  if (!tableCode) { say('Not a table address.', true); return; }
  $('code').textContent = tableCode;
  let mine;
  try {
    mine = await rejoinTable(tableCode);
  } catch (error) {
    say(friendlyMessage(error), true);
    return;
  }
  if (!mine) { showClosedTable({ reason: 'missing' }); return; }
  myUid = mine.uid;

  keepAlive = startKeepAlive({ code: tableCode, document, api: { heartbeat, watchServerOffset, watchMeta, watchActivity }, bannerElement: $('banner'), formatTime, onClosed: (reason) => { closedReason = reason; showClosedTable({ reason }); } });
  startPresence(tableCode, { onProblem: () => {} });
  watchMeta(tableCode, (value) => {
    meta = value ?? null;
    host = value?.host ?? null;
    processPings(); // the first snapshot of the pings is remembered once the match number and the public branches are both known, whichever arrives first
    if (value === null || value === undefined) showClosedTable({ reason: closedReason ?? 'gone' }); // (the table was deleted: its host closed it, or it expired and someone cleaned it up)
    renderMatchState();
    renderPlayers();
    checkStart();
    renderCounters();
    renderTurn();
    renderOpponents();
    syncCombat(); // (a match that ends takes its lanes away)
  });
  watchMembers(tableCode, (value, error) => {
    if (!value) { members = {}; renderPlayers(); if (error) say('Lost sight of the table. It may have closed.', true); return; }
    members = value;
    const mine = tableColors(members)[myUid];
    if (mine) setMyColor(mine); // (your color is the accent on this page and the others: src/accent.js)
    if (mine) { $('seat-me').style.setProperty('--seat-color', colorValue(mine)); $('seat-me').style.setProperty('--seat-ink', inkOn(colorValue(mine))); } // (your own area's stripe and highlight)
    renderPlayers();
    renderCounters();
    renderTurn();
    renderOpponents();
    syncCombat(); // (a player who concedes takes their lanes, and the lanes at them, away)
    applyLooks(); // (whose areas get which sleeve and playmat)
  });
  watchLooks(tableCode, (value) => { lookBranch = value && typeof value === 'object' ? value : null; applyLooks(); });
  watchPublic(tableCode, (value) => { publicAll = value && typeof value === 'object' ? value : {}; publicSeen = true; adoptRemoteChanges(); dealBots(); processPings(); answerAsks(); takeInbox(); takeEffects(); showChats(); renderPriority(); syncArrows(); syncCombat(); renderTurn(); renderOpponents(); });
  watchStack(tableCode, (value) => { storedStack = value; showStoredStack(); }); // the table's one stack: any player's change shows on every page
  watchAsks(tableCode, myUid, (value) => { asksStored = value; answerAsks(); });
  watchInbox(tableCode, myUid, (value) => { inboxStored = value; takeInbox(); });
  watchEffects(tableCode, myUid, (value) => { fxStored = value; takeEffects(); });
  watchPokes(tableCode, myUid, (from) => { play('poke'); say(`${members[from]?.name ?? 'Someone'} poked you.`, true); });
  watchShown(tableCode, myUid, (value) => showWhatWasShown(value));
  watchPresence(tableCode, (value) => { if (value) { presence = value; renderPlayers(); } });
  watchServerOffset((offset) => { serverOffset = offset; renderPlayers(); });
  watchConnection((connected) => {
    const words = ownConnectionText(connected);
    $('connection').textContent = words;
    $('connection').hidden = words === '';
  });
  setInterval(renderPlayers, 10000); // "Reconnecting..." turns into "Disconnected" with time
}

// ---- the match: concede, end it (host), leave ----
// A table that has closed answers every action with the closed window (Kevin, 2026-11-26: Leave and End the match on a closed table led back to it, a loop).
async function act(task) {
  if (closedReason || keepAlive?.state().closed) { showClosedTable({ reason: closedReason ?? 'gone' }); return; }
  try { await task(); } catch (error) { if (keepAlive?.state().closed) showClosedTable({ reason: closedReason ?? 'gone' }); else say(friendlyMessage(error), true); }
}
$('concede').addEventListener('click', () => act(async () => {
  if (!(await askConfirm({ title: 'Concede this match?', message: 'It cannot be taken back. The table will see that you conceded, and you can still look at the table.', confirmLabel: 'Concede', returnFocus: $('concede') }))) return;
  await concede(tableCode);
  say('You conceded this match.');
}));
$('take-over').addEventListener('click', () => act(async () => {
  await takeOverHost(tableCode);
  say('You are now the host.');
}));
$('end-match').addEventListener('click', () => act(async () => {
  if (!(await askConfirm({ title: 'End the match for everyone?', message: 'Everyone goes back to the lobby, and the games on the table are not kept.', confirmLabel: 'End the match', returnFocus: $('end-match') }))) return;
  endingMatch = true; // (leaving the page at the status change cut off End match's second write, which frees the seats of players who left: List 9, 2026-12-04)
  try { await endMatch(tableCode); } finally { endingMatch = false; }
  finishRecap();
  location.assign(`/lobby/${tableCode}`); // the table's status changed, and every other table page takes its player back to the lobby
}));
$('leave').addEventListener('click', () => act(async () => {
  if (!(await askConfirm({ title: 'Leave the table?', message: 'During a match your seat is kept for you until it ends, so you can come back with the table code.', confirmLabel: 'Leave', returnFocus: $('leave') }))) return;
  await leaveTable(tableCode);
  location.assign('/');
}));

// ---- wiring ----
mountMarksPanel($('marks'), {
  target: () => { // the selected card, or every picked card of the battlefield when the selected one is among them (List 9, 2026-12-05)
    const found = selected && game ? findCard(selected) : null;
    if (!found || found.zone !== 'battlefield') return null;
    if (multi.size > 1 && multi.has(selected)) return game.zones.battlefield.filter((card) => multi.has(card.uid)).map((card) => ({ uid: card.uid, name: card.n }));
    return { uid: found.card.uid, name: found.card.n };
  },
  onChange: (change, message) => { if (game) apply(() => change(game), message); },
  onEffect: (cards, change) => { // until end of turn: for the table's turn, which every page works out the same way (shared/turn-order.mjs)
    if (!game) return;
    let made;
    try { made = effectOnCards(game, cards, change, currentTurnInfo().turn); } catch (error) { say(error.message, true); return; }
    apply(() => made.game, made.message);
  },
  say,
});
{ const close = make('button', 'secondary modify-close', '×'); close.type = 'button'; close.setAttribute('aria-label', 'Close'); close.title = 'Close'; close.addEventListener('click', () => { closeModify(); document.querySelector('.card.selected')?.focus(); }); ($('marks').querySelector('.marks-head') ?? $('marks')).append(close); }
// Until end of turn on another player's card (Kevin, 2026-12-08: anyone may give one): a right click on their card on the battlefield, "Until end of turn...", opens the same window
// with only that section. My page works out the card's whole effect from what I see and sends it (fx); their page puts it on the card. Until their page has taken it, the next change
// starts from what I sent, so two quick clicks don't lose the first.
let theirEffect = null; // { owner, uid } while the window is open
const theirSent = new Map(); // owner:uid -> { eo: what I sent, seen: their card's effect when I sent it }
const theirCardNow = (owner, uid) => opponents.get(owner)?.view?.zones.battlefield.find((card) => card.uid === uid) ?? null;
function openTheirEffect(owner, uid) {
  theirEffect = { owner, uid };
  closeModify();
  const panel = $('their-marks');
  panel.hidden = false;
  delete panel.dataset.moved;
  const box = cardElement(owner, uid)?.getBoundingClientRect() ?? { left: 20, right: 20, top: 80 };
  panel.style.left = '0px';
  panel.style.top = '0px';
  const size = panel.getBoundingClientRect();
  const room = window.innerWidth - box.right - 8 >= size.width;
  panel.style.left = `${Math.max(8, Math.min(room ? box.right + 8 : box.left - size.width - 8, window.innerWidth - size.width - 8))}px`;
  panel.style.top = `${Math.max(8, Math.min(box.top, window.innerHeight - size.height - 8))}px`;
  $('marks-amount-theirs').focus();
}
function closeTheirEffect() { theirEffect = null; $('their-marks').hidden = true; }
function sendTheirEffect(change) {
  const card = theirEffect && theirCardNow(theirEffect.owner, theirEffect.uid);
  if (!card || !game || meta?.status !== 'playing') { say('That card is no longer on the battlefield.', true); closeTheirEffect(); return; }
  const { owner, uid } = theirEffect;
  const turn = currentTurnInfo().turn;
  const key = `${owner}:${uid}`;
  const seen = JSON.stringify(card.eo ?? null);
  const earlier = theirSent.get(key);
  const base = earlier && earlier.seen === seen && (earlier.eo === null || earlier.eo.n === turn) ? earlier.eo : card.eo ?? null;
  let next;
  try { next = change === null ? null : addEffect(base, change, turn); } catch (error) { say(error.message, true); return; }
  const name = card.n ?? 'their card';
  const who = members[owner]?.name ?? 'their';
  theirSent.set(key, { eo: next, seen });
  sendEffect(tableCode, owner, uid, next, turn)
    .then(() => say(next ? `${name}: ${effectWords(next).join(', ')} until end of turn (sent to ${who}).` : `Ended the effect on ${name} (sent to ${who}).`))
    .catch((error) => { theirSent.delete(key); say(isPermissionDenied(error) ? 'Not sent: the database rules need updating.' : `Not sent (${friendlyMessage(error)}).`, true); });
}
mountMarksPanel($('their-marks'), {
  target: () => { const card = theirEffect && theirCardNow(theirEffect.owner, theirEffect.uid); return card ? { uid: card.uid, name: card.n ?? 'their card' } : null; },
  onChange: () => {},
  onEffect: (cards, change) => sendTheirEffect(change),
  effectsOnly: true,
  say,
});
{ const close = make('button', 'secondary modify-close', '×'); close.type = 'button'; close.setAttribute('aria-label', 'Close'); close.title = 'Close'; close.addEventListener('click', closeTheirEffect); $('their-marks').querySelector('.marks-head').append(close); }
document.addEventListener('contextmenu', (event) => {
  const button = event.target.closest?.('.opponent .battlefield > .card, .plane-layer > .card');
  if (!button || button.classList.contains('notepad') || !game || meta?.status !== 'playing') return;
  const owner = ownerOf(button);
  const card = owner !== myUid ? theirCardNow(owner, button.dataset.uid) : null;
  if (!card) return;
  event.preventDefault();
  openCardMenu({ title: card.n ?? 'Their card', items: [{ id: 'eot', label: 'Until end of turn...' }], x: event.clientX, y: event.clientY, returnFocus: button, onPick: () => openTheirEffect(owner, card.uid) });
});
document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && theirEffect) closeTheirEffect(); });
$('draw').addEventListener('click', () => { if (!game) return; const info = currentTurnInfo(); const step = info.uid === myUid ? phaseNow(info) : null; drawOne(); if (step === 2) setStep(3); }); // (on your turn, Draw during the Draw step moves on to Main 1: Kevin's friends, 2026-11-26)
$('draw').addEventListener('contextmenu', (event) => { event.preventDefault(); if (game) drawCards(3); }); // (a right-click draws 3: Kevin's friends, 2026-11-26)
$('draw').title = 'Draw. Right-click: draw 3';
// On your turn the button first skips to the End step, and then passes the turn (2026-12-03 feedback); the Next turn key passes at once.
$('pass-turn').addEventListener('click', () => { if (!game) return; const info = currentTurnInfo(); if (info.uid === myUid && phaseNow(info) < LAST_PHASE) { setStep(LAST_PHASE); return; } passTurn(); });
async function passTurn() {
  if (!game) return;
  const info = currentTurnInfo();
  // Anyone may press it: when it is not your turn it skips that player (they have left the table, or cannot play), so it asks first.
  if (info.uid !== myUid && !(await askConfirm({ title: `Skip ${whoseWords(info, myUid)}?`, message: 'Use this when that player has left the table or cannot play.', confirmLabel: 'Skip', returnFocus: $('pass-turn') }))) return;
  try {
    const action = passAction(info, members, conceded, myUid);
    apply(() => action.run(game), action.message);
  } catch (error) {
    say(error.message, true);
  }
}
$('take-back').addEventListener('click', () => { if (game) { const action = takeBackAction(currentTurnInfo()); apply(() => action.run(game), action.message); } });
$('untap-all').addEventListener('click', () => { if (game) { const info = currentTurnInfo(); const step = info.uid === myUid ? phaseNow(info) : null; play('tap'); apply(() => onPlane(untapAll), untapMessage(game)); if (step === 0) setStep(1); } }); // (on your turn, Untap all during Untap moves on to Upkeep)
// Next step does what its step does (Kevin, 2026-11-28): in Untap it untaps everything and in Draw it draws a card (those buttons move the step on themselves); otherwise it moves on
$('next-step').addEventListener('click', () => { if (!game) return; const info = currentTurnInfo(); if (info.uid !== myUid) return; const step = phaseNow(info); if (step === 0) $('untap-all').click(); else setStep(nextStep(step)); }); // (Draw » only moves on: it does not draw, Kevin 2026-11-28)
mountLookSettings($('look-settings'), { playmats: true });
// Sleeves and playmats (Kevin, 2026-12-08: "my own sleeves and playmats that the other players see"; shared/look.mjs, src/look-pictures.js). Everyone's pictures go into
// one style element (lookStyleText): every card back reads --sleeve, every battlefield --mat, set per player. Settings, Look: my playmat (the sleeve is fixed once the
// match starts) and a switch to hide other players' pictures.
const lookStyleElement = document.head.appendChild(document.createElement('style'));
lookStyleElement.id = 'look-style';
const matRow = mountMatSetting($('look-settings'), {
  onFile: async (file) => {
    say('Making your playmat...');
    const made = await pictureFromFile(file, 'mat');
    if (made.error) { say(made.error, true); return; }
    sendMat(made.url, 'Playmat set.');
  },
  onRemove: () => sendMat(null, 'Playmat removed.'),
  onMiss: (words) => say(words, true),
});
mountOthersLookSwitch($('look-settings'), () => applyLooks());
function applyLooks() {
  const looks = looksOf(lookBranch, members, { me: myUid, hideOthers: !othersLookOn() });
  const css = lookStyleText(looks, myUid, Object.keys(members));
  if (lookStyleElement.textContent !== css) lookStyleElement.textContent = css;
  mySleeve = looks.get(myUid)?.sl ?? null;
  matRow.show(looks.get(myUid)?.mat ?? null);
}
// My playmat from Settings: kept in this browser for the next table too, and sent (in a match only the playmat is written, so my sleeve stays as it is).
function sendMat(url, words) {
  if (!tableCode || !myUid) { say('Not at a table.', true); return; }
  keepMyLook({ ...myLook(), mat: url });
  setLook(tableCode, { sl: readLook(lookBranch?.[myUid]).sl, mat: url })
    .then(() => say(words))
    .catch((error) => say(isPermissionDenied(error) ? 'Not saved: the database rules need updating.' : `Not saved (${friendlyMessage(error)}).`, true));
}
// The back of my library's cards in the draw and shuffle animations: my sleeve, else the usual back.
function myBack(size) { return mySleeve ?? cardBackUrl(size); }
mountEffectSettings($('look-settings'));
mountKeyHintsSetting($('look-settings'), { onChange: (on) => { keyHints.hidden = !on; } });
mountMarksPopSetting($('look-settings'));
mountStackFloatSetting($('look-settings'));
// (the table's stack, big, over the right side of the boards, each card in the colour of the player who put it there: src/stack-float.js, 2026-12-18)
// (an item I just put there has no owner until it is stored: mine. A card put on the stack flies there from where its real card is: my hand, a battlefield, or another player's
// hand, whose cards are not shown. The place the pile is moved to is kept for each view.)
const stackFloat = mountStackFloat({
  area: () => $('seats-stage'),
  view: () => seatsView(),
  colorOf: (uid) => (uid || myUid ? playerColor(uid || myUid) : null),
  sourceOf: (item) => {
    const uid = item.card?.src;
    const owner = item.owner ?? myUid;
    if (!uid) return null;
    if (owner === myUid) return document.querySelector(`#hand > .card[data-uid="${CSS.escape(uid)}"]`) ?? cardElement(myUid, uid);
    return cardElement(owner, uid) ?? opponents.get(owner)?.backs ?? null;
  },
});
mountMarksPop({ blocked: () => bigPictureShown() || Boolean(document.querySelector('.card-menu')) }); // (a card's marks spring out beside it under the pointer: src/marks-pop.js)
mountChatWheelSetting($('look-settings')); // (small by default, Kevin 2026-12-17; on: today's size)
mountSoundSettings($('sound-settings'));
const turnClock = mountTurnClock({ element: $('turn-clock'), store, serverOffset: () => serverOffset });
turnClock.mountSetting($('turn-clock-settings'));
// ---- piles drawn diagonally or horizontally (shared/pile-style.mjs), a double click taps a card, a click on empty space deselects ----
mountPileStyle($('pile-style-settings'));
mountPtSetting($('pile-style-settings'));
mountAttachSetting($('pile-style-settings'));
mountCdLifeSetting($('pile-style-settings'));
mountHalfTurnSetting($('pile-style-settings'));
mountAutoTaxSetting($('pile-style-settings'));
mountAttackTapSetting($('pile-style-settings'));
mountLandManaSetting($('pile-style-settings'));
mountCastGlowSetting($('pile-style-settings'), () => castGlow?.update());
mountSnapSetting($('pile-style-settings')); // (snap to other cards, off by default: log entry 441)
let viewingOther = null; // { uid, zone }: another player's graveyard or exile is open in the pile window (read-only)
const viewer = mountPileViewer({ root: $('viewer'), nodeFor: (card) => (viewingOther ? opponents.get(viewingOther.uid)?.nodes.nodeFor(card, false) ?? cardNodes.nodeFor(card, false) : (viewing === 'hand' ? handViewNodes : cardNodes).nodeFor(card, false)), onClose: () => { viewing = null; viewingOther = null; viewTop = null; viewBottom = false; viewReveal = false; if (game) render(); } });
viewer.onSearch(() => { if (game && (viewing || viewingOther)) renderViewer(); });
// the Graveyard and Exile buttons at the top of the window switch between the two (yours, or the other player's being looked at)
for (const tab of document.querySelectorAll('#viewer .viewer-tab')) tab.addEventListener('click', () => { if (!game) return; if (viewingOther) { viewingOther = { uid: viewingOther.uid, zone: tab.dataset.view }; viewer.clearSearch(); render(); } else openPile(tab.dataset.view); });
function openOtherPile(uid, zone) {
  if (!game) return;
  if (viewingOther?.uid === uid && viewingOther.zone === zone) { viewer.close(); return; } // a second click closes it
  viewer.peek(false);
  viewing = null; viewTop = null; viewBottom = false;
  viewingOther = { uid, zone };
  viewer.clearSearch();
  render();
}
// ---- the piles: a click opens the viewer (the cards and a search bar), a right-click opens the menu of the pile (search, shuffle, draw, look, mill, move all) ----
function openPile(zone, { look = null, search = false, bottom = false } = {}) {
  viewer.peek(false); // (a window hidden with the eye button comes back when a pile is opened)
  viewingOther = null;
  viewing = zone;
  viewTop = look;
  viewBottom = bottom;
  viewReveal = false;
  if (!search) viewer.clearSearch();
  render();
  if (search) viewer.focusSearch();
}
// The pile menu as on the solo table, less the lines that would SHOW cards to the other players (Reveal top X, Play with top revealed: only you would see them, which is not a reveal; they need the
// table to be told, a later step) and Exile face down (the database does not keep "face down in exile" yet).
// Mulligan on the library's menu, on every table (Kevin, 2026-12-02; the solo table's Mulligan button is gone)
const MULLIGAN_LINE = { id: 'mulligan', sec: 'mulligan', label: 'Mulligan', tip: 'Shuffle your hand back and draw a new one.' };
function pickFromPileMenu(zone, id, amount) {
  if (!game) return;
  if (id === 'mulligan') { doMulligan(); return; }
  if (id === 'search') { openPile(zone, { search: true }); return; }
  if (id === 'look') { openPile(zone, { look: amount ?? 1 }); return; }
  if (id === 'lookbottom') { openPile(zone, { look: amount ?? 1, bottom: true }); return; }
  if (id === 'draw' && zone === 'library') { drawCards(amount ?? 1); return; } // (the same flight out of the library as the Draw button, one card at a time)
  if (id === 'scry' || id === 'surveil') {
    openScryWindow({
      kind: id,
      cards: topCards(game, amount ?? 1),
      nodeFor: (card) => cardNodes.nodeFor(card, false),
      onDone: ({ order, choices }) => {
        if (!game) return;
        try { const result = applyScry(game, { kind: id, order, choices }); play('shuffle'); apply(() => result.game, result.message); } catch (error) { say(error.message, true); }
      },
    });
    return;
  }
  if (zone === 'library' && /^(cascade$|revealuntil:|basic:)/.test(id)) { runLibraryLine(id, amount, libraryPage); return; }
  const action = pileAction(id, zone, amount);
  if (!action) return;
  if (id === 'shuffle') { play('shuffle'); if (zone === 'library') shuffleAnimation($('pile-library'), myBack('small')); } else if (id === 'intolibrary') play('shuffle'); else if (id === 'draw') play('draw');
  apply(() => action.run(game), action.message, { note: id === 'shuffle' || id === 'intolibrary' ? 'shuffle' : null });
}
// Cascade, Reveal until and Get basic land (src/library-reveal-ui.js, 2026-12-02): the others see each one in the history and a banner
const libraryPage = {
  getGame: () => game,
  commit: (next, message, text) => { if (!game) return; apply(() => next, message); if (text) logText(text); },
  shuffled: () => shuffleAnimation($('pile-library'), myBack('small')),
  get anchor() { return $('pile-library'); },
  get board() { return document.querySelector('#battlefield .plane-home.mine') ?? $('battlefield'); }, // (in the Shared view the play area is my home on the plane)
  targets: () => ({ battlefield: document.querySelector('#battlefield .plane-home.mine') ?? $('battlefield'), hand: $('hand'), graveyard: $('pile-graveyard') }),
  nodeOf: (uid) => [...$('battlefield').children].find((child) => child.dataset.uid === uid) ?? null,
  get host() { return document.querySelector('#battlefield .plane-piles.mine'); }, // (the Shared view: a cascade is drawn on the table, in my pile column)
  inspect: (card) => openCardDetails({ card, info: lookup?.(card) ?? null, loader: rulesLoader, rulingsLoader }), // (a right click on a revealed card)
  say,
  play,
};
function openPileMenu(zone, where) {
  if (!game) return;
  openCardMenu({ title: `${ZONE_WORDS[zone][0].toUpperCase()}${ZONE_WORDS[zone].slice(1)}`, items: [...pileMenuItems(zone, game.zones[zone].length, { scry: true }), ...(zone === 'library' ? [...revealMenuItems(game.zones.library.length, commanderColors(game, (card) => lookup?.(card)?.ci)), ...(opening.isOpen() ? [] : [MULLIGAN_LINE])] : [])], x: where.x, y: where.y, returnFocus: where.element, toggleOn: where.toggleOn ?? null, avoid: where.avoid ?? null, onClose: where.onClose ?? null, onPick: (id, amount) => pickFromPileMenu(zone, id, amount) });
}
for (const [zone, name] of [['library', 'Library'], ['graveyard', 'Graveyard'], ['exile', 'Exile']]) {
  const pile = $(`pile-${zone}`);
  const slot = make('div', 'pile-slot');
  const head = make('div', 'pile-head');
  const caret = make('button', 'pile-caret');
  caret.type = 'button';
  caret.id = `pile-caret-${zone}`;
  caret.setAttribute('aria-haspopup', 'menu');
  caret.setAttribute('aria-expanded', 'false');
  caret.setAttribute('aria-label', `${name} options`);
  caret.title = `${name} options`;
  caret.innerHTML = '<svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true"><path d="M1 3l4 4 4-4z"/></svg>';
  caret.addEventListener('click', () => { if (!game) return; if (caret.getAttribute('aria-expanded') === 'true') { closeCardMenu(); return; } const box = caret.getBoundingClientRect(); caret.setAttribute('aria-expanded', 'true'); openPileMenu(zone, { x: box.left, y: box.bottom + 4, element: caret, toggleOn: caret, avoid: box, onClose: () => caret.setAttribute('aria-expanded', 'false') }); });
  const label = make('span', 'pile-name', name);
  label.dataset.short = { library: 'Library', graveyard: 'GY', exile: 'Exile' }[zone] ?? name; // (the areas of the table are small: the style sheet shows the short name)
  label.dataset.full = name; // (the Sidebar view has room for the whole name: Kevin, 2026-11-28)
  head.append(label, caret);
  pile.before(slot);
  slot.append(head, pile);
  if (zone === 'graveyard') { // (List 9, Kevin 2026-12-05, log entry 410: in the Shared view a Sideboard button beside the graveyard on the table; its styles show it only there)
    const side = make('button', 'plane-side');
    side.type = 'button';
    side.id = 'plane-sideboard';
    side.append(make('span', 'plane-side-name', 'Sideboard'), make('span', 'plane-side-count', '0'));
    side.addEventListener('click', () => $('pile-sideboard').click()); // (the same as the Settings button, which stays in every view)
    slot.append(side);
  }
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
// The game history: a thin bar that opens downward (src/history-bar.js, as on the solo table), here with everyone's moves (shared/live-history.mjs); it starts at the right edge, over the column above the piles of the top area.
// the docks are made before the tools are mounted (each floating tool asks them where a drag lands); the stack window is pinned by them, once it exists
let stackWindowRef = null;
const toolDocks = createToolDocks({
  elements: { players: $('players-panel'), stack: $('stack-window'), history: $('history-bar'), bar: document.querySelector('.actions-panel') },
  stackWindow: { pin: (on) => stackWindowRef?.pin(on) },
  onFloat: () => { for (const bar of floatingBars) bar.relayout(); },
  store,
});
playersPanel = mountPlayersPanel({ root: $('players-panel'), store, onHoldLife: askLife, onLifeStep: (uid, delta) => { const life = lifeOf(uid); if (Number.isSafeInteger(life)) changeLife(uid, life + delta); }, onMenu: askMenu, chipStep: (uid) => (uid === myUid ? stepCounter : null), room: columnRoom, docking: toolDocks.dockingFor('players'), onFocus: (uid) => { if (sharedOn) showHomeOf(uid ?? myUid); else focusSeat(uid ?? myUid); } });
floatingBars.push(playersPanel);
// The Players section of the rail (the redesign, Kevin 2026-11-24): a seat card per player in turn order from you, with their life, commanders and tax, cards held,
// counters and a summary of their battlefield. Sidebar view: a click on a card shows that board large; your own card is always there (Kevin, 2026-11-26), marked while your board is large.
// a commander damage chip of the Players section is drawn in the color of the player who dealt it, with their name (counter-chips.js)
const damageColored = (entries) => entries.map((entry) => { if (!entry.id.startsWith('damage:')) return entry; const uid = Object.keys(members).find((key) => String(members[key]?.seat) === entry.seat); return uid ? { ...entry, color: playerColor(uid) } : entry; });
function renderPlayersPanel() {
  if (!playersPanel || $('players-panel').hidden || !myUid) return;
  const turnNow = game !== null ? currentTurnInfo() : null;
  const nextSeat = turnNow ? nextSeatAfter(members, turnNow.seat, conceded) : null;
  const sidebar = document.body.dataset.view === 'sidebar';
  const jump = sidebar || sharedOn; // (a click on a seat card: Sidebar shows that area large, Shared glides the camera to it)
  const rows = [];
  if (members[myUid]) rows.push({ uid: myUid, seat: members[myUid].seat, color: playerColor(myUid), mine: true, name: members[myUid].name, status: isMarkedDead(members[myUid], meta) ? { short: 'Dead', long: 'Marked as dead: turns skip you' } : undefined, life: game?.life, active: turnNow?.uid === myUid, next: turnNow?.uid !== myUid && members[myUid].seat === nextSeat, clickable: jump, focused: sidebar && !sharedOn && focusUid === null, chips: game ? damageColored(chipEntries(game.pc, game.cd, commanderDamageSeatsFor(members, game.cd, meta?.format))) : [],
    commanders: game ? taxEntries(game).map((entry) => ({ name: entry.name, tax: entry.tax })) : [] });
  for (const uid of othersInOrder()) {
    const member = members[uid]; const view = opponents.get(uid)?.view;
    if (!member || !view) continue;
    const named = new Map(view.zones.command.map((card) => [card.uid, card.n])); // their commanders: the cards in their command zone, and any card out with a commander tax
    for (const zone of ['battlefield', 'graveyard', 'exile']) for (const card of view.zones[zone]) if (view.tax[card.uid] && !named.has(card.uid)) named.set(card.uid, card.n);
    rows.push({ uid, seat: member.seat, color: playerColor(uid), name: member.name, status: statusWords(uid), life: view.life, active: turnNow?.uid === uid, next: turnNow?.uid !== uid && member.seat === nextSeat,
      clickable: jump, focused: !sharedOn && focusUid === uid, hand: view.counts.hand, library: view.counts.library,
      commanders: [...named].sort(([a], [b]) => Number(a.slice(1)) - Number(b.slice(1))).map(([uid2, name]) => ({ name, tax: (view.tax[uid2] ?? 0) * TAX_PER_CAST })) /* (in card-number order, the deck's, as your own box lists yours: they were in command zone order, so the two boxes could disagree, log entry 436) */, chips: damageColored(chipEntries(view.pc, view.cd, commanderDamageSeatsFor(members, view.cd, meta?.format))), summary: summarizeBoard(view.zones.battlefield) });
  }
  playersPanel.update(rows);
}
const historyBar = mountHistoryBar({ root: $('history-bar'), store, key: 'overloaded.seatsHistoryBar', room: columnRoom, docking: toolDocks.dockingFor('history') });
floatingBars.push(historyBar);
floatingBars.push(mountTurnPiece({ piece: $('turn-piece'), grip: $('turn-grip'), bar: $('game-bar'), before: $('topbar-slot'), floatHost: $('game'), store, key: 'overloaded.seatsTurnPlace', room: columnRoom })); // (the turn and its steps: dragged out of the top bar to float, 2026-11-26 feedback)
noteMessage = (message, options) => { if (document.body.classList.contains('playing')) historyBar.note(message, options); }; // (outside a game the line itself shows)
// The stack window (src/stack-window.js, as on the solo table), shared by the table (shared/stack-sync.mjs): every change here is stored whole, every stored change is shown. Its arrows can point at any
// player's card; every player's cards are numbered from c1, so an arrow to a card says whose it is.
let storedStack = null;
const keyHints = makeKeyHints({ chat: true }); // (the Keys box at the foot of the stack window: src/key-hints.js, Kevin 2026-12-17)
const stackWindow = mountStackWindow({
  root: $('stack-window'), foot: keyHints, onDrawn: (stack) => stackFloat.show(stack), anchor: (id) => stackFloat.anchorOf(id), floatShowing: () => stackFloat.showing(), say, printedStats: (card) => printedOf(card, lookup), store, docking: toolDocks.dockingFor('stack'), room: columnRoom, placeKey: 'overloaded.seatsStackPlace',
  realCardSelector: '.battlefield .card[data-uid]',
  // whose card it is comes from ownerOf: in the Shared view another player's cards are in their layer on the table, not in a panel (they were taken as yours, entry 406)
  targetOf: (element) => ({ card: element.dataset.uid, owner: ownerOf(element) }),
  realCard: (target) => cardElement(target.owner || myUid, target.card),
  onChange: (stack) => { if (tableCode && myUid && meta) saveStack(tableCode, packStack(stack, myUid, meta.match)).catch((error) => say(`Stack not saved (${friendlyMessage(error)}).`, true)); renderPriority(); },
});
stackWindowRef = stackWindow;
floatingBars.push(stackWindow);
stackFloat.connect(stackWindow.controls); // (the floating stack changes the stack through the window, which keeps and stores it)
let stackSoundSeen = null; // { match, count } of the stack as last drawn: the first look is only remembered, so a refresh plays nothing
function showStoredStack() {
  const stack = readStack(storedStack, lookup ?? (() => null), meta?.match ?? null);
  const count = stack.items.length;
  if (stackSoundSeen?.match === (meta?.match ?? null)) moveSounds(stackSounds(stackSoundSeen.count, count)); // (anyone's spell going on the stack, or leaving it)
  stackSoundSeen = { match: meta?.match ?? null, count };
  stackWindow.replace(stack);
  renderPriority();
}
// Priority (Kevin, 2026-12-08: "Priority ping is good; ensure it works well with our current stack function; consider upgrading it if needed."; shared/priority.mjs, rules batch 5):
// when a card is on top of the stack, every other player still in the game is asked under the top bar, "Bob put Lightning Bolt on the stack.", Pass or Respond, with a ping.
// The answer is public/{me}/pr = { s, r }. The stack window says where each player stands, and the caster's Resolve top is lit once everyone else passed. Nothing resolves by itself.
const playersInGame = () => Object.entries(members).filter(([uid, member]) => member && Number.isFinite(Number(member.seat)) && !conceded(uid)).sort(([, a], [, b]) => Number(a.seat) - Number(b.seat)).map(([uid]) => uid);
const priorityAsk = make('div', 'priority-ask');
priorityAsk.id = 'priority-ask';
priorityAsk.setAttribute('role', 'region');
priorityAsk.setAttribute('aria-label', 'Priority');
priorityAsk.hidden = true;
const askWords = make('span', 'priority-words');
const passButton = make('button', '', 'Pass');
const respondButton = make('button', 'secondary', 'Respond');
for (const each of [passButton, respondButton]) each.type = 'button';
passButton.addEventListener('click', () => answerPriority('p'));
respondButton.addEventListener('click', () => answerPriority('h'));
priorityAsk.append(askWords, passButton, respondButton);
document.body.append(priorityAsk);
let askedFor = null; // the stack item I was last asked about (its ping plays once)
let answeredFor = null; // the item I answered here: the ask goes at once, before the database says so
const roundNow = () => (game && tableCode && myUid && meta?.status === 'playing' ? priorityRound(stackWindow.current(), playersInGame(), publicAll, myUid) : null);
function renderPriority() {
  stackWindow.bumpNext(nextAboveAnswers(publicAll)); // (so an old answer never counts for a new card: see nextAboveAnswers)
  const round = roundNow();
  const names = Object.fromEntries(Object.entries(members).map(([uid, member]) => [uid, member.name]));
  stackWindow.priority({ line: roundWords(round, names, myUid), ready: Boolean(round?.allPassed && round.caster === myUid) });
  stackFloat.priority({ dots: priorityDots(round, names, myUid).map((dot) => ({ ...dot, color: playerColor(dot.uid) })), line: roundWords(round, names, myUid), ready: Boolean(round?.allPassed && round.caster === myUid) }); // (a dot for each player asked, under the floating stack)
  const ask = asksMe(round, myUid) && answeredFor !== round.item.id;
  if (ask) {
    askWords.textContent = `${members[round.caster]?.name ?? 'A player'} put ${round.item.card.n} on the stack.`;
    priorityAsk.style.setProperty('--ask-color', playerColor(round.caster));
    if (askedFor !== round.item.id) { askedFor = round.item.id; play('poke'); }
  }
  priorityAsk.hidden = !ask;
}
function answerPriority(r) {
  const round = roundNow();
  if (!asksMe(round, myUid)) { renderPriority(); return; }
  const { id, card } = round.item;
  answeredFor = id;
  renderPriority();
  if (r === 'h') { say(`Responding to ${card.n}: put your answer on the stack.`); $('hand')?.querySelector('.card')?.focus(); } else say(`Passed on ${card.n}.`);
  saveGame(tableCode, { [`public/${myUid}/pr`]: { s: id, r } })
    .catch((error) => { answeredFor = null; renderPriority(); say(isPermissionDenied(error) ? 'Not sent: the database rules need updating.' : `Not sent (${friendlyMessage(error)}).`, true); });
}
mountFacing($('facing-settings'), { store });
mountHandRestSetting($('hand-rest-settings'), { onChange: () => handView.arrange() });
mountHandSizeSetting($('hand-rest-settings'), { onChange: () => handView.arrange() });
mountAltModeSetting($('alt-mode-settings'));
mountHelpSettings($('help-settings'), { views: ['shared', 'sidebar', 'grid'] });
mountKeybindSettings($('keybind-settings'), { keybinds, page: 'table' });
mountRailSlim({ store }); // the tab that folds the right column to names, life and icons (List 9, entry 409)
$('pile-sideboard').addEventListener('click', () => settings.close()); // the viewer opens over the table; the Settings panel would only be in the way

// Two clicks close together in time and place tap or untap the card under the second one. This is counted here rather than taken from the browser's own double click event, which fires only for
// the second click of a run (a third and fourth quick click are not double clicks) and so made fast tapping unreliable. A pair is used up, so four quick clicks are two taps. No waiting time.
const TAP_PAIR_MS = 450;
const TAP_PAIR_PX = 14;
let lastBoardClick = { at: 0, x: 0, y: 0 };
$('battlefield').addEventListener('click', (event) => {
  if (!game || event.detail === 0 || event.target.closest('[data-mark], [data-badge]')) return; // detail 0: a click made by the keyboard or by a script, not by the mouse
  const button = event.target.closest('#battlefield > .card'); // (only your own cards: on the Shared view another player's cards are in their own layer, numbered like yours)
  const now = performance.now();
  const pair = button && now - lastBoardClick.at < TAP_PAIR_MS && Math.hypot(event.clientX - lastBoardClick.x, event.clientY - lastBoardClick.y) <= TAP_PAIR_PX;
  if (!pair) { lastBoardClick = { at: button ? now : 0, x: event.clientX, y: event.clientY }; return; }
  lastBoardClick = { at: 0, x: 0, y: 0 };
  const found = findCard(button.dataset.uid);
  if (!found || found.zone !== 'battlefield') return;
  if (found.card.i === NOTEPAD_ID && found.card.tok) { pickFromMenu(found.card.uid, 'notepad-edit'); return; } // (a double click on a note opens it to write on, it does not tap it: Kevin, 2026-12-05, log entry 420)
  toggleTapped(found);
});
// The cards a key acts on: the picked group when the pointer is on one of them (or on no card), else just the card under the pointer.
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
// Press E or Q while the pointer is over a card of yours on the battlefield and it taps or untaps; with a group picked it is the whole group, all set the way the first one is not.
function toggleTapped(found) {
  const targets = keyTargets(found);
  if (targets.length === 0) return;
  const want = !targets[0].card.tapped;
  apply(() => { const next = onPlane((start) => targets.reduce((game_, entry) => setTapped(game_, entry.card.uid, want), start)); play('tap'); return next; }, targets.length > 1 ? `${want ? 'Tapped' : 'Untapped'} ${targets.length} cards.` : `${want ? 'Tapped' : 'Untapped'} ${targets[0].card.n}.`);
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
const GAME_KEYS = new Set(['undo', 'nextPhase', 'mulligan', 'shuffle', 'arrange', 'zoomFit', 'zoomMine', 'lifeUp', 'lifeDown', 'viewLibrary', 'viewGraveyard', 'viewExile', 'sortType', 'sortColor', 'sortCost', 'sortName', 'autoSort', 'history', 'stack', 'resolveStack']);
const CLICKS = { history: '#history-bar .history-head', stack: '.stack-tab', viewLibrary: '#pile-library', viewGraveyard: '#pile-graveyard', viewExile: '#pile-exile', sortType: '.hand-sort[data-sort="type"]', sortColor: '.hand-sort[data-sort="color"]', sortCost: '.hand-sort[data-sort="cost"]', sortName: '.hand-sort[data-sort="name"]', autoSort: '.hand-sort-toggle' };
function runGameKey(action) {
  if (action === 'undo') { doUndo(); return true; }
  if (action === 'resolveStack') return stackWindow.controls.resolve(); // (like the Resolve button of the stack)
  if (action === 'nextPhase') { const info = currentTurnInfo(); if (info.uid !== myUid) return false; setStep(nextStep(phaseNow(info))); return true; }
  if (action === 'shuffle') { pickFromPileMenu('library', 'shuffle'); return true; }
  if (action === 'mulligan') { doMulligan(); return true; } // (no button: it is in the hand's menu)
  if (action === 'arrange') { arrangeNow(); return true; } // (no button)
  if (action === 'zoomFit' || action === 'zoomMine') { if (!sharedOn || !planeCamera) return false; if (action === 'zoomFit') planeCamera.fit(); else planeCamera.showMine(); return true; } // the Fit and Mine buttons of the Shared view (List 9, entry 404; no key at first)
  if (action === 'lifeUp' || action === 'lifeDown') { apply(() => adjustLife(game, action === 'lifeUp' ? 1 : -1), ''); return true; }
  const target = document.querySelector(CLICKS[action]);
  if (!target || target.disabled) return false;
  target.click();
  return true;
}
// The keys come from the player's own choices (src/keybinds.js, Settings > Keybinds): tap, flip, draw, untap all and pass turn. Settings itself is opened by src/settings-menu.js.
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
// copy of the first card goes where a token made there would (menuCell) and the others keep their places around it; in the Shared view on the shared table, by movePlane.
function pasteCopies(uids, id = 'copy', point = null) {
  const before = game;
  const base = point ? menuCell(false, point) : null;
  const cells = sharedOn ? myPlaneCells() : new Map(game.zones.battlefield.map((card) => [card.uid, Number.isInteger(card.px) ? { col: card.px, row: card.py } : null]));
  const origin = cells.get(uids[0]);
  const nearOf = (uid) => { const at = cells.get(uid); return base && origin && at ? { col: base.col + at.col - origin.col, row: base.row + at.row - origin.row } : null; };
  const first = findCard(uids[0])?.card;
  const message = uids.length === 1 ? `Made ${id === 'copy' ? 'a token' : 'an exact'} copy of ${first?.n ?? 'a card'}.` : `Made ${uids.length} ${id === 'copy' ? 'token' : 'exact'} copies.`;
  const made = apply(() => uids.reduce((next, each) => { const card = next.zones.battlefield.find((c) => c.uid === each); const action = card ? menuAction(id, card, 1, { printed: printedOf(card, lookup), deckEnd, near: sharedOn ? null : nearOf(each) }) : null; return action ? action.run(next) : next; }, game), message);
  if (!made) return false;
  const fresh = game.zones.battlefield.filter((card) => !before.zones.battlefield.some((old) => old.uid === card.uid)).map((card) => card.uid);
  if (sharedOn && base) { const kept = uids.filter((uid) => before.zones.battlefield.some((card) => card.uid === uid)); fresh.forEach((uid, n) => { const near = kept[n] ? nearOf(kept[n]) : null; if (near) movePlane(mySeatNow(), uid, near, { draw: false }); }); } // (each copy is added after the one before, in the order of uids)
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
  if (action === 'chat') { if (game) { event.preventDefault(); openChatWheel({ at: pointerAt, held: event.code, isChatKey, anchor: $('quick-chat'), color: playerColor(myUid), onPick: sendChat }); } return; } // (held: at the pointer, letting go sends)
  if (action === 'attack') { if (game && meta?.status === 'playing') { const cards = attackersNow(); if (cards.length) { event.preventDefault(); chooseDefender(cards, pointerAt); } else say('Pick cards on your battlefield, then press it.'); } return; } // (combat lanes)
  if (action === 'nextTurn') { const button = $('pass-turn'); if (game && button && !button.disabled && !button.hidden) { event.preventDefault(); passTurn(); } return; }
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
    const start = picked.includes(under) ? under : null;
    // (entry 412: in the Shared view a card shows at its place on the shared table, not its stored cell, so G is worked out there, as taps are (onPlane))
    const places = placesOf(picked); // (where they were, so they slide to the stack: src/gather-glide.js, log entry 520)
    if (apply(() => onPlane((now) => carryAttachments(now, gatherCards(now, picked, start, { settle: !sharedOn }), attachable)), `Put ${picked.length} cards on one spot.`)) glideFrom(places);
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
  const found = hovered && game ? findCard(hovered.dataset.uid) : null;
  if (game && sharedOn && theirPicked.size > 0 && action !== 'flip' && action !== 'rotate') { // (other players' picked cards can be tapped, nothing else: log entry 430)
    const theirs = pointerAt ? document.elementFromPoint(pointerAt.x, pointerAt.y)?.closest('.plane-layer > .card') : null;
    const onPicked = theirs ? theirPicked.has(pickKey(theirs.closest('.plane-layer').dataset.owner, theirs.dataset.uid)) : !found || multi.has(found.card.uid);
    if (onPicked) { event.preventDefault(); tapTheirPicked(); if (multi.size > 0) toggleTapped(null); return; }
  }
  if (!game || (!found && multi.size === 0)) return;
  if (found && found.zone !== 'battlefield') return;
  event.preventDefault();
  if (action === 'flip') flipFaceDown(found); else if (action === 'rotate') rotateCards(found); else toggleTapped(found);
});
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
// Dragging a rectangle over the empty part of your battlefield picks every card it touches; one that starts in the area of your hand picks the cards of the hand instead (never mixed). E, Q and F then act on
// all of them, a drag carries all of them, a right-click on picked hand cards opens the group menu; a click on empty space or Escape lets the group go. (As on the solo table.)
// The picked cards widened to whole piles (a pile hides all but its top cards): shared/stacks.mjs wholePiles, with the cells the board is drawn in
function withWholePiles(uids) {
  const cells = new Map([...$('battlefield').querySelectorAll(':scope > .card[data-col]')].map((node) => [node.dataset.uid, { col: Number(node.dataset.col), row: Number(node.dataset.row) }]));
  return wholePiles(game?.zones.battlefield ?? [], cells, uids);
}

let marquee = null;
let marqueeEnded = false;
$('seat-me').addEventListener('pointerdown', (event) => {
  const handCard = event.shiftKey && event.button === 0 && event.target.closest('#hand > .card'); // (Shift and a drag that starts ON a card of the hand picks cards too: in a fanned hand there is hardly any empty space to start on, 2026-11-26 feedback)
  if (!game || event.button !== 0 || event.pointerType === 'touch' || (!handCard && event.target.closest('.card, button, .stack-hold-ring, .seat-head, .side-panels'))) return;
  const zone = handCard || handView.over(event.clientX, event.clientY) ? 'hand' : event.target.closest('#battlefield') ? 'battlefield' : null;
  if (!zone) return;
  marquee = { x: event.clientX, y: event.clientY, box: null, zone, hits: new Set(), more: event.shiftKey && multiZone === zone ? new Set(multi) : new Set(), theirs: new Set(), theirsMore: event.shiftKey ? new Set(theirPicked) : new Set() };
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
    if (r.width > 0 && r.left < right && r.right > left && r.top < bottom && r.bottom > top) marquee.hits.add(card.dataset.uid);
    card.classList.toggle('selected', marquee.hits.has(card.dataset.uid)); // (shown at once; the page draws them again when the rectangle is let go)
  }
  marquee.theirs = new Set(marquee.theirsMore);
  if (sharedOn && marquee.zone === 'battlefield') for (const card of $('battlefield').querySelectorAll('.plane-layer > .card')) { // (other players' cards: log entry 430)
    const r = card.getBoundingClientRect();
    const key = pickKey(card.closest('.plane-layer').dataset.owner, card.dataset.uid);
    if (r.width > 0 && r.left < right && r.right > left && r.top < bottom && r.bottom > top) marquee.theirs.add(key);
    card.classList.toggle('selected', marquee.theirs.has(key));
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
  theirPicked.clear();
  for (const key of done.theirs) theirPicked.add(key);
  if (theirPicked.size) { say(`${multi.size ? `${multi.size} of yours and ` : ''}${theirPicked.size} of theirs picked.${theirKeyHint()}`); if (game) render(); return; }
  say(multi.size > 1 ? (done.zone === 'hand' ? `${multi.size} cards picked.` : `${multi.size} cards picked.${keyHint()}`) : '');
  if (game) render();
});
document.addEventListener('click', (event) => {
  if (marqueeEnded) return;
  if ((multi.size > 0 || theirPicked.size > 0) && game && event.target.isConnected && !event.target.closest('.card, button, a, input, select, textarea, summary, label, details, .side-panels, .card-menu, .spotlight, .marks-popover, .counter-panel')) { multi.clear(); theirPicked.clear(); render(); }
  if (!selected || !game || !event.target.isConnected) return;
  if (event.target.closest('.card, button, a, input, select, textarea, summary, label, details, .side-panels, .card-menu, .spotlight, .marks-popover')) return;
  selected = null;
  render();
});

// A right click on empty battlefield offers to make a token (Kevin, 2026-11-19; on the live table 2026-11-20): the window is src/token-picker.js and the list /data/tokens.json. A token is saved like any card (it
// carries its own type line, power and toughness and colors), so the other players see it. An emblem is saved with its type line and a count (em) and sits in the command zone.
// "Add a card" (2026-11-26 feedback): any card from the card list onto your battlefield, a real card (src/card-adder.js, shared/zones.mjs addCard).
function openAdder() {
  if (!game) return;
  const near = menuCell(false); // (where the battlefield menu was opened, like a token: log entry 510)
  menuPoint = null;
  openCardAdder({ returnFocus: $('battlefield'), onAdd: (card) => {
    const before = game;
    if (!apply(() => addCard(game, card, lookup ?? (() => null), { near: sharedOn ? null : near }).game, `Added ${card.n}.`)) throw new Error(`Could not add ${card.n}.`);
    placeMade(before, near);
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
    if (kind === 'emblem' || token.asEmblem) { // an emblem goes in the command zone and stays (several of one are a count)
      if (!apply(() => createEmblem(game, { n: token.name, tt: token.type, i: printing.id }).game, `Made ${token.name}.`)) throw new Error(`Could not make ${token.name}.`);
      return `Made ${token.name}.`;
    }
    if (token.back) { // The Initiative: the Undercity token, made turned to its back; only one on the table, like the Monarch (log entry 491)
      const undercity = { n: 'Undercity', tt: token.madeType, i: printing.id };
      const makeIt = (next) => { const made = createToken(next, undercity, { near: sharedOn ? null : near }); return turnOver(made.game, made.uid); };
      const { token: there } = holderOf(initiativeTokens(battlefieldsNow()));
      if (there) { setTimeout(() => moveSingle(there, near, 'The Initiative', makeIt), 0); return 'The Initiative is already out.'; }
      const before = game;
      if (!apply(() => makeIt(game), 'Made The Initiative.')) throw new Error('Could not make The Initiative.');
      placeMade(before, near);
      return 'Made The Initiative.';
    }
    const spec = { n: token.name, tt: token.type, i: printing.id, ...(token.pt ? { pt: token.pt } : {}), ...(token.colors ? { cl: token.colors } : {}) };
    if (isMonarchToken({ tok: true, n: token.name })) { // (only one Monarch token on the table: Kevin, 2026-12-08)
      const { token: there } = monarchNow();
      if (there) { setTimeout(() => moveMonarch(there, spec, near), 0); return 'The Monarch is already out.'; }
      count = 1;
    }
    if (isDayNightToken({ tok: true, n: token.name, t: token.type })) { // (one Day/Night token on the table: shared/day-night.mjs)
      const [there] = dayNightTokens(battlefieldsNow());
      if (there) return there.owner === myUid ? 'Day and night is already on your board.' : `Day and night is already on ${members[there.owner]?.name ?? 'another player'}\u2019s board.`;
      count = 1;
    }
    const words = count > 1 ? `Created ${count} ${token.name} tokens.` : `Created a ${token.name} token.`;
    const before = game;
    if (!apply(() => { let next = game; for (let made = 0; made < count; made += 1) next = createToken(next, spec, { near: sharedOn ? null : near }).game; return next; }, words)) throw new Error(`Could not make ${token.name}.`);
    placeMade(before, near);
    return words.replace('Created', 'Made');
  } });
}
// Create note (List 9, 2026-12-05, log entry 411): a note on the battlefield with any words, for everyone to see, where the menu was opened.
function makeNotepad() {
  const near = menuCell(false);
  menuPoint = null;
  // (log entry 419) a blank note big in the middle of the screen, typed on directly, then put where the menu was opened
  openNoteEditor({ title: 'New note', maxLength: MAX_NOTEPAD_TEXT, returnFocus: $('battlefield') })
    .then((got) => { if (!got || !game) return; const before = game; if (apply(() => createNotepad(game, got.text, { near: sharedOn ? null : near, look: got.look }).game, 'Made a note.')) { placeMade(before, near); } });
}
// The table's menu (Create token, emblem, note, Add a card, dice, Clear my arrows, life). On the Shared view the whole table is my battlefield; in Grid and Sidebar view it also opens from
// a right click on another player's area or the empty parts of the table, never on a card, a button, a pile, a hand or a name strip (Kevin, 2026-12-07, entry 448: "take the right click on the table options from shared view and move it over to the other views too").
function openTableMenu(event) {
  menuPoint = { x: event.clientX, y: event.clientY };
  openCardMenu({ title: 'Battlefield', items: [{ id: 'token', label: 'Create token...', sec: 'create' }, { id: 'emblem', label: 'Create emblem...', sec: 'create' }, { id: 'notepad', label: 'Create note...', sec: 'create' }, { id: 'card', label: 'Add a card...', sec: 'create' }, { id: 'dice', label: 'Roll dice / Flip coin...', sec: 'table' }, ...lifeMenuItems({ live: true, players: [...opponents.keys()].filter((uid) => Number.isSafeInteger(lifeOf(uid))).map((uid) => ({ uid, name: members[uid]?.name ?? 'A player' })) }).map((line) => ({ ...line, sec: 'table' })), ...(myArrows().length ? [{ id: 'clear-arrows', label: 'Clear my arrows', sec: 'combat' }] : []), ...(myAttacks().size ? [{ id: 'end-combat', label: 'End combat', sec: 'combat' }] : [])], x: event.clientX, y: event.clientY, returnFocus: $('battlefield'), onPick: (id, x) => { if (id === 'token' || id === 'emblem') openTokens($('battlefield'), id); else if (id === 'notepad') makeNotepad(); else if (id === 'card') openAdder(); else if (id === 'dice') rollOnTable(); else if (id === 'clear-arrows') clearMyArrows(); else if (id === 'end-combat') endCombat(); else if (id.startsWith('life:')) lifeMove(id, x); } });
}
$('battlefield').addEventListener('contextmenu', (event) => {
  if (event.defaultPrevented || event.target.closest('.card, [data-mark], [data-badge]') || !game) return;
  event.preventDefault();
  openTableMenu(event);
});
$('seats-stage').addEventListener('contextmenu', (event) => {
  if (event.defaultPrevented || sharedOn || !game || event.target.closest('#battlefield, .card, button, a, input, select, textarea, [data-mark], [data-badge], #hand, .hand-section, .opp-hand, .opp-hand-pill, .side-panels, .opp-zones, .seat-head, .opp-waiting')) return;
  event.preventDefault();
  openTableMenu(event);
  menuPoint = null; // (not on my battlefield: what the menu makes goes to its usual place there)
});
// A right click on the command zone (not on a card) offers an emblem too.
$('command-zone').addEventListener('contextmenu', (event) => {
  if (event.defaultPrevented || event.target.closest('.card, button') || !game) return;
  event.preventDefault();
  openCardMenu({ title: 'Command zone', items: [{ id: 'emblem', label: 'Create emblem...' }], x: event.clientX, y: event.clientY, returnFocus: $('command-zone'), onPick: (id) => { if (id === 'emblem') openTokens($('command-zone'), 'emblem'); } });
});

// Whose card a card element is (List 9, 2026-12-05). Every player's cards are numbered from c1, so a card is found in its owner's game: another player's are in their panel
// (.opponent), their layer on the Shared view's table (.plane-layer) or their pile column there (.plane-piles, which has no panel round it); anything else is yours.
function ownerOf(element) {
  return element?.closest?.('.opponent')?.dataset.uid ?? element?.closest?.('.plane-layer, .plane-piles')?.dataset.owner ?? myUid;
}
mountCardHover(document, { notesFor: (button) => { // a larger picture of any card the pointer is on while Alt is held, with what its keywords, counters and state mean
  const uid = button.dataset.uid;
  if (!uid) return null;
  const owner = ownerOf(button); // (every player's cards are numbered from c1: another player's card is found in their own zones; their commander showed MY commander's notes, List 9)
  if (owner && owner !== myUid) { const view = opponents.get(owner)?.view; const card = view ? Object.values(view.zones).flat().find((c) => c.uid === uid) : null; return card ? cardNotes(withDamage(card, currentTurnInfo().turn)) : null; }
  const found = game ? findCard(uid) : null;
  return found ? cardNotes(withDamage(found.card, currentTurnInfo().turn)) : null;
} });
// ---- the battlefield grid: drag and drop, Auto-arrange and Alt+arrow keys (shared/board-grid.mjs, src/board-drag.js) ----
// A card dropped on a cell of your battlefield: from the hand it is played there (a taken cell is refused); from the battlefield it moves there, or swaps places with the card that is there.
// Attaching (2026-12-02): an Aura, Equipment or Fortification let go on a card it can go on is put behind it (shared/attach.mjs); what is attached follows its card.
const typeLineOf = (card) => card?.tt ?? lookup?.(card)?.t ?? '';
const attachable = (card) => attachKind(typeLineOf(card)) !== null;
const attaching = mountAttachUi({ board: () => $('battlefield'), kindOf: (uid) => attachKind(typeLineOf(findCard(uid)?.card)), typeOf: (uid) => typeLineOf(game?.zones.battlefield.find((c) => c.uid === uid)), enabled: () => true });
function dropOnBoard({ uid, from, col, row, whole = false, group = null }) {
  if (!game) return;
  const found = findCard(uid);
  if (!found || found.zone !== from) return;
  let planeSpot = null; // (the Shared view: where on the table a card coming into play was let go, set once it is on the battlefield)
  if (sharedOn) { // the Shared view: a card on the plane is moved by its plane entry; a card coming into play lands in your area (and stays where it was let go, even outside it)
    const host = attaching.take();
    if (host && host !== uid && !group && !whole) { // attached on the plane (2026-12-02)
      if (from !== 'battlefield') { try { apply(() => moveCard(game, uid, 'battlefield', { cell: { col: 0, row: 0 } }), `Played ${found.card.n}.`); } catch { return; } }
      attachOnPlane(uid, host, found.card.n);
      return;
    }
    if (from === 'battlefield') { dropOnPlane({ uid, col, row, whole, group, name: found.card.n }); return; }
    const home = myHomeNow();
    if (!group) { // (2026-12-03 feedback) let go near a pile it could join (a land onto its lands), it joins it: worked out where the cards SHOW on the plane, and it is placed there
      let card = null;
      try { card = moveCard(game, uid, 'battlefield', { cell: homeCell({ col, row }, home) }).zones.battlefield.find((each) => each.uid === uid) ?? null; } catch { /* (it cannot come into play: the move below says why) */ }
      if (card) ({ col, row } = snapToStack(planeList(), card, { col, row }, PLANE_SNAP));
    }
    const rel = homeCell({ col, row }, home); // (a home along the top is turned half a turn inside: shared/plane.mjs)
    if (!group) planeSpot = { col, row }; // (set AFTER the card is in play: set before, the redraw it causes found the card still in the hand and cleared it as a card that had left the battlefield, so the card landed in your own area: List 9, 2026-12-05)
    col = rel.col; row = rel.row;
  }
  try {
    const host = attaching.take();
    if (host && host !== uid && !group && !whole) {
      const placed = from === 'battlefield' ? game : moveCard(game, uid, 'battlefield', { cell: { col, row } });
      const after = attachCard(placed, uid, host, attachable, { side: attachSide() });
      apply(() => after, `Attached ${found.card.n} to ${after.zones.battlefield.find((c) => c.uid === host)?.n ?? 'a card'}.`);
      return;
    }
    if (group && from === 'hand') { // the cards picked in the hand: the one dragged is put where it was let go, the others each two columns and a row further up and to the left (as on the solo table)
      const ordered = game.zones.hand.filter((card) => group.includes(card.uid)).map((card) => card.uid);
      multi.clear(); selected = null;
      const behind = ordered.filter((each) => each !== uid);
      apply(() => moveCard(behind.reduce((next, each, k) => moveCard(next, each, 'battlefield', { cell: { col: Math.max(0, col - 2 * (behind.length - k)), row: Math.max(0, row - (behind.length - k)) } }), game), uid, 'battlefield', { cell: { col, row } }), `Played ${ordered.length} cards.`);
      return;
    }
    if (group && from === 'battlefield') { // the cards picked with a rectangle, moved together: each keeps its place relative to the others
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
    if (from !== 'battlefield') {
      apply(() => moveCard(game, uid, 'battlefield', { cell: { col, row } }), from === 'hand' ? `Played ${found.card.n}.` : `Moved ${from === 'library' ? 'the top card of your library' : found.card.n} to the battlefield.`);
      if (planeSpot && game?.zones.battlefield.some((card) => card.uid === uid)) movePlane(mySeatNow(), uid, planeSpot);
      return;
    }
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
// Auto-arrange has no button (Kevin, 2026-11-20, as on the solo table since 2026-11-14); a key can still be given to it in Settings > Keybinds.
const arrangeNow = () => { if (!game) return; apply(() => arrangeBoard(game), 'Tidied the battlefield.'); };
// A card of yours dragged from the battlefield and let go over your hand goes back into the hand (a token that leaves the battlefield stops existing, like every other way of moving it).
function dropOnHand({ uid, from, x, picture, uids = null }) {
  if (!game || from === 'hand') return;
  const found = findCard(uid);
  if (!found || found.zone !== from) return;
  if (from === 'library') play('draw');
  const place = handView.holeFor(uid, x ?? 0, true); // the place that was open in the hand when it was let go
  handView.noteDrop(uid, picture); // the card starts from where its picture was let go and eases into its place
  const sorted = anySortOn(handSort.sorts());
  if (from === 'battlefield' && Array.isArray(uids) && uids.length > 1) { // a whole pile or a group of picked cards: every card of it goes into the hand, one place after another from the place that was open
    apply(() => {
      let next = game; let at = place; let count = 0;
      for (const each of uids) {
        if (!next.zones.battlefield.some((c) => c.uid === each)) continue;
        const moved = moveCard(next, each, 'hand');
        count += 1;
        next = moved.zones.hand.some((c) => c.uid === each) && !sorted ? reorderHand(moved, each, at++) : moved; // (a token that leaves the battlefield stops existing)
      }
      if (count === 0) throw new Error('Nothing to move.');
      return next;
    }, `Moved ${uids.length} cards back to your hand.`);
    multi.clear();
    return;
  }
  apply(() => { const moved = moveCard(game, uid, 'hand'); return moved.zones.hand.some((c) => c.uid === uid) && !sorted ? reorderHand(moved, uid, place) : moved; }, // (a token that leaves the battlefield stops existing: there is nothing to put in its place)
     from === 'battlefield' ? `Moved ${found.card.n} back to your hand.` : `Moved ${from === 'library' ? 'the top card of your library' : found.card.n} to your hand.`);
}
// Your piles and the command zone are places to take a card from (the top of the library, the graveyard or the exile, or a card of the command zone) and to drop one on (frontend/src/board-drag.js),
// as on the solo table. Only YOUR piles count: the other players' areas show piles too, and a card dropped there must not land in your own.
function zoneSource(target) {
  if (!game || !(target instanceof Element)) return null;
  const viewed = target.closest('#viewer .card'); // (Kevin, 2026-12-02) a card in the library, graveyard or exile window can be dragged onto the table; the window fades while it is carried
  if (viewed && !viewingOther) { const found = findCard(viewed.dataset.uid); return found && !['battlefield', 'hand'].includes(found.zone) ? { button: viewed, uid: found.card.uid, from: found.zone, outside: viewed.closest('.viewer-window') } : null; }
  const stack = target.closest('#piles-section .pile-stack');
  if (stack) {
    const zone = stack.dataset.zone;
    const top = ['library', 'graveyard', 'exile'].includes(zone) ? game.zones[zone][0] : null; // the top of the library is its first card; of the graveyard and the exile, the newest
    if (!top) return null;
    return { button: stack, uid: top.uid, from: zone, picture: zone === 'library' ? myBack('small') : null };
  }
  const slot = target.closest('#command .card');
  return slot ? { button: slot, uid: slot.dataset.uid, from: 'command' } : null;
}
function pileAt(x, y) {
  // (entry 444: hand cards up to 200%) a big hand reaches over the piles; its own cards do not hide a pile from a card carried over it, so the first thing under the point that is not part of the hand counts
  const element = document.elementsFromPoint(x, y).find((e) => !e.closest('#hand, .hand-lift-layer'));
  const stack = element?.closest?.('#piles-section .pile-stack');
  if (stack?.dataset.zone) return { zone: stack.dataset.zone, element: stack };
  const slot = element?.closest?.('#command .cmd-slot');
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
  if (found && from === 'command' && to === 'command') { flying?.remove(); render(); say(slot ? `Put ${found.card.n} in command slot ${slot}.` : ''); return; } // (moved from one slot to the other)
  if (!found || found.zone !== from || from === to || !ZONE_WORDS[to]) { flying?.remove(); return; }
  if (flying) { flyAway(flying, element ?? $(`pile-${to}`)); droppedOnPile = true; } // the picture carried flies into the pile (and no ghost for it)
  if (from === 'library' && to === 'hand') play('draw');
  const name = from === 'library' ? 'the top card of your library' : found.card.n;
  apply(() => moveCard(game, uid, to, to === 'command' ? {} : { position: 'top' }), `Moved ${name} to ${ZONE_WORDS[to]}.`);
}
// Your hand as a fan: the page draws the cards, the hand view places them and shows their mana costs; a card of the hand dragged within it opens a gap and is put there when let go.
// (in the Shared view the table reaches under the hand, so the hand rises wherever it is pointed at: raiseFloor null, Kevin 2026-11-28)
const handView = mountHand({ container: $('hand'), restHidden: restHiddenIn($('hand')), wide: () => document.body.dataset.view === 'grid' && document.body.dataset.seats === '4', raiseFloor: () => ($('hand-section').classList.contains('docked') || sharedOn ? null : $('battlefield').getBoundingClientRect().bottom), costOf: (uid) => { const card = game?.zones.hand.find((c) => c.uid === uid); const known = card ? lookup?.(card) : null; return known?.m ?? ''; } });
function reorderInHand({ uid, x, picture }) {
  if (!game || !game.zones.hand.some((c) => c.uid === uid)) return;
  const to = handView.holeFor(uid, x); // the place it was last shown over
  if (anySortOn(handSort.sorts())) { handView.noteDrop(uid, picture); pins.set(uid, to); render(); say('That card stays there until you change the sorts.'); return; } // (in a sorted hand a card moved by hand is pinned there)
  handView.noteDrop(uid, picture); // the card starts from where its picture was let go and eases into its place
  const next = reorderHand(game, uid, to);
  if (next === game) { handView.arrange(); return; }
  apply(() => next, '');
}
// The sort buttons are in the bar under the hand, the orders of types, colors and lands in Settings > Hand sorting (src/hand-sort-ui.js), as on the solo table.
// "Sort" (the Auto button off): the hand is put in the order the buttons say, once.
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
const handSort = createHandSort({ onSortNow: sortNow, onChange: () => { if (!anySortOn(handSort.sorts())) keepShownOrder(); pins.clear(); if (game) { render(); if (anySortOn(handSort.sorts())) hopHand(); } } });
handSort.mountButtons(handView.bar);
handSort.mountOrders($('hand-order-settings'));
// The menu of the hand: an arrow next to the hand count, or a right-click on the bar under the hand. Mulligan, Shuffle hand into library, Move all to, Discard X at random, Discard hand (shared/hand-menu.mjs).
function openHandMenu(where) {
  if (!game) return;
  const caret = $('hand-caret');
  caret?.setAttribute('aria-expanded', 'true');
  openCardMenu({ title: 'Your hand', items: handMenuItems(game.zones.hand.length), x: where.x, y: where.y, returnFocus: where.element, toggleOn: caret, avoid: where.avoid ?? null, onPick: pickFromHandMenu, onClose: () => caret?.setAttribute('aria-expanded', 'false') });
}
function pickFromHandMenu(id, amount) {
  if (!game) return;
  handView.clearLift();
  if (id === 'mulligan') { doMulligan(); return; }
  if (id === 'viewhand') { openPile('hand'); return; } // (Kevin, 2026-11-28)
  const group = moveAllGroupId(id); // "Move all to": the whole hand, like the menu of picked cards (the library lines ask for the order first)
  if (group) { pickFromGroupMenu(group, game.zones.hand.map((card) => card.uid)); return; }
  const action = handAction(id, amount);
  if (!action) return;
  if (id === 'shuffleinto') play('shuffle');
  apply(() => action.run(game), action.message, { note: id === 'shuffleinto' ? 'shuffle' : null });
}
{
  const handCaret = make('button', 'pile-caret hand-caret');
  handCaret.type = 'button';
  handCaret.id = 'hand-caret';
  handCaret.setAttribute('aria-haspopup', 'menu');
  handCaret.setAttribute('aria-expanded', 'false');
  handCaret.setAttribute('aria-label', 'Hand options');
  handCaret.title = 'Hand options';
  handCaret.innerHTML = '<svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true"><path d="M1 3l4 4 4-4z"/></svg>';
  handCaret.addEventListener('click', () => { if (handCaret.getAttribute('aria-expanded') === 'true') { closeCardMenu(); return; } const box = handCaret.getBoundingClientRect(); openHandMenu({ x: box.left, y: box.bottom + 4, element: handCaret, avoid: box }); });
  handView.bar.querySelector('.hand-count').after(handCaret);
  handView.bar.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    const fromKeyboard = event.clientX === 0 && event.clientY === 0;
    const box = event.currentTarget.getBoundingClientRect();
    openHandMenu({ x: fromKeyboard ? box.left + box.width / 2 : event.clientX, y: fromKeyboard ? box.top : event.clientY, element: handCaret });
  });
}
$('save-chip')?.before($('plane-controls')); // in the header's row, left of Saved, so it covers nothing (Kevin, 2026-12-02)
planeCamera = mountPlaneCamera({ viewport: $('my-board'), plane: $('battlefield'), controls: $('plane-controls'), key: () => `overloaded.camera.${tableCode}`, mine: () => mineBox(), baseTurn: () => facingOf(mySeatNow(), seatList()) }); // (the table seen from your seat: 2026-11-26 feedback)
const planeFlatten = (x, y) => (sharedOn && planeCamera ? planeCamera.flatten(x, y) : { x, y });
const planeFlatRect = () => (sharedOn && planeCamera ? planeCamera.flatRect() : null);
document.addEventListener('pointerdown', (event) => { // (before the drags: a card another player is carrying cannot be picked up)
  if (!sharedOn) return;
  const button = event.target.closest?.('#battlefield .card.carried-remote');
  if (!button) return;
  const carrier = carriedBy(button);
  if (!carrier) return;
  event.preventDefault(); event.stopImmediatePropagation();
  say(`${members[carrier]?.name ?? 'Someone'} is moving that card.`);
}, true);
// Another player's card let go over one of THEIR piles is sent to them (log entry 426); over anything else under the piles it goes back, as before.
// ---- Target arrows (List 9, log entry 428; shared/target-arrows.mjs, src/target-arrows.js). Mine are in public/{me}/ar, written straight away (not a move of the game: no Undo);
// everyone's are drawn from what is stored. The next turn clears mine, and so does Clear my arrows (a right click on my life pill's Players row, an arrow, or the battlefield).
const centerOf = (element) => { const r = element?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: innerWidth / 2, y: innerHeight / 2 }; };
const myArrows = () => readArrows(publicAll[myUid]?.ar);
function allArrows() {
  const list = [];
  for (const uid of Object.keys(members)) if (publicAll[uid]?.match === meta?.match) for (const arrow of readArrows(publicAll[uid]?.ar)) list.push({ owner: uid, ...arrow });
  return list;
}
function playerElement(owner) {
  const candidates = [document.querySelector(`#battlefield .plane-pill[data-owner="${owner}"]`), owner === myUid ? $('life-area') : document.querySelector(`.opponent[data-uid="${owner}"] .opp-life-box`), document.querySelector(`#players-panel .pp-row[data-uid="${owner}"]`)];
  // (2026-12-08) a seat's nameplate strip is kept only for screen readers, 1 pixel and clipped, in every view but the Shared one (game-shell.css, Kevin 2026-11-26), and its
  // life box still has a size: it is out of sight, so the Players row stands for the player there. Arrows, chat bubbles and combat lanes pointed under the side rail before.
  const outOfSight = (element) => (element.closest('.seat-head')?.getBoundingClientRect().width ?? 2) <= 1;
  return candidates.find((element) => element?.isConnected && element.getClientRects().length && element.getBoundingClientRect().width > 0 && !outOfSight(element)) ?? null;
}
function arrowTargetAt(element) {
  const card = element.closest?.('.card[data-uid]');
  if (card) { const owner = ownerOf(card); return cardElement(owner, card.dataset.uid) === card ? { target: { owner, card: card.dataset.uid }, element: card } : null; }
  const pill = element.closest?.('.plane-pill[data-owner]');
  if (pill) return { target: { owner: pill.dataset.owner }, element: pill };
  const row = element.closest?.('#players-panel .pp-row[data-uid]');
  if (row) return { target: { owner: row.dataset.uid }, element: row };
  const life = element.closest?.('#life-area, .opponent .opp-life-box');
  if (life) { const owner = life.id === 'life-area' ? myUid : life.closest('.opponent')?.dataset.uid; return owner ? { target: { owner }, element: life } : null; }
  return null;
}
const arrowWords = (t) => { const target = readTarget(t); if (!target) return 'it'; const name = members[target.owner]?.name ?? 'a player'; if (!target.card) return target.owner === myUid ? 'you' : name; const view = target.owner === myUid ? game : opponents.get(target.owner)?.view; const card = view?.zones.battlefield.find((each) => each.uid === target.card); return card ? (target.owner === myUid ? card.n : `${name}'s ${card.n}`) : 'a card'; };
function writeArrows(writes, message) {
  if (!tableCode || !myUid) return;
  saveGame(tableCode, writes).then(() => { if (message) say(message); }).catch((error) => say(`Not changed (${friendlyMessage(error)}).`, true));
}
function clearMyArrows() { if (myArrows().length) writeArrows({ [`public/${myUid}/ar`]: null }, 'Cleared your arrows.'); }
const targetArrows = mountTargetArrows({
  arrows: allArrows,
  cardEl: (owner, uid) => cardElement(owner, uid),
  playerEl: playerElement,
  colorOf: (owner) => playerColor(owner) || 'var(--accent)',
  targetAt: arrowTargetAt,
  me: () => myUid,
  tidy: true, // (Kevin 2026-12-17, from the tutorial: the line leaves the card's edge, bows at most 48 px, ends beside a player's pill, and that player lights up)
  onAim: ({ from, kind, target }) => {
    if (kind === 'x') { const cards = attackAiming.length ? attackAiming : [from]; attackAiming = []; attackWith(cards, target); return; } // (an attack on a planeswalker or battle, combat lanes)
    const added = addArrow(myArrows(), { from, target, kind, me: myUid });
    if (added.error) { say(added.error, true); return; }
    const card = game?.zones.battlefield.find((each) => each.uid === from);
    writeArrows({ [`public/${myUid}/ar/${added.slot}`]: added.value }, `${card?.n ?? 'Your card'} ${kind === 'b' ? 'blocks' : 'targets'} ${arrowWords(added.value.t)}.`);
  },
  onMenu: (slot, event) => openCardMenu({ title: 'Arrow', items: [{ id: 'remove', label: 'Remove' }, { id: 'clear', label: 'Clear my arrows' }], x: event.clientX, y: event.clientY, onPick: (id) => (id === 'clear' ? clearMyArrows() : writeArrows({ [`public/${myUid}/ar/${slot}`]: null }, 'Arrow removed.')) }),
});
let arrowTurnSeen = null;
function syncArrows() {
  targetArrows.sync();
  if (!game || !myUid || meta?.status !== 'playing') return;
  const mine = myArrows();
  // the next turn clears my arrows (log entry 428: "next turn clears them")
  const turn = currentTurnInfo().turn;
  if (arrowTurnSeen !== null && turn !== arrowTurnSeen && mine.length) { arrowTurnSeen = turn; writeArrows({ [`public/${myUid}/ar`]: null }, ''); return; }
  arrowTurnSeen = turn;
  // an arrow from a card that left my battlefield goes too
  const gone = mine.filter((arrow) => !game.zones.battlefield.some((card) => card.uid === arrow.f)).map((arrow) => arrow.slot);
  if (gone.length) writeArrows(Object.fromEntries(gone.map((slot) => [`public/${myUid}/ar/${slot}`, null])), '');
}
// ---- Combat lanes (Kevin, 2026-12-08: "Do combat lanes, curious how that would look."; shared/combat.mjs, src/combat-lanes.js). My attackers are public/{me}/atk = { n: turn, a: { cN: target } }
// (rules batch 5), written straight away like the arrows (not a move of the game: no Undo). They count only in their turn; the next turn deletes mine, and so does End combat.
// Pick cards and press A (or Attack in a card's menu): with one opponent they attack that player, with more a menu asks which, or "A planeswalker or battle..." points at one.
const matchBranches = () => Object.fromEntries(Object.keys(members).filter((uid) => publicAll[uid]?.match === meta?.match).map((uid) => [uid, publicAll[uid]]));
const myAttacks = () => readAttacks(publicAll[myUid]?.atk, currentTurnInfo().turn);
const defendersOf = () => playersInGame().filter((uid) => uid !== myUid).map((uid) => ({ uid, name: members[uid]?.name ?? 'A player' }));
const lanesNow = () => (meta?.status === 'playing' ? combatLanes(matchBranches(), currentTurnInfo().turn, playersInGame()) : []);
function powerOfCard(owner, uid) {
  const card = owner === myUid ? game?.zones.battlefield.find((each) => each.uid === uid) : opponents.get(owner)?.view?.zones?.battlefield?.find((each) => each.uid === uid);
  return card ? statsOf(card, printedOf(card, lookup))?.power ?? null : null;
}
// the Block arrows aimed at an attacking card: their cards are blockers
function blocksNow() {
  const attacking = new Set(lanesNow().flatMap((lane) => lane.cards.map((card) => `${lane.owner}:${card}`)));
  return attacking.size ? allArrows().filter((arrow) => arrow.k === 'b' && attacking.has(arrow.t)).map((arrow) => ({ owner: arrow.owner, f: arrow.f, t: arrow.t })) : [];
}
const combat = mountCombatLanes({ lanes: lanesNow, cardEl: cardElement, playerEl: playerElement, colorOf: (owner) => playerColor(owner) || 'var(--accent)', powerOf: powerOfCard, blocks: blocksNow });
let attackAiming = []; // the cards waiting for a planeswalker or battle to be clicked
let combatTidying = false;
const tappedByAttack = new Set(); // the cards an attack of mine tapped this turn: taking the attack back untaps only these (log entry 484)
let combatTurnSeen = null;
function writeAttacks(value, message) {
  if (!tableCode || !myUid) return Promise.resolve();
  return saveGame(tableCode, { [`public/${myUid}/atk`]: value }).then(() => { if (message) say(message); })
    .catch((error) => say(isPermissionDenied(error) ? 'Not sent: the database rules need updating.' : `Not sent (${friendlyMessage(error)}).`, true));
}
// The cards attack the target ({ owner, card? }); when each of them already attacks it, they stop (pressing it again takes it back).
function attackWith(cards, target) {
  if (!game || !myUid || meta?.status !== 'playing' || !target) return;
  if (target.owner === myUid) { say('Attack another player or their permanent.', true); return; }
  if (!playersInGame().includes(target.owner)) { say('That player is out of the game.', true); return; }
  const onField = cards.filter((uid) => game.zones.battlefield.some((card) => card.uid === uid));
  if (!onField.length) { say('Pick cards on your battlefield first.'); return; }
  const turn = currentTurnInfo().turn;
  const { attacks, stopped } = declareAttack(myAttacks(), onField, target);
  const what = onField.length === 1 ? (findCard(onField[0])?.card.n ?? 'Your card') : `${onField.length} cards`;
  // (a reminder, never a block: casual play, like the SICK badge it reads; 2026-12-08)
  const sick = stopped ? 0 : onField.filter((uid) => findCard(uid)?.card.sick === true).length;
  const sickWords = sick === 0 ? '' : onField.length === 1 ? ' It is summoning sick.' : ` ${sick} are summoning sick.`;
  // attacking taps the attackers, except with vigilance; taking the attack back untaps those it tapped (a setting, on by default; Undo untaps too). Log entry 484.
  const attackers = onField.map((uid) => findCard(uid)?.card).filter(Boolean);
  const found = stopped || !attackTapsOn() ? null : attackTaps(attackers, turn);
  const taps = found && { ...found, already: found.already.filter((uid) => !tappedByAttack.has(uid)) }; // (a card moved to another target was tapped by this attack: no reminder)
  const untaps = stopped ? untapOnStop(attackers, tappedByAttack) : [];
  const turning = taps?.tap.length ? taps.tap : untaps;
  if (turning.length) {
    const want = !stopped;
    if (want) tapMana?.ignore(turning); // (log entry 505: an attack's taps add no mana)
    apply(() => { const next = onPlane((start) => turning.reduce((game_, uid) => setTapped(game_, uid, want), start)); play('tap'); return next; }, '');
    for (const uid of turning) { if (want) tappedByAttack.add(uid); else tappedByAttack.delete(uid); }
  }
  const turnWords = stopped ? (untaps.length ? (onField.length === 1 ? ' Untapped.' : ` ${untaps.length} untapped.`) : '') : taps ? tapWords(taps, onField.length === 1) : '';
  writeAttacks(packAttacks(attacks, turn), stopped ? `${what} stopped attacking.${turnWords}` : `${what} ${onField.length === 1 ? 'attacks' : 'attack'} ${arrowWords(targetKey(target))}.${turnWords}${sickWords}`);
}
function stopAttacking(cards) {
  const now = myAttacks();
  const next = new Map(now);
  for (const uid of cards) next.delete(uid);
  if (next.size === now.size) return;
  const back = untapOnStop(cards.map((uid) => findCard(uid)?.card).filter(Boolean), tappedByAttack);
  if (back.length) { apply(() => onPlane((start) => back.reduce((game_, uid) => setTapped(game_, uid, false), start)), ''); for (const uid of back) tappedByAttack.delete(uid); }
  writeAttacks(packAttacks(next, currentTurnInfo().turn), cards.length === 1 ? `${findCard(cards[0])?.card.n ?? 'Your card'} stopped attacking.` : 'Those cards stopped attacking.');
}
function endCombat() { if (myAttacks().size) writeAttacks(null, 'Combat ended.'); }
// The cards a key or a menu attacks with: the picked cards of my battlefield, else the card under the pointer, else the selected one.
function attackersNow() {
  if (!game) return [];
  const onField = (uid) => game.zones.battlefield.some((card) => card.uid === uid);
  const picked = [...multi].filter(onField);
  if (picked.length) return picked;
  const under = cardUnderPointer();
  if (under && onField(under.dataset.uid) && ownerOf(under) === myUid) return [under.dataset.uid];
  return selected && onField(selected) ? [selected] : [];
}
// Which player: one opponent is attacked straight away (by the key); otherwise a menu at the point lists them, with "A planeswalker or battle...".
function chooseDefender(cards, point, { direct = true } = {}) {
  const defenders = defendersOf();
  if (!defenders.length) { say('Nobody to attack.'); return; }
  if (direct && defenders.length === 1) { attackWith(cards, { owner: defenders[0].uid }); return; }
  const at = point ?? centerOf(cardElement(myUid, cards[0]));
  openCardMenu({ title: 'Attack', items: [...defenders.map(({ uid, name }) => ({ id: `attack:${uid}`, label: name })), { id: 'attack:pw', label: 'A planeswalker or battle...' }], x: at.x, y: at.y, onPick: (id) => pickAttack(cards, id, at) });
}
function pickAttack(cards, id, at) {
  if (id === 'attack:pw') { attackAiming = cards; targetArrows.start(cards[0], 'x', at.x, at.y); say('Click a planeswalker or battle. Esc cancels.'); return; }
  attackWith(cards, { owner: id.slice('attack:'.length) });
}
// Drawn again with every stored change; my own entry is tidied: the next turn deletes it, and cards that left my battlefield stop attacking.
let combatSoundSeen = null; // { match, turn, attacks, blocks } as last drawn, for the attack and block sounds (the first look is only remembered)
function syncCombat() {
  combat.sync();
  { const lanes = lanesNow(); const now = { match: meta?.match ?? null, turn: game ? currentTurnInfo().turn : null, attacks: lanes.reduce((sum, lane) => sum + lane.cards.length, 0), blocks: blocksNow().length };
    if (combatSoundSeen && combatSoundSeen.match === now.match && combatSoundSeen.turn === now.turn) moveSounds(combatSounds(combatSoundSeen, now)); // (anyone's attack or block)
    combatSoundSeen = now; }
  if (!game || !myUid || meta?.status !== 'playing' || combatTidying) return;
  const raw = publicAll[myUid]?.atk;
  const turn = currentTurnInfo().turn;
  const turnChanged = combatTurnSeen !== null && turn !== combatTurnSeen;
  combatTurnSeen = turn;
  if (turnChanged) tappedByAttack.clear();
  if (!raw) return;
  let value;
  if (raw.n !== turn) { if (!turnChanged) return; value = null; } // (an entry of another turn is only deleted when this page sees the turn pass, as the arrows: a page that has just opened may not know the turn yet)
  else { const now = readAttacks(raw, turn); const kept = stillAttacking(now, new Set(game.zones.battlefield.map((card) => card.uid))); if (kept === now) return; value = packAttacks(kept, turn); }
  combatTidying = true;
  writeAttacks(value, '').finally(() => { combatTidying = false; });
}
function sendToOwner({ owner, uid, x, y } = {}) {
  const pile = Number.isFinite(x) ? document.elementsFromPoint(x, y).map((element) => element.closest?.('.opp-pile')).find(Boolean) : null;
  if (!pile || !owner || pile.dataset.owner !== owner || !['graveyard', 'exile', 'library'].includes(pile.dataset.zone)) { say('Only its owner can put it in a pile.'); return; }
  const name = members[owner]?.name ?? 'their';
  const group = theirPicked.has(pickKey(owner, uid)) ? theirPickedCards().filter((each) => each.owner === owner).map((each) => each.uid) : [uid]; // (picked: all of that player's picked cards, log entry 430)
  act(async () => { for (const each of group) await sendMove(tableCode, owner, each, pile.dataset.zone); say(group.length > 1 ? `Sent ${group.length} cards to ${name}'s ${pile.dataset.zone}.` : `Sent to ${name}'s ${pile.dataset.zone}.`); });
}
// Another player's card let go on the plane: it moves there. One of their picked cards (log entry 430): all the picked cards move by as many cells, each kept on the table and out
// from under the pile columns (one that would land there stays where it is).
function moveTheirs({ owner, uid, cell, from }) {
  const member = members[owner];
  if (!member) return;
  if (!theirPicked.has(pickKey(owner, uid)) || theirPicked.size < 2 || !from) { movePlane(String(member.seat), uid, cell); say(`Moved ${member.name}'s card.`); return; }
  const dc = cell.col - from.col;
  const dr = cell.row - from.row;
  let moved = 0;
  for (const each of theirPickedCards()) {
    const seat = members[each.owner]?.seat;
    const button = theirButton(each.owner, each.uid);
    if (seat === undefined || !button) continue;
    const at = each.owner === owner && each.uid === uid ? cell : {
      col: Math.min(Math.max((Number(button.style.gridColumnStart) - 1 || 0) + dc, 0), PLANE_COLS - CARD_COLS),
      row: Math.min(Math.max((Number(button.style.gridRowStart) - 1 || 0) + dr, 0), PLANE_ROWS - CARD_ROWS),
    };
    if (underPiles(at, seatList())) continue;
    movePlane(String(seat), each.uid, at, { draw: false });
    moved++;
  }
  if (game) render();
  say(`Moved ${moved} of their cards.`);
}
mountPlaneDrag({ plane: () => $('battlefield'), isActive: () => sharedOn && Boolean(game), flatten: planeFlatten, flatRect: planeFlatRect, followersOf: (button) => { const owner = button.closest('.plane-layer')?.dataset.owner; return owner && theirPicked.has(pickKey(owner, button.dataset.uid)) && theirPicked.size > 1 ? theirPickedCards().map((each) => theirButton(each.owner, each.uid)) : []; }, canDrop: (cell) => !underPiles(cell, seatList()), onRefused: (drop) => sendToOwner(drop), onCarry: (info) => { if (!info) { sendCarry(null, null, null); return; } const member = members[info.owner]; if (member) sendCarry(member.seat, info.uid, info.cell); }, onMove: (drop) => moveTheirs(drop) });
mountViewerReorder({ root: $('viewer'), isEnabled: () => Boolean(game) && !viewingOther, onMove: (uid, target, after) => { // (Kevin, 2026-12-02) a card dragged within a pile window changes its place in the pile
  const found = findCard(uid); const other = findCard(target);
  if (!found || !other || found.zone !== other.zone || found.zone === 'hand') return;
  const list = game.zones[found.zone]; const from = list.findIndex((card) => card.uid === uid); let to = list.findIndex((card) => card.uid === target) + (after ? 1 : 0); if (from < to) to--;
  apply(() => reorderZone(game, uid, to), `Moved ${found.card.n} in ${ZONE_WORDS[found.zone] ?? found.zone}.`);
} });
mountBoardDrag({ board: () => $('battlefield'), snapOn: snapToCards, followersOf: (uid) => (game ? attachmentsOf((sharedOn ? planeList() : game.zones.battlefield), uid, attachable, sharedOn ? PLANE_MAX : undefined).map((card) => card.uid) : []), flatten: planeFlatten, flatRect: () => planeFlatRect(), onCarry: (info) => { if (!info) sendCarry(null, null, null); else sendCarry(mySeatNow(), info.uid, info.cell); }, onDrop: dropOnBoard, groupOf: (uid) => (multi.size > 1 && multi.has(uid) ? [...multi] : null), hand: () => $('hand-section'), onDropHand: dropOnHand, onHandOver: (over) => handView.carry(over), onReorderHand: reorderInHand, handZone: () => handView.zone(), handHit: (x, y) => handView.over(x, y), zoneSource, pileAt, onDropPile: dropOnPile, isEnabled: () => Boolean(game), boardFirst: true });

// (Mulligan is in the hand's menu, the arrow next to the hand count: the bar has Draw, Untap all and Next turn only, Kevin 2026-11-20)
// The action bar floats like the solo table's (src/floating-bar.js); it starts as a row in the bottom left corner, in the strip under the battlefield left of the hand (docked to a side it is a column of icons).
floatingBars.push(mountFloatingBar({ bar: document.querySelector('.actions-panel'), grip: $('bar-grip'), store, key: 'overloaded.seatsConsole', defaultPlace: { dock: 'bottom', fx: 0, fy: 1 }, byBody: true, room: columnRoom, docking: toolDocks.dockingFor('bar') }));
const manaBox = mountManaPool({ // (the mana pool, 2026-12-03 feedback: src/mana-pool.js)
  parent: document.querySelector('main.table'), store, room: columnRoom });
floatingBars.push(manaBox.bar);
tapMana = mountTapMana({ pool: manaBox, info: (card) => lookup?.(card) ?? null, cardOf: (uid) => document.querySelector(`#battlefield > .card[data-uid="${uid}"]`), say: (words) => say(words), onSacrifice: (uid) => { const card = game?.zones.battlefield.find((each) => each.uid === uid); if (!card) return; const kept = undoState; if (apply(() => moveCard(game, uid, 'graveyard'), `Sacrificed ${card.n ?? 'it'}.`)) undoState = kept; } }); // (log entry 505: rocks, creatures and Treasure too; a Treasure's sacrifice joins its tap's Undo, so one Undo takes back both)
castGlow = mountCastGlow({ read: () => ({ game, fields: battlefieldsNow(), me: myUid }), info: (card) => lookup?.(card) ?? null, rules: rulesLoader, pool: manaBox }); // (log entry 508)
// the life total is the number itself: click, right-click, Shift for 5, hold to set (src/life-control.js)
mountLifeControl({ button: $('life'), say, onDelta: (delta) => { if (game) apply(() => adjustLife(game, delta), ''); }, onSet: (value) => { if (game) apply(() => adjustLife(game, value - game.life), `Life is ${value}.`); } });
// (Kevin's friends, 2026-11-26: a mouse click on your library does not open it at a live table, where looking through it by accident is not fair; its menu's Search,
// the View library key and the keyboard still do. A mouse click has a click count in event.detail; a key's or a script's click has 0.)
for (const zone of ['library', 'graveyard', 'exile', 'sideboard']) $(`pile-${zone}`).addEventListener('click', (event) => { if (!game) return; if (zone === 'library' && event.detail > 0 && viewing !== 'library') return; if (viewing === zone && !viewTop) viewer.close(); else openPile(zone); });
$('retry').addEventListener('click', () => { if (meta?.status === 'playing' && !begun) beginGame(); });
document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && (selected || multi.size > 0 || theirPicked.size > 0) && game) { selected = null; multi.clear(); theirPicked.clear(); render(); } });

start();
