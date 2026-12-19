// Syllabus text -> graded deadlines. Pure functions, no DOM, no network.
// Each found item keeps the exact source line so the student can check it.
// English and Korean syllabi.

const MONTHS = { jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3, may: 4, jun: 5, june: 5,
  jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11 };
const MON = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const WEEKDAYS = { sun: 0, sunday: 0, mon: 1, monday: 1, tue: 2, tues: 2, tuesday: 2, wed: 3, wednesday: 3, thu: 4, thur: 4, thurs: 4, thursday: 4, fri: 5, friday: 5, sat: 6, saturday: 6,
  "일": 0, "월": 1, "화": 2, "수": 3, "목": 4, "금": 5, "토": 6 };
const WD = "(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)";
const WD_PLURAL = "(sundays?|mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?)";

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

const NOT_FINAL = "(?!\\s*(project|paper|report|presentation|draft|essay|portfolio|version|submission|lab|grade|mark|course grade|score|letter grade|average|exam period))";
// Order matters: the first rule that matches a segment decides its kind.
// Korean words have no \b word boundary in JS regex, so they are listed without it.
const KIND_RULES = [
  ["final", new RegExp(`\\bfinals?\\b${NOT_FINAL}|\\bcumulative exam\\b|기말\\s*(고사|시험|평가)?`, "i")],
  ["pset", /\b(homeworks?|problem\s*sets?|p-?sets?|hw\s?#?\d+)\b|과제|숙제/i],
  ["presentation", /\b(presentations?|pitch|poster session|poster|oral report)\b|발표/i],
  ["project", /\b(projects?|capstone|prototype|portfolio|hackathon|play\s?tests?)\b|프로젝트/i],
  ["midterm", /\b(mid-?terms?|exams?|examination|tests?|prelim(inary exam)?)\b|중간\s*(고사|시험|평가)?|시험/i],
  ["quiz", /\bquiz(zes)?\b|퀴즈|쪽지\s*시험/i],
  ["lab", /\blab(oratory)?\s+(reports?|write-?ups?|notebooks?)\b|실험\s*(보고서|레포트|리포트)/i],
  ["paper", /\b(papers?|essays?|reports?|write-?ups?|reflections?|thesis|literature review|lit review|annotated bibliography|memos?|proposals?|drafts?|reading responses?|response papers?)\b|보고서|레포트|리포트|에세이|소논문|논문/i],
  ["lab", /\b(labs?|laboratory|practicum)\b|실험|실습/i],
  ["pset", /\b(problem\s*sets?|p-?sets?|ps\s?\d+|homeworks?|hw\s?#?\d*|assignments?|exercises?|worksheets?|discussion posts?|discussions?\s*(?:board|forum|#?\d+)|coding challenges?|course\s?work|assessment\s+\d+|assessment task|deliverables?|milestones?|checkpoints?)\b|과제|숙제/i],
];
// Lines that carry a date but are not graded work.
const SKIP = /\b(will be (on|covered)|(exam|midterm|final) review|review sessions?|covers? chapters?|material for|topics? for|review for|prepare for|no (homework|quiz|lab|assignment|class|lecture|exam)s?\b|(exam|examination|review|study) (week|period)|requisites?|prepare for|no class(es)?|holiday|(?<!\b(?:before|after|until|following)\s(?:the\s)?(?:spring\s|fall\s|winter\s|reading\s|mid-?term\s)?)break|recess|thanksgiving|withdraw(al)?|add\/drop|drop deadline|last day to|office hours?|classes (begin|start|end)|first day of class|reading day|study day|university closed|campus closed|graded and returned|returned|solutions? (posted|released)|released?|posted|available|will be (posted|released)|opens?|out\b(?!\s+of\b)|discussion of|guidelines|groups? (formed|assigned)|form (your )?(groups|teams)|teams? (formed|assigned)|team formation|overview of|introduction to|intro to|feedback (will be )?(given|provided)|results? (released|available))|휴강|공휴일|보강/i;
const POLICY = /\b(late (policy|penalty|penalties|submissions?|work|assignments?) (policy|will|are|is|may|lose|receive|-)|late work\b.*%|late policy|penalt(y|ies)|deduct(ed|ion)?|% off|per day (late|after)|each day (late|after)|grace period|extensions?\s+(policy|are|will|may|must|can)|regrade requests?|academic (integrity|honesty|misconduct))\b/i;
const EXCEPT = /\b(except|excluding|other than|but not|apart from)\b.*$|\bno \w+ (during|in|on) .*$/i;
const NOT_GRADED = /\b(participation|attendance|engagement|extra credit|bonus|ungraded|not graded|no credit|practice|optional|self-check|for practice)\b|출석|참여도?/i;
const DUE = /\b(due|submit(?:ted|ting)?|submission|deadline|hand(?:ed)? in|turn(?:ed)? in|closes?)\b|마감|제출/i;

// "thirty percent", "40 per cent", "Problem sets .......... 25" -> "30%", "40%", "Problem sets 25%"
const UNITS = { five: 5, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const SMALL = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
const ORD = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth"];
const ordNum = (w) => { w = w.toLowerCase().replace(/\s+/g, "-"); const i = ORD.indexOf(w); if (i >= 0) return i + 1; if (w === "thirtieth") return 30; if (w === "thirty-first") return 31;
  const m = /^twenty-(.+)$/.exec(w); const j = m ? ORD.indexOf(m[1]) : -1; return j >= 0 && j < 9 ? 21 + j : null; };
const ORD_RE = "((?:twenty[\\s-])?(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth)|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|seventeenth|eighteenth|nineteenth|twentieth|thirtieth|thirty[\\s-]first)";
const FRAC = { fifth: 20, quarter: 25, third: 33.3, tenth: 10, half: 50 };
// "Labs 4 x 50 pts = 200; Midterm 150 pts; Final 250 pts; Project 200 pts" -> each piece as a share of the total (or of "Total 800")
function pointsToPercent(text) {
  const lines = text.split("\n");
  const pieces = [];
  lines.forEach((l, i) => l.split(/;/).forEach((p, j) => {
    if (/%/.test(p) || !/[a-z]{3}/i.test(p) || /\btotal\b/i.test(p)) return;
    const m = /=\s*(\d{2,4})\s*(?:pts|points)?\s*$/i.exec(p.trim()) || /(\d{1,4})\s*(?:pts|points)\b(?!.*\d\s*(?:pts|points))/i.exec(p);
    if (m) pieces.push({ i, j, n: +m[1], m: m[0] });
  }));
  if (pieces.length < 3) return text;
  const tm = /\btotal\b[^\n\d]{0,20}(\d{3,4})\s*(?:pts|points)?/i.exec(text);
  const sum = pieces.reduce((a, p) => a + p.n, 0), total = tm ? +tm[1] : sum;
  if (total < 50 || sum > total * 1.05) return text;
  const out = lines.map((l) => l.split(/;/));
  for (const p of pieces) out[p.i][p.j] = out[p.i][p.j].replace(p.m, `${p.m} (${Math.round((p.n / total) * 1000) / 10}%)`);
  return out.map((parts) => parts.join(";")).join("\n");
}
// CSV with a "Weight" column: "HW1,1/11,1/18,5" -> the 5 is a percent
function csvWeights(text) {
  let col = -1;
  return text.split("\n").map((l) => {
    const cells = l.split(",");
    if (cells.length < 3 || /,\s/.test(l)) { col = -1; return l; }
    const h = cells.findIndex((c) => /^\s*(weight|percent(age)?|%|% of grade|worth)\s*$/i.test(c));
    if (h >= 0) { col = h; return l; }
    if (col >= 0 && /^\s*\d{1,2}(\.\d+)?\s*$/.test(cells[col] || "")) cells[col] = cells[col].trim() + "%";
    return cells.join(",");
  }).join("\n");
}
export function normalizeWeights(text) {
  return pointsToPercent(csvWeights(text))
    // "the nineteenth of February" -> "19 of February", "February the nineteenth" -> "February 19"
    .replace(new RegExp(`\\b${ORD_RE}[ \\t]+of[ \\t]+(?=${MON}\\b)`, "gi"), (m, w) => (ordNum(w) ? `${ordNum(w)} of ` : m))
    .replace(new RegExp(`\\b${MON}[ \\t]+(?:the[ \\t]+)?${ORD_RE}\\b`, "gi"), (m, mon, w) => (ordNum(w) ? `${mon} ${ordNum(w)}` : m))
    // "one-fifth of your grade" -> "20%"
    .replace(/\b(?:(?:one|a)[ \t-])?(fifth|quarter|third|tenth|half)[ \t]+of[ \t]+(?:the|your)[ \t]+(?:final[ \t]+|course[ \t]+|overall[ \t]+|total[ \t]+)?(?:grade|mark)\b/gi, (m, f) => `${FRAC[f.toLowerCase()]}%`)
    .replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|ten|fifteen|five)(?:[\s-](one|two|three|four|five|six|seven|eight|nine))?\s*(?:per\s?cent|percent)\b/gi,
      (_, a, b) => `${UNITS[a.toLowerCase()] + (b ? SMALL[b.toLowerCase()] : 0)}%`)
    .replace(/(\d{1,3}(?:\.\d+)?)\s*(?:per\s?cent|percent|pct)\b/gi, "$1%")
    .replace(/\b(\d{1,2})\s*(?:pts|points)\s+(?:out\s+)?of\s+(?:the\s+)?100\b(?:\s+(?:pts|points))?/gi, "$1%")
    // a dotted leader ending in a bare number is a grading line ("Midterm examination ..... 25")
    .replace(/^(\s*[A-Za-z][^\n]*?\S)\s*\.{4,}\s*(\d{1,2}(?:\.\d+)?)\s*$/gm, (m, a, n) => (+n > 0 && +n <= 60 ? `${a} ${n}%` : m));
}

// a line that talks about a day we could not turn into a date
const LOOKS_DATED = new RegExp(`\\b${MON}\\b|\\b\\d{1,2}(st|nd|rd|th)\\b|\\b${WD}\\b|\\b(weeks?|days?)\\s+(after|before|later)\\b|\\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\\s+week\\b|\\b(finals?|exam|reading|study)\\s+(week|period)\\b|\\b(last|first)\\s+(day|week)\\s+of\\b`, "i");
const singular = (t) => t.replace(/zzes$/i, "z").replace(/([^aeiou])ies$/i, "$1y").replace(/([^s])s$/i, "$1");
const pad = (n) => String(n).padStart(2, "0");
export const iso = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export const fromIso = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const addDays = (d, n) => new Date(d.getTime() + n * 864e5);
const valid = (y, m, d) => { const x = new Date(Date.UTC(y, m, d)); return x.getUTCMonth() === m && x.getUTCDate() === d ? x : null; };
// No year anywhere in the syllabus: the dates are most likely this term or the next one, so the window starts ~4 months ago.
const today = (ctx) => (ctx.today ? fromIso(ctx.today) : new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate())));
const refOf = (ctx) => (ctx.termStart ? fromIso(ctx.termStart) : ctx.ref ? fromIso(ctx.ref) : addDays(today(ctx), -75));

// Pick the year so that a month/day lands inside the term window (term start - 45 days .. + 320 days).
function withYear(m, d, y, ctx) {
  if (y) { if (y < 100) y += 2000; return valid(y, m, d); }
  const ref = refOf(ctx);
  for (const yy of [ref.getUTCFullYear(), ref.getUTCFullYear() + 1, ref.getUTCFullYear() - 1]) {
    const x = valid(yy, m, d);
    if (x && x >= addDays(ref, -45) && x <= addDays(ref, 320)) return x;
  }
  return valid(ref.getUTCFullYear(), m, d);
}

// All explicit dates in a string, in order. Each: {date, index, length, range?, week?}
export function findDates(s, ctx = {}) {
  const out = [];
  const taken = [];
  const free = (a, b) => !taken.some(([x, y]) => a < y && b > x);
  const push = (date, m, extra = {}) => {
    if (!date) return;
    const a = m.index, b = m.index + m[0].length;
    if (!free(a, b)) return;
    taken.push([a, b]); out.push({ date: iso(date), index: a, length: m[0].length, ...extra });
  };
  let m;
  // Korean: "2027년 4월 22일", "4월 22일(목)"
  const ko = /(?:(20\d\d)\s*년\s*)?(\d{1,2})\s*월\s*(\d{1,2})\s*일(?:\s*\(?[일월화수목금토]\)?)?(?:\s*[~\-\u2013]\s*(?:\d{1,2}\s*월\s*)?\d{1,2}\s*일)?/g;
  while ((m = ko.exec(s))) push(withYear(+m[2] - 1, +m[3], m[1] ? +m[1] : 0, ctx), m, /[~\-\u2013]/.test(m[0]) ? { range: true } : {});
  const isoRe = /\b(20\d\d)[-./](\d{1,2})[-./](\d{1,2})\b/g;
  while ((m = isoRe.exec(s))) push(valid(+m[1], +m[2] - 1, +m[3]), m);
  // "9.21.26", "21.09.2026", "23-3-25": always with a year, so section numbers like 3.15 are not read as dates
  const dotted = /(?<![\d.\-])(\d{1,2})[.\-](\d{1,2})[.\-](\d{2}|20\d\d)(?![\d.\-]?\d)/g;
  while ((m = dotted.exec(s))) {
    let a = +m[1], b = +m[2];
    if (ctx.dayFirst ? b <= 12 : a > 12) [a, b] = [b, a];
    if (a < 1 || a > 12) continue;
    push(valid(+m[3] < 100 ? 2000 + +m[3] : +m[3], a - 1, b), m);
  }
  // "Oct 14", "October 14th, 2026", "Oct. 14-16", "Oct 30 - Nov 2"
  const md = new RegExp(`\\b${MON}\\.?\\s+(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?(?!\\d|:\\d)(?:\\s*(?:[-\u2013/]|\\bto\\b|\\bthrough\\b|\\bthru\\b)\\s*(?:${MON}\\.?\\s+)?(\\d{1,2})(?:st|nd|rd|th)?(?!\\d|:\\d))?(?:,?\\s+(20\\d\\d))?\\b`, "gi");
  while ((m = md.exec(s))) {
    const y = m[5] ? +m[5] : 0, a = withYear(MONTHS[m[1].toLowerCase().replace(".", "")], +m[2], y, ctx);
    let end = null;
    if (m[4] && a) { const em = m[3] ? MONTHS[m[3].toLowerCase().replace(".", "")] : a.getUTCMonth(); end = valid(a.getUTCFullYear() + (em < a.getUTCMonth() ? 1 : 0), em, +m[4]); }
    push(a, m, m[4] ? { range: true, end: end ? iso(end) : null } : {});
  }
  // "14 Oct", "14th October 2026"
  const dm = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MON}\\.?(?:,?\\s+(20\\d\\d))?\\b`, "gi");
  while ((m = dm.exec(s))) push(withYear(MONTHS[m[2].toLowerCase()], +m[1], m[3] ? +m[3] : 0, ctx), m);
  // "10/14", "10/14/2026", "10/14-10/16"; day-first when ctx.dayFirst
  const num = /(?<![\d/.])(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?:\s*[-\u2013]\s*\d{1,2}(?:\/\d{1,2})?)?(?![\d/]|\.\d|\s*(?:of\b|grade|letter|points?\b|pts\b|credit|marks?\b))/g;
  while ((m = num.exec(s))) {
    let a = +m[1], b = +m[2];
    if (ctx.dayFirst ? b <= 12 : a > 12) [a, b] = [b, a];
    if (a < 1 || a > 12) continue;
    push(withYear(a - 1, b, m[3] ? +m[3] : 0, ctx), m, /[-\u2013]/.test(m[0]) ? { range: true } : {});
  }
  // "released Feb 3; due Wednesday the 10th": a bare day number takes the month of the date before it
  const bare = new RegExp(`\\b(?:${WD},?\\s+)?the\\s+(\\d{1,2})(?:st|nd|rd|th)\\b(?!\\s+(?:of|week|day|class|lecture)\\b)`, "gi");
  while ((m = bare.exec(s))) {
    const prev = out.filter((x) => x.date && x.index < m.index).pop();
    if (!prev) continue;
    const p = fromIso(prev.date), day = +m[2];
    let dt = valid(p.getUTCFullYear(), p.getUTCMonth(), day);
    if (dt && day < p.getUTCDate()) dt = valid(p.getUTCFullYear() + (p.getUTCMonth() === 11 ? 1 : 0), (p.getUTCMonth() + 1) % 12, day);
    push(dt, m);
  }
  // "Week 7", "Wk 7 Thu", "Week 7 (Thursday)", "7주차"; resolved against the term start (Monday of week 1)
  const wk = new RegExp(`\\b(?:week|wk)\\.?\\s*(\\d{1,2})\\b(?:[\\s,(:-]*${WD}\\b)?|(\\d{1,2})\\s*주\\s*차`, "gi");
  while ((m = wk.exec(s))) {
    const n = +(m[1] || m[3]); if (n < 1 || n > 20) continue;
    let day = m[2] ? WEEKDAYS[m[2].toLowerCase().slice(0, 3)] ?? WEEKDAYS[m[2].toLowerCase()] : null;
    if (day == null) { const w = new RegExp(`\\b${WD}\\b`, "i").exec(s); if (w) day = WEEKDAYS[w[1].toLowerCase()]; }
    if (!free(m.index, m.index + m[0].length)) continue;
    taken.push([m.index, m.index + m[0].length]);
    out.push({ date: null, week: n, weekday: day, index: m.index, length: m[0].length });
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
const countWeights = (s) => (s.match(/\d{1,3}(?:\.\d+)?\s?%/g) || []).length;

export function kindOf(s) {
  if (/\bfinal\s+(exam|examination|test|assessment)\b/i.test(s)) return "final";
  for (const [k, re] of KIND_RULES) {
    if (!re.test(s)) continue;
    // a bare "Final" is the final exam only if nothing else names the work ("Final research paper" is a paper)
    if (k === "final") { const other = KIND_RULES.slice(1).find(([, r]) => r.test(s)); if (other && other[0] !== "midterm") return other[0]; }
    return k;
  }
  // "A3", "HW3", "PS 2" style labels
  if (/\b(a|hw|ps|pa)\s?\d{1,2}\b/i.test(s) && DUE.test(s)) return "pset";
  return null;
}

const NUM_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
// "Problem sets (6) 30%", "Two midterms 40%", "3 quizzes" -> how many items share the weight
function countIn(s) {
  let m = /\((\d{1,2})(?:\)|,(?!\d)|\s+(?:total|items|in total))|(?:^|\s)(\d{1,2})\s+(?:x\s+|×\s*)?(?:\d+\s*(?:pts|points)\s*)?(?:mid|exam|quiz|problem|homework|hw|assign|lab|paper|essay|project|present|test|report)|\b(?:labs?|quizz?e?s?|homeworks?|assignments?|problem sets?|essays?|papers?|reports?|exams?|tests?)\s+(\d{1,2})\s*(?:x|×)/i.exec(s);
  if (m) return +(m[1] || m[2] || m[3]);
  m = new RegExp(`\\b(${Object.keys(NUM_WORDS).join("|")})\\b`, "i").exec(s);
  return m ? NUM_WORDS[m[1].toLowerCase()] : null;
}

// A short name for a sentence like "The midterm will be held on Thursday, March 4th." -> "Midterm"
function shortTitle(seg, kind) {
  const re = KIND_RULES.find(([k]) => k === kind)?.[1];
  const m = re && new RegExp(`(?:\\b(?:final|short|research|reading|take-home|in-class|online|group|lab|course|term)\\s+)*(?:${re.source})(?:\\s*(?:#|no\\.?)?\\s*\\d{1,2}\\b(?!\\s?%|\\.\\d))?`, "i").exec(seg);
  if (!m) return KINDS[kind].label;
  const t = m[0].trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}
function cleanTitle(seg, dates, kind) {
  let t = seg;
  for (const d of [...dates].sort((a, b) => b.index - a.index)) t = t.slice(0, d.index) + " " + t.slice(d.index + d.length);
  t = t.replace(/\((?:worth|counts?|weighted|weight)[^)]*\)/gi, " ").replace(/\.{3,}/g, " ").replace(/\(?\d{1,3}(?:\.\d+)?\s?%\)?/g, " ")
    .replace(/\d{1,2}(:\d\d)?\s*([-\u2013]\s*\d{1,2}(:\d\d)?\s*)?(am|pm|a\.m\.|p\.m\.)(?![a-z])|\d{1,2}:\d\d(\s*[-\u2013]\s*\d{1,2}:\d\d)?/gi, " ")
    .replace(/\b(the\s+)?(last|first|final)\s+(day|week)\s+of\s+(classes|class|term|semester|lectures?)\b/gi, " ")
    .replace(/\b(week of|noon|midnight|end of day|eod|11:59\s*pm?|handed in|turned in|(?:at\s+)?(?:the\s+)?(?:start|beginning|end) of (?:lecture|class|section))\b/gi, " ").replace(/\bfrom\s*$|\bfrom\s+(?=[,;)]|$)/gi, " ")
    .replace(/\b(the (friday|monday|tuesday|wednesday|thursday|saturday|sunday) of)\b/gi, " ").replace(/\b(due|on|by|at|before|in class|in lecture|in seminar|online|submit(ted)?|deadline|out|assigned|released|posted|is|are|will be)\b/gi, " ")
    .replace(/마감|제출|까지/g, " ")
    .replace(new RegExp(`\\b${WD}\\b\\.?`, "gi"), " ")
    .replace(/\([\s,;:]*\)|\(\s*[일월화수목금토]\s*\)/g, " ")
    .replace(/[\s:,;]+(?=[:,;)])/g, "")
    .replace(/\b(the|of|a)\s*$/i, "")
    .replace(/^[\s\-\u2013\u2014\u2022*:|.,)(]+|[\s\-\u2013\u2014\u2022*:;|.,(]+$/g, "")
    .replace(/\s{2,}/g, " ").trim().replace(/(\s+(the|of|a|on|by|end|start|beginning|worth|counts?))+$/i, "").replace(/^(end|start|beginning)$/i, "");
  // Prose ("The midterm will be held ...") or leftovers: use the work's own name instead.
  if (!t || t.split(" ").length > 8 || /^(the|this|your|all|each|there|we|you|students?|it)\b/i.test(t) || !/[a-z가-힣]{2}/i.test(t)) return shortTitle(seg, kind);
  if (t.length > 70) t = t.slice(0, 67).replace(/\s\S*$/, "") + "...";
  return t;
}

export function guessCourse(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 15);
  for (const l of lines) {
    const m = /\b(?!(?:FALL|SPRING|WINTER|SUMMER|TERM|YEAR|WEEK|ROOM|UNIT|PAGE)\b)([A-Z]{2,5})[\s-]?(\d{3,4}[A-Z]{0,2}|\d{1,2}[A-Z]{1,2})\b/.exec(l);
    if (m) {
      const rest = l.slice(m.index + m[0].length).replace(/^[\s:\-\u2013\u2014|.]+/, "").split(/\s{2,}|\s[|\u2013\u2014-]\s|,\s*(?=(?:spring|summer|fall|autumn|winter)\b)/i)[0].replace(/\b(spring|summer|fall|autumn|winter)\s*(?:term|semester|quarter)?\s*'?\d{2,4}\b.*$/i, "").replace(/^[\s:\-\u2013|.()]+|[\s:\-\u2013|.(]+$/g, "").trim();
      return (m[1] + " " + m[2] + (rest && rest.length < 50 && /[a-z가-힣]{2}/i.test(rest) ? ": " + rest : "")).slice(0, 60);
    }
  }
  const ko = lines.map((l) => /(?:과목명|교과목명|강좌명)\s*[:：]?\s*(.+)/.exec(l)).find(Boolean);
  if (ko) return ko[1].slice(0, 50);
  const plain = lines.find((l) => !/^(week|wk)\b/i.test(l) && !findDates(l).length);
  return plain ? plain.slice(0, 50) : "Course";
}

// When the term start is not known yet: guess the year from "Fall 2025", "2027학년도 1학기", or the first written year.
export function guessRef(text) {
  let m = /\b(spring|summer|fall|autumn|winter)\s*(?:term|semester|quarter|session)?\s*'?(20\d\d)\b/i.exec(text) || /\b(20\d\d)\s*(spring|summer|fall|autumn|winter)\b/i.exec(text);
  if (m) {
    const season = (isNaN(m[1]) ? m[1] : m[2]).toLowerCase(), y = +(isNaN(m[1]) ? m[2] : m[1]);
    const md = { winter: "01-05", spring: "01-15", summer: "06-01", fall: "08-20", autumn: "08-20" }[season];
    return `${y}-${md}`;
  }
  // "2026/27, semester 2", "Academic year 2026-2027, Term 1"
  m = /\b(20\d\d)\s*[/\-\u2013]\s*(?:20)?(\d\d)\b/.exec(text);
  if (m && (+m[2] === (+m[1] + 1) % 100)) {
    const second = /\b(semest(?:er|re)|term|trimest(?:er|re)|s)\s*(2|ii|two|3)\b|\b(second|2nd|spring|lent|hilary|easter)\s+(semester|term)\b|\bspring\b/i.test(text);
    return second ? `${+m[1] + 1}-01-15` : `${m[1]}-08-20`;
  }
  m = /(20\d\d)\s*(?:학년도|년)?\s*[-\s]?\s*([12])\s*학기/.exec(text);
  if (m) return `${m[1]}-${m[2] === "1" ? "03-01" : "08-25"}`;
  const ys = (text.match(/\b20\d\d\b/g) || []).map(Number).filter((y) => y >= 2015 && y <= 2040);
  if (ys.length) { const cnt = {}; ys.forEach((y) => (cnt[y] = (cnt[y] || 0) + 1)); const y = +Object.entries(cnt).sort((a, b) => b[1] - a[1])[0][0]; return `${y}-01-01`; }
  return null;
}

// Day/month order: "13/02" can only be day-first, "02/13" only month-first. Majority wins; default month-first.
export function guessDayFirst(text) {
  let df = 0, mf = 0;
  for (const m of text.matchAll(/(?<![\d/.])(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?(?![\d/])|(?<![\d.\-])(\d{1,2})\.(\d{1,2})\.(?:\d{2}|20\d\d)(?![\d.]?\d)/g)) {
    const a = +(m[1] || m[3]), b = +(m[2] || m[4]);
    if (a > 12 && b <= 12) df++; else if (b > 12 && a <= 12) mf++;
  }
  if (/\b\d{1,2}\/\d{1,2}\/\d{4}\b/.test(text) && df === mf && /\b(australia|united kingdom|\buk\b|nsw|victoria|queensland|new zealand)\b/i.test(text)) return true;
  return df > mf;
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
  const m = /\b(classes|term|semester|session|instruction|teaching|lectures?)\b[^\n]{0,30}?\b(begin|start|commence)s?\b[^\n]*|\bfirst (?:day of )?(?:class|classes|lecture|meeting|session)\b[^\n]*|개강[^\n]*/i.exec(text);
  if (m) { const d = findDates(m[0], ctx).find((x) => x.date); if (d) return iso(mondayOf(fromIso(d.date))); }
  // a class schedule whose first row is "Mon 1/25 intro": that is week 1
  const first = lines.map((l) => new RegExp(`^\\s*${WD}\\.?,?\\s+`, "i").exec(l) && findDates(l, ctx)[0]).find((d) => d && d.date && d.index < 12);
  if (first) return iso(mondayOf(fromIso(first.date)));
  return null;
}

// Split a line into cells and sentences; a cell that is only a weight ("35%") belongs to the cell before it.
function segmentsOf(line, ctx) {
  const cells = [];
  // "released Feb 3; due Wednesday the 10th" stays one piece: the due part needs the date before it
  const csv = (line.match(/,/g) || []).length >= 2 && !/,\s/.test(line);
  for (const c of line.split(csv ? /\s*,\s*/ : /\s*(?:;(?!\s*(?:due|submit|deadline)\b)|\||\t| {3,}|\u2022)\s*/).filter(Boolean)) {
    if (cells.length && /^\(?\d{1,3}(\.\d+)?\s?%\)?(\s*each)?$/i.test(c)) cells[cells.length - 1] += " " + c; else cells.push(c);
  }
  const out = [];
  const undated = (x) => findDates(x, ctx).reduceRight((t, d) => t.slice(0, d.index) + " " + t.slice(d.index + d.length), x);
  for (let k = cells.length - 1; k >= 0; k--) {
    const parts = cells[k].length <= 60 ? cells[k].split(/\s*[,&]\s*/) : [];
    if (parts.length > 1 && parts.every((x) => kindOf(x)) && (new Set(parts.map(kindOf)).size > 1 || (parts.every((x) => numOf(undated(x))) && new Set(parts.map((x) => numOf(undated(x)))).size === parts.length))) cells.splice(k, 1, ...parts);
  }
  for (const c of cells) {
    // prose: one sentence at a time
    const sents = c.length > 60 ? c.split(/(?<=[a-z0-9)A-Z][.!?])\s+(?=[A-Z])/) : [c];
    for (const s of sents) {
      // a grading line with several weights and no date: "Midterm exam 25%, Final exam 35%, Homework 20%"
      if (countWeights(s) >= 2 && !findDates(s, ctx).length) { out.push(...s.split(/,\s*|\s+and\s+|\s*\+\s*/).filter((x) => x.trim())); continue; }
      // two deadlines in one sentence: "Project proposal due 3/2, Project final due 4/27", "the midterm is Oct 5 and the final is Dec 10"
      const parts = findDates(s, ctx).length >= 2 ? s.split(/\s*[,;]\s*(?:and\s+)?|\s+and\s+/).filter((x) => x.trim()) : [];
      if (parts.length > 1 && parts.every((x) => kindOf(x) && findDates(x, ctx).length)) out.push(...parts);
      else out.push(s);
    }
  }
  out.cells = cells.length;
  return out;
}

/**
 * parseSyllabus(text, {termStart?: "YYYY-MM-DD", dayFirst?: bool, ref?: "YYYY-MM-DD"})
 * -> {course, termStart, dayFirst, items:[{id,title,kind,due,weight,weightFrom,line,lineNo,confidence,flags}], categories, skipped, unmatched}
 */
export function parseSyllabus(text, opts = {}) {
  text = normalizeWeights(String(text || "").replace(/\u00a0/g, " ").replace(/[\u2018\u2019]/g, "'"));
  const ctx = { ...opts };
  if (ctx.dayFirst == null) ctx.dayFirst = guessDayFirst(text);
  if (!ctx.termStart && !ctx.ref) ctx.ref = guessRef(text) || undefined;
  if (!ctx.termStart) ctx.termStart = guessTermStart(text, ctx);
  // Tables copied from web pages sometimes put each cell on its own line ("| Essay 1", "| 21/11/2025", "| 50%"):
  // join each run of such lines back into one row.
  // A full row ("| Exam 1 | Thu 10/1 | 20% |") stays a row of its own.
  const rawLines = [];
  const oneCell = (l) => /^\s*\|[^|]*\|?\s*$/.test(l) && !/^\s*\|\s*\|?\s*$/.test(l);
  let joining = false;
  for (const l of text.split(/\r?\n/)) {
    if (oneCell(l) && joining) rawLines[rawLines.length - 1] += " " + l.trim();
    else { rawLines.push(l); joining = oneCell(l); }
  }
  const items = [], categories = [], skipped = [], repeats = [], unused = [], unreadable = [];
  let ctxDate = null, ctxLine = -1, section = null;
  rawLines.forEach((raw, lineNo) => {
    const line = raw.trim();
    if (!line) { if (lineNo - ctxLine > 1) ctxDate = null; return; }
    const lineDates = findDates(line, ctx);
    const segs = segmentsOf(line, ctx);
    // A row's own date applies to every cell in it ("Oct 14 | Quiz 3 | HW4 due")
    // assigned/due columns: the last date in the row is the due date
    const rowDate = lineDates.length ? lineDates[lineDates.length - 1] : null;
    const wLine = line.split(/;/).filter((x) => !POLICY.test(x) && !/-\s?\d+\s?%|%\s*\/\s*day|per day/i.test(x)).join(";");
    const rowWeight = countWeights(wLine) === 1 ? findWeight(wLine) : null;
    let found = 0;
    // "Coursework | Essay 1 Final Essay | 21/11/2025": a one- or two-word type cell gives way to a cell that names the work
    const cellKinds = segs.map((x) => kindOf(x));
    const typeCell = (x, k) => k && /^(course\s?work|assessments?|assignments?|written( work)?|components?|category|type|task)$/i.test(x.trim()) && cellKinds.filter(Boolean).length > 1;
    segs.forEach((seg, si) => {
      if (typeCell(seg, cellKinds[si]) || /^(finals?|exams?|examination|review|study|reading)\s+(week|period|days?)$/i.test(seg.trim())) return;
      if (NOT_GRADED.test(seg) && !kindOf(seg.replace(new RegExp(NOT_GRADED.source, "gi"), ""))) return;
      if (/\b(ungraded|not graded|no credit|optional|practice)\b/i.test(seg)) return;
      // course policy, not a deadline: "Late policy: 10% off per day after the deadline of Oct 1"
      if (POLICY.test(seg)) { if (findDates(seg, ctx).length) skipped.push({ line: raw, lineNo, why: "policy" }); return; }
      // "Quizzes every Thursday except midterm weeks": the work is the quiz, not the midterm
      let kind = kindOf(seg.replace(EXCEPT, ""));
      // "Essay #1 draft due 9.21; final version due 9.28": the second part is the same work
      let inherit = null;
      if (!kind && si > 0 && cellKinds[si - 1] && DUE.test(seg) && findDates(seg, ctx).length) { kind = cellKinds[si - 1]; inherit = segs[si - 1]; }
      if (kind === "final" && si > 0 && cellKinds[si - 1] && cellKinds[si - 1] !== "final" && /\bdrafts?\b/i.test(segs[si - 1]) && /^\s*(?:and\s+)?(?:the\s+)?final\b(?!\s+(exam|examination|test|assessment))/i.test(seg)) { kind = cellKinds[si - 1]; inherit = segs[si - 1]; }
      // "A2 Functions: due 2/8" under an "Assignment calendar" heading
      if (!kind && section && DUE.test(seg) && findDates(seg, ctx).length) kind = section;
      if (!kind) return;
      if (SKIP.test(seg) && !DUE.test(seg) && findWeight(seg) == null) { if (findDates(seg, ctx).length) skipped.push({ line: raw, lineNo, why: "not graded work" }); return; }
      let ds = findDates(seg, ctx);
      let weight = findWeight(seg);
      // "Homework is due every Friday starting February 5" / "Reading quiz every Monday, 10% total"
      const ev = new RegExp(`\\b(every|each)\\s+(?:other\\s+|second\\s+)?(?:${WD_PLURAL.slice(0, -1)}|${WD}s?)|week)\\b|\\bbi-?weekly\\b`, "i").exec(seg);
      // "Problem sets are posted Mondays and are due the following Monday"
      const ev4 = !ev && /\bdue\s+(?:on\s+)?(sundays|mondays|tuesdays|wednesdays|thursdays|fridays|saturdays)\b/i.exec(seg);
      if (ev4 && !/\bfollowing|next\b/i.test(seg)) { repeats.push({ seg, kind, ev: Object.assign([ev4[0], null, ev4[1].replace(/s$/i, ""), null], { index: ev4.index }), ds, weight, raw, lineNo }); return; }
      const ev2 = !ev && new RegExp(`\\b${WD_PLURAL}\\b[^.]*\\bdue\\s+(?:on\\s+)?(?:the\\s+)?(?:following|next)\\s+${WD}\\b|\\bweekly\\b[^.]*\\bdue\\s+(?:on\\s+)?${WD_PLURAL}\\b`, "i").exec(seg);
      const ev3 = !ev && !ev2 && new RegExp(`\\b(?:the\\s+)?${WD}\\s+(?:after|following)\\s+each\\b`, "i").exec(seg);
      if (ev3) { repeats.push({ seg, kind, ev: Object.assign([ev3[0], null, ev3[1], null], { index: ev3.index }), ds, weight, raw, lineNo }); return; }
      if (ev2) { const w = ev2[2] || ev2[3]; repeats.push({ seg, kind, ev: Object.assign([ev2[0], null, w, null], { index: ev2.index }), ds, weight, raw, lineNo, after: !!ev2[2] }); return; }
      if (ev) { repeats.push({ seg, kind, ev, ds, weight, raw, lineNo }); return; }
      let from = "line";
      if (!ds.length && rowDate && segs.cells > 1) { ds = [rowDate]; from = "row"; }
      if (!ds.length && LOOKS_DATED.test(seg) && (DUE.test(seg) || ["midterm", "final", "quiz", "presentation"].includes(kind))) { unreadable.push({ lineNo, line: line.slice(0, 160), date: null }); return; }
      if (!ds.length && ctxDate && seg.length < 70 && (lineNo - ctxLine === 1 || (lineNo - ctxLine <= 6 && weight == null))) { ds = [ctxDate]; from = "above"; }
      if (!ds.length) {
        // No date: this is a grading-scheme line like "Problem sets (6) ..... 30%"
        if (weight != null && !/\b(penalty|late|deduct|to pass|must pass|at least|minimum|curve|out of 100|scale)\b/i.test(seg.replace(/\(must pass[^)]*\)/i, ""))) categories.push({ kind, weight, count: countIn(seg), text: seg, lineNo });
        return;
      }
      if (weight != null && from === "above") categories.push({ kind, weight, count: countIn(seg), text: seg, lineNo });
      if (weight == null && rowWeight != null && from !== "above") weight = rowWeight;
      // "Midterm exams on Jan 28, Feb 18 and Mar 4 (15% each)": one item per listed date
      if (from === "line" && ds.length >= 2 && ds.every((x) => x.date && !x.range) && !/\b(assigned|released|out|posted|handed out|available|opens?)\b/i.test(seg)
        && ds.slice(1).every((x, k) => /^[\s,;]*(?:and|&|or)?[\s,;]*$/i.test(seg.slice(ds[k].index + ds[k].length, x.index)))) {
        const base = singular(shortTitle(seg, kind)), each = /\beach\b|apiece/i.test(seg);
        ds.forEach((x, k) => items.push({ title: `${base} ${k + 1}`, kind, due: x.date, rangeEnd: null, week: null, weekday: null,
          weight: weight == null ? null : each ? weight : round1(weight / ds.length), weightFrom: weight == null ? null : each ? "line" : `line: ${weight}% / ${ds.length}`,
          line, lineNo, confidence: "medium", flags: ["several-dates"] }));
        found++; return;
      }
      // Several dates in one segment usually means "out Oct 1, due Oct 8": take the one after "due" if present, else the last.
      let d = ds[ds.length - 1];
      const dueAt = seg.search(DUE);
      if (ds.length > 1 && dueAt >= 0) d = ds.find((x) => x.index > dueAt) || ds.filter((x) => x.index < dueAt).pop() || d;
      const flags = [];
      let due = d.date;
      // a window ("Sept 22 to 28", "May 10-14"): exams are planned for its first day, submissions for its last
      if (d.range && d.end && !["final", "midterm"].includes(kind)) due = d.end;
      if (!due && d.week) { due = resolveWeek(d.week, d.weekday, ctx.termStart); flags.push(due ? "week-based" : "needs-term-start"); }
      if (d.range) flags.push("date-range");
      if (from !== "line") flags.push("date-" + from);
      if (ds.length > 1) flags.push("several-dates");
      const isDue = DUE.test(seg);
      let confidence = (from === "line" || from === "row") && !d.range && !d.week ? (isDue || weight != null || kind === "final" || kind === "midterm" || kind === "quiz" ? "high" : "medium") : "low";
      if ((kind === "pset" || kind === "paper") && !isDue && /\b(assigned|released|out|handed out)\b/i.test(seg)) return;
      let title = cleanTitle(seg, from === "line" ? ds : [], kind);
      if (inherit) title = (shortTitle(inherit, kind).replace(/\s+draft$/i, "") + " " + title).slice(0, 70);
      items.push({ title, kind, due, rangeEnd: d.range ? d.end || null : null, week: d.week || null, weekday: d.weekday ?? null, weight, weightFrom: weight != null ? "line" : null, line: line, lineNo, confidence, flags });
      found++;
    });
    if (!lineDates.length && findWeight(line) == null && line.length < 60) { const k = kindOf(line); if (k) section = k; else if (/[:]$|^[A-Z][a-z]+( [a-z]+)*$/.test(line)) section = null; }
    if (!found && lineDates.some((d) => d.date) && !repeats.some((r) => r.lineNo === lineNo) && !POLICY.test(line)) unused.push({ lineNo, line: line.slice(0, 160), date: lineDates.find((d) => d.date).date });
    // a deadline sentence whose date we could not read ("due on the Friday after reading week") is listed too, never dropped
    else if (!found && !lineDates.length && DUE.test(line) && kindOf(line) && !SKIP.test(line) && !NOT_GRADED.test(line) && line.length < 220 && !repeats.some((r) => r.lineNo === lineNo)
      && LOOKS_DATED.test(line)) unused.push({ lineNo, line: line.slice(0, 160), date: null });
    // A line that is (nearly) only a date becomes the date for the lines under it.
    if (!found && lineDates.length && lineDates[0].date && line.length < 60 && lineDates[0].index > 6) {
      const rest = line.replace(/[^a-z]/gi, " ").replace(new RegExp(`\\b(${MON}|${WD})\\b`, "gi"), "").replace(/\b(week|wk|class|lecture|session|at|am|pm)\b/gi, "").trim();
      if (rest.split(/\s+/).filter(Boolean).length <= 2) { ctxDate = lineDates[0]; ctxLine = lineNo; }
    }
    // A schedule row that starts with its date ("F 2/21   Does God exist?") dates the indented lines under it.
    if (!found && lineDates.length && lineDates[0].date && lineDates[0].index <= 6) { ctxDate = lineDates[0]; ctxLine = lineNo; }
  });
  expandRepeats(repeats, items, ctx);

  // Out of the term: a date far from the others is most likely misread (wrong year, day/month swapped).
  const ref = ctx.termStart ? fromIso(ctx.termStart) : (() => { const ds = items.filter((i) => i.due).map((i) => i.due).sort(); return ds.length ? fromIso(ds[Math.floor(ds.length / 2)]) : null; })();
  const lo = ref && addDays(ref, ctx.termStart ? -21 : -120), hi = ref && addDays(ref, ctx.termStart ? 200 : 120);
  for (const it of items) if (ref && it.due && (fromIso(it.due) < lo || fromIso(it.due) > hi)) { it.flags.push("outside-term"); it.confidence = "low"; }
  // more than a year away from the term: a policy's revision date or a citation, not a deadline
  if (ref) for (let k = items.length - 1; k >= 0; k--) if (items[k].due && Math.abs(fromIso(items[k].due) - ref) > 400 * 864e5) items.splice(k, 1);

  // Dedupe: same kind + same due date -> one item, unless their numbers differ ("Quiz 2" vs "Quiz 3" on one day).
  const rank = { high: 3, medium: 2, low: 1 };
  const ROMAN = { i: "1", ii: "2", iii: "3", iv: "4", v: "5" };
  const num = (t) => { const m = /\b(\d{1,2}|i{1,3}|iv|v)\b(?!\.)/i.exec(t.replace(/^\s*[ivx]+\.\s/i, "")); return m ? ROMAN[m[1].toLowerCase()] || m[1] : undefined; };
  const uniq = [];
  for (const it of items) {
    const j = uniq.findIndex((u) => u.kind === it.kind && u.due && u.due === it.due && (num(u.title) === num(it.title) || !num(u.title) || !num(it.title)));
    if (j < 0) { uniq.push(it); continue; }
    const u = uniq[j];
    const better = rank[it.confidence] > rank[u.confidence] || (rank[it.confidence] === rank[u.confidence] && it.weight != null && u.weight == null);
    const keep = better ? it : u, other = better ? u : it;
    if (keep.weight == null && other.weight != null) { keep.weight = other.weight; keep.weightFrom = other.weightFrom; }
    if (num(other.title) && !num(keep.title)) keep.title = other.title;
    uniq[j] = keep;
  }
  // A final dated before a midterm is a misread date (day/month order, wrong year) or a typo: ask to check.
  const lastMid = uniq.filter((i) => i.kind === "midterm" && i.due).map((i) => i.due).sort().pop();
  for (const f of uniq) if (f.kind === "final" && f.due && lastMid && f.due < lastMid) { f.flags.push("before-midterm"); f.confidence = "low"; }
  // Same grading line found twice (summary table + policy text) counts once.
  const catKey = (c) => `${c.kind}|${c.weight}|${(c.text.replace(/\d+(\.\d+)?\s?%/g, "").match(/\b(\d{1,2}|i{1,3}|iv)\b/gi) || []).join(",").toLowerCase()}`;
  const cats = categories.filter((c, i) => categories.findIndex((d) => catKey(d) === catKey(c)) === i);
  const unmatched = assignWeights(uniq, cats);
  uniq.sort((a, b) => (a.due || "9").localeCompare(b.due || "9") || a.lineNo - b.lineNo);
  uniq.forEach((it, i) => (it.id = "i" + i));
  const usedLines = new Set(uniq.map((i) => i.lineNo));
  return { course: guessCourse(text), termStart: ctx.termStart || null, dayFirst: !!ctx.dayFirst, items: uniq, categories: cats, skipped, unmatched,
    unused: unused.concat(unreadable.filter((u, k) => unreadable.findIndex((v) => v.lineNo === u.lineNo) === k && !unused.some((v) => v.lineNo === u.lineNo))).filter((u) => !usedLines.has(u.lineNo)).sort((a, b) => a.lineNo - b.lineNo) };
}

