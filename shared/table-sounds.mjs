// The tutorial's move sounds on the tables (Kevin, 2026-12-17: "Everyone's moves": you hear your own moves and the other players'). Plain data, no browser code, so Node
// tests can load it (scripts/test-table-sounds.mjs). The tables have no rules engine, so a sound is read from what changed on the table, not from what a player meant:
// a land arriving on a battlefield, a creature reaching a graveyard or exile from the battlefield, a life total going down or up, a stack growing or shrinking, a new attack
// or block. The page plays at most MAX_SOUNDS of them, a moment apart (as the tutorial does). The names are sounds of shared/sound-settings.mjs (SOUND_FILES).
export const MAX_SOUNDS = 3;
export const SOUND_GAP_MS = 130;

const isLand = (card) => /\bLand\b/.test(card?.t ?? '');
const isCreature = (card) => /\bCreature\b/.test(card?.t ?? '');
const uidsOf = (cards) => new Set((cards ?? []).map((card) => card.uid));

// One player's public zones and life, before and after: { zones: { battlefield, graveyard, exile }, life }. Either may lack life (then life makes no sound).
export function zoneSounds(before, after) {
  const out = [];
  if (!before || !after) return out;
  const fieldBefore = uidsOf(before.zones?.battlefield);
  const arrived = (after.zones?.battlefield ?? []).filter((card) => !fieldBefore.has(card.uid));
  if (arrived.some(isLand)) out.push('tut-land');
  const leftField = new Map((before.zones?.battlefield ?? []).map((card) => [card.uid, card]));
  const pileBefore = (zone) => uidsOf(before.zones?.[zone]);
  const died = ['graveyard', 'exile'].some((zone) => { const was = pileBefore(zone); return (after.zones?.[zone] ?? []).some((card) => !was.has(card.uid) && isCreature(leftField.get(card.uid))); });
  if (died) out.push('tut-die');
  if (Number.isFinite(before.life) && Number.isFinite(after.life)) {
    if (after.life < before.life) out.push('tut-hit');
    else if (after.life > before.life) out.push('tut-heal');
  }
  return out;
}

// The table's stack, by how many items it holds: one more is a cast, one fewer a resolve.
export function stackSounds(before, after) {
  if (!Number.isInteger(before) || !Number.isInteger(after) || before === after) return [];
  return [after > before ? 'tut-cast' : 'tut-resolve'];
}

// Combat, by how many attacks and blocks the table has: more of either sounds. { attacks, blocks } each.
export function combatSounds(before, after) {
  if (!before || !after) return [];
  const out = [];
  if (after.attacks > before.attacks) out.push('tut-attack');
  if (after.blocks > before.blocks) out.push('tut-block');
  return out;
}

// What a page plays for the sounds named in one moment: each once, in order, at most MAX_SOUNDS.
export const soundsToPlay = (names) => [...new Set(names)].slice(0, MAX_SOUNDS);
