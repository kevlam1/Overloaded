# Plan and open work

This is how I am planning Overloaded. The open work comes first, then what I dropped or parked, then the finished items of the earlier versions of this list, shortened. The detail of each finished item is in `log.md` (the entry numbers are in `CLAUDE.md`), and the longer wording of this list is in the git history of this file. My design notes are in `docs/design-notes.md`.

## Decided
- [x] Hosting: Vercel, which builds `main` and serves https://overloaded-spell.vercel.app.
- [x] Live play: Firebase Realtime Database with anonymous sign-in and Security Rules, no server (`docs/live-play.md`).
- [x] No accounts: a name per lobby, and decks kept in the browser as text.
- [x] Casual play only: no rules engine, players move their own cards.
- [x] Formats: Commander and Standard. The host picks the seats, and a match needs two ready players.
- [x] Card data: our own list built from Scryfall's bulk files during Vercel's build, with no Scryfall request while playing (`docs/scryfall.md`).
- [ ] At the start of every session, check the "Unknowns to check when their trigger happens" table in `CLAUDE.md`.

## The 2026-12-08 feature set (log entry 463, in this order)
- [x] **Life change feedback.** Built in log entry 463.
- [x] **Your-turn handoff.** Built in log entry 464.
- [x] **Death and exile.** Built in log entry 465.
- [x] **Game over and a recap.** Built in log entry 466.
- [x] **The Monarch token.** Built in log entry 467.
- [x] **Day and night.** Built in log entry 468.
- [x] **Rules batch 5, pasted once:** until end of turn, quick chat, priority, combat lanes, sleeves and playmats. The rules and their tests are done (log entry 469, `docs/rules-batch5-plan.md`). Pasted 2026-12-08: `check-live-rules.mjs` now has 29 batch-5 checks and passed 188 of 188 against the real project, and the Grid and Shared live checks passed after the paste (log entry 475). The five features are built one by one: until end of turn is done, on your own cards (log entry 470) and on other players' cards (log entry 471); other players see it only after the paste, and then the live check for both runs. Quick chat (log entry 472), priority (log entry 473) and combat lanes (log entry 474) are done too. Sleeves and playmats are done too (log entry 476), so batch 5 is complete.
- [x] **Rules batch 7 pasted 2026-12-10: `check-live-rules` 193 of 193 (log entry 525); Phase out between two browsers checked 2026-12-11 (log entry 530).** **Paste rules batch 7 (phasing, log entry 522)** into the Firebase console, then `npm run test:live` (needs `.env`) to show the published rules match; only then push phasing to main. Then check Phase out between two browsers.
- [x] **Rules batch 6 pasted 2026-12-09: `check-live-rules` 191 of 191 against the real project (log entry 488); the dungeon chip, Others line and ring badge checked between two browsers 2026-12-11 (log entry 530).** **Paste rules batch 6 (log entry 485):** `public/{uid}/tr`, the dungeon and the Ring-bearer. Paste `backend/database.rules.json` into the Firebase console, run `npm run test:live` (three new batch 6 checks), then check with two browsers that the other player sees the dungeon chip, the Others line and the ring badge. Until it is pasted the table page leaves the dungeon out of its saves and says so once. Not built yet: venturing into Undercity by itself at the upkeep of a player with the initiative (the window only reminds them).
- [x] **Two solo steps about hand mana costs fail now and then (fixed 2026-12-11, log entry 530: a card with a cost is taken from the library) (2026-12-10, log entry 518; probably the 2 unnamed failures of entry 510).** "the mana costs of the cards in the hand are hidden..." and "a card carried from the hand takes its mana cost..." find no hand card with a cost ({"costIndex":-1}) after drawing up to 12 cards 80 ms apart; 1 run in 3 on 2026-12-10, then passes. The test deck is 48 lands of 60, and earlier steps have moved cards. Fix in the check: put a card with a cost in the hand instead of drawing for one.
- [ ] **The stack window check fails one step under the full npm test (2026-12-09, log entries 493 and 496).** "A hand card over an arrow hides it there" finds no shown stretch of arrow ({"at":null}) only when every suite runs; alone it passes 32 of 32. A 2-second retry (entry 493) did not help, so it is not the arrows being slow to draw. Find what differs under load (window size, the hand covering the arrows, another page in the same browser) before changing the check again. Also the effects check's hand-sort step (2026-12-09, log entry 504: "hopping":0 in 2 of about 10 runs). Also the solo table check under the full run (2026-12-09, log entry 500): Shuffle hand into library and Discard hand did a mulligan instead (the menu line picked was the wrong one); alone it passes 476 of 476.
- [x] **A move sent twice can be skipped (found 2026-12-08, log entry 471; fixed 2026-12-09, log entry 506).** The table remembers each inbox move it carried out by sender, card, pile and match, and never forgets it, so if Bob drops Alice's card on her graveyard, she brings it back, and he drops it there again in the same match, her page skips the second move and leaves it in the database until she refreshes. The fix is the one `takeEffects` uses (forget a key once its entry is gone), with a live check for the second drop.
- [x] **The menu's Attack line shows no key (found 2026-12-08, log entry 474; fixed in log entry 493).** A menu line that opens a submenu draws no key hint (`frontend/src/card-menu.js`), so Attack doesn't show A. Small; needs a screenshot of the menu.
- [x] **Deck stats additions (done: sources per color in log entry 499)** (sources per color; the opening-hand land odds were built in log entry 484). Mana from tapping was built in log entry 485 (card list format 18); the live site gets it when `main` goes up, on or after Dec 10 as planned.

