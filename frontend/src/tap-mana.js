// Mana from tapping a land (Kevin, 2026-12-09: "Work on adding the tapping land adds to mana tracker"; he chose lands only, and a small color picker for a land that can make
// more than one kind; log entry 485). After each of my own moves and each Undo the page passes the game before and after (seen): a land of mine that the move tapped adds its mana
// to the mana box (src/mana-pool.js add), and a land it untapped takes back what its tap added this turn (an Undo, or a land tapped by mistake). What a land makes comes from the
// card list (mn and bmn, shared/land-mana.mjs); a land the list can't read (Gaea's Cradle) adds nothing, and the box is still there to add by hand.
// A land that can make more than one kind shows a small picker above the card: a press (or its number key) adds that mana; Esc or a press elsewhere adds none.
// Settings, Cards: "Tapping adds mana" (was "Tapping lands adds mana" before log entry 505; on by default, kept in this browser under overloaded.landMana). Only for me: nothing is saved or sent.
import { manaSourceOf, manaCounts, manaWords, tapChanges, arcPlaces, manaPickSize, payGeneric } from '../../shared/land-mana.mjs';
import { effectsMoving } from './vfx.js';
import { manaNode } from './mana-pips.js';

const KEY = 'overloaded.landMana';
export function landManaOn() { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } }
export function mountLandManaSetting(host) {
  if (!host) return;
  const label = document.createElement('label');
  const box = Object.assign(document.createElement('input'), { type: 'checkbox', id: 'land-mana', checked: landManaOn() });
  box.addEventListener('change', () => { try { localStorage.setItem(KEY, box.checked ? 'on' : 'off'); } catch { /* (blocked storage: the default stays) */ } });
  label.append(box, ' Tapping adds mana');
  host.append(label);
}

const symbols = (choice) => [...choice].map((letter) => `{${letter}}`).join('');


// Since log entry 505 (Kevin: "sure" to the plan of entry 504) mana rocks, mana creatures and the Treasure and Powerstone tokens too (shared/land-mana.mjs manaSourceOf): a rock adds
// like a land, paying a generic cost (a Signet's {1}) from the box first; a mana creature asks with a No mana button, only when it is the one creature a move tapped (several at
// once are attacking), and a summoning sick one adds none; a card tapped by an attack (ignore) never adds; a Treasure is sacrificed (onSacrifice, joined to its tap's Undo).
// pool: the mana box (add, take, pool). info(card): what the card list knows of a card (mn, bmn, mk, ms, t). cardOf(uid): my card's element on the battlefield, or null.
// say(words): the status line. onSacrifice(uid): the page puts that card in the graveyard as part of the move that tapped it.
export function mountTapMana({ pool, info, cardOf, say = () => {}, onSacrifice = () => {} }) {
  const added = new Map(); // uid: { choice, paid } what its tap added this turn, and what it paid from the box
  let ignoring = new Set(); // uids the next move taps for an attack: no mana
  let turnSeen;
  const waiting = []; // { card, source, optional }: cards a picker still has to ask about, in the order they were tapped (optional: a creature, which shows No mana)
  let picker = null;

  function give(card, choice, source) {
    let paid = null;
    if (source?.cost > 0) {
      paid = payGeneric(pool.pool?.() ?? {}, source.cost);
      if (!paid) { say(`${card.n ?? 'It'} needs ${source.cost} mana in your mana box first.`); return; }
      pool.take(paid);
    }
    if (pool.add(manaCounts(choice))) added.set(card.uid, { choice, paid });
    if (source?.sac) queueMicrotask(() => onSacrifice(card.uid)); // (after the move that tapped it has finished)
  }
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
  function open(card, source, element, optional = false) {
    const choices = source.choices;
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
      button.addEventListener('click', () => pick(card, choice, button, source));
      picker.append(button);
      return button;
    });
    if (optional) { // (a mana creature: it may have been tapped to attack or for another ability, so a press here adds nothing)
      const none = Object.assign(document.createElement('button'), { type: 'button', className: 'tap-mana-choice tap-mana-none' });
      none.title = `No mana (${buttons.length + 1})`;
      none.setAttribute('aria-label', 'No mana');
      const mark = document.createElement('span');
      mark.className = 'tap-mana-symbol';
      mark.textContent = '×';
      none.append(mark);
      none.addEventListener('click', () => { close(); next(); });
      picker.append(none);
      buttons.push(none);
    }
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
  function pick(card, choice, chosen, source) {
    give(card, choice, source);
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
      const { card, source, optional } = waiting.shift();
      const element = cardOf(card.uid);
      if (element) open(card, source, element, optional); // (a card that left the battlefield meanwhile is skipped)
    }
  }

  return {
    seen(before, after) {
      if (!before || !after) return;
      const turn = after.turn ?? null;
      if (turn !== turnSeen) { turnSeen = turn; added.clear(); } // (a new turn: what was tapped last turn is not taken back)
      const { tapped, untapped } = tapChanges(before.zones?.battlefield, after.zones?.battlefield);
      for (const uid of untapped) {
        for (let at = waiting.length - 1; at >= 0; at--) if (waiting[at].card.uid === uid) waiting.splice(at, 1);
        if (picker?.dataset.uid === uid) close();
      }
      // a card whose tap added mana that is on the battlefield untapped again (untapped, an Undo, a sacrificed Treasure brought back by Undo): its mana goes back, and what it paid
      const now = new Map((after.zones?.battlefield ?? []).filter((card) => card?.uid).map((card) => [card.uid, card]));
      for (const [uid, got] of [...added]) {
        const card = now.get(uid);
        if (!card || card.tapped === true) continue;
        pool.take(manaCounts(got.choice));
        if (got.paid) pool.add(got.paid);
        added.delete(uid);
      }
      const skip = ignoring;
      ignoring = new Set();
      if (landManaOn()) {
        const creatures = [];
        for (const card of tapped) {
          if (skip.has(card.uid)) continue; // (tapped by an attack)
          const source = manaSourceOf(info(card), card);
          if (!source?.choices.length) continue;
          if (source.creature) { creatures.push({ card, source }); continue; }
          if (source.choices.length === 1) give(card, source.choices[0], source);
          else waiting.push({ card, source });
        }
        if (creatures.length === 1) { // (one creature on its own; several tapped at once are attacking)
          const { card, source } = creatures[0];
          if (card.sick === true) say(`Tapped ${card.n ?? 'it'}. Summoning sick: no mana.`); // (the tap is still said: the move's own words are replaced)
          else waiting.push({ card, source, optional: true });
        }
      }
      next();
    },
    // The cards the next move taps for an attack (the page calls it just before): they add no mana.
    ignore(uids) { ignoring = new Set(uids ?? []); },
  };
}
