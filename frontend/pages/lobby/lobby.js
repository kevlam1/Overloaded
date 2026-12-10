// The lobby page. It has two screens, chosen by the address: the start page (/) where you make a table or type a code to join one,
// and a table's own screen (/lobby/CODE) with only that table: joining it (one button, or no click at all when this browser has a
// saved name), the seats, your deck, Ready and Start. All database calls live in ../../src/db.js.
import '../../src/tooltip.js'; // (styled hover tips in place of the browser's own)
import { isMacPlatform, copyKeys } from '../../../shared/platform-keys.mjs';
import '../../src/look-settings.js'; // (the theme chosen in Settings)
import { askConfirm } from '../../src/confirm-box.js';
import { readFirst } from '../../../shared/first-player.mjs';
import { readMulligan } from '../../../shared/mulligan-kinds.mjs';
import { botClient, createTable, joinTable, rejoinTable, findMyTable, watchMembers, heartbeat, watchActivity, watchMeta, setFirst, moveSeat, placePlayer, removePlayer, askReady, watchAsked, wasRemoved, watchServerOffset, startPresence, watchPresence, watchConnection, takeOverHost, setDeck, setName, setColor, setLook, setFormat, setView, setMulligan, setBracketLimit, closeIfExpired, setReady, clearReady, startMatch, leaveTable, freeEmptySeats } from '../../src/db.js';
import { pictureFromFile, myLook, keepMyLook, cssPicture, acceptPicture } from '../../src/look-pictures.js';
import { PLAYER_COLORS, tableColors, takenColors, colorValue } from '../../../shared/player-colors.mjs';
import { presenceStatus, presenceText, ownConnectionText, hostIsGone } from '../../../shared/presence.mjs';
import { startKeepAlive } from '../../src/keep-alive.js';
import { drawDeckTiles } from '../../src/deck-tiles.js';
import { readSavedDeck, mainDeckCount } from '../../../shared/deck-preview.mjs';
import { drawPrecons as drawPreconTiles } from '../../src/precon-tiles.js';
import { imageUrl } from '../../../shared/card-image.mjs';
import { loadCardList } from '../../src/card-list.js';
import { mountSiteHeader } from '../../src/site-header.js';
import { showClosedTable } from '../../src/closed-table.js';
import { setMyColor } from '../../src/accent.js';
import { RECAP_KEY, readRecap, recapView } from '../../../shared/match-recap.mjs';
import { showRecap } from '../../src/recap.js';
import { play } from '../../src/sound.js';
import { joinSoundDue } from '../../../shared/sound-settings.mjs';
import { makeSafeStore } from '../../src/safe-store.js';
import { normalizeCode, isValidCode } from '../../../shared/table-code.mjs';
import { cleanPlayerName } from '../../../shared/player-name.mjs';
import { friendlyMessage } from '../../../shared/friendly-error.mjs';
import { codeFromPath, linkForCode, tablePathForCode } from '../../../shared/lobby-link.mjs';
import { readFormat, formatTitle, FORMATS } from '../../../shared/formats.mjs';
import { LIBRARY_KEY, LEGACY_KEY, readLibrary, decksOfFormat, removeDeck, serializeLibrary, selectedEntry } from '../../../shared/deck-library.mjs';
import { deckFieldsOf, deckChoiceLabel, isReady, seatDeckText, seatBracket, seatCommander, seatArtId, bracketLimitOf, overBracketLimit } from '../../../shared/lobby-deck.mjs';

const $ = (id) => document.getElementById(id);
const nameInput = $('name');
const seatsSelect = $('seats');
const formatSelect = $('format');
const codeInput = $('join-code');
const createButton = $('create');
const joinButton = $('join');
const statusLine = $('status');

// Remembered in this browser only (never sent anywhere): your name and the last table, so a refresh puts you back.
const NAME_KEY = 'overloaded.name';
const TABLE_KEY = 'overloaded.lastTable';
const LAST_TABLE_KEY = 'overloaded.lastTableInfo'; // { code, seats, format, host }: what your last table was, so the Lobby link can make you a new one when it has closed
const TABLE_DECK_KEY = 'overloaded.tableDeck'; // { code, id }: the saved deck you brought to that table, so a refresh can send it again
// Storage can be unavailable (some privacy settings make it throw); the page must work without it, see src/safe-store.js.
const store = makeSafeStore();
// (Dec 9 pick 4, log entry 504) the home page names the deck Play solo will deal, under the button, or says to pick one
function showSoloDeck() {
  const line = document.getElementById('solo-deck');
  if (!line) return;
  const deck = selectedEntry(readLibrary(store.get(LIBRARY_KEY), store.get(LEGACY_KEY)).library)?.deck ?? null;
  const count = deck ? mainDeckCount(deck) : 0;
  line.textContent = deck ? `${deck.name} · ${count} ${count === 1 ? 'card' : 'cards'}` : 'Pick a deck first.';
  line.classList.toggle('none', !deck);
  line.hidden = false;
}
showSoloDeck();

let stopWatching = null;
let stopAsked = null; // the watch of the host asking "Ready?"
let stopKeepAlive = null;
const bannerElement = $('banner');
const formatTime = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

// Keeps the table alive while someone is using it and warns before it closes: see frontend/src/keep-alive.js (it is
// separate so it can be tested with a fake clock). Only one table is kept alive at a time.
function keepAlive(code) {
  if (stopKeepAlive) stopKeepAlive();
  const alive = startKeepAlive({ code, document, api: { heartbeat, watchServerOffset, watchMeta, watchActivity }, bannerElement, formatTime, onClosed: (reason) => { closedReason = reason; showClosedTable({ reason }); } });
  stopKeepAlive = alive.stop;
  tableClosed = () => alive.state().closed;
}

// Cleans the typed name (throws a readable message if it is not a name), shows the cleaned version in the box so the
// person sees what the table will see (invisible characters removed), and remembers it in this browser only.
function rememberName() {
  const name = cleanPlayerName(nameInput.value);
  nameInput.value = name;
  store.set(NAME_KEY, name);
  return name;
}

function say(message, isError = false) {
  statusLine.textContent = message;
  statusLine.classList.toggle('error', isError);
}

function busy(isBusy) {
  createButton.disabled = isBusy;
  joinButton.disabled = isBusy;
  $('room-join-button').disabled = isBusy;
}

const START_TITLE = 'Welcome to Overloaded';
// Which screen shows: 'start' (make a table, join by code), 'room-wait' (a table's address while the page finds out whether you are at it or
// can join it by yourself: only a loading ring, Kevin 2026-12-03, so the name form no longer flashes before you are in), 'room-join' (a table's
// address, you are not at it yet and must type a name) or 'room' (you are at the table). The name box is shared: it is on the start screen and on the join screen, not once you are at the table.
function setScreen(screen) {
  document.body.dataset.screen = screen; // (the style sheet gives the start page its larger title)
  // the header marks the page you are on (Kevin, 2026-11-27: it stayed on Home in a lobby): Lobby on a table's screen, shown with its link, else Home
  const homeLink = document.querySelector('.site-nav a[href="/"]:not(#site-lobby)');
  const lobbyLink = document.getElementById('site-lobby');
  const inRoom = screen === 'room' || screen === 'room-join' || screen === 'room-wait';
  if (lobbyLink && inRoom) { lobbyLink.hidden = false; lobbyLink.href = location.pathname; lobbyLink.setAttribute('aria-current', 'page'); } else lobbyLink?.removeAttribute('aria-current');
  if (homeLink) { if (inRoom) homeLink.removeAttribute('aria-current'); else homeLink.setAttribute('aria-current', 'page'); }
  $('page-title').textContent = screen === 'start' ? START_TITLE : 'Lobby';
  $('intro').hidden = screen !== 'start';
  $('who').hidden = screen === 'room' || screen === 'room-wait';
  $('make-section').hidden = screen !== 'start';
  $('join-section').hidden = screen !== 'start';
  $('room-join').hidden = screen !== 'room-join';
  $('room-wait').hidden = screen !== 'room-wait';
  $('table').hidden = screen !== 'room';
  // The table's screen is wider (the seats, and the deck importer's columns need the room).
  for (const element of [document.querySelector('main'), document.querySelector('footer')]) element.classList.toggle('wide', screen === 'room');
}

// Who has the table open: see shared/presence.mjs. The list is drawn from three things that change on their own (the
// members, their presence notes, and the clock, because "Reconnecting..." turns into "Disconnected" with time), so
// each of them just updates its piece of state and asks for a redraw.
let stopPresence = null;
let stopPresenceWatch = null;
let stopConnectionWatch = null;
let stopOffsetWatch = null;
let stopHostWatch = null;
let redrawTimer = null;
let currentCode = null;
let myUid = null;
let currentHost = null;
let currentMembers = {};
let currentMeta = null;
let readyAfterPick = false; // Ready was pressed with no deck, which enlarged the deck list: the deck picked next (a tile, a precon or an import) makes you ready
let lookSentFor = null; // the table my remembered sleeve and playmat were sent to (once a table, like the default color)
let savingDefaultColor = null; // the table whose default color is being saved as your pick (once)
let chosenDeckId = null; // the saved deck (an id in this browser's library) you brought to this table, or null
let restoringDeck = null; // the promise of putting the remembered deck back (a database write), while it is still going
let restoredFor = null; // the table whose remembered deck has been looked at already
let showChosenTile = false; // the remembered deck was just put back: its tile is scrolled into view
let currentPresence = {};
let deckQuery = ''; // what is typed in the deck search box
let deckTab = 'mine'; // the deck tab shown: your decks or the preconstructed ones
let usingPrecon = null; // the precon open in the import window without being saved
let editingName = null; // null, or { draft } while your own name is being changed
let lastFormat; // the table's format the last time its meta was seen (undefined before the first look)
// The host's test bots (Kevin, 2026-11-13): seats held by a second sign-in of this browser so one person can try a full table. botSeats: the seats whose bot this page can act for; botStops: their presence.
const botSeats = new Set();
const botStops = new Map();
const botWorking = new Set();
const botName = (seat) => `Bot ${seat}`;
let serverOffset = null; // until the database's clock is known, no one is judged disconnected
const REDRAW_MS = 10000;

