// Which sounds a tutorial move makes (Kevin, 2026-12-12: "add sound effects to the tutorial in every possible scenario you can think of that would work well").
// Plain data, no browser code: soundsFor(before, after) compares the lesson's state before and after a move and names its sounds, most important first. The page plays the
// first MAX_SOUNDS of them, a moment apart (frontend/pages/tutorial/tutorial.js). The names are in SOUND_FILES (shared/sound-settings.mjs); `victory` means one of the victory sounds.
const ZONES = ['hand', 'battlefield', 'library', 'graveyard', 'exile', 'command']; // (as in runner.mjs; the stack is read separately)

export const MAX_SOUNDS = 3;
const SIDES = ['you', 'opp'];
const isLand = (card) => /\bLand\b/.test(card?.t ?? '');
const isCreature = (card) => /\bCreature\b/.test(card?.t ?? '');
// where each card is: uid -> "who zone"
function places(state) {
  const out = new Map();
  for (const who of SIDES) for (const zone of ZONES.filter((z) => z !== 'stack')) for (const card of state[who][zone] ?? []) out.set(card.uid, { who, zone, card });
  for (const item of state.stack) out.set(item.card.uid, { who: item.by, zone: 'stack', card: item.card });
  return out;
}
const moved = (was, now, from, to, test = () => true) => [...now].some(([uid, place]) => place.zone === to && was.get(uid)?.zone === from && test(place.card));
const keys = (object) => Object.keys(object ?? {});
const damageOf = (state) => SIDES.flatMap((who) => state[who].battlefield).reduce((sum, card) => sum + (card.dm ?? 0), 0);

// The move's own sounds come first (what you did, then what it caused), then a turn or step sound, and the lesson's victory sound last: the page waits a moment before
// playing victory, so it never covers the move. `commanders` is the uids of the commanders (they start in a command zone): one entering the battlefield plays the commander sound.
export function soundsFor(before, after, commanders = new Set()) {
  const out = [];
  const add = (name) => { if (!out.includes(name)) out.push(name); };
  const was = places(before);
  const now = places(after);
  const said = after.log.slice(before.log.length).join(' ');
  if (/ is countered\.| has no legal target\./.test(said)) add('tut-fizzle'); // a spell that does nothing
  else if (after.stack.length < before.stack.length) add('tut-resolve');
  if (after.stack.length > before.stack.length) add('tut-cast');
  if (moved(was, now, 'stack', 'battlefield', (card) => commanders.has(card.uid))) add('commander');
  if (keys(after.combat?.attacks).length > keys(before.combat?.attacks).length) add('tut-attack');
  const attached = [...now.values()].some((place) => place.card.att && place.card.att !== was.get(place.card.uid)?.card.att);
  if (keys(after.combat?.blocks).length > keys(before.combat?.blocks).length || attached) add('tut-block');
  if (moved(was, now, 'hand', 'battlefield', isLand)) add('tut-land');
  if (moved(was, now, 'battlefield', 'graveyard', isCreature) || moved(was, now, 'battlefield', 'exile', isCreature)) add('tut-die');
  if (SIDES.some((who) => after[who].life < before[who].life) || damageOf(after) > damageOf(before)) add('tut-hit');
  if (SIDES.some((who) => after[who].life > before[who].life)) add('tut-heal');
  if (moved(was, now, 'library', 'hand')) add('draw');
  const tapped = (state) => new Map(SIDES.flatMap((who) => state[who].battlefield).map((card) => [card.uid, card.tapped === true]));
  const tapWas = tapped(before);
  if ([...tapped(after)].some(([uid, on]) => tapWas.has(uid) && tapWas.get(uid) !== on)) add('tap');
  if ((after.looked?.length ?? 0) > (before.looked?.length ?? 0)) add('tick'); // a part of the card found (Read a card)
  if (after.wrong !== null && after.wrong !== before.wrong) add('poke'); // a wrong quiz answer
  if (after.active === 'you' && before.active !== 'you') add('yourturn'); // your turn begins
  else if (after.step !== before.step && !out.length) add('tick'); // the next step, when nothing else sounds
  if (after.done && !before.done) add('victory'); // the lesson is finished
  return out;
}
