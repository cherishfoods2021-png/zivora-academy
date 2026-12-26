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

import { effortCounts, achievements, BADGES } from "./learner-home-core.js";

test("effort counts use only what the child did, never marks or help levels", () => {
  const c = effortCounts({
    sessions: [
      { status: "finished", learner_messages: 3, subject: "Mathematics", started_at: "2027-01-04T05:00:00Z", evidence: [{ result: "incorrect" }] },
      { status: "finished", learner_messages: 0, subject: "Science", started_at: "2027-01-05T05:00:00Z" },
      { status: "open", learner_messages: 4, subject: "English", started_at: "2027-01-05T05:00:00Z" },
      { status: "finished", learner_messages: 2, subject: "English", started_at: "2027-01-06T05:00:00Z" }
    ],
    checkins: [{ finished_at: "2027-01-06T06:00:00Z", started_at: "2027-01-06T05:30:00Z", items: [{ mark: "not_yet" }] }, { finished_at: null, started_at: "2027-01-07T05:00:00Z" }],
    reflections: [{ reflected_on: "2027-01-06" }, { reflected_on: "2027-01-08" }]
  });
  assert.deepEqual(c, { chats: 2, subjects: 2, checkins: 1, reflections: 2, days: 3, subjectDays: { Mathematics: 1, English: 1 } });
});

test("days of learning per subject count each day once, from finished chats and check-ins only", () => {
  const c = effortCounts({
    sessions: [
      { status: "finished", learner_messages: 2, subject: "Mathematics", started_at: "2027-01-04T05:00:00Z" },
      { status: "finished", learner_messages: 5, subject: "Mathematics", started_at: "2027-01-04T09:00:00Z" },
      { status: "finished", learner_messages: 1, subject: "Mathematics", started_at: "2027-01-05T05:00:00Z" },
      { status: "finished", learner_messages: 0, subject: "Science", started_at: "2027-01-05T05:00:00Z" },
      { status: "open", learner_messages: 3, subject: "Science", started_at: "2027-01-06T05:00:00Z" }
    ],
    checkins: [{ subject: "Science", finished_at: "2027-01-07T06:00:00Z", started_at: "2027-01-07T05:30:00Z" }, { subject: "Mathematics", finished_at: "2027-01-06T06:00:00Z", started_at: "2027-01-06T05:00:00Z" }],
    reflections: []
  });
  assert.deepEqual(c.subjectDays, { Mathematics: 3, Science: 1 });
});

test("badges are earned by effort and the next two show what's coming", () => {
  const a = achievements({ chats: 5, subjects: 3, checkins: 0, reflections: 0, days: 2 });
  assert.deepEqual(a.earned.map(b => b.key), ["first-chat", "five-chats", "explorer"]);
  assert.deepEqual(a.next.map(b => b.key), ["twenty-chats", "all-rounder"]);
  assert.ok(!/correct|mark|level|mastery|rank|better than/i.test(JSON.stringify(BADGES.map(b => b.title))));
  assert.equal(achievements({ chats: 0, subjects: 0, checkins: 0, reflections: 0, days: 0 }).earned.length, 0);
});

test("the teacher's open tasks join Today, soonest first, without done or withdrawn ones", () => {
  const t = todayList({ day: DAY, subjects, tasks: [
    { kind: "task", body: "Read a page aloud", due_on: "2027-01-08" },
    { kind: "task", body: "Count coins", due_on: "2027-01-05" },
    { kind: "task", body: "Done already", done_at: "2027-01-05T10:00:00Z" },
    { kind: "task", body: "Taken back", withdrawn: true },
    { kind: "note", body: "A note is not a task" }
  ] });
  assert.deepEqual(t.items.map(i => i.body), ["Count coins", "Read a page aloud"]);
  assert.equal(t.items[0].late, true);
  assert.equal(t.items[1].late, false);
});

import { effortWeek } from "./learner-home-core.js";

test("next badges show how far along the child is, in effort counts only", () => {
  const a = achievements({ chats: 3, subjects: 1, checkins: 0, reflections: 0, days: 2 });
  assert.deepEqual(a.next.map(b => [b.key, b.have, b.need]), [["five-chats", 3, 5], ["twenty-chats", 3, 20]]);
  assert.equal(a.week, undefined);
});