function botButton(action, seat, label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'secondary bot-button';
  button.dataset.bot = action;
  button.dataset.seat = seat;
  button.textContent = label;
  button.setAttribute('aria-label', `${label} for seat ${seat}`);
  button.disabled = botWorking.has(seat);
  return button;
}

// A bot seat that this page has not met yet (the page was refreshed): if the member is named for the seat and the account of this browser's bot for that seat is the same account, it is that bot again.
function adoptBots() {
  for (const [uid, member] of Object.entries(currentMembers)) {
    const seat = String(member.seat);
    if (botSeats.has(seat) || botWorking.has(seat) || member.name !== botName(seat) || uid === myUid) continue;
    botWorking.add(seat);
    botClient(seat).uid().then((botUid) => {
      if (botUid === uid && currentCode) { botSeats.add(seat); if (!botStops.has(seat)) botStops.set(seat, botClient(seat).startPresence(currentCode)); }
    }).catch(() => {}).finally(() => { botWorking.delete(seat); renderPlayers(); });
  }
}

// A new match needs everyone ready again, bots too: whenever a bot is not ready for the match the table is on, it readies up.
function readyBots() {
  if (currentMeta?.status !== 'lobby') return;
  for (const [uid, member] of Object.entries(currentMembers)) {
    const seat = String(member.seat);
    if (!botSeats.has(seat) || botWorking.has(seat) || member.ready === currentMeta.match) continue;
    botWorking.add(seat);
    botClient(seat).ready(currentCode).catch(() => {}).finally(() => { botWorking.delete(seat); });
  }
}

async function addBot(seat) {
  botWorking.add(seat);
  renderPlayers();
  try {
    const bot = botClient(seat);
    await bot.join(currentCode, botName(seat));
    botSeats.add(seat);
    botStops.set(seat, bot.startPresence(currentCode));
    await bot.ready(currentCode);
    say(`Bot ${seat} is at seat ${seat}, ready.`);
  } catch (error) {
    say(friendlyMessage(error), true);
  } finally {
    botWorking.delete(seat);
    renderPlayers();
  }
}

async function removeBot(seat) {
  botWorking.add(seat);
  renderPlayers();
  try {
    botStops.get(seat)?.();
    botStops.delete(seat);
    await botClient(seat).leave(currentCode);
    botSeats.delete(seat);
    say(`Bot ${seat} left seat ${seat}.`);
  } catch (error) {
    say(friendlyMessage(error), true);
  } finally {
    botWorking.delete(seat);
    renderPlayers();
  }
}

// The seat buttons (2026-11-26 feedback): the host's Ready? and Remove on another player's seat.
// Moving seats (reworked 2026-12-03, Kevin: "rework seat swapping ui in lobby"; it was a "Seat..." menu on the host's view of each seat and a Swap button on every empty seat):
// Move on a seat you may move (your own; the host: anyone's), then Here on the seat it should go to, or drag the seat card onto another seat. Anyone may take an empty seat;
// only the host may swap two players (the rules say so). Escape or Cancel stops.
let seatPick = null; // the uid whose seat is being moved, or null
const seatAction = (action, target, label, title) => { const button = piece('button', `secondary seat-action seat-${action}`, label); button.type = 'button'; button.dataset.seatAction = action; button.dataset.target = target; button.title = title; return button; };
const amHostInLobby = () => Boolean(myUid) && currentHost === myUid && currentMeta?.status === 'lobby';
const canMoveSeatOf = (uid) => currentMeta?.status === 'lobby' && myUid in currentMembers && uid in currentMembers && (uid === myUid || amHostInLobby());
const seatHolder = (seat) => Object.entries(currentMembers).find(([, member]) => String(member.seat) === String(seat))?.[0] ?? null;
const canMoveTo = (uid, seat) => canMoveSeatOf(uid) && String(currentMembers[uid].seat) !== String(seat) && (!seatHolder(seat) || amHostInLobby());
function moveSeatOf(uid, seat) {
  seatPick = null;
  if (!canMoveTo(uid, seat)) { renderPlayers(); return; }
  const other = seatHolder(seat);
  const name = currentMembers[uid]?.name ?? 'Player';
  renderPlayers();
  run(async () => {
    const result = uid === myUid && !amHostInLobby() ? await moveSeat(currentCode, seat) : await placePlayer(currentCode, uid, seat);
    say(result.swapped ? `Swapped ${name} and ${currentMembers[other]?.name ?? 'the other player'}.` : '');
  });
}
document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && seatPick) { seatPick = null; say(''); renderPlayers(); } });
$('players').addEventListener('click', (event) => {
  const button = event.target instanceof Element ? event.target.closest('button[data-seat-action]') : null;
  if (!button || button.disabled || !currentCode) return;
  const { seatAction: action, target } = button.dataset;
  const name = currentMembers[target]?.name ?? 'this player';
  if (action === 'pick') { seatPick = seatPick === target ? null : target; say(seatPick ? `Pick a seat for ${name}.` : ''); renderPlayers(); }
  else if (action === 'here' && seatPick) moveSeatOf(seatPick, target);
  else if (action === 'ask') run(async () => { await askReady(currentCode, target); say(`Asked ${name}.`); });
  else if (action === 'remove') run(async () => {
    if (!(await askConfirm({ title: `Kick ${name}?`, message: 'They cannot join this table again.', confirmLabel: 'Kick', returnFocus: button }))) return;
    await removePlayer(currentCode, target); say(`Kicked ${name}.`);
  });
});
// Dragging a seat card onto another seat does the same as Move then Here (mouse; Move is the keyboard and touch way).
let seatDrag = null;
let seatPressOn = null; // (a drag that starts in the name box selects text instead)
$('players').addEventListener('pointerdown', (event) => { seatPressOn = event.target; }, true);
const seatUnder = (event) => (event.target instanceof Element ? event.target.closest('#players > li.seat') : null);
$('players').addEventListener('dragstart', (event) => {
  const item = seatUnder(event);
  if (!item?.dataset.uid || !canMoveSeatOf(item.dataset.uid) || (seatPressOn instanceof Element && seatPressOn.closest('input, textarea, button'))) { event.preventDefault(); return; }
  seatDrag = item.dataset.uid;
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', item.dataset.seat);
  item.classList.add('dragging');
});
$('players').addEventListener('dragover', (event) => {
  const item = seatUnder(event);
  const ok = Boolean(seatDrag && item && canMoveTo(seatDrag, item.dataset.seat));
  for (const li of $('players').children) li.classList.toggle('drop-here', ok && li === item);
  if (ok) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; }
});
$('players').addEventListener('drop', (event) => {
  const item = seatUnder(event);
  if (!seatDrag || !item) return;
  event.preventDefault();
  const who = seatDrag; seatDrag = null;
  moveSeatOf(who, item.dataset.seat);
});
$('players').addEventListener('dragend', () => { seatDrag = null; for (const li of $('players').children) li.classList.remove('drop-here', 'dragging'); });
$('players').addEventListener('dragleave', (event) => { if (!(event.relatedTarget instanceof Node) || !$('players').contains(event.relatedTarget)) for (const li of $('players').children) li.classList.remove('drop-here'); });
$('players').addEventListener('click', (event) => {
  const button = event.target instanceof Element ? event.target.closest('button[data-bot]') : null;
  if (!button || button.disabled || !currentCode) return;
  if (button.dataset.bot === 'add') addBot(button.dataset.seat); else removeBot(button.dataset.seat);
});

const piece = (tag, className, text) => { const element = document.createElement(tag); element.className = className; element.textContent = text; return element; };

// The card list by name, for the commander art behind a seat and the colors on the deck cards. It is 1.4 MB, so it is fetched once, when the table first needs it.
let cardsByName = null;
let loadingCards = false;
function ensureCards() {
  if (cardsByName || loadingCards) return;
  loadingCards = true;
  loadCardList().then((cards) => { cardsByName = new Map(cards.map((card) => [card.n, card])); renderPlayers(); drawTiles(); }).catch(() => { loadingCards = false; /* seats stay without art; the next table or refresh tries again */ });
}
// The art of the first commander a player named: the whole text first (one name may hold an ampersand), then each name split at " & ". Only our own card list ever gives the picture id.
// Your OWN seat uses the printing your saved deck names for its commander (Kevin, 2026-11-26), from this browser's deck library; other players' seats use the printing
// their deck sent as members/{uid}/art (Kevin, 2026-12-04), else the commander's default art.
function myCommanderArt() {
  const entry = chosenDeckId ? decksHere().find((candidate) => candidate.id === chosenDeckId) : null;
  const commander = entry?.deck.cards.find((card) => card.section === 'commander');
  return commander?.p ? imageUrl(commander.p, 'art_crop') : null;
}
function seatArt(member, uid = null) {
  const text = seatCommander(member);
  if (text && uid !== null && uid === myUid) { const mine = myCommanderArt(); if (mine) return mine; }
  const chosen = seatArtId(member); // (the printing the player's deck names, Kevin 2026-12-04: other players saw the default art)
  if (chosen) return imageUrl(chosen, 'art_crop');
  if (!text || !cardsByName) return null;
  for (const name of [text, ...text.split(' & ')]) { const card = cardsByName.get(name); if (card) return imageUrl(card.i, 'art_crop'); }
  return null;
}