// "every Friday starting February 5" -> one item per week until the last other deadline (or 14 weeks).
function expandRepeats(repeats, items, ctx) {
  for (const r of repeats) {
    // the same kind already has dated items: this line only describes them ("Weekly quizzes, 15%")
    if (!r.ds.length && items.filter((i) => i.kind === r.kind && i.due && i.lineNo !== r.lineNo).length >= 2) continue;
    const wdWord = (r.ev[2] || r.ev[3] || "").toLowerCase().replace(/s$/, "");
    const wd = wdWord ? WEEKDAYS[wdWord] ?? WEEKDAYS[wdWord.slice(0, 3)] : 5;
    let start = r.ds.find((d) => d.date)?.date || ctx.termStart;
    if (!start) {
      items.push({ title: shortTitle(r.seg, r.kind) + " (weekly)", kind: r.kind, due: null, week: null, weekday: wd, weight: r.weight, weightFrom: r.weight != null ? "line" : null, line: r.raw.trim(), lineNo: r.lineNo, confidence: "low", flags: ["repeats", "needs-term-start"] });
      continue;
    }
    let d = fromIso(start);
    while (d.getUTCDay() !== wd) d = addDays(d, 1);
    if (!r.ds.length) d = addDays(d, 7); // no start date: first one in week 2
    if (r.ds.length && !wdWord) d = fromIso(start);
    if (r.after) d = addDays(d, 7); // "posted Mondays, due the following Monday": the first one is due a week later
    const others = items.filter((i) => i.due).map((i) => i.due).sort();
    const end = others.length && others[others.length - 1] > iso(addDays(d, 35)) ? fromIso(others[others.length - 1]) : addDays(fromIso(start), 7 * 14);
    const finalDue = items.find((i) => i.kind === "final" && i.due)?.due;
    const stop = finalDue ? addDays(fromIso(finalDue), -7) : end;
    const name = singular(shortTitle(r.seg, r.kind));
    const dates = [];
    const step = /\b(other|second)\b|bi-?weekly/i.test(r.ev[0]) ? 14 : 7;
    const n = /\b(\d{1,2})\s+(?:in\s+)?total\b/i.exec(r.seg)?.[1] || countIn(r.seg); // "(10 total, 2% each)"
    // "except midterm weeks" / "no quiz in exam weeks": skip weeks that have an exam
    const skipWeeks = /\b(except|excluding|no \w+ (during|in|on))\b[^.]*\b(midterm|exam|test)s?\b/i.test(r.seg)
      ? new Set(items.filter((i) => ["midterm", "final"].includes(i.kind) && i.due).map((i) => iso(mondayOf(fromIso(i.due))))) : new Set();
    for (; d <= stop && dates.length < Math.min(16, n || 16); d = addDays(d, step)) if (!skipWeeks.has(iso(mondayOf(d)))) dates.push(iso(d));
    // "Weekly problem sets ... (25%)" is the weight of all of them together unless it says "each"
    const total = r.weight != null && !(new RegExp(`\\beach\\b(?!\\s+(?:other\\s+)?(?:${WD}|week|class|lecture|session|lab\\b|section|meeting))|apiece|\\bper (week|set|quiz|lab|assignment)\\b`, "i").test(r.seg)) ? r.weight : null;
    dates.forEach((due, k) => items.push({ title: `${name} ${k + 1}`, kind: r.kind, due, week: null, weekday: null,
      weight: total != null ? round1(total / dates.length) : r.weight, weightFrom: total != null ? `line: ${total}% / ${dates.length}` : r.weight != null ? "line" : null,
      line: r.raw.trim(), lineNo: r.lineNo, confidence: "low", flags: ["repeats"] }));
  }
}

