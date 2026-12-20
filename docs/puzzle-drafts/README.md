# puzzle-drafts

Draft puzzles for Overloaded's `/puzzles` page, written 2026-12-19 outside the repo so they could be made while another session worked in `../Overloaded`. Nothing here is part of the repo, and nothing in the repo was changed to make them.

- `handoff.md`: start here. What the drafts are, how to add them, the proposed 6-star tier, a bug in the best blocks with a tested fix, two gaps in `certify`, and the limits found.
- `features-puzzles-update.md`: the text for `docs/features-puzzles.md` once they are added.
- `drafts/`: the puzzles, in the project's own format (`shared/puzzles/format.mjs`).
- `tools/`: the checker (`certify.mjs`), the card and rule-quote lister (`reference.mjs`), the verified quotes (`rules-quotes.txt`), and the bug repro.
- `last-run.txt`: the output of the last full `node tools/certify.mjs`.

Moved into the repo on 2026-12-20 (log entry 604), as `docs/puzzle-drafts/`; the plan for adding them is "Step 8" in `docs/puzzles-plan.md`. The tools now load the repo's own `shared/` (they read `../../Overloaded/shared/` before), so run them from anywhere: `node docs/puzzle-drafts/tools/certify.mjs` (every draft), or see the top of `tools/certify.mjs` for the other modes. They only read the project. Where `handoff.md` says "from this folder" or `../Overloaded`, read this folder in the repo.
