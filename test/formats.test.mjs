// Formats a reviewer tried that v1 got wrong (prose, UK dates, one-line grading, weekly work, Korean).
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSyllabus, fromIso } from "../site/parse.mjs";
const P = (t, o = {}) => parseSyllabus(t, { ref: "2027-01-20", ...o });
const one = (r, re) => r.items.filter((i) => re.test(i.title));

test("prose sentences", () => {
  const r = P("HIST 1000\nThe midterm will be held on Thursday, March 4th. The final will take place during finals week (May 10-14).");
  const mid = r.items.find((i) => i.kind === "midterm"), fin = r.items.find((i) => i.kind === "final");
  assert.equal(mid.due, "2027-03-04"); assert.equal(mid.title, "Midterm");
  assert.equal(fin.due, "2027-05-10"); assert.ok(fin.flags.includes("date-range"));
});

test("one-line grading scheme", () => {
  const r = P("Grading: Midterm exam 25%, Final exam 35%, Homework 20%, Lab reports 20%.\nMidterm exam: March 3\nFinal exam: May 6");
  assert.equal(r.items.find((i) => i.kind === "final").weight, 35);
  assert.equal(r.items.find((i) => i.kind === "midterm").weight, 25);
  assert.deepEqual(r.unmatched.map((c) => c.kind).sort(), ["lab", "pset"], "grading lines with no dated item are reported");
});

test("UK coursework with day/month dates", () => {
  const r = P("Coursework 1 (20%) - submit by 12/02/2027\nCoursework 2 (20%) - submit by 19/03/2027\nExam (60%) - 25/05/2027");
  assert.equal(r.dayFirst, true);
  assert.deepEqual(r.items.map((i) => [i.due, i.weight]), [["2027-02-12", 20], ["2027-03-19", 20], ["2027-05-25", 60]]);
});

test("lab report is a lab; assigned date is not the due date", () => {
  assert.equal(P("Lab report 1 due Feb. 19").items[0].kind, "lab");
  const ps = P("Problem Set 1: assigned Jan 28, due Feb 4").items;
  assert.equal(ps.length, 1); assert.equal(ps[0].due, "2027-02-04"); assert.equal(ps[0].title, "Problem Set 1");
});

test("weekly work becomes one item a week", () => {
  const r = P("Homework is due every Friday by 5pm starting February 5.\nFinal exam: May 6", { termStart: "2027-01-25" });
  const hw = r.items.filter((i) => i.kind === "pset");
  assert.equal(hw[0].due, "2027-02-05"); assert.equal(hw[1].due, "2027-02-12");
  assert.ok(hw.length >= 10 && hw.every((i) => i.flags.includes("repeats") && i.due < "2027-05-06"));
  const q = P("Reading quiz every Monday, 10% total\nFinal exam: May 6", { termStart: "2027-01-25" }).items.filter((i) => i.kind === "quiz");
  assert.ok(q.length >= 10); assert.ok(Math.abs(q.reduce((a, i) => a + i.weight, 0) - 10) < 0.6);
});

test("ungraded work is skipped", () => {
  assert.equal(P("Test your knowledge quiz (ungraded) Feb 2").items.length, 0);
  assert.equal(P("Practice exam posted Feb 20").items.length, 0);
});

test("term year from the header", () => {
  const r = parseSyllabus("CS 3500 Fall 2026\nWeek 1 starts Aug 24\nMidterm: October 14");
  assert.equal(r.items[0].due, "2026-10-14");
  assert.equal(r.termStart, "2026-08-24");
});

test("a date far outside the term is flagged", () => {
  const r = P("Essay 1 due 2/12\nEssay 2 due 3/19\nEssay 3 due 12/02/2027", { termStart: "2027-01-25" });
  assert.ok(r.items.find((i) => i.due === "2027-12-02").flags.includes("outside-term"));
});

