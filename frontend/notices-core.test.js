import test from "node:test";
import assert from "node:assert/strict";
import "./notices-core.js";

const nc = globalThis.ZivoraNoticesCore;
const SINCE = "2026-12-20T00:00:00Z";
const names = { s1: "Anamta", s2: "Hoorab" };
const data = {
  messages: [
    { student_id: "s1", author_id: "t1", author_role: "teacher", created_at: "2026-12-21T09:00:00Z" },
    { student_id: "s1", author_id: "me", author_role: "parent", created_at: "2026-12-21T10:00:00Z" },
    { student_id: "s2", author_id: "t1", author_role: "teacher", created_at: "2026-12-19T10:00:00Z" }
  ],
  checkIns: [{ student_id: "s1", subject: "Mathematics", status: "approved", reviewed_at: "2026-12-22T08:00:00Z" }, { student_id: "s2", subject: "English", status: "awaiting_review", reviewed_at: null }],
  reports: [{ student_id: "s2", kind: "monthly", created_at: "2026-12-22T08:00:00Z" }],
  skills: [{ student_id: "s1", subject: "Mathematics", skill: "Halves", status: "Mastered independently", updated_at: "2026-12-21T08:00:00Z" }, { student_id: "s1", subject: "English", skill: "Phonics", status: "Practising", updated_at: "2026-12-21T08:00:00Z" }],
  announcements: [{ created_at: "2026-12-21T08:00:00Z" }],
  fees: [{ title: "January tuition", status: "due", due_on: "2026-12-28" }, { title: "Books", status: "due", due_on: "2027-02-01" }, { title: "Old", status: "paid", due_on: "2026-12-01" }]
};

test("everything new since the last look shows, in a fixed order, by default", () => {
  const out = nc.whatsNew(data, null, SINCE, "2026-12-23", "me", names);
  assert.deepEqual(out.map(x => x.kind), ["teacher_messages", "new_results", "reports", "achievements", "announcements", "fees"]);
  assert.equal(out[0].text, "1 new message from the teacher about Anamta");
  assert.equal(out[1].text, "Anamta's Mathematics check-in result was approved by the teacher");
  assert.equal(out[2].text, "A new monthly report for Hoorab");
  assert.equal(out[3].text, "Anamta: Halves (Mathematics) is now mastered independently");
  assert.equal(out[5].text, "January tuition is due on 2026-12-28");
});

test("a parent's own messages and older news are left out", () => {
  const out = nc.whatsNew({ messages: data.messages }, null, SINCE, "2026-12-23", "me", names);
  assert.equal(out.length, 1);
  assert.match(out[0].text, /^1 new message/);
});

test("a kind the parent turned off does not show", () => {
  const out = nc.whatsNew(data, { reports: false, fees: false }, SINCE, "2026-12-23", "me", names);
  assert.ok(!out.some(x => x.kind === "reports" || x.kind === "fees"));
  assert.ok(out.some(x => x.kind === "teacher_messages"));
});

test("counting starts at the last look, or 14 days back for a first look", () => {
  assert.equal(nc.since({ last_seen_at: "2026-12-22T00:00:00Z" }), "2026-12-22T00:00:00Z");
  assert.equal(nc.since(null, new Date("2026-12-23T00:00:00Z")), "2026-12-09T00:00:00.000Z");
});

test("choices default to on and keep only known kinds", () => {
  assert.deepEqual(nc.choices({ reports: false, bogus: false }), { ...nc.DEFAULTS, reports: false });
});
