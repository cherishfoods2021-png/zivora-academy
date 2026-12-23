import test from "node:test";
import assert from "node:assert/strict";
import "./teacher-home-core.js";

const th = globalThis.ZivoraTeacherHomeCore;
const TODAY = "2027-01-06";   // a Wednesday
const ME = "t-1";
const learners = [
  { id: "s-1", name: "Sara", canReview: true, date_of_birth: "2017-03-10", optional_subjects: ["Islamic studies"] },
  { id: "s-2", name: "Omar", canReview: true },
  { id: "s-9", name: "Other", canReview: false }
];
const base = extra => ({ today: TODAY, me: ME, learners, ...extra });

test("weekdays run Monday 1 to Sunday 7", () => {
  assert.equal(th.weekdayOf("2027-01-04"), 1);
  assert.equal(th.weekdayOf(TODAY), 3);
  assert.equal(th.weekdayOf("2027-01-10"), 7);
});

test("age counts whole years and waits for the birthday", () => {
  assert.equal(th.ageOn("2017-03-10", "2027-03-09"), 9);
  assert.equal(th.ageOn("2017-03-10", "2027-03-10"), 10);
  assert.equal(th.ageOn(null, TODAY), null);
  assert.equal(th.ageOn("not a date", TODAY), null);
});

test("today's sessions are this weekday's, in time order, and none on a holiday", () => {
  const slots = [
    { id: "a", weekday: 3, starts_at: "11:00:00", minutes: 30, subject: "Science", group_id: "g" },
    { id: "b", weekday: 3, starts_at: "09:00:00", minutes: 45, subject: "Mathematics", group_id: "g" },
    { id: "c", weekday: 4, starts_at: "09:00:00", minutes: 45, subject: "English", group_id: "g" }
  ];
  const r = th.sessionsOn(TODAY, slots, [{ id: "g", name: "Juniors" }], []);
  assert.deepEqual(r.sessions.map(s => s.time + " " + s.subject + " " + s.group), ["09:00 to 09:45 Mathematics Juniors", "11:00 to 11:30 Science Juniors"]);
  const off = th.sessionsOn(TODAY, slots, [], [{ name: "Winter break", starts_on: "2027-01-01", ends_on: "2027-01-07" }]);
  assert.equal(off.holiday, "Winter break");
  assert.equal(off.sessions.length, 0);
});

test("Today lists only learners this teacher teaches", () => {
  const items = th.todayList(base({ checkIns: [
    { student_id: "s-1", subject: "Mathematics", status: "awaiting_review", started_at: "2027-01-05T10:00:00Z" },
    { student_id: "s-9", subject: "Mathematics", status: "awaiting_review", started_at: "2027-01-05T10:00:00Z" }
  ] }));
  assert.deepEqual(items.map(i => i.text), ["Review Sara's Mathematics check-in"]);
  assert.equal(items[0].section, "checkins");
});

test("a wellbeing stop in the last 14 days comes first; an older one is left out", () => {
  const items = th.todayList(base({
    checkIns: [{ student_id: "s-2", subject: "English", status: "awaiting_review", started_at: "2027-01-05T10:00:00Z" }],
    sessions: [
      { student_id: "s-1", subject: "Science", wellbeing_flag: true, started_at: "2027-01-04T10:00:00Z" },
      { student_id: "s-1", subject: "Science", wellbeing_flag: true, started_at: "2026-12-01T10:00:00Z" }
    ]
  }));
  assert.equal(items[0].kind, "wellbeing");
  assert.equal(items.filter(i => i.kind === "wellbeing").length, 1);
});

