// A Cascade or a Reveal until, laid out on the table (shared/library-reveal.mjs; Kevin, 2026-12-02): the cards come out of the library one at a time. Since the second
// request that day: the card that stopped it lands ABOVE the library (above its name and menu arrow), and the cards passed over land in ONE pile to its right, on top of
// each other, the two centered over the library. A right click on that pile shows what is in it; Alt shows any of these cards large and a right click on one offers View
// details, like a card on the table. In the Shared view they are drawn ON the table (inside my pile column on the plane, host), so they pan, zoom and turn with it; the
// choices (Cast or No for a cascade; Hand, Battlefield, Graveyard or No for a reveal) stay at screen size just above them. A choice sends the card where it goes and the
// others back into the library, then resolves. Nothing in the game moves until then. Under reduced motion the cards appear and leave at once.
import { imageUrl, cardBackUrl } from '../../shared/card-image.mjs';
import { reducedMotion } from './card-fly.js';
import { openCardMenu } from './card-menu.js';

const make = (tag, className, text) => { const element = document.createElement(tag); if (className) element.className = className; if (text !== undefined) element.textContent = text; return element; };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let current = null;

const OUT_MS = 380; // one card's flight out of the library
const BACK_MS = 320;
const HIT_SCALE = 1.15;
const GAP = 10;
const PILE_STEP = 2; // px each card of the pile sits up and to the right of the one under it
const PILE_SHOWN = 8; // at most this many steps, so a long cascade stays one neat pile

// A box of an element in the coordinates of host (transform-free: offsets, not the screen), or on the screen when there is no host. Returns null for an element
// that is not on the same table as host (the hand, in the Shared view).
function boxIn(element, host) {
  if (!element) return null;
  if (!host) { const r = element.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; }
  const chain = (el, stop) => { let x = 0; let y = 0; let at = el; while (at && at !== stop) { x += at.offsetLeft; y += at.offsetTop; at = at.offsetParent; } return at === stop ? { x, y } : null; };
  const own = chain(element, host);
  if (own) return { left: own.x, top: own.y, width: element.offsetWidth, height: element.offsetHeight };
  // On the same plane: from the plane's coordinates into host's, which may be turned half a turn (a player sitting at the top)
  const plane = host.closest('#battlefield');
  const a = plane && chain(element, plane);
  const b = plane && chain(host, plane);
  if (!a || !b) return null;
  const turned = /180/.test(getComputedStyle(host).rotate || '');
  let left = a.x - b.x;
  let top = a.y - b.y;
  if (turned) { left = host.offsetWidth - left - element.offsetWidth; top = host.offsetHeight - top - element.offsetHeight; }
  return { left, top, width: element.offsetWidth, height: element.offsetHeight };
}

