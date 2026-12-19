# Crunchtime

**See your crunch weeks before they happen.**

Every class hands you a syllabus, and every syllabus is fine on its own. The trouble is that nobody adds them up: three midterms and a paper land in the same week, and you only find out when you're in it.

Crunchtime reads your syllabi, finds the graded deadlines, and adds them up across all your classes. It shows which weeks will pile up if you start each task when most people do, then works out the **latest day you can start each task so every deadline fits inside the hours you actually have**, with 15% of those hours left free for a bad day.

Live app: https://crunchtime-plan.pages.dev (works offline after the first visit; nothing is uploaded)

Built solo for [Cosmo Hacks 2026](https://cosmohacks.devpost.com/) (College+ division, theme: Tech for Student & Community Life), December 2026 - January 2027.

## What works

| Step | What happens |
|---|---|
| 1. Add syllabi | Drop PDFs, paste text, or drop a Canvas/Blackboard/Moodle calendar export (.ics). PDFs are read in the browser with pdf.js; table rows are rebuilt from text positions so a "Week / Date / Topic / Due" table stays one line per row. |
| 2. Check | Every deadline is listed with the source line it came from, dates and percentages highlighted. Anything uncertain (a date range, a "Week 12" date, a date taken from the line above, a weekly task, a date far from the rest of the term) is marked "Check". If the grading section lists something (say "Labs 10%") that has no date anywhere, it says so instead of silently dropping it. Dates like 3/4 can be switched between month/day and day/month. Edit date, type, weight, or hours; delete or add rows. |
| 3. Plan | A weekly chart of all your work. Red is the part of a week that goes over your free hours. Drag the dashed line to set your hours. Switch to "Your Crunchtime plan" to see the same work with no week over the line. |
| Pile-ups | When 3 or more deadlines worth 10%+ each fall within 3 days across your classes, it shows them together and drafts a polite email to one instructor, weeks ahead, asking whether the exam or deadline can move. |
| When to start | One row per task with its start day. Tasks that must start earlier than usual say why ("Midterm 2 (CHEM 2410, 9 h) and Exam 2 (PSYC 1100, 10 h) use those days"). Tasks that cannot fit at your hours say how many hours are missing and how many hours a day would fit everything. |
| Export | "Add to my calendar" downloads an .ics file with a start event and a due event for each task. "Copy share link" puts the deadlines (not the syllabus text) into the link itself, so a study group can open the same plan. |

Try it without your own files: press **Try 4 sample syllabi** (made-up Chemistry, Psychology, Programming and History syllabi in four different formats).

## How it works

**Reading deadlines** (`site/parse.mjs`, no AI model, about 530 lines of rules)
- Dates: `Oct 14`, `October 14th, 2026`, `14 Oct`, `10/14`, `14/10/2026`, `2026-10-14`, `2027년 4월 22일`, `the 5th of February`, `9.21.26`, windows like `Oct 14-16` or `Sept 22 to 28`, and `Week 7 (Thursday)` / `7주차` relative to the first week of term. Day/month order is detected (13/02 can only be day-first). A date without a year gets the year of the term ("Fall 2025" or "2026/27, semester 2" in the header, or the year written most often). Each syllabus keeps its own week 1, so courses from different terms can be mixed. Deadlines before the plan start, and deadline sentences whose date can't be read, are listed by name instead of dropped.
- Text is split into table cells and sentences, so a prose syllabus ("The midterm will be held on Thursday, March 4th.") and a table row ("Assignment 1 | Sept 24 | Oct 9") both work. In a row with an assigned and a due date, the due date wins.
- "Homework is due every Friday" becomes one item per week (marked to check).
- Kind of work: final exam, exam, quiz, assignment, lab, project, paper, presentation. "Final research paper" is a paper, not the final exam.
- Not deadlines: "Last day to withdraw", "Spring break - no class", "A1 out 1/25" (the release date), "(ungraded)", "No homework because of midterm next week", a late-penalty rule.
- Weights: a percentage on the same line wins. Otherwise the grading section is used: each dated item is matched to the grading line it shares the most words with ("Short essay 2" -> "Two short essays ... 15% each"), and the weight is split equally unless the line says "each".
- Week 1 is found from lines like "Week 3 | Feb 9" or "Classes begin January 25"; you can change it.

**Planning** (`site/plan.mjs`)
- Hours per task start from my own default for its kind (exam 10 h, final 18 h, assignment 5 h, paper 12 h, project 20 h...) scaled by its share of the grade, between 0.4x and 2.5x. They are guesses, not measurements, so every number can be edited on the Check step.
- "Usual start": each task's hours are spread over the days just before it is due (exam 10 days, paper 14, assignment 6, quiz 3). This is an assumption about how students usually work, not data, and it is what creates crunch weeks.
- Crunchtime plan: walk backwards from the last deadline. Each day's free hours (minus a 15% buffer you can turn off) go to the open task that is due soonest. The result is the latest start for every task that still meets every deadline without going over your hours on any day. If something cannot fit, it is reported instead of hidden.
- "You'd need about X h on weekdays" is a binary search for the smallest daily hours with which nothing is left over.

**Privacy**: no server code, no analytics, no requests to other sites. The Content-Security-Policy in `site/_headers` blocks connections to anything but the app's own files. Your syllabi and plan stay in your browser's localStorage.

## How accurate is it?

I measured it on real syllabi, not just my own samples. Answer keys for 12 public syllabi from 12 universities (US, Canada, Australia, UK) were written by hand and committed **before** the parser was run on them ([eval/](eval/)).

- First blind run on 8 of them that I had not looked at: **22 of 38 deadlines found (58%)**. My v2 parser was overfitted to the 4 I had used while building it.
- I then used all 12 to fix the general problems it showed (week windows, table cells on separate lines, assigned-vs-due columns, "No homework this week" rows). On these 12 (now seen during development, so this is not a fair test): 66 of 69 dated deadlines found (96%), 94% with the right type, 72% with the right weight; 87% of what it finds are real deadlines.
- **Held-out test:** 12 more syllabi from 12 other universities, keys frozen in commit [`4ef59f1`](https://github.com/pineapplesour/crunchtime/commit/4ef59f1) before any run, scored once: **52 of 88 dated deadlines found (59%)**, 63% of those with the right type, 68% of what it finds are real deadlines. Rules tuned on one set of syllabi do not carry over well to new ones, and this is the number to trust. After later rounds of fixes (made from new syllabus snippets written to break the app, in `test/formats.test.mjs`, never from this set's per-file results), the same set gives **57 of 88 found automatically (65%)** and **71 of 88 (81%) either found or listed under "other lines with a date"**, one click from being added. Right weight among found: 23 of 32 (72%, was 52%). The cost: precision fell to 63%, mostly extra weekly rows, which are marked "Weekly: check the first and last". (`eval/results-holdout-r06.txt`) Because this set has now been scored more than once, treat 65% and 81% as a little optimistic; 59% is the only single-shot number.

So expect to fix rows on the Check step. The app is built around that: every row shows the line it came from, uncertain rows are marked, a grading line with no dated item ("Midterm II 20%") is flagged, and every other line that has a date but became no deadline is listed with a one-tap "Make it a deadline".

## Run it

```bash
python3 tools/serve.py 8080      # then open http://localhost:8080  (applies the same headers as production)
npm test                         # 49 unit tests (Node 20+), no dependencies
node eval/run.mjs <dir> all      # accuracy on real syllabi (see eval/README.md for getting the texts)
python e2e/smoke.py http://localhost:8080 shots/   # browser test on desktop and phone sizes (needs Playwright)
```

No build step. `site/` is the whole app.

## Files

- `site/parse.mjs` - syllabus text to deadlines
- `site/plan.mjs` - hours, the two plans, weekly totals, .ics export
- `site/pdftext.mjs` - PDF to text rows (pdf.js)
- `site/share.mjs` - share links (compressed into the URL fragment)
- `site/icsimport.mjs` - read a Canvas/Blackboard/Moodle calendar export
- `eval/` - answer keys for real syllabi and the scoring script
- `site/app.js`, `site/index.html`, `site/app.css` - the interface
- `test/` - unit tests and a made-up PDF syllabus with a table (`tools/make_fixture_pdf.py` makes it)

## Limits

- Rules, not understanding. Unusual wording can be missed or misread, which is why every row shows its source line and can be edited. On new syllabi about 1 in 3 found rows needs a fix or a delete; plan to look at every row.
- Deadlines the syllabus never dates ("announced in class"): none of the 8 in the held-out set became a row by themselves. They only appear as a grading line "with no date" when the grading section lists them.
- Scanned (image-only) PDFs have no text to read; paste the text instead. Word files: save as PDF first.
- Hours per task are defaults, not a measurement of you. The plan is only as good as those numbers.
- English, plus basic Korean (dates like 4월 22일, 중간고사/기말고사/과제/보고서). Other languages are not supported.

## Credits and AI use

- [pdf.js](https://github.com/mozilla/pdf.js) (Apache-2.0), vendored in `site/vendor/pdfjs/`.
- The sample syllabi and the test PDF are made up.
- I used Claude (Anthropic) as a coding assistant while building this: drafting parts of the parser rules, the tests and this README, and reviewing the interface. I chose the idea and the planning method, checked the outputs against the samples and tests, and can explain every part of the code.

Hyeongbin Park, Biomedical Engineering, Yonsei University. MIT License.