test("Korean syllabus", () => {
  const t = `과목명: 생명과학및실험 (BIO1001)\n2027학년도 1학기\n평가: 중간고사 30%, 기말고사 35%, 과제 20%, 실험 보고서 15%\n중간고사: 2027년 4월 22일(목)\n기말고사: 6월 17일\n과제 1 제출 마감 3월 26일\n과제 2 제출 마감 5월 14일\n실험 보고서는 7주차 금요일까지 제출`;
  const r = parseSyllabus(t, { termStart: "2027-03-01" });
  const by = (k) => r.items.filter((i) => i.kind === k);
  assert.equal(by("midterm")[0].due, "2027-04-22"); assert.equal(by("midterm")[0].weight, 30);
  assert.equal(by("final")[0].due, "2027-06-17"); assert.equal(by("final")[0].weight, 35);
  assert.deepEqual(by("pset").map((i) => [i.due, i.weight]), [["2027-03-26", 10], ["2027-05-14", 10]]);
  assert.equal(by("lab")[0].due, "2027-04-16");
  assert.ok(!/\)$|^\W/.test(r.course), r.course);
});

test("dotted dates, every other week, notes about exams, dashes in titles", () => {
  const r = parseSyllabus("ENGL 1100 Fall 2026\nEssay #1 draft due 9.21.26; final version due 9.28.26 (15%)\nHomework is due every other Thursday starting September 17.\nNote: Lecture 14 on 10/15 covers chapters 10-12 which will be on exam 2\nExam 2: November 5\nThursday 9/17 \u2014 Homework 1 due", { termStart: "2026-08-24" });
  const essays = r.items.filter((i) => i.kind === "paper").map((i) => i.due);
  assert.deepEqual(essays, ["2026-09-21", "2026-09-28"]);
  const hw = r.items.filter((i) => i.kind === "pset").map((i) => i.due);
  assert.equal(hw[0], "2026-09-17"); assert.equal(hw[1], "2026-10-01", "every other Thursday");
  assert.deepEqual(r.items.filter((i) => i.kind === "midterm").map((i) => i.due), ["2026-11-05"]);
  assert.ok(r.items.every((i) => !/^[\u2014\-]/.test(i.title)));
  assert.ok(r.unused.some((u) => /Lecture 14/.test(u.line)), "the note is listed as an unused dated line");
});

test("grading lines with no dated item are reported one by one", () => {
  const r = parseSyllabus("Midterm I 20%\nMidterm II 20%\nFinal 40%\nHomework 20%\nMidterm I: October 1\nThe second midterm is on the Tuesday after Thanksgiving.\nFinal exam: December 15\nHomework 1 due Sept 10", { termStart: "2026-08-24" });
  assert.deepEqual(r.unmatched.map((u) => u.text), ["Midterm II 20%"]);
  const hw = r.items.find((i) => i.kind === "pset");
  assert.ok(hw.flags.includes("weight-shared"), "one homework took the whole 20%: flagged");
});

test("term start from 'begins <date>' and week-based items", () => {
  const r = parseSyllabus("Semester 1, 2027 begins 22 February 2027\nTask | Weight | Due\nEssay | 30% | Week 6 Friday");
  assert.equal(r.termStart, "2027-02-22");
  assert.equal(r.items[0].due, "2027-04-02");
});

// r03 reviewer inputs
test("ordinal dates and spelled-out percent", () => {
  const r = parseSyllabus("ENGL 2100 Spring 2027\nEssay 1 is due on the 5th of February.\nYour second essay is due on Friday the 12th of March (worth thirty percent).");
  assert.deepEqual(r.items.map((i) => [i.due, i.weight]), [["2027-02-05", null], ["2027-03-12", 30]]);
  assert.equal(r.items[0].title, "Essay 1");
});
test("released X, submitted by Y: the submission date; 2026/27 semester 2 is 2027", () => {
  const r = parseSyllabus("HIST 3300\n2026/27, semestre 2\nThe take-home exam will be released 20/04 and must be submitted by 23/04 at noon (40 per cent).");
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0].due, "2027-04-23");
  assert.equal(r.items[0].weight, 40);
});
test("posted Mondays, due the following Monday", () => {
  const r = parseSyllabus("MATH 2210 Spring 2027\nProblem sets are posted Mondays and are due the following Monday at 5pm, starting Feb 8.\nFinal exam May 10");
  const ps = r.items.filter((i) => i.kind === "pset");
  assert.ok(ps.length >= 10, "one per week");
  assert.equal(ps[0].due, "2027-02-15");
});
test("dotted-leader grading without % signs", () => {
  const r = parseSyllabus("PHYS 1010 Fall 2026\nProblem sets (best 5 of 6) .......... 25\nMidterm examination ..... 25\nFinal examination ........ 50\nMidterm: Oct 14\nFinal: Dec 12\nPS1 due Sep 10");
  assert.deepEqual(r.items.map((i) => i.weight), [25, 25, 50]);
});
test("Exam I and Exam II each get their own 20%, no contradictory warning", () => {
  const r = parseSyllabus("CHEM 1500 Spring 2027\nGrading: Exam I 20%, Exam II 20%, Final 40%, Homework 20%\nExam I: Feb 18\nExam II: Mar 25\nFinal exam: May 6\nHW1 due Jan 28");
  assert.deepEqual(r.items.filter((i) => i.kind === "midterm").map((i) => i.weight), [20, 20]);
  assert.deepEqual(r.unmatched, []);
});
test("'HW2, Quiz 1' in one cell is two deadlines", () => {
  const r = parseSyllabus("BIOL 1100 Fall 2026\nWeek | Date | Due\n1 | Aug 31 | \n3 | Sep 14 | HW2, Quiz 1");
  assert.deepEqual(r.items.map((i) => i.kind).sort(), ["pset", "quiz"]);
});
test("a deadline line whose date we can't read is listed, not dropped", () => {
  const r = parseSyllabus("ENGL 2100 Spring 2027\nThe portfolio is due on the Friday after reading week.");
  assert.equal(r.items.length, 0);
  assert.equal(r.unused.length, 1);
  assert.equal(r.unused[0].date, null);
});

