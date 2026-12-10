# Mana icons

The files in this folder are copied, unchanged, from the `svg` folder of the Mana project by Andrew Gioia: https://github.com/andrewgioia/mana (copied 2026-11-14 from the `master` branch, package version 1.18.0).

What its README says about the licence (read 2026-11-14, from `README.md` of that repository; the repository has no separate licence file and GitHub shows no licence for it):
- All mana, tap and card type symbol images are copyright Wizards of the Coast.
- The Mana font is licensed under the SIL OFL 1.1.
- Mana's CSS, LESS and Sass files are licensed under the MIT License.
- Attribution is greatly appreciated but not required.

So the pictures themselves are Wizards of the Coast's, not Andrew Gioia's to license. Overloaded is unofficial Fan Content (see `docs/fan-content.md`); whether Wizards' Fan Content Policy covers these symbols has only been read through a summary and is not settled. If Wizards objects, take the files out and draw plain symbols instead.

Files are used through `shared/mana-icons.mjs` (a list of the names copied) and `frontend/src/mana-icon.js` (draws one, coloured by the text colour). Copy a new icon here and add its name to that list; do not add the whole project.

Used so far: `tap.svg` (the tap symbol shown on tapped cards), the symbols of the rules text in the details window (`tap`, `untap`, `e`, `chaos`, `planeswalker`, `acorn`, `ticket`), and the icons of the counters a card can be given (`counter-*`, and `ability-*` for the keyword counters: flying, trample, first strike and so on). 44 files copied on 2026-11-15 from the `master` branch, one by one, each checked to be an svg.

57 more `ability-*` files were copied on 2026-11-25 from the `master` branch, one by one, each checked to be an svg with no script: the keyword icons of the Alt picture's notes (`shared/keyword-glossary.mjs`) and `ability-summoning-sickness`.

16 more were copied on 2026-11-29 from the `master` branch (`svg/NAME.svg`), each checked to be an svg with no script and no outside link: `counter-plus` and `counter-minus` (the +1/+1 and -1/-1 counters), `flashback` (saved as `ability-flashback.svg`, so the notes find it like the other keywords) and `ability-adapt`, `ability-afflict`, `ability-ascend`, `ability-boast`, `ability-channel`, `ability-cleave`, `ability-exploit`, `ability-hideaway`, `ability-improvise`, `ability-learn`, `ability-meld`, `ability-specialize`, `ability-transform`. Mana has no icon for Scry, Partner, Equip, Cycling and the other keywords without one; those show a letter badge drawn by the page.

1 more was copied on 2026-12-09 from the `master` branch (`svg/NAME.svg`), checked to be an svg with no script and no outside link: `ability-ring-bearer` (the Ring-bearer badge on a card). The Ring player counter uses `ability-the-ring-tempts-you`, energy `e`, tickets `ticket` and the dungeon `ability-dungeon`, which were already here.