// Grading-scheme lines give weight to dated items of the same kind.
// Each item goes to the category whose words it shares most ("Short essay 2" -> "Two short essays ..."),
// then a category's weight is split equally, unless it says "each".
// Returns the grading lines that no dated item matched (a deadline the parser may have missed).
const STOP = new Set(["the", "and", "for", "your", "with", "each", "due", "exam", "words", "points", "grade", "total"]);
const stems = (s) => new Set((s.toLowerCase().match(/[a-z]{3,}|[가-힣]{2,}/g) || []).filter((w) => !STOP.has(w)).map((w) => w.slice(0, 5)));
export function assignWeights(items, categories) {
  const groups = new Map(), short = [];
  for (const it of items) {
    if (it.weight != null) continue;
    const cats = categories.filter((c) => c.kind === it.kind);
    if (!cats.length) continue;
    const ts = stems(it.title), n = numOf(it.title);
    let best = cats[0], score = -1;
    cats.forEach((c) => {
      const cs = stems(c.text);
      const hit = [...ts].filter((w) => cs.has(w)).length;
      let sc = hit * 2 - 0.1 * (cs.size - hit);
      const cn = numOf(c.text);
      if (n && cn) sc += n === cn ? 3 : -3; // "Exam II" goes to "Exam II 20%", not to "Exam I 20%"
      if (sc > score) { score = sc; best = c; }
    });
    if (!groups.has(best)) groups.set(best, []);
    groups.get(best).push(it);
  }
  for (const [c, its] of groups) {
    const each = /\beach\b|각/i.test(c.text);
    const many = its.length === 1 && !each && ((c.count || 0) > 1 || /\b(homework|quizzes|labs|assignments|essays|papers|problem sets|exercises|reports|tests|exams|midterms)\b/i.test(c.text));
    // "Problem sets (5, equal weight) 25%" but only 4 found: 5% each, and say one is missing
    const n = !each && c.count > 1 && c.count <= 30 ? c.count : its.length;
    if (n > its.length) short.push({ kind: c.kind, weight: c.weight, text: c.text.trim().slice(0, 80), count: n, found: its.length });
    its.forEach((i) => {
      if (many && n === its.length) { i.flags.push("weight-shared"); i.confidence = "low"; }
      i.weight = each ? c.weight : round1(c.weight / n);
      i.weightFrom = each ? `grading: ${c.weight}% each` : n > 1 ? `grading: ${c.weight}% / ${n}` : `grading: ${c.weight}%`;
    });
  }
  // A grading line is covered if items were matched to it, or a dated item of its kind shares its words or number.
  const covered = (c) => groups.has(c) || items.some((i) => i.due && i.kind === c.kind && i.weightFrom === "line" && (overlap(i.title, c.text) || sameNum(i.title, c.text)))
    || (!categories.some((d) => d !== c && d.kind === c.kind) && items.some((i) => i.due && i.kind === c.kind));
  return categories.filter((c) => !covered(c)).map((c) => ({ kind: c.kind, weight: c.weight, text: c.text.trim().slice(0, 80) })).concat(short);
}
const overlap = (a, b) => { const sa = stems(a), sb = stems(b); return [...sa].some((w) => sb.has(w)); };
const ROMAN_N = { i: "1", ii: "2", iii: "3", iv: "4" };
const numOf = (t) => { const m = /\b(\d{1,2}|i{1,3}|iv)\b/i.exec(t.replace(/\d+(\.\d+)?\s?%/g, "")); return m ? ROMAN_N[m[1].toLowerCase()] || m[1] : null; };
const sameNum = (a, b) => numOf(a) != null && numOf(a) === numOf(b);
const round1 = (x) => Math.round(x * 10) / 10;
