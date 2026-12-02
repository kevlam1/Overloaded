// The numbers shown on the opening-hand screen (Kevin, 2026-12-02): how many lands, the average mana value of the other cards, and the colors their costs ask for.
// No browser code, so Node can test it (scripts/test-hand-stats.mjs). A card is a game card: `t` its type line, `m` its mana cost as Scryfall writes it.
import { parseCost } from './mana-cost.mjs';
import { isLandCard } from './zones.mjs';

const COLORS = ['W', 'U', 'B', 'R', 'G'];
// The mana value of a cost, from its first face: a number counts as itself, X as 0, {2/W} as 2, every other symbol as 1.
export function manaValueOf(cost) {
  let total = 0;
  for (const symbol of parseCost(cost)[0] ?? []) {
    if (symbol.kind === 'generic') total += Number(symbol.text) || 0;
    else if (symbol.kind === 'x') total += 0;
    else if (symbol.kind === 'hybrid' && String(symbol.text).startsWith('2/')) total += 2;
    else total += 1;
  }
  return total;
}
export function handStats(cards) {
  const list = Array.isArray(cards) ? cards : [];
  const lands = list.filter((card) => isLandCard(card)).length;
  const spells = list.filter((card) => !isLandCard(card));
  const average = spells.length ? spells.reduce((sum, card) => sum + manaValueOf(card.m ?? ''), 0) / spells.length : 0;
  const seen = new Set();
  for (const card of spells) for (const symbol of parseCost(card.m ?? '')[0] ?? []) for (const color of symbol.colors ?? []) seen.add(color);
  const early = spells.filter((card) => manaValueOf(card.m ?? '') <= 3).length; // (cards that could be cast by turn 3: mana value 3 or less)
  return { lands, spells: spells.length, early, average: Math.round(average * 10) / 10, colors: COLORS.filter((color) => seen.has(color)) };
}
