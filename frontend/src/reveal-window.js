// A Cascade or a Reveal until, laid out on the table (shared/library-reveal.mjs; Kevin, 2026-12-02): the cards come out of the library one at a time. The ones passed over
// fan out on the side of the library AWAY from the play area; the card that stopped it lands on the side TOWARD the play area, larger, with the choices under it (Cast
// or No for a cascade; Hand, Battlefield, Graveyard or No for a reveal). A choice sends the card where it goes and the others back into the library, then resolves.
// Nothing in the game moves until then. Under reduced motion the cards appear and leave at once.
import { imageUrl, cardBackUrl } from '../../shared/card-image.mjs';
import { reducedMotion } from './card-fly.js';

const make = (tag, className, text) => { const element = document.createElement(tag); if (className) element.className = className; if (text !== undefined) element.textContent = text; return element; };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let current = null;

const OUT_MS = 380; // one card's flight out of the library
const BACK_MS = 320;
const HIT_SCALE = 1.15;

// title: the heading ("Cascade CMC < 4 (1/3)"). cards: the revealed cards, top first. hit: the card that stopped it, or null. choices: [{ id, label, yes }] for the hit.
// rest: whether to offer where the others go. library: the library pile element. board: the play area element. targets: { battlefield, hand, graveyard } elements a
// kept card flies to. Resolves { choice, rest } (choice null: none kept) once the cards have flown.
export function openRevealWindow({ title, cards, hit, choices, rest = false, library, board, targets = {} }) {
  current?.finish({ choice: null });
  return new Promise((resolve) => {
    const motion = !reducedMotion();
    const layer = make('div', 'reveal-spread');
    layer.setAttribute('role', 'dialog');
    layer.setAttribute('aria-label', title);
    document.body.append(layer);
    const from = (library?.querySelector?.('.stack-face') ?? library)?.getBoundingClientRect?.() ?? { left: innerWidth / 2 - 50, top: innerHeight / 2 - 70, width: 100, height: 140, right: innerWidth / 2 + 50, bottom: innerHeight / 2 + 70 };
    const play = board?.getBoundingClientRect?.();
    const w = Math.max(60, Math.min(from.width, 160));
    const h = w * 1.4;
    const gap = 12;
    const away = play ? (from.left + from.width / 2 >= play.left + play.width / 2 ? 1 : -1) : 1; // +1: the play area is on the left, so the passed-over cards go right
    // Is the play area above or below the library rather than beside it (the solo table and Grid: the piles are a row under the table)? Then the card found goes on
    // top of it (toward the play area) and the others fan out sideways, away from the middle of the play area.
    const fromMid = { x: from.left + from.width / 2, y: from.top + from.height / 2 };
    const vertical = play ? !(fromMid.x < play.left || fromMid.x > play.right) || Math.abs(fromMid.y - (play.top + play.height / 2)) > Math.abs(fromMid.x - (play.left + play.width / 2)) : false;
    const up = play ? fromMid.y > play.top + play.height / 2 : true;
    const clampX = (x, width) => Math.max(8, Math.min(innerWidth - width - 8, x));
    const clampY = (y, height) => Math.max(8, Math.min(innerHeight - height - 8, y));
    const top = clampY(from.top + (from.height - h) / 2, h);
    // the card that stopped it: toward the play area, larger
    const W = w * HIT_SCALE;
    const H = h * HIT_SCALE;
    const hitBox = vertical
      ? { left: clampX(fromMid.x - W / 2, W), top: clampY(up ? from.top - gap - H : from.bottom + gap, H) }
      : { left: clampX(away > 0 ? from.left - gap - W : from.right + gap, W), top: clampY(top + (h - H) / 2, H) };
    // the others: fanned away from the play area, squeezed to fit the room there
    const others = cards.filter((card) => card !== hit);
    const start = away > 0 ? from.right + gap : from.left - gap - w;
    const room = away > 0 ? innerWidth - 8 - w - start : start - 8;
    const step = others.length > 1 ? Math.max(6, Math.min(w * 0.6, room / (others.length - 1))) : 0;
    const spots = others.map((_, index) => ({ left: clampX(start + away * index * step, w), top }));

    const nodes = new Map();
    const cardNode = (card, box, width, height, z) => {
      const node = make('div', `reveal-spread-card${card === hit ? ' hit' : ''}`);
      node.title = card.n;
      node.style.left = `${box.left}px`; node.style.top = `${box.top}px`; node.style.width = `${width}px`; node.style.height = `${height}px`; node.style.zIndex = String(z);
      const id = card.p ?? card.i;
      const img = make('img'); img.alt = card.n; img.draggable = false; img.src = imageUrl(id, 'normal') || cardBackUrl('normal');
      img.addEventListener('error', () => { img.remove(); node.dataset.name = card.n; }, { once: true });
      node.append(img);
      layer.append(node);
      nodes.set(card, { node, box, width, height });
      return node;
    };
    // where a box is relative to another, for a flight
    const offset = (box, width, rect) => ({ x: rect.left + rect.width / 2 - (box.left + width / 2), y: rect.top + rect.height / 2 - (box.top + width * 0.7), s: Math.max(0.2, rect.width / width) });

    const label = make('div', 'reveal-spread-label', title);
    label.style.left = `${clampX(from.left + from.width / 2 - 140, 280)}px`;
    label.style.top = `${Math.max(8, Math.min(top, hitBox.top) - 34)}px`;
    if (vertical) label.style.left = `${clampX(hitBox.left + W / 2 - 140, 280)}px`;
    layer.append(label);

    const controls = make('div', 'reveal-spread-controls');
    let restPick = null;
    if (rest && others.length) {
      const restLabel = make('label', 'reveal-rest', 'Others to ');
      restPick = make('select');
      for (const [value, text] of [['bottom', 'bottom (random)'], ['graveyard', 'graveyard']]) { const option = make('option', '', text); option.value = value; restPick.append(option); }
      restLabel.append(restPick);
      controls.append(restLabel);
    }
    const buttons = make('div', 'reveal-buttons');
    for (const choice of hit ? choices : []) { const button = make('button', `reveal-choice${choice.yes ? ' yes' : ''}`, choice.label); button.type = 'button'; button.dataset.choice = choice.id; button.title = choice.tip ?? ''; button.addEventListener('click', () => finish({ choice: choice.id })); buttons.append(button); }
    const no = make('button', 'reveal-choice no', hit ? '✗ No' : 'Done'); no.type = 'button'; no.dataset.choice = 'no';
    no.title = hit ? 'Keep nothing: every revealed card goes back.' : 'Every revealed card goes back.';
    no.addEventListener('click', () => finish({ choice: null }));
    buttons.append(no);
    controls.append(buttons);
    controls.hidden = true;
    layer.append(controls);
    const placeControls = () => {
      const anchor = hit ? { left: hitBox.left, top: hitBox.top, width: W, height: H } : { left: spots[0]?.left ?? from.left, top, width: w, height: h };
      const size = controls.getBoundingClientRect();
      const below = anchor.top + anchor.height + 8;
      if (!vertical && below + size.height <= innerHeight - 8) { // under the card found
        controls.style.left = `${clampX(anchor.left + anchor.width / 2 - size.width / 2, size.width)}px`;
        controls.style.top = `${below}px`;
        return;
      }
      // beside it: away from the library when the card is above or below it, else toward the play area
      const side = vertical ? -away : -away;
      const left = side > 0 ? anchor.left + anchor.width + 10 : anchor.left - size.width - 10;
      controls.style.left = `${clampX(left, size.width)}px`;
      controls.style.top = `${clampY(anchor.top + anchor.height / 2 - size.height / 2, size.height)}px`;
    };

    let finished = false;
    const onKey = (event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); finish({ choice: null }); } };
    document.addEventListener('keydown', onKey, true);

    // out of the library, one at a time: each turns face up on the way
    (async () => {
      let z = 1;
      for (const card of cards) {
        if (finished) return;
        const isHit = card === hit;
        const box = isHit ? hitBox : spots[others.indexOf(card)];
        const node = cardNode(card, box, isHit ? W : w, isHit ? H : h, isHit ? 500 : z++);
        if (motion && node.animate) {
          const o = offset(box, isHit ? W : w, from);
          node.animate([{ transform: `translate(${o.x}px, ${o.y}px) scale(${o.s}) rotateY(90deg)`, opacity: 0.6 }, { transform: `translate(${o.x / 3}px, ${o.y / 3 - 18}px) scale(1.04) rotate(${away * 4}deg)`, opacity: 1, offset: 0.55 }, { transform: 'none' }], { duration: OUT_MS, easing: 'cubic-bezier(.2,.8,.3,1)' });
          await wait(cards.length > 12 ? Math.max(40, 1600 / cards.length) : 150);
        }
      }
      if (motion) await wait(OUT_MS - 100);
      if (finished) return;
      controls.hidden = false;
      placeControls();
      (buttons.querySelector('.yes') ?? no).focus({ preventScroll: true });
    })();

    async function finish({ choice }) {
      if (finished) return;
      finished = true;
      current = null;
      document.removeEventListener('keydown', onKey, true);
      controls.hidden = true;
      const restTo = restPick?.value ?? 'bottom';
      if (motion) {
        const flights = [];
        for (const [card, { node, box, width }] of nodes) {
          if (!node.animate) continue;
          const kept = card === hit && choice;
          const target = kept ? targets[choice] ?? board : restTo === 'graveyard' && !kept ? targets.graveyard ?? library : library;
          const rect = target?.getBoundingClientRect?.() ?? from;
          const o = offset(box, width, kept && choice === 'battlefield' ? { left: rect.left + rect.width / 2 - width / 2, top: rect.top + rect.height / 2 - width * 0.7, width } : rect);
          flights.push(node.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${o.x}px, ${o.y}px) scale(${kept && choice === 'battlefield' ? 1 : o.s})`, opacity: kept && choice === 'battlefield' ? 1 : 0.2 }], { duration: BACK_MS + (kept ? 120 : 0), easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {}));
        }
        await Promise.all(flights);
      }
      layer.remove();
      resolve({ choice, rest: restTo });
    }
    current = { finish };
  });
}
