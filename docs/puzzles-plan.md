# Puzzles: plan and overnight progress

Written 2026-12-19; Kevin said go ("Continue") the same night. The overnight loop rereads this file at the start of every step, does the next unticked step, ticks it with what was checked, and adds anything only Kevin can decide to "Questions for Kevin" instead of guessing.

## Morning summary (2026-12-19, written at the end of the night)
- **What's there:** `/puzzles`, with a Puzzles link in the top bar. Today's puzzle is at the top, then 10 puzzles by stars:
  - seven 1v1 puzzles, from 1 to 5 stars;
  - three pods of 4, at 3 and 4 stars.
- **How a puzzle plays:** on the lesson table, with Hint, Restart and Solution. Solved ones are kept in the browser, and a shown solution doesn't count.
- **Every puzzle is proven:** a solver searches every line a player could click. The solution wins, each bait line loses, and no win skips a key move.
- **The page check** plays every solution by real clicks.
- **Try first:**
  - `/puzzles/every-mana-counts` (5 stars, exact mana, two answers);
  - `/puzzles/answer-the-answer` (4 stars, a pod: Shock Ana in response to her counter).
- **Tests:** `npm run test:puzzles`, 6 suites, about 4 minutes. `npm test` and `npm run test:quick` never run them. Run it after any change to `shared/tutorial/runner.mjs`, which the lessons and puzzles share.
- **Changes the lessons see too:**
  - at a table of three or more, a player at 0 leaves the game (104.5, 800.4a);
  - Restart and Reset clear the last game's banners;
  - a line of more than four cards steps closer.
  - All 103 lessons still play through by clicking, and the tutorial page check passes.
- **Decisions for you:** the ones under "Questions for Kevin" further down. Also the option in "Tests of their own": a fast puzzle play-through inside `test:quick`, not built unless you say so.
- **Known limits:**
  - the best blocks don't weigh a planeswalker's loyalty;
  - Act of Treason has no behaviour yet;
  - Diabolic Edict picks your first creature by itself.
- **Not touched tonight:**
  - the floating stack (entry 579) is ready for your test, and the stack window stays until you say;
  - `main` was not pushed.
- **Commits:** on `development` only, from `777a7ef` (entry 579) to "Log entry 588". No subagents were used.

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
- [x] **3. A solver test** (`scripts/test-puzzles.mjs`): each puzzle's solution wins; each bait line loses; a bounded search over the legal moves (the menus' own choices, `shared/tutorial/choices.mjs`) finds every winning line up to the puzzle's length and fails the puzzle if one skips its key idea. Prints "All ... puzzle checks passed."
  - Done 2026-12-19: `shared/puzzles/solver.mjs`. It plays only the moves a player could click (each card's menu lines from `choicesFor`, plus Next, resolving the top of the stack, the usual damage split, and a waiting choice's answers), with the opponents answering. Depth first, at most the solution's length plus 6 moves, each state searched once with the most moves it had left, two untapped lands of the same name tried once, and at most 400,000 states (then "too big to search", which fails the puzzle). `certify(puzzle)`: the solution wins; after each bait line no win is left at all; and for each key action (the puzzle's `key`, or else the solution's real actions, by kind and card), no win without it. `shared/puzzles/index.mjs` lists the puzzles (none yet) with the lessons' cards and their `react`; `scripts/test-puzzles.mjs` certifies each one and prints its numbers. `scripts/test-puzzles-solver.mjs` (9 checks on "Win this turn" made a puzzle): at 8 life it certifies; at 7 the solver finds the win without the Goblin; a real bait (Shock your own Bears) passes, a false one (playing the Mountain) is caught, a refused one is caught; a short solution, an over-budget search; with a Counterspell waiting for a creature no win is found; two Mountains are one move. A broken copy that ignored the avoided move failed 3 of them; restored, same hash. The solver checks take about 24 seconds, in `test:puzzles` only. `test:quick` (142), the build and `check-tutorial-ui` (118) pass.
- [x] **4. The pages.** `/puzzles`: the daily puzzle at the top, then the rest by stars, with solved marks. `/puzzles/ID`: the lesson table with a puzzle bar (goal, Hint, Restart, Solution) and a short "Solved" or "Not this time" at the end. Routes like `/tutorial` (Vite dev server and Vercel). A "Puzzles" link in the top bar of every page that has one. UI text a few words.
  - Done 2026-12-19: the tutorial page serves `/puzzles` and `/puzzles/ID` in a puzzle mode (`BOOK` in `frontend/pages/tutorial/tutorial.js`), so a puzzle plays on the lessons' own table; `vercel.json` and `vite.config.js` rewrite both. The list: today's puzzle in the hero (`shared/puzzles/daily.mjs`: by the calendar day, every puzzle once in a fixed mixed order before any comes back), then a group per star count (Warm-up, Easy, Tricky, Hard, Expert) with the solved count and a check mark on each solved one (kept under `overloaded.puzzlesSolved`). A puzzle: stars in the top bar (filled and hollow, inline SVG), the goal, "Their answers", their hand face up (small pictures, Alt shows the big one, a click shows the details), "They block to lose the least.", Hint, Restart and Solution (plays the solution from the start, one move every 0.75 s; a shown solution is not marked solved). Puzzles in the top bar of the home, deck and tutorial pages (the tables have no top bar). `scripts/test-puzzles-pages.mjs` (18 checks: addresses, the rewrites, the daily pick). The first puzzle, "The open lane" (1 star), is in `shared/puzzles/duels.mjs` so the pages have something to show; the solver certifies it. Looked at the list, a puzzle and the shown solution at 1366x768: no page errors. `test:quick` (142), `test:puzzles` (5 suites), the build, `check-tutorial-ui` (118), `check-deck-ui` (296, its expected top-bar links now include Puzzles) and `check-lobby-ui` (68) pass.
