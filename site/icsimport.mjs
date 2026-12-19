// Import an .ics calendar (for example the calendar feed exported from Canvas, Blackboard or Moodle).
// Each graded event becomes a deadline; events are grouped into courses by the "[COURSE]" tag Canvas adds,
// or by CATEGORIES. Lectures and office hours (no graded-work words) are skipped.
import { kindOf, iso } from "./parse.mjs";

function unfold(text) { return text.replace(/\r?\n[ \t]/g, ""); }
const unesc = (s) => s.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim();

export function parseICS(text) {
  const events = [];
  const tz = /^X-WR-TIMEZONE:(\S+)/mi.exec(unfold(text))?.[1]?.trim() || null;
  for (const block of unfold(text).split(/BEGIN:VEVENT/).slice(1)) {
    const body = block.split(/END:VEVENT/)[0];
    const get = (k) => { const m = new RegExp(`^${k}(;[^:\\n]*)?:(.*)$`, "mi").exec(body); return m ? { params: m[1] || "", value: m[2].trim() } : null; };
    const sum = get("SUMMARY"), start = get("DTSTART"), url = get("URL"), cat = get("CATEGORIES");
    if (!sum || !start) continue;
    const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d\d(Z)?)?/.exec(start.value);
    if (!m) continue;
    let d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    // A UTC deadline at 05:59Z is 11:59 pm the evening before in US time zones; use the local date of the device.
    // If the calendar names its time zone (X-WR-TIMEZONE, as school exports do), use the school's date instead.
    if (m[4] && m[6]) {
      const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
      let parts = null;
      if (tz) try { parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(t).map((p) => [p.type, p.value])); } catch {}
      d = parts ? new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day)) : new Date(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()));
    }
    events.push({ summary: unesc(sum.value), date: iso(d), url: url ? url.value : "", category: cat ? unesc(cat.value) : "" });
  }
  const courses = new Map();
  for (const e of events) {
    const tag = /\[([^\]]{2,60})\]\s*$/.exec(e.summary);
    const course = tag ? tag[1] : e.category || "Calendar";
    const title = tag ? e.summary.slice(0, tag.index).trim() : e.summary;
    let kind = kindOf(title);
    if (!kind && /assignment|quiz|discussion_topic/i.test(e.url)) kind = /quiz/i.test(e.url) ? "quiz" : "pset";
    if (!kind) continue;
    if (!courses.has(course)) courses.set(course, []);
    courses.get(course).push({ title: title.slice(0, 80), kind, due: e.date, week: null, weekday: null, weight: null, weightFrom: null,
      line: e.summary, lineNo: 0, confidence: "medium", flags: ["from-calendar"] });
  }
  return [...courses].map(([course, items]) => ({ course, items: items.sort((a, b) => a.due.localeCompare(b.due)) }));
}
