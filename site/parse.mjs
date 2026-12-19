// Syllabus text -> graded deadlines. Pure functions, no DOM, no network.
// Each found item keeps the exact source line so the student can check it.

const MONTHS = { jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3, may: 4, jun: 5, june: 5,
  jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11 };
const MON = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const WEEKDAYS = { sun: 0, sunday: 0, mon: 1, monday: 1, tue: 2, tues: 2, tuesday: 2, wed: 3, wednesday: 3, thu: 4, thur: 4, thurs: 4, thursday: 4, fri: 5, friday: 5, sat: 6, saturday: 6 };
const WD = "(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)";

export const KINDS = {
  final: { label: "Final exam", hours: 18, typical: 30, lead: 14 },
  midterm: { label: "Exam", hours: 10, typical: 20, lead: 10 },
  quiz: { label: "Quiz", hours: 2, typical: 3, lead: 3 },
  pset: { label: "Assignment", hours: 5, typical: 4, lead: 6 },
  lab: { label: "Lab", hours: 4, typical: 3, lead: 4 },
  project: { label: "Project", hours: 20, typical: 25, lead: 21 },
  paper: { label: "Paper", hours: 12, typical: 15, lead: 14 },
  presentation: { label: "Presentation", hours: 6, typical: 10, lead: 7 },
};

// Order matters: the first rule that matches a segment decides its kind.
const KIND_RULES = [
  ["final", /\bfinal\s+(exam|examination|test|assessment)\b|\bfinals?\b(?!\s*(project|paper|report|presentation|draft|essay|portfolio|version|submission|lab))|\bcumulative exam\b/i],
  ["project", /\b(projects?|capstone|prototype|portfolio|hackathon)\b/i],
  ["presentation", /\b(presentations?|pitch|poster session|poster|oral report)\b/i],
  ["midterm", /\b(mid-?terms?|exam|examination|test|prelim(inary exam)?)\b/i],
  ["quiz", /\bquiz(zes)?\b/i],
  ["paper", /\b(papers?|essays?|reports?|write-?ups?|reflections?|thesis|literature review|lit review|annotated bibliography|memos?|proposals?|drafts?)\b/i],
  ["lab", /\b(labs?|laboratory|practicum)\b/i],
  ["pset", /\b(problem\s*sets?|p-?sets?|ps\s?\d+|homework|hw\s?#?\d*|assignments?|exercises?|worksheets?|module|discussion post|coding challenge)\b/i],
];
// Lines that carry a date but are not graded work.
const SKIP = /\b(no class(es)?|holiday|break|recess|thanksgiving|withdraw(al)?|add\/drop|drop deadline|last day to|office hours?|classes (begin|start|end)|first day of class|reading day|study day|university closed|campus closed|graded and returned|returned|solutions? (posted|released)|released?|posted|available|will be (posted|released)|out\b)/i;
const NOT_GRADED = /\b(participation|attendance|engagement|extra credit|bonus)\b/i;

const pad = (n) => String(n).padStart(2, "0");
export const iso = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export const fromIso = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const addDays = (d, n) => new Date(d.getTime() + n * 864e5);
const valid = (y, m, d) => { const x = new Date(Date.UTC(y, m, d)); return x.getUTCMonth() === m && x.getUTCDate() === d ? x : null; };

// Pick the year so that a month/day lands inside the term window (term start - 45 days .. + 320 days).
function withYear(m, d, y, ctx) {
  if (y) { if (y < 100) y += 2000; return valid(y, m, d); }
  const ref = ctx.termStart ? fromIso(ctx.termStart) : ctx.ref ? fromIso(ctx.ref) : new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1));
  for (const yy of [ref.getUTCFullYear(), ref.getUTCFullYear() + 1, ref.getUTCFullYear() - 1]) {
    const x = valid(yy, m, d);
    if (x && x >= addDays(ref, -45) && x <= addDays(ref, 320)) return x;
  }
  return valid(ref.getUTCFullYear(), m, d);
}