- [x] **5. 1v1 puzzles**, about 7, from 1 to 5 stars. New card behaviour only when a puzzle needs it, each with tests. Cards come from the card list through `scripts/make-tutorial-cards.mjs`; never type a card's id or stats.
  - Done 2026-12-19 (log entries 584 and 585): seven puzzles in `shared/puzzles/duels.mjs`, two at 1 star, two at 2, and one each at 3, 4 and 5. All are certified by the solver: the solution wins, each bait line loses, and no line wins without each key action. The 5-star "Every mana counts" (13 life, Counterspell on your first spell, their Giant Growth on the Whiptail when a spell targets it, exactly 8 mana) searches 444,800 positions in about 100 s, so `test:puzzles` now takes about 2 minutes (`BUDGET` 1,000,000). Solver changes for it:
    - a damage count that also respects the mana left (`damageBound`, `manaValue`);
    - attackers declared in board order only (a bait line may not stop between declarations; certify refuses one);
    - a shorter position key without printed card data (same position counts for every puzzle, so nothing merged that shouldn't).
  - The lesson table now steps cards closer in a line longer than its four places (`linePlaces` in `frontend/pages/tutorial/tutorial.js`), so six lands stay inside the home. Lines of four or fewer are placed as before.
  - Checked: 19 solver checks, the 5 puzzle suites with Node's default memory, the 142 quick suites, the build, `check-tutorial-ui` (118), and screenshots of the list (Expert group, five filled stars) and the 5-star puzzle before and after its solution plays on the page (opponent at 0, "That's the line.", no page errors) at 1366x768. Known limit, unchanged: the best blocks weigh poison, life and creatures, not a planeswalker's loyalty (`bestBlocks`), so no puzzle should hinge on an attacked planeswalker until that is added.
- [x] **6. Pod puzzles**, about 3, with three opponents, 3 stars and up. Engine fixes if the pod needs them. Found in step 4: the page draws only the first opponent's battlefield (`renderLesson` places `state.opp`), so a pod needs the others' cards drawn in their frames.
  - Done 2026-12-19: `shared/puzzles/pods.mjs`, three pod puzzles: "Stop the leader" (3 stars, only Cy; Ana counters spells aimed at Cy; 16,619 positions, 3 s), "First things first" (3 stars, Bo's counter leaves with Bo; 66,757, 8 s), "Answer the answer" (4 stars, Shock Ana in response to her counter, Bo pings on attack; 198,249, 26 s).
    - Engine: at a table of three or more, a player at 0 leaves the game with everything they own (104.5, 800.4a; `leaveGame` in `shared/tutorial/runner.mjs`). Combat damage to a player who left isn't dealt (800.4e), and their scripted answers stop. 4 checks in `test-tutorial-combat` (124 pass; a broken copy failed them).
    - Blocks: they block once the stack is empty, once a turn (`state.blocksDone`; 500.2, 509.1). An attacker killed by an answer isn't blocked, and `playOut` resolves the stack before Next. 2 checks in `test-puzzles-reactions` (16 pass; a broken copy failed one, restored, same hash).
    - Page: every opponent's cards are drawn in their frame (`renderLesson`), a player who left keeps a dimmed pill (`.tut-out`), and their cards' exits animate.
    - Checked: test:quick (142 suites), test:puzzles (5 suites; certify 155 s for 10 puzzles), the build, check-tutorial-ui (118), check-source-hygiene (522). Screenshots at 1366x768 of all three, with two solutions played on the page (all at 0, "That's the line.", no page errors).
- [x] **7. Page check** `scripts/check-puzzles-ui.mjs`: one check per player action (open the daily, a wrong line fails, a hint, a restart, the solution line wins, solved is kept), screenshots at 1366x768, looked at.
  - Done 2026-12-19: `scripts/check-puzzles-ui.mjs` (port 5232, in `test:puzzles` only), 551 checks. The list and today's puzzle with its Play button, passing the turn fails ("Not this time"), Restart (back as it began, and the old banners gone), every hint, a solve by clicking, and the solve kept after a reload. Then every puzzle's solution played by real clicks, each click checked against the engine, with every card starting inside its player's frame.
    - The click code moved from `check-tutorial-flow.mjs` to `scripts/lib/lesson-clicks.mjs` and is shared. The lesson flow check passes after the move (103 lessons, 2,547 checks).
    - Fixed: Restart and Reset clear the old game's turn and step banners (`clearSweeps` in `src/vfx.js`; the new check failed before the fix). "Answer the answer" attacks without aiming once only Cy is left, as the page offers (re-certified, 198,249 positions).
    - Checked: test:quick (142), test:puzzles (6 suites), the build, check-tutorial-ui (118), check-source-hygiene. Screenshots at 1366x768: the list, a failed puzzle, a hint after Restart, a solve.
- [x] **8. Docs:** `docs/features-puzzles.md`, a line in `CLAUDE.md`'s "Where the details are" and `npm run test:puzzles` under "Run and check", the log, the `/logs/` page.
  - Done 2026-12-19: `docs/features-puzzles.md` (what it is, where things are, adding a puzzle, known limits, tests, and a note per step), two lines in `CLAUDE.md` (141 lines, 26.7 KB), one in `docs/tooling.md`, log entry 588, `/logs/` rebuilt. Checked: test:quick, test:puzzles, the build, check-tutorial-ui, check-source-hygiene on the final code; a screenshot of `/logs/` with entry 588.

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
- (step 6) Should Act of Treason get real behaviour in the lesson engine (control until end of turn, untap, haste)? Today it is only in a quiz lesson. It would allow a pod puzzle where a borrowed creature leaves the game with its owner (800.4a), so the owner must stay in until it has hit.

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
