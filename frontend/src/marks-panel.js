// The controls for counters and the power/toughness change of the selected card on the battlefield, or of every picked one: a typed amount, a kind of counter
// with Add and Remove, and the change for power, toughness or both. Used by the solo table and the live table.
// The panel is built once and kept (so the typed amount and the keyboard focus stay put after a click); `target()` is asked at
// click time for the cards to change: { uid, name }, or a list of them when several are picked (List 9, 2026-12-05: Modify changed only one of the picked cards),
// and `onChange(change, message)` runs change(game) -> game on the page's game.
// The rules for counters are in shared/zones.mjs; a refused change comes back as the page's own error message.
// Until end of turn (Kevin, 2026-12-08, shared/end-of-turn.mjs): with `onEffect(cards, change)` the power and toughness section gets an "Until end of turn" switch. While it is on,
// the same buttons add to the card's effect instead of the lasting change, and a keyword (give or take back) and a short note can be set; Reset ends the effect. change is
// { p?, t?, k?, x? }, or null to end it. effectsOnly: the window for another player's card, with only this section and the switch fixed on.
import { COUNTER_KINDS, COUNTER_WORDS, NUMBER_LIMIT, changeCounter, changeModifier, resetModifier } from '../../shared/zones.mjs';
import { parseAmount } from '../../shared/marks.mjs';
import { EO_KEYWORDS, MAX_EO_NOTE } from '../../shared/end-of-turn.mjs';
import { counterLabel } from '../../shared/counter-catalog.mjs';
import { dragByTitle } from './drag-title.js';

function make(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}

