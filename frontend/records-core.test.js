import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const sandbox = { module: { exports: {} } };
vm.runInNewContext(readFileSync(new URL("./records-core.js", import.meta.url), "utf8"), sandbox);
const rc = sandbox.module.exports;
const plain = v => JSON.parse(JSON.stringify(v));

const ids = { Hoorab: "s-h", Anamta: "s-a" };
const names = { "s-h": "Hoorab", "s-a": "Anamta" };
// What a row looks like after the database stored it (score comes back as a number).
const stored = r => JSON.parse(JSON.stringify(r));

test("a dashboard assessment goes into table columns and comes back unchanged", () => {
  const rec = { id: 1734700000000, student: "Hoorab", subject: "Mathematics", date: "2026-12-01", score: "70", type: "Diagnostic", confidence: "Some support", topic: "Fractions", notes: "Needed a hint" };
  const row = rc.toRow("zivora-assessments", rec);
  assert.equal(row.client_ref, "1734700000000");
  assert.equal(row.score, 70);
  assert.equal(row.assessed_on, "2026-12-01");
  assert.equal(row.teacher_notes, "Needed a hint");
  assert.deepEqual(plain(row.extra), {});
  const back = rc.fromRow("zivora-assessments", stored(row), "Hoorab");
  assert.equal(JSON.stringify(back), JSON.stringify(rec)); // same fields, same order
});

test("odd values are kept exactly, in extra", () => {
  const rec = { id: 5, student: "Anamta", subject: "English", score: "", date: "soon", notes: "x", answers: [1, 2] };
  const row = rc.toRow("zivora-assessments", rec);
  assert.equal(row.score, null);
  assert.equal(row.assessed_on, null);
  assert.deepEqual(plain(row.extra), { score: "", date: "soon", answers: [1, 2] });
  assert.equal(rc.canon(rc.fromRow("zivora-assessments", stored(row), "Anamta")), rc.canon(rec));
});

test("a record without a subject comes back without one", () => {
  const rec = { id: 6, student: "Anamta", notes: "no subject" };
  const row = rc.toRow("zivora-assessments", rec);
  assert.equal(row.subject, "");
  assert.equal(rc.canon(rc.fromRow("zivora-assessments", stored(row), "Anamta")), rc.canon(rec));
});

test("mastery and reflections round-trip", () => {
  const m = { id: 7, student: "Hoorab", subject: "Science", skill: "Plants", status: "Secure", evidence: "Explained it", date: "2026-12-02" };
  const f = { id: 8, student: "Anamta", date: "2026-12-03", learned: "Shapes", challenge: "", feeling: "😊 Confident" };
  assert.equal(JSON.stringify(rc.fromRow("zivora-mastery", stored(rc.toRow("zivora-mastery", m)), "Hoorab")), JSON.stringify(m));
  assert.equal(JSON.stringify(rc.fromRow("zivora-reflections", stored(rc.toRow("zivora-reflections", f)), "Anamta")), JSON.stringify(f));
});

test("records for an unknown learner or without an id stay in the shared records", () => {
  const list = [{ id: 1, student: "Hoorab", subject: "M" }, { id: 2, student: "Someone else" }, { student: "Hoorab" }, { id: 1, student: "Hoorab", subject: "dup" }];
  const { stored: s, kept } = rc.split("zivora-assessments", list, ids);
  assert.equal(s.length, 1);
  assert.equal(s[0].student_id, "s-h");
  assert.equal(kept.length, 3);
});

test("rowChanges finds added, edited and removed records only", () => {
  const before = JSON.stringify([{ id: 2, student: "Hoorab", subject: "A" }, { id: 1, student: "Anamta", subject: "B" }]);
  const after = JSON.stringify([{ id: 3, student: "Anamta", subject: "C" }, { id: 2, student: "Hoorab", subject: "A2" }]);
  const ch = rc.rowChanges("zivora-assessments", before, after, ids);
  assert.deepEqual(plain(ch.upserts.map(r => r.client_ref)), ["3", "2"]);
  assert.deepEqual(plain(ch.deletes), [{ student_id: "s-a", client_ref: "1" }]);
  assert.deepEqual(plain(rc.rowChanges("zivora-assessments", after, after, ids).upserts), []);
});

test("buildList puts table records newest first, then the kept ones", () => {
  const rows = [1, 3, 2].map(n => ({ ...rc.toRow("zivora-mastery", { id: n, student: "Hoorab", skill: "s" + n }), student_id: "s-h" }));
  const list = rc.buildList("zivora-mastery", stored(rows), names, JSON.stringify([{ id: 9, student: "Ghost" }]));
  assert.deepEqual(plain(list.map(r => r.id)), [3, 2, 1, 9]);
});

test("text ids from older dashboard versions are kept as text", () => {
  const rec = { id: "q-12", student: "Hoorab", subject: "M" };
  const row = rc.toRow("zivora-assessments", rec);
  assert.equal(row.client_ref, "s:q-12");
  assert.equal(rc.fromRow("zivora-assessments", stored(row), "Hoorab").id, "q-12");
});