// r04 reviewer inputs
test("several deadlines in one sentence or cell", () => {
  const r = parseSyllabus("ECON 2000 Spring 2027\nProject proposal due 3/2, Project final due 4/27\nMidterm exams on Jan 28, Feb 18 and Mar 4 (15% each).\nFeb 2 2027 - HW 1 due, HW 2 assigned");
  assert.deepEqual(r.items.filter((i) => i.kind === "project").map((i) => i.due), ["2027-03-02", "2027-04-27"]);
  assert.deepEqual(r.items.filter((i) => i.kind === "midterm").map((i) => [i.title, i.due, i.weight]), [["Midterm 1", "2027-01-28", 15], ["Midterm 2", "2027-02-18", 15], ["Midterm 3", "2027-03-04", 15]]);
  assert.deepEqual(r.items.filter((i) => i.kind === "pset").map((i) => [i.title, i.due]), [["HW 1", "2027-02-02"]]);
});
test("a weekly item's weight is shared unless it says each", () => {
  const r = parseSyllabus("Spring 2027\nWeekly problem sets are due every Thursday starting Jan 14 (25%).\nFinal exam May 6");
  const ps = r.items.filter((i) => i.kind === "pset");
  assert.ok(Math.abs(ps.reduce((a, i) => a + i.weight, 0) - 25) < 1);
});
test("no year anywhere: the dates are this coming term, not last year", () => {
  const r = parseSyllabus("Quiz 1 - 2/3\nPaper due 3/31 20%\nFinal exam 5/10", { today: "2026-12-20" });
  assert.deepEqual(r.items.map((i) => i.due), ["2027-02-03", "2027-03-31", "2027-05-10"]);
});
test("table numbers stay out of titles; course codes like PHYS 1A", () => {
  const r = parseSyllabus("PHYS 1A  Winter 2027   Prof. X\nTerm begins January 4, 2027\nEssay | 25% | due end of week 6");
  assert.equal(r.course, "PHYS 1A");
  assert.deepEqual(r.items.map((i) => [i.title, i.weight, i.due]), [["Essay", 25, "2027-02-12"]]);
});

