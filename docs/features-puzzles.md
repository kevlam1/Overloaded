# Puzzles (`/puzzles`)

The plan, the research notes and the overnight build of 2026-12-19 are in `docs/puzzles-plan.md`. This file says what is built and how to change it. Newest note first.

## What it is
- "Win this turn" puzzles (Kevin, 2026-12-19), and "survive their attack" puzzles that start in the opponent's turn (2026-12-21): a set board, your hand, and one line of play that wins; no timer, no try count. 1 to 5 stars (filled and hollow), and Master: six, the sixth red (Kevin, 2026-12-21); 1v1 or a pod of 4. From 3 stars, some cards are bait: they look right and lose. Opponents have scripted answers, shown before you start, and block to lose the least.
- A wrong line plays on until the turn ends, then says only "Not this time" (Kevin, 2026-12-19, entry 590): a fail never says why, and a puzzle doesn't fail as soon as it can't be won. Each bait's `why` is for the tests and the puzzle's author, not the page.
- `/puzzles` lists them: one group per star count (Warm-up, Easy, Tricky, Hard, Expert, Master), with a check mark on each one solved in this browser (`overloaded.puzzlesSolved`).
- `/puzzles/ID` plays one on the lessons' own table: the tutorial page in its puzzle mode (`PUZZLE_MODE` and `BOOK` in `frontend/pages/tutorial/tutorial.js`). The coach shows the goal, their answers, their hand face up, Hint, Restart and Solution. Solution is locked until that puzzle is solved once in this browser (Kevin, 2026-12-21). A shown solution is never marked solved.
- Every puzzle says what it asks, in the list and in the coach: Win this turn, Survive their attack, or Take out a player this turn (`goalOf` in `format.mjs`). Its `aim` is the numbers, word for word what `goalOf` says ("Take them from 4 to 0.", "They attack. You have 2 life."), and `puzzleProblems` refuses any other.

