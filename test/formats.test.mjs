// Formats a reviewer tried that v1 got wrong (prose, UK dates, one-line grading, weekly work, Korean).
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSyllabus } from "../site/parse.mjs";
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
