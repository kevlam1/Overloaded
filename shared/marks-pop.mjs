// The marks that spring out beside a card on the battlefield while the pointer is on it (Kevin, 2026-12-18: "simply having your cursor over the card pops the counters
// and marks from the card beside it... different from card preview because it quickly shows all the marks and counters on the card instead of details").
// Every counter (the card itself shows four at most), the power and toughness now, damage, effects until end of turn, loyalty, and the state marks. Plain data
// in, plain data out, so Node tests can load it (scripts/test-marks-pop.mjs); src/marks-pop.js draws it.
import { counterChips, statsOf, changeParts, shortNumber } from './marks.mjs';
import { effectWords } from './end-of-turn.mjs';

// card: as the table draws it (dm: this turn's damage, shared/damage.mjs withDamage). printed: its printed power and toughness ("3/3") or null.
// Returns [{ text, tone, icon? }]: tone is 'pt' | 'up' | 'down' | 'hurt' | 'count' | 'eot' | 'state'. [] when the card has no marks: nothing pops.
export function popLines(card, printed = null) {
  if (!card || card.faceDown === true && !card.ct) return [];
  const lines = [];
  const stats = statsOf(card, printed);
  const changed = Boolean(changeParts(card));
  const hurt = card.dm > 0 ? card.dm : 0;
  if (stats && (changed || hurt)) {
    const tone = hurt ? 'hurt' : stats.shift.power + stats.shift.toughness > 0 ? 'up' : stats.shift.power + stats.shift.toughness < 0 ? 'down' : 'pt';
    lines.push({ text: `${shortNumber(stats.power)}/${shortNumber(stats.toughness - hurt)}`, tone });
  } else if (changed) {
    const parts = changeParts(card);
    lines.push({ text: `${parts.power}/${parts.toughness}`, tone: parts.power.startsWith('-') && parts.toughness.startsWith('-') ? 'down' : 'up' });
  }
  if (hurt) lines.push({ text: `${shortNumber(hurt)} damage`, tone: 'hurt' });
  for (const chip of counterChips(card)) {
    const tone = chip.kind === 'p' ? 'up' : chip.kind === 'm' ? 'down' : 'count';
    lines.push({ text: chip.kind === 'l' ? `Loyalty ${shortNumber(chip.count)}` : `${chip.word} ×${shortNumber(chip.count)}`, tone, ...(chip.icon ? { icon: chip.icon } : {}) });
  }
  for (const words of effectWords(card.eo)) lines.push({ text: `${words} this turn`, tone: 'eot' });
  if (card.sick === true) lines.push({ text: 'Summoning sick', tone: 'state' });
  if (card.noUntap === true) lines.push({ text: "Doesn't untap", tone: 'state' });
  if (card.phased === true) lines.push({ text: 'Phased out', tone: 'state' });
  return lines;
}