## Where things are
| File | What it holds |
|---|---|
| `shared/puzzles/duels.mjs`, `pods.mjs` | The puzzles: 1v1, and pods of 4. |
| `shared/puzzles/master.mjs` | The Master puzzles (6 stars). |
| `shared/puzzles/survive.mjs` | The survive puzzles: their attack is declared; reach your own turn alive. In the list they mix in by stars (Kevin, 2026-12-21). |
| `shared/puzzles/index.mjs` | `PUZZLES` (sorted by stars) with the lessons' cards and each puzzle's `react`; `puzzleById`. |
| `shared/puzzles/format.mjs` | The fields, `STAR_RULES` (what each star count allows), `measure`, `puzzleProblems`, `goalOf` (the goal's kind, its label and the aim it must have). |
| `shared/puzzles/reactions.mjs` | The opponents: scripted answers (`reactions`) and best blocks. |
| `shared/puzzles/solver.mjs` | `certify(puzzle)`: proves a puzzle by searching every line a player could click. |
| `shared/puzzles/route.mjs` | The addresses. |
| `shared/tutorial/runner.mjs` | The lesson engine the puzzles run on (shared with every lesson). |

## Adding a puzzle
1. Add it to `duels.mjs` or `pods.mjs`. Cards come from the lessons' card table (`shared/tutorial/lessons/index.mjs`, `CARDS`). A card not in it is added through `scripts/make-tutorial-cards.mjs`. Never type a card's id or stats.
2. Write the `aim` that `goalOf` gives (`puzzleProblems` names it when it differs). Fill every field `puzzleProblems` asks for, within its row of `STAR_RULES`: ideas, actions, bait and answers are counted. No bait at 1 or 2 stars. Ideas and answers are at most 48 characters.
3. Write `answers` (shown before the puzzle) to match `reactions` exactly. A reaction fires at most `times` (default 1), and is skipped when they can't pay for it or have left the game.
4. Write the `solution` as the moves a player can click. Once only one opponent is left (the others left the game), an attack has no aim, because the page offers a plain Attack.
5. Set `lethal` to the players the goal takes to 0, so the solver can cut lines that can't deal that much.
6. Run `npm run test:puzzles`. The solver must show that the solution wins, every bait line loses, and no win skips a key action. The page check then plays the solution by clicking.
7. A puzzle the solver can't finish within `BUDGET` (1,000,000 positions) fails. Shrink the board: every extra land or creature multiplies the lines.
8. A survive puzzle: `setup.active: 'opp'`, `step: 'attackers'`, their attack in `setup.opening`, `blocks: 'none'`, no `lethal`; the goal is `state.active === 'you'`, the fail `state.lost === 'you'`. The solver acts only in Blockers there (their attack step isn't one of its windows), so a bait line ends with a Next into Blockers, and the solution casts any flash creature in their attack step.
9. `certify` ignores targets: a second target that also wins passes. To see one, search again while avoiding the exact move: `search(start(puzzle), puzzle, { avoid: (move) => ... })`. The other session's checker did this for every move (`--strict`).

## Known limits
- The best blocks weigh poison, life and creatures, not a planeswalker's loyalty, so no puzzle should depend on an attacked planeswalker.
- Act of Treason has no behaviour in the engine yet (a question for Kevin in the plan). Control Magic's creature can't attack the turn it is taken.
- Diabolic Edict picks the first creature by itself. Never aim it at you. At an opponent, list first the creature a real player would give up, and cast it before they can flash one in (a new creature goes to the end of the list, so the Edict would take their best one).
- Boggart Ram-Gang can't start in a hand: its hybrid cost `{R/G}` breaks the cost parser. On the battlefield it is fine.
- The solver never tries a harmful move at your own side or a helpful one at an opponent's creature, so a puzzle can't need Swords or Unsummon on your own creature, or a pump on theirs.
- In Blockers, a block is accepted after a spell, so a creature flashed in during Blockers can still block (real Magic declares blocks as the step begins, 509.1). A survive puzzle's explain says to cast it in their attack step.
- A `step` answer fires on the Next into that step, before your moves in it. In their turn, "they pump after you block" can't be scripted.
- Commander damage isn't modeled (commander tax is).

## Tests
- `npm run test:puzzles` runs only the puzzle suites (about 10 minutes). `npm test` and `npm run test:quick` never run them (Kevin, 2026-12-19).
  - `test-puzzles-format.mjs`: the star rules;
  - `test-puzzles-reactions.mjs`: answers and blocks;
  - `test-puzzles-solver.mjs`: the solver;
  - `test-puzzles.mjs`: certifies every puzzle, about 4 minutes;
  - `test-puzzles-pages.mjs`: the addresses and their rewrites;
  - `check-puzzles-ui.mjs`: the page in Chrome, about 5 minutes;
  - `test-tutorial-tap-key.mjs --puzzles`: every move of a solution that taps a card can be done with the tap key E.
- A change to `shared/tutorial/runner.mjs` can break a puzzle without any lesson test noticing. Run `test:puzzles` after one.

## 2026-12-21: clear goals, a locked solution, and the life pills by their players (log entry 608)
- Kevin: "the goal of each puzzle should be clear. whether its to win that round or survive the round etc." `goalOf(puzzle)` in `format.mjs` reads the setup: a board set in their turn is `survive` ("Survive their attack"), a `lethal` that leaves some opponents out is `out` ("Take out Cy this turn"), and the rest is `win` ("Win this turn"). The list shows it as a chip before each aim (gold to attack, blue to survive), and the coach's first line says "Goal: Win this turn". The list's heading is "Solve the turn".
- Every aim now says the numbers the same way, and `puzzleProblems` checks it against the board: 50 of the 51 changed, 43 of them dropping "this turn" (the label says it), the survive ones say "They attack. You have 2 life.", the poison ones "Take them from 4 to 10 poison.", and Stop the leader "Take Cy from 8 to 0." (it said "before Cy wins"). Your life is added when it isn't 20. "Survive your own sweep" is a win puzzle, so it is "Grow, then sweep" now (its address is unchanged, so a solve is kept).
- Kevin: "make it so solution button is disabled and is only enabled if that particular puzzle is completed at least once." `solutionOpen()` in `tutorial.js`: Solution is shown but disabled, with a lock, until the puzzle's id is in `overloaded.puzzlesSolved`. A failed puzzle says "Restart, or take a hint." until then.
- The life pills (Kevin: "the layout of the player healths and sections like the four pods since the organization is kind of poor"): see `docs/features-tutorial.md`, same date. At a table of four, the commons between the opponents and you is 9 rows (`POD_COMMONS`), so an attacker that steps out no longer covers an opponent's pill (the Baloth covered Bo's in Stop the leader). Kevin, the same day: "make the four pod scenarios opponent's boards less square and more centered to the whole table?. i dont like how shifted to the left of my pov they are." The plane of a table of four is its own size (`POD_COLS`, `POD_TOP`): your home in its middle, and the three opponents' homes across its whole width above it, 36 by 24 cells each (they were 21 by 24, stopping short of the column over your piles). The floating stack, whose place that column was, goes left of your home. Two cards fit side by side in each, tapped or not; before, a second land was squeezed against the edge.
- Checks: `test-puzzles-format` (8 new: `goalOf`'s three kinds, poison, your life, a wrong aim refused, every puzzle's aim); `check-puzzles-ui`: every list row's goal chip, the coach's goal line, Solution locked before a solve (and a click on it plays nothing), open after, and played through to "Solution shown"; for every puzzle, each life pill nearer its own player's frame than any other; at a table of four, the opponents' homes centered over the table and yours, and wider than tall. Each new page check, and entry 607's red star, was run against a broken `tutorial.js` served from memory, and failed as it should.

## 2026-12-21: Master, a sixth star (log entry 607)
- Kevin said yes to a tier past Expert, "six stars, the sixth star is red", and when asked, six only on Master: the 1 to 5 star rows keep their five.
- `STAR_RULES[6]` in `format.mjs`: 4 or more ideas and bait cards, 3 or more answers, but no more moves than 5 stars (10 or more). The solver's `BUDGET` (1,000,000 positions) is the real ceiling: the other session's first Master drafts, with 11 to 14 moves and four answers, ran past it. `puzzleProblems` takes stars 1 to 6.
- `shared/puzzles/master.mjs`: "Four answers" (1v1; about 38,000 positions) and "The whole table" (a pod; about 215,000).
- Page: `starsNode` in `tutorial.js` draws six stars for Master, the sixth with the class `master` (red, `#ff4a3d`, not `--danger`, a pale salmon in the dark theme), and says "Master: 6 stars" to a screen reader; `STAR_WORDS[6]` is "Master", and the list has a Master group after Expert.
- Checks: `test-puzzles-format` (stars 0 and 7 refused, 6 taken; Master asks for more than 5 stars of all but moves), and three in `check-puzzles-ui`: the six groups in order, five stars with none red from Warm-up to Expert, and six with the sixth red in Master.

## 2026-12-21: 39 more puzzles and the survive kind (log entry 606)
- 39 puzzles written by another Claude session on Kevin's other account, as drafts outside the repo (`docs/puzzle-drafts/` until they came in, now in git history): 27 in `duels.mjs`, 6 pods in `pods.mjs`, and 6 survive puzzles in `survive.mjs`. 49 puzzles in all: 10 at 1 star, 12 at 2, 13 at 3, 10 at 4, 4 at 5. Its 2 six-star drafts wait for step 11 of the plan. Before they came in, its checker certified all 41 drafts against the code with the step 9 fixes. Its own strict search showed which moves can change (only natural ones: a pump on another unblocked attacker, another attacker sent at the same player, blockers swapping places).
- What they teach that the first ten didn't: infect and poison, menace, protection from a color (blocks, Pyroclasm and targets), hexproof, ward, indestructible (against toughness 0, and against a sacrifice), flash blockers, Sol Ring, a Treasure, an Aura cast before blocks, Swords giving them life, an Edict past hexproof, deathtouch with trample, lifelink in the damage step, Control Magic on a creature with haste, a pod player's Pacifism leaving with them, and a borrowed creature leaving with its owner.
- Survive puzzles start in the opponent's declare attackers step with their attack declared (`setup.opening`): block, cast instants and flash creatures, and reach your own turn. Six, from 1 to 4 stars. The page check clicks their blocks in the opponent's turn.
- Page: the lesson table's life pills sit above the cards (`z-index: 5` on `.tut-pill` in `tutorial.css`). An attacker's Aura or Equipment steps out with it toward the middle, and in "A loan from Bo" the stolen Dreadmaw's Control Magic covered Bo's pill, so the Bolt couldn't be aimed at him. `check-puzzles-ui.mjs` lets an attacker's attachments step out of the frame, as it already let the attacker.
- `test-puzzles.mjs` certifies the 49 in about 4 minutes (10 took 2.5), and the page check takes about 5 (from 75 s), so `npm run test:puzzles` takes about 10 minutes.

## 2026-12-21: best blocks with first strike, and no empty certificate (log entry 605)
- Best blocks with first strike: `playOut` in `reactions.mjs` set the damage split once, and the engine clears it after each damage step, so with first or double strike a block that needed a split (two blockers on one attacker, or a blocked trampler) was scored after first-strike damage only. `splitAsUsual` now sets the usual split before each damage step, counting only blockers still on the battlefield. Against a Fencing Ace, a Vigilant Baloth and a Hill Giant at 15 life, Wall of Stone and Darksteel Myr used to block the Ace together (7 life); now they block the other two (13). A test in `test-puzzles-reactions.mjs`; the old code fails it.
- `certify` reports a puzzle whose search finds no win at all ("the search finds no win"): with no win found, nothing could find a shortcut or a bait win, so it used to pass. That happens when the solution needs a move the solver never tries. A test in `test-puzzles-solver.mjs` (a "win" by Shocking yourself to 18); the old code passes it.
- Not changed (optional in the plan): a bait line may still not end in the opponent's attack step, and a block is still accepted after a spell in Blockers.

## 2026-12-19: no daily puzzle (log entry 596)
- Kevin: remove the "today's Puzzle". The box at the top right of `/puzzles` (its eyebrow, the puzzle and a Play button) is gone, with `shared/puzzles/daily.mjs` (the pick by date), its 7 checks in `test-puzzles-pages.mjs` and its styles (`.puz-daily`). The list by stars is unchanged.
- `check-puzzles-ui.mjs` now checks that there is no such box, and opens the first puzzle in the list where it used to press Play.

## 2026-12-19: the card menu as a dotted arc (log entry 595)
- A card's menu in a puzzle is now lines on a dotted arc beside the card, each with an icon, that slide down the arc on opening and back up on closing. The details are in `docs/features-tutorial.md` (the page code is shared). The tables keep their list.

## 2026-12-19: Equip with the arrow, Equipment under its creature (log entry 593)
- Equip is one menu line and the arrow, and an equipped Collar sits under its creature, as on the tables. The details are in `docs/features-tutorial.md` (the page code is shared).
- Three solutions equip the Collar: a-deadly-ping, over-the-top and every-mana-counts. The page check now plays each equip as a click on the Collar, then on the creature.

## 2026-12-19: the tap key E in puzzles (log entry 591)
- Kevin pressed E on Prodigal Pyromancer in A deadly ping, in Main 1, and got "Not now." with a red outline. E only looked for mana.
- E now aims the ping in a main phase, and in the Attackers step opens a menu of the ping and Attack. The details are in `docs/features-tutorial.md` (the page code is shared).
- All 54 moves of the ten solutions that tap a card can be done with E (`test-tutorial-tap-key.mjs --puzzles`, in `test:puzzles`).
- Entry 592: Attack picked from a menu starts the arrow in a duel too. In pump-the-open-one, the Elves' Attack (beside "Tap for {G}") is now aimed at the opponent; the page check plays it that way.

## 2026-12-19: a QA round, overlaps fixed (log entry 589)
- Every puzzle was played in Chrome at 1366x768 with motion on, with a screenshot after every move. Fixed:
  - **A table of four:** the opponents' homes leave the column above your piles free (`placeOpponents`), the floating stack's place at a table of two too. Before, the stack sat on Cy's home and covered Cy's creature.
  - **Three or more on the stack:** each older one steps up 20% of a card (`FLOAT_STEP_TALL`), not 30%, so the oldest one's name stays clear of the Game history bar.
  - **No Goal bubble in a puzzle** (`updateGuide`): it covered the opponent's lands, and the side panel shows the goal.
  - **The guide keeps off the life pills:** `mountGuide`'s `avoid` moves a bubble beside its target up or down. With no next puzzle, "Solved!" points at the result box.
  - **A full line** (`linePlaces`, squeezed): no offset for yours and a 3-cell one for theirs, so the last card stays inside its home when it is tapped.
  - **"On ..." labels** stay inside their own card, on two lines if needed.
  - **The rules start folded in a puzzle:** they name the trick, and hints are asked for.
- `check-puzzles-ui.mjs` now checks after every move: every card inside its player's frame (an attacker stepping toward the middle doesn't count), nothing covered by the stack or the guide, no label outside its card. At the start, no bubble over the table and the rules folded.
- Left as they are: tapped lands in a full line overlap each other, and their numbers hide until they untap; "Attacked by N power" stays on a player who left mid-combat; the guide's line crosses Hint on its way to Restart.

