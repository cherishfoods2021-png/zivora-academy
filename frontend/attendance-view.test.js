import test from "node:test";
import assert from "node:assert/strict";
import "./attendance-view.js";

const a = globalThis.ZivoraAttendance;

test("a parent's summary counts the last 30 days and lists only what wasn't present", () => {
  const s = a.summary([
    { on_date: "2027-01-06", subject: "Day", status: "present" },
    { on_date: "2027-01-05", subject: "Mathematics", status: "late", note: "Bus" },
    { on_date: "2027-01-04", subject: "Day", status: "absent" },
    { on_date: "2026-11-01", subject: "Day", status: "absent" },
    { on_date: "2027-01-07", subject: "Day", status: "absent" }
  ], "2027-01-06");
  assert.deepEqual(s.counts, { present: 1, late: 1, absent: 1, excused: 0 });
  assert.equal(s.total, 3);
  assert.deepEqual(s.lines, ["2027-01-05 · Mathematics: Late (Bus)", "2027-01-04 · the day: Absent"]);
});