export function mountMarksPanel(container, { target, onChange, say, onEffect = null, effectsOnly = false }) {
  const amountInput = make('input');
  amountInput.id = effectsOnly ? 'marks-amount-theirs' : 'marks-amount';
  amountInput.type = 'text';
  amountInput.inputMode = 'numeric';
  amountInput.autocomplete = 'off';
  amountInput.maxLength = 20;
  amountInput.value = '1';
  const amountLabel = make('label', 'marks-amount', 'Amount ');
  amountLabel.htmlFor = amountInput.id;
  amountLabel.append(amountInput);

  const kindSelect = make('select');
  kindSelect.setAttribute('aria-label', 'Kind of counter');
  for (const kind of COUNTER_KINDS) kindSelect.append(Object.assign(make('option', '', COUNTER_WORDS[kind]), { value: kind }));

  // The cards to change, as a list ([] for none), with the words for them in a message: the card's name, or "3 cards".
  function cardsNow() {
    const got = target();
    const cards = (Array.isArray(got) ? got : [got]).filter(Boolean);
    return { cards, words: cards.length === 1 ? cards[0].name : `${cards.length} cards` };
  }
  const eachCard = (cards, change) => (game) => cards.reduce((next, card) => change(next, card.uid), game);
  // Reads the amount and the cards; says why and returns null when either is no good.
  function read() {
    const { cards, words } = cardsNow();
    if (!cards.length) { say('Select a card on the battlefield first.', true); return null; }
    const amount = parseAmount(amountInput.value);
    if (amount === null) { say(`The amount must be a whole number from 1 to ${NUMBER_LIMIT.toLocaleString('en-US')}.`, true); return null; }
    return { cards, words, amount };
  }
  const number = (value) => value.toLocaleString('en-US');

  // A button whose words for a screen reader (and the tests) are `label`, showing `shown` (a short "+" or "Add") when given.
  function button(label, className, run, shown = label) {
    const element = make('button', className, shown);
    element.type = 'button';
    if (shown !== label) element.setAttribute('aria-label', label);
    element.addEventListener('click', run);
    return element;
  }
  const counterButton = (label, sign, shown) => button(label, sign > 0 ? 'marks-add' : 'secondary', () => {
    const got = read();
    if (!got) return;
    const kind = kindSelect.value;
    const word = COUNTER_WORDS[kind];
    onChange(eachCard(got.cards, (game, uid) => changeCounter(game, uid, kind, sign * got.amount)), `${sign > 0 ? 'Added' : 'Removed'} ${number(got.amount)} ${word} counter${got.amount === 1 ? '' : 's'} ${sign > 0 ? 'to' : 'from'} ${got.cards.length > 1 ? 'each of ' : ''}${got.words}.`);
  }, shown);
  const changeButton = (label, parts, sign) => button(label, 'secondary marks-step', () => {
    const got = read();
    if (!got) return;
    if (eotOn()) { onEffect(got.cards, { ...(parts.includes('power') ? { p: sign * got.amount } : {}), ...(parts.includes('toughness') ? { t: sign * got.amount } : {}) }); return; }
    onChange(eachCard(got.cards, (game, uid) => parts.reduce((next, part) => changeModifier(next, uid, part, sign * got.amount), game)), `${got.words}: ${parts.length === 2 ? 'power and toughness' : parts[0]} ${sign > 0 ? 'up' : 'down'} by ${number(got.amount)}.`);
  }, sign > 0 ? '+' : '−');

  // (the redesign, step 5: labeled sections instead of a loose row of buttons)
  const head = make('div', 'marks-head');
  head.append(make('span', 'marks-title', effectsOnly ? 'Until end of turn' : 'Modify'));
  const label = (words) => make('p', 'marks-label', words);

  const counters = make('div', 'marks-line');
  counters.setAttribute('role', 'group');
  counters.setAttribute('aria-label', 'Counters on the selected card');
  counters.append(kindSelect, counterButton('Add counters', 1, 'Add'), counterButton('Remove counters', -1, 'Remove'));

  const changes = make('div', 'marks-pt');
  changes.setAttribute('role', 'group');
  changes.setAttribute('aria-label', 'Power and toughness change of the selected card (not counters)');
  for (const [words, parts] of [['Power', ['power']], ['Toughness', ['toughness']], ['Both', ['power', 'toughness']]]) {
    changes.append(make('span', 'marks-pt-name', words), changeButton(`${words} -`, parts, -1), changeButton(`${words} +`, parts, 1));
  }
  const reset = button('Reset change', 'secondary marks-reset', () => {
    const { cards, words } = cardsNow();
    if (!cards.length) { say('Select a card on the battlefield first.', true); return; }
    if (eotOn()) { onEffect(cards, null); return; }
    onChange(eachCard(cards, resetModifier), `Reset the power and toughness change of ${words} (counters stay).`);
  }, 'Reset');

  // until end of turn: the switch, then a keyword to give or take back and a note, shown while it is on
  const eotBox = make('input');
  eotBox.type = 'checkbox';
  eotBox.id = effectsOnly ? 'marks-eot-theirs' : 'marks-eot';
  eotBox.checked = effectsOnly;
  eotBox.disabled = effectsOnly;
  const eotSwitch = make('label', 'marks-eot-switch');
  eotSwitch.htmlFor = eotBox.id;
  eotSwitch.append(eotBox, ' Until end of turn');
  const eotOn = () => Boolean(onEffect) && eotBox.checked;
  const keywordSelect = make('select');
  keywordSelect.setAttribute('aria-label', 'Keyword until end of turn');
  for (const key of EO_KEYWORDS) keywordSelect.append(Object.assign(make('option', '', counterLabel(key)), { value: key }));
  const giveButton = button('Give or take back the keyword until end of turn', 'secondary marks-give', () => {
    const { cards } = cardsNow();
    if (!cards.length) { say('Select a card on the battlefield first.', true); return; }
    onEffect(cards, { k: keywordSelect.value });
  }, 'Give');
  const noteInput = make('input');
  noteInput.type = 'text';
  noteInput.maxLength = MAX_EO_NOTE;
  noteInput.placeholder = 'Note, like Can\u2019t block';
  noteInput.setAttribute('aria-label', 'Note until end of turn');
  noteInput.autocomplete = 'off';
  const setNote = () => { const { cards } = cardsNow(); if (!cards.length) { say('Select a card on the battlefield first.', true); return; } onEffect(cards, { x: noteInput.value }); noteInput.value = ''; };
  noteInput.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); setNote(); } });
  const keywordLine = make('div', 'marks-line marks-eot-line');
  keywordLine.append(keywordSelect, giveButton);
  const noteLine = make('div', 'marks-line marks-eot-line');
  noteLine.append(noteInput, button('Set the note until end of turn', 'secondary', setNote, 'Set'));
  const ptHead = make('div', 'marks-label-row');
  ptHead.append(label('Power and toughness'));
  if (onEffect) ptHead.append(eotSwitch);
  const counterPart = make('div', 'marks-section'); counterPart.append(label('Counters'), counters);
  const ptPart = make('div', 'marks-section'); ptPart.append(ptHead, changes, reset, keywordLine, noteLine);
  const showEot = () => {
    const on = eotOn();
    ptPart.classList.toggle('eot', on);
    keywordLine.hidden = !on;
    noteLine.hidden = !on;
    reset.textContent = on ? 'End effect' : 'Reset';
    reset.setAttribute('aria-label', on ? 'End the effect until end of turn' : 'Reset change');
  };
  eotBox.addEventListener('change', showEot);
  showEot();
  container.replaceChildren(...(effectsOnly ? [head, amountLabel, ptPart] : [head, amountLabel, counterPart, ptPart]));
  dragByTitle(container, head); // (its title drags it, like the number box: entry 412; the page then leaves it where it was put)
}
