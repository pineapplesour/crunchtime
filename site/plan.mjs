// Deadlines -> study hours -> two plans:
//  "usual": everyone starts each task a typical number of days before it is due (how crunch weeks happen)
//  "planned": latest-start schedule that never asks for more than your daily hours (backward fill)
import { KINDS, iso, fromIso } from "./parse.mjs";

const DAY = 864e5;
const addDays = (d, n) => new Date(d.getTime() + n * DAY);
const days = (a, b) => Math.round((fromIso(b) - fromIso(a)) / DAY);

// Default hours for one item: the kind's base hours, scaled by how its weight compares with a typical one.
export function defaultHours(it) {
  const k = KINDS[it.kind] || KINDS.pset;
  if (it.weight == null) return k.hours;
  const f = Math.min(2.5, Math.max(0.4, it.weight / k.typical));
  return Math.max(1, Math.round(k.hours * f));
}
export const hoursOf = (it) => (it.hours != null ? it.hours : defaultHours(it));
export const leadOf = (it) => (it.lead != null ? it.lead : (KINDS[it.kind] || KINDS.pset).lead);

/** Daily capacity: {weekday, weekend} hours. Work happens on days strictly before the due date. */
const capOn = (d, cap) => { const w = fromIso(d).getUTCDay(); return w === 0 || w === 6 ? cap.weekend : cap.weekday; };

/**
 * buildPlan(tasks, {from, cap:{weekday,weekend}})
 * tasks: [{id, course, title, kind, due, hours, lead}]; only tasks due after `from` are planned.
 * returns {usual: {date: {taskId: h}}, planned: {...}, starts: {id: date}, short: {id: hoursThatDoNotFit}, range:[a,b]}
 */
export function buildPlan(tasks, { from, cap }) {
  const live = tasks.filter((t) => t.due && t.due > from && hoursOf(t) > 0);
  if (!live.length) return { usual: {}, planned: {}, starts: {}, short: {}, range: [from, from], tasks: [] };
  const last = live.reduce((m, t) => (t.due > m ? t.due : m), from);
  // usual: hours spread evenly over the `lead` days before the due date (clipped at `from`)
  const usual = {};
  for (const t of live) {
    const start = iso(new Date(Math.max(fromIso(from).getTime(), addDays(fromIso(t.due), -leadOf(t)).getTime())));
    const n = Math.max(1, days(start, t.due));
    for (let i = 0; i < n; i++) {
      const d = iso(addDays(fromIso(start), i));
      (usual[d] ||= {})[t.id] = ((usual[d] || {})[t.id] || 0) + hoursOf(t) / n;
    }
  }
  // planned: walk backwards from the last due date; each day, give your hours to the task due soonest
  // among those still open (due after that day). Result = latest start that still fits every deadline.
  const left = Object.fromEntries(live.map((t) => [t.id, hoursOf(t)]));
  const planned = {}, starts = {};
  for (let d = addDays(fromIso(last), -1); d >= fromIso(from); d = addDays(d, -1)) {
    const ds = iso(d);
    let c = capOn(ds, cap);
    const open = live.filter((t) => t.due > ds && left[t.id] > 1e-9).sort((a, b) => b.due.localeCompare(a.due));
    // Each day goes to the open task due SOONEST, so every task gets the days right before its own deadline
    // and only the overflow is pushed earlier (a long project may then be split around a quiz).
    while (c > 1e-9 && open.length) {
      const t = open[open.length - 1];
      const h = Math.min(c, left[t.id]);
      (planned[ds] ||= {})[t.id] = ((planned[ds] || {})[t.id] || 0) + h;
      left[t.id] -= h; c -= h; starts[t.id] = ds;
      if (left[t.id] <= 1e-9) open.pop();
    }
  }
  const short = {};
  for (const t of live) if (left[t.id] > 0.05) short[t.id] = Math.round(left[t.id] * 10) / 10;
  return { usual, planned, starts, short, range: [from, last], tasks: live };
}

const mondayOf = (s) => { const d = fromIso(s); return iso(addDays(d, -((d.getUTCDay() + 6) % 7))); };

