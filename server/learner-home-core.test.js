import test from "node:test";
import assert from "node:assert/strict";
import { ageBand, weekdayOf, holidayOn, unitsBySubject, todayList } from "./learner-home-core.js";

const DAY = "2027-01-06";   // a Wednesday
const subjects = [{ key: "maths", name: "Mathematics" }, { key: "science", name: "Science" }, { key: "english", name: "English" }];

test("age bands: up to 7 young, 8 to 10 middle, 11 and up older, unknown middle", () => {
  assert.equal(ageBand(6), "young");
  assert.equal(ageBand(7), "young");
  assert.equal(ageBand(8), "middle");
  assert.equal(ageBand(10), "middle");
  assert.equal(ageBand(11), "older");
  assert.equal(ageBand(null), "middle");
  assert.equal(ageBand(undefined), "middle");
});

test("weekdays run Monday 1 to Sunday 7", () => {
  assert.equal(weekdayOf(DAY), 3);
  assert.equal(weekdayOf("2027-01-10"), 7);
});

test("a holiday covers its first and last day", () => {
  const h = [{ name: "Winter break", starts_on: "2027-01-04", ends_on: "2027-01-06" }];
  assert.equal(holidayOn(h, DAY).name, "Winter break");
  assert.equal(holidayOn(h, "2027-01-07"), null);
});

test("units come only from approved pathways, and only the title", () => {
  const pathways = [
    { subject: "Mathematics", status: "approved", content: { units: [{ title: "Fractions", weeks: 1, outcomes: ["secret adult wording"], mastery_criteria: "x" }, { title: "Decimals", weeks: 2 }] } },
    { subject: "Science", status: "draft", content: { units: [{ title: "Not yet approved" }] } }
  ];
  const lessons = [{ subject: "Mathematics", unit: "Fractions", status: "delivered" }, { subject: "Mathematics", unit: "Fractions", status: "delivered" }];
  assert.deepEqual(unitsBySubject(pathways, lessons), { Mathematics: "Decimals" });
  assert.deepEqual(unitsBySubject(pathways, []), { Mathematics: "Fractions" });
});

test("Today keeps a fixed order: carry on, teacher check-ins, timetable, next units", () => {
  const t = todayList({
    day: DAY,
    open: { subject: "Science" },
    requests: [{ subject: "English", kind: "re-check", status: "open" }, { subject: "English", kind: "check-in", status: "open" }, { subject: "Mathematics", status: "done" }],
    slots: [{ subject: "Mathematics", weekday: 3, starts_at: "10:00:00", minutes: 40 }, { subject: "English", weekday: 3, starts_at: "09:00:00", minutes: 30 }, { subject: "Art", weekday: 4, starts_at: "09:00:00", minutes: 30 }],
    units: { Mathematics: "Fractions", Science: "Plants" },
    left: 4,
    subjects
  });
  assert.deepEqual(t.items.map(i => i.kind + ":" + i.subject), [
    "continue:Science", "checkin:English", "lesson:English", "lesson:Mathematics", "next:Mathematics"
  ]);
  assert.equal(t.items[0].key, "science");
  assert.equal(t.items[1].recheck, true);
  assert.equal(t.items[2].at, "09:00");
  assert.equal(t.tutorLeft, 4);
});

test("no timetable lessons on a holiday, and nothing about marks or other children", () => {
  const t = todayList({ day: DAY, slots: [{ subject: "Mathematics", weekday: 3, starts_at: "10:00", minutes: 40 }], holiday: { name: "Winter break" }, left: -2, subjects });
  assert.equal(t.holiday, "Winter break");
  assert.equal(t.items.length, 0);
  assert.equal(t.tutorLeft, 0);
  const text = JSON.stringify(todayList({ day: DAY, requests: [{ subject: "Mathematics", status: "open", note: "adult note", after_assessment_id: "a" }], subjects }));
  assert.ok(!/adult note|assessment|mark|mastery|level/i.test(text));
});

test("a unit for a subject the child doesn't take is left out", () => {
  const t = todayList({ day: DAY, units: { "Islamic studies": "Stories" }, subjects });
  assert.equal(t.items.length, 0);
});
