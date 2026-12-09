// The Dungeon and Ring window (Kevin, 2026-12-09: "Make an entire new feature for things like dungeon tokens"; he chose dungeons with the Initiative, and the Ring tempts you;
// log entry 485). It opens from the doorway button in the top bar and from a player's dungeon chip, and closes on Escape, a click outside it or a second press of the button.
//   Dungeon: pick a dungeon to venture into, then its map (rows of rooms from its rules text, shared/trackers.mjs): the room you are in glows, the rooms you can go to next
//   can be clicked, and the last room completes it. Venture goes on by itself when only one room is next. Complete and Leave put it right by hand.
//   The Initiative: Take it (the page takes it off everyone else), then venture into Undercity.
//   The Ring: its four abilities, lit one by one as the Ring tempts you, and your Ring-bearer (one of your creatures; its card gets a ring badge).
//   Others: what everyone else has, one line each.
// Plain DOM. Names are other people's text: put in as text, never as markup. The page does every change (act) and redraws it (update).
import { DUNGEONS, dungeonOf, parseRooms, roomRows, readTracker, nextRooms, ringAbilities, ringLevel, RING_LEVELS } from '../../shared/trackers.mjs';
import { counterIcon } from './counter-icons.js';

function make(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}
function button(className, label, key, run) {
  const element = make('button', className, label);
  element.type = 'button';
  element.dataset.key = key;
  element.addEventListener('click', run);
  return element;
}

