// Priority on the live table (Kevin, 2026-12-08: "Priority ping is good; ensure it works well with our current stack function; consider upgrading it if needed."):
// when a card is on top of the shared stack (shared/stack.mjs, shared/stack-sync.mjs), every other player still in the game is asked to pass or respond, and the stack
// window shows where each one stands. Casual: nothing happens by itself. A player still presses Resolve top, and when everyone else has passed the caster's page says so.
// A player's answer is public/{uid}/pr = { s: the stack item's id, r: 'p' (pass) or 'h' (hold: responding) } (rules batch 5). A new top card is a new round: an answer
// for another item counts for nothing. Plain logic with no browser code (scripts/test-priority.mjs).
import { topCard } from './stack.mjs';

const ITEM_ID = /^s([1-9][0-9]{0,8})$/;

// A stored answer as { s, r }, or null.
export function readAnswer(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.s !== 'string' || !ITEM_ID.test(raw.s) || (raw.r !== 'p' && raw.r !== 'h')) return null;
  return { s: raw.s, r: raw.r };
}

// The round for the top card of the stack, or null when there is none:
// { item, caster, rows: [{ uid, state: 'passed' | 'holding' | 'waiting' }] for every player in `players` (uids still in the game, in turn order) but the caster, allPassed }.
// A card with no owner yet was just put there by this page (the owner is filled in as it is stored, shared/stack-sync.mjs packStack): its caster is `me`.
export function priorityRound(stack, players, branches, me = null) {
  const item = topCard(stack ?? { items: [] });
  if (!item) return null;
  const caster = item.owner ?? me;
  const rows = (players ?? []).filter((uid) => uid !== caster).map((uid) => {
    const answer = readAnswer(branches?.[uid]?.pr);
    return { uid, state: answer?.s !== item.id ? 'waiting' : answer.r === 'p' ? 'passed' : 'holding' };
  });
  return { item, caster, rows, allPassed: rows.length > 0 && rows.every((row) => row.state === 'passed') };
}

// Whether my page asks me: I am in the round (not the caster, still playing) and have not answered it.
export const asksMe = (round, me) => Boolean(round?.rows.some((row) => row.uid === me && row.state === 'waiting'));

// The words for the stack window: "Alice passed, Bob is responding, waiting for Carol." (mine: "you passed", "you are responding", "waiting for you"; the first letter is a capital). names: uid -> name.
export function roundWords(round, names = {}, me = null) {
  if (!round || round.rows.length === 0) return '';
  if (round.allPassed) return 'Everyone passed.';
  const words = round.rows.map((row) => {
    const mine = row.uid === me;
    const name = mine ? 'you' : names[row.uid] ?? 'A player';
    if (row.state === 'passed') return `${name} passed`;
    if (row.state === 'holding') return `${name} ${mine ? 'are' : 'is'} responding`;
    return `waiting for ${mine ? 'you' : name}`;
  }).join(', ');
  return `${words[0].toUpperCase()}${words.slice(1)}.`;
}

// The stack's ids start again at s1 once it is empty (an empty stack is not stored), so a new card could get the id of one already answered, and an old "pass" would count
// for it. The page numbers new items above every stored answer: the smallest `next` that is safe, given every player's public branch.
export function nextAboveAnswers(branches) {
  let next = 1;
  for (const branch of Object.values(branches ?? {})) {
    const answer = readAnswer(branch?.pr);
    if (answer) next = Math.max(next, Number(ITEM_ID.exec(answer.s)[1]) + 1);
  }
  return next;
}
