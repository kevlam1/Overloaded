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
- **Picking several cards at once.** Dragging a rectangle over empty battlefield now picks every card it touches, and E, Q and F act on all of them. Moving the whole group together was not part of this change; it came later ("The carried group looked alone", below).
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
- **Flipping cards in the hand,** playing them face down, and face-down exile that others must ask to see. Cut from step 6 (entry 304). Partly done (checked 2026-12-09, log entry 490): Flip face down in the hand's menu, and Play face down (entry 385). Open: exiling face down works on the solo table only, and asking its owner to see it is not built. Their exact words are not in this file.

Step 7, the Shared view:
- **The table turned to each player's seat,** Ctrl+Q and Ctrl+E to turn it, and clicking a player turns to their board. Done in step 7 (entry 307): a top seat sees the table turned half a turn, and cards face their owner.
- **A 12-dot gap between the left and right players.** Done in step 7 (entry 307).
- **No "Commons" text.** Done in step 7 (entry 307).
- **Name, life and hand count pills in the middle of each board,** life adjusted there, and Life gone from the control bar. Done in step 7 (entry 307): every pill has - and +, another player's after the rules paste.
- **Each player's hand face down below their board.** Done in step 7 (entry 307).
- **The piles and command zones on the board,** at each player's edge. Done (entry 311): a column at each player's outer edge, the command zones on top, then exile, library and graveyard; the strip under the table is gone and the hand rests over it.
- **Tapping and dragging other players' cards,** several at once. Tapping done in step 7 (entry 307, after the rules paste); dragging several of anyone's at once done since (entries 430 and 439).


## List 6, 3 December (log entry 378)
A friend played live tables in the Shared view and sent eleven points. I gave them to the AI as they were written.
- **Filter the precons by color,** one mana symbol per color and one for colorless, as many as you like. Done (entry 378).
- **Cards snapping to the X or Y of other cards while moving one,** off by default with a switch in Settings. On the to-do list (entry 378). Done (entry 441): "Snap to other cards" in Settings > General, with a glowing guide line. My own follow-ups on 2026-12-06: a lighter pull and half the range (entry 442), then "the snapping only appears when you drag a card from a specific side which shouldn't be the case, i think it should account for the other edges of the cards too instead of left & bottom", so every edge counts now (entry 443); then "lets have it be more smooth if i try to place a card above another one directly" (right on top of it), so a card near another card's place takes exactly that place and the pull glides (entry 444).
- **R rotates a card.** Done (entry 378).
- **"Skip to end step" in place of "Next turn",** which becomes "Next turn" once clicked. Done (entry 378).
- **Player counters in the Shared view,** like the other views. Done (entry 378): on each player's pill.
- **Searching in Add counter closed the list.** Changed (entry 378), but never reproduced, so the fix is a guess.
- **Tapped piles on the right of the pile, also for the player across the table.** Done (entry 378).
- **The outline of a pile across the table was off-centre.** Done (entry 378).
- **The keyword notes should grow with the Alt picture's zoom.** Done (entry 378).
- **The player across the table had trouble putting cards in piles and tapping.** Done (entry 378).
- **Other players' P/T not shown.** Done (entry 378).

## List 7, 3 December (log entry 379)
The same friend sent a second list the same day.
- **A bigger grace area for dropping a card on a pile** in the Shared view. Done (entry 379): 9 cells. List 8 asked for 7.
- **The command zones one dot further from the playmat,** with the other piles lined up under the nearest one. Done (entry 379).
- **"GY" should say Graveyard.** Done (entry 379).
- **Populate and other keywords with no definition.** About 155 added (entry 379); List 8 asked for all of them.
- **Commander damage that also changes life,** a switch in Settings, without gaining life by taking damage away at 0. Done (entry 379).
- **A mana counter.** Done (entry 379): a floating, folding mana pool.
- **In 1v1 the zones on each player's right.** Done (entry 379).
- **Holding a player's life still didn't change it.** Changed (entry 379), but never reproduced.
- **Playing a card face down from the hand,** with no name in the history, P/T that can be changed, and Alt showing the real card only to its owner. Done (entry 379).
- **Flipping a card in the hand** and playing it face down. Done (entry 379).
- **Playing a card as a morph.** Done as "Play face down" (entry 379), since a face-down card is always a 2/2.

