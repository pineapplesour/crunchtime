# Crunchtime

**See your crunch weeks before they happen.**

Every class hands you a syllabus, and every syllabus is fine on its own. The trouble is that nobody adds them up: three midterms and a paper land in the same week, and you only find out when you're in it.

Crunchtime reads your syllabi, finds every graded deadline, and adds them up across all your classes. It shows which weeks will pile up if you start each task when most people do, then works out the **latest day you can start each task so every deadline fits inside the hours you actually have**.

Live app: https://crunchtime-plan.pages.dev (works offline after the first visit; nothing is uploaded)

Built solo for [Cosmo Hacks 2026](https://cosmohacks.devpost.com/) (College+ division, theme: Tech for Student & Community Life), December 2026 - January 2027.

## What works

| Step | What happens |
|---|---|
| 1. Add syllabi | Drop PDFs or paste text. PDFs are read in the browser with pdf.js; table rows are rebuilt from text positions so a "Week / Date / Topic / Due" table stays one line per row. |
| 2. Check | Every deadline is listed with the source line it came from, dates and percentages highlighted. Anything uncertain (a date range, a "Week 12" date, a date taken from the line above) is marked "Check". Edit date, type, weight, or hours; delete or add rows. |
| 3. Plan | A weekly chart of all your work. Red is the part of a week that goes over your free hours. Drag the dashed line to set your hours. Switch to "With your Crunchtime plan" to see the same work with no week over the line. |
| When to start | One row per task with its start day. Tasks that must start earlier than usual say why ("Midterm 2 (CHEM 2410, 9 h) and Exam 2 (PSYC 1100, 10 h) use those days"). Tasks that cannot fit at your hours say how many hours are missing and how many hours a day would fit everything. |
| Export | "Add to my calendar" downloads an .ics file with a start event and a due event for each task. "Copy share link" puts the deadlines (not the syllabus text) into the link itself, so a study group can open the same plan. |

Try it without your own files: press **Try 4 sample syllabi** (made-up Chemistry, Psychology, Programming and History syllabi in four different formats).

## How it works

**Reading deadlines** (`site/parse.mjs`, no AI model, about 300 lines of rules)
- Dates: `Oct 14`, `October 14th, 2026`, `14 Oct`, `10/14`, `2026-10-14`, ranges like `Oct 14-16`, and `Week 7 (Thursday)` relative to the first week of term. A date without a year gets the year that puts it inside the term.
- Kind of work: final exam, exam, quiz, assignment, lab, project, paper, presentation. "Final research paper" is a paper, not the final exam.
- Not deadlines: "Last day to withdraw", "Spring break - no class", "A1 out 1/25" (the release date, not the due date).
- Weights: a percentage on the same line wins. Otherwise the grading section is used: each dated item is matched to the grading line it shares the most words with ("Short essay 2" -> "Two short essays ... 15% each"), and the weight is split equally unless the line says "each".
- Week 1 is found from lines like "Week 3 | Feb 9" or "Classes begin January 25"; you can change it.

**Planning** (`site/plan.mjs`)
- Hours per task start from a default for its kind (exam 10 h, final 18 h, assignment 5 h, paper 12 h, project 20 h...) scaled by its share of the grade, between 0.4x and 2.5x. These are rough guesses, so every number can be edited on the Check step.
- "Like most people": each task's hours are spread over the days just before it is due (exam 10 days, paper 14, assignment 6, quiz 3). This is what creates crunch weeks.
- Crunchtime plan: walk backwards from the last deadline. Each day's free hours go to the open task that is due soonest. The result is the latest start for every task that still meets every deadline without going over your hours on any day. If something cannot fit, it is reported instead of hidden.
- "You'd need about X h on weekdays" is a binary search for the smallest daily hours with which nothing is left over.

**Privacy**: no server code, no analytics, no requests to other sites. The Content-Security-Policy in `site/_headers` blocks connections to anything but the app's own files. Your syllabi and plan stay in your browser's localStorage.

## Run it

```bash
python3 tools/serve.py 8080      # then open http://localhost:8080  (applies the same headers as production)
npm test                         # 15 unit tests (Node 20+), no dependencies
python e2e/smoke.py http://localhost:8080 shots/   # browser test on desktop and phone sizes (needs Playwright)
```

No build step. `site/` is the whole app.

## Files

- `site/parse.mjs` - syllabus text to deadlines
- `site/plan.mjs` - hours, the two plans, weekly totals, .ics export
- `site/pdftext.mjs` - PDF to text rows (pdf.js)
- `site/share.mjs` - share links (compressed into the URL fragment)
- `site/app.js`, `site/index.html`, `site/app.css` - the interface
- `test/` - unit tests and a made-up PDF syllabus with a table (`tools/make_fixture_pdf.py` makes it)

## Limits

- Rules, not understanding. Unusual wording can be missed or misread, which is why every row shows its source line and can be edited.
- Scanned (image-only) PDFs have no text to read; paste the text instead. Word files: save as PDF first.
- Hours per task are defaults, not a measurement of you. The plan is only as good as those numbers.
- English syllabi only for now. US month/day order by default.

## Credits and AI use

- [pdf.js](https://github.com/mozilla/pdf.js) (Apache-2.0), vendored in `site/vendor/pdfjs/`.
- The sample syllabi and the test PDF are made up.
- I used Claude (Anthropic) as a coding assistant while building this: drafting parts of the parser rules, the tests and this README, and reviewing the interface. I chose the idea and the planning method, checked the outputs against the samples and tests, and can explain every part of the code.

Hyeongbin Park, Biomedical Engineering, Yonsei University. MIT License.
