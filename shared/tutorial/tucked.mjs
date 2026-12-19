// An Equipment or Aura under the card it is on, in a lesson or a puzzle, as on the tables (Kevin, 2026-12-19: "the equipment should move to under the card like
// outside of lessons/puzzles"). On the tables a card is attached when it sits 1 cell to one side of another and is drawn behind it (shared/attach.mjs); a lesson
// stores what it is on instead (card.att, set by the runner's equip and by an Aura spell), so here the place comes from that. A card attached to a card on
// another player's battlefield (Pacifism on your creature) can't sit under it: it stays in its own line, with its "On ..." mark. Plain JavaScript with no
// browser code, so Node tests can load it (scripts/test-tutorial-tucked.mjs).
import { ATTACH_STEP, ATTACH_SIDES } from '../attach.mjs';

// The uid of the card this one sits under, or null: an Equipment (grant) or an Aura (aura) attached to a card on the same battlefield.
export const tuckedOn = (card, cards) => (card?.att && (card.grant || card.aura) && (cards ?? []).some((each) => each.uid === card.att && each.uid !== card.uid) ? card.att : null);

// The cards under each card, the nearest first (the order of the battlefield, as the runner keeps it).
function tuckedUnder(cards) {
  const under = new Map();
  for (const card of cards) {
    const host = tuckedOn(card, cards);
    if (!host) continue;
    if (!under.has(host)) under.set(host, []);
    under.get(host).push(card);
  }
  return under;
}

// The places of the cards that sit under another: the n-th card on a host is (n + 1) cells out from the host's own place, on the side picked in Settings
// (Attachments, src/attach-setting.js; Top by default). cells: a Map from uid to { col, row } with the hosts' places. facing 2 (the opponent across the table,
// whose cards face them) turns the side round, so their Equipment peeks out of the top of the card as they read it, which is the bottom on your screen.
export function tuckCells(cards, cells, { side = 'top', facing = 0 } = {}) {
  const out = new Map();
  const turn = facing === 2 ? -1 : 1;
  const pick = ATTACH_SIDES.includes(side) ? side : 'top';
  const [dx, dy] = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] }[pick];
  const waiting = new Map(tuckedUnder(cards));
  for (let pass = 0; waiting.size && pass < cards.length; pass++) { // (a card under a card that itself sits under another gets its place once that one has its own)
    for (const [host, list] of waiting) {
      const at = cells.get(host) ?? out.get(host);
      if (!at) continue;
      waiting.delete(host);
      list.forEach((card, index) => {
        const step = ATTACH_STEP * (index + 1) * turn;
        out.set(card.uid, { col: at.col + dx * step, row: at.row + dy * step });
      });
    }
  }
  return out;
}

// The order to draw the cards in: each card that sits under another just before that card, the farthest first, so each is drawn behind the one in front.
export function drawOrder(cards) {
  const under = tuckedUnder(cards);
  const tucked = new Set([...under.values()].flat().map((card) => card.uid));
  const out = [];
  const seen = new Set();
  const add = (card) => { if (seen.has(card.uid)) return; seen.add(card.uid); for (const rider of [...(under.get(card.uid) ?? [])].reverse()) add(rider); out.push(card); };
  for (const card of cards) if (!tucked.has(card.uid)) add(card);
  return out;
}

// What sits under what, as text: two states with the same text drew their attachments the same way (the page glides the cards when it changes).
export const tuckKey = (cards) => cards.map((card) => [card.uid, tuckedOn(card, cards)]).filter(([, host]) => host).map((pair) => pair.join('>')).sort().join(',');