## List 8, 3 December (log entry 380)
The same friend sent a third list the same day.
- **Keyword definitions: Transmute, Web-slinging and many more,** and a better one for Commander ninjutsu, general with no costs. Done (entry 380): every keyword on two or more cards has a note, and the details window shows them too. A name used by a single card only says its text is on the card.
- **Planeswalkers show their loyalty** the way creatures show power and toughness. Done (entry 380): a planeswalker enters with its loyalty counters, shown in a box in the corner.
- **Moving the mana pool was laggy.** Fixed (entry 380).
- **The grace area for dropping on a pile, from 9 down to 7.** Done (entry 380).
- **The mana pool in the bottom left corner,** not getting wider as the numbers grow, a hold on a color to type its number, and the symbols centred. Done (entry 380).
- **F did not flip a card in the hand.** Fixed (entry 380).
- **A face-down card showed no 2/2,** and changing it only changed the front. Fixed (entry 380).
- **On cards across from me, the sickness mark and P/T were in the wrong corners,** and 6 and 9 need a line. Done (entry 380): they stay in their corners and face you, and 6 and 9 are underlined.
- **The control bar left its column too easily** and was hard to put back. Changed (entry 380): it must be pulled further before it leaves, and its column takes it back from further away.
- **A right click on a commander damage pill opened the counters menu.** Fixed (entry 380).
- **A number of tokens in Create token.** Done (entry 380).
- **Tapping a pile of lands fast, some bounced back.** Changed (entry 380); not reproduced live.
- **Adding commander damage fast made the pill jump back.** Changed (entry 380); not reproduced live.
- **The counters in the Players card too close to the life.** Done (entry 380).
- **The Players card should name only the commanders, without tax,** one line each. Done (entry 380).
- **Hovering the card in the details window was laggy.** Fixed (entry 380).
- **V to view a card's details, or the graveyard or exile.** Done (entry 380).
- **Turning the table by 180° instead of 90°,** in Settings. Done (entry 380).
- **In the Shared view the player in seat 3 sat beside me, not across.** Fixed (entry 380): each seat has its own corner, so an empty seat leaves its corner empty.
- **The mulligan numbers stayed for half a second after Keep hand.** Fixed (entry 380).

