import { parseSyllabus, resolveWeek, KINDS, kindOf, findWeight, iso, fromIso } from "./parse.mjs";
import { buildPlan, weekly, worstWeek, hoursOf, defaultHours, pushedBy, earlyBy, toICS, neededHours, leadOf } from "./plan.mjs";
import { encodeShare, decodeShare } from "./share.mjs";

const $ = (s) => document.querySelector(s);
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v; else if (k === "text") e.textContent = v; else if (k === "bg") e.style.background = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (v != null && v !== false) e.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const fmt = (s) => { if (!s) return "no date"; const d = fromIso(s); return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`; };
const fmtDow = (s) => `${DOW[fromIso(s).getUTCDay()]}, ${fmt(s)}`;
const h1 = (x) => (Math.round(x * 10) / 10).toString();
const todayIso = () => { const d = new Date(); return iso(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))); };
const COURSE_SHADES = ["#3182f6", "#90c2ff", "#1957c2", "#64a8ff", "#194aa6", "#c9e2ff"];

// ---------- state ----------
const KEY = "crunchtime.v1";
let S = load() || fresh();
function fresh() { return { courses: [], termStart: "", from: "", cap: { weekday: 3, weekend: 5 }, mode: "usual", seq: 1 }; }
function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} }

const tasksOf = () => S.courses.flatMap((c, ci) => c.items.filter((i) => !i.removed).map((i) => ({ ...i, id: c.id + "." + i.id, uid: c.id + "." + i.id, course: c.short, ci })));
const shortName = (name) => { const m = /^([A-Z]{2,5} (?:\d{3,4}[A-Z]{0,2}|\d{1,2}[A-Z]{1,2}))\b/.exec(name); return m ? m[1] : name.split(/[:(]/)[0].trim().slice(0, 18); };

function addCourse(text, fileName, dayFirst) {
  // Each syllabus keeps its own "week 1": two courses from different terms must not share one.
  let r = parseSyllabus(text, { dayFirst });
  const own = !!r.termStart;
  if (!own && S.termStart) r = parseSyllabus(text, { termStart: S.termStart, dayFirst });
  if (!S.termStart && r.termStart) S.termStart = r.termStart;
  let name = r.course;
  if (name === "Course" && fileName) name = fileName.replace(/\.[a-z]+$/i, "");
  const c = { id: "c" + S.seq++, name, short: shortName(name), text, items: r.items.map((i) => ({ ...i, id: "i" + S.seq++ })), skipped: r.skipped.length,
    dayFirst: r.dayFirst, hasNumDates: /(?<![\d/.])\d{1,2}\/\d{1,2}(?![\d])|(?<![\d.])\d{1,2}\.\d{1,2}\.\d{2,4}\b/.test(text), unmatched: r.unmatched || [], unused: r.unused || [],
    termStart: own ? r.termStart : null, weekBased: r.items.some((i) => i.week) };
  S.courses.push(c);
  resolveWeeks();
  save();
  return c;
}
function resolveWeeks() {
  for (const c of S.courses) for (const i of c.items) if (i.week && !i.edited) {
    i.due = resolveWeek(i.week, i.weekday, c.termStart || S.termStart);
    i.flags = i.flags.filter((f) => f !== "needs-term-start" && f !== "week-based").concat(i.due ? ["week-based"] : ["needs-term-start"]);
  }
}

// ---------- routing ----------
function show(view) {
  if (view !== "add" && !S.courses.length) view = "add";
  for (const v of ["add", "review", "term"]) $("#v-" + v).hidden = v !== view;
  document.querySelectorAll(".steps a").forEach((a) => a.setAttribute("aria-current", a.dataset.step === view ? "step" : "false"));
  ({ add: renderAdd, review: renderReview, term: renderTerm })[view]();
  window.scrollTo(0, 0);
}
const route = () => show((location.hash.slice(1) || "add").split("?")[0]);
window.addEventListener("hashchange", route);
const go = (v) => (location.hash === "#" + v ? route() : (location.hash = v));

// ---------- 1. add ----------
function renderAdd() {
  const ul = $("#course-list"); ul.replaceChildren();
  S.courses.forEach((c, ci) => {
    const n = c.items.filter((i) => !i.removed).length;
    ul.append(el("li", {}, el("span", { class: "dot", bg: COURSE_SHADES[ci % 6] }),
      el("div", {}, el("b", { text: c.name }), el("small", { text: n ? `${n} deadline${n > 1 ? "s" : ""} found` : "No deadlines found - you can add them on the next step" })),
      el("button", { class: "x", "aria-label": `Remove ${c.name}`, onclick: () => { S.courses.splice(ci, 1); save(); renderAdd(); } }, "\u00d7")));
  });
  $("#btn-review").hidden = !S.courses.length;
  $("#btn-sample").hidden = S.courses.length > 0;
}
async function addFiles(files) {
  const msg = $("#add-msg"); msg.textContent = "";
  for (const f of files) {
    try {
      let text;
      if (/\.ics$/i.test(f.name) || f.type === "text/calendar") {
        const { parseICS } = await import("./icsimport.mjs");
        const cs = parseICS(await f.text());
        if (!cs.length) { msg.textContent = `No graded deadlines in ${f.name}.`; continue; }
        for (const c of cs) S.courses.push({ id: "c" + S.seq++, name: c.course, short: shortName(c.course), text: "", items: c.items.map((i) => ({ ...i, id: "i" + S.seq++ })), skipped: 0 });
        save(); continue;
      }
      if (/\.pdf$/i.test(f.name) || f.type === "application/pdf") {
        msg.textContent = `Reading ${f.name}...`;
        const { pdfToText } = await import("./pdftext.mjs");
        text = await pdfToText(new Uint8Array(await f.arrayBuffer()));
      } else text = await f.text();
      if (!text.trim()) { msg.textContent = `${f.name} has no text we can read (is it a scanned image?).`; continue; }
      addCourse(text, f.name); msg.textContent = "";
    } catch (e) { msg.textContent = `Could not read ${f.name}. Try pasting its text instead.`; console.warn(e); }
  }
  renderAdd();
}
const drop = $("#drop");
drop.addEventListener("click", () => $("#file").click());
drop.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("#file").click(); } });
$("#file").addEventListener("change", (e) => { addFiles([...e.target.files]); e.target.value = ""; });
["dragenter", "dragover"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach((t) => drop.addEventListener(t, () => drop.classList.remove("over")));
drop.addEventListener("drop", (e) => { e.preventDefault(); addFiles([...e.dataTransfer.files]); });
$("#btn-paste").addEventListener("click", () => {
  const t = $("#paste").value; if (!t.trim()) return;
  addCourse(t); $("#paste").value = ""; $("#paste-box").open = false; renderAdd();
});
$("#btn-sample").addEventListener("click", async () => {
  for (const f of ["chem", "psyc", "cs", "hist"]) addCourse(await (await fetch(`samples/${f}.txt`)).text());
  if (!S.termStart) S.termStart = "2027-01-25";
  resolveWeeks(); save(); go("review");
});
$("#btn-review").addEventListener("click", () => go("review"));

// ---------- 2. review ----------
function markLine(line, item) {
  // highlight the date words in the source line
  const p = el("p", { class: "src" });
  const re = /(\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+20\d\d)?|\b\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\s+20\d\d)?|\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\b20\d\d-\d\d-\d\d|\bweek\s*\d{1,2}|\d{1,3}(?:\.\d+)?\s?%)/gi;
  let last = 0, m;
  while ((m = re.exec(line))) { p.append(line.slice(last, m.index), el("mark", { text: m[0] })); last = m.index + m[0].length; }
  p.append(line.slice(last));
  return p;
}
// Re-read one course (after switching day/month), keeping the rows the student added or edited.
function reparse(c, dayFirst) {
  const r = parseSyllabus(c.text, { termStart: c.termStart || S.termStart || undefined, dayFirst });
  const kept = c.items.filter((i) => i.edited && !i.removed);
  c.items = r.items.map((i) => ({ ...i, id: "i" + S.seq++ })).concat(kept);
  c.dayFirst = r.dayFirst; c.unmatched = r.unmatched || []; c.unused = r.unused || [];
  resolveWeeks(); save();
}
const KIND_NAME = (k) => (KINDS[k] || KINDS.pset).label.toLowerCase();
function renderReview() {
  const all = tasksOf();
  $("#rv-count").textContent = all.length;
  $("#term-start").value = S.termStart || "";
  const needs = all.filter((t) => !t.due).length;
  $("#rv-need").hidden = !needs;
  $("#rv-need").textContent = needs ? `${needs} need a date` : "";
  const box = $("#rv-courses"); box.replaceChildren();
  S.courses.forEach((c, ci) => {
    const sec = el("section", { class: "course" });
    sec.append(el("h2", { class: "ch" }, el("span", { class: "dot", bg: COURSE_SHADES[ci % 6] }), c.name));
    if (c.hasNumDates && c.text) sec.append(el("p", { class: "order" }, `Dates like 3/4 read as ${c.dayFirst ? "day/month (4 March)" : "month/day (March 4)"}. `,
      el("button", { class: "link", onclick: () => { reparse(c, !c.dayFirst); renderReview(); } }, `Switch to ${c.dayFirst ? "month/day" : "day/month"}`)));
    // Week-numbered dates ("Thursday of week 7") are counted from this course's own week 1
    if (c.weekBased || c.items.some((i) => i.week)) sec.append(el("p", { class: "order" }, el("label", {}, `${c.short}: week 1 starts on `,
      el("input", { type: "date", class: "wk1", value: c.termStart || S.termStart || "", onchange: (e) => { c.termStart = e.target.value || null; resolveWeeks(); save(); renderReview(); } })),
      c.termStart ? "" : " (not in the syllabus: check it)"));
    // Grading lines with no dated item: a deadline the parser may have missed
    for (const u of (c.unmatched || []).filter((u) => !u.dismissed)) {
      sec.append(el("div", { class: "missing" },
        u.count ? el("p", {}, el("b", { text: `The grading section counts ${u.count} ${KIND_NAME(u.kind)} items` }), `, but we found ${u.found} with a date. One may be missing.`)
          : el("p", {}, el("b", { text: `${u.weight}% for ${KIND_NAME(u.kind)}` }), ` is in the grading section, but we found no date for it.`),
        el("small", { text: `"${u.text}"` }),
        el("div", {}, el("button", { class: "btn ghost small", onclick: () => { c.items.push({ id: "i" + S.seq++, title: u.count ? `${KINDS[u.kind].label} ${u.found + 1}` : u.text.replace(/\(?\d{1,3}(\.\d+)?\s?%\)?/g, "").replace(/[:.\-\s]+$/, "").trim().slice(0, 60) || KINDS[u.kind].label, kind: u.kind, due: null, weight: u.count ? Math.round((u.weight / u.count) * 10) / 10 : u.weight, line: u.text, confidence: "high", flags: [], edited: true }); u.dismissed = true; save(); renderReview(); } }, "Add it, I'll pick the date"),
          el("button", { class: "link", onclick: () => { u.dismissed = true; save(); renderReview(); } }, "Not a deadline"))));
    }
    // weights that add up to more than the whole grade: something was counted twice
    const sum = c.items.filter((i) => !i.removed && i.weight != null).reduce((a, i) => a + i.weight, 0);
    if (sum > 105) sec.append(el("div", { class: "missing" }, el("p", {}, el("b", { text: `The weights add up to ${Math.round(sum)}%.` }), " Some are probably counted twice, or one total was given to each item. Fix the % below; the plan uses hours, so this only changes which deadlines count as big.")));
    const list = el("ul", { class: "items" });
    for (const it of c.items.filter((i) => !i.removed)) list.append(itemRow(c, it));
    const unused = (c.unused || []).filter((u) => !u.added);
    const more = unused.length ? el("details", { class: "unused" }, el("summary", { text: `${unused.length} other line${unused.length > 1 ? "s" : ""} with a date we didn't turn into a deadline. Look through them` }),
      el("ul", {}, ...unused.map((u) => el("li", {}, markLine(u.line), el("button", { class: "link", onclick: () => {
        const k = kindOf(u.line) || "pset";
        c.items.push({ id: "i" + S.seq++, title: u.line.replace(/\s{2,}/g, " ").slice(0, 60), kind: k, due: u.date, weight: findWeight(u.line), line: u.line, confidence: "high", flags: [], edited: true });
        u.added = true; save(); renderReview(); } }, u.date ? `Make it a deadline (${fmt(u.date)})` : "Make it a deadline, I'll pick the date"))))) : null;
    sec.append(list, ...(more ? [more] : []), el("button", { class: "btn ghost small add-row", onclick: () => { c.items.push({ id: "i" + S.seq++, title: "New deadline", kind: "pset", due: S.termStart || todayIso(), weight: null, line: "Added by you", confidence: "high", flags: [], edited: true }); save(); renderReview(); } }, "+ Add a deadline"));
    box.append(sec);
  });
}
function itemRow(c, it) {
  const check = it.confidence === "low" || !it.due || it.flags.includes("date-range") || it.flags.includes("outside-term");
  const li = el("li", { class: "item" + (check && !it.edited ? " check" : ""), "data-id": it.id });
  const upd = (k, v) => { it[k] = v; it.edited = true; save(); li.classList.remove("check"); hrs.placeholder = String(defaultHours(it)); };
  const date = el("input", { type: "date", value: it.due || "", "aria-label": "Due date", onchange: (e) => { upd("due", e.target.value || null); } });
  const title = el("input", { class: "t", value: it.title, "aria-label": "What", onchange: (e) => upd("title", e.target.value.trim() || it.title) });
  const kind = el("select", { "aria-label": "Type", onchange: (e) => upd("kind", e.target.value) }, ...Object.entries(KINDS).map(([k, v]) => el("option", { value: k, selected: k === it.kind }, v.label)));
  const wt = el("input", { type: "number", min: 0, max: 100, step: "any", inputmode: "decimal", value: it.weight ?? "", placeholder: "-", "aria-label": "Percent of grade", onchange: (e) => upd("weight", e.target.value === "" ? null : Math.min(100, Math.max(0, +e.target.value))) });
  const hrs = el("input", { type: "number", min: 0, max: 200, step: "any", inputmode: "decimal", value: it.hours ?? "", placeholder: String(defaultHours(it)), "aria-label": "Hours of work", onchange: (e) => upd("hours", e.target.value === "" ? null : Math.min(200, Math.max(0, +e.target.value))) });
  const why = [];
  if (!it.due) why.push(it.week ? `Week ${it.week}: set "Week 1 starts" above` : "Pick the date");
  if (it.flags.includes("date-range")) why.push("Date range, we used the first day");
  if (it.flags.includes("date-above")) why.push("Date taken from the line above");
  if (it.flags.includes("week-based")) why.push(`From "week ${it.week}"`);
  if (it.flags.includes("outside-term")) why.push("Far from the other dates: check the year or day/month order");
  if (it.flags.includes("before-midterm")) why.push("Final is before the midterm: check the date and day/month order");
  if (it.flags.includes("repeats")) why.push("Weekly: we made one per week, check the first and last");
  if (it.flags.includes("from-calendar")) why.push("From your calendar file");
  if (it.flags.includes("weight-shared")) why.push("This weight may be shared by several items");
  if (it.weightFrom && it.weightFrom.startsWith("grading")) why.push(`Weight ${it.weightFrom.replace("grading: ", "from grading: ")}`);
  li.append(
    el("div", { class: "row1" }, date, title,
      el("button", { class: "x", "aria-label": `Remove ${it.title}`, onclick: () => { it.removed = true; save(); renderReview(); } }, "\u00d7")),
    el("div", { class: "row2" },
      el("label", {}, kind),
      el("label", { class: "num" }, wt, el("span", { text: "% of grade" })),
      el("label", { class: "num" }, hrs, el("span", { text: "hours" }))),
    el("details", { class: "from" }, el("summary", { text: why.length ? (check && !it.edited ? "Check: " : "") + why.join(" \u00b7 ") : "Where we found it" }), markLine(it.line, it)));
  return li;
}
$("#term-start").addEventListener("change", (e) => { S.termStart = e.target.value; resolveWeeks(); save(); renderReview(); });
// The top "Week 1 starts on" is the default for syllabi that don't say; a course's own week 1 wins.
$("#btn-term").addEventListener("click", () => go("term"));

