# Feedback from people outside the project

My friends played the game and gave me feedback, and I passed their lists to the AI as they were written. This page keeps each thing they asked for, what I changed because of it, and the log entry where the change is written up. It answers two comments from my professor: "For Artifact 5, record in the log when someone outside the team plays the game and what they said", and "When you do the UI overhaul, note in the log which friend feedback led to each change."

## Who played, and what is not recorded yet
- Friends played the solo table and gave me four lists of feedback. Two lists reached the log on 13 November 2026 and two on 15 November 2026.
- I did not write down who played or on which day, so the dates here are the days I gave each list to the AI. From now on I add each playtest here when it happens, with the day, who played and what they said.

## List 1, 13 November (log entry 173)
- **Wheel zoom on the Alt picture.** While holding Alt over a card, the scroll wheel should make the larger picture bigger or smaller. Up now makes it a tenth bigger and down a tenth smaller, between half and double the normal size, and the size is kept in the browser.
- **A smaller drop area for an empty hand.** The dotted box shown when you drag a card from the battlefield to an empty hand was too big. With no cards in the hand, the drop area now starts at the bottom of the battlefield.
- **A card count for the hand.** They wanted to see how many cards they hold, like "Hand: 7", when the pointer is over the hand. A small pill under the middle of the hand now shows it.
- **Pile names with menu arrows.** The library, graveyard and exile should be named above the pile like the command zone, with an arrow that opens a menu. Each pile now has its name above it and an arrow that opens the pile's menu.
- **Sorting the hand.** They wanted the hand sort that I had been skipping. I added Color, Type and Cost buttons that change how the hand is shown without changing its real order.

## List 2, 13 November (log entry 176)
- **Q taps and untaps.** Q should do what E does. It now does.
- **The commander tax above each commander.** The tax counter now sits above each commander.
- **Words under the command zone.** The words "Command zone" now sit below the two slots, centred between them.
- **Bigger pile numbers.** The number on a pile should be twice as large, at the bottom of the top card, or at the bottom right when the pile is tapped. It is now twice as large and placed there.
- **Picking several cards at once.** Dragging a rectangle over empty battlefield now picks every card it touches, and E, Q and F act on all of them. Moving the whole group together was not part of this change.
- **Mana costs only on hover.** The cost of a card in the hand now shows only on the card under the pointer or the clicked card.
- **A switch for sorting.** A "Sort: On / Off" switch now sits next to the sort buttons.
- **Cards you place by hand stay put.** A card dragged by hand in a sorted hand now keeps its new place until a sort changes.
- **Land order in Settings.** Settings now has a row for the order of non-basic and basic lands.
- **No text picking, and Tab opens Settings.** Cards can no longer be picked up like text or reached with Tab, and Tab now opens Settings.
- **D draws.** D now draws a card.

## List 3, 15 November, eight points (log entries 210 and 211)
- **The carried group looked alone.** Dragging picked cards showed one card with the others as a separate pile behind it. The cards are now layers inside one picture, with a count like "2x".
- **An empty order window.** Clicking outside the order window left it empty, because it borrowed the hand's card buttons. It now draws its own pictures, and a click on the dark space around it does nothing else.
- **The order window should shift cards aside.** While a card is dragged, the cards between its old and new place now slide aside like in the hand, and the arrows are new icons.
- **Blurry pile windows.** The pile windows looked blurry and had a border round each card. They now use the normal-size pictures, have no frame and are wider.
- **Q and E turn the Alt picture.** With Alt held over a card, Q and E now turn the larger picture a quarter turn each way.
- **Mana symbols.** They suggested the open-source Mana icons for the tap symbol and others. I added 43 of them and draw them in a card's rules text and on counters.
- **Add counter.** A menu item on battlefield cards with the common counters, using the wiki's full list as the reference. It has 99 counters, a search box and a Custom option.
- **A question about rulings.** They asked if the card details would include rulings. I measured the cost, and built them after I said yes (list 4).

## List 4, 15 November (log entry 212)
- **Rulings in the card details.** They said to add them, and that the storage cost on the player's side is fine. The card details now end with a Rulings section with each ruling's date and author.
- **Picked hand cards in a row overlap.** Picked cards that are next to each other should overlap as if resting. They now do.
- **Dragged hand cards overlap on the battlefield.** Several cards dragged from the hand should overlap on the battlefield and not go to a corner. The one dragged lands where it is let go and the others sit behind it.
- **Missing counters.** They asked me to check the wiki's list for counters I had missed. I compared it with the rules text of our cards and added 119, so there are 218.
- **Top and Bottom labels off centre.** The labels in the library window pushed the card off centre. The label is now drawn over the card's top edge and the card keeps its place.

