# Puzzle drafts for Overloaded: handoff

Written 2026-12-19 in a separate Claude session (Kevin's other account) while another session worked in `Overloaded/`. **This session changed nothing in `Overloaded/`**: the drafts live here, outside the repo, and the checker only imports the project's code read-only. Whoever adds them to the project does it from a session that works in `Overloaded/`.

Kevin's request (2026-12-19): as many puzzles as possible, the main theme still "win this turn", plus branches such as surviving a lethal attack, and a difficulty past 5 stars if it makes sense.

## What is here
| Path | What it holds |
|---|---|
| `drafts/duels-new.mjs` | 27 new 1v1 "win this turn" puzzles (1 to 5 stars). |
| `drafts/pods-new.mjs` | 6 new pod puzzles (3 and 4 stars). |
| `drafts/survive.mjs` | 6 "survive their attack" puzzles (1 to 4 stars): a new kind, see below. |
| `drafts/master.mjs` | 2 puzzles for a proposed 6-star tier, "Master": a duel and a pod (see below). |
| `tools/certify.mjs` | The checker: the project's own `puzzleProblems` and `certify` run on the drafts, plus two checks of its own (below). |
| `tools/reference.mjs` | Prints the lessons' card table (`cards`) or every rule quote the project already uses (`rules`). |
| `tools/rules-quotes.txt` | Those quotes. Every `rules` quote in a draft must match one of them (the checker enforces it): none is typed from memory. |
| `tools/bug-first-strike-blocks.mjs` | A repro of a bug in the best-blocks search (below). |
| `features-puzzles-update.md` | The text for `docs/features-puzzles.md`. |

Run from this folder: `node tools/certify.mjs [id ...]` (all drafts, or some), `--play id` (the solution's log), `--find id` (any win), `--bait id n` (bait n's line, then any win from there), `--strict id` (for each real move of the solution: is there a win without that exact move, target included), `--line id`, `--project [id ...]` (the project's own puzzles instead), and with any of them `--budget N` (search at most N positions) or `--shared DIR` (load the project's `shared/` code from a copy, to try a code change without touching the project).

Beyond the project's checks, the checker also refuses a rule quote not in `rules-quotes.txt`, an id or title the project already has, and an **empty certificate** (see "Two gaps in `certify`").

## The drafts (41, all certified)
`node tools/certify.mjs` on 2026-12-19 from 21:22 to 21:26, against `Overloaded` at `ff94104` (its working tree changed only `shared/keybinds.mjs`, which puzzles don't use): "All 41 drafts certified" in 3 min 40 s (`last-run.txt`). Run it again before adding them: a change to `runner.mjs`, `combat.mjs` or `reactions.mjs` can break a puzzle.

| Stars | Players | id | Title | Ideas | File |
|---|---|---|---|---|---|
| 1 | 1v1 | `ten-is-enough` | Ten is enough | Infect gives poison counters, not life loss | duels-new |
| 1 | 1v1 | `trample-the-rest` | Trample the rest | With deathtouch, 1 damage is lethal: trample on | duels-new |
| 1 | 1v1 | `one-sweep` | One sweep | Pyroclasm kills their 1/1s, not your 3/3s | duels-new |
| 1 | 1v1 | `two-to-block-it` | Two to block it | Menace: one blocker can’t stop it | duels-new |
| 1 | 1v1 | `any-color` | Any color | A Treasure makes one mana of any color | duels-new |
| 1 | 1v1 | `just-in-time` | Just in time | Flash: cast a blocker in their turn | survive |
| 1 | 1v1 | `wall-the-trampler` | Wall the trampler | Trample: block it with your toughest creature | survive |
| 1 | 1v1 | `drink-as-you-bleed` | Drink as you bleed | Lifelink: you gain as the damage hits you | survive |
| 2 | 1v1 | `leave-them-one` | Leave them one | An Edict lets them choose: leave only Blor; Hexproof stops targets, not a sacrifice | duels-new |
| 2 | 1v1 | `shrink-to-trample` | Shrink to trample | Trample needs only lethal damage on the blocker; Shrink the blocker: less damage is lethal | duels-new |
| 2 | 1v1 | `ring-and-magic` | Ring and Magic | Sol Ring pays itself back at once; Take their only blocker | duels-new |
| 2 | 1v1 | `borrowed-haste` | Borrowed haste | Steal one with haste: it attacks at once; One spell: a blocker gone, an attacker more | duels-new |
| 2 | 1v1 | `still-blocked` | Still blocked | Wait for blocks, then bounce the Wall; Trample with no blocker left: all to them | duels-new |
| 2 | 1v1 | `toughness-zero` | Toughness zero | Indestructible: damage won’t kill it; −2/−2 on toughness 1 kills it anyway | duels-new |
| 2 | 1v1 | `no-target-no-ward` | No target, no ward | Pyroclasm doesn’t target: no ward to pay; Cast the Goblin after the sweep | duels-new |
| 2 | 1v1 | `survive-your-sweep` | Survive your own sweep | Pump the Elf so your Pyroclasm can’t kill it; Infect: count poison, not life | duels-new |
| 2 | 1v1 | `aura-before-blocks` | Aura before blocks | An Aura goes on before blocks: they see it; Pump the attacker they don’t block | duels-new |
| 2 | 1v1 | `block-then-tap` | Block, then tap | A blocker stays untapped: tap the Elves for mana; Make your blocker too big to trample over | survive |
| 3 | 1v1 | `out-of-reach` | Out of reach | Hexproof: their Swords can’t touch the Scout; Mutagenic Growth can cost 2 life | duels-new |
| 3 | 1v1 | `zero-power` | Zero power | Swords gives them its power: aim at the Wall; Pump the attacker they don’t block | duels-new |
| 3 | 1v1 | `dress-the-decoy` | Dress the decoy | Make the Goblin the one worth blocking; Answer their Disfigure with Mutagenic Growth | duels-new |
| 3 | 1v1 | `sweep-and-swing` | Sweep and swing | Protection from red: Pyroclasm can’t hurt it; Their Bolt can’t target it either | duels-new |
| 3 | pod | `gone-with-cy` | Gone with Cy | Cy’s Wall leaves the game with Cy; First strike takes Cy out mid-combat | pods-new |
| 3 | pod | `loan-from-bo` | A loan from Bo | Bo’s Dreadmaw leaves the game with Bo; Ana’s Counterspell leaves with Ana | pods-new |
| 3 | pod | `send-them-right` | Send them right | Ana’s Wall can’t block a flyer or menace; Two blockers at Bo: burn him instead | pods-new |
| 3 | pod | `free-the-dreadmaw` | Free the Dreadmaw | Bo’s Pacifism leaves the game with Bo; The Giant goes at Cy, not at Ana’s Wall | pods-new |
| 3 | pod | `bolt-bo-last` | Bolt Bo last | Bo’s Pacifism holds Cy’s Whiptail: Bolt Bo last; Ana’s flash Bear can’t block your Drake | pods-new |
| 3 | 1v1 | `let-them-pump` | Let them pump | Their Growth goes on your first target: block it; Menace needs two blockers: Shock the Brute | survive |
| 4 | 1v1 | `one-forest-short` | One Forest short | Target the Whiptail: their Growth taps a Forest; One Forest can’t pay for Ashcoat Bear; Pump the attackers they don’t block | duels-new |
| 4 | 1v1 | `counter-war` | Counter war | Feed their counter the Shock; Save your Counterspell for their Unsummon; Deathtouch: 1 to the Wall, 5 trample over | duels-new |
| 4 | 1v1 | `the-collar-moves` | The Collar moves | Feed the counter: it taps the Islands they need; A deathtouch ping kills the reach blocker; Move the Collar: deathtouch tramples over | duels-new |
| 4 | 1v1 | `the-wall-is-red` | The Wall is red | The red Wall and black Rats can’t block it; Pacifism the one blocker that can; Their Bolt and Disfigure can’t target it | duels-new |
| 4 | 1v1 | `lifelink-first` | Lifelink first | Their Shock comes as you attack: gain life first; The Collar gives the ping lifelink; Ping the Rats: their only blocker | duels-new |
| 4 | 1v1 | `sacrifice-not-destroy` | Sacrifice, not destroy | Indestructible stops damage, not a sacrifice; Shock the Rats first: the Edict takes the rest; Their flash Bear blocks a Giant: pump the rest | duels-new |
| 4 | pod | `two-pacifisms` | Two Pacifisms | Bolt Bo first: his Pacifism holds your Dreadmaw; Cy’s Pacifism holds Ana’s Wall: Shock Cy last; Ana’s Bear blocks one: pump what gets through | pods-new |
| 4 | 1v1 | `pump-it-twice` | Pump it twice | Flash in the Bear: menace needs two blockers; Their Shock answers your pump: pump again; A blocking Elf still taps for mana | survive |
| 5 | 1v1 | `pay-in-blood` | Pay in blood | Feed the counter a Shock, not a creature; Send the Baloth too: the Wall blocks it; First-strike lifelink pays for Mutagenic Growth | duels-new |
| 5 | 1v1 | `the-second-blue` | The second blue | Feed the counter the Goblin; Sol Ring pays itself back at once; The Treasure is your second blue | duels-new |
| 5 | 1v1 | `only-the-gargoyle` | Only the Gargoyle | Indestructible stops damage, not a sacrifice; Shock the Rats first: the Edict takes the rest; Their Bolt answers your pump: pump again; No green left: Mutagenic Growth costs 2 life | duels-new |
| 6 | 1v1 | `four-answers` | Four answers | Feed the counter the Goblin; Their Growth can’t stop Pacifism; Make them spend the Bolt on the Drake; One mana short: no Ashcoat Bear | master |
| 6 | pod | `the-whole-table` | The whole table | Feed Ana’s counter the Goblin; Bolt Bo first: his Pacifism holds your Dreadmaw; Pump the Drake in answer to Bo’s Shock; Cy’s Pacifism holds Ana’s Wall: Cy goes last | master |

Every draft was also checked with `--strict`. Most are fully tight. Where another target or order also wins, it uses the same idea: in `zero-power` and `one-forest-short` the pump can go on either unblocked attacker; in `counter-war` and `pay-in-blood` the Shock that gets countered can aim anywhere (and `pay-in-blood`'s second Mutagenic Growth can go on the Giant); in `let-them-pump` the first spell can go on the Giant or the Ogre, and the Shock and Disfigure can swap; in `bolt-bo-last` the Giant can kill Bo in combat while the Bolt goes at Cy (its explain says so); in `lifelink-first` and `the-second-blue` the Growth can go on either attacker; in `sacrifice-not-destroy` and `only-the-gargoyle` the pumps can go on any attacker the Bear didn't block (the 5-star's explain says so); in `two-pacifisms` and `the-whole-table` another attacker can be the one sent at Cy, or the burn can go at Cy after blocks (both explains say so); in the survive puzzles, blockers can swap places. `pump-it-twice` first had a second solution with another idea (Giant Growth on the blocking Elves to draw their Bolt, then Mutagenic Growth on the Dreadmaw's blocker); their answer became a Shock, which makes that line end at 0 life.

`sacrifice-not-destroy` (4 stars) and `only-the-gargoyle` (5 stars) are a pair: the same Edict idea, and the 5-star adds a Bolt that answers your pump.

`four-answers` (6 stars) extends the opponent of the project's 5-star `every-mana-counts` (Counterspell on your first spell, Giant Growth on the Whiptail) with two more answers, Lightning Bolt and a flash Ashcoat Bear. Its first idea, "Feed the counter the Goblin", is that puzzle's first idea on purpose: the 6-star builds on the 5-star.

`free-the-dreadmaw` and `bolt-bo-last` are a pair: a pod player's Pacifism leaves the game with them. On your creature, take that player out first; on another opponent's blocker, take them out only after blocks. `two-pacifisms` (4 stars) asks for both in one turn, and `the-whole-table` (6 stars) adds a counter to feed and an answer to answer: Bo Shocks your Drake when you target him, and you pump it in answer.

`loan-from-bo` covers the pod idea that `docs/puzzles-plan.md` (step 6 question) wanted Act of Treason for, "a borrowed creature leaves the game with its owner", with Control Magic, which the engine already models. Kevin's "not yet" on Act of Treason still stands; this puzzle doesn't need it.

## How to add them (from a session that works in `Overloaded/`)
1. **Duels:** copy each object of `PUZZLES` in `drafts/duels-new.mjs` into `PUZZLES` in `shared/puzzles/duels.mjs`, at the end. `NEXT` is already defined there.
2. **Pods:** copy each object of `drafts/pods-new.mjs` into `shared/puzzles/pods.mjs`. `NEXT`, `ALL_OUT` and `LEAVES` are already there (same text); add `OWNED` (the 800.4a quote, from the drafts file's header), which five of them use (and `the-whole-table` in `master.mjs`).
3. **Survive:** either a new file `shared/puzzles/survive.mjs` (copy `drafts/survive.mjs`, with its `SURVIVED` and `DEAD`) added to `FILES` in `shared/puzzles/index.mjs`, or the objects into `duels.mjs` with those two helpers. A file of their own keeps them apart if the page later shows them as their own group. Read "The survive puzzles" below first: the page check has not played them.
4. **6 stars:** only after the code changes below, and Kevin's yes. `drafts/master.mjs` would become `shared/puzzles/master.mjs` in `FILES`, or its duel would join `duels.mjs` and its pod `pods.mjs`. It defines `ALL_OUT`, `LEAVES` and `OWNED` for its pod, with the same text as the pod files.
5. Ids and titles: the checker refuses an id or title already in the project (it imports `PUZZLES`). Run it once more right before copying, in case puzzles were added since.
6. Run `npm run test:puzzles` (certify, the page check that clicks every solution, and the tap-key check), then `npm test`. **I ran none of the project's own test scripts**: my checker runs the same `puzzleProblems` and `certify` as `scripts/test-puzzles.mjs`, but not the page.
7. Docs: `features-puzzles-update.md`. The log entry is Kevin's, in his voice, with the next number.

## The survive puzzles (a new kind)
- The board is set in the opponent's turn: `setup.active: 'opp'`, `step: 'attackers'`, and their attack is already declared through `setup.opening` (`[{ kind: 'attack', ref }]`, played for them by `start`). You can cast instants and flash creatures, block, and tap mana creatures and artifacts. The goal is to reach your own turn (`state.active === 'you'`); `fail` is `state.lost === 'you'`. No `lethal`. `blocks: 'none'` (they attack, so no one blocks for them).
- The solver searches only its windows (Main 1, Blockers, First strike, Main 2, and any answer step). Their attack step isn't one, so in a survive puzzle the search does everything in Blockers. Two things follow. A bait line must end with a Next into Blockers, or `certify` refuses it ("stops while attackers are declared"; that check doesn't look at whose attack it is). And a solution whose key move only works in their attack step would be certified without being searched, which is why the checker now insists the search finds a win (`let-them-pump`'s and the others' do).
- The engine accepts a block after a spell in Blockers, so a creature flashed in during Blockers can block. Real Magic declares blocks as the step begins (509.1), so the solutions cast flash creatures in their attack step, and the explains say so. A possible engine fix: refuse a block once anything was cast or activated in that Blockers step.
- A `{ kind: 'step' }` answer fires when you press Next into that step, before your own moves in it. So "they pump after you block" can't be scripted on their turn. Answers to your spells (`{ kind: 'cast' }`) work in their turn as in yours.
- Not checked on the page: whether the coach's texts read well when you start in their turn, and whether `check-puzzles-ui.mjs` and `lesson-clicks.mjs` click blocks there. A question for Kevin: should the list show them as their own group ("Survive"), or mixed in by stars, as now?

## The proposed 6-star tier ("Master")
Why: Kevin asked whether a tier past 5 stars makes sense. It does, if it means more ideas to combine rather than more moves: **the solver's `BUDGET` (1,000,000 positions) is the real ceiling.** My first 6-star drafts had 11 to 14 moves and four answers; the search ran 7 minutes and stopped at the budget. So the proposed row asks for as many moves as 5 stars and more of everything else:
```js
6: { ideas: [4, 9], actions: [10, 80], bait: [4, 9], answers: [3, 9] },
```
Code to change (line numbers as of `ff94104`):
- `shared/puzzles/format.mjs`: the row above in `STAR_RULES` (line 14); `puzzle.stars > 5` in `puzzleProblems` (line 55, and its message "stars: 1 to 5"); the comment "stars (1 to 5)" on line 4. `test-puzzles-format.mjs` may check that 6 is refused; update it.
- `frontend/pages/tutorial/tutorial.js`: `STAR_WORDS` (line 1386) gets `6: 'Master'`; `starsNode` (line 1390) draws 5 stars and says "N of 5 stars"; `renderPuzzlePicker` (line 1475) groups `[1, 2, 3, 4, 5]`.
- **A design question for Kevin:** how a sixth star looks. Six stars in every row, or five filled stars plus a different mark for Master (only that group changes). I'd keep five and add a mark, so the 1 to 5 rows don't change.
- `docs/features-puzzles.md`: "1 to 5 stars" and the group list.
- `four-answers` searches 38,381 positions (about 13 s), `the-whole-table` 215,029 (about 65 s). For scale, the project's 5-star `every-mana-counts` searches 444,800 (about 108 s).

## A bug in the best blocks (first strike), with a tested fix
- Where: `shared/puzzles/reactions.mjs`, `playOut` (lines 97 to 118). It sets the damage split (`assign`) once, before the first Next. The engine clears `state.combat.assign` after each damage step (`combatDamage` in `shared/tutorial/runner.mjs`) and then refuses the next Next with "Assign damage first." So with first strike or double strike in the fight, a way to block that needs a split (two blockers on one attacker, or a blocked trampler) is scored after the first-strike damage only, and the defender can pick a block far from their best.
- Repro: `node tools/bug-first-strike-blocks.mjs` prints `bestBlocks picks: [["wall","ace"],["myr","ace"]]` (they end at 7 life), while `[["wall","baloth"],["myr","giant"]]` leaves them at 13.
- The fix, tested on a copy (`--shared`; the copy is deleted, the code is below): set the usual split again before each damage step, counting only blockers still on the battlefield. With it, the repro picks a block that leaves them at 13, and **all 10 project puzzles and all 41 drafts still certify** (`node tools/certify.mjs --project --shared COPY` and `node tools/certify.mjs --shared COPY`, 2026-12-19).
```js
// The usual damage split for each attacker that needs one (two blockers, or a blocked trampler), set before a damage step: the engine clears it after
// each one (runner.mjs, combatDamage), so with first strike in the fight it is set again before the regular step. Blockers that died don't count.
function splitAsUsual(now, bare) {
  if (!['blockers', 'first-damage'].includes(now.step)) return now;
  const all = everything(now);
  for (const uid of Object.keys(now.combat?.attacks ?? {})) {
    const found = locate(now, uid);
    const blockers = Object.entries(now.combat.blocks).filter(([blocker, on]) => on === uid && locate(now, blocker)?.zone === 'battlefield').map(([blocker]) => locate(now, blocker).card);
    if (found?.zone === 'battlefield' && blockers.length && damageRoute(found.card, true, blockers, all).kind === 'choose') {
      now = tryAll(now, [{ kind: 'assign', by: found.who, ref: uid, to: defaultAssignment(found.card, blockers, all) }], bare);
      if (!now) return null;
    }
  }
  return now;
}
function playOut(state, blocks, bare) {
  let now = tryAll(state, blocks, bare); // (act copies the game: the state given is never changed)
  if (!now) return null;
  for (let guard = 0; guard < 4 && COMBAT_STEPS.includes(now.step) && !now.lost; guard++) {
    for (let n = 0; n < 8 && now.stack?.length; n++) { const resolved = tryAll(now, [{ kind: 'pass' }], bare); if (!resolved) break; now = resolved; } // (an answer made as the attack began, still on the stack, resolves first: Next waits for it)
    const split = splitAsUsual(now, bare);
    if (!split) return guard === 0 ? null : now;
    now = split;
    const next = tryAll(now, [{ kind: 'next' }], bare);
    if (!next) return guard === 0 ? null : now; // (the first Next checks the blocks: refused means not legal)
    now = next;
  }
  return now;
}
```
- A unit test for `test-puzzles-reactions.mjs` could reuse the repro's board: Fencing Ace, Vigilant Baloth and Hill Giant attack into Wall of Stone and Darksteel Myr, with 15 life; the best blocks leave 13.

## Two gaps in `certify`
- **An empty certificate passes.** If the search finds no win at all, `certify` finds no shortcut and no bait win, and reports nothing. That happens when the solution's key move is in a step the solver never searches. The checker here adds `search(start(puzzle), puzzle).line` must not be null. All 10 project puzzles and all 41 drafts pass it. In `certify`, the same check is one line after `const root = run.at(start(puzzle));`: `if (!run.tooBig && !root.win) problems.push('the search finds no win: the solution uses a move the solver never tries');`. Tested on the copy: a made-up puzzle whose only win is a Shock at yourself (a move the solver never tries) passes today's `certify` with no problems, and with the line it gets that message. All 10 project puzzles and all 41 drafts still certify with the line (it costs no time: `certify` already searched).
- **A bait line that ends in the opponent's attack** is refused as "stops while attackers are declared" though the rule is about your own attackers. Adding `tried.state.active === 'you' &&` to that check (solver.mjs line 385) would allow it; the drafts don't need it (their bait lines end with a Next).

## Limits found while writing them (avoid in new puzzles)
- Boggart Ram-Gang in a hand: its hybrid cost `{R/G}` breaks the cost parser. On the battlefield it is fine (`borrowed-haste` uses it there).
- Diabolic Edict picks the first creature in its battlefield list. Put first the one a real player would give up (`leave-them-one` does: the Elves before Blor), and cast it only when the choice is clear. A creature they flash in later goes to the end of the list, so an Edict then would take their best creature instead of the new one; the Edict puzzles cast it before their flash Bear can arrive.
- The solver never tries a harmful move at your own side or a helpful one at an opponent's creature, so a puzzle that needs Swords or Unsummon on your own creature, or a pump on theirs, can't be proven.
- A bait line must not end with attackers declared (see the survive section).
- Commander damage (903.10a) isn't modeled; commander tax is (`setup` `tax`).
- Pods with a counter tend to collapse into "attack first, burn after the counter's owner leaves", or into the project's answer-the-answer. `--strict` finds these; I dropped one draft (`back-to-cy`) for it.
- Not used, because they misbehave or aren't modeled: Monastery Swiftspear, Doomed Traveler, Viscera Seer, Goblin Instigator, Sneak Attack, Act of Treason, Liliana, Thrasios, Tymna, Reveka, Twincast, Turn to Frog, Opt, Pressure Point, Goblin Piker as a blocker.
