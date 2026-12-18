// The turn handoff (Kevin, 2026-12-08): when the turn passes, a sweep crosses the table saying whose turn it is now, "Your turn" in my color, or a thinner "Bob's turn"
// in theirs (frontend/src/vfx.js draws it). Plain JavaScript with no browser code, so Node tests can load it (scripts/test-turn-handoff.mjs).
// It shows only when this page SAW the turn change: the first turn a page sees (it has just loaded, or was refreshed) is only remembered, so a refresh never replays it,
// and the start of a match is left to the who-goes-first reveal. A take-back (the turn number going down) shows nothing, and neither does a turn with no one in its seat.

// One step: `seen` is what the last step returned as `seen` ({ match, turn }, or null before the first), `now` the turn as the page draws it ({ match, turn, uid, name }).
// Returns { seen, show } where show is null or { mine, uid, title, line }: title "Your turn" or "Bob's turn", line "Turn 5".
export function handoffStep(seen, now, myUid) {
  const turn = Number.isSafeInteger(now?.turn) ? now.turn : null;
  const match = now?.match ?? null;
  if (turn === null) return { seen: seen ?? null, show: null };
  const next = { match, turn };
  if (!seen || seen.match !== match || turn <= seen.turn || !now.uid) return { seen: next, show: null };
  const mine = now.uid === myUid;
  const name = typeof now.name === 'string' && now.name.trim() ? now.name.trim() : null;
  if (!mine && !name) return { seen: next, show: null };
  return { seen: next, show: { mine, uid: now.uid, title: mine ? 'Your turn' : `${name}'s turn`, line: `Turn ${turn}` } };
}

// The step band (Kevin, 2026-12-17: the tutorial's band for each step, brought to the tables): one step of the same idea for the step of the turn. `seen` is what the last call
// returned as `seen` (or null), `now` is { match, turn, uid, step } as the page draws it. It shows only a step this page SAW change inside one turn of one player: a new turn
// (the turn band shows then), a new match, a first look (a refresh) or no change show nothing. Returns { seen, show } where show is null or { uid, step }.
export function stepSeen(seen, now) {
  const turn = Number.isSafeInteger(now?.turn) ? now.turn : null;
  const step = Number.isSafeInteger(now?.step) ? now.step : null;
  if (turn === null || step === null) return { seen: seen ?? null, show: null };
  const next = { match: now.match ?? null, turn, uid: now.uid ?? null, step };
  const same = seen && seen.match === next.match && seen.turn === turn && seen.uid === next.uid;
  return { seen: next, show: same && seen.step !== step && next.uid ? { uid: next.uid, step } : null };
}