## List 5, 26 November (log entries 295 to 299, and the steps after)
Friends played live tables and the Shared view and sent 60 points, in the file `Overloaded_feedback_11-26.txt`. I gave it to the AI and asked it to work through them in steps, like the redesign. Each point is listed with what happened to it; "planned, step N" means it is not built yet.

Done before the steps:
- **Piles move faster.** A pile now moves as a whole after 175 ms (entry 297).
- **Bigger piles under the battlefield.** The library to the commanders are larger and sit just under the battlefield (entry 295).

Step 1, bugs:
- **Two commander taxes shown as one** for other players (+2 and +2 shown as +4). Done in step 1 (entry 298).
- **Tax hidden from others once the commander is out.** Done in step 1 (entry 298).
- **Last match's tax still there in a new match.** Done in step 1 (entry 298).
- **Both command zones always shown,** also for other players. Done in step 1 (entry 298).
- **The moves history repeating the same line** (setting tax to 0). Done in step 1 (entry 298).
- **Players not shown in the color they chose,** and everything of theirs (name, tax, highlights) in their color. Done in step 1 (entry 298).
- **Foil disappearing under the pointer.** Done in step 1 (entry 298).
- **Stack arrows glitching** when cards scroll in and out, and no scrolling while dragging an arrow. Done in step 1 (entry 298).
- **A left click on the library should not open it** on the live table. Done in step 1 (entry 298).
- **Surveil should offer only top and graveyard.** Done in step 1 (entry 298).
- **Moxfield tags in a decklist should be ignored.** Done in step 1 (entry 298).

Step 2, decks and the lobby:
- **Adding a deck in the lobby:** Done did nothing until Check deck was pressed. Done in step 2 (entry 299): Add deck reads the list, Done appears with the deck, and a card shows the name on its art.
- **Edit and remove decks from the lobby.** Done in step 2 (entry 299): Edit and Delete on each deck tile.

Step 3, table controls and settings:
- **Buttons for numbers in menus** (Scry, Surveil, Draw X and the rest). Done in step 3 (entry 300): − and + and buttons 1 to 7.
- **Right-click on Draw draws 3.** Done in step 3 (entry 300).
- **Untap all and Draw move the step of the turn on,** and a button that moves to the next step. Done in step 3 (entry 300): Next step in the control bar.
- **A keybind to send a card to the command zone** (unbound at first). Done in step 3 (entry 300).
- **A key that toggles the big card picture.** Done in step 3 (entry 300): Alt toggles it.
- **The "Back to your graveyard" pill in the center** instead of the top right. Done in step 3 (entry 300).
- **An eye button in Settings** to look at the board, like the pile windows have. Done in step 3 (entry 300).
- **A hand card size setting.** Done in step 3 (entry 300): Card size, 70% to 150%.
- **Louder sounds and a volume slider.** Done in step 3 (entry 300): 12 dB louder; the slider was already there.
- **A vertical style for untapped piles.** Done in step 3 (entry 300): (B) Vertical.
- **Easier Shift-picking of hand cards.** Done in step 3 (entry 300): Shift and a drag from a card.
- **Hand sorting in Settings as columns,** collapsible, with the up and down arrows stacked on the right. Done in step 3 (entry 300).

Step 4, tools that move:
- **The turn bar movable like the control bar.** Done in step 4 (entry 301): a grip on the turn; it floats and docks like the control bar.
- **The stack movable and collapsible** like the game history. Done in step 4 (entry 301): a click on its title folds it, a drag moves it out of the rail.

Step 5, help:
- **A help window when a game starts,** with the keys and basics of that view, and "don't show again" that Settings can undo. Done in step 5 (entry 302): one per view, with switches in Settings > About.

Step 6, multiplayer (one database rules change):
- **Foil on other players' boards.** Done in step 6b (entry 304): foil is stored with the card, so others see it and a reload keeps it.
- **Rotate a card 90 degrees,** separate from tapping. Done in step 6b (entry 304).
- **The pinger closes a ping for everyone,** and the pinged player can acknowledge it. Done in step 6b (entry 304): Close for all, and Seen.
- **Choosing who goes first in the lobby,** with a slot-machine animation. Done in step 6b (entry 304).
- **Swapping seats, kicking a player, a "Ready?" ping from the host,** and the lobby's seat order deciding where players sit. Done in step 6b (entry 304): Sit here, the host's seat menu (move or swap), Ready? and Remove.
- **Other players' hand and piles turned like their board.** Done in step 6a (entry 303): "Turned, with hand and piles" in Settings.
- **"Add a card" from the battlefield's menu,** from the card list. Done in step 6a (entry 303).
- **Random token art,** and choosing an art also changes the token's front. Done in step 6a (entry 303).
- **Flipping cards in the hand,** playing them face down, and face-down exile that others must ask to see. Cut from step 6 (entry 304): the largest item; still on the to-do list.

