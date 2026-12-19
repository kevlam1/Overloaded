// Settings rows (Kevin, 2026-12-07: "The way it looks seems a bit dated ... Clean up wordings, text, reorganize how things are in general; improve the ui and ux and clarity").
// Every setting module still builds its own <label> with a word and a control (src/pt-setting.js and the rest); this file only dresses them, each time Settings opens:
//  - the label becomes a row: its name, a short line saying what it does, and the control at the right (.set-row, .set-text, .set-name, .set-hint);
//  - a checkbox is drawn as an on/off switch (.set-switch, CSS only: it is still the same checkbox);
//  - a dropdown with two to four short choices gets a row of segmented buttons (.set-seg). The <select> stays in the page, hidden, and a button sets its value and sends the
//    same "change" event a person would, so every listener and check that uses the select's id still works; a change of the select shows on the buttons.
// It never moves a control out of its label and never changes an id. Running it again changes nothing (each label is marked once it is done).

// The name and the line under it for each control, by the control's id. A control with no entry keeps the word its module wrote, with no line under it.
// (Kevin, 2026-12-07, log entry 459: "go through the wordings in the settings"; the card preview is called the card preview everywhere, never the big picture)
export const SETTING_WORDS = {
  'pile-style': { name: 'Untapped copies', hint: 'How copies of a card on one spot fan out.' },
  'pile-style-tapped': { name: 'Tapped copies', hint: 'The same, for tapped cards.' },
  'attach-side': { name: 'Attachments', hint: 'Where an Aura or Equipment peeks out.' },
  'always-pt': { name: 'Always show P/T', hint: 'Power and toughness on creatures, not only on hover.' },
  'snap-cards': { name: 'Snap to other cards', hint: 'A dragged card lines up with the cards around it.' },
  'attack-taps': { name: 'Attacking taps', hint: 'Attackers tap, except with vigilance.' },
  'land-mana': { name: 'Tapping adds mana', hint: 'Lands, rocks and mana creatures.' },
  'cast-glow': { name: 'Show what I can cast', hint: 'Cards you can pay for glow. Ignores most rules.' },
  'cast-glow-from': { name: 'Count mana from', hint: 'Untapped mana on your board, your mana pool, or both.' }, // (log entry 529)
  'auto-tax': { name: 'Count commander tax', hint: 'Adds to the tax each time your commander leaves the command zone.' },
  'cd-life': { name: 'Commander damage changes life', hint: 'Adding commander damage also takes away life.' },
  'half-turn': { name: 'Half turns (Shared view)', hint: 'Ctrl+Q and Ctrl+E turn the table 180° instead of 90°.' },
  'facing-pick': { name: "Other players' boards", hint: 'How they face you in Grid view.' },
  'turn-clock-on': { name: 'Turn timer', hint: 'Shows how long this turn has taken.' },
  'alt-mode-pick': { name: 'Preview key', hint: 'Hold it over a card, or press to turn previews on and off.' },
  'mulligan-kind': { name: 'Mulligan rule' },
  'theme-pick': { name: 'Theme' },
  'pattern-pick': { name: 'Battlefield pattern', hint: 'The marks on every battlefield.' },
  'mat-opacity': { name: 'Playmat opacity', hint: 'How bright playmats show.' },
  'others-look': { name: 'Others’ sleeves and playmats', hint: 'The pictures other players picked.' },
  'effects-on': { name: 'Effects', hint: 'Animations when a commander is cast and when your hand is sorted.' },
  'commander-sound': { name: 'Commander sound', hint: 'Plays when a commander is cast.' },
  'key-hints-on': { name: 'Key hints', hint: 'Your keys, under the stack.' },
  'marks-pop-on': { name: 'Marks on hover', hint: "A card's counters, beside it." },
  'stack-float-on': { name: 'Stack over the table', hint: 'The stack, big, on the board.' }, // (2026-12-18, src/stack-float.js) // (2026-12-18, src/marks-pop.js) // (2026-12-17, log entries 571 and 573)
  'chat-wheel-large': { name: 'Large chat wheel', hint: 'The quick chat wheel at full size.' }, // (2026-12-17, log entry 573)
  'sound-on': { name: 'Sound' },
  'sound-volume': { name: 'Volume' },
  'hand-rest': { name: 'Lowered hand', hint: 'How much of each card shows when your pointer is away.' },
  'hand-size': { name: 'Card size', hint: 'The size of the cards in your hand.' },
};
// Shorter words for some segmented buttons (the select keeps its own words), by the select's id and the option's value.
export const SEGMENT_WORDS = {
  'pile-style': { diagonal: 'Diagonal', horizontal: 'Left', vertical: 'Up', 'vertical-bottom': 'Down' },
  'pile-style-tapped': { diagonal: 'Diagonal', horizontal: 'Left', 'horizontal-top': 'Right', vertical: 'Up' },
  'alt-mode-pick': { hold: 'Hold', toggle: 'Toggle' },
  'cast-glow-from': { both: 'Both', pool: 'Mana pool', board: 'Board' },
};
const SEGMENT_MAX = 4;
const SEGMENT_LONGEST = 12; // (letters: a choice longer than this keeps the dropdown, unless SEGMENT_WORDS shortens it)

