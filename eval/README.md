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
