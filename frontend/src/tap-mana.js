// Mana from tapping a land (Kevin, 2026-12-09: "Work on adding the tapping land adds to mana tracker"; he chose lands only, and a small color picker for a land that can make
// more than one kind; log entry 485). After each of my own moves and each Undo the page passes the game before and after (seen): a land of mine that the move tapped adds its mana
// to the mana box (src/mana-pool.js add), and a land it untapped takes back what its tap added this turn (an Undo, or a land tapped by mistake). What a land makes comes from the
// card list (mn and bmn, shared/land-mana.mjs); a land the list can't read (Gaea's Cradle) adds nothing, and the box is still there to add by hand.
// A land that can make more than one kind shows a small picker above the card: a press (or its number key) adds that mana; Esc or a press elsewhere adds none.
// Settings, Cards: "Tapping lands adds mana" (on by default, kept in this browser under overloaded.landMana). Only for me: nothing is saved or sent.
import { manaChoicesFor, manaCounts, manaWords, tapChanges } from '../../shared/land-mana.mjs';
import { manaNode } from './mana-pips.js';

const KEY = 'overloaded.landMana';
export function landManaOn() { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } }
export function mountLandManaSetting(host) {
  if (!host) return;
  const label = document.createElement('label');
  const box = Object.assign(document.createElement('input'), { type: 'checkbox', id: 'land-mana', checked: landManaOn() });
  box.addEventListener('change', () => { try { localStorage.setItem(KEY, box.checked ? 'on' : 'off'); } catch { /* (blocked storage: the default stays) */ } });
  label.append(box, ' Tapping lands adds mana');
  host.append(label);
}

const symbols = (choice) => [...choice].map((letter) => `{${letter}}`).join('');

// pool: the mana box (add, take). info(card): what the card list knows of a card (its mn and bmn). cardOf(uid): my card's element on the battlefield, or null.
export function mountTapMana({ pool, info, cardOf }) {
  const added = new Map(); // uid: the choice its tap added, this turn
  let turnSeen;
  const waiting = []; // { card, choices }: lands a picker still has to ask about, in the order they were tapped
  let picker = null;

  const give = (card, choice) => { if (pool.add(manaCounts(choice))) added.set(card.uid, choice); };
  function close() {
    picker?.remove();
    picker = null;
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', keys, true);
  }
  function outside(event) { if (picker && !picker.contains(event.target)) { close(); next(); } }
  function keys(event) {
    if (!picker) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); next(); return; }
    const buttons = [...picker.querySelectorAll('button')];
    const number = /^[1-9]$/.test(event.key) ? Number(event.key) : 0;
    if (number && number <= buttons.length) { event.preventDefault(); event.stopPropagation(); buttons[number - 1].click(); }
  }
  function open(card, choices, element) {
    picker = document.createElement('div');
    picker.className = 'tap-mana-pick';
    picker.dataset.uid = card.uid;
    picker.setAttribute('role', 'group');
    picker.setAttribute('aria-label', `Mana from ${card.n ?? 'this land'}`);
    choices.forEach((choice, index) => {
      const button = Object.assign(document.createElement('button'), { type: 'button', className: 'tap-mana-choice' });
      button.dataset.choice = choice;
      button.title = `Add ${manaWords(choice)} (${index + 1})`;
      button.setAttribute('aria-label', `Add ${manaWords(choice)}`);
      button.append(manaNode(symbols(choice)));
      button.addEventListener('click', () => { give(card, choice); close(); next(); });
      picker.append(button);
    });
    document.body.append(picker);
    const box = element.getBoundingClientRect();
    const width = picker.offsetWidth;
    const height = picker.offsetHeight;
    const left = Math.max(8, Math.min(window.innerWidth - width - 8, box.left + box.width / 2 - width / 2));
    const above = box.top - height - 8;
    picker.style.left = `${Math.round(left)}px`;
    picker.style.top = `${Math.round(above >= 8 ? above : Math.min(window.innerHeight - height - 8, box.bottom + 8))}px`;
    picker.querySelector('button')?.focus({ preventScroll: true });
    setTimeout(() => { if (picker) document.addEventListener('pointerdown', outside, true); }, 0); // (not the press that tapped the land)
    document.addEventListener('keydown', keys, true);
  }
  function next() {
    while (waiting.length && !picker) {
      const { card, choices } = waiting.shift();
      const element = cardOf(card.uid);
      if (element) open(card, choices, element); // (a land that left the battlefield meanwhile is skipped)
    }
  }

  return {
    seen(before, after) {
      if (!before || !after) return;
      const turn = after.turn ?? null;
      if (turn !== turnSeen) { turnSeen = turn; added.clear(); } // (a new turn: what was tapped last turn is not taken back)
      const { tapped, untapped } = tapChanges(before.zones?.battlefield, after.zones?.battlefield);
      for (const uid of untapped) {
        const choice = added.get(uid);
        if (choice) { pool.take(manaCounts(choice)); added.delete(uid); }
        for (let at = waiting.length - 1; at >= 0; at--) if (waiting[at].card.uid === uid) waiting.splice(at, 1);
        if (picker?.dataset.uid === uid) close();
      }
      if (landManaOn()) {
        for (const card of tapped) {
          const choices = manaChoicesFor(info(card), card.turned === true);
          if (choices.length === 1) give(card, choices[0]);
          else if (choices.length > 1) waiting.push({ card, choices });
        }
      }
      next();
    },
  };
}
