import test from "node:test";
import assert from "node:assert/strict";
import { checkInvite, summarise, monthStartIn, checkTeacherLogin, teacherLoginEmail } from "./admin.js";
import { createApp } from "./server.js";

test("an invitation needs a kind, a full email and a name", () => {
  assert.deepEqual(checkInvite({ kind: "family", email: " Sara@Example.com ", name: " Ahmed family " }),
    { kind: "family", email: "sara@example.com", name: "Ahmed family" });
  assert.deepEqual(checkInvite({ kind: "teacher", email: "noor@example.com", name: "Ms Noor" }),
    { kind: "teacher", email: "noor@example.com", name: "Ms Noor" });
  assert.deepEqual(checkInvite({ kind: "admin", email: "fin@example.com", name: "Mr Finance", level: "finance" }),
    { kind: "admin", email: "fin@example.com", name: "Mr Finance", level: "finance" });
  for (const bad of [
    { kind: "admin", email: "a@example.com", name: "X", level: "super" },
    { kind: "admin", email: "a@example.com", name: "X" },
    { kind: "family", email: "not-an-email", name: "X" },
    { kind: "family", email: "a@example.com", name: " " },
    { kind: "teacher", email: "a@example.com", name: "x".repeat(61) },
    { kind: "family", email: "kid@learners.zivora.invalid", name: "X" },
    null
  ]) assert.ok(checkInvite(bad).error, JSON.stringify(bad));
});