const PENCIL = 'M11.7 1.8a1.6 1.6 0 0 1 2.3 2.3l-8.4 8.4-3.3.9.9-3.3z';
function pencilIcon() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [name, value] of [['viewBox', '0 0 16 16'], ['width', '14'], ['height', '14'], ['fill', 'currentColor'], ['aria-hidden', 'true'], ['focusable', 'false']]) svg.setAttribute(name, value);
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', PENCIL);
  path.setAttribute('fill', 'currentColor');
  svg.append(path);
  return svg;
}

// Your own name, with a pencil beside it; while it is being changed the name is a small box with a tick and a cross (Enter saves, Escape cancels).
function nameNode(member, mine) {
  const wrap = piece('span', 'seat-namerow', '');
  if (mine && editingName) {
    const input = document.createElement('input');
    input.className = 'seat-name-input';
    input.type = 'text';
    input.maxLength = 30;
    input.value = editingName.draft;
    input.setAttribute('aria-label', 'Your name at the table');
    input.autocomplete = 'nickname';
    input.spellcheck = false;
    input.addEventListener('input', () => { editingName.draft = input.value; });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') { event.preventDefault(); saveName(); }
      else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); editingName = null; renderPlayers(); }
    });
    const save = piece('button', 'seat-save', 'Save');
    save.type = 'button';
    save.addEventListener('click', saveName);
    const cancel = piece('button', 'seat-cancel secondary', 'Cancel');
    cancel.type = 'button';
    cancel.addEventListener('click', () => { editingName = null; renderPlayers(); });
    wrap.append(input, save, cancel);
    return wrap;
  }
  wrap.append(piece('span', 'seat-name', String(member.name)));
  if (mine && currentMeta?.status === 'lobby') {
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'seat-edit';
    edit.title = 'Change your name';
    edit.setAttribute('aria-label', 'Change your name');
    edit.append(pencilIcon());
    edit.addEventListener('click', () => { editingName = { draft: String(member.name) }; renderPlayers(); document.querySelector('.seat-name-input')?.select(); });
    wrap.append(edit);
  }
  return wrap;
}

async function saveName() {
  if (!editingName) return;
  const draft = editingName.draft;
  await run(async () => {
    const { name } = await setName(currentCode, draft); // refused in words (an empty or too long name) before any request
    store.set(NAME_KEY, name);
    nameInput.value = name;
    editingName = null;
    say('');
    renderPlayers();
  });
}

// Your color (Kevin, 2026-11-25): ten swatches, the one you show pressed, the ones other players show disabled with their name.
function renderColors() {
  const box = $('color-swatches');
  if (!box) return;
  const shown = tableColors(currentMembers);
  const taken = takenColors(currentMembers, myUid);
  if (shown[myUid]) setMyColor(shown[myUid]); // (your color becomes the site's accent: src/accent.js)
  // A player who has not picked a color has a default, worked out from who sits where; it is saved as their pick the first time it is shown, so it cannot change under
  // them later when someone else picks or leaves (Kevin's friends, 2026-11-26: players were sometimes not the color they chose).
  if (myUid && currentCode && currentMembers[myUid] && !currentMembers[myUid].color && shown[myUid] && savingDefaultColor !== currentCode) {
    savingDefaultColor = currentCode;
    setColor(currentCode, shown[myUid]).catch(() => { savingDefaultColor = null; });
  }
  if (box.children.length !== PLAYER_COLORS.length) {
    box.replaceChildren(...PLAYER_COLORS.map((color) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'color-swatch';
      button.dataset.color = color.id;
      button.style.setProperty('--swatch', color.value);
      button.append(piece('span', 'color-name', color.name));
      button.addEventListener('click', () => run(async () => { await setColor(currentCode, color.id); say(`Your color is ${color.name}.`); }));
      return button;
    }));
  }
  for (const button of box.children) {
    const id = button.dataset.color;
    const holder = taken.get(id);
    const name = PLAYER_COLORS.find((c) => c.id === id).name;
    button.setAttribute('aria-pressed', String(shown[myUid] === id));
    button.disabled = Boolean(holder);
    button.title = holder ? `${name}: ${currentMembers[holder]?.name ?? 'another player'} has it` : name;
  }
}

// Your sleeve and playmat (Kevin, 2026-12-08: "my own sleeves and playmats that the other players see"). Pictures from this computer, made small and stored as WebP
// (src/look-pictures.js); the last ones picked are remembered in this browser and sent to each lobby you are in, once. Every player sees them at the table.
let lookKey = 'sl'; // which picture the file box is open for
const LOOK_IDS = { sl: 'sleeve', mat: 'mat' };
function renderLook() {
  const mine = myLook();
  for (const [key, id] of Object.entries(LOOK_IDS)) {
    const choose = $(`pick-${id}`);
    if (!choose) return;
    choose.querySelector('.look-preview').style.backgroundImage = cssPicture(mine[key]);
    choose.classList.toggle('set', Boolean(mine[key]));
    $(`clear-${id}`).hidden = !mine[key];
  }
  if (myUid && currentCode && currentMembers[myUid] && currentMeta?.status === 'lobby' && lookSentFor !== currentCode && (mine.sl || mine.mat)) {
    lookSentFor = currentCode;
    setLook(currentCode, mine).catch(() => {}); // (quiet: the pictures still show on your own page, and a pick sends them again)
  }
}
// Sends my pictures to the table I am in (if any), after keeping them in this browser.
async function changeLook(key, url) {
  const next = { ...myLook(), [key]: url };
  keepMyLook(next);
  renderLook();
  if (currentCode && currentMembers[myUid]) { await setLook(currentCode, next); lookSentFor = currentCode; }
}
for (const [key, id] of Object.entries(LOOK_IDS)) {
  $(`pick-${id}`)?.addEventListener('click', () => { lookKey = key; $('look-file').value = ''; $('look-file').click(); });
  $(`clear-${id}`)?.addEventListener('click', () => run(async () => { await changeLook(key, null); say(key === 'sl' ? 'Sleeve removed.' : 'Playmat removed.'); $(`pick-${id}`).focus(); }));
}
// A picture for the sleeve or the playmat: picked, dropped on its tile or pasted over it (log entry 512)
const useLookFile = (key, file) => run(async () => {
  say(key === 'sl' ? 'Making your sleeve...' : 'Making your playmat...');
  const made = await pictureFromFile(file, key);
  if (made.error) { say(made.error, true); return; }
  await changeLook(key, made.url);
  say(key === 'sl' ? 'Sleeve set.' : 'Playmat set.');
});
$('look-file')?.addEventListener('change', () => { const file = $('look-file').files?.[0]; if (file) useLookFile(lookKey, file); });
for (const [key, id] of Object.entries(LOOK_IDS)) acceptPicture($(`pick-${id}`)?.closest('.look-tile'), { onFile: (file) => useLookFile(key, file), onMiss: (words) => say(words, true) });