// r05 reviewer inputs
test("dotted day-first dates are detected as day/month; a final before the midterm is flagged", () => {
  const r = parseSyllabus("CS 200 Fall 2026\nHW1 - 01.10.2026\nHW2 - 15.10.2026\nMidterm - 03.11.2026\nFinal exam - 10.12.2026");
  assert.equal(r.dayFirst, true);
  assert.deepEqual(r.items.map((i) => i.due), ["2026-10-01", "2026-10-15", "2026-11-03", "2026-12-10"]);
  const w = parseSyllabus("Midterm Nov 3\nFinal exam Oct 12", { ref: "2026-08-20" });
  assert.ok(w.items.find((i) => i.kind === "final").flags.includes("before-midterm"));
});
test("'Dec 9: Final exam 30%' is a deadline, not a missing grading line", () => {
  const r = parseSyllabus("HIST 101 Fall 2026\nGrading: Midterm 20%, Final exam 30%\nOct 14: Midterm 20%\nDec 9: Cumulative final 30%\nDec 1: Exam review");
  assert.deepEqual(r.items.map((i) => [i.due, i.kind, i.weight]), [["2026-10-14", "midterm", 20], ["2026-12-09", "final", 30]]);
  assert.deepEqual(r.unmatched, []);
});
test("spelled-out ordinals, 'one-fifth of your grade', draft then final", () => {
  const r = parseSyllabus("PSYC 2000 Spring 2027\nThe first midterm is in class on Friday the nineteenth of February.\nExam #2 ............ March 24 (worth one-fifth of your grade)\nTerm paper (25%): first draft 3/10, final 4/21");
  assert.deepEqual(r.items.map((i) => [i.due, i.kind, i.title]), [["2027-02-19", "midterm", "Midterm"], ["2027-03-10", "paper", "Term paper: first draft"], ["2027-03-24", "midterm", "Exam #2"], ["2027-04-21", "paper", "Term paper final"]]);
  assert.equal(r.items[2].weight, 20);
});
test("'10 total, 2% each, due the Monday after each lab' and week 1 from 'Mon 1/25'", () => {
  const r = parseSyllabus("BIOL 1000 Spring 2027\nMon 1/25 intro\nLab reports (10 total, 2% each) due the Monday after each lab.\nHomework is due each Thursday.\nFinal exam May 7");
  assert.equal(r.termStart, "2027-01-25");
  const labs = r.items.filter((i) => i.kind === "lab");
  assert.equal(labs.length, 10);
  assert.ok(labs.every((l) => l.weight === 2 && fromIso(l.due).getUTCDay() === 1));
  assert.ok(r.items.filter((i) => i.kind === "pset").every((h) => h.due));
});

// r06 reviewer inputs
test("markdown table rows with pipes on both ends stay separate rows", () => {
  const r = parseSyllabus("MATH 2410 Fall 2026\n| Item | Date | Weight |\n| Exam 1 | Thu 10/1 | 20% |\n| Exam 2 | Thu 11/5 | 20% |\n| Final | Tue 12/15 8:00 | 35% |");
  assert.deepEqual(r.items.map((i) => [i.due, i.weight]), [["2026-10-01", 20], ["2026-11-05", 20], ["2026-12-15", 35]]);
});
test("'March the 10th'; an unreadable or relative date is listed, never borrowed from the line above", () => {
  const r = parseSyllabus("BIOL 200 Spring 2027\nMon Feb 1   Intro\nMidterm exam - Wednesday March the 10th, in class\nThe second essay is due three weeks after the first.\nQuiz 2 on the Friday before break");
  assert.deepEqual(r.items.map((i) => i.due), ["2027-03-10"]);
  assert.ok(r.unused.some((u) => /three weeks after/.test(u.line) && u.date === null));
  assert.ok(r.unused.some((u) => /Quiz 2/.test(u.line) && u.date === null));
});
test("'each Tuesday' is a schedule, not 'each' weight: 25% is shared", () => {
  const r = parseSyllabus("HIST 300 Fall 2026\nHomework (25%) is due on Canvas each Tuesday by 11:59 pm starting Sept 8.\nFinal exam Dec 10");
  const hw = r.items.filter((i) => i.kind === "pset");
  assert.ok(Math.abs(hw.reduce((a, i) => a + i.weight, 0) - 25) < 1);
});

// r07 reviewer inputs
test("grading count wins: '(5, equal weight) 25%' is 5% each, and a missing one is reported", () => {
  const r = parseSyllabus("MATH 300 Spring 2027\nProblem sets (5, equal weight) ........ 25%\nProblem set 1 released Feb 3; due Wednesday the 10th\nPS2 due 2/24, PS3 due 3/17, PS4 due 4/7");
  assert.deepEqual(r.items.map((i) => [i.due, i.weight]), [["2027-02-10", 5], ["2027-02-24", 5], ["2027-03-17", 5], ["2027-04-07", 5]]);
  assert.deepEqual(r.unmatched.map((u) => [u.count, u.found]), [[5, 4]]);
});
test("'30% total, 6 assignments, due Fridays starting Sept 4' is six weekly items", () => {
  const r = parseSyllabus("ECON 100 Fall 2026\nHomework: 30% total, 6 assignments, due Fridays starting Sept 4\nFinal exam Dec 11");
  const hw = r.items.filter((i) => i.kind === "pset");
  assert.equal(hw.length, 6);
  assert.ok(hw.every((h) => h.weight === 5));
});
test("titles without times or 'last day of classes'; points out of 100; lecture topics are not deadlines; 'finals week' is listed", () => {
  const r = parseSyllabus("PSYC 101 Fall 2026\nWeek 8: MIDTERM EXAM - Thursday Oct 15, 7\u20139 PM, 25%\nSep 21 \u2013 discussion of reading response guidelines\nIn-class exam 11/5 worth 20 pts out of 100\nPortfolio due finals week\nFinal project report: due by 11:59pm on the last day of classes (December 4)");
  assert.deepEqual(r.items.map((i) => [i.title, i.due, i.weight]), [["MIDTERM EXAM", "2026-10-15", 25], ["In-class exam", "2026-11-05", 20], ["Final project report", "2026-12-04", null]]);
  assert.ok(r.unused.some((u) => /finals week/.test(u.line)));
});