test("a family message waits for a reply only while it is the newest in that conversation", () => {
  const msgs = [
    { student_id: "s-1", author_id: "p-1", author_role: "parent", author_name: "Mrs Khan", kind: "message", created_at: "2027-01-05T08:00:00Z" },
    { student_id: "s-2", author_id: "p-2", author_role: "parent", author_name: "Mr Ali", kind: "meeting_request", created_at: "2027-01-05T08:00:00Z" },
    { student_id: "s-2", author_id: ME, author_role: "teacher", author_name: "Teacher", kind: "message", created_at: "2027-01-05T09:00:00Z" }
  ];
  const items = th.todayList(base({ messages: msgs }));
  assert.deepEqual(items.map(i => i.text), ["Reply to Mrs Khan's message about Sara"]);
  const req = th.todayList(base({ messages: msgs.slice(0, 2) }));
  assert.ok(req.some(i => i.text === "Answer Mr Ali's meeting request about Omar"));
});

test("a parent who is also the teacher doesn't get their own message back", () => {
  const items = th.todayList(base({ messages: [{ student_id: "s-1", author_id: ME, author_role: "parent and teacher", created_at: "2027-01-05T08:00:00Z" }] }));
  assert.equal(items.length, 0);
});

test("pathway drafts, draft reports, unrecorded lessons and due recall checks are listed", () => {
  const items = th.todayList(base({
    pathways: [{ student_id: "s-1", subject: "Science", status: "draft", version: 2, created_at: "2027-01-05T00:00:00Z" },
      { student_id: "s-1", subject: "Mathematics", status: "approved", version: 1 }],
    reports: [{ student_id: "s-2", kind: "weekly", status: "draft", period_start: "2026-12-28", period_end: "2027-01-03", created_at: "2027-01-04T00:00:00Z" },
      { student_id: "s-2", kind: "weekly", status: "approved", period_start: "2026-12-21", period_end: "2026-12-27", created_at: "2026-12-28T00:00:00Z" }],
    lessons: [{ student_id: "s-2", subject: "Mathematics", unit: "Fractions", status: "planned", created_at: "2027-01-04T00:00:00Z" },
      { student_id: "s-2", subject: "English", status: "planned", created_at: "2027-01-06T05:00:00Z" }],
    skills: [{ student_id: "s-1", status: "Developing", next_review: "2027-01-06" }, { student_id: "s-1", status: "Introduced", next_review: "2027-01-02" },
      { student_id: "s-1", status: "Developing", next_review: "2027-01-09" }, { student_id: "s-2", status: "Not assessed", next_review: "2027-01-01" }]
  }));
  assert.deepEqual(items.map(i => i.text), [
    "Approve or reject Sara's Science pathway draft (version 2)",
    "Approve or send back Omar's weekly report (2026-12-28 to 2027-01-03)",
    "Record what was taught in Omar's Mathematics lesson: Fractions",
    "2 of Sara's skills are due a short recall check"
  ]);
});

test("Today is ordered by kind of work, never by how a child is doing", () => {
  assert.deepEqual(th.ORDER, ["wellbeing", "checkin", "message", "pathway", "report", "lesson", "support", "recall"]);
});

test("a learner's profile holds only that learner's records and what is waiting about them", () => {
  const d = base({
    checkIns: [{ student_id: "s-1", subject: "Mathematics", status: "awaiting_review", started_at: "2027-01-05T10:00:00Z" },
      { student_id: "s-2", subject: "English", status: "approved", started_at: "2027-01-04T10:00:00Z" }],
    sessions: [{ student_id: "s-1", subject: "Science", status: "finished", started_at: "2027-01-03T10:00:00Z", summary: { next_step: "Plant parts" } }],
    pathways: [{ student_id: "s-1", subject: "Science", status: "approved", version: 1 }, { student_id: "s-1", subject: "English", status: "rejected", version: 1 }],
    reports: [{ student_id: "s-1", kind: "weekly", created_at: "2027-01-01T00:00:00Z", teacher_comment: "x" }, { student_id: "s-1", kind: "monthly", created_at: "2027-01-02T00:00:00Z", teacher_comment: "y" }],
    observations: [{ student_id: "s-1", observed_on: "2027-01-02", objective: "Counts to 20" }, { student_id: "s-2", observed_on: "2027-01-03" }]
  });
  const p = th.profile("s-1", d);
  assert.equal(p.name, "Sara");
  assert.equal(p.age, 9);
  assert.deepEqual(p.optional, ["Islamic studies"]);
  assert.equal(p.checkIns.length, 1);
  assert.equal(p.sessions[0].next_step, "Plant parts");
  assert.deepEqual(p.pathways.map(x => x.subject), ["Science"]);
  assert.equal(p.report.kind, "monthly");
  assert.equal(p.observations.length, 1);
  assert.deepEqual(p.waiting.map(w => w.text), ["Review Sara's Mathematics check-in"]);
  assert.equal(th.profile("nobody", d), null);
});

