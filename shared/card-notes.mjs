// The notes the Alt picture shows beside a card (Kevin, 2026-11-25): what its keywords mean (shared/keyword-glossary.mjs), what its counters are and do, and its state
// on the table (summoning sick, doesn't untap). A face-down card shows nothing: its face is hidden. Plain data, no browser code.
import { keywordNotes, keywordNote } from './keyword-glossary.mjs';
import { COUNTER_WORDS } from './zones.mjs';
import { PT_COUNTERS, counterLabel, counterMenuIcon } from './counter-catalog.mjs';
import { effectNotes } from './end-of-turn.mjs';
import { isDamageKey } from './damage.mjs';

// (log entry 502: the icons come from shared/counter-catalog.mjs, the same map as the chips on the card; a copy of three here had drifted)

// card: a game card ({ k, ct, sick, nu, faceDown, tok, ... }). Returns [{ name, text, icon }] (text may be null: a keyword we have no words for).
// What a counter with a rule of its own does (log entry 503: Kevin, "what should we do for counters like Lore counter where it says its text is on the card?"),
// worded from the reminder text printed on the cards in our rules files. Other counters show their name and count, with no line.
const COUNTER_MEANINGS = {
  lore: 'A Saga gets one as it enters and after your draw step. Sacrifice it after its last chapter.',
  stun: 'If it would become untapped, remove one instead.',
  shield: 'If it would be dealt damage or destroyed, remove one instead.',
  finality: 'If it would die, exile it instead.',
};
export function cardNotes(card) {
  if (!card || typeof card !== 'object' || card.faceDown === true) return [];
  const notes = [];
  if (card.sick === true) notes.push({ name: 'Summoning sick', text: "Can't attack or use its tap abilities until your next turn.", icon: 'ability-summoning-sickness', state: true });
  if (card.ph === 1 || card.phased === true) notes.push({ name: 'Phased out', text: "Treated as though it doesn't exist. Phases in at your untap step.", icon: 'untap', state: true }); // (log entry 522)
  if (card.nu === true || card.noUntap === true) notes.push({ name: "Doesn't untap", text: 'Stays tapped when you untap all.', icon: 'untap', state: true });
  if (card.dm > 0) notes.push({ name: `${card.dm} damage`, text: 'Marked this turn. Gone when the turn ends.', icon: null, state: true }); // (shared/damage.mjs withDamage)
  notes.push(...effectNotes(card.eo)); // (until end of turn: grouped under its own heading in the preview, Kevin 2026-12-08)
  for (const [kind, count] of Object.entries(card.ct && typeof card.ct === 'object' ? card.ct : {})) {
    if (!Number.isInteger(count) || count <= 0 || isDamageKey(kind)) continue;
    const words = Object.hasOwn(COUNTER_WORDS, kind) ? COUNTER_WORDS[kind] : counterLabel(kind);
    const keyword = keywordNote(counterLabel(kind)); // (by its words: the key is first-strike, the keyword First strike; log entry 502) a keyword counter (flying, trample...) gives the card that keyword
    const one = PT_COUNTERS[kind]; // (+1/+0 and the like, 2026-12-04)
    const side = (d) => (d > 0 ? `+${count}` : d < 0 ? `-${count}` : d === 0 && one && one.some((v) => v < 0) ? '-0' : '+0');
    const text = one ? `${side(one[0])}/${side(one[1])} in all.` : kind === 'p' ? `+${count}/+${count} in all.` : kind === 'm' ? `-${count}/-${count} in all.` : keyword ? `Gives it ${keyword.name.toLowerCase()}: ${keyword.text.charAt(0).toLowerCase()}${keyword.text.slice(1)}` : COUNTER_MEANINGS[kind] ?? null;
    notes.push({ name: `${words.charAt(0).toUpperCase()}${words.slice(1)} counter${count === 1 ? '' : 's'} ×${count}`, text, icon: counterMenuIcon(kind) ?? (keyword?.icon ? `ability-${keyword.icon}` : null) ?? (kind.length > 1 ? `counter-${kind}` : null), counter: true }); // (the chip's icon first, so the note and the chip match)
  }
  for (const note of keywordNotes(card.k)) notes.push({ ...note, icon: note.icon ? `ability-${note.icon}` : null });
  return notes;
}