// r08 reviewer inputs
test("'Quizzes every Thursday except midterm weeks' are quizzes, and skip the midterm weeks; late policy is not a deadline", () => {
  const r = parseSyllabus("MATH 1A Spring 2027\nQuizzes: every Thursday starting Jan 14 except midterm weeks (10%)\nMidterm 1: Feb 4\nMidterm 2: Mar 4\nFinal exam: May 6\nLate policy: 10% off per day after the deadline of Apr 1.");
  const q = r.items.filter((i) => i.kind === "quiz");
  assert.ok(q.length >= 10 && q[0].title === "Quiz 1");
  assert.ok(!q.some((i) => i.due === "2027-02-04" || i.due === "2027-03-04"));
  assert.equal(r.items.filter((i) => i.kind === "midterm").length, 2);
  assert.ok(!r.items.some((i) => /late/i.test(i.title)) && !r.unused.some((u) => /Late policy/.test(u.line)));
});
test("points-based grading becomes percent; group formation is not a project deadline", () => {
  const r = parseSyllabus("CS 4400 Fall 2026\nGrade breakdown (points): Labs 4 x 50 pts = 200; Midterm 150 pts; Final exam 250 pts; Project 200 pts\nTotal 800 points\nMidterm: Oct 20\nFinal exam: Dec 15\nProject due Dec 4\nOct. 27 Sharding Lab 3 due; project groups formed");
  assert.deepEqual(r.items.map((i) => [i.kind, i.weight]), [["midterm", 18.8], ["lab", 6.3], ["project", 25], ["final", 31.3]]);
  assert.deepEqual(r.unmatched.map((u) => [u.kind, u.count, u.found]), [["lab", 4, 1]]);
});
test("'First class: Tuesday January 5' sets week 1; a graded exam 'in the May exam period' is listed", () => {
  const r = parseSyllabus("PHYS 2B Winter 2027\nFirst class: Tuesday January 5.\nHomework is due every Friday.");
  assert.equal(r.termStart, "2027-01-04");
  assert.ok(r.items.every((i) => i.due));
  const uk = parseSyllabus("HIST 2001 2026/27 semester 2\nExam (25%) in the May exam period\nEssay (75%) due 14/03/2027");
  assert.ok(uk.unused.some((u) => /exam period/.test(u.line)));
});

// r09 reviewer inputs
test("an ordinal at the end of one line never eats the next line", () => {
  const r = parseSyllabus("MATH 101 Spring 2027\nProblem set 1 handed in at start of lecture on Tuesday the 9th of February\nThe first midterm takes place in the evening of 3/3 (7-9pm, room TBA).");
  assert.deepEqual(r.items.map((i) => [i.due, i.kind]), [["2027-02-09", "pset"], ["2027-03-03", "midterm"]]);
});
test("CSV rows with a Weight column; late penalties are not weights", () => {
  const r = parseSyllabus("CS 101 Spring 2027\nDeliverable,Release,Due,Weight\nHW1,1/11,1/18,5\nProject,2/1,3/15,15\nExam,,3/1,30");
  assert.deepEqual(r.items.map((i) => [i.title, i.due, i.weight]), [["HW1", "2027-01-18", 5], ["Exam", "2027-03-01", 30], ["Project", "2027-03-15", 15]]);
  const l = parseSyllabus("CS 101 Spring 2027\nHW 3 due 2/14 11:59pm; late work -10%/day");
  assert.equal(l.items[0].weight, null);
});
