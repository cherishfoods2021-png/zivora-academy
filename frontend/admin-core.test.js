import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const sandbox = { module: { exports: {} } };
vm.runInNewContext(readFileSync(new URL("./admin-core.js", import.meta.url), "utf8"), sandbox);
const core = sandbox.module.exports;
const plain = v => JSON.parse(JSON.stringify(v));
const today = new Date(2026, 11, 22);

// Made-up test data only.
const rows = {
  families: [{ id: "f2", name: "Zahid family" }, { id: "f1", name: "Ahmed family" }],
  members: [
    { family_id: "f1", profile_id: "p1", member_role: "guardian" },
    { family_id: "f1", profile_id: "k1", member_role: "student" },
    { family_id: "f2", profile_id: "p2", member_role: "guardian" }
  ],
  profiles: [
    { id: "p1", display_name: "Sara Ahmed", role: "parent" },
    { id: "p2", display_name: "Omar Zahid", role: "parent" },
    { id: "k1", display_name: "Ali", role: "student" },
    { id: "a1", display_name: "Academy admin", role: "admin" },
    { id: "t1", display_name: "Ms Noor", role: "teacher" }
  ],
  students: [
    { id: "s2", family_id: "f1", display_name: "Bilal", date_of_birth: null, profile_id: null },
    { id: "s1", family_id: "f1", display_name: "Ali", date_of_birth: "2016-03-10", profile_id: "k1" },
    { id: "s3", family_id: "f2", display_name: "Hina", date_of_birth: "2018-12-23", profile_id: null }
  ],
  teachers: [{ teacher_profile_id: "t1", student_id: "s1" }, { teacher_profile_id: "p2", student_id: "s3" }]
};

test("only the admin role counts as admin", () => {
  assert.equal(core.isAdmin({ role: "admin" }), true);
  for (const p of [{ role: "parent" }, { role: "teacher" }, { role: "student" }, null, undefined, {}]) assert.equal(core.isAdmin(p), false);
});

test("families are listed by name with their guardians and learners", () => {
  const f = plain(core.familySummaries(rows, today));
  assert.deepEqual(f.map(x => x.name), ["Ahmed family", "Zahid family"]);
  assert.deepEqual(f[0].guardians, ["Sara Ahmed"], "a child's login is not a guardian");
  assert.deepEqual(f[0].learners.map(l => l.name), ["Ali", "Bilal"], "oldest first, no birth date last");
  assert.deepEqual(f[0].learners[0], { id: "s1", name: "Ali", dateOfBirth: "2016-03-10", age: 10, hasLogin: true, archived: false, teachers: [{ id: "t1", name: "Ms Noor" }] });
  assert.equal(f[0].learners[1].age, null);
  assert.equal(f[1].learners[0].age, 7, "the day before the 8th birthday");
  assert.deepEqual(f[1].learners[0].teachers, [{ id: "p2", name: "Omar Zahid" }]);
});

test("a family with no learners still shows", () => {
  const f = plain(core.familySummaries({ ...rows, students: [] }, today));
  assert.deepEqual(f.map(x => x.learners.length), [0, 0]);
});

test("accounts leave out children's logins and show role and family", () => {
  const a = plain(core.accountList(rows));
  assert.deepEqual(a.map(x => x.name), ["Academy admin", "Ms Noor", "Omar Zahid", "Sara Ahmed"]);
  assert.deepEqual(a.find(x => x.id === "a1"), { id: "a1", name: "Academy admin", role: "admin", families: [], teaches: 0 });
  assert.deepEqual(a.find(x => x.id === "p2").families, ["Zahid family"]);
  assert.equal(a.find(x => x.id === "p2").teaches, 1);
});

test("a new learner needs a name and a sensible past birth date", () => {
  assert.deepEqual(plain(core.checkNewLearner("  Hana ", "2017-05-01", today)), { row: { display_name: "Hana", date_of_birth: "2017-05-01" } });
  assert.deepEqual(plain(core.checkNewLearner("Hana", "", today)), { row: { display_name: "Hana", date_of_birth: null } });
  assert.ok(core.checkNewLearner(" ", "", today).error);
  assert.ok(core.checkNewLearner("x".repeat(61), "", today).error);
  assert.ok(core.checkNewLearner("Hana", "2027-01-01", today).error, "future date");
  assert.ok(core.checkNewLearner("Hana", "1990-01-01", today).error, "over 25");
  assert.ok(core.checkNewLearner("Hana", "01/05/2017", today).error, "not yyyy-mm-dd");
});

test("an archived learner is marked, not dropped", () => {
  const f = plain(core.familySummaries({ ...rows, students: rows.students.map(s => s.id === "s2" ? { ...s, enrolment_status: "withdrawn" } : s) }, today));
  assert.deepEqual(f[0].learners.map(l => [l.name, l.archived]), [["Ali", false], ["Bilal", true]]);
});

