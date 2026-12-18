// The "resting hand" setting (Kevin, 2026-11-17): how much of a card shows when the hand is lowered and the pointer is away. A slider in Settings, from 20% to 100% of a card showing (50% to start),
// kept in this browser. The rules are in shared/hand-rest.mjs. restHidden() is what the hand asks for each time it is laid out: the share of a card's height that is below the bottom edge of the window.
import { makeSafeStore } from './safe-store.js';
import { REST_KEY, MIN_REST_VISIBLE, MAX_REST_VISIBLE, REST_STEP, readRestVisible, writeRestVisible, restHiddenShare, restWords, cappedRestHidden } from '../../shared/hand-rest.mjs';

const store = makeSafeStore();
let visible = readRestVisible(store.get(REST_KEY));

export const restHidden = () => restHiddenShare(visible);
// The same, capped for small hand cards (shared/hand-rest.mjs cappedRestHidden): what the tables' hands use, so a hovered card never leaves the pointer in a short window.
// container: the #hand element. The cards' height is a hand card's own height (offsetHeight: the fan's turns and lifts and the view's card size are not transforms), as
// src/hand-view.js measures it for the drop; with no card in the hand the setting stands. (The first version measured the hand's box, as the tutorial's does: on the tables the
// box is not a card plus 2.8rem, and Grid view's 150% cards read as small, so the resting hand rose to 86% showing; the seats live check caught it.)
export function restHiddenIn(container) {
  return () => {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    return cappedRestHidden(restHiddenShare(visible), container?.querySelector(':scope > .card')?.offsetHeight ?? 0, rem);
  };
}

// Draws the slider into `host` (an empty element). onChange() is called after each change, so the hand can be laid out again at once. The slider is drawn like the Sound one (the style sheet
// gives .sound-settings sliders explicit colours, because the browser's own slider looked different in every browser).
export function mountHandRestSetting(host, { onChange = () => {} } = {}) {
  if (!host) return;
  const group = document.createElement('div');
  group.className = 'sound-settings hand-rest-settings';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Resting hand');

  const label = document.createElement('label');
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.id = 'hand-rest';
  slider.min = String(MIN_REST_VISIBLE);
  slider.max = String(MAX_REST_VISIBLE);
  slider.step = String(REST_STEP);
  slider.value = String(visible);
  slider.setAttribute('aria-label', 'How much of a card shows when the hand is resting');
  const words = document.createElement('output');
  words.id = 'hand-rest-words';
  words.htmlFor = 'hand-rest';
  words.textContent = restWords(visible);
  label.append('Resting hand ', slider, ' ', words);

  slider.addEventListener('input', () => {
    visible = readRestVisible(slider.value);
    words.textContent = restWords(visible);
    store.set(REST_KEY, writeRestVisible(visible));
    onChange();
  });
  group.append(label);
  host.replaceChildren(group);
}
