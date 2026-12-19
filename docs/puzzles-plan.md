# Puzzles: plan and overnight progress

Written 2026-12-19; Kevin said go ("Continue") the same night. The overnight loop rereads this file at the start of every step, does the next unticked step, ticks it with what was checked, and adds anything only Kevin can decide to "Questions for Kevin" instead of guessing.

## What Kevin asked for (2026-12-19)
A new, familiar tab, "Puzzles", that works like Lessons: the player can only do what the board allows. Like a chess site's daily puzzles, there is a specific line of play that wins. 1v1 or a full pod of 4, and very open in the kinds of scenarios. Like the "Win this turn" lesson (`combat-win-this-turn`), but much more in depth. His model is the puzzle duels of a handheld card game series of the late 2000s: the board is set up so a win exists, and the puzzles were hard. Kevin, 2026-12-19, about them: "you are handed a pre-set board state and specific cards to win in a single turn. Many puzzles intentionally include "bait" cards in your hand or Extra Deck that trigger traps or lock you out of lethal if you play them." And: "Time doesnt really matter and the few trues well its either you do it or not i guess." (The products he named stay out of the repo's files, like the reference products of his design notes.)

## How Claude reads it
- **Where:** its own page in the site's top bar, "Puzzles", at `/puzzles` (the list) and `/puzzles/ID` (one puzzle), built from the lesson table: the same engine, the same table, the same menus, so it looks and feels like Lessons.
- **A puzzle:** a fixed board for every player, your hand, life totals, what the opponents hold (shown face up), and a goal, almost always "Win this turn". There is a designed line; a wrong line fails, and the player tries again, asks for a hint, or sees the solution.
- **Any winning line counts.** In Magic many orders do the same thing (which land to tap first), so the page checks the goal, not the exact order. Each puzzle is built so that only its key idea wins, and a solver test proves it (step 3). That gives the "specific order" feel without failing a player for tapping a Forest before a Mountain.
- **Bait is the heart of it** (Kevin's note above). Puzzles of 3 stars and up have bait: cards in your hand, your command zone or your graveyard that look like lethal but set off an opponent's shown answer, spend the mana or the land drop the real line needs, or shut the real line off. The game's "Extra Deck" is closest to our command zone and cards castable from the graveyard.
- **Difficulty: 1 to 5 stars, drawn as filled and hollow stars** (Kevin, 2026-12-19: "Lets do star difficulties and hollowed stars. 1-5 stars, ensure proper difficulty scaling. 1-2 stars probably shouldn't need bait cards, especially #1"). Each star adds one kind of difficulty to the one below:

  | Stars | Ideas to find | Actions | Bait cards | Opponent |
  |---|---|---|---|---|
  | 1 | one | about 3 to 5 | none | no answers |
  | 2 | two in a chain (order matters: mana, a trigger) | about 5 to 7 | none | no answers |
  | 3 | two | about 6 to 9 | 1 | one shown answer to play around |
  | 4 | three (using their cards, ordering triggers) | about 8 to 12 | 2 | one or two answers |
  | 5 | three or more, exact damage, often several players | 10 or more | 3 or more | several answers, or a lock that punishes the obvious line |

  1 star is the way in, about as hard as the "Win this turn" lesson. 1v1 or pod is a separate label (pods likely from 3 stars). The solver test measures each puzzle (ideas, actions, bait cards, answers, winning lines) and fails one that does not fit its stars. The stars are small inline SVG shapes (width, height and fill set), read as "3 of 5 stars". Tonight: about two puzzles per star, 10 in all.
- **No timer, no try count, no rating:** solved or not. Restart as often as you like; Hint and Solution stay.
- **Harder than "Win this turn"** through: opponents with open answers that react on a script, shown up front ("Holds Counterspell, 2 Islands open: counters your first spell"); exact damage; the order of mana, triggers, sacrifices and untaps; using the opponent's own cards; decoy cards that look useful; and, in pods, several players to take out in one turn.
- **Pods:** the engine already seats `opp2` and `opp3` (the Commander lessons). A pod puzzle's goal can be "take out all three", "take out the player about to win", or commander damage.
- **Daily:** one puzzle a day, picked by the date from the set, as on the chess site. Solved puzzles are kept in the browser, like lesson progress.

## Steps (one per loop pass: build, test, screenshot, commit and push to `development`, log)
- [x] **1. Research and the format.** What made the handheld game's puzzle duels hard (deep research, several sources: how a puzzle states its board, what bait looks like, how traps and locks punish the wrong card), how chess puzzle sites run daily puzzles (one line, hints), and how Magic puzzle makers state their rules (what the opponent knows and does, no draws, hidden cards shown). Notes below, in our own words; no puzzle copied. Then the puzzle fields: `id`, `title`, `stars` 1 to 5, `pod` (2 or 4 players), `setup`, `goal`, `fail`, `reactions`, `hints`, `explain`, `solution`, `bait` (the bait cards, and for each the tempting line that must lose).
  - Done 2026-12-19: the notes below; `shared/puzzles/format.mjs` (`STAR_RULES`, `measure`, `puzzleProblems`); `scripts/test-puzzles-format.mjs` (15 checks: the "Win this turn" lesson passes as a 1-star puzzle with 6 actions; bait at 1 star, a 3-star puzzle without bait or answers, a bait card that is not yours, a pod of 4 without three opponents, a bad id, 6 stars, no goal or fail, and a non-drill are refused; a mana creature tapped counts as an action, a land does not); `npm run test:puzzles` (`--puzzles` in `scripts/test-all.mjs`) runs only it, and `test:quick` still runs its 142 suites without it. Build and `check-tutorial-ui` (118) pass.
- [x] **2. Scripted opponents.** `reactions` in the lesson engine: when you cast a matching spell, attack with a matching creature, or a trigger goes on the stack, an opponent casts a named card, blocks, or activates something, paying with their own open mana. Unit tests, one per kind of reaction.
  - Done 2026-12-19: `shared/puzzles/reactions.mjs`. A reaction is `{ who, when, times, do }`; `when` is a cast (by type, name, card or target), an activation, a land played, attackers declared (at least `min`), or a step reached; `$spell` and `$card` stand for what you just did. A reaction is first tried on a copy of the game: if they can't do it, they don't, and your action stands. Blocks (`blocks: 'best'` by default): each defending player tries every way to block, plays combat out in the engine with no more spells, and keeps the most life, then the fewest of their creatures lost, the most of yours killed, the fewest blockers (more than 4096 ways: no blocks). `withReactions(puzzle)` gives the engine its `react`; the engine is unchanged. `scripts/test-puzzles-reactions.mjs` (14 checks, one per kind: a counter on your creature, then resolving it, once only, not on another type, skipped when they can't pay; attackers declared, 1 vs 2; a step reached; a chump block to survive, life after damage; the blocker that lives and kills yours; `blocks: 'none'`; a tapped creature; a pod of four). A broken copy that dropped life from the blocks' score failed 3 of them; restored, same hash. `test:puzzles` (2 suites), `test:quick` (142), the build and `check-tutorial-ui` (118) pass.
- [ ] **3. A solver test** (`scripts/test-puzzles.mjs`): each puzzle's solution wins; each bait line loses; a bounded search over the legal moves (the menus' own choices, `shared/tutorial/choices.mjs`) finds every winning line up to the puzzle's length and fails the puzzle if one skips its key idea. Prints "All ... puzzle checks passed."
- [ ] **4. The pages.** `/puzzles`: the daily puzzle at the top, then the rest by stars, with solved marks. `/puzzles/ID`: the lesson table with a puzzle bar (goal, Hint, Restart, Solution) and a short "Solved" or "Not this time" at the end. Routes like `/tutorial` (Vite dev server and Vercel). A "Puzzles" link in the top bar of every page that has one. UI text a few words.
- [ ] **5. 1v1 puzzles**, about 7, from 1 to 5 stars. New card behaviour only when a puzzle needs it, each with tests. Cards come from the card list through `scripts/make-tutorial-cards.mjs`; never type a card's id or stats.
- [ ] **6. Pod puzzles**, about 3, with three opponents, 3 stars and up. Engine fixes if the pod needs them.
- [ ] **7. Page check** `scripts/check-puzzles-ui.mjs`: one check per player action (open the daily, a wrong line fails, a hint, a restart, the solution line wins, solved is kept), screenshots at 1366x768, looked at.
- [ ] **8. Docs:** `docs/features-puzzles.md`, a line in `CLAUDE.md`'s "Where the details are" and `npm run test:puzzles` under "Run and check", the log, the `/logs/` page.

## Tests of their own (Kevin, 2026-12-19: "puzzles will have its own tests so when im working on a other part of the site it wont run puzzles")
- A new `npm run test:puzzles` (`scripts/test-all.mjs --puzzles`) runs only the puzzle suites: the format and reaction unit tests, the solver test, and the page check. `npm test` and `npm run test:quick` do not run them.
- The risk Claude raised: puzzles share the lesson engine (`shared/tutorial/runner.mjs`), so an engine change made for lessons could break a puzzle with no warning until `test:puzzles` runs. Option for Kevin to decide later (not built unless he says so): a fast puzzle play-through (under a second) in `test:quick`.
- Tonight every step runs `test:puzzles` as well as `test:quick`, the build and `check-tutorial-ui`.

## Rules for the night
- **Cost (Kevin, 2026-12-19: "use 1 subagent if and only if it is important or low low cost since i AM running opus 5.5 extra on the $20 plan. Make the call yourself.")** At most one subagent all night, only if it is important or cheap. Keep reads targeted, outputs short, and checks to the ones a step needs.
- Push only to `development`, never `main`. No attribution lines. Say the range in the log entry's checks.
- Every step: `npm run test:quick`, `npm run test:puzzles`, the build, `check-tutorial-ui` (the lessons must keep working); a screenshot of anything visible.
- No new dependency. No paid service. No live database checks (nothing here touches it).
- A question only Kevin can answer: write it under "Questions for Kevin", pick nothing, go on with what does not depend on it.
- Log entries in Kevin's voice, dated with `date`, with Claude's mistakes; rebuild `/logs/`.
- Delete scratch files and screenshots; stop only the browsers the checks started.
- If a step fails twice the same way, write down why and move to the next step.
- Stop when every step is ticked, then write "Morning summary" at the top of this file.

## Questions for Kevin
(none yet)

## Research notes (step 1, 2026-12-19; web searches, and Kevin's own description)
- **The handheld series' puzzle duels:** a fixed duel and a win within one turn. The player may look at everything normally hidden (the order of both decks, the opponent's face-down cards and hand), so the puzzle is a closed problem. Some puzzles need the opponent's own cards. Kevin: bait cards in the hand or the extra pile set off traps or lock you out of lethal. There were a few tries per puzzle; Kevin does not want them ("either you do it or not").
- **Magic puzzle columns' conventions:** the opponent has no responses unless the puzzle says so; where the opponent chooses, assume the choice that stops your win; they block to lose the least, chump blocks included; unseen zones do not matter (no draws, the library is irrelevant), so the puzzle is solvable with exactly what is shown; a card's own text beats the general rules (CR 101.1).
- **Chess puzzle sites:** one position, one best line, the opponent's replies play themselves, a wrong move ends the attempt; the daily puzzle is the same for everyone that day.
- **What this means for ours:**
  1. Everything is shown: opponents' hands face up, and a short list of what each will do (`answers`). Libraries are hidden and never matter (no draws, unless a card says what the top card is).
  2. An opponent's answers are their "traps": a trigger and a response, shown up front ("Counters your first spell."), played by the engine (`reactions`, step 2).
  3. Blocks are the opponent's best: the engine tries every way to block (the boards are small) and picks the one that keeps them alive, or loses the least life (step 2).
  4. A wrong line ends the moment the goal can no longer be reached (`fail`), with "Not this time" and Restart.
  5. Bait lives in your hand, your command zone and your graveyard (cards castable from there).

## Puzzle format (shared/puzzles/format.mjs)
A drill lesson plus: `stars` 1 to 5, `pod` 2 or 4, `aim`, `ideas` (the key ideas, shown after solving), `answers` (shown before), `bait` [{ `ref`, `why`, `line` }], and later `reactions` (step 2). `measure(puzzle)` counts ideas, actions (not Next, not passing, not tapping a land), bait and answers, and `puzzleProblems` refuses a puzzle outside its star's row of `STAR_RULES`.
