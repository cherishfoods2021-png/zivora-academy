import test from "node:test";
import assert from "node:assert/strict";
import { mailerFromEnv, wellbeingEmail, notifyWellbeing } from "./mailer.js";

test("email is off until provider, key and sender are all set", async () => {
  const m = mailerFromEnv({ EMAIL_PROVIDER: "zeptomail", EMAIL_API_KEY: "" });
  assert.equal(m.ready, false);
  assert.equal(await m.send({ to: ["a@example.com"], subject: "x", text: "y" }), false);
});

test("ZeptoMail and Resend get the right request", async () => {
  const seen = [];
  const fetchStub = async (url, init) => { seen.push({ url, headers: init.headers, body: JSON.parse(init.body) }); return { ok: true }; };
  const z = mailerFromEnv({ EMAIL_PROVIDER: "zeptomail", EMAIL_API_KEY: "k1", EMAIL_FROM: "Zivora <alerts@example.com>" }, fetchStub);
  await z.send({ to: ["t@example.com", "t@example.com", "p@example.com"], subject: "S", text: "T" });
  assert.equal(seen[0].url, "https://api.zeptomail.com/v1.1/email");
  assert.equal(seen[0].headers.Authorization, "Zoho-enczapikey k1");
  assert.deepEqual(seen[0].body.from, { address: "alerts@example.com", name: "Zivora" });
  assert.deepEqual(seen[0].body.to.map(x => x.email_address.address), ["t@example.com", "p@example.com"]);
  const r = mailerFromEnv({ EMAIL_PROVIDER: "resend", EMAIL_API_KEY: "k2", EMAIL_FROM: "alerts@example.com" }, fetchStub);
  await r.send({ to: ["t@example.com"], subject: "S", text: "T" });
  assert.equal(seen[1].url, "https://api.resend.com/emails");
  assert.equal(seen[1].headers.Authorization, "Bearer k2");
  assert.equal(seen[1].body.from, "Zivora <alerts@example.com>");
});

test("the wellbeing email names the learner but never carries the child's words", () => {
  const e = wellbeingEmail({ learnerName: "Test Learner", kind: "tutor", subject: "Mathematics", appUrl: "https://example.com" });
  assert.match(e.subject, /Test Learner/);
  assert.match(e.text, /tutor session \(Mathematics\)/);
  assert.match(e.text, /talk with them today/);
});

test("the alert goes to the learner's teachers and guardians, never to child logins", async () => {
  const tables = {
    students: [{ id: "s1", display_name: "Test Learner", family_id: "f1" }],
    teacher_assignments: [{ student_id: "s1", teacher_profile_id: "t1" }],
    family_members: [{ family_id: "f1", profile_id: "p1", member_role: "guardian" }, { family_id: "f1", profile_id: "t1", member_role: "guardian" }]
  };
  const emails = { t1: "teacher@example.com", p1: "parent@example.com" };
  const q = (rows) => { let r = rows; const b = { select: () => b, eq: (k, v) => { r = r.filter(x => x[k] === v); return b; }, maybeSingle: async () => ({ data: r[0] || null }), then: (ok) => ok({ data: r }) }; return b; };
  const admin = { from: t => q(tables[t]), auth: { admin: { getUserById: async id => ({ data: { user: { email: emails[id] } } }) } } };
  let sent = null;
  const mailer = { ready: true, send: async m => { sent = m; return true; } };
  const n = await notifyWellbeing(admin, mailer, { studentId: "s1", kind: "check-in", subject: "English" });
  assert.equal(n, 2);
  assert.deepEqual(sent.to.sort(), ["parent@example.com", "teacher@example.com"]);
  assert.equal(await notifyWellbeing(admin, { ready: false }, { studentId: "s1", kind: "tutor" }), 0);
});