test("an open support plan due for follow-up is listed; a closed or later one is not", () => {
  const items = th.todayList(base({ plans: [
    { student_id: "s-1", subject: "Mathematics", skill: "Halves", status: "open", follow_up_on: "2027-01-06" },
    { student_id: "s-1", subject: "English", status: "open", follow_up_on: "2027-01-09" },
    { student_id: "s-2", subject: "Science", status: "closed", follow_up_on: "2027-01-01" }
  ] }));
  assert.deepEqual(items.map(i => i.text), ["Follow up Sara's Mathematics support plan: Halves"]);
  assert.equal(items[0].section, "support");
});

test("support suggestions describe the evidence, skip skills with an open plan and learners not taught", () => {
  const flags = th.supportFlags(base({
    skills: [
      { student_id: "s-1", subject: "Mathematics", skill: "Halves", status: "Introduced", not_yet_count: 3, independent_count: 0, supported_count: 0, last_checked: "2027-01-05" },
      { student_id: "s-2", subject: "English", skill: "Commas", status: "Developing", not_yet_count: 0, independent_count: 0, supported_count: 4, last_checked: "2027-01-04" },
      { student_id: "s-2", subject: "English", skill: "Full stops", status: "Developing", not_yet_count: 1, independent_count: 2, supported_count: 1 },
      { student_id: "s-1", subject: "Science", skill: "Plants", status: "Developing", not_yet_count: 4, independent_count: 0 },
      { student_id: "s-9", subject: "Mathematics", skill: "Halves", status: "Introduced", not_yet_count: 5, independent_count: 0 },
      { student_id: "s-1", subject: "Mathematics", skill: "Doubles", status: "Demonstrated independently", not_yet_count: 3, independent_count: 3 }
    ],
    plans: [{ student_id: "s-1", skill: "plants", status: "open" }]
  }));
  assert.deepEqual(flags.map(f => f.name + " " + f.skill + ": " + f.gap), [
    "Sara Halves: 3 tries not right yet, none right on their own",
    "Omar Commas: Right only with help so far (4 times), not yet on their own"
  ]);
  assert.ok(flags.every(f => !/struggl|weak|poor|lazy|behind/i.test(f.gap)), "no labels about the child");
});

test("the timeline lists one learner's events newest first", () => {
  const t = th.timeline("s-1", base({
    checkIns: [{ student_id: "s-1", subject: "Mathematics", status: "approved", started_at: "2027-01-01T09:00:00Z", reviewed_at: "2027-01-02T09:00:00Z" }],
    journal: [{ student_id: "s-1", area: "communication", observed_on: "2027-01-03", what_happened: "Explained halves" }],
    plans: [{ student_id: "s-1", subject: "Mathematics", gap: "3 tries", status: "closed", created_at: "2027-01-04T00:00:00Z", closed_at: "2027-01-05T00:00:00Z", outcome: "Right twice" }],
    decisions: [{ student_id: "s-2", skill: "x", decision: "confirm", ai_status: "Developing", created_at: "2027-01-06T00:00:00Z" }]
  }));
  assert.deepEqual(t.map(e => e.text), [
    "Support plan closed: Right twice", "Support plan started in Mathematics: 3 tries", "Journal (communication): Explained halves",
    "Mathematics check-in result approved", "Mathematics check-in started"
  ]);
});
