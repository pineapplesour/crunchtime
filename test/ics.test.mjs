import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parseICS } from "../site/icsimport.mjs";

test("Canvas-style calendar: graded events grouped by course, lectures skipped", () => {
  process.env.TZ = "America/Chicago";
  const cs = parseICS(fs.readFileSync(new URL("./fixtures/canvas-sample.ics", import.meta.url), "utf8"));
  assert.deepEqual(cs.map((c) => c.course), ["PHYS 1310 Spring 2027", "ENGL 2200"]);
  const phys = cs[0].items;
  assert.equal(phys.length, 2, "lecture is skipped");
  assert.equal(phys[1].kind, "midterm");
  assert.equal(phys[1].due, "2027-03-03");
  const engl = cs[1].items;
  assert.equal(engl[0].title, "Reading response, week 4");
  assert.equal(engl[1].kind, "pset", "an assignment URL without graded-work words still counts");
});
