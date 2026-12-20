// Docks for the table's tools (Kevin, 2026-11-23): the game history and the action bar can sit in a dock instead of floating, like windows snapped side by side. A dock is a column on
// the page; the tools in it are stacked top to bottom. (The stack window was one of the tools until log entry 602: the stack floats over the table now, src/stack-float.js.)
// The page picks the layout (layout(mode)). Since the redesign (Kevin, 2026-11-24, direction B) there is one dock, the RAIL on the right: 'grid' (Grid view) holds the Players section, the history
// and your console; 'focus' (Sidebar view, the Focus Table) holds the same; 'solo' all but the Players section; 'none' has no docks (no game yet). Which tools are in which dock, in which order, is kept in the browser for each layout.
// A floating tool (src/floating-bar.js) asks this module, through dockingFor(name), where a drag would land: over a dock, a line shows the place, and letting go docks it there; anywhere else it floats.

const TOOLS = ['players', 'history', 'keys', 'bar']; // (a stored layout that still names 'stack' reads without it: readDockLayout keeps only these. 'keys': the Keys section of lessons and puzzles)
const DOCKS = { grid: ['rail'], focus: ['rail'], solo: ['rail'], none: [] };
const DEFAULTS = { grid: { rail: ['players', 'history', 'bar'] }, focus: { rail: ['players', 'history', 'keys', 'bar'] }, solo: { rail: ['history', 'bar'] } }; // (a page without one of these tools has it left out: layout(); solo: no Players section; 2026-11-25: the console is in the rail in every view, since floating it covered the hand)

// A stored layout, read strictly: only known docks and tools, each tool once. Anything else gives the default. (The stack was always docked until it got a handle, 2026-11-26 feedback.) `float` lists the tools
// the player dragged out on purpose; a tool in no list (one added to the page after the layout was saved) goes where the default puts it.
export function readDockLayout(mode, raw) {
  const fallback = DEFAULTS[mode] ? structuredClone(DEFAULTS[mode]) : {};
  if (!DOCKS[mode] || DOCKS[mode].length === 0) return {};
  const known = TOOLS.filter((tool) => Object.values(fallback).some((list) => list.includes(tool))); // (the tools this layout has: the solo table has no Players section)
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
  const seen = new Set();
  const out = {};
  for (const dock of DOCKS[mode]) {
    const list = Array.isArray(raw[dock]) ? raw[dock] : [];
    out[dock] = list.filter((tool) => known.includes(tool) && !seen.has(tool) && seen.add(tool));
  }
  out.float = (Array.isArray(raw.float) ? raw.float : []).filter((tool) => known.includes(tool) && !seen.has(tool) && seen.add(tool));
  for (const tool of known) {
    if (seen.has(tool)) continue;
    if (fallback.float?.includes(tool)) { out.float.push(tool); continue; } // (its default is to float)
    const dock = DOCKS[mode].find((name) => fallback[name]?.includes(tool)) ?? DOCKS[mode][0];
    const after = (fallback[dock] ?? []).slice(0, (fallback[dock] ?? []).indexOf(tool)); // (in its default place among the tools that are there)
    const index = out[dock].reduce((at, name, i) => (after.includes(name) ? i + 1 : at), 0);
    out[dock].splice(index, 0, tool);
  }
  return out;
}

// What is kept in the browser (`overloaded.toolDocks`): ONE JSON text with a layout per mode. The store keeps only text (src/safe-store.js), so the layouts are written with JSON.stringify and read back
// strictly; damaged text reads as nothing stored (Kevin, 2026-11-24: an object was passed before, which stored "[object Object]" and kept nothing).
export function readDockStore(text) {
  if (typeof text !== 'string' || !text) return {};
  try { const all = JSON.parse(text); return all && typeof all === 'object' && !Array.isArray(all) ? all : {}; } catch { return {}; }
}
// The heights a player gave the tools of a dock by dragging their bottom edge (Kevin, 2026-11-28), kept as `overloaded.dockHeights`: { history?: px }, each a whole number from
// MIN_HEIGHT to MAX_HEIGHT; anything else is dropped.
export const RESIZABLE = ['history'];
export const MIN_HEIGHT = 60;
export const MAX_HEIGHT = 2000;
export function readDockHeights(text) {
  const all = readDockStore(text);
  return Object.fromEntries(RESIZABLE.filter((name) => Number.isInteger(all[name]) && all[name] >= MIN_HEIGHT && all[name] <= MAX_HEIGHT).map((name) => [name, all[name]]));
}
export function writeDockStore(text, mode, lists) { return JSON.stringify({ ...readDockStore(text), [mode]: lists }); }