// ---------- 3. term ----------
let lastPlan = null;
function planFrom() {
  const t = todayIso();
  if (S.from) return S.from;
  return S.termStart && S.termStart > t ? S.termStart : t;
}
function renderTerm() {
  const tasks = tasksOf().map((t) => ({ ...t, hours: hoursOf(t) }));
  const from = planFrom();
  $("#from").value = from; $("#buffer").checked = (S.buffer ?? 0.15) > 0;
  $("#cap-wd").value = S.cap.weekday; $("#cap-we").value = S.cap.weekend;
  $("#cap-wd-out").textContent = S.cap.weekday + " h"; $("#cap-we-out").textContent = S.cap.weekend + " h";
  const keep = S.buffer ?? 0.15; // part of the free hours the plan leaves empty for surprises
  const planCap = { weekday: S.cap.weekday * (1 - keep), weekend: S.cap.weekend * (1 - keep) };
  const plan = buildPlan(tasks, { from, cap: planCap });
  lastPlan = { plan, tasks };
  const ws = weekly(plan, S.cap, tasks);
  const worst = worstWeek(ws);
  const crunch = ws.filter((w) => w.usual >= w.cap + 0.5); // "25 h of work for 25 h" is not a crunch
  const head = $("#t-head"), sub = $("#t-sub");
  if (!plan.tasks.length) {
    head.textContent = "Nothing left to plan.";
    const first = tasks.map((t) => t.due).filter(Boolean).sort()[0];
    sub.replaceChildren(`No deadlines after ${fmt(from)}. `, first ? el("button", { class: "link", onclick: () => { S.from = iso(new Date(fromIso(first).getTime() - 21 * 864e5)); save(); renderTerm(); } }, `Plan this term from ${fmt(iso(new Date(fromIso(first).getTime() - 21 * 864e5)))} instead`) : "Check the dates on step 2.");
  }
  else if (crunch.length) {
    head.replaceChildren(`Week of ${fmt(worst.week)} is your crunch: `, el("em", { text: `${Math.round(worst.usual)} h` }), ` of work for ${Math.round(worst.cap)} h of time.`);
    sub.textContent = `${crunch.length} of ${ws.length} weeks go over your free hours if you start each task the usual few days before it is due. Start the tasks below on their day and no week does.`;
  } else { head.replaceChildren("No crunch weeks. ", el("em", { text: "Nice." })); sub.textContent = `Every week fits in your ${S.cap.weekday} h weekdays and ${S.cap.weekend} h weekends.`; }
  const shortIds = Object.keys(plan.short);
  if (shortIds.length) {
    const need = neededHours(tasks, { from, ratio: S.cap.weekday ? S.cap.weekend / S.cap.weekday : 1.5 }) / (1 - keep);
    sub.textContent = `Even with a plan, ${shortIds.length} task${shortIds.length > 1 ? "s don't" : " doesn't"} fit before ${shortIds.length > 1 ? "their" : "its"} deadline at these hours.` + (isFinite(need) ? ` You'd need about ${h1(need)} h on weekdays.` : "");
  }
  // Deadlines before the plan start are not planned: say so instead of dropping them quietly.
  const past = tasks.filter((t) => t.due && t.due < from), undated = tasks.filter((t) => !t.due);
  const pn = $("#t-past"); pn.replaceChildren(); pn.hidden = !(past.length || undated.length) || !plan.tasks.length;
  if (past.length) pn.append(`${past.length} deadline${past.length > 1 ? "s are" : " is"} before ${fmt(from)} and not in this plan: `, past.slice(0, 3).map((t) => `${t.title} (${t.course}, ${fmt(t.due)})`).join(", ") + (past.length > 3 ? "..." : "") + ". ",
    el("button", { class: "link", onclick: () => go("review") }, "Check the dates"), " ");
  if (undated.length) pn.append(`${undated.length} ha${undated.length > 1 ? "ve" : "s"} no date yet. `, past.length ? "" : el("button", { class: "link", onclick: () => go("review") }, "Add dates"));
  $("#seg-usual").setAttribute("aria-selected", S.mode === "usual"); $("#seg-plan").setAttribute("aria-selected", S.mode === "plan");
  $("#starts-sub").textContent = keep > 0 ? "The latest day to start each task so everything fits in 85% of your free hours. The other 15% is room for a bad day." : "The latest day to start each task so everything fits in your free hours, with nothing to spare.";
  drawChart(ws);
  renderPileups(tasks, from);
  renderStarts(plan, tasks, from);
}
// Pile-ups: three or more graded items worth 10%+ each, due within three days, across classes.
function pileups(tasks, from) {
  const big = tasks.filter((t) => t.due && t.due > from && (t.weight ?? 0) >= 10).sort((a, b) => a.due.localeCompare(b.due));
  const out = [];
  for (let i = 0; i < big.length; i++) {
    const end = iso(new Date(fromIso(big[i].due).getTime() + 2 * 864e5));
    const win = big.filter((t) => t.due >= big[i].due && t.due <= end);
    if (win.length >= 3 && new Set(win.map((t) => t.course)).size >= 2 && !out.some((o) => win.every((t) => o.includes(t)))) out.push(win);
  }
  return out;
}
function emailFor(group, to) {
  const others = group.filter((t) => t !== to);
  const list = group.map((t) => `- ${t.course}: ${t.title}, ${fmtDow(t.due)}${t.weight != null ? ` (${t.weight}% of the grade)` : ""}`).join("\n");
  return `Subject: ${to.course} ${to.title} - ${group.length} major deadlines between ${fmt(group[0].due)} and ${fmt(group[group.length - 1].due)}\n\nDear Professor,\n\nI'm writing early about the week of ${fmt(group[0].due)}. Between ${fmtDow(group[0].due)} and ${fmtDow(group[group.length - 1].due)} I have ${group.length} major graded deadlines:\n\n${list}\n\nI am planning to start early, but I wanted to ask now rather than the night before: would it be possible to take ${to.title} on a different day, or to submit it a little later? If not, I'd be grateful for any advice on how to prepare.\n\nThank you for your time,\n[Your name]\n[Student ID]`;
}
function renderPileups(tasks, from) {
  const box = $("#pileups"); box.replaceChildren();
  for (const g of pileups(tasks, from)) {
    const total = g.reduce((a, t) => a + (t.weight || 0), 0);
    const card = el("div", { class: "pile" },
      el("p", { class: "pile-h" }, el("b", { text: `${g.length} big deadlines in 3 days` }), ` \u00b7 ${fmt(g[0].due)} to ${fmt(g[g.length - 1].due)}`),
      el("ul", {}, ...g.map((t) => el("li", {}, el("b", { text: `${fmtDow(t.due)}` }), ` ${t.course} ${t.title} \u00b7 ${t.weight}%`))),
      el("p", { class: "pile-n", text: `Together ${Math.round(total)} percentage points of your grades. Some schools let students move an exam when several fall this close together; it is worth asking now, not that week.` }));
    const pick = el("select", { "aria-label": "Which instructor to write to" }, ...g.map((t, k) => el("option", { value: k }, `${t.course} ${t.title}`)));
    const out = el("textarea", { class: "mail", rows: 12, readonly: true, "aria-label": "Email draft" });
    const fill = () => (out.value = emailFor(g, g[+pick.value]));
    pick.addEventListener("change", fill); fill();
    const sheet = el("div", { class: "mail-box", hidden: true }, el("label", {}, "Write to ", pick), out,
      el("button", { class: "btn primary small", onclick: async () => { try { await navigator.clipboard.writeText(out.value); toast("Email copied. Add your name and send it from your school account."); } catch { out.select(); } } }, "Copy email"));
    card.append(el("button", { class: "btn ghost small", onclick: (e) => { sheet.hidden = !sheet.hidden; e.target.textContent = sheet.hidden ? "Draft an email to the instructor" : "Hide the email"; } }, "Draft an email to the instructor"), sheet);
    box.append(card);
  }
}
function renderStarts(plan, tasks, from) {
  const ol = $("#starts"); ol.replaceChildren();
  const rows = plan.tasks.slice().sort((a, b) => (plan.starts[a.id] || from).localeCompare(plan.starts[b.id] || from) || a.due.localeCompare(b.due));
  for (const t of rows) {
    const s = plan.starts[t.id], short = plan.short[t.id], early = earlyBy(t, plan);
    const li = el("li", { class: "st" + (short ? " short" : early >= 3 ? " early" : "") });
    const right = short ? el("span", { class: "chip red", text: `${h1(short)} h won't fit` }) : early >= 3 ? el("span", { class: "chip", text: `${early} days early` }) : null;
    li.append(el("div", { class: "when" }, el("b", { text: s ? fmt(s) : fmt(from) }), el("small", { text: s ? DOW[fromIso(s).getUTCDay()] : "now" })),
      el("div", { class: "what" }, el("b", { text: t.title }), el("small", { text: `${t.course} \u00b7 due ${fmt(t.due)} \u00b7 ~${h1(t.hours)} h` })));
    if (right) li.append(right);
    if (short || early >= 3) {
      const by = pushedBy(t, plan).slice(0, 3);
      const why = short
        ? `Between ${fmt(from)} and ${fmt(t.due)} you have no free hours left for ${h1(short)} of its ${h1(t.hours)} h. Add hours, start before ${fmt(from)}, or cut its estimate.`
        : `You'd usually start ${leadOf(t)} days before. ` + (by.length ? `But ${by.map((o) => `${o.title} (${o.course}, ${h1(o.used)} h)`).join(", ")} use${by.length > 1 ? "" : "s"} those days.` : "Those days are already full.");
      li.append(el("p", { class: "why", text: why }));
      li.tabIndex = 0; li.setAttribute("role", "button"); li.setAttribute("aria-expanded", "false");
      const tog = () => li.setAttribute("aria-expanded", li.getAttribute("aria-expanded") === "true" ? "false" : "true");
      li.addEventListener("click", tog); li.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tog(); } });
    }
    const soon = (s || from) <= iso(new Date(fromIso(from).getTime() + 13 * 864e5));
    if (!showAll && !soon && !short && early < 3) li.hidden = true;
    ol.append(li);
  }
  // nothing to start in the next two weeks: show the next few anyway, so the list is never empty
  if (!showAll && !ol.querySelector("li:not([hidden])")) [...ol.children].slice(0, 5).forEach((li) => (li.hidden = false));
  const hiddenN = ol.querySelectorAll("li[hidden]").length;
  if (hiddenN) ol.append(el("li", { class: "all" }, el("button", { class: "btn ghost small", onclick: () => { showAll = true; renderStarts(plan, tasks, from); } }, `Show all ${rows.length}`)));
}
let showAll = false;

