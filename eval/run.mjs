// Score the parser against the hand-made answer keys in eval/real/.
// usage: node eval/run.mjs <dir with NN-slug.txt files> [dev|test|all|holdout] [-v]
// "holdout" scores the second set (eval/real2/), which is only ever printed as totals: no per-file misses.
import fs from "node:fs";
import path from "node:path";
import { parseSyllabus } from "../site/parse.mjs";

const [dir, split = "dev", verbose] = process.argv.slice(2);
const DEV = ["01", "03", "09", "12"];
const here = path.dirname(new URL(import.meta.url).pathname);
const KEYDIR = split === "holdout" ? "real2" : "real";
const keys = fs.readdirSync(path.join(here, KEYDIR)).filter((f) => f.endsWith(".labels.json")).sort()
  .filter((f) => split === "all" || split === "holdout" || (split === "dev") === DEV.includes(f.slice(0, 2)));
const T = { reach: 0, gold: 0, found: 0, kindOk: 0, wGold: 0, wOk: 0, pred: 0, predOk: 0, nullGold: 0, nullFound: 0 };
const rows = [];
for (const f of keys) {
  const key = JSON.parse(fs.readFileSync(path.join(here, KEYDIR, f), "utf8"));
  const txt = path.join(dir, f.replace(".labels.json", ".txt"));
  if (!fs.existsSync(txt)) { console.log("missing", txt); continue; }
  // As in the app: the student sets "Week 1 starts" if the syllabus gives it; dates order is detected automatically.
  const r = parseSyllabus(fs.readFileSync(txt, "utf8"), { termStart: key.term_start_monday || undefined });
  const gold = key.deadlines.filter((d) => d.due), pred = r.items.filter((i) => i.due);
  const used = new Set();
  let found = 0, kindOk = 0, wGold = 0, wOk = 0;
  const miss = [];
  for (const g of gold) {
    // a window ("Sept 22 to 28") counts if the key's date is its first or last day; the app shows the window and asks to check it
    const on = (p) => p.due === g.due || p.rangeEnd === g.due;
    const j = pred.findIndex((p, k) => !used.has(k) && on(p) && (p.kind === g.kind || !pred.some((q, k2) => !used.has(k2) && on(q) && q.kind === g.kind)));
    if (j < 0) { miss.push(`${g.due} ${g.kind} ${g.title}`); continue; }
    used.add(j); found++;
    if (pred[j].kind === g.kind) kindOk++;
    if (g.weight_percent != null) { wGold++; if (pred[j].weight != null && Math.abs(pred[j].weight - g.weight_percent) <= 0.6) wOk++; }
  }
  // misses the student can still reach in one click: the date sits in the "other lines with a date" list
  T.reach += found + miss.filter((m) => (r.unused || []).some((u) => u.date === m.slice(0, 10))).length;
  const extra = pred.filter((_, k) => !used.has(k));
  const nullGold = key.deadlines.filter((d) => !d.due);
  const nullFound = nullGold.filter((g) => r.items.some((p) => !p.due && p.kind === g.kind)).length;
  T.gold += gold.length; T.found += found; T.kindOk += kindOk; T.wGold += wGold; T.wOk += wOk; T.pred += pred.length; T.predOk += used.size; T.nullGold += nullGold.length; T.nullFound += nullFound;
  rows.push([f.slice(0, -12), `${found}/${gold.length}`, `${kindOk}/${found}`, `${wOk}/${wGold}`, `${extra.length} extra`]);
  if (verbose && split !== "holdout") {
    console.log(`\n## ${f}  term ${r.termStart}`);
    for (const m of miss) console.log("  MISS", m);
    for (const e of extra) console.log("  EXTRA", e.due, e.kind, e.title, "|", e.line.slice(0, 90));
  }
}
const pct = (a, b) => (b ? Math.round((100 * a) / b) + "%" : "-");
console.log(`\nsplit=${split}`);
for (const r of rows) console.log(r.join("  "));
console.log(`deadlines found (right date): ${T.found}/${T.gold} = ${pct(T.found, T.gold)}`);
console.log(`found, or listed under "other lines with a date" (one click to add): ${T.reach}/${T.gold} = ${pct(T.reach, T.gold)}`);
console.log(`right kind among found: ${pct(T.kindOk, T.found)}; right weight among found with a weight: ${T.wOk}/${T.wGold} = ${pct(T.wOk, T.wGold)}`);
console.log(`precision (found items that are real deadlines): ${T.predOk}/${T.pred} = ${pct(T.predOk, T.pred)}`);
console.log(`week-only deadlines flagged for a date: ${T.nullFound}/${T.nullGold}`);
