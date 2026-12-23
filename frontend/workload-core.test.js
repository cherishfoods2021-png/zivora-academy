import { test } from "node:test";
import assert from "node:assert/strict";
import "./workload-core.js";
const W = globalThis.ZivoraWorkloadCore;

const slots = [
  { weekday: 1, starts_at: "09:00:00", minutes: 45, subject: "Mathematics", group_id: "g1" },
  { weekday: 3, starts_at: "10:00:00", minutes: 60, subject: "English", group_id: "g1" },
  { weekday: 3, starts_at: "08:30:00", minutes: 30, subject: "Science", group_id: "g2" }
];
const groups = [{ id: "g1", name: "Juniors" }, { id: "g2", name: "Seniors" }];

test("weeks start on Monday", () => {
  assert.equal(W.weekStart("2026-12-23"), "2026-12-21");
  assert.equal(W.weekStart("2026-12-27"), "2026-12-21");
  assert.equal(W.weekStart("2026-12-21"), "2026-12-21");
  assert.deepEqual(W.weekDays("2026-12-21").slice(0, 2), ["2026-12-21", "2026-12-22"]);
});
test("a week lists sessions and meetings in time order", () => {
  const meetings = [
    { id: "m1", starts_at: "2026-12-23T03:30:00Z", minutes: 30, title: "Fractions progress", status: "scheduled", student_name: "Anamta" },  // 08:30 PKT
    { id: "m2", starts_at: "2026-12-23T07:00:00Z", minutes: 20, title: "Cancelled one", status: "cancelled" }
  ];
  const days = W.week("2026-12-21", { slots, groups, meetings });
  const wed = days[2];
  assert.equal(wed.weekday, "Wednesday");
  assert.deepEqual(wed.items.map(i => i.kind + " " + i.time + " " + i.title), ["meeting 08:30 Fractions progress", "session 08:30 Science", "session 10:00 English"]);
  assert.equal(days[0].items[0].detail, "Juniors");
  assert.deepEqual(W.hours(days), { teaching: 135, off: 0, meetings: 30, total: 165 });
});
test("holidays and approved leave take sessions off the hours, waiting leave does not", () => {
  const holidays = [{ name: "Quaid Day", starts_on: "2026-12-25", ends_on: "2026-12-25" }];
  const leave = [{ status: "approved", starts_on: "2026-12-21", ends_on: "2026-12-21" }, { status: "requested", starts_on: "2026-12-23", ends_on: "2026-12-23" }];
  const days = W.week("2026-12-21", { slots, groups, holidays, leave });
  assert.deepEqual(days[0].off, { kind: "leave", name: "Leave" });
  assert.equal(days[0].items[0].off, true);
  assert.equal(days[2].off, null, "leave still waiting for a decision keeps the day");
  assert.deepEqual(W.hours(days), { teaching: 90, off: 45, meetings: 0, total: 90 });
  assert.equal(W.dayOff("2026-12-25", holidays, leave).name, "Quaid Day");
});
test("teaching minutes over a month skip holidays and leave", () => {
  // December 2026 has 4 Mondays (7, 14, 21, 28) and 5 Wednesdays (2, 9, 16, 23, 30).
  assert.equal(W.sessionMinutes("2026-12-01", "2026-12-31", slots, [], []), 4 * 45 + 5 * 90);
  assert.equal(W.sessionMinutes("2026-12-01", "2026-12-31", slots, [{ starts_on: "2026-12-30", ends_on: "2026-12-31", name: "x" }], [{ status: "approved", starts_on: "2026-12-28", ends_on: "2026-12-28" }]), 3 * 45 + 4 * 90);
  assert.equal(W.asHours(135), "2 h 15 min");
  assert.equal(W.asHours(120), "2 h");
  assert.equal(W.asHours(30), "30 min");
});
test("leave in a range: approved and waiting only", () => {
  const leave = [{ status: "approved", starts_on: "2026-12-20", ends_on: "2026-12-22" }, { status: "cancelled", starts_on: "2026-12-22", ends_on: "2026-12-22" }, { status: "requested", starts_on: "2027-01-05", ends_on: "2027-01-06" }];
  assert.equal(W.leaveIn("2026-12-21", "2026-12-27", leave).length, 1);
});