// A fake Supabase: "parent" is signed in but not an admin; "admin" is.
function fakeClient(calls) {
  return (_url, _key, opts) => ({
    auth: {
      getUser: async t => ["parent", "admin", "academic"].includes(t) ? { data: { user: { id: t } } } : { error: new Error("bad") },
      admin: {
        listUsers: async () => { calls.push("listUsers"); return { data: { users: [{ email: "taken@example.com", last_sign_in_at: "2026-12-01" }] } }; },
        generateLink: async () => { calls.push("generateLink"); return { data: { user: { id: "u1" }, properties: { action_link: "https://sb.test/verify?t=1" } } }; },
        updateUserById: async () => { calls.push("updateUserById"); return {}; }
      }
    },
    rpc: async name => {
      calls.push(name);
      // "academic" is an academy-wide admin below owner level.
      const academic = opts?.global?.headers?.Authorization === "Bearer academic";
      return { data: academic ? (name === "zivora_is_admin" ? true : "academic") : false };
    },
    from: () => { calls.push("from"); return { insert: async () => ({}), select: () => ({ order: async () => ({ data: [] }) }) }; }
  });
}
async function call(app, method, path, token, body) {
  const server = app.listen(0);
  try {
    const r = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    return r.status;
  } finally { server.close(); }
}
const env = { SUPABASE_URL: "http://sb.test", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service" };
const kid = "5a200000-0000-0000-0000-000000000002";

test("admin routes need sign-in", async () => {
  const calls = [];
  const app = createApp(env, { createClient: fakeClient(calls), openai: null });
  assert.equal(await call(app, "POST", "/api/admin/invites", null, { kind: "family", email: "a@example.com", name: "A" }), 401);
  assert.deepEqual(calls, []);
});

test("a parent is refused before any account, link or login change is made", async () => {
  const calls = [];
  const app = createApp(env, { createClient: fakeClient(calls), openai: null });
  assert.equal(await call(app, "GET", "/api/admin/invites", "parent"), 403);
  assert.equal(await call(app, "POST", "/api/admin/invites", "parent", { kind: "teacher", email: "a@example.com", name: "A" }), 403);
  assert.equal(await call(app, "POST", "/api/admin/invites/link", "parent", { email: "a@example.com" }), 403);
  assert.equal(await call(app, "POST", `/api/admin/learners/${kid}/status`, "parent", { status: "withdrawn" }), 403);
  assert.equal(await call(app, "GET", "/api/admin/summary", "parent"), 403);
  assert.equal(await call(app, "GET", "/api/admin/curriculum", "parent"), 403);
  assert.equal(await call(app, "GET", "/api/admin/reports", "parent"), 403);
  assert.equal(await call(app, "GET", "/api/admin/admins", "parent"), 403);
  for (const c of ["listUsers", "generateLink", "updateUserById", "from"]) assert.ok(!calls.includes(c), c);
});

test("without the server key, admin account changes say they are not set up", async () => {
  const app = createApp({ ...env, SUPABASE_SERVICE_ROLE_KEY: "" }, { createClient: fakeClient([]), openai: null });
  assert.equal(await call(app, "POST", "/api/admin/invites", "admin", { kind: "family", email: "a@example.com", name: "A" }), 503);
});

test("the month starts at midnight in Pakistan, not in UTC", () => {
  assert.equal(monthStartIn("Asia/Karachi", new Date("2026-12-22T20:10:00Z")), "2026-11-30T19:00:00.000Z");
  assert.equal(monthStartIn("Asia/Karachi", new Date("2026-12-31T20:10:00Z")), "2026-12-31T19:00:00.000Z", "already January in Lahore");
});

// Made-up test data only.
const rows = {
  families: [{ id: "f1" }, { id: "f2" }],
  students: [{ id: "s1", display_name: "Ali", enrolment_status: "active" }, { id: "s2", display_name: "Hina", enrolment_status: "withdrawn" }, { id: "s3", display_name: "Bilal" }],
  profiles: [{ role: "parent" }, { role: "parent" }, { role: "teacher" }, { role: "admin" }, { role: "student" }],
  invites: [{ used_at: null }, { used_at: "2026-12-01" }],
  checkins: [
    { student_id: "s1", status: "awaiting_review", started_at: "2026-11-20T10:00:00Z", ai_calls: 5, usage: { input: 1000, output: 100 } },
    { student_id: "s1", status: "awaiting_review", started_at: "2026-12-21T10:00:00Z", ai_calls: 4, usage: { input: 2000, cached: 500, output: 200, reasoning: 50 } },
    { student_id: "s3", status: "approved", started_at: "2026-12-20T10:00:00Z", wellbeing_flag: "Said they felt upset.", ai_calls: 2, usage: { input: 500, output: 50 } }
  ],
  sessions: [{ student_id: "s1", started_at: "2026-12-22T08:00:00Z", wellbeing_flag: "x", ai_calls: 6, usage: { input: 3000, output: 300 } }],
  pathways: [{ status: "draft" }]
};
const when = { monthStart: "2026-11-30T19:00:00.000Z", weekAgo: "2026-12-15T20:00:00.000Z" };

test("the dashboard counts the academy and what waits for review", () => {
  const s = summarise(rows, when);
  assert.equal(s.families, 2);
  assert.deepEqual(s.learners, { active: 2, archived: 1 });
  assert.deepEqual(s.accounts, { parents: 2, teachers: 1, admins: 1 });
  assert.equal(s.invitesPending, 1);
  assert.deepEqual(s.checkinsWaiting, { count: 2, oldest: "2026-11-20T10:00:00Z" });
  assert.equal(s.pathwaysWaiting, 1);
});

test("wellbeing alerts give the learner and time, never the note", () => {
  const s = summarise(rows, when);
  assert.deepEqual(s.wellbeingThisWeek, [
    { kind: "Tutor session", at: "2026-12-22T08:00:00Z", learner: "Ali" },
    { kind: "Check-in", at: "2026-12-20T10:00:00Z", learner: "Bilal" }
  ]);
  assert.ok(!JSON.stringify(s).includes("upset"));
});

test("AI use counts this month only, with cost only when prices are set", () => {
  const s = summarise(rows, when);
  assert.deepEqual(s.aiThisMonth, { checkins: 2, tutorSessions: 1, aiCalls: 12, tokens: { input: 5500, cached: 500, output: 550, reasoning: 50 }, costUsd: null });
  const priced = summarise(rows, { ...when, prices: { input: 2, output: 8 } });
  assert.equal(priced.aiThisMonth.costUsd, 0.02); // 5500*2 + 600*8 = 15800 per million -> $0.0158
});

test("only an owner admin manages admin logins", async () => {
  const calls = [];
  const app = createApp(env, { createClient: fakeClient(calls), openai: null });
  const other = "a0210000-0000-0000-0000-000000000009";
  for (const who of ["parent", "academic"]) {
    assert.equal(await call(app, "GET", "/api/admin/admins", who), 403, who);
    assert.equal(await call(app, "POST", `/api/admin/admins/${other}/level`, who, { level: "owner" }), 403, who);
  }
  assert.equal(await call(app, "POST", "/api/admin/invites", "academic", { kind: "admin", email: "new@example.com", name: "New", level: "owner" }), 403);
  assert.ok(!calls.includes("generateLink") && !calls.includes("listUsers"), calls.join());
});

test("only an owner or academic admin resets a learner's password, and it is never sent back", async () => {
  const calls = [];
  const app = createApp(env, { createClient: fakeClient(calls), openai: null });
  assert.equal(await call(app, "POST", `/api/admin/learners/${kid}/password`, "parent", { password: "Long-enough-1" }), 403);
  assert.equal(await call(app, "GET", "/api/admin/learners/logins", "parent"), 403);
  assert.ok(!calls.includes("updateUserById") && !calls.includes("from"), calls.join());
  // An academic admin passes the checks but a bad id or short password stops it before any change.
  assert.equal(await call(app, "POST", "/api/admin/learners/not-an-id/password", "academic", { password: "Long-enough-1" }), 400);
  assert.equal(await call(app, "POST", `/api/admin/learners/${kid}/password`, "academic", { password: "abc" }), 400);
  assert.ok(!calls.includes("updateUserById"), calls.join());
});

test("a teacher's username login needs a name, a username and a password of 6 or more", () => {
  assert.deepEqual(checkTeacherLogin({ name: " Ms Quran ", username: " Quran.Teacher ", password: "Secret-1" }), { name: "Ms Quran", username: "quran.teacher", password: "Secret-1" });
  assert.equal(teacherLoginEmail("quran.teacher"), "quran.teacher@teachers.zivora.invalid");
  assert.match(checkTeacherLogin({ name: "", username: "abc", password: "Secret-1" }).error, /name/);
  assert.match(checkTeacherLogin({ name: "Ms Q", username: "1ab", password: "Secret-1" }).error, /Usernames/);
  assert.match(checkTeacherLogin({ name: "Ms Q", username: "msq", password: "short" }).error, /6 characters/);
  assert.match(checkInvite({ kind: "teacher", email: "msq@teachers.zivora.invalid", name: "Ms Q" }).error, /username login/);
});