const make = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };

function segmentFor(select) {
  const words = SEGMENT_WORDS[select.id] ?? {};
  const options = [...select.options];
  if (options.length < 2 || options.length > SEGMENT_MAX) return null;
  const labels = options.map((option) => words[option.value] ?? option.textContent.trim());
  if (labels.some((label) => label.length > SEGMENT_LONGEST)) return null;
  const group = make('span', 'set-seg');
  group.setAttribute('role', 'group');
  const buttons = options.map((option, index) => {
    const button = make('button', 'set-seg-button', labels[index]);
    button.type = 'button';
    button.dataset.value = option.value;
    if (labels[index] !== option.textContent.trim()) button.title = option.textContent.trim();
    button.addEventListener('click', (event) => {
      event.preventDefault(); // (inside a label: no click passed on to the hidden select)
      if (select.disabled || select.value === option.value) return;
      select.value = option.value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      sync();
    });
    group.append(button);
    return button;
  });
  function sync() {
    for (const button of buttons) { button.setAttribute('aria-pressed', String(button.dataset.value === select.value)); button.disabled = select.disabled; }
    group.classList.toggle('disabled', select.disabled);
  }
  select.addEventListener('change', sync);
  new MutationObserver(sync).observe(select, { attributes: true, attributeFilter: ['disabled'] }); // (Commander sound is off while Effects is off)
  sync();
  return { group, sync };
}

function tidyLabel(label) {
  const control = label.querySelector('select, input[type="checkbox"], input[type="range"]');
  if (!control) return;
  if (label.dataset.tidy === 'done') { label.__setSync?.(); return; }
  label.dataset.tidy = 'done';
  label.classList.add('set-row');
  if (control.type === 'range') label.classList.add('set-row-slider');
  // the module's own word: the text written straight into the label (not the slider's number)
  const own = [...label.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
  const written = own.map((node) => node.textContent.trim()).join(' ');
  for (const node of own) node.remove();
  const words = SETTING_WORDS[control.id] ?? (control.id.startsWith('help-') ? { hint: 'Shows the help the next time this view opens.' } : {});
  const text = make('span', 'set-text');
  text.append(make('span', 'set-name', words.name ?? written));
  if (words.hint) text.append(make('span', 'set-hint', words.hint));
  label.prepend(text);
  if (control.type === 'checkbox') { control.classList.add('set-switch'); label.append(control); }
  if (control.tagName === 'SELECT') {
    const segment = segmentFor(control);
    if (segment) { control.classList.add('set-seg-select'); control.tabIndex = -1; control.setAttribute('aria-hidden', 'true'); control.after(segment.group); label.__setSync = segment.sync; }
  }
}

// Dresses every setting row inside `root` (the Settings window). Safe to call as often as you like.
export function tidySettings(root) {
  if (!root) return;
  // each row goes into the list that names its control (.set-list[data-holds], in that order); the modules mounted them into .set-sources, which stays hidden
  for (const list of root.querySelectorAll('.set-list[data-holds]')) {
    for (const id of list.dataset.holds.split(' ')) {
      const label = document.getElementById(id)?.closest('label');
      if (label && root.contains(label) && label.parentElement !== list) list.append(label);
    }
  }
  for (const label of root.querySelectorAll('.settings-page label')) {
    if (label.closest('#keybind-settings, #hand-order-settings')) continue; // (these two lists have their own rows already)
    tidyLabel(label);
  }
  // the mulligan's explanation sits under its row as the row's own line
  const tip = root.querySelector('.mulligan-tip');
  if (tip && !tip.closest('.set-row')) { const row = root.querySelector('#mulligan-kind')?.closest('.set-row'); if (row) row.querySelector('.set-text')?.append(tip); }
}