test("my learning week counts the last seven days of chats, check-ins and journal entries", () => {
  const w = effortWeek({
    today: "2027-01-08",
    sessions: [
      { status: "finished", learner_messages: 2, started_at: "2027-01-08T05:00:00Z" },
      { status: "finished", learner_messages: 0, started_at: "2027-01-08T06:00:00Z" },
      { status: "open", learner_messages: 3, started_at: "2027-01-07T05:00:00Z" },
      { status: "finished", learner_messages: 1, started_at: "2027-01-01T05:00:00Z" }
    ],
    checkins: [{ started_at: "2027-01-05T05:00:00Z", finished_at: "2027-01-05T05:20:00Z", items: [{ mark: "not_yet" }] }, { started_at: "2027-01-06T05:00:00Z", finished_at: null }],
    reflections: [{ reflected_on: "2027-01-05" }, { reflected_on: "2027-01-02" }]
  });
  assert.deepEqual(w.map(d => d.day), ["2027-01-02", "2027-01-03", "2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08"]);
  assert.deepEqual(w.map(d => d.count), [1, 0, 0, 2, 0, 0, 1]);
  assert.equal(w[6].weekday, 5);
  assert.ok(!/mark|result|level|correct/i.test(JSON.stringify(w)));
});

test("an online class shows a Join line all day on its Join days, only with a Zoom or Meet link", async () => {
  const { joinLink } = await import("./learner-home-core.js");
  const classes = [
    { name: "Quran together", join_url: "https://us05web.zoom.us/j/123?pwd=x", join_days: [1, 3, 5] },
    { name: "Quran reading", join_url: "https://zoom.us.example.com/j/1", join_days: [3] },
    { name: "Art club", join_url: "https://meet.google.com/abc-defg-hij", join_days: [2] },
    { name: "Quran reading Anamta", join_url: null, join_days: [3] }];
  const t = todayList({ day: DAY, classes, slots: [{ subject: "Mathematics", weekday: 3, starts_at: "09:00:00", minutes: 30 }], subjects });
  assert.deepEqual(t.items.map(i => i.kind + "|" + (i.name || i.subject) + "|" + (i.join || "")), ["join|Quran together|https://us05web.zoom.us/j/123?pwd=x", "lesson|Mathematics|"]);
  assert.equal(todayList({ day: DAY, classes, holiday: { name: "Eid" }, subjects }).items.length, 0);
  assert.equal(joinLink("https://meet.google.com/abc-defg-hij"), "https://meet.google.com/abc-defg-hij");
  for (const bad of ["http://zoom.us/j/1", "https://meet.google.com.evil.com/x", "javascript:alert(1)", "https://example.com/", "https://meet.google.com/a b", null])
    assert.equal(joinLink(bad), null, String(bad));
});

test("learning points count effort only, never go down, and the week counts only the last 7 days", async () => {
  const { pointsOf, weekRows, POINTS } = await import("./learner-home-core.js");
  assert.deepEqual(POINTS, { chats: 10, checkins: 15, reflections: 5, days: 5 });
  const p = pointsOf({ chats: 3, checkins: 1, reflections: 2, days: 4, subjects: 9 });
  assert.equal(p.total, 30 + 15 + 10 + 20);
  assert.deepEqual(p.parts, { chats: 30, checkins: 15, reflections: 10, days: 20 });
  assert.equal(pointsOf(null).total, 0);
  assert.equal(pointsOf({ chats: -5, days: "x" }).total, 0);
  // More effort never lowers the total
  assert.ok(pointsOf({ chats: 4, checkins: 1, reflections: 2, days: 4 }).total > p.total);
  const rows = {
    sessions: [{ status: "finished", learner_messages: 2, subject: "Mathematics", started_at: "2027-01-10T05:00:00Z" }, { status: "finished", learner_messages: 2, subject: "Mathematics", started_at: "2027-01-01T05:00:00Z" }],
    checkins: [{ subject: "Science", finished_at: "2027-01-09T06:00:00Z", started_at: "2027-01-09T05:00:00Z" }],
    reflections: [{ reflected_on: "2027-01-04" }, { reflected_on: "2027-01-03" }]
  };
  const w = weekRows({ ...rows, today: "2027-01-10" });
  assert.deepEqual([w.sessions.length, w.checkins.length, w.reflections.length], [1, 1, 1]);
});