## 2026-12-19: a page check that plays every puzzle by clicking (log entry 587)
- `scripts/check-puzzles-ui.mjs` (port 5232) does one check per player action at 1366x768:
  - the list, then today's puzzle opened with its Play button;
  - passing the turn without the win, which says "Not this time";
  - Restart, which puts the puzzle back as it began and clears the old turn and step banners;
  - every hint;
  - a solve by clicking, still marked solved after a reload.
- Then it plays every puzzle's solution by real clicks, each click checked against the engine, with every card starting inside its player's frame.
- The click code is `scripts/lib/lesson-clicks.mjs`, shared with `check-tutorial-flow.mjs`.
- `clearSweeps()` in `src/vfx.js` is called when a lesson or puzzle opens, so a Restart no longer leaves the last game's banners on the new board.

## 2026-12-19: pod puzzles, players who leave the game (log entry 586)
- At a table of three or more, a player at 0 leaves the game with everything they own (104.5, 800.4a; `leaveGame` in `runner.mjs`):
  - a card of someone else's they control goes back to its owner, or to its owner's exile;
  - combat damage to a player who left isn't dealt (800.4e);
  - their scripted answers stop.
- Opponents block once the stack is empty, once a turn (`state.blocksDone`; 500.2, 509.1). An answer made as you attack resolves first, and an attacker it kills isn't blocked.
- The table draws every opponent's cards in their own frame. A player who left keeps a dimmed pill (`.tut-out`).
- The three pod puzzles: "Stop the leader" (3 stars, only Cy has to go), "First things first" (3 stars), and "Answer the answer" (4 stars).

## 2026-12-19: the 1v1 puzzles and a faster solver (log entries 584 and 585)
- Seven puzzles in `duels.mjs`, from 1 to 5 stars. The 5-star "Every mana counts" searches about 445,000 positions.
- What made the solver fast enough:
  - lands are not moves of their own;
  - a damage count, including the mana left, cuts hopeless lines;
  - one memoised search of the turn (`analyze`);
  - attackers declared in board order only;
  - blocks worked out once per combat, on a board without lands;
  - a position key without printed card data.
- A line of more than four cards on the lesson table steps its cards closer (`linePlaces`), so six lands stay inside the frame.

## 2026-12-19: the format, the opponents, the solver and the pages (log entries 580 to 583)
- The research notes (in our own words) and the format are in `docs/puzzles-plan.md`.
- A reaction is `{ who, when, times, do }`. `when` is one of:
  - a cast (by type, name, card or target);
  - an activation;
  - a land played;
  - attackers declared (at least `min`);
  - a step reached.
- In a reaction's actions, `$spell` and `$card` stand for what you just did.
- The pages: `vercel.json` and `vite.config.js` rewrite `/puzzles` and `/puzzles/ID` to the tutorial page. Every page with a top bar has a Puzzles link in it.