// title: the heading ("Cascading CMC < 4 (1/3)"). cards: the revealed cards, top first. hit: the card that stopped it, or null. choices: [{ id, label, yes, tip }] for the
// hit. rest: whether to offer where the others go. library: the library pile element. board: the play area element. targets: { battlefield, hand, graveyard } elements a
// kept card flies to. host: the element to draw the cards in (the Shared view's pile column), or none for the screen. inspect(card): opens a card's details.
// Resolves { choice, rest } (choice null: none kept) once the cards have flown.
export function openRevealWindow({ title, cards, hit, choices, rest = false, library, board, targets = {}, host = null, inspect = null }) {
  current?.finish({ choice: null });
  return new Promise((resolve) => {
    const motion = !reducedMotion();
    const layer = make('div', `reveal-spread${host ? ' on-table' : ''}`);
    (host ?? document.body).append(layer);
    const libraryBox = boxIn(library?.querySelector?.('.stack-face') ?? library, host) ?? { left: innerWidth / 2 - 50, top: innerHeight / 2 - 70, width: 100, height: 140 };
    // above the library's name and menu arrow when it shows them (the solo table and Grid; the Shared view hides them)
    const head = library?.closest?.('.pile-slot')?.querySelector?.('.pile-head');
    const headBox = head && head.offsetParent ? boxIn(head, host) : null;
    const floor = Math.min(libraryBox.top, headBox?.top ?? Infinity) - GAP;
    const w = Math.max(60, Math.min(libraryBox.width, 160));
    const h = w * 1.4;
    const W = w * HIT_SCALE;
    const H = h * HIT_SCALE;
    const others = cards.filter((card) => card !== hit);
    const middle = libraryBox.left + libraryBox.width / 2;
    const total = (hit ? W : 0) + (hit && others.length ? GAP : 0) + (others.length ? w : 0);
    let left = middle - total / 2;
    if (!host) left = Math.max(8, Math.min(innerWidth - total - 8, left));
    const bottom = host ? floor : Math.max(H + 70, floor); // (on the screen: room for the choices above it)
    const hitBox = hit ? { left, top: bottom - H } : null;
    const pileBox = others.length ? { left: left + (hit ? W + GAP : 0), top: bottom - h } : null;
    const pileSpot = (index) => { const s = Math.min(index, PILE_SHOWN) * PILE_STEP; return { left: pileBox.left + s, top: pileBox.top - s }; };

    const nodes = new Map();
    const cardNode = (card, box, width, height, z) => {
      const node = make('div', `reveal-spread-card${card === hit ? ' hit' : ' passed'}`);
      node.title = card.n;
      node.dataset.uid = card.uid;
      node.style.left = `${box.left}px`; node.style.top = `${box.top}px`; node.style.width = `${width}px`; node.style.height = `${height}px`; node.style.zIndex = String(z);
      const id = card.p ?? card.i;
      const img = make('img'); img.alt = card.n; img.draggable = false; img.src = imageUrl(id, 'normal') || cardBackUrl('normal');
      img.addEventListener('error', () => { img.remove(); node.dataset.name = card.n; }, { once: true });
      node.append(img);
      layer.append(node);
      nodes.set(card, { node, box, width, height });
      return node;
    };
    // a flight between two boxes of the layer
    const offset = (box, width, to) => ({ x: to.left + to.width / 2 - (box.left + width / 2), y: to.top + to.height / 2 - (box.top + width * 0.7), s: Math.max(0.2, to.width / width) });

    // the count on the pile
    const count = make('div', 'reveal-pile-count');
    count.hidden = true;
    layer.append(count);
    const showCount = (n) => {
      if (!pileBox) return;
      count.textContent = String(n);
      count.hidden = n < 1;
      const top = pileSpot(n - 1);
      count.style.left = `${top.left + w / 2}px`;
      count.style.top = `${top.top + h}px`;
    };

    // the heading and choices, at screen size, just above the cards (followed every frame while open: the table can pan and zoom under them)
    const panel = make('div', 'reveal-spread-controls');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', title);
    panel.append(make('div', 'reveal-spread-label', title));
    let restPick = null;
    if (rest && others.length) {
      const restLabel = make('label', 'reveal-rest', 'Others to ');
      restPick = make('select');
      for (const [value, text] of [['bottom', 'bottom (random)'], ['graveyard', 'graveyard']]) { const option = make('option', '', text); option.value = value; restPick.append(option); }
      restLabel.append(restPick);
      panel.append(restLabel);
    }
    const buttons = make('div', 'reveal-buttons');
    for (const choice of hit ? choices : []) { const button = make('button', `reveal-choice${choice.yes ? ' yes' : ''}`, choice.label); button.type = 'button'; button.dataset.choice = choice.id; button.title = choice.tip ?? ''; button.addEventListener('click', () => finish({ choice: choice.id })); buttons.append(button); }
    const no = make('button', 'reveal-choice no', hit ? '✗ No' : 'Done'); no.type = 'button'; no.dataset.choice = 'no';
    no.title = hit ? 'Keep nothing: every revealed card goes back.' : 'Every revealed card goes back.';
    no.addEventListener('click', () => finish({ choice: null }));
    buttons.append(no);
    panel.append(buttons);
    panel.hidden = true;
    document.body.append(panel);
    let frame = 0;
    const placePanel = () => {
      const shown = [...layer.querySelectorAll('.reveal-spread-card')].map((node) => node.getBoundingClientRect());
      if (shown.length) {
        const top = Math.min(...shown.map((r) => r.top));
        const mid = (Math.min(...shown.map((r) => r.left)) + Math.max(...shown.map((r) => r.right))) / 2;
        const size = panel.getBoundingClientRect();
        panel.style.left = `${Math.max(8, Math.min(innerWidth - size.width - 8, mid - size.width / 2))}px`;
        panel.style.top = `${Math.max(8, Math.min(innerHeight - size.height - 8, top - size.height - 8))}px`;
      }
      if (host) frame = requestAnimationFrame(placePanel);
    };

    // What is in the pile: a right click on it opens a row of its cards (Alt and right click work on them too); a click outside or Escape closes it.
    let peek = null;
    const closePeek = () => { peek?.remove(); peek = null; };
    const openPeek = (event) => {
      closePeek();
      peek = make('div', 'reveal-pile-peek');
      peek.setAttribute('role', 'dialog');
      peek.setAttribute('aria-label', 'Passed over');
      peek.append(make('div', 'reveal-spread-label', `Passed over (${others.length})`));
      const row = make('div', 'reveal-pile-row');
      for (const card of others) {
        const node = make('div', 'reveal-spread-card');
        node.title = card.n;
        const img = make('img'); img.alt = card.n; img.draggable = false; img.src = imageUrl(card.p ?? card.i, 'normal') || cardBackUrl('normal');
        img.addEventListener('error', () => { img.remove(); node.dataset.name = card.n; }, { once: true });
        node.append(img);
        node.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); details(card, e); });
        row.append(node);
      }
      peek.append(row);
      document.body.append(peek);
      const size = peek.getBoundingClientRect();
      peek.style.left = `${Math.max(8, Math.min(innerWidth - size.width - 8, event.clientX - size.width / 2))}px`;
      peek.style.top = `${Math.max(8, Math.min(innerHeight - size.height - 8, event.clientY - size.height - 12))}px`;
    };
    const onOutside = (event) => { if (peek && !peek.contains(event.target) && !event.target.closest?.('.card-menu, .card-details')) closePeek(); };
    document.addEventListener('pointerdown', onOutside, true);
    const details = (card, event) => {
      if (!inspect) return;
      openCardMenu({ title: card.n, items: [{ id: 'details', label: 'View details' }], x: event.clientX, y: event.clientY, onPick: () => inspect(card) });
    };
    layer.addEventListener('pointerdown', (event) => event.stopPropagation()); // (not a drag or a pick on the table under it)
    layer.addEventListener('contextmenu', (event) => {
      const node = event.target.closest('.reveal-spread-card');
      if (!node) return;
      event.preventDefault();
      event.stopPropagation();
      if (node.classList.contains('passed')) openPeek(event);
      else details(hit, event);
    });

    let finished = false;
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault(); event.stopPropagation();
      if (peek) closePeek(); else if (document.querySelector('.card-menu, .card-details')) return; else finish({ choice: null });
    };
    document.addEventListener('keydown', onKey, true);

    // out of the library, one at a time: each turns face up on the way; the passed-over ones land on the pile
    (async () => {
      let index = 0;
      for (const card of cards) {
        if (finished) return;
        const isHit = card === hit;
        const box = isHit ? hitBox : pileSpot(index);
        const node = cardNode(card, box, isHit ? W : w, isHit ? H : h, isHit ? 500 : index + 1);
        if (!isHit) index += 1;
        if (motion && node.animate) {
          const o = offset(box, isHit ? W : w, libraryBox);
          node.animate([{ transform: `translate(${o.x}px, ${o.y}px) scale(${o.s}) rotateY(90deg)`, opacity: 0.6 }, { transform: `translate(${o.x / 3}px, ${o.y / 3 - 18}px) scale(1.04) rotate(${isHit ? -3 : 3}deg)`, opacity: 1, offset: 0.55 }, { transform: 'none' }], { duration: OUT_MS, easing: 'cubic-bezier(.2,.8,.3,1)' });
          await wait(cards.length > 12 ? Math.max(40, 1600 / cards.length) : 150);
          if (!isHit) showCount(index);
        }
      }
      showCount(index);
      if (motion) await wait(OUT_MS - 100);
      if (finished) return;
      panel.hidden = false;
      placePanel();
      (buttons.querySelector('.yes') ?? no).focus({ preventScroll: true });
    })();

    async function finish({ choice }) {
      if (finished) return;
      finished = true;
      current = null;
      cancelAnimationFrame(frame);
      closePeek();
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onOutside, true);
      panel.remove();
      count.hidden = true;
      const restTo = restPick?.value ?? 'bottom';
      if (motion) {
        const flights = [];
        for (const [card, { node, box, width }] of nodes) {
          if (!node.animate) continue;
          const kept = card === hit && choice;
          const target = kept ? targets[choice] ?? board : restTo === 'graveyard' ? targets.graveyard ?? library : library;
          const rect = boxIn(target, host);
          let keyframe;
          if (!rect) keyframe = { transform: `translate(0px, ${width * 2}px) scale(0.6)`, opacity: 0 }; // (toward me: the hand, off the table)
          else if (kept && choice === 'battlefield') { const o = offset(box, width, { left: rect.left + rect.width / 2 - width / 2, top: rect.top + rect.height / 2 - width * 0.7, width, height: width * 1.4 }); keyframe = { transform: `translate(${o.x}px, ${o.y}px)`, opacity: 1 }; }
          else { const o = offset(box, width, rect); keyframe = { transform: `translate(${o.x}px, ${o.y}px) scale(${o.s})`, opacity: 0.2 }; }
          flights.push(node.animate([{ transform: 'none', opacity: 1 }, keyframe], { duration: BACK_MS + (kept ? 120 : 0), easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {}));
        }
        await Promise.all(flights);
      }
      layer.remove();
      resolve({ choice, rest: restTo });
    }
    current = { finish };
  });
}
