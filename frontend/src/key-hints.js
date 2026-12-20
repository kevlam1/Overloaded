// The Keys lines (from the tutorial, log entry 548): the player's own keys for the most used actions, each key in its cap with plain words beside it. Lessons and puzzles show
// them in their own Keys section of the right column (tutorial.js). The tables had a Keys box at the foot of the stack window from 2026-12-17 until log entry 602, when the
// window went (Kevin: on the tables the keys are in Settings > Keybinds).
import { keybinds } from './keybinds.js';
import { makeSafeStore } from './safe-store.js';
import { isMacPlatform, platformText } from '../../shared/platform-keys.mjs';

const store = makeSafeStore();
const mac = isMacPlatform(globalThis.navigator);

// The lines, [key, words]: the first key of each action as the player set it, the big picture key as their Hold or Toggle choice. `doStep` adds the tutorial's Enter line.
export function keyHintLines({ doStep = false } = {}) {
  const toggle = store.get('overloaded.altMode') === 'toggle';
  const keyOf = (id) => keybinds.labels(id).filter(Boolean)[0] ?? '';
  return [
    [platformText('Alt', mac), toggle ? 'Enlarge card (press)' : 'Enlarge card (hold)'],
    ['Right-click', 'Card menu'],
    ...(doStep ? [['Enter', 'Do the step']] : []),
    [keyOf('tap'), 'Tap / untap'],
    [keyOf('attack'), 'Attack'],
    [keyOf('nextPhase'), 'Next step'],
    [keyOf('view'), 'Details'],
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
