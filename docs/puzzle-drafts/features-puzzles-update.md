# Text for `docs/features-puzzles.md`

For the session that adds the drafts to `Overloaded/`. Written 2026-12-19 against the file as it was at `ff94104` (newest note "no daily puzzle, log entry 596"). Use the date and the log entry number of the day they go in. Each part says where it goes. Leave out the bracketed parts for changes that weren't made (the 6-star tier, the two solver fixes). The reasons and the evidence are in `handoff.md`.

## 1. "What it is", first bullet: replace its first sentence with
- "Win this turn" puzzles (Kevin, 2026-12-19), and "survive their attack" puzzles that start in the opponent's turn: a set board, your hand, and one line of play that wins; no timer, no try count.

[And, with the 6-star tier: "1 to 5 stars (filled and hollow), and 6 for Master" in place of "1 to 5 stars (filled and hollow)", and "(Warm-up, Easy, Tricky, Hard, Expert, Master)" in the third bullet.]

## 2. "Where things are": add a row (if the survive puzzles get their own file)
| `shared/puzzles/survive.mjs` | The survive puzzles: their attack is declared; reach your own turn alive. |

## 3. "Adding a puzzle": add after step 7
8. A survive puzzle: `setup.active: 'opp'`, `step: 'attackers'`, their attack in `setup.opening`, `blocks: 'none'`, no `lethal`; the goal is `state.active === 'you'`, the fail `state.lost === 'you'`. The solver acts only in Blockers there (their attack step isn't one of its windows), so a bait line ends with a Next into Blockers, and the solution casts any flash creature in their attack step.
9. `certify` ignores targets: a second target that also wins passes. To see one, search again while avoiding the exact move: `search(start(puzzle), puzzle, { avoid: (move) => ... })`.
10. Make sure the search finds a win by itself (`search(start(puzzle), puzzle).line` is not null). [Not needed once `certify` checks it, see part 5.]

## 4. "Known limits": add
- Boggart Ram-Gang can't start in a hand: its hybrid cost `{R/G}` breaks the cost parser. On the battlefield it is fine.
- The solver never tries a harmful move at your own side or a helpful one at an opponent's creature, so a puzzle can't need Swords or Unsummon on your own creature, or a pump on theirs.
- In Blockers, a block is accepted after a spell, so a creature flashed in during Blockers can still block (real Magic declares blocks as the step begins, 509.1). A survive puzzle's explain says to cast it in their attack step.
- A `step` answer fires on the Next into that step, before your moves in it. In their turn, "they pump after you block" can't be scripted.
- Commander damage isn't modeled (commander tax is).
- To the Edict line ("Diabolic Edict picks the first creature by itself"), add: at an opponent, list first the creature a real player would give up, and cast it before they can flash one in (a new creature goes to the end of the list, so the Edict would take their best one).
- [If the first-strike fix is not made:] With first or double strike in a fight, best blocks are scored after the first-strike damage only when a block needs a damage split (two blockers on one attacker, or a blocked trampler). Give each attacker in such a fight one possible blocker.

## 5. A new note, at the top of the dated notes
## YYYY-MM-DD: 41 more puzzles, survive puzzles[, a sixth star] (log entry N)
- 41 puzzles written in a separate session on Kevin's other account, as drafts outside the repo while this repo was in use (nothing in it was changed there): 27 in `duels.mjs`, 6 pods in `pods.mjs`, 6 survive puzzles [in `survive.mjs`], and 2 at 6 stars. Before they came in, each was certified with the project's own solver, its search found a win by itself, and a strict search showed which moves can change (only natural ones: a pump on another unblocked attacker, another attacker sent at the same player, blockers swapping places).
- What they teach that the first ten didn't: infect and poison, menace, protection from a color (blocks, Pyroclasm and targets), hexproof, ward, indestructible (against toughness 0, and against a sacrifice), flash blockers, Sol Ring, a Treasure, an Aura cast before blocks, Swords giving them life, an Edict past hexproof, deathtouch with trample, lifelink in the damage step, Control Magic on a creature with haste, a pod player's Pacifism leaving with them, and a borrowed creature leaving with its owner.
- Survive puzzles start in the opponent's declare attackers step with their attack declared (`setup.opening`): block, cast instants and flash creatures, and reach your own turn. Six, from 1 to 4 stars.
- [Six stars, "Master": `STAR_RULES[6]` asks for 4 or more ideas, bait cards and 3 or more answers, but no more moves than 5 stars (10 or more): a search budget of 1,000,000 positions can't take a much longer turn with four answers (drafts with 11 to 14 moves ran past it). Shown as (describe Kevin's pick). "Four answers" searches about 38,000 positions and "The whole table" about 215,000.]
- [Best blocks with first strike: `playOut` in `reactions.mjs` set the damage split once, and the engine clears it after each damage step, so with first or double strike a block that needed a split was scored after the first-strike damage only. `splitAsUsual` now sets it before each damage step. Tested on a copy of `shared/` before it came in: all 10 earlier puzzles and the 41 new ones still certified.]
- [`certify` reports an empty certificate: a puzzle whose search finds no win at all (its solution acting in a step the solver never searches) had nothing to find shortcuts or bait wins in.]
- `test-puzzles.mjs` takes about 3 to 4 minutes more: the 41 searched in 3 min 40 s here, with the extra empty-certificate search (`the-whole-table` about 65 s, `only-the-gargoyle` about 40 s).