Step 7, the Shared view:
- **The table turned to each player's seat,** Ctrl+Q and Ctrl+E to turn it, and clicking a player turns to their board. Done in step 7 (entry 307): a top seat sees the table turned half a turn, and cards face their owner.
- **A 12-dot gap between the left and right players.** Done in step 7 (entry 307).
- **No "Commons" text.** Done in step 7 (entry 307).
- **Name, life and hand count pills in the middle of each board,** life adjusted there, and Life gone from the control bar. Done in step 7 (entry 307): every pill has - and +, another player's after the rules paste.
- **Each player's hand face down below their board.** Done in step 7 (entry 307).
- **The piles and command zones on the board,** at each player's edge. Done (entry 311): a column at each player's outer edge, the command zones on top, then exile, library and graveyard; the strip under the table is gone and the hand rests over it.
- **Tapping and dragging other players' cards,** several at once. Tapping done in step 7 (entry 307, after the rules paste); dragging several of anyone's at once still planned.

## List 6, 1 December (log entries 338 and 339)
My own notes after trying the new start of a match:
- **The cards in the mulligan screen were cropped,** and should be their normal size. Done (entry 339): most likely the bug below, which threw the cards to the corner at the wrong size; at 1920 by 946 they now show whole, sized to fit the window.
- **View battlefield, dragging a card off the library, then back to the hand left the mulligan screen somewhere else.** Done (entry 339): the cards are not laid out while the battlefield is shown, and are laid out again on the way back.
- **Houston's draw of the next three looked buggy and snappy.** Done (entry 339): every card now moves on a spring that starts gently, and they come out of the library more slowly.
- **The buttons lingered after Keep hand.** Done (entry 339): the words, the buttons and the dimming fade away at once.
- **The order: zoom in, pan to my side, THEN the mulligan, THEN the help for first-time players.** Done (entry 339): the camera now zooms in from far above with a cubic ease, the help no longer opens before the intro, and in the Shared view the pan goes to my home on the plane.
- **"Why is it called test?"** It showed my name. Done (entry 339): it says "Mulligan?".

## List 7, 2 December (log entry 340)
My own notes after trying the Shared view with four seats:
- **The zoom at the start should be the table itself, not the page round it.** Done (entry 340): only the players' areas, the solo battlefield or the shared plane move.
- **Alt should work on the cards on the table.** Done (entry 340): the Shared view's large pictures now show in the Alt picture.
- **Keys for Mac players.** Done (entry 340): Option with a letter works as Alt does, and the labels say Option, Control and Command+C on a Mac. Not tried on a real Mac.
- **Another player's commander damage went back to 0, and only my own pill could be changed.** Done (entry 340): damage from seats 1 and 2 was thrown away when it was read back.
- **The help should fade in rather than pop up, in every view.** Done (entry 340).

## List 8, 2 December (log entry 341)
My own notes after another try:
- **Tapped lands should step to the side as on the solo table, and the tap symbol should not show over a card on top.** Done (entry 341): the Shared view now works it out where the cards show, and a card's marks stay inside it.
- **The mulligan pictures were still cut at the sides.** Done (entry 341): a style for every button in a game had narrowed them.
- **A foil's shine should keep going when it moves, on one timer.** Done (entry 341).
- **Use the new tap sound.** Done (entry 341).
- **No more "Try a sample deck"; precons on the solo table too.** Done (entry 341).
- **Import a deck had two Cancel buttons.** Done (entry 341): one Cancel at the top right, and Add deck.
- **The lobby's deck scrollbar stuck out of its section.** Done (entry 341).
- **A sound for the spin of who goes first, and a ding for the winner.** Done (entry 341).
- **Make the front page look better.** Done (entry 341).
- **Look at my site references.** Done (entry 341): ideas only, nothing copied or committed.
- **No "At the table" screen after the match starts.** Done (entry 341).