function renderPlayers() {
  const list = $('players');
  const keepEditFocus = document.activeElement instanceof HTMLElement && document.activeElement.classList.contains('seat-name-input');
  list.replaceChildren();
  renderColors();
  renderLook();
  if (!cardsByName && Object.values(currentMembers).some((member) => seatCommander(member))) ensureCards(); // art for the seats
  const now = serverOffset === null ? null : Date.now() + serverOffset;
  // Names come from other people, so they are put in as text, never as markup. A seat is a card of a fixed size: the commander's art behind it, the player's name and what they bring on two lines that never grow
  // (a long one is cut short with "..."), and the bracket, Ready and connection as pills along the bottom. The number of the seat is drawn by the style sheet.
  const canManageSeats = Boolean(myUid) && currentHost === myUid && currentMeta?.status === 'lobby'; // (the host's seat tools, 2026-11-26 feedback)
  if (seatPick && !canMoveSeatOf(seatPick)) seatPick = null; // (the player left, the match started, or the host changed)
  list.classList.toggle('picking', Boolean(seatPick));
  const pickName = seatPick ? currentMembers[seatPick]?.name ?? 'Player' : '';
  const hereButton = (seat) => seatAction('here', seat, seatHolder(seat) ? 'Swap here' : 'Here', seatHolder(seat) ? `Swap ${pickName} with ${currentMembers[seatHolder(seat)]?.name ?? 'this player'}` : `Move ${pickName} to seat ${seat}`);
  for (const [uid, member] of Object.entries(currentMembers).sort((a, b) => Number(a[1].seat) - Number(b[1].seat))) {
    const mine = uid === myUid;
    const item = document.createElement('li');
    item.className = mine ? 'seat mine' : 'seat';
    item.dataset.uid = uid;
    item.dataset.seat = String(member.seat);
    item.style.setProperty('--player-color', colorValue(tableColors(currentMembers)[uid])); // (the number's circle in their color)
    const art = seatArt(member, uid);
    if (art) { item.classList.add('has-art'); item.style.setProperty('--seat-art', `url("${art}")`); }
    item.append(piece('span', 'seat-label', `Seat ${member.seat}: `));
    if (uid === currentHost) item.append(piece('span', 'seat-host', 'Host'));
    const body = piece('span', 'seat-body', '');
    const nameLine = nameNode(member, mine);
    if (overBracketLimit(member, currentMeta)) { // a warning only: it never stops anyone readying up or playing
      const limit = bracketLimitOf(currentMeta);
      const warn = piece('span', 'seat-warn', 'Over limit');
      warn.title = `This deck is bracket ${member.bracket}; the table limit is ${limit}. It is only a warning: you can still play.`;
      nameLine.append(warn);
      item.classList.add('over-limit');
    }
    body.append(nameLine);
    const commander = seatCommander(member);
    body.append(commander ? piece('span', 'seat-deck', commander) : piece('span', 'seat-deck seat-nodeck', 'No deck yet'));
    item.append(body);
    const pills = piece('span', 'seat-pills', '');
    const bracket = seatBracket(member);
    if (bracket) {
      const pill = piece('span', 'bracket-pill', `Bracket ${bracket.number}`);
      if (bracket.guess) { pill.classList.add('guessed'); pill.title = 'Guessed from the Game Changers in the deck'; }
      pills.append(pill);
    }
    if (isReady(member, currentMeta)) {
      item.dataset.ready = '1';
      pills.append(piece('span', 'ready-mark', 'Ready'));
    }
    const status = presenceStatus(currentPresence[uid], now);
    const words = presenceText(status);
    if (words) {
      const note = piece('span', 'presence', words);
      note.dataset.state = status.state;
      pills.append(note);
    }
    item.append(pills);
    // the seat tools (lobby only): Move (your own seat; the host: anyone's), and the host's Ready? and Remove on another player's seat; while a seat is being moved, Here on each seat it may go to
    // (in a row at the bottom right, Move last so it is always in the corner: Kevin, 2026-12-03; Kick was Remove, and a bot has only its own Remove bot)
    const tools = piece('span', 'seat-tools', '');
    if (canManageSeats && !mine && !botSeats.has(String(member.seat))) {
      if (!isReady(member, currentMeta)) tools.append(seatAction('ask', uid, 'Ready?', `Ask ${member.name} if they are ready`));
      tools.append(seatAction('remove', uid, 'Kick', `Kick ${member.name} from the table`));
    }
    if (canMoveSeatOf(uid)) {
      item.draggable = true;
      tools.append(seatAction('pick', uid, seatPick === uid ? 'Cancel' : 'Move', seatPick === uid ? 'Stop moving' : (mine ? 'Move to another seat' : `Move ${member.name} to another seat`)));
    }
    if (seatPick === uid) item.classList.add('moving');
    if (seatPick && canMoveTo(seatPick, member.seat)) { item.classList.add('pick-target'); tools.append(hereButton(String(member.seat))); }
    if (tools.childElementCount) item.append(tools);
    list.append(item);
  }
  // Empty seats and the bots: the host (in the lobby) can add a bot to an empty seat and take a bot away again.
  const seatsTotal = Number(currentMeta?.seats) || 0;
  const canManageBots = Boolean(myUid) && currentHost === myUid && currentMeta?.status === 'lobby';
  const taken = new Set(Object.values(currentMembers).map((member) => String(member.seat)));
  for (let n = 1; n <= seatsTotal; n++) {
    const seat = String(n);
    const member = Object.entries(currentMembers).find(([, m]) => String(m.seat) === seat);
    if (member) {
      const item = [...list.children].find((li) => li.dataset.uid === member[0]);
      if (item && canManageBots && botSeats.has(seat)) item.append(botButton('remove', seat, 'Remove bot'));
    } else if (!taken.has(seat)) {
      const item = document.createElement('li');
      item.className = 'seat empty-seat';
      item.dataset.seat = seat;
      item.append(piece('span', 'seat-label', `Seat ${seat}: `), piece('span', 'seat-empty', 'Empty seat'));
      if (canManageBots) item.append(botButton('add', seat, 'Add bot'));
      if (seatPick && canMoveTo(seatPick, seat)) { item.classList.add('pick-target'); item.append(hereButton(seat)); } // (an empty seat shows nothing to press until a seat is being moved, 2026-12-03)
      list.append(item);
    }
  }
  [...list.children].sort((a, b) => Number(a.dataset.seat) - Number(b.dataset.seat)).forEach((li) => list.append(li)); // (seats in order, the empty ones where they are)
  if (keepEditFocus) { const input = list.querySelector('.seat-name-input'); if (input) { const at = input.value.length; input.focus(); input.setSelectionRange(at, at); } }
  // Offer the takeover only to someone else at the table, and only when the host has really been gone for 5 minutes
  // (the database makes the same judgement and refuses otherwise).
  const canTakeOver = Boolean(currentHost) && currentHost !== myUid && myUid in currentMembers && hostIsGone(currentPresence[currentHost], now);
  $('take-over').hidden = !canTakeOver;
  $('take-over-note').hidden = !canTakeOver;
  $('ready').textContent = isReady(currentMembers[myUid], currentMeta) ? 'Not ready' : 'Ready';
  renderFormat();
  renderView();
  renderFirst();
  renderMulligan();
  renderLimit();
  renderStart();
}

// The format switch: the host changes it (Commander or Standard) while the table is in the lobby; everyone else sees which one it is.
function renderFormat() {
  const format = currentMeta?.format;
  const canChange = Boolean(myUid) && currentHost === myUid && currentMeta?.status === 'lobby';
  for (const button of $('format-switch').querySelectorAll('button[data-format]')) {
    button.setAttribute('aria-pressed', String(button.dataset.format === format));
    button.disabled = !canChange && button.dataset.format !== format;
    button.title = canChange ? '' : 'Only the host can change the format.';
  }
}
const viewOf = (meta) => (meta?.view === 'sidebar' || meta?.view === 'shared' ? meta.view : 'grid'); // (Shared: everyone on one plane, 2026-11-25)
// The view switch (Kevin, 2026-11-20): how the game looks for everyone at the table, Grid (every player's area at once) or Sidebar (one large, everyone small in a column). The host picks it in the lobby;
// the table page has no switch. Nothing stored is Grid.
function renderView() {
  const view = viewOf(currentMeta);
  const canChange = Boolean(myUid) && currentHost === myUid && currentMeta?.status === 'lobby';
  for (const button of $('view-switch').querySelectorAll('button[data-view]')) {
    button.setAttribute('aria-pressed', String(button.dataset.view === view));
    button.disabled = !canChange && button.dataset.view !== view;
  }
}
$('view-switch').addEventListener('click', (event) => {
  const button = event.target instanceof Element ? event.target.closest('button[data-view]') : null;
  if (!button || button.disabled || !currentCode || button.dataset.view === viewOf(currentMeta)) return;
  run(async () => { await setView(currentCode, button.dataset.view); say(''); });
});
// Who goes first (2026-11-26 feedback): the host picks Random or a seat; the seat is decided at Start (shared/first-player.mjs) and revealed on the table page.
function renderFirst() {
  const first = readFirst(currentMeta?.first);
  const canChange = Boolean(myUid) && currentHost === myUid && currentMeta?.status === 'lobby';
  const seats = Number(currentMeta?.seats) || 4;
  for (const button of $('first-switch').querySelectorAll('button[data-first]')) {
    button.setAttribute('aria-pressed', String(button.dataset.first === first));
    button.hidden = button.dataset.first !== 'random' && Number(button.dataset.first) > seats;
    button.disabled = !canChange && button.dataset.first !== first;
  }
}
$('first-switch').addEventListener('click', (event) => {
  const button = event.target instanceof Element ? event.target.closest('button[data-first]') : null;
  if (!button || button.disabled || !currentCode || button.dataset.first === readFirst(currentMeta?.first)) return;
  run(async () => { await setFirst(currentCode, button.dataset.first); say(''); });
});
// The kind of mulligan (Kevin, 2026-12-01): the host picks it, everyone else sees it; each button's tip says what it does (shared/mulligan-kinds.mjs).
function renderMulligan() {
  const kind = readMulligan(currentMeta?.mulligan);
  const canChange = Boolean(myUid) && currentHost === myUid && currentMeta?.status === 'lobby';
  for (const button of $('mulligan-switch').querySelectorAll('button[data-mulligan]')) {
    button.setAttribute('aria-pressed', String(button.dataset.mulligan === kind));
    button.disabled = !canChange && button.dataset.mulligan !== kind;
  }
}
$('mulligan-switch').addEventListener('click', (event) => {
  const button = event.target instanceof Element ? event.target.closest('button[data-mulligan]') : null;
  if (!button || button.disabled || !currentCode || button.dataset.mulligan === readMulligan(currentMeta?.mulligan)) return;
  run(async () => { await setMulligan(currentCode, button.dataset.mulligan); say(''); });
});
// The bracket limit: the host picks Any or 1 to 5 in a Commander lobby; everyone else sees it. It only warns beside the name of a player whose deck is above it.
function renderLimit() {
  const limit = bracketLimitOf(currentMeta);
  const commander = currentMeta?.format === 'commander';
  const canChange = commander && Boolean(myUid) && currentHost === myUid && currentMeta?.status === 'lobby';
  for (const button of $('limit-switch').querySelectorAll('button[data-limit]')) {
    button.setAttribute('aria-pressed', String(button.dataset.limit === String(limit ?? 'any')));
    button.disabled = !canChange && button.getAttribute('aria-pressed') !== 'true';
    button.title = !commander ? 'Only a Commander table has brackets.' : canChange ? '' : 'Only the host can change the limit.';
  }
}
$('limit-switch').addEventListener('click', (event) => {
  const button = event.target instanceof Element ? event.target.closest('button[data-limit]') : null;
  if (!button || button.disabled || !currentCode) return;
  const wanted = button.dataset.limit === 'any' ? null : Number(button.dataset.limit);
  if (wanted === bracketLimitOf(currentMeta)) return;
  run(async () => { await setBracketLimit(currentCode, wanted); say(''); });
});
$('format-switch').addEventListener('click', (event) => {
  const button = event.target instanceof Element ? event.target.closest('button[data-format]') : null;
  if (!button || button.disabled || !currentCode || button.dataset.format === currentMeta?.format) return;
  run(async () => { await setFormat(currentCode, button.dataset.format); say(''); });
});

// Only the host starts the match, and only when there are at least two players and every one of them is ready (the flow's
// own rule in shared/table-ops.mjs, which refuses in words otherwise; the button just says why it waits).
function renderStart() {
  const isHost = Boolean(myUid) && currentHost === myUid && myUid in currentMembers;
  $('start-box').hidden = !isHost;
  if (!isHost) return;
  const everyone = Object.values(currentMembers);
  const ready = everyone.filter((member) => isReady(member, currentMeta)).length;
  const canStart = everyone.length >= 2 && ready === everyone.length;
  $('start').disabled = !canStart;
  $('start-note').textContent = everyone.length < 2
    ? 'Needs at least 2 players.'
    : canStart ? 'Everyone is ready.' : `${ready} of ${everyone.length} ready.`; // (shorter words, 2026-12-07)
}

