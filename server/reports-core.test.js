import test from "node:test";
import assert from "node:assert/strict";
import { buildReports, reportRange, subjectName } from "./reports-core.js";

test("a report range defaults to the last 30 days and refuses bad ranges", () => {
  assert.deepEqual(reportRange("", "", new Date("2026-12-22T10:00:00Z")),
    { from: "2026-11-23", to: "2026-12-22", fromIso: "2026-11-23T00:00:00Z", toIso: "2026-12-22T23:59:59.999Z" });
  assert.ok(reportRange("2026-12-10", "2026-12-01").error);
  assert.ok(reportRange("10/12/2026", "2026-12-22").error);
  assert.ok(reportRange("2024-01-01", "2026-12-22").error, "over a year");
});

test("subject keys become names", () => {
  assert.equal(subjectName("maths"), "Mathematics");
  assert.equal(subjectName("reading"), "English");
  assert.equal(subjectName("Science"), "Science");
});

// Made-up test data only.
const range = reportRange("2026-12-01", "2026-12-22");
const rows = {
  profiles: [{ id: "t1", display_name: "Ms Noor", role: "teacher" }, { id: "p1", display_name: "Sara Ahmed", role: "parent" }],
  links: [{ teacher_profile_id: "t1", student_id: "s1" }, { teacher_profile_id: "t1", student_id: "s2" }, { teacher_profile_id: "p1", student_id: "s3" }],
  checkins: [
    { student_id: "s1", subject: "maths", status: "approved", started_at: "2026-12-05T10:00:00Z", reviewed_at: "2026-12-06T10:00:00Z", reviewed_by: "t1", current_level: "C" },
    { student_id: "s2", subject: "maths", status: "awaiting_review", started_at: "2026-12-10T10:00:00Z" },
    { student_id: "s3", subject: "reading", status: "approved", started_at: "2026-11-20T10:00:00Z", reviewed_at: "2026-12-02T10:00:00Z", reviewed_by: "p1", current_level: "B" }
  ],
  sessions: [{ student_id: "s1", subject: "maths", started_at: "2026-12-07T09:00:00Z", learner_messages: 12 }, { student_id: "s4", subject: "science", started_at: "2026-11-01T09:00:00Z", learner_messages: 5 }],
  observations: [{ subject: "Mathematics", observed_on: "2026-12-08", recorded_by: "t1", recorder_role: "teacher" }, { subject: "English", observed_on: "2026-12-09", recorded_by: "p1", recorder_role: "parent" }],
  lessons: [{ subject: "Mathematics", status: "delivered", created_at: "2026-12-03T08:00:00Z", requested_by: "t1" }, { subject: "Mathematics", status: "planned", created_at: "2026-12-04T08:00:00Z", requested_by: "t1" }],
  skills: [{ subject: "Mathematics", status: "Practising" }, { subject: "Mathematics", status: "Mastered independently" }, { subject: "English", status: "Introduced" }]
};

test("reports count by subject within the range", () => {
  const r = buildReports(rows, range);
  const maths = r.bySubject.find(s => s.subject === "Mathematics");
  assert.deepEqual(maths, { subject: "Mathematics", checkinsStarted: 2, checkinsApproved: 1, levels: { C: 1 }, tutorSessions: 1, learnerMessages: 12, observations: 1, lessonsPlanned: 2, lessonsDelivered: 1 });
  const english = r.bySubject.find(s => s.subject === "English");
  assert.equal(english.checkinsStarted, 0, "started before the range");
  assert.equal(english.checkinsApproved, 1, "approved within the range");
  assert.ok(!r.bySubject.some(s => s.subject === "Science"), "the science session was before the range");
  assert.equal(r.activeLearners, 2);
  assert.deepEqual(r.totals, { checkinsStarted: 2, checkinsApproved: 2, tutorSessions: 1, observations: 2, lessonsPlanned: 2, lessonsDelivered: 1 });
});

test("mastery is counted per subject and status", () => {
  const r = buildReports(rows, range);
  assert.equal(r.mastery.find(m => m.subject === "Mathematics").counts["Mastered independently"], 1);
  assert.equal(r.mastery.find(m => m.subject === "English").counts.Introduced, 1);
});

test("teacher activity counts approvals, observations and lessons, with no learner named", () => {
  const r = buildReports(rows, range);
  assert.deepEqual(r.teachers, [
    { name: "Ms Noor", role: "teacher", learners: 2, checkinsApproved: 1, observations: 1, lessonsRequested: 2 },
    { name: "Sara Ahmed", role: "parent", learners: 1, checkinsApproved: 1, observations: 0, lessonsRequested: 0 }
  ]);
  const text = JSON.stringify(r);
  assert.ok(!/s1|s2|s3/.test(text.replace(/"subject"/g, "")), "no learner ids in the report");
});

test("the default range ends on today in the academy's time zone", () => {
  // 21:00 UTC on 22 Dec is already 23 Dec in Karachi.
  assert.equal(reportRange("", "", new Date("2026-12-22T21:00:00Z"), "Asia/Karachi").to, "2026-12-23");
});
