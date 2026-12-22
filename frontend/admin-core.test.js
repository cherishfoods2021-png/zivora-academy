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
