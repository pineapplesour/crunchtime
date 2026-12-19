# Accuracy on real syllabi

`real/` holds hand-made answer keys for 12 real, publicly posted syllabi from 12 universities (US, Canada, Australia, UK).
The keys were written by reading each syllabus, before the parser was ever run on it, and committed in that state
(see the git history of this folder). The syllabi themselves are not in this repository (copyright); each key has its URL.

Split, fixed before the first run:
- dev (allowed to look at while improving the parser): 01, 03, 09, 12
- test (only scored, never used for tuning): 02, 04, 05, 06, 07, 08, 10, 11

Run: put the text of each syllabus at `<dir>/NN-slug.txt` (PDF text via pdfplumber layout mode; HTML with tags removed and table cells joined by " | "), then
`node eval/run.mjs <dir> [dev|test|all]`.

## History (kept honest)
- 2026-12-20, parser v2: dev 31/31 found. First blind run on the test split: **22/38 = 58%** found, right kind 50%, right weight 3/22
  (`results-test1-blind.txt`). The parser had been tuned to the dev syllabi and did not generalise.
- After that run the test split was opened for tuning, so it is no longer a held-out set. A second, fresh set of 12 syllabi
  (`real2/`, answer keys frozen before any run) is the held-out set used for the accuracy reported in the main README.
- 2026-12-20, parser v3, **held-out set (real2, 12 new syllabi, keys frozen in commit 4ef59f1 before this run): 52/88 = 59% of dated deadlines found**, right kind 63%, right weight 14/27, precision 68% (`results-holdout-v3.txt`). Rules tuned on one set of syllabi do not carry over well to new ones; this is the number to trust.
- 2026-12-20, parser r05 (fixes came from reviewer-typed inputs, never from real2 per-file output): held-out 53/88 = 60% found; 66/88 = 75% found or listed under "other lines with a date" (new metric: a miss whose date appears in that list); right weight 19/28; precision 69% (`results-holdout-r05.txt`).
- 2026-12-20, parser r06: held-out 57/88 = 65% found; 71/88 = 81% found or listed; right weight 23/32; precision 57/90 = 63% (down from 69%: more weekly rows) (`results-holdout-r06.txt`).