// chart: weekly bars, capacity line you can drag
const NS = "http://www.w3.org/2000/svg";
const sv = (tag, a = {}) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; };
let chartGeom = null;
function drawChart(ws) {
  const svg = $("#chart");
  const W = svg.clientWidth || 800, H = Math.max(220, Math.min(320, W * 0.42));
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("height", H);
  svg.replaceChildren();
  if (!ws.length) return;
  const padL = 8, padR = 8, padT = 28, padB = 30;
  const key = S.mode === "plan" ? "planned" : "usual";
  const fullCap = (S.cap.weekday * 5 + S.cap.weekend * 2);
  const max = Math.max(10, fullCap * 1.25, ...ws.map((w) => Math.max(w.usual, w.planned, w.cap)));
  const y = (h) => padT + (H - padT - padB) * (1 - h / max);
  const bw = (W - padL - padR) / ws.length;
  const courses = S.courses.map((c) => c.short);
  ws.forEach((w, i) => {
    const x = padL + i * bw + bw * 0.14, wd = bw * 0.72;
    const val = w[key];
    const g = sv("g", { class: "bar" });
    if (key === "usual") {
      // stack by course below the cap line; anything over this week's hours is red
      let acc = 0;
      const over = val >= w.cap + 0.5; // same rule as the headline: under half an hour over is not a crunch
      courses.forEach((c, ci) => {
        const h = w.byCourse[c] || 0; if (!h) return;
        const lo = acc, hi = acc + h; acc = hi;
        const blueHi = over ? Math.min(hi, w.cap) : hi;
        if (blueHi > lo) g.append(sv("rect", { x, width: wd, y: y(blueHi), height: Math.max(0, y(lo) - y(blueHi)), fill: COURSE_SHADES[ci % 6] }));
        const redLo = Math.max(lo, w.cap);
        if (over && hi > redLo) g.append(sv("rect", { x, width: wd, y: y(hi), height: Math.max(0, y(redLo) - y(hi)), fill: "#f04452" }));
      });
    } else g.append(sv("rect", { x, width: wd, y: y(val), height: Math.max(0, y(0) - y(val)), fill: "#3182f6" }));
    if (val >= w.cap + 0.5) { const t = sv("text", { x: x + wd / 2, y: y(val) - 6, "text-anchor": "middle", class: "over" }); t.textContent = Math.round(val); g.append(t); }
    const tl = sv("title"); tl.textContent = `Week of ${fmt(w.week)}: ${h1(val)} h of work, ${h1(w.cap)} h free`; g.append(tl);
    svg.append(g);
    if (ws.length <= 10 || i % Math.ceil(ws.length / 8) === 0) { const t = sv("text", { x: x + wd / 2, y: H - 10, "text-anchor": "middle", class: "ax" }); t.textContent = fmt(w.week); svg.append(t); }
  });
  // capacity line for a full week
  const cy = y(fullCap);
  const line = sv("line", { x1: padL, x2: W - padR, y1: cy, y2: cy, class: "cap" });
  const handle = sv("g", { class: "handle", tabindex: 0, role: "slider", "aria-label": "Free study hours per week", "aria-valuenow": fullCap, "aria-valuetext": `${h1(fullCap)} hours a week` });
  const lab = `${h1(fullCap)} h free / week`;
  const pw = lab.length * 7.4 + 34;
  handle.append(sv("rect", { x: W - padR - pw, y: cy - 15, width: pw, height: 30, rx: 15 }));
  const tx = sv("text", { x: W - padR - pw + 14, y: cy + 5 }); tx.textContent = "\u2195 " + lab; handle.append(tx);
  svg.append(line, handle);
  chartGeom = { y, max, H, padT, padB };
}
function setWeeklyCap(total) {
  // keep the weekday/weekend ratio, snap to half hours
  const r = S.cap.weekday ? S.cap.weekend / S.cap.weekday : 5 / 3;
  const wd = Math.max(0.5, Math.min(10, Math.round((total / (5 + 2 * r)) * 2) / 2));
  if (wd === S.cap.weekday) return;
  S.cap = { weekday: wd, weekend: Math.max(0, Math.min(12, Math.round(wd * r * 2) / 2)) };
  save(); renderTerm();
}
(() => {
  const svg = $("#chart"); let drag = false;
  const toHours = (ev) => {
    const r = svg.getBoundingClientRect(), { H, padT, padB, max } = chartGeom;
    const py = ((ev.clientY - r.top) / r.height) * H;
    return Math.max(0, (1 - (py - padT) / (H - padT - padB)) * max);
  };
  svg.addEventListener("pointerdown", (e) => { if (!chartGeom) return; if (e.target.closest(".handle") || Math.abs(e.offsetY - chartGeom.y(S.cap.weekday * 5 + S.cap.weekend * 2) * svg.getBoundingClientRect().height / chartGeom.H) < 24) { drag = true; svg.setPointerCapture(e.pointerId); svg.classList.add("dragging"); e.preventDefault(); } });
  svg.addEventListener("pointermove", (e) => { if (drag) setWeeklyCap(toHours(e)); });
  const end = () => { drag = false; svg.classList.remove("dragging"); };
  svg.addEventListener("pointerup", end); svg.addEventListener("pointercancel", end);
  svg.addEventListener("keydown", (e) => {
    if (!e.target.closest(".handle")) return;
    const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (!step) return;
    e.preventDefault(); const r = S.cap.weekday ? S.cap.weekend / S.cap.weekday : 5 / 3;
    setWeeklyCap(S.cap.weekday * 5 + S.cap.weekend * 2 + step * (5 + 2 * r) * 0.5);
    $("#chart .handle")?.focus();
  });
})();
for (const [id, k] of [["#cap-wd", "weekday"], ["#cap-we", "weekend"]]) $(id).addEventListener("input", (e) => { S.cap = { ...S.cap, [k]: +e.target.value }; save(); renderTerm(); });
$("#seg-usual").addEventListener("click", () => { S.mode = "usual"; save(); renderTerm(); });
$("#seg-plan").addEventListener("click", () => { S.mode = "plan"; save(); renderTerm(); });
$("#from").addEventListener("change", (e) => { S.from = e.target.value; save(); renderTerm(); });
$("#buffer").addEventListener("change", (e) => { S.buffer = e.target.checked ? 0.15 : 0; save(); renderTerm(); });
let rz; window.addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => !$("#v-term").hidden && renderTerm(), 120); });

