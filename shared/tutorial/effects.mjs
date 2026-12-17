// Mana costs, paying them, and the tutorial's small closed set of spell effects (docs/tutorial-plan.md, log entry 532). Plain JavaScript with
// no browser or network code. What a spell does is written in its lesson's card table (lessons/*.mjs: spell: { speed, target, effect }), never
// read from the card's text: this is a teaching table, not a rules engine.

export const COLORS = ['W', 'U', 'B', 'R', 'G', 'C'];

// "{2}{G}{G}" -> { generic: 2, G: 2 }. Plain symbols (numbers and WUBRGC) and Phyrexian ones ({G/P} -> phyrexian: ['G'], 107.4f: one mana of
// its color or 2 life); anything else is a lesson bug.
export function parseCost(text) {
  const cost = { generic: 0 };
  for (const [, symbol] of String(text ?? '').matchAll(/\{([^}]+)\}/g)) {
    if (/^\d+$/.test(symbol)) cost.generic += Number(symbol);
    else if (COLORS.includes(symbol)) cost[symbol] = (cost[symbol] ?? 0) + 1;
    else if (/^[WUBRG]\/P$/.test(symbol)) (cost.phyrexian ??= []).push(symbol[0]);
    else throw new Error(`The tutorial can't pay {${symbol}}.`);
  }
  return cost;
}
// Pays a cost that may have Phyrexian symbols: each one with mana of its color when the pool has it after the rest is paid, otherwise with
// 2 life (107.4f). Returns { pool, life } (the life paid), or null when it can't be paid. life: the payer's life total; 119.4: a player can
// pay life only when their life total is at least the payment.
export function payWithLife(pool, cost, life) {
  const { phyrexian = [], ...plain } = cost;
  let left = pay(pool, plain);
  if (!left) return null;
  let paid = 0;
  for (const color of phyrexian) {
    if ((left[color] ?? 0) > 0) { left = { ...left, [color]: left[color] - 1 }; if (!left[color]) delete left[color]; } else paid += 2;
  }
  if (paid > life) return null;
  return { pool: left, life: paid };
}
export const costTotal = (cost) => Object.values(cost).reduce((sum, n) => sum + n, 0);
export const withGeneric = (cost, extra) => ({ ...cost, generic: cost.generic + extra });

// Pays a cost from a mana pool ({ W: 1, G: 2, ... }): colored symbols first, then generic from colorless, then any color. Returns the pool
// left, or null when it can't be paid. (601.2h: costs are paid; 106.4: the pool empties at the end of each step, which the runner does.)
export function pay(pool, cost) {
  const left = { ...pool };
  for (const color of COLORS) {
    if (color === 'C' && !cost.C) continue;
    const need = cost[color] ?? 0;
    if ((left[color] ?? 0) < need) return null;
    left[color] = (left[color] ?? 0) - need;
  }
  let generic = cost.generic;
  // (generic mana comes from the spell's own colors first, then from the biggest pile, as a careful player pays: {G}{G}{R} pays Bears' {1}{G} with green and
  // keeps the red for a Shock, 601.2h; ties in this order)
  const own = (color) => (cost[color] ? 1 : 0);
  while (generic > 0) { const color = ['C', 'W', 'U', 'B', 'R', 'G'].filter((each) => left[each] > 0).sort((a, b) => own(b) - own(a) || left[b] - left[a])[0]; if (!color) break; left[color] -= 1; generic -= 1; }
  if (generic > 0) return null;
  for (const color of COLORS) if (!left[color]) delete left[color];
  return left;
}
// Adds mana ("CC", "G") to a pool.
export function addMana(pool, symbols) {
  const next = { ...pool };
  for (const symbol of String(symbols)) if (COLORS.includes(symbol)) next[symbol] = (next[symbol] ?? 0) + 1;
  return next;
}
export const poolWords = (pool) => COLORS.filter((color) => pool?.[color]).map((color) => `{${color}}`.repeat(pool[color])).join('') || 'empty';

// The effects a lesson's spell may have. Each names what it needs as a target:
//   pump [p, t]: +p/+t until end of turn (a creature)        grant [keywords]: gains them until end of turn (a creature)
//   damage n: n damage (a creature or a player)               destroy: destroyed unless indestructible (a creature)
//   exile, gainPower: exiled; its controller gains life equal to its power, as Swords to Plowshares (a creature)
//   counter: counters a spell (a spell on the stack)          edict: that player sacrifices a creature (a player)
//   draw n: its caster draws n (no target)                    tap: taps it (a creature)
//   damageEach n: n damage to each creature, no target (115.10a: "each" isn't "target", so hexproof doesn't stop it)
export const EFFECTS = ['pump', 'grant', 'damage', 'destroy', 'exile', 'counter', 'edict', 'draw', 'tap', 'damageEach'];
export const TARGETS = ['creature', 'player', 'any', 'spell', null];