test("teachers can be teacher, admin or parent accounts, never a child's login", () => {
  const o = plain(core.teacherOptions(rows.profiles));
  assert.deepEqual(o.map(x => x.label), ["Ms Noor (teacher)", "Academy admin (admin)", "Omar Zahid (parent)", "Sara Ahmed (parent)"]);
  assert.ok(!o.some(x => x.id === "k1"));
});

test("only unused invitations are pending", () => {
  const p = plain(core.pendingInvites([
    { email: "new@example.com", family_name: "New family", created_at: "2026-12-22T10:00:00Z", used_at: null },
    { email: "old@example.com", family_name: "Old family", created_at: "2026-12-01T10:00:00Z", used_at: "2026-12-02T10:00:00Z" }
  ]));
  assert.deepEqual(p, [{ email: "new@example.com", family: "New family", invitedOn: "2026-12-22" }]);
});

test("the change record says who changed what, never the values", () => {
  const r = plain(core.changeRows([
    { id: 2, at: "2026-12-22T10:00:00Z", actor: "t1", actor_kind: "user", table_name: "students", action: "update", student_id: "s1", family_id: "f1", changed_columns: ["date_of_birth"], old_values: { date_of_birth: "2016-03-10" }, new_values: { date_of_birth: "2016-03-11" } },
    { id: 1, at: "2026-12-21T10:00:00Z", actor: null, actor_kind: "server", table_name: "ai_assessments", action: "insert", student_id: "gone", family_id: "f2" }
  ], rows));
  assert.deepEqual(r[0], { id: 2, at: "2026-12-22T10:00:00Z", who: "Ms Noor", what: "Learner details changed", learner: "Ali", family: "Ahmed family", fields: "date_of_birth" });
  assert.deepEqual(r[1], { id: 1, at: "2026-12-21T10:00:00Z", who: "Zivora server", what: "AI check-in added", learner: "A removed learner", family: "Zahid family", fields: "" });
  assert.ok(!JSON.stringify(r).includes("2016-03"));
});

test("privacy agreements show who agreed and which guardians still need to", () => {
  const c = plain(core.consentRows({ ...rows, consents: [
    { family_id: "f1", profile_id: "p1", wording_version: "v2", agreed_at: "2026-12-21T10:00:00Z" },
    { family_id: "f2", profile_id: "p2", wording_version: "v1", agreed_at: "2026-12-01T10:00:00Z" }
  ] }, "v2"));
  assert.deepEqual(c.agreed.map(a => [a.family, a.who, a.current]), [["Ahmed family", "Sara Ahmed", true], ["Zahid family", "Omar Zahid", false]]);
  assert.deepEqual(c.missing, [{ family: "Zahid family", who: "Omar Zahid" }]);
});

test("classes list their learners and a week in day and time order", () => {
  const c = plain(core.classSummaries({
    groups: [{ id: "g2", name: "Seniors" }, { id: "g1", name: "Juniors" }],
    members: [{ group_id: "g1", student_id: "s2" }, { group_id: "g1", student_id: "s1" }],
    slots: [
      { id: "t2", group_id: "g1", subject: "English", weekday: 2, starts_at: "10:00:00", minutes: 30, teacher_profile_id: null },
      { id: "t1", group_id: "g1", subject: "Mathematics", weekday: 1, starts_at: "09:15:00", minutes: 50, teacher_profile_id: "t1" }
    ],
    students: rows.students, profiles: rows.profiles
  }));
  assert.deepEqual(c.map(g => g.name), ["Juniors", "Seniors"]);
  assert.deepEqual(c[0].learners.map(l => l.name), ["Ali", "Bilal"]);
  assert.deepEqual(c[0].slots.map(t => [t.day, t.from, t.to, t.subject, t.teacher]), [["Monday", "09:15", "10:05", "Mathematics", "Ms Noor"], ["Tuesday", "10:00", "10:30", "English", "No teacher"]]);
  assert.deepEqual(c[1].slots, []);
});

test("a slot needs a subject, day, time and length, and cannot clash", () => {
  const existing = [{ group_id: "g1", weekday: 1, starts_at: "09:00:00", minutes: 45, teacher_profile_id: "t1" }];
  const ok = plain(core.checkSlot({ group_id: "g2", subject: " Science ", weekday: "1", starts_at: "09:45", minutes: "30", teacher_profile_id: "t1" }, existing));
  assert.deepEqual(ok, { row: { group_id: "g2", subject: "Science", weekday: 1, starts_at: "09:45", minutes: 30, teacher_profile_id: "t1" } });
  assert.match(core.checkSlot({ group_id: "g1", subject: "Art", weekday: 1, starts_at: "09:30", minutes: 30 }, existing).error, /class already/);
  assert.match(core.checkSlot({ group_id: "g2", subject: "Art", weekday: 1, starts_at: "09:30", minutes: 30, teacher_profile_id: "t1" }, existing).error, /teacher already/);
  for (const bad of [{ subject: "" }, { subject: "A", weekday: 8 }, { subject: "A", weekday: 1, starts_at: "9am" }, { subject: "A", weekday: 1, starts_at: "09:00", minutes: 300 }])
    assert.ok(core.checkSlot({ group_id: "g3", minutes: 30, starts_at: "09:00", weekday: 1, ...bad }, []).error, JSON.stringify(bad));
});