// All explicit dates in a string, in order. Each: {date, index, length, range, week}
export function findDates(s, ctx = {}) {
  const out = [];
  const taken = [];
  const push = (date, m, extra = {}) => {
    if (!date) return;
    const a = m.index, b = m.index + m[0].length;
    if (taken.some(([x, y]) => a < y && b > x)) return;
    taken.push([a, b]); out.push({ date: iso(date), index: a, length: m[0].length, ...extra });
  };
  let m;
  const isoRe = /\b(20\d\d)-(\d{1,2})-(\d{1,2})\b/g;
  while ((m = isoRe.exec(s))) push(valid(+m[1], +m[2] - 1, +m[3]), m);
  // "Oct 14", "October 14th, 2026", "Oct. 14-16", "Oct 30 - Nov 2"
  const md = new RegExp(`\\b${MON}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*[-\u2013/]\\s*(?:${MON}\\.?\\s+)?(\\d{1,2})(?:st|nd|rd|th)?)?(?:,?\\s+(20\\d\\d))?\\b`, "gi");
  while ((m = md.exec(s))) push(withYear(MONTHS[m[1].toLowerCase().replace(".", "")], +m[2], m[5] ? +m[5] : 0, ctx), m, m[4] ? { range: true } : {});
  // "14 Oct", "14th October 2026"
  const dm = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${MON}\\.?(?:,?\\s+(20\\d\\d))?\\b`, "gi");
  while ((m = dm.exec(s))) push(withYear(MONTHS[m[2].toLowerCase()], +m[1], m[3] ? +m[3] : 0, ctx), m);
  // "10/14", "10/14/2026", "10/14-10/16"; day-first when ctx.dayFirst
  const num = /(?<![\d/.])(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?:\s*[-\u2013]\s*\d{1,2}(?:\/\d{1,2})?)?(?![\d/])/g;
  while ((m = num.exec(s))) {
    let a = +m[1], b = +m[2];
    if (ctx.dayFirst || a > 12) [a, b] = [b, a];
    if (a < 1 || a > 12) continue;
    push(withYear(a - 1, b, m[3] ? +m[3] : 0, ctx), m, /[-\u2013]/.test(m[0]) ? { range: true } : {});
  }
  // "Week 7", "Wk 7 Thu", "Week 7 (Thursday)"; resolved against the term start (Monday of week 1)
  const wk = new RegExp(`\\b(?:week|wk)\\.?\\s*(\\d{1,2})\\b(?:[\\s,(:-]*${WD}\\b)?`, "gi");
  while ((m = wk.exec(s))) {
    const n = +m[1]; if (n < 1 || n > 20) continue;
    let day = m[2] ? WEEKDAYS[m[2].toLowerCase()] : null;
    if (day == null) { const w = new RegExp(`\\b${WD}\\b`, "i").exec(s); if (w) day = WEEKDAYS[w[1].toLowerCase()]; }
    const a = m.index, b = a + m[0].length;
    if (taken.some(([x, y]) => a < y && b > x)) continue;
    taken.push([a, b]);
    out.push({ date: null, week: n, weekday: day, index: a, length: m[0].length });
  }
  return out.sort((x, y) => x.index - y.index);
}

const mondayOf = (d) => addDays(d, -((d.getUTCDay() + 6) % 7));
export function resolveWeek(week, weekday, termStart) {
  if (!termStart) return null;
  const mon = mondayOf(fromIso(termStart));
  const off = weekday == null ? 4 : (weekday + 6) % 7; // no weekday given: assume Friday of that week
  return iso(addDays(mon, (week - 1) * 7 + off));
}

export function findWeight(s) {
  const m = /(\d{1,3}(?:\.\d+)?)\s?%/.exec(s);
  if (!m) return null;
  const v = +m[1];
  return v > 0 && v <= 100 ? v : null;
}

const FINAL_EXAM = /\bfinal\s+(exam|examination|test|assessment)\b|\bcumulative exam\b/i;
export function kindOf(s) {
  if (FINAL_EXAM.test(s)) return "final";
  for (const [k, re] of KIND_RULES) {
    if (!re.test(s)) continue;
    // a bare "Final" is the final exam only if nothing else names the work ("Final research paper" is a paper)
    if (k === "final") { const other = KIND_RULES.slice(1).find(([, r]) => r.test(s)); if (other && other[0] !== "midterm") return other[0]; }
    return k;
  }
  // "A3", "HW3", "PS 2" style labels
  if (/\b(a|hw|ps|pa)\s?\d{1,2}\b/i.test(s) && /\bdue\b/i.test(s)) return "pset";
  return null;
}

const NUM_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
// "Problem sets (6) 30%", "Two midterms 40%", "3 quizzes" -> how many items share the weight
function countIn(s) {
  let m = /\((\d{1,2})\)|(?:^|\s)(\d{1,2})\s+(?:mid|exam|quiz|problem|homework|hw|assign|lab|paper|essay|project|present|test|report)/i.exec(s);
  if (m) return +(m[1] || m[2]);
  m = new RegExp(`\\b(${Object.keys(NUM_WORDS).join("|")})\\b`, "i").exec(s);
  return m ? NUM_WORDS[m[1].toLowerCase()] : null;
}

function cleanTitle(seg, dates, kind) {
  let t = seg;
  for (const d of [...dates].sort((a, b) => b.index - a.index)) t = t.slice(0, d.index) + " " + t.slice(d.index + d.length);
  t = t.replace(/\(?\d{1,3}(?:\.\d+)?\s?%\)?/g, " ")
    .replace(/\d{1,2}(:\d\d)?\s*(-\s*\d{1,2}(:\d\d)?\s*)?(am|pm)\b|\d{1,2}:\d\d(\s*-\s*\d{1,2}:\d\d)?/gi, " ")
    .replace(/\b(due|on|by|at|before|in class|in lecture|in seminar|online|submit(ted)?|deadline|out)\b/gi, " ")
    .replace(new RegExp(`\\b${WD}\\b\\.?`, "gi"), " ")
    .replace(/\([\s,;]*\)/g, " ")
    .replace(/^[\s\-\u2013\u2022*:|.,)(]+|[\s\-\u2013\u2022*:|.,(]+$/g, "")
    .replace(/\s{2,}/g, " ").trim();
  if (t.length > 70) t = t.slice(0, 67).replace(/\s\S*$/, "") + "...";
  return t || KINDS[kind].label;
}

export function guessCourse(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 15);
  for (const l of lines) {
    const m = /\b([A-Z]{2,5})[\s-]?(\d{3,4}[A-Z]?)\b/.exec(l);
    if (m) {
      const rest = l.slice(m.index + m[0].length).replace(/^[\s:\-\u2013|.]+/, "").trim();
      return (m[1] + " " + m[2] + (rest && rest.length < 50 ? ": " + rest : "")).slice(0, 60);
    }
  }
  return lines.length ? lines[0].slice(0, 50) : "Course";
}

// If a line says "Week 3 ... Sep 15", use it to pin week 1's Monday.
export function guessTermStart(text, ctx = {}) {
  for (const line of text.split(/\r?\n/)) {
    const ds = findDates(line, ctx);
    const w = ds.find((d) => d.week), a = ds.find((d) => d.date);
    if (w && a) return iso(addDays(mondayOf(fromIso(a.date)), -(w.week - 1) * 7));
  }
  // A schedule table whose first column is the week number: "Week | Date | Topic" then "3 | Feb 9 | ..."
  const lines = text.split(/\r?\n/);
  const hdr = lines.findIndex((l) => /^\s*(week|wk)\b\.?(?!\s*\d)/i.test(l));
  if (hdr >= 0) for (const l of lines.slice(hdr + 1, hdr + 40)) {
    const m = /^\s*(\d{1,2})\s*(?:\||\t| {2,})/.exec(l);
    const d = m && findDates(l.slice(m[0].length), ctx).find((x) => x.date);
    if (m && d && +m[1] >= 1 && +m[1] <= 20) return iso(addDays(mondayOf(fromIso(d.date)), -(+m[1] - 1) * 7));
  }
  const m = /\b(classes|term|semester|instruction)\s+(begin|start)s?\b[^\n]*/i.exec(text);
  if (m) { const d = findDates(m[0], ctx).find((x) => x.date); if (d) return iso(mondayOf(fromIso(d.date))); }
  return null;
}

/**
 * parseSyllabus(text, {termStart?: "YYYY-MM-DD", dayFirst?: bool, ref?: "YYYY-MM-DD"})
 * -> {course, termStart, items:[{id,title,kind,due,weight,weightFrom,line,lineNo,confidence,flags}], categories, skipped}
 */
export function parseSyllabus(text, opts = {}) {
  const ctx = { ...opts };
  if (!ctx.termStart) ctx.termStart = guessTermStart(text, ctx);
  const rawLines = text.replace(/\u00a0/g, " ").split(/\r?\n/);
  const items = [], categories = [], skipped = [];
  let ctxDate = null, ctxLine = -1, section = null;
  rawLines.forEach((raw, lineNo) => {
    const line = raw.trim();
    if (!line) { ctxDate = null; return; }
    const lineDates = findDates(line, ctx);
    // Split table cells; a cell that is only a weight ("35%") belongs to the cell before it.
    const segs = [];
    for (const c of line.split(/\s*(?:;|\||\t| {3,}|\u2022)\s*/).filter(Boolean)) {
      if (segs.length && /^\(?\d{1,3}(\.\d+)?\s?%\)?(\s*each)?$/i.test(c)) segs[segs.length - 1] += " " + c; else segs.push(c);
    }
    // A row's own date applies to every segment in it ("Oct 14 | Quiz 3 | HW4 due")
    const rowDate = lineDates.length ? lineDates[0] : null;
    let found = false;
    segs.forEach((seg) => {
      if (NOT_GRADED.test(seg) && !kindOf(seg.replace(NOT_GRADED, ""))) return;
      let kind = kindOf(seg);
      // "A2 Functions: due 2/8" under an "Assignment calendar" heading
      if (!kind && section && /\bdue\b/i.test(seg) && findDates(seg, ctx).length) kind = section;
      if (!kind) return;
      if (SKIP.test(seg) && !/\bdue\b/i.test(seg)) { if (findDates(seg, ctx).length) skipped.push({ line: raw, lineNo, why: "not graded work" }); return; }
      let ds = findDates(seg, ctx);
      const weight = findWeight(seg);
      let from = "line";
      if (!ds.length && rowDate && segs.length > 1) { ds = [rowDate]; from = "row"; }
      if (!ds.length && ctxDate && lineNo - ctxLine <= 6 && !weight) { ds = [ctxDate]; from = "above"; }
      if (!ds.length) {
        // No date: this is a grading-scheme line like "Problem sets (6) ..... 30%"
        if (weight != null) categories.push({ kind, weight, count: countIn(seg), text: seg, lineNo });
        return;
      }
      // Several dates in one segment usually means "out Oct 1, due Oct 8": take the one after "due" if present, else the last.
      let d = ds[ds.length - 1];
      const dueAt = seg.search(/\bdue\b/i);
      if (ds.length > 1 && dueAt >= 0) d = ds.find((x) => x.index > dueAt) || ds.filter((x) => x.index < dueAt).pop() || d;
      const flags = [];
      let due = d.date;
      if (!due && d.week) { due = resolveWeek(d.week, d.weekday, ctx.termStart); flags.push(due ? "week-based" : "needs-term-start"); }
      if (d.range) flags.push("date-range");
      if (from !== "line") flags.push("date-" + from);
      if (ds.length > 1) flags.push("several-dates");
      const due_ = /\bdue\b/i.test(seg);
      let confidence = (from === "line" || from === "row") && !d.range && !d.week ? (due_ || weight != null || kind === "final" || kind === "midterm" || kind === "quiz" ? "high" : "medium") : "low";
      if (kind === "pset" && !due_ && /\b(assigned|released|out)\b/i.test(seg)) return;
      items.push({ title: cleanTitle(seg, from === "line" ? ds : [], kind), kind, due, week: d.week || null, weekday: d.weekday ?? null, weight, weightFrom: weight != null ? "line" : null, line: raw.trim(), lineNo, confidence, flags });
      found = true;
    });
    if (!lineDates.length && findWeight(line) == null && line.length < 60) { const k = kindOf(line); if (k) section = k; else if (/[:]$|^[A-Z][a-z]+( [a-z]+)*$/.test(line)) section = null; }
    // A line that is (nearly) only a date becomes the date for the lines under it.
    if (!found && lineDates.length && lineDates[0].date) {
      const rest = line.replace(/[^a-z]/gi, " ").replace(new RegExp(`\\b(${MON}|${WD})\\b`, "gi"), "").replace(/\b(week|wk|class|lecture|session)\b/gi, "").trim();
      if (rest.split(/\s+/).filter(Boolean).length <= 3) { ctxDate = lineDates[0]; ctxLine = lineNo; }
    }
  });

  // Dedupe: same kind + same due date -> keep the more confident one.
  const rank = { high: 3, medium: 2, low: 1 };
  const uniq = [];
  for (const it of items) {
    const j = uniq.findIndex((u) => u.kind === it.kind && u.due === it.due && it.due && (u.title.toLowerCase() === it.title.toLowerCase() || u.lineNo === it.lineNo || u.kind === "final"));
    if (j < 0) uniq.push(it);
    else if (rank[it.confidence] > rank[uniq[j].confidence]) uniq[j] = it;
  }
  assignWeights(uniq, categories);
  uniq.sort((a, b) => (a.due || "9").localeCompare(b.due || "9") || a.lineNo - b.lineNo);
  uniq.forEach((it, i) => (it.id = "i" + i));
  return { course: guessCourse(text), termStart: ctx.termStart || null, items: uniq, categories, skipped };
}

// Grading-scheme lines give weight to dated items of the same kind.
// Each item goes to the category whose words it shares most ("Short essay 2" -> "Two short essays ..."),
// then a category's weight is split equally, unless it says "each".
const STOP = new Set(["the", "and", "for", "your", "with", "each", "due", "exam", "words"]);
const stems = (s) => new Set((s.toLowerCase().match(/[a-z]{3,}/g) || []).filter((w) => !STOP.has(w)).map((w) => w.slice(0, 5)));
export function assignWeights(items, categories) {
  const groups = new Map();
  for (const it of items) {
    if (it.weight != null) continue;
    const cats = categories.filter((c) => c.kind === it.kind);
    if (!cats.length) continue;
    const ts = stems(it.title), num = /(\d)/.exec(it.title);
    let best = cats[0], score = -1;
    cats.forEach((c, k) => {
      const cs = stems(c.text);
      const hit = [...ts].filter((w) => cs.has(w)).length;
      let sc = hit * 2 - 0.1 * (cs.size - hit);
      if (num && new RegExp(`\\b${num[1]}\\b`).test(c.text.replace(/\d+%/g, ""))) sc += 3;
      if (sc > score) { score = sc; best = c; }
    });
    if (!groups.has(best)) groups.set(best, []);
    groups.get(best).push(it);
  }
  for (const [c, its] of groups) {
    const each = /\beach\b/i.test(c.text);
    its.forEach((i) => {
      i.weight = each ? c.weight : round1(c.weight / its.length);
      i.weightFrom = each ? `grading: ${c.weight}% each` : its.length > 1 ? `grading: ${c.weight}% / ${its.length}` : `grading: ${c.weight}%`;
    });
  }
}
const round1 = (x) => Math.round(x * 10) / 10;