## List 9, 4 December (log entry 388)
Friends played live tables with three players and sent thirty points. I gave them to the AI as they were written. Each line says Open until it is done. The AI shortened each point to one line and the originals were lost, so their words are in the next part, with the status checked against them (2026-12-05).
- **Other players' seats showed the wrong card art in the lobby.** Done (entry 386), before this list reached the AI.
- **Collapse the right dock column entirely,** leaving a smaller version of the players' names and life and of the control bar. Done (entry 409): a tab on its left edge folds it to names and life, and the control bar's icons with your life; the history and the stack hide until it opens.
- **Change Space, the key held to move the camera in the Shared view,** with Ctrl or Space as the default (hold the key and drag with the left button). Done (checked 2026-12-09, log entry 490). Decided (entry 399): Ctrl and a drag by default, and Space still works, since Ctrl and a click is a right-click on a Mac. Done (entry 405): a choice in Settings > Keybinds (Ctrl or Space, Ctrl, Space). Changed (entry 458, my own call, 2026-12-07): Space now holds the big picture of a card, so the default here is Ctrl only; Space can still be chosen in Settings.
- **Empty keybinds for the Fit and Mine zooms** of the Shared view. Done (entry 404): under Table in Settings > Keybinds, with no key at first.
- **Alt showed my commander's Trample note on opponents' cards** that have other keywords. Fixed (entry 397): the page took their card for mine, since every player's cards are numbered from c1.
- **"Amount" in the Modify menu is unclear;** maybe "Number of counters". Kept as "Amount" (entry 399): the same box also sets how far the power and toughness buttons move.
- **A card another player dragged to my graveyard got stuck under the graveyard,** and neither of us could drag it out; I freed it by dragging other cards. Fixed (entry 390): another player's card can no longer be dropped on a pile column; the outline turns red and the card goes back. Moving it into any of its owner's zones without asking is decided (entry 392) and comes after the Batch A bugs.
- **Commander zones should all be the same size;** some are a dot wider because the commander started there. Fixed (entry 401): yours had a gold frame round the card, 0.4rem wider than everyone else's; at the live table it is a ring outside a card-sized box now.
- **Create Notepad,** like Create token or emblem: a note on the battlefield with any text, for everyone to see. Done (entry 411): "Create note..." in the battlefield's right-click menu, up to 200 characters; its own menu edits, taps or deletes it.
- **With Alt switched on, E and Q turned the enlarged picture** instead of tapping my cards. Fixed (entry 396): they turn the picture only while Alt is held down.
- **My menu closed when another player used theirs,** for example to add counters. Fixed (entry 393): a new history line from them scrolled the open Game history, and any scroll closed menus.
- **My Alt picture went away when another player played a card** from their hand. Fixed (entry 393): the same scroll.
- **Modify from a right click acted on one card,** not on all the picked cards. Fixed (entry 398): it changes every picked card.
- **A ring counter.** Done (entries 423 and 429): the live table has it too.
- **A player at 0 life is dead and gets no turns,** and for other ways to lose, any player can mark a player dead from the life pill's right-click menu or the Players section. Done (entries 424 and 429). Decided (entry 389): no automatic death at 0, since some cards keep a player alive there; "Mark as dead" on the life pill skips their turns and can be undone.
- **Add and remove player counters from the Players section.** Done (entries 425 and 429): Counters... in the right-click menu of a Players row or life pill.
- **Copy several picked cards.** Decided (entry 389): a copy is a token copy, as in the game. Done (entry 403): Create copy on one of several picked cards copies all of them.
- **G gathers the picked cards in one spot,** not necessarily as a pile. Done (entry 407): G puts them side by side in a row, from the picked card under the pointer or the first one; a key in Settings > Keybinds. Fixed (entry 412): in the Shared view it did nothing (it changed the stored cells, not the places on the shared table), and it now says "Pick 2 or more cards on the battlefield first." when it cannot act.
- **Ctrl+C and Ctrl+V copy and paste the picked cards.** Done (entry 403): as token copies, which come out picked.
- **Moving picked cards to the graveyard, exile or library should move them all,** as it does for the hand. Fixed (entry 398): picked cards of the battlefield could not be dropped on a pile at all; now all of them go.
- **Only commanders may go in the command zone;** a land could be put there. Decided (entry 389): only the cards the deck names as commanders, so partners and a Background fit, with a short reason when a card is refused. Done (entry 402): any other card goes back with "Not a commander" on it.
- **Pick several of other players' cards.** Built (log entry 430).
- **Only one card in each command zone slot.** Done (entry 402): with only commanders allowed in, each has a slot of its own.
- **Pick several cards with a rectangle or Ctrl+click,** then drag them or use "Move to" from a right click. Done (entry 417).
- **A card dragged from my command zone, exile, library, graveyard or hand onto another player's board snapped back to mine;** it should go to theirs. Fixed (entry 395): the card's place on the table was set before it was in play, and cleared at once.
- **A sideboard pile next to the graveyard** with the player's sideboard cards. Done (entry 410), as Kevin decided on 2026-12-05: a Sideboard button with its count beside your graveyard on the table, in the Shared view only. Settings still opens the sideboard in every view.
- **When the third player left, the table became a 1v1 as it should, but the leaver's zones stayed on the table** in the Shared view. Fixed (entry 391).
- **A player who left could not rejoin by the link ("Can't join this table"),** though I could leave and rejoin. Not reproduced (entry 389): leaving mid-match and opening the link brought the player back in a three-browser check. It may have been the same held seat as the next point.
- **Back in the lobby after a three-player game, the seat shown as Empty Seat could not be joined** ("Can't join this table"). Fixed (entry 389): the host's page left before the leaver's seat was freed.
- **Choose Target from a right click:** an arrow follows the cursor, life pills glow and cards can be targets too; also Block Target, arrows in the player's color, and a way to clear your arrows (or the next turn clears them). Done (entries 428, 439 and 440); not built: arrows from another player's card.
- **Poke a player** who is not paying attention, with the `negative.wav` sound, probably from a right click on their name in the Players dock. Done (entry 427): Poke in the right-click menu of a player's life pill and Players row. Decided (entry 389): `negative.wav` was free, so it is used like the other sounds.
- **Reorganize the Create token and emblem window;** its layout and wording are confusing. Done (entry 408): Close alone beside the title, the search with How many and Random art on one row, a hint that a click makes one, small Art buttons lined up, and emblems without the repeated "Emblem".

