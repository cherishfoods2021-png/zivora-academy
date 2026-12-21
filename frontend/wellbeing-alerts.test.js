import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const sandbox = { module: { exports: {} } };
vm.runInNewContext(readFileSync(new URL("./wellbeing-alerts.js", import.meta.url), "utf8"), sandbox);
const { collect, DAYS } = sandbox.module.exports;
const plain = v => JSON.parse(JSON.stringify(v));

const now = Date.parse("2026-12-21T12:00:00Z");
const learners = [{ id: "s1", name: "Test Learner" }];

test("wellbeing alerts: only flagged sessions from the last 14 days, newest first", () => {
  const checkIns = [
    { id: "c1", student_id: "s1", subject: "Mathematics", finished_at: "2026-12-20T09:00:00Z", wellbeing_flag: "Said they felt scared." },
    { id: "c2", student_id: "s1", subject: "Mathematics", finished_at: "2026-12-20T10:00:00Z", wellbeing_flag: "" },
    { id: "c3", student_id: "s1", subject: "Science", finished_at: "2026-11-01T10:00:00Z", wellbeing_flag: "Old." }
  ];
  const sessions = [{ id: "t1", student_id: "s1", subject: "English", started_at: "2026-12-21T08:00:00Z", wellbeing_flag: "Upset." }];
  const a = collect(checkIns, sessions, learners, now);
  assert.deepEqual(plain(a.map(x => x.id)), ["t1", "c1"]);
  assert.equal(a[0].kind, "Tutor session");
  assert.equal(a[1].name, "Test Learner");
  assert.equal(DAYS, 14);
});

test("wellbeing alerts: nothing flagged gives no alerts", () => {
  assert.deepEqual(plain(collect([], undefined, learners, now)), []);
});
