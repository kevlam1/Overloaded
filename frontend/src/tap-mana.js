// Mana from tapping a land (Kevin, 2026-12-09: "Work on adding the tapping land adds to mana tracker"; he chose lands only, and a small color picker for a land that can make
// more than one kind; log entry 485). After each of my own moves and each Undo the page passes the game before and after (seen): a land of mine that the move tapped adds its mana
// to the mana box (src/mana-pool.js add), and a land it untapped takes back what its tap added this turn (an Undo, or a land tapped by mistake). What a land makes comes from the
// card list (mn and bmn, shared/land-mana.mjs); a land the list can't read (Gaea's Cradle) adds nothing, and the box is still there to add by hand.
// A land that can make more than one kind shows a small picker above the card: a press (or its number key) adds that mana; Esc or a press elsewhere adds none.
// Settings, Cards: "Tapping lands adds mana" (on by default, kept in this browser under overloaded.landMana). Only for me: nothing is saved or sent.
import { manaChoicesFor, manaCounts, manaWords, tapChanges, arcPlaces, manaPickSize } from '../../shared/land-mana.mjs';
import { effectsMoving } from './vfx.js';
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
  let follow = 0; // the frame that keeps the picker on its land (log entry 495)
  function close() {
    cancelAnimationFrame(follow);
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
  // The picker (Kevin, 2026-12-09, log entry 492: "only the mana symbols", "more animation, bouncier, and more of an arc the more options there are", with the essence of the tap
  // animation): no box, only the symbols, fanned in an arc above the land (below it when the land is near the top), springing out of the card one after another with an
  // overshoot, a bigger bounce under the pointer, and the one picked hopping up as the rest drop back. Reduced motion or Effects off: they simply appear in place.
  function open(card, choices, element) {
    picker = document.createElement('div');
    picker.className = 'tap-mana-pick';
    picker.dataset.uid = card.uid;
    picker.setAttribute('role', 'group');
    picker.setAttribute('aria-label', `Mana from ${card.n ?? 'this land'}`);
    const moving = effectsMoving();
    const buttons = choices.map((choice, index) => {
      const button = Object.assign(document.createElement('button'), { type: 'button', className: 'tap-mana-choice' });
      button.dataset.choice = choice;
      button.title = `Add ${manaWords(choice)} (${index + 1})`;
      button.setAttribute('aria-label', `Add ${manaWords(choice)}`);
      const symbol = document.createElement('span');
      symbol.className = 'tap-mana-symbol';
      symbol.dataset.glow = choice[0]; // (its own color's glow, log entry 496: the first color of a choice like GU)
      symbol.append(manaNode(symbols(choice)));
      button.append(symbol);
      button.addEventListener('click', () => pick(card, choice, button));
      picker.append(button);
      return button;
    });
    document.body.append(picker);
    const places = place(picker, element);
    // (Kevin, log entry 495: "the mana symbols follow me instead of staying where they are") a zoom or a pan of the board while the picker is open moves and sizes it with
    // the land, every frame, until it closes
    let last = '';
    const track = () => {
      if (!picker || picker.dataset.uid !== card.uid) return;
      const now = cardOf(card.uid);
      const box = now?.getBoundingClientRect();
      const key = box ? [box.left, box.top, box.width, box.height].map(Math.round).join() : '';
      if (box && key !== last) { last = key; place(picker, now); }
      follow = requestAnimationFrame(track);
    };
    follow = requestAnimationFrame(track);
    // (the button sits at its place, which follows the land; only the symbol inside springs out to it from the land's middle, so a zoom during the spring still lands right)
    if (moving) buttons.forEach((button, index) => {
      const { x, y } = places[index];
      button.querySelector('.tap-mana-symbol').animate([
        { transform: `translate(${-x}px, ${-y}px) scale(0.2)`, opacity: 0 },
        { transform: `translate(${x * 0.12}px, ${y * 0.12}px) scale(1.18)`, opacity: 1, offset: 0.62 },
        { transform: `translate(${x * -0.03}px, ${y * -0.03}px) scale(0.96)`, offset: 0.84 },
        { transform: 'none', opacity: 1 },
      ], { duration: 520, delay: index * 45, easing: 'cubic-bezier(.34, 1.15, .4, 1)', fill: 'backwards' });
    });
    buttons[0]?.focus({ preventScroll: true });
    setTimeout(() => { if (picker) document.addEventListener('pointerdown', outside, true); }, 0); // (not the press that tapped the land)
    document.addEventListener('keydown', keys, true);
  }
  // Where the picker sits: on the land's middle as it shows now, its symbols sized from the land and set in an arc (shared/land-mana.mjs), the whole arc moved back onto
  // the screen when the land is near an edge (a land at the far left once lost its first symbols off the side). Returns the places.
  function place(holder, element) {
    const box = element.getBoundingClientRect();
    const middle = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    const size = manaPickSize(box);
    const buttons = [...holder.querySelectorAll('.tap-mana-choice')];
    const places = arcPlaces(buttons.length, middle, box, size);
    const edge = 30;
    middle.x += Math.max(0, edge - (middle.x + Math.min(...places.map((at) => at.x)))) - Math.max(0, middle.x + Math.max(...places.map((at) => at.x)) - (window.innerWidth - edge));
    holder.style.setProperty('--pick-size', `${size}px`);
    holder.style.left = `${Math.round(middle.x)}px`;
    holder.style.top = `${Math.round(middle.y)}px`;
    buttons.forEach((button, index) => {
      Object.assign(button.dataset, { x: String(places[index].x), y: String(places[index].y) });
      button.style.setProperty('--x', `${places[index].x}px`);
      button.style.setProperty('--y', `${places[index].y}px`);
    });
    return places;
  }
  // A choice: the mana goes in at once; the picked symbol hops up and fades while the others drop back into the card, then the picker goes (at once without motion).
  function pick(card, choice, chosen) {
    give(card, choice);
    const leaving = picker;
    if (!leaving || !effectsMoving()) { close(); next(); return; }
    cancelAnimationFrame(follow);
    picker = null; // (the next land may ask at once; this one only finishes its exit)
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', keys, true);
    leaving.classList.add('leaving');
    leaving.setAttribute('aria-hidden', 'true'); // (only its exit is left to play)
    const ends = [...leaving.querySelectorAll('.tap-mana-choice')].map((button) => {
      const x = Number(button.dataset.x); const y = Number(button.dataset.y);
      const at = (lift) => `translate(calc(-50% + ${x}px), calc(-50% + ${y - lift}px))`;
      return button === chosen
        ? button.animate([{ transform: `${at(0)} scale(1)`, opacity: 1 }, { transform: `${at(26)} scale(1.35)`, opacity: 1, offset: 0.45 }, { transform: `${at(40)} scale(0.9)`, opacity: 0 }], { duration: 380, easing: 'cubic-bezier(.34, 1.15, .4, 1)', fill: 'forwards' }).finished
        : button.animate([{ transform: `${at(0)} scale(1)`, opacity: 1 }, { transform: 'translate(-50%, -50%) scale(0.2)', opacity: 0 }], { duration: 260, easing: 'cubic-bezier(.5, 0, .75, 0)', fill: 'forwards' }).finished;
    });
    Promise.allSettled(ends).then(() => leaving.remove());
    next();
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