function stopPresenceParts() {
  for (const stop of [stopPresence, stopPresenceWatch, stopConnectionWatch, stopOffsetWatch, stopHostWatch]) if (stop) stop();
  stopPresence = stopPresenceWatch = stopConnectionWatch = stopOffsetWatch = stopHostWatch = null;
  if (redrawTimer !== null) { clearInterval(redrawTimer); redrawTimer = null; }
  for (const stop of botStops.values()) stop();
  botStops.clear(); botSeats.clear();
  currentMembers = {}; currentPresence = {}; serverOffset = null; currentHost = null; currentMeta = null; chosenDeckId = null; restoredFor = null; lastFormat = undefined; editingName = null; deckQuery = '';
  $('connection').hidden = true;
  $('take-over').hidden = true;
  $('take-over-note').hidden = true;
  $('start-box').hidden = true;
}

// The recap of the match this tab just played (src/recap.js, Kevin 2026-12-08): shown once when the lobby opens after End match. Closing it forgets it, and older
// recaps of this table kept in the tab are removed when the lobby looks (only the newest is ever shown).
let recapLooked = false;
function showLastRecap(meta) {
  if (recapLooked || meta?.status !== 'lobby' || !Number.isSafeInteger(meta.match) || !currentCode) return;
  recapLooked = true;
  const key = RECAP_KEY(currentCode, meta.match - 1);
  let kept = null;
  try {
    kept = readRecap(sessionStorage.getItem(key));
    for (const name of Object.keys(sessionStorage)) if (name.startsWith(RECAP_KEY(currentCode, '')) && name !== key) sessionStorage.removeItem(name);
  } catch {}
  if (kept) showRecap(recapView(kept, [], Date.now()), { onClose: () => { try { sessionStorage.removeItem(key); } catch {} } });
}

function startPresenceParts(code, uid) {
  stopPresenceParts();
  currentCode = code;
  recapLooked = false; // (another table: its own recap, if any)
  myUid = uid;
  stopHostWatch = watchMeta(code, (meta) => {
    const formatChanged = meta?.format !== currentMeta?.format;
    const formerFormat = lastFormat;
    if (meta?.format !== undefined) lastFormat = meta.format;
    currentMeta = meta ?? null;
    currentHost = meta?.host ?? null;
    showLastRecap(meta);
    readyBots();
    tidySeats();
    $('table-format').textContent = formatTitle(meta?.format); // text, never markup: another client could have written any string
    renderPlayers();
    if (myUid && meta?.host === myUid) store.set(LAST_TABLE_KEY, JSON.stringify({ code: currentCode, seats: meta.seats, format: meta.format, host: true }));
    if (formatChanged && formerFormat !== undefined && FORMATS.includes(meta?.format)) { formatSwitched().finally(() => refreshDeckPicker()); } else if (formatChanged || restoredFor !== currentCode) refreshDeckPicker(); // (another format: your deck and your ready mark do not fit it)
    // Once the match is on, everyone at the table is taken to the table page (the host's Start and a refresh both end up here).
    if (meta?.status === 'playing' && currentCode) location.assign(tablePathForCode(currentCode));
  });
  stopPresence = startPresence(code, { onProblem: () => {} });
  stopPresenceWatch = watchPresence(code, (presence) => { if (presence) { currentPresence = presence; renderPlayers(); } });
  stopOffsetWatch = watchServerOffset((offset) => { serverOffset = offset; renderPlayers(); });
  stopConnectionWatch = watchConnection((connected) => {
    const words = ownConnectionText(connected);
    $('connection').textContent = words;
    $('connection').hidden = words === '';
  });
  redrawTimer = setInterval(renderPlayers, REDRAW_MS);
}

// ---- your deck: one of your saved decks of the table's format (shared/lobby-deck.mjs) ----
// The table learns only the commander(s) and the bracket, never the list. Choosing a deck calls setDeck, which also takes your
// ready mark back in the same write; pressing Ready with no deck opens a popup to choose one.
const readMyLibrary = () => readLibrary(store.get(LIBRARY_KEY), store.get(LEGACY_KEY)).library;

// A precon used with Use Deck (Kevin, 2026-12-01) is played at this table without being added to your decks: it lives only in the table note
// (TABLE_DECK_KEY, { code, id: 'precon:...', borrowed: { format, bracket?, bracketGuess?, deck } }), which the table page reads too.
const BORROWED = 'precon:';
function borrowedHere() {
  try {
    const saved = JSON.parse(store.get(TABLE_DECK_KEY) ?? 'null');
    if (!saved || saved.code !== currentCode || typeof saved.id !== 'string' || !saved.id.startsWith(BORROWED) || !saved.borrowed) return null;
    const deck = readSavedDeck(JSON.stringify(saved.borrowed.deck));
    if (!deck || saved.borrowed.format !== currentMeta?.format) return null;
    const bracket = Number.isInteger(saved.borrowed.bracket) && saved.borrowed.bracket >= 1 && saved.borrowed.bracket <= 5 ? saved.borrowed.bracket : null;
    return { id: saved.id, format: saved.borrowed.format, ...(bracket ? { bracket, ...(saved.borrowed.bracketGuess === true ? { bracketGuess: true } : {}) } : {}), deck };
  } catch { return null; }
}
// Your decks of this table's format, and the precon you are using here (if any)
const decksHere = () => { const borrowed = borrowedHere(); return [...decksOfFormat(readMyLibrary(), currentMeta?.format), ...(borrowed ? [borrowed] : [])]; };

function fillDeckSelect(select, decks, selectedId, withPlaceholder) {
  select.replaceChildren(...(withPlaceholder ? [new Option('Choose a deck...', '')] : []), ...decks.map((entry) => new Option(deckChoiceLabel(entry), entry.id)));
  select.value = selectedId ?? (withPlaceholder ? '' : decks[0]?.id ?? '');
}

function drawTiles() {
  const decks = decksOfFormat(readMyLibrary(), currentMeta?.format);
  // The Preconstructed tab (Kevin, 2026-12-01): Commander tables only, since every precon here is a Commander deck
  const preconsOn = currentMeta?.format === 'commander';
  if (!preconsOn) deckTab = 'mine';
  $('deck-tabs').hidden = !preconsOn;
  $('tab-mine').setAttribute('aria-selected', String(deckTab === 'mine'));
  $('tab-precons').setAttribute('aria-selected', String(deckTab === 'precons'));
  $('deck-tiles').hidden = deckTab !== 'mine';
  $('precon-tiles').hidden = deckTab !== 'precons';
  $('precon-note').hidden = deckTab !== 'precons';
  $('deck-tabs').parentElement.querySelector(':scope > .precon-colors')?.remove(); // (the color filter sits beside the tabs only on Precons: drawPrecons)
  $('deck-search').placeholder = deckTab === 'precons' ? 'Search precons' : 'Search decks';
  if (deckTab === 'precons') { $('deck-search').hidden = false; drawPrecons(); return; }
  $('deck-search').hidden = decks.length === 0;
  drawDeckTiles($('deck-tiles'), decks, chosenDeckId, { byName: cardsByName, query: deckQuery, onImport: () => openImporter(), onEdit: (id) => openImporter(id), onDelete: deleteDeck, onPick: (id) => { if (id === chosenDeckId) return; $('deck-pick').value = id; $('deck-pick').dispatchEvent(new Event('change')); } });
  if (decks.length > 0) ensureCards(); // (the card list is 1.4 MB: only fetched when there is something it is needed for)
}
// Delete a saved deck from its tile (Kevin's friends, 2026-11-26): asks first, as on the deck page. The deck you are bringing to this table is taken back too.
async function deleteDeck(id, button) {
  const library = readMyLibrary();
  const entry = library.decks.find((candidate) => candidate.id === id);
  if (!entry) return;
  if (!(await askConfirm({ title: `Delete "${entry.deck.name}"?`, message: 'It is removed from this browser.', confirmLabel: 'Delete', returnFocus: button }))) return;
  const result = removeDeck(readMyLibrary(), id);
  if (!store.set(LIBRARY_KEY, serializeLibrary(result.library ?? result))) { say('Your browser would not save that change.', true); return; }
  if (chosenDeckId === id) {
    chosenDeckId = null;
    store.remove(TABLE_DECK_KEY);
    if (currentMeta?.status === 'lobby') await run(() => setDeck(currentCode, { commander: '', bracket: null, bracketGuess: false }));
  }
  say(`Deleted "${entry.deck.name}".`);
  refreshDeckPicker();
}
// ---- preconstructed decks: drawn by src/precon-tiles.js (the deck page has the same tab), fetched the first time the tab is opened ----
function drawPrecons({ retry = false } = {}) {
  ensureCards(); // (the colors of the commanders)
  const drawn = () => {
    // (Kevin, 2026-12-08) the color filter moves up beside the tabs, smaller; the count line is left out (Loading, a failure and No precon matches still show)
    const bar = $('precon-tiles').querySelector(':scope > .precon-colors');
    for (const old of $('deck-tabs').parentElement.querySelectorAll(':scope > .precon-colors')) if (old !== bar) old.remove(); // (one filter only, however the list was redrawn)
    if (bar) $('deck-tabs').after(bar);
    $('precon-note').hidden = / Commander precons./.test($('precon-note').textContent);
  };
  drawPreconTiles($('precon-tiles'), $('precon-note'), { query: deckQuery, byName: cardsByName, retry, chosen: (id) => chosenDeckId === `${BORROWED}${id}`, onPick: pickPrecon, onOpen: usePrecon, redraw: () => { if (deckTab === 'precons') drawTiles(); } });
  drawn();
}
// A click on a precon (Kevin, 2026-12-03: a left click only selects it; View or a right click shows the list): a precon you already saved is chosen, any other
// is read by the importer without showing it and brought as it is (not added to your decks), as Use Deck does.
async function pickPrecon(deck) {
  const have = decksOfFormat(readMyLibrary(), 'commander').find((entry) => entry.deck.name === deck.name && entry.deck.text === deck.text);
  if (have) { await usePrecon(deck); return; }
  if (currentMeta?.status !== 'lobby') return;
  say(`Reading ${deck.name}...`);
  if (!importerMounted) {
    importerMounted = true;
    importerModule = await import('../../src/deck-importer.js');
    importerModule.mountDeckImporter({ root: $('deck-app'), play: false, startOn: 'paste', format: () => currentMeta?.format, onLibraryChange: () => refreshDeckPicker() });
  }
  const read = await importerModule.openText({ name: deck.name, text: deck.text, format: 'commander' }, { save: false });
  const borrowed = read ? importerModule.borrowedDeck() : null;
  if (!borrowed) { say(`${deck.name} could not be read. Try View.`, true); return; }
  await run(async () => { await bringDeck(`${BORROWED}${deck.id}`, borrowed); say(`Using ${deck.name}.`); await readyIfAsked(); });
  refreshDeckPicker();
  shrinkDeckList();
}
// A precon you already saved is simply chosen; otherwise it opens in the importer, which saves it as one of your decks, and Done brings it.
async function usePrecon(deck) {
  const have = decksOfFormat(readMyLibrary(), 'commander').find((entry) => entry.deck.name === deck.name && entry.deck.text === deck.text);
  if (have) { deckTab = 'mine'; $('deck-pick').value = have.id; $('deck-pick').dispatchEvent(new Event('change')); drawTiles(); shrinkDeckList(); return; }
  await openImporter();
  usingPrecon = deck;
  setImportButtons();
  await importerModule?.openText({ name: deck.name, text: deck.text, format: 'commander' }, { save: false });
}
// The precon open in the import window, not saved yet (usingPrecon): its buttons are Add to Decks and Use Deck (Kevin, 2026-12-01)
function setImportButtons() {
  const pasting = $('deck-app')?.dataset.screen === 'paste';
  $('import-add').hidden = !usingPrecon;
  $('import-close').textContent = usingPrecon ? 'Use Deck' : pasting ? 'Cancel' : 'Done';
  $('import-close').classList.toggle('secondary', !usingPrecon && pasting);
}
$('import-add').addEventListener('click', () => {
  if (!usingPrecon || !importerModule) return;
  if (!importerModule.saveNow()) return; // (the importer says why)
  usingPrecon = null;
  setImportButtons(); // Done now brings the deck just added, as after any import
});
// Use Deck: the precon is brought to this table as it is, without being added to your decks
async function useBorrowed() {
  const borrowed = importerModule?.borrowedDeck();
  if (!borrowed) return;
  const id = `${BORROWED}${usingPrecon.id}`;
  usingPrecon = null;
  setImportButtons();
  $('import-overlay').hidden = true;
  for (const part of pageParts()) part.inert = false;
  await run(async () => {
    if (currentMeta?.status !== 'lobby') return;
    await bringDeck(id, borrowed);
    await readyIfAsked();
  });
  refreshDeckPicker();
  shrinkDeckList();
}
for (const [id, tab] of [['tab-mine', 'mine'], ['tab-precons', 'precons']]) $(id).addEventListener('click', () => { if (deckTab === tab) { if (tab === 'precons') drawPrecons({ retry: true }); return; } deckTab = tab; deckQuery = ''; $('deck-search').value = ''; drawTiles(); if (tab === 'precons') drawPrecons({ retry: true }); });