$("#btn-ics").addEventListener("click", () => {
  if (!lastPlan) return;
  const d = new Date(), stamp = d.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const blob = new Blob([toICS(lastPlan.tasks, lastPlan.plan, stamp)], { type: "text/calendar" });
  const a = el("a", { href: URL.createObjectURL(blob), download: "crunchtime.ics" }); document.body.append(a); a.click(); a.remove();
  toast("Saved crunchtime.ics. Open it to add start days and deadlines to your calendar.");
});
$("#btn-share").addEventListener("click", async () => {
  const url = location.origin + location.pathname + "#s=" + (await encodeShare(S));
  try { await navigator.clipboard.writeText(url); toast("Link copied. It holds your deadlines, nothing is uploaded."); }
  catch { prompt("Copy this link", url); }
});
$("#btn-reset").addEventListener("click", () => { if (confirm("Remove all syllabi and start over?")) { S = fresh(); save(); go("add"); } });

let tt; function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("on"), 3200); }

// ---------- boot ----------
(async () => {
  const m = /^#s=([A-Za-z0-9_-]+)/.exec(location.hash);
  if (m) {
    try { const shared = await decodeShare(m[1]); if (shared && confirm(`Open a shared plan with ${shared.courses.length} course(s)? This replaces what is on this device.`)) { S = shared; save(); } }
    catch { toast("That share link is damaged."); }
    history.replaceState(null, "", location.pathname + "#term"); 
  }
  route();
  if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
