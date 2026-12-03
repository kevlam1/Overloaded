// Dice and coins (Kevin, 2026-12-02): what can be rolled, a fair roll, the sentence the history and the banner show, and spotting other players' new rolls in
// their shared history. Plain JavaScript with no browser or network code, so Node tests can load it (scripts/test-dice.mjs).

export const DICE = [
  { id: 'coin', label: 'Coin', sides: 2, coin: true },
  { id: 'd4', label: 'D4', sides: 4 },
  { id: 'd6', label: 'D6', sides: 6 },
  { id: 'd8', label: 'D8', sides: 8 },
  { id: 'd10', label: 'D10', sides: 10 },
  { id: 'd12', label: 'D12', sides: 12 },
  { id: 'd20', label: 'D20', sides: 20 },
  { id: 'd100', label: 'D100', sides: 100 },
];
export const MAX_DICE = 10;
export const MIN_SIDES = 2;
export const MAX_SIDES = 100;

// A whole number of sides from a custom die box, or null.
export function readSides(text) {
  const value = String(text ?? '').trim();
  if (!/^\d{1,3}$/.test(value)) return null;
  const sides = Number(value);
  return sides >= MIN_SIDES && sides <= MAX_SIDES ? sides : null;
}

// 0 to n - 1, every value equally likely (no modulo bias).
export function secureRandom(n) {
  const limit = Math.floor(0x100000000 / n) * n;
  const box = new Uint32Array(1);
  do globalThis.crypto.getRandomValues(box); while (box[0] >= limit);
  return box[0] % n;
}

// { sides, count, coin } -> { coin, sides, results } (a coin's results are 'heads' or 'tails'), or null when the request is not allowed.
export function rollDice({ sides, count = 1, coin = false }, random = secureRandom) {
  if (!Number.isInteger(count) || count < 1 || count > MAX_DICE) return null;
  if (coin) return { coin: true, sides: 2, results: Array.from({ length: count }, () => (random(2) === 0 ? 'heads' : 'tails')) };
  if (!Number.isInteger(sides) || sides < MIN_SIDES || sides > MAX_SIDES) return null;
  return { coin: false, sides, results: Array.from({ length: count }, () => random(sides) + 1) };
}

const article = (n) => (n === 8 || n === 11 || n === 18 || (n >= 80 && n <= 89) ? 'an' : 'a');

// The words after the player's name: "rolled a 17 on a D20", "rolled 3 and 5 on 2 D6 (total 8)", "flipped heads", "flipped 3 coins: heads, tails, heads".
export function rollText(roll) {
  const { results } = roll;
  if (roll.coin) return results.length === 1 ? `flipped ${results[0]}` : `flipped ${results.length} coins: ${results.join(', ')}`;
  if (results.length === 1) return `rolled ${article(results[0])} ${results[0]} on a D${roll.sides}`;
  const total = results.reduce((sum, n) => sum + n, 0);
  return `rolled ${results.slice(0, -1).join(', ')} and ${results.at(-1)} on ${results.length} D${roll.sides} (total ${total})`;
}

export const isRollText = (text) => typeof text === 'string' && /^(rolled|flipped|cascaded|revealed until|fetched) /.test(text);

// The roll sentences other players added since the last call. seen: a Map uid -> the highest entry number seen; a player seen for the first time is only
// remembered, so old rolls never come back after a refresh. Returns [{ uid, text }] oldest first.
export function newRolls(seen, branches, { me = null, match = null } = {}) {
  const found = [];
  for (const [uid, branch] of Object.entries(branches ?? {})) {
    if (uid === me || (match !== null && branch?.match !== match)) continue;
    const entries = Object.values(branch?.log ?? {}).filter((entry) => entry && Number.isInteger(entry.k) && typeof entry.t === 'string');
    const top = entries.reduce((max, entry) => Math.max(max, entry.k), 0);
    if (!seen.has(uid)) { seen.set(uid, top); continue; }
    const last = seen.get(uid);
    for (const entry of entries.filter((e) => e.k > last && isRollText(e.t)).sort((a, b) => a.k - b.k)) found.push({ uid, text: entry.t });
    seen.set(uid, Math.max(last, top));
  }
  return found;
}