$('deck-search').addEventListener('input', () => { deckQuery = $('deck-search').value; drawTiles(); });

// A format change by the host: a deck of the old format is no longer yours at this table, and nobody is ready for the new format yet. Each player does this for themselves (the database only lets you write your own entry).
async function formatSwitched() {
  const decks = decksHere();
  try {
    if (!decks.some((entry) => entry.id === chosenDeckId)) {
      chosenDeckId = null;
      store.remove(TABLE_DECK_KEY);
      await setDeck(currentCode, {}); // no commander and no bracket (this also takes the ready mark back when there was something to clear)
    }
    if (isReady(currentMembers[myUid], currentMeta)) await clearReady(currentCode);
  } catch { /* the table may have started or closed meanwhile: the picker just redraws */ }
}

// Sends the chosen deck's commander and bracket to the table and remembers the choice for this table (so a refresh can send it again). Returns { entry, changed }.
// borrowed: a precon's deck that is not saved (Use Deck), as { format, bracket?, bracketGuess?, deck }; its id starts with precon:.
async function bringDeck(id, borrowed = null) {
  const entry = borrowed ? { ...borrowed, id } : decksHere().find((candidate) => candidate.id === id && candidate.format === currentMeta?.format);
  if (!entry) throw new Error('That deck is not saved in this browser any more. Pick another one.');
  const { changed } = await setDeck(currentCode, deckFieldsOf(entry));
  chosenDeckId = id;
  const keep = id.startsWith(BORROWED) ? { format: entry.format, ...(entry.bracket ? { bracket: entry.bracket } : {}), ...(entry.bracketGuess ? { bracketGuess: true } : {}), deck: entry.deck } : null;
  store.set(TABLE_DECK_KEY, JSON.stringify({ code: currentCode, id, ...(keep ? { borrowed: keep } : {}) }));
  renderPlayers(); // (the seats were drawn when the database echoed the deck, before this page knew which deck it was: your seat's art comes from its printing)
  return { entry, changed };
}

function rememberedDeckId() {
  try {
    const saved = JSON.parse(store.get(TABLE_DECK_KEY) ?? 'null');
    return saved && saved.code === currentCode && typeof saved.id === 'string' ? saved.id : null;
  } catch {
    return null;
  }
}

// Draws the picker for the table's format. The first time for a table it also puts back the deck remembered for it (sending it
// again is safe: the same deck writes nothing, so it does not take your ready mark back).
async function refreshDeckPicker() {
  const format = currentMeta?.format;
  const known = FORMATS.includes(format);
  $('deck-pick-field').hidden = !known;
  if (!known) { $('deck-note').textContent = ''; return; }
  const decks = decksHere();
  if (restoredFor !== currentCode) {
    restoredFor = currentCode;
    const remembered = rememberedDeckId();
    if (remembered && decks.some((entry) => entry.id === remembered)) {
      // bringDeck waits for a database write before it sets chosenDeckId, so Ready pressed in that gap used to find no deck and open the popup
      // (seen in the two-browser check, one run in about six, 2026-11-06). The Ready button waits for this.
      restoringDeck = bringDeck(remembered).catch(() => { /* the table may have started or closed: the picker just shows no choice */ }).finally(() => { restoringDeck = null; });
      await restoringDeck;
      // Back from a match (Kevin, 2026-12-07: "all the players who go back with me should still have their last played deck the same and selected"): a precon used
      // without saving it is chosen on the Preconstructed tab, so that tab is the one shown (My decks showed nothing chosen); either tab scrolls to the deck.
      if (chosenDeckId === remembered) { if (remembered.startsWith(BORROWED) && currentMeta?.format === 'commander') deckTab = 'precons'; showChosenTile = true; }
    }
  }
  if (!decks.some((entry) => entry.id === chosenDeckId)) chosenDeckId = null;
  $('deck-pick-field').hidden = decks.length === 0;
  fillDeckSelect($('deck-pick'), decks, chosenDeckId, true);
  drawTiles();
  if (showChosenTile) { showChosenTile = false; scrollToChosen(); }
  const borrowed = borrowedHere();
  $('deck-note').textContent = decks.length === 0 ? `You have no saved ${formatTitle(format)} deck.` : borrowed && borrowed.id === chosenDeckId ? `Using the precon ${borrowed.deck.name} (not in your decks).` : '';
}

// Ready with no deck (Kevin, 2026-12-07: "fix the pop up so it shows the maximized deck chooser instead of the copy and paste"): the deck list is enlarged, with
// your decks, the Import a deck card and (at a Commander table) the precons. The deck picked there makes you ready; shrinking the list without one does not.
// (Until then a popup listed your decks, and with none saved Ready went straight to the importer's box to paste into.)
function chooseDeckToBeReady() {
  readyAfterPick = true;
  enlargeDeckList();
  $('deck-ready-hint').hidden = false;
  say('Pick a deck to be ready.');
}
// The deck just brought makes you ready when Ready asked for one
async function readyIfAsked() {
  if (!readyAfterPick) return;
  readyAfterPick = false;
  $('deck-ready-hint').hidden = true;
  await setReady(currentCode);
  say('You are ready.');
}
const forgetReadyAsk = () => { readyAfterPick = false; $('deck-ready-hint').hidden = true; };

$('deck-pick').addEventListener('change', () => run(async () => {
  const id = $('deck-pick').value;
  if (!id) { $('deck-pick').value = chosenDeckId ?? ''; return; } // a deck already sent cannot be un-sent, only replaced
  const wasReady = isReady(currentMembers[myUid], currentMeta);
  try {
    const { changed } = await bringDeck(id);
    say(changed && wasReady ? 'Not ready: press Ready again.' : '');
    await readyIfAsked();
  } catch (error) {
    $('deck-pick').value = chosenDeckId ?? '';
    throw error;
  }
  refreshDeckPicker();
}));

$('ready').addEventListener('click', () => run(async () => {
  if (isReady(currentMembers[myUid], currentMeta)) {
    await clearReady(currentCode);
    say('You are not ready any more.');
    return;
  }
  if (restoringDeck) await restoringDeck; // the remembered deck is still being sent again: wait for it instead of asking
  if (!decksHere().some((entry) => entry.id === chosenDeckId)) chosenDeckId = null;
  if (!chosenDeckId) { chooseDeckToBeReady(); return; }
  await setReady(currentCode);
  say('You are ready.');
}));

