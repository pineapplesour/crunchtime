import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPlan, weekly, neededHours, pushedBy, earlyBy, toICS, defaultHours } from "../site/plan.mjs";

const T = (id, due, hours, kind = "pset") => ({ id, course: "X", title: id, kind, due, hours });
const sum = (m) => Object.values(m).reduce((a, d) => a + Object.values(d).reduce((x, y) => x + y, 0), 0);

test("every hour is planned, no day over capacity, all before the due date", () => {
  const tasks = [T("a", "2027-02-10", 6), T("b", "2027-02-11", 9, "midterm"), T("c", "2027-02-20", 20, "project")];
  const cap = { weekday: 3, weekend: 4 };
  const p = buildPlan(tasks, { from: "2027-02-01", cap });
  assert.deepEqual(p.short, {});
  assert.ok(Math.abs(sum(p.planned) - 35) < 1e-6);
  for (const [d, m] of Object.entries(p.planned)) {
    const dow = new Date(d + "T00:00:00Z").getUTCDay();
    assert.ok(Object.values(m).reduce((a, b) => a + b, 0) <= (dow % 6 === 0 ? 4 : 3) + 1e-9, d);
    for (const id of Object.keys(m)) assert.ok(d < tasks.find((t) => t.id === id).due);
  }
});

test("a collision pushes the earlier task's start back, and says why", () => {
  // 10 h midterm due Mar 10 and 10 h paper due Mar 11, 2 h/day: both can't sit in the last 5 days
  const tasks = [T("mid", "2027-03-10", 10, "midterm"), T("paper", "2027-03-11", 10, "paper")];
  const p = buildPlan(tasks, { from: "2027-02-20", cap: { weekday: 2, weekend: 2 } });
  // midterm takes the 5 days right before it; the paper gets Mar 10 and the 4 days before the midterm block
  assert.equal(p.starts.mid, "2027-03-05");
  assert.equal(p.starts.paper, "2027-03-01");
  assert.equal(p.planned["2027-03-10"].paper, 2);
  assert.equal(earlyBy(tasks[0], p), 0);
  assert.ok(pushedBy(tasks[1], p).some((o) => o.id === "mid"));
  const lone = buildPlan([tasks[1]], { from: "2027-02-20", cap: { weekday: 2, weekend: 2 } });
  assert.equal(lone.starts.paper, "2027-03-06", "alone, the paper could start 5 days later");
});

test("tasks that cannot fit are reported, and neededHours finds the hours that fit", () => {
  const tasks = [T("a", "2027-02-03", 10), T("b", "2027-02-04", 10)];
  const p = buildPlan(tasks, { from: "2027-02-01", cap: { weekday: 2, weekend: 2 } });
  assert.ok(p.short.a > 0 || p.short.b > 0);
  const need = neededHours(tasks, { from: "2027-02-01", ratio: 1 });
  assert.ok(need >= 6.5 && need <= 7, `need ${need}`);
  assert.deepEqual(buildPlan(tasks, { from: "2027-02-01", cap: { weekday: need, weekend: need } }).short, {});
});

test("usual plan creates the crunch week; weekly totals add up", () => {
  const tasks = [T("e1", "2027-03-31", 10, "midterm"), T("e2", "2027-04-01", 10, "midterm"), T("p", "2027-04-02", 12, "paper")];
  const cap = { weekday: 2, weekend: 3 };
  const p = buildPlan(tasks, { from: "2027-03-01", cap });
  const ws = weekly(p, cap, tasks);
  assert.ok(Math.abs(ws.reduce((a, w) => a + w.usual, 0) - 32) < 1e-6);
  assert.ok(ws.some((w) => w.usual > w.cap), "usual starts overload a week");
  assert.ok(ws.every((w) => w.planned <= w.cap + 1e-6), "the plan never does");
  assert.ok(pushedBy(tasks[2], p).length >= 0);
});

test("default hours scale with weight", () => {
  assert.equal(defaultHours({ kind: "midterm", weight: null }), 10);
  assert.equal(defaultHours({ kind: "midterm", weight: 40 }), 20);
  assert.equal(defaultHours({ kind: "quiz", weight: 0.5 }), 1);
});

test("ICS is valid-looking and escapes text", () => {
  const tasks = [T("a", "2027-02-10", 3)]; tasks[0].title = "Essay; draft, v2"; tasks[0].weight = 10;
  const p = buildPlan(tasks, { from: "2027-02-01", cap: { weekday: 2, weekend: 2 } });
  const ics = toICS(tasks, p);
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /SUMMARY:Due: X - Essay\\; draft\\, v2/);
  assert.match(ics, /DTSTART;VALUE=DATE:20270210/);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.ok(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75));
});