## List 9, 2 December (log entry 342)
My own notes, the same night:
- **The spin for who goes first needs its own sound.** Done (entry 342): a soft tick made for the site.
- **No numbered steps or "or" on the home page, and the name box lined up.** Done (entry 342).
- **A larger, sharp card that floats.** Done (entry 342).
- **A button to enlarge the deck list.** Done (entry 342).
- **Copy the reference cards' smooth motion.** Partly (entry 342): its terms forbid copying its code, so the tap turn was written here with the same curve.
- **Lands, average mana value and colors on the mulligan screen.** Done (entry 342).

## List 10, 2 December (log entry 343)
My own notes after trying entry 342:
- **The deck list should enlarge and shrink more fluidly.** Done (entry 343).
- **Untapping turned from the wrong side, with a gray box behind.** Done (entry 343).
- **No second zoom in Sidebar view.** Done (entry 343).
- **Mulligan and hand cards should move like my references.** Partly (entry 343): a small overshoot on the mulligan cards.
- **Show all the commander's colors and light those in hand.** Done (entry 343), as a panel like my picture.
- **3D dice on the board.** Not yet: needs a 3D library to approve.
- **Right click a mulligan card for its details.** Done (entry 343).
- **A taller hand drop zone.** Done (entry 343).
- **Shared view: frame my piles and life pill, and the camera bar in the top bar.** Done (entry 343).
- **An Always show P/T setting, on by default.** Done (entry 343).
- **Aura and Equipment attach while dragging.** Not yet: on the to-do list.
- **The hold circle in the Shared view.** Done (entry 343).

## List 11, 2 December (log entry 344)
My own notes after trying entry 343:
- **Shared view: Mine should move right to fit my life pill.** Done (entry 344).
- **The camera buttons cover something in the top bar.** Done (entry 344).
- **The gray box behind a card when tapping fast.** Done (entry 344), at its root.
- **Depth for the card in the details window.** Done (entry 344).
- **The mulligan colors should glow when in hand.** Done (entry 344).
- **Does attaching need a database change?** Answered (entry 344): not necessarily.

## List 12, 2 December (log entry 345)
My own notes after trying entry 344:
- **Shared view: the mulligan cards should go into the library on the table.** Done (entry 345), in every view.
- **Attach Auras and Equipment, with a fluid animation on the cards it can go on.** Done (entry 345), not yet in the Shared view.
- **Animate the glow of the mulligan colors.** Done (entry 345).
- **Dice and a coin from a right click on the table, with a banner for everyone.** Done (entry 345), with a custom die of 2 to 100 sides.

## List 13, 2 December (log entry 346)
My own notes after trying entry 345:
- **Attaching in the Shared view.** Done (entry 346).
- **Attachments closer to their card, and closer to each other.** Done (entry 346).
- **A Left, Top, Right or Bottom setting for attachments.** Done (entry 346).
- **Flashing corner marks on the card it would go on.** Done (entry 346).
- **Mulligan buttons above the cards.** Done (entry 346).
- **Real 3D dice.** Done (entry 347), with three.js, which I approved.

## List 14, 2 December (log entry 348)
My own notes:
- **Delete tokens, copies and added cards, with the Del key.** Done (entry 348); deck cards cannot be deleted.
- **Create copy > Exact copy, with copies clearly marked.** Done (entry 348): a COPY badge.
- **Drag cards out of the library, graveyard and exile windows.** Done (entry 348).
- **Attached cards move with their card while it is dragged.** Done (entry 348).
- **Commander tax at the top center, pile counts centered.** Done (entry 348).
- **Ask to see another player's library.** Not yet: it needs a rules paste (on the to-do list).
- **Game history header shifts when opened or closed.** Fixed (entry 350): a long list made the right-hand column taller than the window.
- **Ping box buttons cut off.** Fixed (entry 348), not yet seen on the live table.
- **Stack: scroll bar blocked by the arrows, cards too far right, too short when floating.** Done (entry 348).
- **My commander would not go on the stack.** Fixed (entry 348): a foil card was refused by the stack's rules.
- **Text and Pictures views for the stack, with Alt in both.** Done (entry 348).
- **An arrow vanished while the stack scrolled.** Fixed (entry 348).
- **A dungeon window where everyone sees the marker move.** On the to-do list, after Dec 7.