$('start').addEventListener('click', () => run(async () => {
  say('Starting the match...');
  await startMatch(currentCode); // the table's status changes, and watchMeta above takes everyone to the table page
}));

// ---- importing a deck without leaving the table ----
// "Import a deck" (the first card of your decks) opens the same importer as the /deck page (frontend/src/deck-importer.js) in a window over the lobby, on its box to paste into, with the table's format. It is loaded only
// when it is first opened, because it brings the card list with it. When the window is closed, a deck that was just imported for this format is the one you bring, and the deck you were already bringing is sent again in case
// it was edited there.
let importerMounted = false;
let libraryBeforeImport = null;
const pageParts = () => [document.querySelector('header.site-header'), document.querySelector('main'), document.querySelector('footer.site-footer')].filter(Boolean);
let importerModule = null;
// editId: open that saved deck (the Edit button on a deck tile) instead of the box to paste into.
async function openImporter(editId = null) {
  if (!currentCode || !FORMATS.includes(currentMeta?.format)) return;
  usingPrecon = null; // (usePrecon sets it again after opening)
  setImportButtons();
  libraryBeforeImport = new Set(readMyLibrary().decks.map((entry) => entry.id));
  listScroll = visibleChoices()?.scrollTop ?? 0;
  if (editId) $('import-overlay').dataset.opening = '1'; else delete $('import-overlay').dataset.opening; // (Edit: the panel stays hidden until the deck shows, so the box to paste into does not flash first; Kevin 2026-11-27)
  $('import-overlay').hidden = false;
  for (const part of pageParts()) part.inert = true;
  if (!importerMounted) {
    importerMounted = true;
    importerModule = await import('../../src/deck-importer.js');
    importerModule.mountDeckImporter({ root: $('deck-app'), play: false, startOn: 'paste', format: () => currentMeta?.format, onLibraryChange: () => refreshDeckPicker() });
  } else {
    importerModule?.refreshLibrary(); // (the decks may have changed here since: one deleted from a tile must not come back)
    if (!editId) document.getElementById('new-deck')?.click(); // another import starts on the box to paste into
  }
  if (editId) { try { await importerModule?.openDeck(editId); } finally { delete $('import-overlay').dataset.opening; } return; }
  ($('deck-text') ?? $('import-close')).focus();
}
async function closeImporter() {
  if ($('import-overlay').hidden) return;
  if (usingPrecon) { await useBorrowed(); return; }
  $('import-overlay').hidden = true;
  for (const part of pageParts()) part.inert = false;
  const before = libraryBeforeImport ?? new Set();
  const added = readMyLibrary().decks.filter((entry) => !before.has(entry.id) && entry.format === currentMeta?.format).at(-1);
  await run(async () => {
    if (added && currentMeta?.status === 'lobby') {
      deckTab = 'mine'; // (a precon just added: show it chosen among your decks)
      await bringDeck(added.id);
      // Ready was pressed with no deck, and the deck was imported from the enlarged list: with the new deck brought, the player is ready, as they asked (2026-11-26 feedback)
      await readyIfAsked();
    } else if (chosenDeckId && currentMeta?.status === 'lobby') await bringDeck(chosenDeckId).catch(() => {});
  });
  refreshDeckPicker();
  if (added) shrinkDeckList(); else restoreListScroll();
}
$('import-close').addEventListener('click', closeImporter);
// While the list is still in the box to paste into, the window's button is Cancel, not Done (Kevin, 2026-11-26: Done did nothing until the deck had been read):
// "Add deck" reads it, and Done comes back with the deck. The importer marks its screen on #deck-app (data-screen).
new MutationObserver(() => { setImportButtons(); }).observe($('deck-app'), { attributes: true, attributeFilter: ['data-screen'] });
// The deck list as the window found it (Kevin, 2026-12-03: leaving the window should bring me back to the enlarged list, where I was):
// its scroll is kept when the window opens and put back when it closes without choosing; choosing a deck shrinks an enlarged list.
let listScroll = 0;
let shrinkDeckList = () => {}; // (set by the enlarge block at the end of this file)
let enlargeDeckList = () => {};
const visibleChoices = () => [$('deck-tiles'), $('precon-tiles')].find((element) => element && !element.hidden);
// (the precons arrive from the network the first time, so their tile is looked for a few times)
function scrollToChosen(tries = 20) {
  const list = visibleChoices();
  const tile = list?.querySelector('.chosen');
  if (tile) { // (only the list scrolls, never the page)
    const above = tile.getBoundingClientRect().top - list.getBoundingClientRect().top;
    const below = tile.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom;
    if (above < 0) list.scrollTop += above - 8; else if (below > 0) list.scrollTop += below + 8;
    return;
  }
  if (tries > 0) setTimeout(() => scrollToChosen(tries - 1), 150);
}
function restoreListScroll() { const top = listScroll; requestAnimationFrame(() => { const list = visibleChoices(); if (list) list.scrollTop = top; }); }
// Leaving the window without Use Deck: a precon open in it is neither used nor saved; a deck just imported is still brought, as with Done
function leaveImporter() {
  if (usingPrecon) { usingPrecon = null; setImportButtons(); }
  closeImporter();
}
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || $('import-overlay').hidden) return;
  if (document.querySelector('.card-menu, .picker-overlay, .confirm-overlay')) return; // those close first
  event.preventDefault();
  leaveImporter();
});
// "All decks" inside the window goes back to the lobby's decks and precons (Kevin, 2026-12-03: it opened the importer's empty paste box and stuck there),
// and so does a click outside the window
$('deck-app').addEventListener('click', (event) => {
  if ($('import-overlay').hidden || !event.target.closest('#back-to-decks')) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  leaveImporter();
}, true);
$('import-overlay').addEventListener('pointerdown', (event) => { if (event.target === $('import-overlay')) leaveImporter(); });

// A deck may be imported in another tab while this one is open: look again when this tab comes back.
document.addEventListener('visibilitychange', () => { if (!document.hidden && currentCode && currentMeta) refreshDeckPicker(); });

function show(table) {
  setScreen('room');
  // The address bar shows the table you are at, so it can be copied and shared. Making or joining a table from the start page moves
  // the address to /lobby/CODE without reloading (the Back button then reloads the start page, see the popstate handler below).
  if (codeFromPath(location.pathname) !== table.code) history.pushState(null, '', `/lobby/${table.code}`);
  $('code').textContent = table.code;
  $('link').textContent = linkForCode(location.origin, table.code);
  store.set(TABLE_KEY, table.code);
  keepAlive(table.code);
  startPresenceParts(table.code, table.uid);
  if (stopWatching) stopWatching();
  if (stopAsked) stopAsked();
  stopAsked = watchAsked(table.code, table.uid, () => {
    // the host asks "Ready?" (2026-11-26 feedback): a popup; Ready presses this page's own Ready button (a player with no deck gets the deck window)
    if (isReady(currentMembers[myUid], currentMeta)) return;
    askConfirm({ title: 'Are you ready?', message: 'The host is asking.', confirmLabel: 'Ready' }).then((yes) => { if (yes && !isReady(currentMembers[myUid], currentMeta)) $('ready').click(); });
  });
  let joinSeen = null; // (the members this page last saw at this table: the join sound is for someone new, never on the first look)
  stopWatching = watchMembers(table.code, (members, error) => {
    if (!members) {
      currentMembers = {};
      renderPlayers();
      say(error ? 'Lost sight of the table. It may have closed.' : '', Boolean(error));
      if (error) wasRemoved(table.code).then((removed) => { if (removed) showClosedTable({ reason: 'removed' }); }); // (2026-11-26 feedback: the host removed you)
      return;
    }
    if (joinSoundDue(joinSeen, members, myUid, currentMeta?.status)) play('playerjoin'); // (someone new took a seat: log entry 485)
    joinSeen = members;
    currentMembers = members;
    adoptBots();
    renderPlayers();
    readyBots();
    tidySeats();
  });
}

// The host frees seats still held by players who left mid-match (List 9, 2026-12-04: after a three-player game the lobby showed
// "Empty seat" but every join was refused, because the host's page had gone to the lobby before End match freed the seat).
// Best effort, one at a time; the rules refuse it for a seat whose holder is at the table.
let tidying = false;
function tidySeats() {
  if (tidying || !currentCode || !myUid || currentMeta?.host !== myUid || currentMeta?.status !== 'lobby') return;
  tidying = true;
  freeEmptySeats(currentCode).catch(() => {}).finally(() => { tidying = false; });
}

// Copy buttons: the table code and the invite link. With no clipboard (an insecure page) the text is selected instead, ready for Ctrl+C.
async function copyFrom(button, element, words) {
  const text = element.textContent.trim();
  const label = button.dataset.label ?? (button.dataset.label = button.textContent);
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch { /* no clipboard: select it below */ }
  if (!ok) { const range = document.createRange(); range.selectNodeContents(element); const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range); }
  const keys = copyKeys(isMacPlatform(globalThis.navigator));
  button.textContent = ok ? 'Copied' : `Press ${keys}`;
  say(ok ? `The ${words} is copied.` : `Press ${keys} to copy the ${words}.`);
  setTimeout(() => { button.textContent = label; }, 1800);
}
$('copy-code').addEventListener('click', () => copyFrom($('copy-code'), $('code'), 'table code'));
$('copy-link').addEventListener('click', () => copyFrom($('copy-link'), $('link'), 'invite link'));

$('take-over').addEventListener('click', () => run(async () => {
  say('Taking over the table...');
  await takeOverHost(currentCode);
  say('You are now the host of this table.');
}));

