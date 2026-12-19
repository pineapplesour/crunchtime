import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parseSyllabus, findDates, kindOf, resolveWeek, guessCourse } from "../site/parse.mjs";
const sample = (f) => fs.readFileSync(new URL(`../site/samples/${f}.txt`, import.meta.url), "utf8");
const pick = (r, title) => r.items.find((i) => i.title.startsWith(title));

test("date formats", () => {
  const ctx = { termStart: "2027-01-25" };
  const d = (s) => findDates(s, ctx).map((x) => x.date);
  assert.deepEqual(d("Oct 14"), ["2027-10-14"]);
  assert.deepEqual(d("Friday, February 19 - paper due"), ["2027-02-19"]);
  assert.deepEqual(d("12 February 2027"), ["2027-02-12"]);
  assert.deepEqual(d("due 2/8"), ["2027-02-08"]);
  assert.deepEqual(d("2027-03-04"), ["2027-03-04"]);
  assert.deepEqual(d("Jan 3"), ["2027-01-03"], "early January belongs to the term that starts late January");
  assert.deepEqual(findDates("8/2", { ...ctx, dayFirst: true }).map((x) => x.date), ["2027-02-08"]);
  assert.equal(findDates("Dec 8-12 finals", ctx)[0].range, true);
  assert.deepEqual(d("13/2"), ["2027-02-13"], "13/2 can only be day-first");
  assert.deepEqual(d("2/30"), [], "no Feb 30");
  assert.deepEqual(d("scored 3.5/10"), [], "a score is not a date");
});

test("week-based dates", () => {
  assert.equal(resolveWeek(12, 3, "2027-01-25"), "2027-04-14");
  assert.equal(resolveWeek(1, null, "2027-01-27"), "2027-01-29", "week 1 is the week of the start date; no weekday -> Friday");
  assert.equal(resolveWeek(3, 1, null), null);
});

test("kinds", () => {
  assert.equal(kindOf("Final exam: May 6"), "final");
  assert.equal(kindOf("Final research paper"), "paper");
  assert.equal(kindOf("Final project demo"), "project");
  assert.equal(kindOf("Midterm 2"), "midterm");
  assert.equal(kindOf("Lab report 3"), "paper");
  assert.equal(kindOf("HW3 due 2/8"), "pset");
  assert.equal(kindOf("Office hours"), null);
});

test("CHEM sample: table rows, grading weights, spring break skipped", () => {
  const r = parseSyllabus(sample("chem"), { ref: "2027-01-25" });
  assert.equal(r.course, "CHEM 2410: Organic Chemistry I");
  assert.equal(r.termStart, "2027-01-25");
  assert.equal(r.items.length, 8);
  assert.equal(pick(r, "Midterm 1").due, "2027-02-25");
  assert.equal(pick(r, "Midterm 2").weight, 20);
  assert.equal(pick(r, "Final exam").due, "2027-05-06");
  assert.equal(pick(r, "Final exam").weight, 35);
  assert.equal(r.items.filter((i) => i.kind === "pset").every((i) => i.weight === 4), true);
  assert.equal(r.items.some((i) => /break/i.test(i.line)), false);
});

test("PSYC sample: withdraw date is not a deadline; quiz weight split", () => {
  const r = parseSyllabus(sample("psyc"), { termStart: "2027-01-25" });
  assert.equal(r.items.length, 11);
  assert.equal(r.items.some((i) => /withdraw/i.test(i.line)), false);
  assert.equal(pick(r, "Quiz 4").weight, 2.5);
  assert.equal(pick(r, "Reflection paper 2").due, "2027-04-02");
});

test("CS sample: 'out' date ignored, section heading gives the kind", () => {
  const r = parseSyllabus(sample("cs"), { termStart: "2027-01-25" });
  const a1 = pick(r, "A1");
  assert.equal(a1.due, "2027-02-01");
  assert.equal(a1.kind, "pset");
  assert.equal(a1.weight, 5);
  assert.equal(pick(r, "Prelim").due, "2027-03-03");
  assert.equal(r.items.filter((i) => i.kind === "project").length, 3);
});

test("HIST sample: 'each' weights, matching categories by words, week 12 Wednesday", () => {
  const r = parseSyllabus(sample("hist"), { termStart: "2027-01-25" });
  assert.equal(pick(r, "Short essay 2").weight, 15);
  assert.equal(pick(r, "Research paper proposal").weight, 5);
  assert.equal(pick(r, "Final research paper").weight, 40);
  assert.equal(pick(r, "Presentations").due, "2027-04-14");
  assert.equal(guessCourse(sample("hist")), "HIST 2050: Cities and Citizens: An Urban History");
});

test("dates on a line above the items", () => {
  const r = parseSyllabus("ECON 101\n\nTuesday, March 9\nProblem set 4 due\nQuiz 3\n\nMarch 16\nreading only", { termStart: "2027-01-25" });
  assert.equal(r.items.length, 2);
  assert.ok(r.items.every((i) => i.due === "2027-03-09" && i.flags.includes("date-above")));
});

test("empty and junk input", () => {
  assert.equal(parseSyllabus("").items.length, 0);
  assert.equal(parseSyllabus("lorem ipsum 50% of 3/4 people").items.length, 0);
});
