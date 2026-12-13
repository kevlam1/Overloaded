# Overloaded

A free browser tabletop for playing Magic: The Gathering with friends. No installs, no accounts, nothing to buy. Artifact 5 of TCSS 490 (Generative AI and Software Development), "The Moonshot".

**Live site:** https://overloaded-spell.vercel.app

**Demo video (1:39):** [`demo/overloaded-demo.mp4`](demo/overloaded-demo.mp4). GitHub's file page only offers it as a download ("View raw"). It was recorded from the real site by [`demo/make-video.mjs`](demo/make-video.mjs).

**Build log:** [`log.md`](log.md), also at https://overloaded-spell.vercel.app/logs

## What it does

- **Bring your own deck.** Paste a decklist exported from Moxfield, Archidekt or ManaBox and every card is matched, or pick one of 206 Commander precons. Decks stay in your browser.
- **Private tables for up to four.** The host makes a table and shares its code or link. Players pick a name and a deck, ready up, and the host starts. Commander or Standard, with a choice of mulligan rules.
- **Play like paper.** An opening hand with mulligans, then draw, play, tap, attack, move cards between zones, and use counters, tokens, dice and target arrows, with a turn tracker and a game history. The site doesn't enforce the rules: players run the game themselves, as at a real table.
- **Live and private.** Every move shows up for everyone at once, and hands and libraries can only be read by their owner. The database rules enforce this, not the page.
- **Three views of the table:** Shared (everyone's board on one table), Sidebar and Grid.
- **A tutorial for new players:** 55 short lessons at `/tutorial`, with a guide that shows what to click.
- **A solo table** at `/solo` for trying out a deck alone.

## How it's built

- Plain JavaScript pages built with [Vite](https://vite.dev), with a few React islands, Tailwind, anime.js and three.js (for the dice only). Hosted on Vercel.
- Live play runs on the Firebase Realtime Database with anonymous sign-in. There is no server of our own: the database's security rules (`backend/database.rules.json`) decide who may read and write what.
- Card data comes from [Scryfall](https://scryfall.com). A trimmed card list is built from Scryfall's bulk data during the Vercel build and reused for up to a week. Card images load straight from Scryfall.
- Game logic (zones, moves, mulligans, turns, what each player may see) lives in plain modules in `shared/` with Node tests.
- Built with Claude Code. `log.md` records what I planned, asked for, decided and dropped.

## Run it locally

1. Copy `.env.example` to `.env` and fill in the five Firebase settings (the project's web app config; the real values never go in the repo).
2. `npm install`, then `npm run dev` (http://localhost:5173).
3. `npm run build` makes the site in `dist/`. It fails, naming the missing setting, if one is not set.

## Tests

- `npm test`: the unit suites, the lobby page in headless Chrome, and the database rules.
- `npm run test:quick`: the unit suites only.
- `npm run test:live`: the above plus checks against the real Firebase project. They create and delete throwaway tables and accounts.
- The database rules alone: `npm install` then `npm test` inside `backend/` (needs Java and Node 24.12 or newer).
- The page checks are `node scripts/check-*.mjs`. They drive headless Chrome.

## Layout

- `frontend/`: the pages (`pages/lobby`, `pages/deck`, `pages/solo`, `pages/table`, `pages/tutorial`), their shared browser code in `src/`, and static files in `public/`.
- `shared/`: game logic, card and deck parsing, and the tutorial's lessons. No browser or network code, so Node can test it.
- `backend/`: the Firebase database rules and their tests (no server).
- `scripts/`: the card-list build, tests and tools, as plain Node scripts.
- `demo/`: the demo video and the script that records it.
- `docs/`: feature notes, plans and the to-do list.

## Credits

- Card data and images: [Scryfall](https://scryfall.com).
- Demo video music: a calm piano track released as open source (`demo/calm-piano-background.mp3`).

## Fan content notice

Overloaded is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.

This is a free student project. The wording above is the policy's own disclaimer as read on 2026-10-26 through a summarizing tool. It still has to be checked against the policy page itself.
