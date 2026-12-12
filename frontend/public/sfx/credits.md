# Sound effects: where each file came from

One line per file: its name, where it came from (a link or "made by me"), and its licence.

| File | Source | Licence |
|---|---|---|
| `draw.mp3` | Not recorded. Kevin said on 2026-11-06 these are public sounds (it was named `CardDrawSFX.mp3`). | Not checked |
| `shuffle.mp3` | Not recorded. Kevin said on 2026-11-06 these are public sounds (it was named `DeckShuffleSFX.mp3`). | Not checked |
| `tap.wav` | Not recorded. Kevin added it on 2026-12-02 in place of `tap.mp3` (kept on his computer as `tap archived.mp3`, not in the repo). | Not checked |
| `ding.wav` | Not recorded. Kevin added it on 2026-12-02 as `notification ding.wav` (renamed so the address has no space); the player who goes first hears it. | Not checked |
| `playerjoin.mp3` | Not recorded. Kevin added it on 2026-11-06 as `yourturn.mp3` and said these are public sounds; renamed on 2026-12-09 (Kevin) for the lobby's join sound. | Not checked |
| `yourturn1.mp3`, `yourturn2.mp3`, `yourturn3.mp3` | Not recorded. Kevin added them on 2026-12-09 for the start of your turn (one at random, or one chosen in Settings). | Not checked |
| `victory1.mp3`, `victory2.mp3` | Not recorded. Kevin added them on 2026-12-09 for the end of a game with a winner (one at random). | Not checked |
| `commander-play-impact-bass-boom.mp3` | Not recorded. Kevin added it on 2026-11-26 for the commander effect. | Not checked |
| `commander-play-piano-hit.mp3` | Not recorded. Kevin added it on 2026-11-26 for the commander effect. | Not checked |
| `commander-play-smash.mp3` | Not recorded. Kevin added it on 2026-11-26 for the commander effect. | Not checked |
| `negative.wav` | Not recorded. Kevin added it on 2026-12-05 for Poke (List 9: "use negative.wav sound file"). | Not checked |
| `tick.wav` | Made for this site on 2026-12-02 (synthesized: two sine tones with a fast decay), so it has no outside source or licence. | Not needed |
| `tut-*.wav` (lift, cast, resolve, fizzle, hit, die, heal, attack, block, land) | Made for this site on 2026-12-12 by `scripts/make-tutorial-sfx.mjs` (synthesized from sine tones and seeded noise; running it again writes the same bytes), so no outside source or licence. | Not needed |

`shuffle.mp3` was replaced by Kevin with a different recording on 2026-11-06 (same name). `draw.mp3` and `tap.mp3` were replaced the same way later that day (`tap.mp3` at 17:42, which is why the sound gains were recomputed: see `SOUND_GAIN` in `shared/sound-settings.mjs`).

The source and licence of these files have not been verified. If either is ever found to be restricted, delete the file and its line in `shared/sound-settings.mjs` (`SOUND_FILES`).
