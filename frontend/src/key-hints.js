// The Keys box (from the tutorial, log entry 548; on the tables 2026-12-17, Kevin: bring the tutorial's additions to the live tables): the player's own keys for the most used
// actions, each key in its cap with plain words beside it. The tables put it at the foot of the stack window (it shows only when the window has room: styles/game-shell.css),
// and Settings > General has a switch for it. The tutorial draws its own box in the side panel with the same lines plus "Enter: Do the step".
import { keybinds } from './keybinds.js';
import { makeSafeStore } from './safe-store.js';
import { isMacPlatform, platformText } from '../../shared/platform-keys.mjs';

const store = makeSafeStore();
export const KEY_HINTS_KEY = 'overloaded.keyHints'; // 'off' hides the box on the tables; anything else shows it
const mac = isMacPlatform(globalThis.navigator);

// The lines, [key, words]: the first key of each action as the player set it, the big picture key as their Hold or Toggle choice. `doStep` adds the tutorial's Enter line;
// `attack: false` leaves Attack out (the solo table has no combat).
export function keyHintLines({ doStep = false, attack = true, chat = false } = {}) {
  const toggle = store.get('overloaded.altMode') === 'toggle';
  const keyOf = (id) => keybinds.labels(id).filter(Boolean)[0] ?? '';
  return [
    [platformText('Alt', mac), toggle ? 'Enlarge card (press)' : 'Enlarge card (hold)'],
    ['Right-click', 'Card menu'],
    ...(doStep ? [['Enter', 'Do the step']] : []),
    [keyOf('tap'), 'Tap / untap'],
    ...(attack ? [[keyOf('attack'), 'Attack']] : []),
    [keyOf('nextPhase'), 'Next step'],
    [keyOf('view'), 'Details'],
    ...(chat && keyOf('chat') ? [[`Hold ${keyOf('chat')}`, 'Quick chat']] : []), // (the chat wheel, live table only, 2026-12-17)
  ].filter(([key]) => key);
}

// Fills a <dl> with the lines.
export function fillKeyList(list, lines) {
  list.replaceChildren(...lines.flatMap(([key, words]) => {
    const term = document.createElement('dt');
    const cap = document.createElement('kbd');
    cap.textContent = key;
    term.append(cap);
    const line = document.createElement('dd');
    line.textContent = words;
    return [term, line];
  }));
}

export const keyHintsOn = () => store.get(KEY_HINTS_KEY) !== 'off';

// The tables' box: <div class="key-hints"> with a title and the list, kept up to date when the keys or the picture choice change. Returns the element.
export function makeKeyHints({ attack = true, chat = false } = {}) {
  const box = document.createElement('div');
  box.className = 'key-hints';
  box.setAttribute('role', 'note');
  box.setAttribute('aria-label', 'Keys');
  const title = document.createElement('p');
  title.className = 'key-hints-title';
  title.textContent = 'Keys';
  const list = document.createElement('dl');
  box.append(title, list);
  const draw = () => fillKeyList(list, keyHintLines({ attack, chat }));
  draw();
  keybinds.onChange(draw);
  document.addEventListener('change', (event) => { if (event.target?.id === 'alt-mode-pick') draw(); }); // (the Big card picture choice in Settings)
  box.hidden = !keyHintsOn();
  return box;
}

// The switch in Settings > General: "Key hints", on by default. onChange(on) is called after a change.
export function mountKeyHintsSetting(host, { onChange = () => {} } = {}) {
  if (!host) return;
  const label = document.createElement('label');
  label.className = 'key-hints-setting';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = 'key-hints-on';
  box.checked = keyHintsOn();
  box.addEventListener('change', () => { store.set(KEY_HINTS_KEY, box.checked ? 'on' : 'off'); onChange(box.checked); });
  label.append(box, ' Key hints');
  host.append(label);
}