// elements: { players?, history, keys?, bar } (the tools' root elements; the solo table has no players, and only lessons and puzzles have keys, Kevin 2026-12-19); onFloat(name): a tool left a dock and floats again (place it); store: safe browser storage.
export function createToolDocks({ elements, onFloat = () => {}, store = null, key = 'overloaded.toolDocks' }) {
  const host = elements.bar.parentElement;
  const names = TOOLS.filter((name) => elements[name]);
  const home = Object.fromEntries(names.map((name) => [name, { parent: elements[name].parentElement, next: elements[name].nextSibling }]));
  const docks = {};
  for (const name of ['rail']) {
    const dock = document.createElement('div');
    dock.className = 'tool-dock';
    dock.dataset.dock = name;
    dock.hidden = true;
    host.append(dock);
    docks[name] = dock;
  }
  const line = document.createElement('div'); line.className = 'dock-drop-line'; line.hidden = true;
  // ---- the height of a docked tool (Kevin, 2026-11-28): a handle along its bottom edge; drag it up or down, a double click gives the tool back its own height
  const HEIGHTS_KEY = 'overloaded.dockHeights';
  let heights = readDockHeights(store?.get(HEIGHTS_KEY));
  const handles = new Map(); // name -> the handle element
  const folded = (element) => element.dataset.folded === 'true' || element.dataset.open === 'false';
  function applyHeights() {
    for (const name of RESIZABLE) {
      const element = elements[name];
      if (!element) continue;
      const docked = element.classList.contains('tool-docked');
      const sized = docked && heights[name] !== undefined && !folded(element);
      element.classList.toggle('dock-sized', sized);
      element.style.height = sized ? `${heights[name]}px` : '';
    }
    placeHandles();
  }
  function placeHandles() {
    for (const name of RESIZABLE) {
      const element = elements[name];
      let handle = handles.get(name);
      const dock = element?.classList.contains('tool-docked') ? element.parentElement : null;
      const tools = dock ? [...dock.children].filter((child) => names.some((n) => elements[n] === child)) : [];
      const show = Boolean(dock) && !dock.hidden && !folded(element) && tools.indexOf(element) < tools.length - 1; // (not under the last tool: nothing is below it to give room)
      if (!show) { if (handle) handle.hidden = true; continue; }
      if (!handle) { handle = makeHandle(name); handles.set(name, handle); }
      if (handle.parentElement !== element) element.append(handle); // (inside the tool, along its bottom edge: never a tool of the dock itself)
      handle.hidden = false;
    }
  }
  function makeHandle(name) {
    const handle = document.createElement('div');
    handle.className = 'dock-resize';
    handle.dataset.tool = name;
    handle.title = 'Drag to resize, double-click to reset';
    handle.setAttribute('aria-hidden', 'true');
    handle.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      const element = elements[name];
      const start = { y: event.clientY, h: element.getBoundingClientRect().height };
      handle.classList.add('dragging');
      const move = (e) => {
        const dock = element.parentElement;
        const room = dock.getBoundingClientRect().height - [...dock.children].filter((child) => child !== element && names.some((n) => elements[n] === child)).reduce((sum, child) => sum + Math.min(child.getBoundingClientRect().height, child === elements.stack ? 80 : Infinity), 0);
        heights = { ...heights, [name]: Math.round(Math.max(MIN_HEIGHT, Math.min(start.h + e.clientY - start.y, room, MAX_HEIGHT))) };
        applyHeights();
      };
      const up = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up); handle.classList.remove('dragging'); store?.set(HEIGHTS_KEY, JSON.stringify(heights)); };
      document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up); // (followed on the page, like a floating tool's grip)
    });
    handle.addEventListener('dblclick', () => { const { [name]: _gone, ...rest } = heights; heights = rest; store?.set(HEIGHTS_KEY, JSON.stringify(heights)); applyHeights(); });
    return handle;
  }
  if (typeof MutationObserver === 'function') new MutationObserver(() => applyHeights()).observe(host, { subtree: true, attributes: true, attributeFilter: ['data-folded', 'data-open'] });
  let mode = 'none';
  let lists = {};
  const readAll = () => readDockStore(store?.get(key));

  function goHome(name) {
    const element = elements[name];
    element.classList.remove('tool-docked');
    if (element.parentElement === home[name].parent) return;
    const next = home[name].next;
    home[name].parent.insertBefore(element, next && next.parentElement === home[name].parent ? next : null);
  }
  // every tool where the layout puts it: in its dock in order, or back home (floating)
  function render() {
    for (const [dockName, dock] of Object.entries(docks)) {
      const list = lists[dockName] ?? [];
      dock.hidden = !DOCKS[mode].includes(dockName);
      list.forEach((name, index) => {
        const element = elements[name];
        element.classList.add('tool-docked');
        if (dock.children[index] !== element) dock.insertBefore(element, dock.children[index] ?? null);
      });
    }
    const docked = new Set(Object.entries(lists).filter(([dock]) => dock !== 'float').flatMap(([, list]) => list));
    for (const name of names) if (!docked.has(name) && elements[name].classList.contains('tool-docked')) { goHome(name); onFloat(name); }
    applyHeights();
  }
  function save() { store?.set(key, writeDockStore(store?.get(key), mode, lists)); }

  // Over which dock, and before which tool, a pointer at (x, y) is: { dock, index } or null. The dragged tool itself does not count.
  // Made easier on 2026-11-26 (Kevin: docking the control bar under the stack was hard): the dock reaches DOCK_REACH px past its edges (and down to the window's
  // bottom); a zone at the bottom of the dock that always meant "under everything" was taken out on 2026-11-28 (it hid the place above the control bar).
  const DOCK_REACH = 48;
  const DOCK_REACH_X = 140; // (2026-12-03 feedback: the control bar was confusingly hard to put back; the rail now catches it from further away at its side)
  function over(name, x, y) {
    for (const [dockName, dock] of Object.entries(docks)) {
      if (dock.hidden) continue;
      const box = dock.getBoundingClientRect();
      if (x < box.left - DOCK_REACH_X || x > box.right + DOCK_REACH_X || y < box.top - DOCK_REACH || y > Math.max(box.bottom + DOCK_REACH, window.innerHeight)) continue;
      const others = (lists[dockName] ?? []).filter((tool) => tool !== name);
      let index = others.length;
      // above the middle of a tool: before it (2026-11-28, Kevin: the stack was very hard to put back above the control bar, because the bottom 35% of the rail always meant "at the bottom")
      for (let i = 0; i < others.length; i += 1) { const r = elements[others[i]].getBoundingClientRect(); if (y < r.top + r.height / 2) { index = i; break; } }

      return { dock: dockName, index, others };
    }
    return null;
  }
  function preview(plan) {
    if (!plan) { line.hidden = true; return; }
    const dock = docks[plan.dock];
    if (line.parentElement !== dock) dock.append(line);
    const box = dock.getBoundingClientRect();
    const before = plan.others[plan.index] ? elements[plan.others[plan.index]].getBoundingClientRect() : null;
    const after = plan.index > 0 ? elements[plan.others[plan.index - 1]].getBoundingClientRect() : null;
    const y = before ? before.top - 3 : after ? after.bottom + 1 : box.top + 6;
    line.style.top = `${Math.round(y - box.top)}px`;
    line.hidden = false;
  }

  return {
    layout(next) {
      const wanted = DOCKS[next] ? next : 'none';
      if (wanted === mode) return;
      mode = wanted;
      lists = Object.fromEntries(Object.entries(readDockLayout(mode, readAll()[mode])).map(([dock, list]) => [dock, list.filter((name) => names.includes(name))])); // (only the tools this page has)
      render();
    },
    mode: () => mode,
    // what a floating tool passes to mountFloatingBar({ docking })
    dockingFor(name) {
      return {
        isDocked: () => elements[name].classList.contains('tool-docked'),
        // the drag starts: the tool leaves its dock (the others close up) and floats where it was
        lift() {
          for (const dock of Object.keys(lists)) lists[dock] = lists[dock].filter((tool) => tool !== name);
          lists.float = [...(lists.float ?? []), name]; // (floating on purpose, until it is dropped on a dock)
          goHome(name);
        },
        over: (x, y) => over(name, x, y),
        preview,
        // let go: docked at the plan's place (true), or left floating (false)
        drop(plan) {
          line.hidden = true;
          if (plan) {
            lists.float = (lists.float ?? []).filter((tool) => tool !== name);
            const list = (lists[plan.dock] ?? []).filter((tool) => tool !== name);
            list.splice(Math.min(plan.index, list.length), 0, name);
            lists[plan.dock] = list;
          }
          save();
          render();
          return Boolean(plan);
        },
      };
    },
  };
}