## List 15, 2 December (log entry 349)
My own notes:
- **Drag a pile window card to the table only once it leaves the window; rearrange inside it.** Done (entry 349).
- **Move to with several cards picked moved only one.** Fixed (entry 349).
- **Raise the commander tax by itself when the commander leaves, on by default.** Done (entry 349).
- **Equipment attached behind an instant.** Fixed (entry 349).
- **Hold an Equipment over any permanent for 1.5 seconds to attach it.** Done (entry 349).
- **A stack arrow between cards far apart could not be seen.** Fixed (entry 349): its ends stay at the list's edge.
- **Ask to see another player's library or hand.** Done (entries 351 and 352), checked on the real project.
- **Life options on the battlefield menu, and setting anyone's life by holding it.** Done (entries 351 and 352), checked on the real project.
- **Cascade, Reveal until a type, and Get basic land in the library menu.** Done (entry 353): Cascade asks for X and how many times, Reveal until takes a type, and Get basic land follows the commander colors.

## List 16, 2 December (log entry 354)
My own notes, after trying entry 353:
- **A card placed beside the piles in the Shared view was stuck forever.** Fixed (entry 354).
- **Larger exile, library and graveyard, counts centered, piles centered between the command zones.** Done (entry 354).
- **Cascade cards laid out on the table, passed-over cards away from the play area and the card found toward it, animated.** Done (entry 354).
- **One box for the cascade's CMC and repeats.** Done (entry 354).
- **Clearer tooltips, above all "Everyone lose X" and its box.** Done (entry 354): every line that asks a number has a tooltip, and the box asks a question.
- **Tokens and copies arrive in the middle of the playmat.** Done (entry 354).
- **The number box in the middle of the screen, and movable.** Done (entry 354).
- **No limits on typed numbers.** Done (entry 354).
- **Cards dragged in a pile window move like the hand, with the wobble.** Done (entry 354).

## List 17, 2 December (log entry 355)
My own notes, after trying entry 354:
- **The cascade drawn on the table itself in the Shared view.** Done (entry 355).
- **In the Shared and Grid views, the card found and the exiled cards above the library's menu button, the exiled cards to the right.** Done (entry 355).
- **Exiled cards in one pile, not fanned; a right click on the pile shows them.** Done (entry 355).
- **Alt and View details on those cards.** Done (entry 355).
- **The shared table 2 cells larger, everything kept where it is.** Done (entry 355).
- **The other players' piles and command zone changed like mine.** Done (entry 355).
- **The pile count below the pile; counters and power and toughness kept apart.** Done (entry 356).

## List 18, 2 December (log entry 357)
My own notes:
- **The kept hand flies into place without shrinking and popping up.** Done (entry 357).
- **A pile count hidden by the border shows on top.** Done (entry 357): above the pile at the bottom edge.
- **No board zoom and no Mulligan button on the solo table.** Done (entry 357).
- **Mulligan on the library's right-click menu in every mode.** Done (entry 357).
- **The opening zoom grows from the middle of the table.** Done (entry 357).
- **Counters on a selected pile reach every card in it.** Done (entry 357).

## List 19, 3 December (log entry 358)
My own notes:
- **Center the pile counts and name buttons.** Done (entry 358).
- **Haste, Menace, Hexproof and Reach in the most used counters.** Done (entry 358).
- **Add counter shows the most used, Custom... and More..., a window with every counter in a grid.** Done (entry 358).
- **Menus fade in and out.** Done (entry 358).

## List 20, 3 December (log entry 359)
My own notes:
- **Space and organize the deck page buttons.** Done (entry 359): one row.
- **The lobby seats level with the right column, Your deck level with its bottom.** Done (entry 359).
- **Decks and precons in 4 columns.** Done (entry 359).
- **The deck tiles are too tall.** Done (entry 360): at most 4 a row, never narrower than 15rem.
- **All decks in the lobby's import window got stuck on an empty paste box.** Fixed (entry 361): it goes back to the decks, and a click outside closes the window too.
- **With the deck list enlarged, All decks should come back to it, where I was.** Done (entry 362).
- **Clicking a precon in the enlarged list froze the site.** Fixed (entry 363): the import window opened behind the list.
- **Hybrid mana symbols (Ulalek showed text pills).** Done (entry 364): colorless hybrids and colorless Phyrexian are drawn as symbols.
- **A better home page background than the jiggling dots.** Done (entry 365): still dots over a slow aurora.
- **Less glow, centered off to the sides, a slowly moving background.** Done (entry 366).
- **The home card spills out at some angles.** Changed (entries 366 and 367), not reproduced here: to be checked on my screen.
- **It still spills when the card is turned edge-on.** That was the live site (0.358); a clip round the whole card added (entry 367), to be checked on the `development` preview.
- **The join form flashes for a split second before the lobby.** Done (entry 368): a short "Opening table" ring instead.
- **A two-sided commander on the home card should turn over to its own back.** Done (entry 369); other cards keep the Magic card back.
- **No commanders below rare on the home card.** Done (entry 370).
