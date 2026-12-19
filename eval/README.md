# Accuracy on real syllabi

`real/` holds hand-made answer keys for 12 real, publicly posted syllabi from 12 universities (US, Canada, Australia, UK).
The keys were written by reading each syllabus, before the parser was ever run on it, and committed in that state
(see the git history of this folder). The syllabi themselves are not in this repository (copyright); each key has its URL.

Split, fixed before the first run:
- dev (allowed to look at while improving the parser): 01, 03, 09, 12
- test (only scored, never used for tuning): 02, 04, 05, 06, 07, 08, 10, 11

Run: put the text of each syllabus at `<dir>/NN-slug.txt` (PDF text via pdfplumber layout mode; HTML with tags removed and table cells joined by " | "), then
`node eval/run.mjs <dir> [dev|test|all]`.