test("terms and holidays need a name and dates in order", () => {
  assert.deepEqual(plain(core.checkDates(" Winter break ", "2026-12-24", "2027-01-02")), { row: { name: "Winter break", starts_on: "2026-12-24", ends_on: "2027-01-02" } });
  assert.ok(core.checkDates("", "2026-12-24", "2026-12-24").error);
  assert.ok(core.checkDates("X", "2026-12-24", "2026-12-20").error);
  assert.ok(core.checkDates("X", "24/12/2026", "2026-12-24").error);
});

test("an announcement is checked before it is posted", () => {
  const today = "2026-12-23";
  assert.deepEqual(plain(core.checkAnnouncement({ title: " Term dates ", body: " Starts Monday. ", audience: "families", showUntil: "" }, today)),
    { row: { title: "Term dates", body: "Starts Monday.", audience: "families", show_until: null } });
  assert.equal(core.checkAnnouncement({ title: "T", body: "B", audience: "teachers", showUntil: "2027-01-10" }, today).row.show_until, "2027-01-10");
  assert.ok(core.checkAnnouncement({ title: "", body: "B", audience: "everyone" }, today).error);
  assert.ok(core.checkAnnouncement({ title: "T", body: " ", audience: "everyone" }, today).error);
  assert.ok(core.checkAnnouncement({ title: "T", body: "B", audience: "children" }, today).error, "children are not an audience");
  assert.ok(core.checkAnnouncement({ title: "T", body: "B", audience: "everyone", showUntil: "2026-12-01" }, today).error);
  assert.ok(core.checkAnnouncement({ title: "x".repeat(121), body: "B", audience: "everyone" }, today).error);
});

test("a fee is checked before it is added, and the totals add up", () => {
  assert.deepEqual(plain(core.checkFee({ familyId: "f1", title: " January tuition ", amount: "15,000", dueOn: "2027-01-05" })),
    { row: { family_id: "f1", title: "January tuition", amount: 15000, due_on: "2027-01-05" } });
  assert.ok(core.checkFee({ familyId: "", title: "T", amount: "10", dueOn: "2027-01-05" }).error);
  assert.ok(core.checkFee({ familyId: "f1", title: "T", amount: "0", dueOn: "2027-01-05" }).error);
  assert.ok(core.checkFee({ familyId: "f1", title: "T", amount: "abc", dueOn: "2027-01-05" }).error);
  assert.ok(core.checkFee({ familyId: "f1", title: "T", amount: "10.555", dueOn: "2027-01-05" }).error);
  assert.ok(core.checkFee({ familyId: "f1", title: "T", amount: "10", dueOn: "" }).error);
  const t = core.feeTotals([
    { amount: "15000", status: "due", due_on: "2026-12-01" },
    { amount: "5000", status: "due", due_on: "2027-01-05" },
    { amount: "15000", status: "paid", due_on: "2026-12-01", paid_on: "2026-12-20" },
    { amount: "15000", status: "paid", due_on: "2026-11-01", paid_on: "2026-11-02" },
    { amount: "9999", status: "cancelled", due_on: "2026-12-01" }
  ], "2026-12-23");
  assert.deepEqual(plain(t), { due: 20000, dueCount: 2, overdue: 15000, overdueCount: 1, paidThisMonth: 15000 });
  assert.equal(core.rupees(15000), "Rs 15,000");
});

test("a class's join link is an https Zoom or Google Meet link, or nothing", () => {
  const c = { checkJoinUrl: (v, d = [1]) => plain(core.checkJoinUrl(v, d)) };
  assert.deepEqual(c.checkJoinUrl(" https://us05web.zoom.us/j/123?pwd=AbC ", [5, 1, 1, 9]), { url: "https://us05web.zoom.us/j/123?pwd=AbC", days: [1, 5] });
  assert.deepEqual(c.checkJoinUrl("https://meet.google.com/abc-defg-hij"), { url: "https://meet.google.com/abc-defg-hij", days: [1] });
  assert.deepEqual(c.checkJoinUrl("", []), { url: null, days: [] });
  assert.ok(c.checkJoinUrl("https://meet.google.com/abc-defg-hij", []).error.includes("Tick the days"));
  for (const bad of ["http://zoom.us/j/1", "https://zoom.us.example.com/j/1", "https://example.com/x", "javascript:alert(1)", "https://meet.google.com/a b"])
    assert.ok(c.checkJoinUrl(bad).error, bad);
});