// anchor: the top bar's button. read() -> { tr, pc, creatures: [{ uid, name }], others: [{ name, tr, pc }] }. act(kind, value): 'enter' (a dungeon key), 'room' ({ room, layout }),
// 'complete', 'leave', 'initiative', 'tempt', 'bearer' (a uid or null). loadRules(name) -> { state, entry } (src/card-rules.js). Returns { open, close, update, isOpen, venture }.
export function createTrackerWindow({ anchor, read, act, loadRules }) {
  let panel = null;
  let back = null;
  let picking = false; // Venture was pressed with more than one room next: the next rooms pulse
  let hover = null; // the room the pointer is on (its text shows under the map)
  const layouts = new Map(); // dungeon key -> its layout, or 'loading' / 'failed'
  let ring = null; // the Ring's ability lines; 'loading' or 'failed' while not there
  let held = false; // a redraw waits while the Ring-bearer list is open (a redraw would close it)
  const outside = (event) => { if (panel && !panel.contains(event.target) && !anchor?.contains(event.target) && !event.target.closest?.('.counter-chip')) close(); };
  const keys = (event) => { if (event.key === 'Escape' && panel) { event.preventDefault(); const to = back; close(); to?.focus?.({ preventScroll: true }); } };

  function layoutOf(key) {
    const have = layouts.get(key);
    if (have) return typeof have === 'string' ? null : have;
    layouts.set(key, 'loading');
    loadRules(dungeonOf(key).name).then(({ state, entry }) => {
      const layout = state === 'ready' ? parseRooms(entry?.f?.[0]?.x) : null;
      layouts.set(key, layout?.rooms.length ? layout : 'failed');
      draw();
    });
    return null;
  }
  function ringLines() {
    if (Array.isArray(ring)) return ring;
    if (ring === null) {
      ring = 'loading';
      loadRules('The Ring').then(({ state, entry }) => { const lines = state === 'ready' ? ringAbilities(entry?.f?.[0]?.x) : []; ring = lines.length ? lines : 'failed'; draw(); });
    }
    return null;
  }

  function section(title, extra) {
    const box = make('section', 'tk-section');
    const head = make('div', 'tk-head');
    head.append(make('h4', 'tk-label', title));
    if (extra) head.append(extra);
    box.append(head);
    return box;
  }

  const hasInitiative = (pc) => Number.isInteger(pc?.initiative) && pc.initiative > 0;
  // Take the initiative (when I don't have it) and venture into Undercity: Take it, and Undercity in the list of dungeons
  const takeInitiative = (pc) => { if (!hasInitiative(pc)) act('initiative'); venture({ undercity: true }); };

  function dungeonSection(now, pc) {
    const box = section('Dungeon', now.completed ? make('span', 'tk-done', `${now.completed} completed`) : null);
    if (!now.dungeon) {
      box.append(make('p', 'tk-hint', 'Venture into:'));
      const list = make('div', 'tk-dungeons');
      // Undercity only by the initiative (its rules: "You can't enter this dungeon unless you venture into Undercity"), so its button takes the initiative; it comes last, across the row (Kevin, 2026-12-09, log entry 491)
      for (const dungeon of [...DUNGEONS.filter((each) => !each.initiative), ...DUNGEONS.filter((each) => each.initiative)]) list.append(dungeon.initiative ? button('tk-dungeon tk-undercity', `${dungeon.name} (initiative)`, `enter:${dungeon.key}`, () => takeInitiative(pc)) : button('tk-dungeon', dungeon.name, `enter:${dungeon.key}`, () => act('enter', dungeon.key)));
      box.append(list);
      return box;
    }
    box.append(make('p', 'tk-name', dungeonOf(now.dungeon).name));
    const layout = layoutOf(now.dungeon);
    if (!layout) box.append(make('p', 'tk-hint', layouts.get(now.dungeon) === 'failed' ? 'Rooms not available.' : 'Loading rooms...'));
    else {
      const next = new Set(nextRooms(now.room, layout));
      const map = make('div', `tk-map${layout.mapped ? '' : ' open'}${picking ? ' pick' : ''}`);
      const text = make('p', 'tk-room-text');
      const say = () => {
        const at = hover ?? now.room;
        const room = layout.rooms[at];
        text.replaceChildren();
        if (!room) return;
        text.append(make('strong', '', room.name), document.createTextNode(` ${room.text}`));
      };
      for (const row of roomRows(layout) ?? [layout.rooms.map((_, at) => at)]) {
        const line = make('div', 'tk-row');
        for (const at of row) {
          const room = layout.rooms[at];
          const here = at === now.room;
          const element = button(`tk-room${here ? ' here' : ''}${next.has(at) ? ' next' : ''}`, room.name, `room:${at}`, () => { picking = false; hover = null; act('room', { room: at, layout }); });
          element.disabled = !next.has(at);
          element.title = room.text;
          if (here) element.setAttribute('aria-current', 'step');
          element.addEventListener('pointerenter', () => { hover = at; say(); });
          element.addEventListener('pointerleave', () => { hover = null; say(); });
          line.append(element);
        }
        map.append(line);
      }
      say();
      box.append(map, text);
      if (picking) box.append(make('p', 'tk-hint tk-pick', 'Pick a room.'));
    }
    const buttons = make('div', 'tk-actions');
    buttons.append(button('tk-act primary', 'Venture', 'venture', () => venture()), button('tk-act', 'Complete', 'complete', () => { picking = false; act('complete'); }), button('tk-act', 'Leave', 'leave', () => { picking = false; act('leave'); }));
    box.append(buttons);
    return box;
  }

  function initiativeSection(pc, others) {
    const mine = hasInitiative(pc);
    const holder = mine ? null : others.find((other) => Number.isInteger(other.pc?.initiative) && other.pc.initiative > 0);
    const box = section('The Initiative');
    const line = make('div', 'tk-line');
    line.append(make('p', 'tk-hint', mine ? 'You have it. Venture into Undercity at your upkeep.' : holder ? `${holder.name || 'Someone'} has it.` : 'No one has it.'));
    const take = button('tk-act', mine ? 'Venture' : 'Take it', 'initiative', () => takeInitiative(pc));
    line.append(take);
    box.append(line);
    return box;
  }

  function ringSection(pc, now, creatures) {
    const level = ringLevel(pc?.ring);
    const dots = make('span', 'tk-dots');
    dots.setAttribute('aria-label', `Tempted ${level} of ${RING_LEVELS}`);
    for (let at = 0; at < RING_LEVELS; at++) dots.append(make('i', at < level ? 'on' : ''));
    const box = section('The Ring', dots);
    const lines = ringLines();
    if (lines) {
      const list = make('ol', 'tk-ring');
      lines.forEach((ability, at) => list.append(make('li', at < level ? 'on' : '', ability)));
      box.append(list);
    } else box.append(make('p', 'tk-hint', ring === 'failed' ? 'Text not available.' : 'Loading...'));
    const line = make('div', 'tk-line');
    const label = make('label', 'tk-bearer');
    label.append(make('span', '', 'Ring-bearer'));
    const pick = make('select', '');
    pick.dataset.key = 'bearer';
    pick.append(new Option('None', ''));
    for (const creature of creatures) pick.append(new Option(creature.name, creature.uid));
    if (now.bearer && !creatures.some((creature) => creature.uid === now.bearer)) pick.append(new Option('Not on the battlefield', now.bearer));
    pick.value = now.bearer ?? '';
    pick.addEventListener('change', () => act('bearer', pick.value || null));
    pick.addEventListener('blur', () => { if (held) { held = false; draw(); } });
    label.append(pick);
    line.append(label, button('tk-act primary', 'Tempt', 'tempt', () => { act('tempt'); queueMicrotask(() => panel?.querySelector('select[data-key="bearer"]')?.focus()); }));
    box.append(line);
    return box;
  }

  function othersSection(others) {
    const lines = others.map((other) => {
      const now = readTracker(other.tr);
      const parts = [];
      if (now.dungeon) parts.push(`in ${dungeonOf(now.dungeon).name}`);
      if (now.completed) parts.push(`${now.completed} completed`);
      if (Number.isInteger(other.pc?.initiative) && other.pc.initiative > 0) parts.push('the initiative');
      const level = ringLevel(other.pc?.ring);
      if (level) parts.push(`Ring ${level}`);
      if (now.bearer && other.bearerName) parts.push(`bearer ${other.bearerName}`);
      return parts.length ? `${other.name || 'Someone'}: ${parts.join(', ')}` : null;
    }).filter(Boolean);
    if (!lines.length) return null;
    const box = section('Others');
    const list = make('ul', 'tk-others');
    for (const words of lines) list.append(make('li', '', words));
    box.append(list);
    return box;
  }

  function draw() {
    if (!panel) return;
    const focused = document.activeElement?.closest?.('.tracker-window') ? document.activeElement.dataset.key : null;
    const { tr = null, pc = {}, creatures = [], others = [] } = read() ?? {};
    const now = readTracker(tr);
    const head = make('div', 'tk-top');
    const icon = counterIcon('dungeon', 16);
    const title = make('h3', 'tk-title', 'Dungeon and Ring');
    if (icon) title.prepend(icon);
    head.append(title, button('tk-close', '×', 'close', () => close()));
    head.lastChild.setAttribute('aria-label', 'Close');
    panel.replaceChildren(head, dungeonSection(now, pc), initiativeSection(pc, others), ringSection(pc, now, creatures));
    const rest = othersSection(others);
    if (rest) panel.append(rest);
    if (focused) panel.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
    put();
  }
  function put() {
    const at = anchor.getBoundingClientRect();
    const box = panel.getBoundingClientRect();
    const room = document.documentElement;
    panel.style.left = `${Math.max(8, Math.min(at.right - box.width, room.clientWidth - box.width - 8))}px`;
    panel.style.top = `${Math.max(8, Math.min(at.bottom + 6, room.clientHeight - box.height - 8))}px`;
  }

  // Venture into the dungeon: in none, the choice of dungeons (or straight into Undercity for the initiative); in one, the next room when there is only one, else pick one.
  function venture({ undercity = false } = {}) {
    const now = readTracker(read()?.tr);
    if (!panel) open();
    if (!now.dungeon) { if (undercity) act('enter', 'under'); return; }
    const layout = layoutOf(now.dungeon);
    if (!layout) return;
    const next = nextRooms(now.room, layout);
    if (layout.mapped && next.length === 1) { picking = false; act('room', { room: next[0], layout }); return; }
    picking = next.length > 0;
    draw();
  }

  // at: 'dungeon' or 'ring' (a card's "Open dungeon" or "Open the Ring", log entry 491) puts the keyboard on that part
  function focusAt(at) {
    const target = at === 'ring' ? panel?.querySelector('[data-key="tempt"]') : at === 'dungeon' ? panel?.querySelector('[data-key="venture"], [data-key^="enter:"]') : null;
    target?.focus({ preventScroll: true });
  }
  function open(returnFocus = anchor, { at = null } = {}) {
    if (panel) { focusAt(at); return; }
    back = returnFocus;
    for (const [key, value] of layouts) if (value === 'failed') layouts.delete(key); // (a failed load tries again)
    if (ring === 'failed') ring = null;
    panel = make('div', 'tracker-window');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Dungeon, initiative and the Ring');
    document.body.append(panel);
    anchor?.setAttribute('aria-expanded', 'true');
    draw();
    focusAt(at);
    setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
    document.addEventListener('keydown', keys);
  }
  function close() {
    if (!panel) return;
    panel.remove();
    panel = null;
    picking = false;
    hover = null;
    held = false;
    anchor?.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', keys);
  }
  // what the page calls after any change (its own or another player's)
  function update() {
    if (panel && panel.contains(document.activeElement) && document.activeElement.tagName === 'SELECT') { held = true; return; }
    draw();
  }
  anchor?.addEventListener('click', () => (panel ? close() : open()));
  return { open, close, update, isOpen: () => panel !== null, venture };
}