// The table this screen shows has closed (the closed window is up): every action answers with that window instead (Leave on a closed table looped back into it).
let closedReason = null;
let tableClosed = () => false;
async function run(task) {
  if (closedReason || tableClosed()) { showClosedTable({ reason: closedReason ?? 'gone' }); return; }
  busy(true);
  try {
    await task();
  } catch (error) {
    say(friendlyMessage(error), true);
  } finally {
    busy(false);
  }
}

createButton.addEventListener('click', () => run(async () => {
  const name = rememberName(); // refuse a bad name before any network request
  const format = readFormat(formatSelect.value);
  say('Making your table...');
  // A host holds one table at a time. Warn before a LIVE old table is deleted (the popup is a placeholder for a designed
  // one); one that has already expired is replaced without a popup (decided 2026-10-27).
  const mine = await findMyTable();
  if (mine && !mine.expired && !(await askConfirm({ title: 'Make a new table?', message: `You already have a table (code ${mine.code}, ${mine.players} at it). Making a new one closes it.`, confirmLabel: 'Make a new table' }))) {
    say('Kept your existing table.');
    return;
  }
  const table = await createTable({ name, seats: Number(seatsSelect.value), format });
  say(table.replaced ? `Table ${table.code} is ready. Your old table was closed.` : `Table ${table.code} is ready. Share the code.`);
  store.set(LAST_TABLE_KEY, JSON.stringify({ code: table.code, seats: Number(seatsSelect.value), format, host: true }));
  show(table);
}));

joinButton.addEventListener('click', () => run(async () => {
  const code = normalizeCode(codeInput.value);
  if (!isValidCode(code)) throw new Error('That does not look like a table code. Codes are 6 letters and digits.');
  const name = rememberName(); // refuse a bad name before any network request
  say('Joining...');
  const table = await joinTable({ code, name });
  say(table.rejoined ? `Back at table ${table.code}.` : `You joined table ${table.code}.`);
  show(table);
}));

// Pressing Enter in the code box joins, so it does not need the mouse.
codeInput.addEventListener('keydown', (event) => { if (event.key === 'Enter') joinButton.click(); });

// ---- joining from a table's address, leaving ----
const roomCode = codeFromPath(location.pathname); // set on /lobby/CODE, null on the start page

// Joins the table of this address with the name in the box (also remembered for next time). Refused names stop before any request.
async function joinHere(code) {
  const name = rememberName();
  say('Joining...');
  let table;
  try { table = await joinTable({ code, name }); } catch (error) {
    if (error?.name !== 'TableUnavailableError') throw error;
    say('');
    showClosedTable({ reason: error.gone ? 'gone' : 'unavailable' }); // (a link to a table you cannot be at: closed, full, started or no such table)
    return;
  }
  say(table.rejoined ? `Back at table ${table.code}.` : `You joined table ${table.code}.`);
  show(table);
}
$('room-join-button').addEventListener('click', () => run(() => joinHere(roomCode)));
nameInput.addEventListener('keydown', (event) => { if (event.key === 'Enter' && roomCode && !$('room-join').hidden) $('room-join-button').click(); });

$('leave-table').addEventListener('click', () => run(async () => {
  if (!(await askConfirm({ title: 'Leave this table?', message: 'Your seat is given up. If you are the host, the table goes to the next player.', confirmLabel: 'Leave', returnFocus: $('leave-table') }))) return;
  await leaveTable(currentCode);
  store.remove(TABLE_KEY);
  location.assign('/');
}));

// Back and Forward between the start page and a table only change the address (see show), so reload to show the right screen.
window.addEventListener('popstate', () => location.reload());

// ---- starting ----
mountSiteHeader();
nameInput.value = store.get(NAME_KEY) ?? '';

// The start page: if this browser remembers a table it is no longer at, forget it, so the header's Lobby link stops going there (no redirect: you may want to make or join another;
// the line "You are at table X" was taken off the page, 2026-12-04).
async function startStart() {
  setScreen('start');
  const last = store.get(TABLE_KEY);
  if (!last) return;
  try {
    const table = await rejoinTable(last);
    if (!table) store.remove(TABLE_KEY);
  } catch {
    say('Can’t reach the server. Check your connection.', true);
  }
}

// Your last table's seats and format, whatever its code (for New table).
function lastTableInfo() {
  try { const info = JSON.parse(store.get(LAST_TABLE_KEY) ?? 'null'); return info && typeof info === 'object' ? info : null; } catch { return null; }
}
// "/?new" (the closed window's New table): a new table with your last table's seats and format, made at once when this browser has a saved name; otherwise the
// name box is ready and Make table does the rest. It goes through the Make table button, so the one-table warning still applies.
function newTableFromLink() {
  if (!new URLSearchParams(location.search).has('new')) return;
  history.replaceState(null, '', '/');
  const info = lastTableInfo();
  if (info && SEAT_CHOICES.includes(info.seats)) seatsSelect.value = String(info.seats);
  if (info && FORMATS.includes(info.format)) formatSelect.value = info.format;
  let saved = null;
  try { saved = store.get(NAME_KEY) ? cleanPlayerName(store.get(NAME_KEY)) : null; } catch { saved = null; }
  if (saved) { createButton.click(); return; }
  nameInput.focus();
  say('Type your name, then Make table.');
}
// The table this browser was at has closed (it expired, or its host ended it): it is forgotten here, and the closed window offers the ways out.
async function reopenMyTable(code) {
  store.remove(TABLE_KEY);
  store.remove(TABLE_DECK_KEY);
  await closeIfExpired(code);
  history.replaceState(null, '', '/');
  await startStart();
  showClosedTable({ reason: 'gone' }); // (it offers a new table with the same seats and format: see "?new" below; it used to make one by itself for its host)
}
const SEAT_CHOICES = [2, 3, 4];

// A table's own screen. Already at this table (a refresh, or the deck page's back link): straight to it. Not yet: join it, with no
// code to type. If this browser has a usable saved name the join happens by itself (Kevin's choice, 2026-10-30, over a one-button
// join); otherwise the person types a name and presses the one button.
async function startRoom(code) {
  $('room-join-code').textContent = code;
  $('room-wait-code').textContent = code;
  setScreen('room-wait');
  let table;
  try {
    table = await rejoinTable(code);
  } catch {
    setScreen('room-join');
    say('Can’t reach the server. Check your connection and reload.', true);
    return;
  }
  if (table) { say(`Back at table ${table.code}.`); show(table); return; }
  if (store.get(TABLE_KEY) === code) { await reopenMyTable(code); return; } // this is the table this browser was at, and it is not there any more
  let saved = null;
  try { saved = store.get(NAME_KEY) ? cleanPlayerName(store.get(NAME_KEY)) : null; } catch { saved = null; }
  if (saved) {
    await run(() => joinHere(code));
    if (document.body.dataset.screen !== 'room-wait') return;
    // the join failed. A table you cannot be at shows its window over the start page (a join form behind "Can't join this table" said the opposite);
    // any other failure has its reason in the status line, and the form lets you try again
    if (document.querySelector('.closed-table')) await startStart(); else setScreen('room-join'); // (the address stays the table's link)
    return;
  }
  setScreen('room-join');
  say(`Type your name to join table ${code}.`);
  nameInput.focus();
}

if (roomCode) startRoom(roomCode); else startStart().then(newTableFromLink);

// ---- the deck list made large (Kevin, 2026-12-02): a see-through button with two arrows to opposite corners lays the deck section over the page, so decks and precons
// are easier to browse; the same button, Escape, or picking a deck puts it back. Nothing else moves: it is only a class on the section. ----
{
  const button = document.getElementById('deck-expand');
  const section = button?.closest('.room-deck');
  const ARROWS = { grow: 'M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7', shrink: 'M20 10h-6V4M4 14h6v6M14 10l7-7M10 14l-7 7' };
  const icon = (which) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ARROWS[which]}"/></svg>`;
  // (it grows out of its own place and shrinks back into it: the box is measured before and after, and the change between them is played back, 2026-12-02)
  const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const setLarge = (on) => {
    if (!section) return;
    const before = section.getBoundingClientRect();
    const wasOn = section.classList.contains('expanded');
    section.classList.toggle('expanded', on);
    if (wasOn !== on && !still() && before.width > 0) {
      const after = section.getBoundingClientRect();
      const from = `translate(${before.left - after.left}px, ${before.top - after.top}px) scale(${before.width / after.width}, ${before.height / after.height})`;
      section.animate([{ transformOrigin: '0 0', transform: from }, { transformOrigin: '0 0', transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.32, .72, 0, 1)' });
    }
    document.body.classList.toggle('deck-expanded', on);
    button.setAttribute('aria-pressed', String(on));
    button.title = on ? 'Shrink' : 'Enlarge';
    button.innerHTML = icon(on ? 'shrink' : 'grow') + `<span class="sr-only">${on ? 'Make the deck list small again' : 'Enlarge the deck list'}</span>`;
  };
  if (button && section) {
    setLarge(false);
    // (shrinking it by hand, with the button or Escape, takes back a Ready that asked for a deck)
    button.addEventListener('click', () => { const on = !section.classList.contains('expanded'); if (!on) forgetReadyAsk(); setLarge(on); });
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !event.defaultPrevented && section.classList.contains('expanded') && !document.querySelector('#import-overlay:not([hidden])')) { forgetReadyAsk(); setLarge(false); } }); // (an Escape that closed the import window leaves it large)
    // (a precon opens the import window and leaves it large, so the window comes back to it; a precon is chosen, and the list shrinks, by Use Deck or usePrecon)
    section.addEventListener('click', (event) => { if (section.classList.contains('expanded') && event.target.closest?.('#deck-tiles button[aria-pressed]')) setTimeout(() => setLarge(false), 150); });
    shrinkDeckList = () => setLarge(false);
    enlargeDeckList = () => setLarge(true);
  }
}
