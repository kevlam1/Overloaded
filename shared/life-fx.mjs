// What a change of a life total shows on screen (frontend/src/vfx.js draws it). Plain JavaScript with no browser code, so Node tests can load it (scripts/test-life-fx.mjs).
// Kevin, 2026-12-08: life change feedback. The number rolls to the new total, flashes green for a gain or red for a loss, the change ("+3", "-7") floats up from it,
// and a loss of BIG_LOSS or more also shakes it. Every player's total gets it, mine and the ones that come from the database alike: shared/life-moves.mjs `showLife`
// tells the page when a total it shows has changed, so no page needs code of its own and nothing new is stored.
import { lifeText } from './life-moves.mjs';

export const BIG_LOSS = 5; // a loss this large or larger is a big hit: the number shakes and the change is drawn larger
export const ROLL_MS = 450; // how long the number takes to roll to the new total
const MINUS = String.fromCharCode(0x2212); // (the real minus sign, as on the - buttons; written from its number, see scripts/check-source-hygiene.mjs)

// The change from one total to another: { kind: 'gain' or 'loss', amount, big, text }, or null when there is none (the same total, or a number that is not a total).
export function lifeChange(from, to) {
  if (!Number.isFinite(from) || !Number.isFinite(to) || from === to) return null;
  const amount = Math.abs(to - from);
  const kind = to > from ? 'gain' : 'loss';
  return { kind, amount, big: kind === 'loss' && amount >= BIG_LOSS, text: `${kind === 'gain' ? '+' : MINUS}${lifeText(amount)}` };
}

// The total shown part way through the roll: `progress` from 0 (the old total) to 1 (the new one), quick at first and slowing down at the end.
// A whole number always, and exactly the new total at the end, however large the change.
export function rollValue(from, to, progress) {
  const t = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 1));
  if (t === 1) return to;
  const eased = 1 - (1 - t) ** 3;
  return Math.round(from + (to - from) * eased);
}