## List 9, their words (pasted again 2026-12-05, log entry 413)
My friends' thirty-one points exactly as they sent them, each followed by what is built, checked against these words. The one-line summaries in List 9 above lost details, and two points were built wrong from them (the sideboard and the target arrows), so from now on a point is built from these words.
- "Wrong card arts in lobby." **Done** (entry 386).
- "Be able to collapse the right dock column entirely, shows a simplified version of player health, and control bar; player names and health would be smaller and such." **Done** (entries 409 and 416): it folds to a thin 64-pixel strip (my choice over hiding it all), each player a small row with the name above a smaller life total, and the controls one column in the order of a turn. Not checked in the Shared view's floating control bar, which is not part of the column. Kevin, 2026-12-06: "collapsed right dock is fine".
- "Be able to change 'space' as a keybind to move the camera in shared view (players would hold a button and left click to drag around the screen still). Lets have it be ctrl OR space as default." **Done** (entries 399, 405, 422). Kevin's decision, 2026-12-05: "have keybinds show [Ctrl] or [Space] and if a user didnt want one of them to exist then they could just press escape while editing one of them to remove it. escape is to remove that key in keybinds." Settings > Keybinds now has two key slots, [Ctrl] [Space], that take any key, and Escape empties a key on every row.
- "Add empty keybinds for "fit" and "mine" zooms for shared view." **Done** (entry 404).
- "My creature has trample so i do see the trample tooltip when i hold alt, but my opponents have different keywords and it only shows trample's tooltip which I believe is from my own commander's." **Done** (entry 397).
- "Modify menu: "Amount" should be a bit more clear; "Number of counters" maybe." **Kept as "Amount"**, my decision (entry 399).
- "Bug: another player dragged my card to my graveyard but it didn't work, instead it was stuck beneath the graveyard area and i had to drag it out using other cards; they weren't able to drag the card out either." **Done** (entry 426; live since rules batch 4, entry 429; Kevin, 2026-12-06: "entry 426 pass"): a card of another player let go over one of THEIR piles (graveyard, exile, library) is sent to their inbox, and their page moves it at once with a history line and Undo. Not built: dropping it into their hand, or onto your own piles.
- "Commander zones should always be the same size, some are 1 dot wider because the commander started there." **Done** (entry 401), checked with three players in entry 421: every command slot on the table is the same size, full or empty.
- "Allow players to "Create Notepad" like how they can create a token or emblem; players can type it in whatever they want, it is on the battlefield for all to see." **Done** (entries 411 and 419). A note faces the one who made it, as I decided; the others read it turned, like that player's cards. Since entry 419 it is written big in the middle of the screen, on the note itself, as a card, half or quarter high, with five sizes of words; long words in a small note are still cut off on the table.
- "When toggle alt is on, pressing e or q to tap my cards don't work as it rotates the enlarged image instead." **Done** (entry 396).
- "My own menu goes away when another user uses their menu to add counters for example." **Done** (entry 393).
- "My enlarged image from alt goes away when another player moves a card from their hand to the table." **Done** (entry 393).
- "Right clicking a card then using modify doesn't work on multiple cards." **Done** (entry 398).
- "Add ring counter." **Built, live since rules batch 4** (entries 423 and 429): the Ring, rad, ticket, speed and the three marks on the live table.
- "If a player's life is 0, they are considered dead and turns should not go to them. For other ways of losing, other players and yourself may mark yourself as dead by rightclicking your health pill or in the player's section." **Built, live since rules batch 4** (entries 424 and 429): Mark as dead / Not dead in the right-click menu of a player's life pill and Players row (your own row too); turns skip a dead player; the pill is dimmed with the life struck through and the row says Dead. My decision (entry 389): 0 life does not kill on its own.
- "Player's section should also allow player counters to be added or removed too." **Built, live since rules batch 4** (entries 425 and 429): Counters... in the right-click menu of your own Players row and of another player's (pill or row); another player's changes reach your page. Kevin, 2026-12-05, asked whether other players may change your counters: "Other people can change my counters yes" (a rules change).
- "Be able to highlight multiple cards and copy." **Done** (entry 403).
- "Highlighting multiple cards and pressing G groups them all together, not as a "pile" necessarily but in the same spot." **Done** (entry 415): every picked card goes exactly on top of the first one, as I chose ("all the cards should be on top of each other"). Entries 407 to 414 put them in a row, and it did nothing in the Shared view until entry 412.
- "Clicking or highlightning multiple cards, ctrl + c and ctrl + v to copy and paste those selected cards." **Done** (entry 403), checked in the Shared view in entry 418; since then the copies go where the pointer is, as I asked.
- "Moving multiple highlighted cards into graveyard, exile, or library should also bring  them all into that zone similar to hand." **Done** (entry 398), checked at a live table for the graveyard, the exile and the library in entry 421.
- "Only commander cards can go into the command zone; lands are able to go in there for example which they shouldn't." **Done** (entry 402).
- "Be able to select multiple cards of other players." **Built, log entry 430.** Parts: picking several (Ctrl-click, the rectangle), and acting on them: tapping (E or Q) and, from Kevin's answer, moving (a drag moves them all; a drop on their pile sends them all). Checked between two browsers. Was: Kevin, 2026-12-05, asked whether picked cards of another player can only be tapped or also moved: "Moving okay too." Before entry 430, picking was per card number, and every player's cards are numbered from c1, so the picked set had to carry the owner first. Kevin, 2026-12-06, on the open part (only the card under the pointer followed a group drag): "The only open part i want to be worked on is #3." **Done** (entry 439): the other picked cards follow the pointer too.
- "Only 1 card per command zone." **Done** (entry 402).
- "Be able to highlight multiple cards or holding ctrl to selecting multiple specific cards and drag them out or right click to "move to"." **Done** (entry 417): a rectangle picks them, and Ctrl and a click (Command on a Mac) picks or unpicks one card at a time, on the battlefield or in the hand; they drag out together, and a right-click on one lists where they can all go (the battlefield's Move to, the hand's Discard, Exile and library lines). Checked on the solo page only; the table page has the same code. Kevin, 2026-12-06: "ctrl click works well in shared".
- "When you move a card from a zone- command/exile/library/graveyard/hand and drag it to a place outside your own playmat, it snaps back to your own when I want it to go to another person's board, fix so it allows that." **Done** (entry 395).
- "Add sideboard pill beside graveyard that houses all the player's sideboard cards." **Done** in the Shared view (entry 410), as I decided; Settings still opens it in every view.
- "In shared view, when the third player leaves the table becomes a 1v1 which is right, but the zones of the player who left is still lingering on the table." **Done** (entry 391).
- "A player left the table and tried to rejoin using the link but they were refused, "Can't join this table"; I was able to leave and rejoin but my opponent couldn't rejoin." **Not reproduced** (entry 389).
- "Im in lobby after a 3 player game, lobby now has 2/3 seats and one says Empty Seat, but no one can join it and get a "Can't join this table" error." **Done** (entry 389).
- "Players can right click a card and "Choose Target", an arrow would come out of it and follow your cursor. The health pills on the table would glow but cards can also be targets too. "Block Target" would exist too and arrow color would correspond to their player color, option to clear your arrows when they're out or next turn clears them." **Done** (entry 428; live since rules batch 4, entry 429; Kevin, 2026-12-06: "entry 428 pass"; restyled as thick moving ribbons at Kevin's own request, entry 440): Choose Target and Block Target in a live table's battlefield card menu; the arrow follows the pointer, the life pills and Players rows glow, a card or a player ends it; the arrow is its maker's colour, Block is dashed; Clear my arrows (your Players row, the battlefield menu, a right click on your arrow, which also offers Remove) and the next turn clear them. Not built: arrows from another player's card. It has nothing to do with the stack window's arrows. Kevin, 2026-12-05: "Okay with target arrows" (go ahead and build them). Kevin, 2026-12-06, after using it: "Need a fix on target arrows; should point to the center of target card; clear arrows show also appear on the card that has arrows coming from it which clears all arrows it has going elsewhere. moving a card with an arrow should have whatever relevant end or start of the arrow to move with it." **Done** (entry 439): an arrow at a card ends at the middle of the card; "Clear arrows" in the right-click menu of the card the arrows come from takes away every arrow from that card; while a card is dragged, the end of an arrow on it follows the card under the pointer (on the other players' screens it already did, as the carried card moves there). Checked between two browsers.
- "Button to "poke" a player in case they aren't paying attention, use negative.wav sound file." **Done** (entry 427; live since rules batch 4, entry 429; Kevin, 2026-12-06: "poke button is fine", so the button stays in the right-click menu): Poke in the same right-click menu; the poked player hears negative.wav (at the same level as the other sounds) and reads "Alice poked you." Where the button goes is not decided (the right click on a name was the AI's guess). Kevin, 2026-12-05, on putting it in the same right-click menu as Mark as dead: "Poke should be the same yes."
