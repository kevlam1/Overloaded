// The Players section of the rail (the redesign, Kevin 2026-11-24, direction B): one "seat card" per player in turn order from you.
// A card shows the player's seat color, name, state (Away, Conceded), whether it is their turn or they are next, their life, their commanders (a line each),
// how many cards they hold and their counters (no tax and no board summary since the 2026-12-03 feedback).
// Sidebar view (the Focus Table): a click on a card shows that player's board large (onFocus); your own card appears only while someone else is shown large,
// as the way back. Grid view: the cards are a compact turn-order list (the style sheet hides the summaries) and yours is in it.
// It is a tool of the rail (src/tool-dock.js): its header is the grip that drags it out to float and back.
import { inkOn } from '../../shared/player-colors.mjs';
import { showLife } from '../../shared/life-moves.mjs';

export const HOLD_LIFE_MS = 1000;
import { mountFloatingBar } from './floating-bar.js';
import { mountCounterChips } from './counter-chips.js';
import { holdPress } from './hold-press.js';

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

export function mountPlayersPanel({ root, store, key = 'overloaded.playersBar', room = null, docking = null, onHoldLife = null, onLifeStep = null, onMenu = null, onFocus = () => {}, chipStep = () => null }) {
  const head = make('div', 'players-head');
  head.setAttribute('role', 'button');
  head.tabIndex = 0;
  head.setAttribute('aria-label', 'Players: drag to move');
  head.append(make('span', 'players-title', 'Players'));
  const list = make('ul', 'players-list');
  root.replaceChildren(head, list);
  const rows = new Map(); // uid -> the elements of that player's card

  function rowFor(uid) {
    let row = rows.get(uid);
    if (row) return row;
    const item = make('li', 'pp-row');
    item.dataset.uid = uid;
    const top = make('div', 'pp-top');
    const name = make('span', 'pp-name');
    const status = make('span', 'pp-status'); status.hidden = true; // (Reconnecting..., Away N min, Conceded)
    const tag = make('span', 'pp-tag'); tag.hidden = true; // (Their turn, Next)
    const life = make('strong', 'pp-life');
    // (Kevin, 2026-12-07: life as easy to change as on the Shared view's pills) - and + beside every player's life, shown while the card is pointed at or focused; Shift: 5
    const lifeBox = make('span', 'pp-lifebox');
    const steps = [];
    if (onLifeStep) for (const sign of [-1, 1]) {
      const button = make('button', 'pp-life-step', sign < 0 ? '−' : '+');
      button.type = 'button';
      button.addEventListener('click', (event) => { event.stopPropagation(); onLifeStep(uid, sign * (event.shiftKey ? 5 : 1)); });
      button.addEventListener('keydown', (event) => event.stopPropagation()); // (Enter on a button is not a click on the card)
      steps.push(button);
    }
    lifeBox.append(...(steps.length ? [steps[0], life, steps[1]] : [life]));
    top.append(name, status, tag, lifeBox);
    const sub = make('div', 'pp-sub');
    const chipsBox = make('div', 'pp-chips counter-chips');
    const summary = make('ul', 'pp-summary');
    item.append(top, sub, chipsBox, summary);
    // holding a life total for 1 second asks for a new one (Kevin, 2026-12-02); the click that ends the hold does not also focus the player
    if (onHoldLife) holdPress(life, (event) => onHoldLife(uid, event), HOLD_LIFE_MS); // (src/hold-press.js: a filling circle while held, 2026-12-03 feedback)
    if (onMenu) item.addEventListener('contextmenu', (event) => onMenu(uid, event)); // (the table page: ask to see their library or hand)
    item.addEventListener('click', () => { if (life.dataset.held) { delete life.dataset.held; return; } if (item.dataset.clickable === 'true') onFocus(item.dataset.focused === 'true' ? null : uid); });
    item.addEventListener('keydown', (event) => { if ((event.key === 'Enter' || event.key === ' ') && item.dataset.clickable === 'true') { event.preventDefault(); item.click(); } });
    row = { item, name, status, tag, life, steps, sub, chipsBox, summary, chips: mountCounterChips(chipsBox, { onStep: chipStep(uid) }) }; // (your own chips can be changed: chipStep gives their onStep, 2026-12-04 feedback)
    rows.set(uid, row);
    return row;
  }

  const floating = mountFloatingBar({ bar: root, grip: head, store, key, defaultPlace: { dock: 'right', fx: 1, fy: 0.5 }, flush: true, room, docking });

  return {
    relayout: floating.relayout,
    // players: [{ uid, seat, color (a CSS value), name, mine, life, active, next, focused, clickable, status: { short, long }, commanders: [{ name, tax }], hand, library, chips, summary }], in turn order
    update(players) {
      players.forEach((player, index) => {
        const row = rowFor(player.uid);
        const { item } = row;
        item.classList.toggle('mine', Boolean(player.mine));
        item.classList.toggle('active', Boolean(player.active));
        item.dataset.focused = String(Boolean(player.focused));
        item.dataset.clickable = String(Boolean(player.clickable));
        item.style.setProperty('--seat-color', player.color ?? `var(--seat-${/^[1-4]$/.test(String(player.seat)) ? player.seat : 1})`); // (the player's color, picked in the lobby)
        if (/^#[0-9a-f]{6}$/i.test(player.color ?? '')) item.style.setProperty('--seat-ink', inkOn(player.color)); // (text on their color, dark or light)
        if (player.clickable) { item.tabIndex = 0; item.setAttribute('role', 'button'); item.setAttribute('aria-pressed', String(Boolean(player.focused))); item.title = player.focused ? 'Back to your board' : `Show ${player.name}'s board`; }
        else { item.removeAttribute('tabindex'); item.removeAttribute('role'); item.removeAttribute('aria-pressed'); item.removeAttribute('title'); }
        row.name.textContent = player.name; row.name.title = player.name; // (other people's text: as text, never markup; your own name glows instead of saying "(you)", Kevin 2026-11-28)
        row.name.classList.toggle('me', Boolean(player.mine));
        row.status.textContent = player.status?.short ?? ''; row.status.title = player.status?.long ?? ''; row.status.hidden = !player.status?.short;
        row.tag.textContent = player.active ? 'Their turn' : player.next ? 'Next' : '';
        if (player.mine && player.active) row.tag.textContent = 'Your turn';
        row.tag.hidden = !row.tag.textContent;
        if (Number.isFinite(player.life)) showLife(row.life, player.life); else row.life.textContent = '';
        row.life.setAttribute('aria-label', `Life ${player.life}`);
        for (const button of row.steps) { button.setAttribute('aria-label', `${button.textContent === '+' ? 'Gain' : 'Lose'} 1 life for ${player.name} (Shift: 5)`); button.hidden = !Number.isSafeInteger(player.life); }
        // each commander on a line of its own, with no tax (2026-12-03 feedback: the card shows the commanders and nothing else of the board)
        const commanders = (player.commanders ?? []).map((c) => c.name).filter(Boolean);
        const counts = player.hand === undefined ? '' : `Hand ${player.hand} · Library ${player.library}`;
        row.sub.replaceChildren(...[...commanders.map((name) => [name, 'pp-cmd']), [counts, 'pp-counts']].filter(([words]) => words).map(([words, kind]) => make('span', kind, words))); // (a line each)
        row.sub.hidden = !commanders.length && !counts;
        row.chipsBox.hidden = !row.chips.update(player.chips ?? []);
        row.summary.hidden = true; // (no board summary any more: 2026-12-03 feedback)
        if (list.children[index] !== item) list.insertBefore(item, list.children[index] ?? null);
      });
      const keep = new Set(players.map((player) => player.uid));
      for (const [uid, row] of rows) if (!keep.has(uid)) { row.item.remove(); rows.delete(uid); }
    },
  };
}
