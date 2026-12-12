// What a card looks like with no picture (Kevin, 2026-12-12, after Scryfall's picture server went down and every card was a grey blank: "that looks really good" about a
// mockup of name, cost, type and power/toughness on a frame in the card's colour). Plain data, no browser code, so Node tests can load it (scripts/test-card-frame.mjs);
// frontend/src/card-frame.js draws it. The frame is drawn UNDER every card picture, so it shows while a picture loads, when it is slow and when it fails, and a picture
// that arrives covers it. It never shows what a face-down card is: a card showing its sleeve gets a plain back.
export const FRAME_COLORS = ['W', 'U', 'B', 'R', 'G'];
const BASIC = { Plains: 'W', Island: 'U', Swamp: 'B', Mountain: 'R', Forest: 'G' };

// The colours of a card, in WUBRG order: from the mana symbols in its cost (a hybrid {R/W} counts both, Phyrexian {G/P} its colour), or for a land with no cost from its
// basic land types (a Mountain is red, a Steam Vents blue and red). Lands with no basic type and colourless cards have none.
export function frameColors(card) {
  const found = new Set();
  for (const [, symbol] of String(card?.m ?? '').matchAll(/\{([^}]+)\}/g)) for (const letter of symbol.split('/')) if (FRAME_COLORS.includes(letter)) found.add(letter);
  if (!found.size && /\bLand\b/.test(card?.t ?? '')) for (const [type, letter] of Object.entries(BASIC)) if (new RegExp(`\\b${type}\\b`).test(card.t)) found.add(letter);
  return FRAME_COLORS.filter((letter) => found.has(letter));
}

// The frame's tint: one colour's letter, 'multi' (gold) for two or more, 'land' for a land with no colour, 'C' (grey) for a colourless card.
export function frameTint(card) {
  const colors = frameColors(card);
  if (colors.length > 1) return 'multi';
  if (colors.length === 1) return colors[0];
  return /\bLand\b/.test(card?.t ?? '') ? 'land' : 'C';
}

// Everything the frame shows. side: 'front', 'back' (a two-sided card turned over) or 'sleeve' (face down). pt: the printed power/toughness ('2/2') or null.
// A turned card shows its whole name ("Front // Back") with no cost or type: the card list keeps the front face's cost and type only.
export function frameLook(card, side = 'front', pt = null) {
  if (side === 'sleeve') return { back: true };
  const turned = side === 'back';
  const colors = frameColors(card);
  return {
    back: false,
    name: String(card?.n ?? ''),
    cost: turned ? '' : String(card?.m ?? ''),
    type: turned ? '' : String(card?.t ?? ''),
    pt: turned || typeof pt !== 'string' ? '' : pt,
    tint: frameTint(card),
    mark: colors.length === 1 ? colors[0] : colors.length ? '' : (/\bLand\b/.test(card?.t ?? '') ? '' : 'C'), // (the big symbol in the art's place: one colour's, or colourless; none for gold or a colourless land)
  };
}