## The Dec 9 picks (Kevin, 2026-12-09, log entry 489; picked from Claude's ideas of entry 488; named in log entry 499)
- [x] **"Can I cast this?" glow.** (Basic version built 2026-12-09, log entry 508: untapped mana, the mana box, commander tax and the plain "spells cost {N} more/less" lines; the rest is listed in `shared/cast-check.mjs`.) A hand card I can pay for with my untapped lands and mana box gets a soft edge. Kevin: "may need to take into account for stax scenarios too and others" (taxes and locks that change what a card costs or whether it can be cast: list them before building, and say which ones the glow can't know).
- [x] **Mana from more than lands.** (Built 2026-12-09, log entry 505, list format 20: same day as format 19, so main waits for Kevin, see the entry. Doublers and Wild Growth are not handled.) Mana rocks and creatures (Sol Ring, Arcane Signet, Llanowar Elves) add mana when tapped, like lands. Kevin: "this is going to need careful testing possibly in-depth scenario analyzing." Write the scenarios first (doublers such as Nyxbloom Ancient and Mana Reflection, Wild Growth on a land, summoning sickness, a choice of colors, an untap, Undo) and show them before building. Needs a card list change, so a week after format 19.
- [x] **Mana sources per color (done, log entry 499).** Kevin: "percentage for both the deck and how much your lands produce": for each color, its share of the deck's colored symbols beside its share of the mana the lands make (from `mn`). The older to-do item "Deck stats additions" is this.
- [x] **Folders and search for saved decks.** Search is done (log entry 507). Folders dropped by Kevin, 2026-12-09, log entry 508 ("sure" to skipping them: saved decks are capped at 20).
- [x] **"Play solo", redesigned (done, log entry 504).** It exists (the deck page's bar and the play icon on each saved deck); Kevin: "you can rework how it looks."
- [x] **Better draw and shuffle animations.** (Done 2026-12-10, log entry 513: the draw leans, casts a growing shadow and lands softly; the shuffle's halves bend in 3D, cast shadows and the deck taps down square. Same timings.) They exist (`frontend/src/card-fly.js`, the riffle chosen 2026-11-12); Kevin: "you may try to improve and make it better."
- [x] **The Command Tower picker, more animated (done, log entry 492).** Kevin: "I like the mana symbols coming out of command tower, i'd prefer if it were only the mana symbols and i want it to be more animation, bouncier, and more of an arc the more options there are. With how well the animated and bouncy the tap animation is, i want the mana symbols above it to capture some of that essence." So: only the symbols (no box or buttons around them), a bouncy pop-out like the tap animation, fanned in an arc that widens with the number of choices; reduced motion and Effects off keep a plain version.
- [ ] **A guided first game (a tutorial): in progress, brought up by Kevin 2026-12-11 (log entry 531).** Plan and the full drill catalog: `docs/tutorial-plan.md` (a `/tutorial` page of drills and locked lessons; 110 drills planned, 25 first for Dec 13). **Built 2026-12-11 (log entry 532):** the page at `/tutorial` and 31 lessons, all 25 of Sunday's included (`docs/features-tutorial.md`). Still to do: the rules review of every lesson (plan step 3), the other drills in the catalog, phone width. Earlier, Kevin: "my professor did ask if it teaches a new player the basics of the game, we should do this last until i bring it up; this would be its own tab possibly."
- Not added: a type filter for the library and other piles (it exists: Type and Mana value in the pile viewer, `shared/pile-filter.mjs`, 2026-11-16), and poking a player (it exists: log entry 427).

## After the class: a rules helper in the browser (Kevin, 2026-12-09, log entry 497; a plan, nothing built)
Kevin: "in the future i plan on adding a rules engine for things like triggers or paying costs automatically, is that possible? today we have a tiny tiny fraction of that where mana costs are being added automatically via tapping", then "instead of a server we can't hard code it?", and on what that gives up: "i dont mind giving up those things you mentioned, if it means our product and evolve leaps and bounds".
- **Decided:** no server. What cards do is written as code in plain `shared/` modules with Node tests, read from patterns in the card text (one pattern covers every card worded the same way, as `shared/land-mana.mjs` reads every "{T}: Add" line), and each player's browser runs it for their own cards. Kevin accepts what that gives up: a player could change the code in their own browser (friends trust each other, as they do today), a card that changes another player's zones goes through that player's browser (the inbox moves that a drop on someone's pile already uses), and every browser must reach the same result (the same code and tests for all).
- **Every step is a helper, not enforcement:** it can be turned off in Settings, undone, and a card it can't read does nothing, as Gaea's Cradle adds no mana today.
- [ ] **1. Pay costs from the mana box when I cast.** The card's mana cost comes out of the box; generic and hybrid mana ask which mana to spend when it isn't clear. Goes with the "Can I cast this?" glow above.
- [ ] **2. Reminders for timed triggers.** A card on my battlefield whose text says "At the beginning of your upkeep" (or draw step, combat, end step) puts a reminder on the stack window at that step. It reminds; it doesn't resolve.
- [ ] **3. Simple enters-the-battlefield effects.** Lands that enter tapped, "draw a card", and similar short, well-templated lines, one pattern at a time, starting with the cards our group plays.
- [ ] **4. Edicts: a player picks what to sacrifice.** Kevin: "things like edict spells would be good too right? assuming it resolves you must pick a creature to sacrifice and the way you choose is similar to the houston mulligan where you choose cards and it tracks". When an edict resolves from the stack window, each player it names gets a picker of their own creatures, chosen like the Houston pick on the opening screen (`frontend/src/opening-hand.js`): press cards to choose, a count shows how many are chosen out of how many are needed, and a button sacrifices them to the graveyard. The first effect that reaches another player: the caster's browser asks, and each player's own browser shows the picker and moves their own cards. To work out first: the wording to match ("each opponent sacrifices a creature", "target player sacrifices", "two creatures", "creature or planeswalker", "nontoken"), what happens with no creature (nothing, said in the game history), edicts with no choice ("the creature with the greatest power"), and whether asking another player needs a database rules change (likely: a new kind of message, so Kevin pastes the rules again).
- Before starting: read the comprehensive rules' parts on costs, triggers and the stack, and print the real card text of the cards a pattern should match (and some it shouldn't) before writing it.

## The Dec 7 show and tell (2026-12-01)
- [ ] **Raise the sign-up quota for the day.** Firebase console, Authentication, Settings, Sign-up quota: 500 per hour, starting Dec 7 about two hours before class (Pacific time), for 1 day. The default is 100 new accounts an hour from one IP, and a class on campus Wi-Fi shares one. It is temporary by design; nothing is paid. Run no live checks in the hour before class.
- [ ] **Play a real game with friends on the live site** (2 to 4 players, real browsers, not bots, on the table page), and fix what breaks. Every view is covered by the live checks with bots and two browsers, but not by a whole game with real people.
- [ ] **Plan and rehearse the demo once.** One path: pick a deck, make a table, a friend joins by link, ready, a few turns with the stack, a ping and counters. A precon from the Preconstructed tab avoids pasting live (the sample deck and `/deck?sample` were replaced by the precons, log entry 341).
- [x] **Paste the rules with the face-down kind and the commander art (log entries 385 and 386).** Pasted 2026-12-04; `check-live-rules` 159 of 159 with two new Morph checks, and I saw the art on another seat myself (log entry 387).
- [x] **Paste the rules with the mulligan kind (log entry 331).** Pasted 2026-12-01; the switch and a Draw 3 on the table page checked live (log entry 332).
- [ ] **Push `main` before the demo** so the live site and `/logs/` show the latest work, and check `/data/cards.info.json` after the deploy. `main` was last pushed on 2026-12-07 at log entry 452 (the Settings rework; log entries 453 and 454 are on `development` only); before that on 2026-12-04 at log entry 386 (version 0.386), after I pasted the rules with `fk` and `art` (log entry 387); push it again if more work lands before the demo. The card-list file after that deploy is not checked yet (list format 16, log entry 370).
- [ ] **Fill in the Portfolio card** (title, live link, `/logs/` link, a short reflection), in a session started in the Portfolio folder.

## Friends' List 9 (2026-12-04, log entry 388)
- [ ] **Thirty points from a three-player live game,** listed one by one with their state in `docs/feedback.md` (List 9). Order proposed in log entry 388: the bugs that could break the demo first (rejoining, the stuck card, menus and the Alt picture closing, the leaver's zones), then small changes, then the bigger features (targets, notepad, sideboard pile, dead players, copy and paste) after Dec 7.

- [x] **Explained 2026-12-07 (log entry 454): the check read Bob's card with the same number; its placeOf now reads only Alice's own cards, and the check passed 3 runs of 3.** **A flaky step in the Shared live check (found 2026-12-05, log entry 404):** "Alice drops a Bonesplitter on her Grizzly Bears" failed in 2 of 4 runs and passed in the others, with no change to that code. The Bears landed far from the cell the drag aimed at (column 187 instead of about 60), or the two cards came out the other way round. A guess, not checked: the drag starts while the camera is still gliding after "See the whole table" (the check waits 400 ms). Look at it before trusting a failure of that step.

- [ ] **Notes (log entry 411), two questions for Kevin:** a note faces its owner like their cards, so in the Shared view the others read it sideways or upside down; should notes turn to face each reader? And a long note (up to 200 characters) is cut off on its card-sized slip; should Alt (or a click) show the whole text?

- [x] **Drag more small windows by their title (log entry 412).** Done in log entry 414: the counter list, dice, Scry, Peek, the order window and card details. The reveal window is left as it is: it follows its cards on the table every frame.
- [x] **G's name in Settings (log entry 412).** Kevin agreed; it is "Gather picked cards" since log entry 414.

- [ ] **The solo check's Shuffle hand and Discard hand steps failed once under the full run (log entry 422):** the status read "Mulligan 1 (free): a new hand of 7 cards.", so the press seems to have reached Mulligan; alone the check passed 468 of 468 right after.
- [ ] **The live Houston mulligan step is flaky (log entry 421):** in check-seats-live, Bob's Mulligan press found 7 cards and the status "Back at your game." once on 2026-12-05, then 62 of 62 on the next run. Likely the press came while his page was catching up with the table.
- [x] **Explained 2026-12-07 (log entry 454), see the item above.** **The live Bonesplitter step is flaky (log entries 406 and 418):** it drags the first Grizzly Bears of Alice's hand to a cell and drops a Bonesplitter on it; on some deals the sword lands on another Grizzly Bears (in a pile or near the cell), so the check measures the wrong host. Failed twice and passed once on 2026-12-05 with the same code. The check should pick an empty cell and the Bears it played.
- [ ] **A flaky step (log entry 414):** "a foil card carried by the pointer is still foil" in check-history-and-select-ui failed in the full runs of entries 414 and 417 (the second with nothing else running) and passed 48 of 48 five times alone. A timing problem under load; worth a closer look.
- [ ] **The Bonesplitter step failed again (log entry 467), a new way:** in 1 of 3 runs of check-shared-live (screenshot mode), Alice's Grizzly Bears landed at cell 48,98 instead of 60,20, so there was no host to drop the sword on; both reruns passed. Not the cause explained in entry 454. It fits the older guess above (the drag starts while the camera still glides after "See the whole table", 400 ms): wait until the camera stops before dragging.
- [ ] **The solo check's `--screenshot` mode stops with `no menu item "Move to"` (found 2026-12-06, log entry 441).** It happens without the day's changes too (checked with them set aside), after the snap step, and the plain run passes. The real card pictures that mode loads probably change a later step's menu. Not looked into.

## Next, before the Dec 7 show and tell (proposed, not agreed)
- [x] **Stack window, step 2: arrows.** Shift and drag from a stack card to another stack card or to a card on the battlefield, or use "Point an arrow at..." in the card's menu. The arrows follow the cards, go with the card they belong to, and are covered by Undo (log entry 227).
- [x] **Stack window, step 3: game history.** A thin "Game history" bar that floats like the action bar, latches to an edge, and opens downward to list the moves (log entry 228).
- [x] **Lobby settings (part 2 of the lobby remake, agreed 2026-11-19).** Done: the turn clock and the bracket limit are live (their rules were pasted with the batched changes). Original note: A settings area at the table for the host: a bracket limit (1 to 5, or Any) that only WARNS next to the name of a player whose deck is above it and never stops anyone readying up or playing, The turn clock part is built (2026-11-19, log entry 248, waiting for Kevin to paste the rules): a clock on the table page that counts up from each pass, shown or hidden by a personal option in Settings, so it is NOT a table setting. The bracket limit warning is built too (log entry 250, waiting for the same rules paste). Do it together with the other batched rules items below.
- [ ] **Lobby remake, part 2 (Kevin, 2026-11-20).** Done since: the mulligan kind (log entry 331), the starting player and moving seats (step 6, log entries 303 and 304), the view (log entry 263), the bracket limit and the format, and the new layout (log entries 359 and 360). Still open: an "allow sideboard" setting and a table chat in the lobby and the game (a new database path, short messages deleted with the table, one rules paste).
- [ ] **Face-down exile on the live table (11-26 feedback item 33, cut from step 6b, log entry 304).** Flipping a card in the hand and playing it face down are done (checked 2026-12-09, log entry 490). Left: exiling face down on the live table (the solo table has it), and other players asking its owner to see it. Needs a rules change for the request.
- [x] **A mutation run for the second batched rules change (log entry 304).** Done 2026-11-29 (log entry 321): 29 broken copies (`node mutate-rules.mjs batch2` with `ONLY_TESTS=test-rules-batch2.mjs`), 25 caught, 4 documented as already refused by another rule, after 7 new tests; the 17 older copies that the new seat and type-line rules had made stale were updated and are all caught. The whole list (475) has not been run end to end since.
- [ ] **Shared view, next.** A minimap, touch and a phone layout. Done since version 1 (log entry 284): the plane turned so your area is at the bottom, other players' piles at their edge, and tapping another player's card (log entries 307 and 311); dragging several of anyone's cards at once (log entries 430 and 439).
- [x] **Review judgment calls (log entries 431 on):** all decided (entry 437): the name box line says "Shown to other players"; "Paste your list here" above the paste box; the deck footer shows the version; Home and My decks at the top of the solo menu (it had Home all along, at the bottom); the stack hint only with cards on it; the lobby seats stay 1 2 / 4 3 (clockwise, Kevin 2026-11-28). The Players box with two commanders: done, entry 436.
- [x] **Settled by the Settings rework (log entry 452): Home and My decks are in the header of Settings on both pages.** **The live table's menu:** Home and My decks were the last card of General there. Move them to the top like the solo table (entry 437)? Kevin decides.
- [x] **Rules batch 4 is pasted and checked (log entry 429), and pushed to development with negative.wav.** `backend/database.rules.json` into the Firebase console, then `npm run test:live` and `node --env-file=.env scripts/check-shared-live.mjs --batch4` (the dead mark, the arrow stored and seen, Poke, Clear my arrows). The page must not reach `main` or the preview before the paste: the live counters panel offers counters the old rules refuse.
- [x] **Move another player's card into one of their piles (log entry 426, design B of entry 392):** built for a drop on their graveyard, exile or library. Still open: their hand, and a Move to line in the menu of their card.
- [x] **Pick several of another player's cards (log entry 430):** Ctrl-click and the rectangle in the Shared view, E or Q taps them, a drag moves them, a drop on their pile sends them. Kept as a second set (owner|card) beside your own picked cards. While a group is dragged, every picked card follows the pointer (entry 439).
- [x] **Stack arrows to another player's card in the Shared view (found 2026-12-05, log entry 397, not reported).** Fixed in log entry 406: the arrow was drawn nowhere on the card owner's page. Original note: The stack window works out a target's owner only from their panel (`targetOf` in `table.js`), so on the Shared view an arrow aimed at another player's card is probably tied to YOUR card with the same number (every player's cards are numbered from c1). Use `ownerOf`, and find their card in their plane layer; needs a live check first.
- [x] **Snap to line while moving a card (2026-12-03 feedback).** While a card is carried, it lines up with the X or Y of other cards on the battlefield, with a thin guide line, like the alignment guides of a document editor. Off by default, a switch in Settings > General. Done (log entry 441): "Snap to other cards" in Settings > General, with a glowing guide line; checked on the solo page and on the shared table with two browsers.
- [ ] **Planechase (later).** Shared planes and the planar die, as a table variant.
- [ ] **Seats table, what is left of phases 3 and 4.** Phase 2 is done (log entries 255, 256, 258 and 259: the hand bar and sorting, Draw X, Scry, the flights, the pile window, picking several cards, the shared history and stack). Phase 3 done: named counters (log entries 326 and 327), commander tax (log entry 270), foil (log entries 303 and 304). Still open: rad, ticket and speed as player counters on the live table (`PUBLISHED_COUNTERS` is poison, energy and experience), exile face down, and "Create Misc" (the monarch, the initiative, the city's blessing, the Ring and speed as things on the battlefield). Phase 4: giving a card to another player; arrows between players exist through the shared stack. The Tabletop table later.
- [x] **Stack window on the live table.** Done 2026-11-20 with the shared history (log entries 258 and 259, rules pasted, `check-seats-live` 29 of 29). Original note: Only the solo page has it. On the live table every player must see the stack and its arrows, which needs new database fields and a rules change that I paste into Firebase, so it waits until the solo version feels right.
- [x] **Shorten the solo browser check.** Cut from 783 to 471 checks and 3,540 to 1,964 lines (about 3.5 minutes instead of 5) by taking out whole sections; the full file is in git at commit c44edd4 (log entry 229).
- [ ] **Flaky browser checks (rechecked 2026-12-03).** The solo check passed 472 of 472 and the history and select check (a foil card carried) 3 runs of 3 on their own. They failed only now and then, and inside the full `npm test` run, so the likely cause is timing under load. Watch the next full run; `--screenshot` on the solo check crashing near the end is not rechecked.
- [x] **Fan content.** (Closed by Kevin, 2026-12-09, log entry 506: "remove the super hard strict fan content disclaimer, as long as we have it there enough like settings its fine." The disclaimer stays in Settings and the README.) Re-read Wizards' policy in a browser (only a summarizer was read), put the disclaimer on every public page (the solo and table pages only have it under Settings), and decide about the Mana icons and the real card back.
- [x] **Sound files.** (Dropped by Kevin, 2026-12-09, log entry 506: "ignore sound file credits.") The source and licence of thirteen files are not recorded (`frontend/public/sfx/credits.md`: draw, shuffle, tap, ding, playerjoin (the old yourturn), the three `commander-play-*.mp3`, and since 2026-12-09 `yourturn1` to `3` and `victory1` and `2`), so check them or replace them. `tick.wav` was made for the site. `negative.wav` and `tap archived.mp3` are on my computer and not committed: keep them out or add them with a credits line.
- [x] **Firebase key.** DONE 2026-11-20 (rotated, restricted to the real sites and two local addresses; log entry 251). Original note:  Restrict the public web key in Google Cloud Console (HTTP referrers, and only the Identity Toolkit and Token Service APIs), then close the GitHub alert. To rotate it instead: make a new key, restrict it, change it in Vercel and `.env`, redeploy, test, and delete the old one. The old key stays in git history.
- [ ] **Logs page summaries.** `SUMMARIES` in `scripts/log-summaries.mjs` is empty, so every entry shows the first sentence of its "What I asked for". Write the one-sentence summaries in my own words.

- [x] **Paste the rules with named counters (log entry 326).** Pasted 2026-11-29, `check-live-rules` 148 of 148, Add counter on for the live table (log entry 327).

## Before real users (not needed for the Dec 7 demo)
- [ ] **Scheduled cleanup of old tables.** An expired table that nobody reopens stays in the database, against "lobbies are deleted when inactive" (whoever opens an expired table already deletes it). The fix is a free scheduled job outside Firebase, because Cloud Functions need the paid plan; it needs `firebase-admin` and an admin key kept in Vercel. Show Kevin the host, cost, license and key storage first.
- [ ] **One more batched rules change, when one is needed.** The other player counters (rad, ticket, speed), the list of commanders, a table-code format check, and a limit on presence tab notes (the commander tax and named counters are done). Then a mutation run, Kevin pastes the rules, and `npm run test:live`.
- [ ] **Match flow gaps (rechecked 2026-12-03).** `claimHostSlot` is still not called by any page, the table page shows no "the host ended the match" message, nothing ends a match when all but one have conceded, and leaving and returning mid-match is not tested in a real browser. The four `confirm()` placeholders are gone (`askConfirm`).
- [ ] **Game sync.** A public zone other than the battlefield is written whole when it changes. Measure a real four-player game and switch to per-card writes if it matters. Old cards stay in the database for a player who never returns.
- [ ] **Abuse and security.** One address can make 100 new anonymous accounts an hour (Firebase's documented default, seen in the console on 2026-12-01; it can only be raised for a scheduled number of days). Unknown: and what to do near the 100-connection limit. Also test slow connections, and run `npm audit` before a deploy (never `npm audit fix --force`, it downgrades Firebase). A 6-character table code is fine for now.
- [ ] **Smaller known gaps.** One person can sit at several tables, two players can share a name, and a second tab of one browser after leaving is untested. "You're offline" is only unit tested, and the takeover has no screenshot after the click.

## Gameplay and table, still open
- [x] **The life row with many chips (found 2026-12-09, log entry 500; fixed in entry 501: the chips wrap under the life).** On the solo table, with four or more counter chips by the life total, the row runs past the right edge of the panel (the last chips are cut off) and the minus button covers the word "LIFE". Seen in a screenshot with energy, ticket, the Ring and the initiative. Needs the chips to wrap or scroll, and a screenshot with all ten.
- [x] **A dungeon tracker (Kevin, 2026-12-02, after Dec 7).** Built 2026-12-09 with the initiative and the Ring (log entry 485): the Dungeon and Ring window. What is left is in the rules batch 6 item. Original note: A window with the dungeon's rooms and a marker the player moves; the other players see it move. Dungeons are in the card list (Undercity in the token list); today a counter on the card does it by hand.
- [ ] **Menus (`docs/menus.md`).** The library, hand, hand group and battlefield card menus, card details and Add counter are built. The rest of that plan (command zone, life, turn, graveyard and exile extras) was not re-audited, and a menu for a picked group on the battlefield is not built.
- [x] **Tokens.** Create token (from Scryfall's token list, with the tokens of your deck first) works on the solo and live tables since 2026-11-19 and 2026-11-20. Emblems on the live table are built (log entry 250), waiting for the rules paste.
- [ ] **Two-sided cards.** Flip cards, meld cards and reversible printings are not covered, and a copy of a back face takes its keywords from the whole card.
- [ ] **Commander damage.** Two partner commanders of one seat share one number, and the page with a Standard table is not tested.
- [ ] **Deck page.** Partner suggestions from keywords, a companion pick, moving cards to the sideboard, a Scryfall lookup for names newer than the list, and ManaBox's export text. Link import stays paste only until a site agrees.
- [ ] **Lobby.** Previewing your own deck with sideboard swaps. (The 60-card Standard sample deck is dropped: the samples were replaced by the Commander precons, log entry 341.)
- [x] **Playmats and card-back uploads.** Built differently in log entry 476: everyone at the table sees them, as Kevin asked in entry 463 ("my own sleeves and playmats that the other players see"), with a Settings switch to hide other players' pictures. Still to do: the solo table, the sleeve on the opening hand's and the spotlight's backs, a playmat from a card's art.
- [ ] **Phones and tablets (on hold since 2026-10-28).** Desktop only for now. Later: phone-width and dark-mode screenshots, a real-phone test, touch versions of the hover features, and a long-press menu.

## Dropped or parked
- Dropped: the week-by-week schedule and the progress cards for Weeks 6 to 9 (only progress checks, and the portfolio card is updated), the old test plan (the checks exist), Cloud Functions for cleanup (paid plan), and the "round icon" from my screen recording (its meaning was never shown).
- Parked as polish: marking `placeholder` and `lowres` printings (575 and 6,754 of them), preferring a paper high-resolution printing for a title carried by several printings, and matching translated names.

## Done and earlier plans
The finished items of the earlier versions of this list, shortened. Dates are 2026.

### Checked off on 2026-12-03 (log entry 372)
- [x] The Shared view overhaul (11-26 feedback, step 7): the plane turned to your seat, the gap between homes, no "Commons", the pills in each home, the hands face down, the piles on the plane and tapping other players' cards (log entries 307 and 311). Dragging several of anyone's cards at once moved to "Shared view, next".
- [x] What the table page gets from the solo page: the Seats table phases brought the hand fan, the floating bar, the pile windows and the menus (log entries 252 to 263).
- [x] Asking to see another player's library or hand (log entry 351, rules pasted).
- [x] The three failing checks in the Seats live check: all three were out of date, not the page (the pile count is centred with a translate, log entry 314, and the check did not count it; another player's library can be asked for since log entry 351, so it is no longer disabled). Updated on 2026-12-03 (log entry 372): 59 of 59.
- [x] The Game history header shifting (the Shared view with a long list, log entry 350).
- [x] Emblems: in the token list (list format 14), made with Create emblem, kept by the command zone, and on the live table (log entry 250).
- [x] The stack shared by everyone at the table, with its arrows (log entries 258 and 259, rules pasted).

### Planning and decisions
- [x] Hosting on Vercel, project `Overloaded`, building `main` (2026-10-25).
- [x] No accounts: a name per lobby, decks cached in the browser as text.
- [x] Lobby: a generated link `/lobby/CODE` or a typed code, the host picks the seats, players ready up, the host starts.
- [x] Casual mode only, Forge's rules engine skipped, and a deck builder only if there is time.
- [x] Scryfall checked: rules, rate limits, batch lookup, fields, images and bulk sizes (`docs/scryfall.md`).
- [x] Card data: our own list built during Vercel's build, a 200-card cap on main plus sideboard, rules text left out of version one (added 2026-11-15).
- [x] Online-only cards dropped (811, every printing digital); preview cards of unreleased sets stay.
- [x] Course page read and summarized in `CLAUDE.md`: show and tell Mon Dec 7, due Sun Dec 13.
- [x] Weeks 6 to 9 dates: ignored, they are only progress checks. The Artifact 5 card on the portfolio is updated.
- [x] Formats decided: Commander and Standard to start, with deck sizes as hints (2026-10-30).
- [x] Fan Content Policy read through a summarizer (`docs/fan-content.md`); the re-read in a browser is still open above.
- [x] How often the card list changes: over 3 days 198 added, 0 removed, 23 changed and 162 default printing ids changed, so the weekly limit applies (2026-10-29).
- [x] Week-by-week plan to Dec 7: replaced by the "Next" list above.
- [x] Stack of tools: Vite and the Firebase SDK, no framework (2026-10-27).

### Live play, rules and the lobby
- [x] Live play decided: Firebase Realtime Database, anonymous sign-in, Security Rules (2026-10-26).
- [x] Firebase project created on the free Spark plan, with anonymous sign-in on and locked rules at first.
- [x] The five config values kept in a gitignored `.env`, with names in `.env.example`; the five settings are in Vercel (2026-10-28).
- [x] Five pre-spike checks passed against the real project (2026-10-27).
- [x] Dev tools approved and installed in `backend/`, which has its own `package.json`.
- [x] `npm test` no longer leaves the emulator's Java process running (`backend/run-tests.mjs`).
- [x] Rules for `meta`, server-time `lastActive`, the idle and 8-hour limits, and deleting expired tables.
- [x] Conceding, ending a match and the last player standing: a flag on your own member entry, End match for the host only.
- [x] A host who creates a new table has the old one deleted, after a confirmation popup.
- [x] Join gate: seat slots, joining only in the lobby with a free seat, one seat per user.
- [x] The `hosts/{uid}` slot, and a host deleting their own table.
- [x] Partial cleanup: an expired table is deleted by whoever finds it (2026-11-06).
- [x] What `private/{uid}` holds: only the running game's zones, never the deck list.
- [x] Heartbeats in their own write, at most one a minute.
- [x] The rule tests also run against the real project's rules (`scripts/check-live-rules.mjs`).
- [x] Every database call behind one module (`frontend/src/db.js`).
- [x] Table lifetime: 30 minutes idle in the lobby, 1 hour while playing, 8 hours at most, with quiet warning banners.
- [x] The two-browser spike passed (31 of 31 live checks, 2026-10-28).
- [x] Lobby page: join by link, a readable failed join, heartbeat, "Reconnecting...", presence, "You're offline", and taking over from a host who is gone.
- [x] Edge-case and deep QA passes: player names, the card-name pattern, blocked storage, seat squatting, security headers and a content policy in `vercel.json`.
- [x] Backend review: a guard in `run-tests.mjs`, the README, and the `lastSeen` deletion fix.
- [x] The batched rules change: size and shape limits, card fields, `p` only as a Scryfall id. Pasted and confirmed live (2026-11-06).
- [x] Lobby deck fields (`commander`, `bracket`, `bracketGuess`): their rules, mutation run and live checks, the seats, deck picker, Ready, Start button and "Choose a deck" popup.
- [x] The lobby keeps the last deck between matches, and changing a deck un-readies you.
- [x] Lobby screens: `/lobby/CODE` is its own screen with automatic join, and decks can be imported inside the lobby.
- [x] The table page in five steps: Start button and skeleton, your own game, the opponent view, concede/end/leave buttons, and the batched rules change.
- [x] Board layout: the one-screen layout, then the grid battlefield (now 112 by 50 cells, with cards of 7 by 10).

### Card data and deck import
- [x] Card list build: filters, download from Scryfall (one `/bulk-data` request), reuse under 7 days, wired into `npm run build`, checked twice on Vercel (2026-10-29).
- [x] Pasted-decklist parser and card matcher, with tests and a check over every real card name.
- [x] Deck import page: problems first, commander picker, preview by card type (redesigned 2026-11-10).
- [x] The art of the printing a pasted line names, or that carries a title, from small per-set files with no Scryfall request (2026-10-29).
- [x] Changing a card's printing from a picker on the deck page (2026-11-10).
- [x] Several saved decks: up to 20, each tagged Commander or Standard (2026-10-30).
- [x] A sample deck button and `/deck?sample` (2026-10-30).
- [x] A Format choice on the deck page instead of commander radio buttons.
- [x] Import page and preview design: per-site export steps, a commander guess, and Commander, Partner, Companion and Sideboard marks (mostly built).

### Solo and table play
- [x] Solo table at `/solo`: deal 7, battlefield, piles, command zone, tap, draw and life (2026-10-29).
- [x] Counters, the power and toughness box, notes, tokens as copies, player counters and commander damage.
- [x] Two-sided cards: Turn over, Create copy and Play back for modal cards.
- [x] Turns: Pass turn, summoning sickness and "doesn't untap".
- [x] Ping card, tested live between two browsers.
- [x] Sound effects: draw, shuffle, tap and your turn.
- [x] Face-down cards with the real card back (Kevin's decision).
- [x] From my screen recording: Create copy, Ping card, a menu for cards in the pile viewer, and the SICK badge.
- [x] An intermittent failure in the two-browser check fixed: Ready now waits for the deck write.
- [x] Printed power and toughness loose ends: copies keep their numbers and back faces use their own.
- [x] Built since: the grid battlefield with piles and tapped stacks, the hand fan, the menus, card details with rules and rulings, and the pile windows (`CLAUDE.md` has the details).
- [x] Test plan: Node scripts for the game logic, and headless Chrome with one or two browsers for the pages and live play.
