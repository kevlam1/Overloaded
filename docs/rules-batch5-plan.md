# Rules batch 5 (planned 2026-12-08, log entry 469; from the plan of log entry 463)

One paste for five features Kevin asked for on 2026-12-08: until end of turn, quick chat, priority, combat lanes, and sleeves and playmats. Until the paste, each page tries its write, and a refusal is quiet (as with batch 4): the feature works on your own page and nobody else sees it. Tests run against the local emulator only (`backend/test-rules-batch5.mjs`), then one mutation run, then Kevin pastes `backend/database.rules.json` into the Firebase console and `npm run test:live` confirms.

## 1. The new stored shapes

| Path | Who writes | Shape | Limits |
|---|---|---|---|
| `public/{uid}/battlefield/{i}/eo` | the card's owner (as every battlefield field) | `{ n, p?, t?, k?, x? }` | `n`: the table turn it was made in, 1 to the turn limit. `p`, `t`: whole numbers, not 0, the same range as `mp`/`mt`. `k`: up to 6 keywords, in slots `k0` to `k5`, each a keyword name (`^[a-z0-9][a-z0-9'-]{1,23}$`). (Corrected 2026-12-08: this line said keys each 1, which is not what the rules file checks.) `x`: a note, 1 to 40 characters. At least one of `p`, `t`, `k`, `x`. Nothing else. |
| `fx/{owner}/{from}/{card}` | another player, onto my card (`from` is the writer); I delete it once applied | `{ eo: {...}, m }` | `eo` as above, or only `{ n }`, which ends the card's effect (changed 2026-12-08 before the paste, log entry 471, so another player can end an effect too); `m`: the match number now. Only while playing, in the 8 hours, not idle. Read by the owner only, like the inbox. A new branch, not the inbox: an inbox entry is keyed by card too, and an effect sent to the same card as a move would overwrite the move. |
| `public/{uid}/atk` | the player | `{ n, a: { cN: target } }` | `n`: the table turn. `a`: up to 250 attackers, keys `c1`…, each target `uid` or `uid:cN` (the arrow target pattern). |
| `public/{uid}/say` | the player | `{ i, at }` | `i`: a preset id, `^[a-z0-9-]{1,24}$` (the page shows only its own presets; an unknown id shows nothing). `at`: the server's time when written (`now`), so a bubble is shown once and a late reader skips an old one. |
| `public/{uid}/pr` | the player | `{ s, r }` | `s`: a stack item id (as the stack stores it). `r`: `'p'` (pass) or `'h'` (hold, I'm responding). |
| `look/{uid}` | the player | `{ sl?, mat? }` | Pictures as data URLs, `data:image/webp;base64,` or `data:image/jpeg;base64,` and base64 only. `sl` (sleeve) at most 60,000 characters (about 44 KB of picture), writable only while the table is in the lobby, so sleeves can't change in a match. `mat` (playmat) at most 280,000 characters (about 205 KB), any time. Read by the table's members. Deleted with the table. |

## 2. Cost (Firebase free plan: 10 GB of downloads a month)
- The pictures are the only large thing. Four players with a sleeve and a playmat are about 1 MB, read once by each player when they open the table: about 4 MB a four-player table, so about 2,500 such tables a month before the limit. Everything else is a few bytes a move.
- A playmat changed in Settings is read again by everyone, about 200 KB a player.

## 3. Tests (local emulator)
For each shape: the owner can write a good one; a bad one is refused (each limit, a missing field, an extra field); another player can't write it (except `fx`, which only another player can write, and only the owner can read and delete); nothing after the match ends, after 8 hours, or when idle; `look/{uid}/sl` is refused while playing, `mat` is not. Then the mutation run: every new rule, broken one at a time, must make at least one test fail.

## 4. Order of work
1. This plan, then the rules and their emulator tests, the mutation run; commit.
2. Kevin pastes; `npm run test:live` shows the published rules match.
3. The features, one at a time, each with its unit tests, a browser check, a screenshot, a two-browser live check, a log entry, and a commit: until end of turn (B1), quick chat (B2), priority (B3), combat lanes (B4), sleeves and playmats (B5).

## 5. Decisions for Kevin
- Effects on another player's card go through their page (`fx`), as moves do through the inbox. That player's page applies them while it is open; if it is closed, they wait.
- The picture limits (sleeve about 44 KB, playmat about 205 KB) are what the page aims for after shrinking a picture; a bigger one is refused by the rules.