/** Weekly totals: [{week: monday, usual, planned, byCourse:{course:h}, cap}] */
export function weekly(plan, cap, tasks) {
  const course = Object.fromEntries(tasks.map((t) => [t.id, t.course]));
  const weeks = {};
  const [a, b] = plan.range;
  for (let d = fromIso(mondayOf(a)); iso(d) <= b; d = addDays(d, 7)) {
    let c = 0;
    for (let i = 0; i < 7; i++) { const ds = iso(addDays(d, i)); if (ds >= a && ds < b) c += capOn(ds, cap); }
    weeks[iso(d)] = { week: iso(d), usual: 0, planned: 0, byCourse: {}, cap: c, due: [] };
  }
  for (const [kind, key] of [[plan.usual, "usual"], [plan.planned, "planned"]])
    for (const [d, m] of Object.entries(kind)) {
      const w = weeks[mondayOf(d)]; if (!w) continue;
      for (const [id, h] of Object.entries(m)) {
        w[key] += h;
        if (key === "usual") w.byCourse[course[id]] = (w.byCourse[course[id]] || 0) + h;
      }
    }
  for (const t of plan.tasks) { const w = weeks[mondayOf(t.due)]; if (w) w.due.push(t.id); }
  return Object.values(weeks).sort((x, y) => x.week.localeCompare(y.week));
}

/** The week with the most "usual" work, and how far over your hours it is. */
export function worstWeek(ws) {
  if (!ws.length) return null;
  const w = ws.reduce((m, x) => (x.usual > m.usual ? x : m), ws[0]);
  return { ...w, over: Math.max(0, w.usual - w.cap) };
}

/** Why a task starts early: the other tasks that use your hours in the days you would normally spend on it. */
export function pushedBy(t, plan) {
  if (!plan.starts[t.id]) return [];
  const a = iso(addDays(fromIso(t.due), -leadOf(t))), use = {};
  for (const [d, m] of Object.entries(plan.planned)) {
    if (d < a || d >= t.due) continue;
    for (const [id, h] of Object.entries(m)) if (id !== t.id) use[id] = (use[id] || 0) + h;
  }
  return plan.tasks.filter((o) => use[o.id] > 0.5).sort((x, y) => use[y.id] - use[x.id]).map((o) => ({ ...o, used: Math.round(use[o.id] * 10) / 10 }));
}

export const earlyBy = (t, plan) => (plan.starts[t.id] ? Math.max(0, days(plan.starts[t.id], t.due) - leadOf(t)) : 0);

// ---- calendar export (RFC 5545) ----
const esc = (s) => String(s).replace(/[\\;,]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
const ymd = (s) => s.replace(/-/g, "");
function fold(line) { // 75-octet folding, counted in UTF-8 bytes
  const out = []; let cur = "", n = 0;
  for (const ch of line) {
    const b = new TextEncoder().encode(ch).length;
    if (n + b > 74) { out.push(cur); cur = " "; n = 1; }
    cur += ch; n += b;
  }
  out.push(cur); return out.join("\r\n");
}
export function toICS(tasks, plan, stamp = "20270101T000000Z") {
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Crunchtime//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Crunchtime"];
  const ev = (uid, date, summary, desc) => {
    L.push("BEGIN:VEVENT", `UID:${uid}@crunchtime`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymd(date)}`,
      `DTEND;VALUE=DATE:${ymd(iso(addDays(fromIso(date), 1)))}`, fold(`SUMMARY:${esc(summary)}`));
    if (desc) L.push(fold(`DESCRIPTION:${esc(desc)}`));
    L.push("TRANSP:TRANSPARENT", "END:VEVENT");
  };
  for (const t of tasks) {
    if (!t.due) continue;
    ev(`due-${t.uid || t.id}`, t.due, `Due: ${t.course} - ${t.title}`, t.weight != null ? `${t.weight}% of grade` : "");
    const s = plan.starts[t.id];
    if (s) ev(`start-${t.uid || t.id}`, s, `Start: ${t.course} - ${t.title}`, `About ${Math.round(hoursOf(t))} h of work. Planned by Crunchtime so every deadline fits your hours.`);
  }
  L.push("END:VCALENDAR");
  return L.join("\r\n") + "\r\n";
}

/** Smallest daily hours (weekends scaled by the same ratio) that fit every deadline: the flattest possible term. */
export function neededHours(tasks, { from, ratio = 1.5 }) {
  const ok = (h) => Object.keys(buildPlan(tasks, { from, cap: { weekday: h, weekend: h * ratio } }).short).length === 0;
  if (!tasks.some((t) => t.due && t.due > from)) return 0;
  let lo = 0, hi = 1;
  while (!ok(hi)) { hi *= 2; if (hi > 64) return Infinity; }
  for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m; }
  return Math.ceil(hi * 4) / 4;
}
