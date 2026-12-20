import test from "node:test";
import assert from "node:assert/strict";
import { cleanUsername, checkPassword, loginEmail } from "./learner-logins.js";
import { createApp } from "./server.js";

test("usernames are simple and lowercase", () => {
  assert.deepEqual(cleanUsername("  Anamta.K "), { username: "anamta.k" });
  assert.deepEqual(cleanUsername("hoorab-9"), { username: "hoorab-9" });
  for (const bad of ["ab", "9lives", "has space", "x@y", "a".repeat(31), "", null, 42]) {
    assert.ok(cleanUsername(bad).error, String(bad));
  }
});

test("passwords need 6 to 72 characters", () => {
  assert.ok(checkPassword("12345").error);
  assert.ok(checkPassword("x".repeat(73)).error);
  assert.ok(checkPassword(undefined).error);
  assert.deepEqual(checkPassword("tiger42"), { password: "tiger42" });
});

test("the sign-in email can never receive mail", () => {
  assert.equal(loginEmail("anamta"), "anamta@learners.zivora.invalid");
});

// A fake Supabase: the token "parent" belongs to a parent who is NOT a
// guardian of the learner asked about.
function fakeClient(calls) {
  return () => ({
    auth: {
      getUser: async t => t === "parent" ? { data: { user: { id: "p1" } } } : { error: new Error("bad") },
      admin: { createUser: async () => { calls.push("createUser"); return { data: { user: { id: "x" } } }; } }
    },
    rpc: async (name) => { calls.push(name); return { data: false }; }
  });
}
async function call(app, method, path, token, body) {
  const server = app.listen(0);
  const port = server.address().port;
  try {
    const r = await fetch(`http://127.0.0.1:${port}${path}`, {
      method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    return r.status;
  } finally { server.close(); }
}
const env = { SUPABASE_URL: "http://sb.test", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service" };
const kid = "5a200000-0000-0000-0000-000000000002";

test("creating a login needs sign-in", async () => {
  const calls = [];
  const app = createApp(env, { createClient: fakeClient(calls), openai: null });
  assert.equal(await call(app, "POST", "/api/learner-logins", null, { student_id: kid, username: "anamta", password: "tiger42" }), 401);
  assert.deepEqual(calls, []);
});

test("a parent who is not the learner's guardian is refused before any account is made", async () => {
  const calls = [];
  const app = createApp(env, { createClient: fakeClient(calls), openai: null });
  assert.equal(await call(app, "POST", "/api/learner-logins", "parent", { student_id: kid, username: "anamta", password: "tiger42" }), 403);
  assert.equal(await call(app, "POST", `/api/learner-logins/${kid}/password`, "parent", { password: "tiger42" }), 403);
  assert.equal(await call(app, "DELETE", `/api/learner-logins/${kid}`, "parent"), 403);
  assert.ok(!calls.includes("createUser"));
});

test("without the server key, learner logins say they are not set up", async () => {
  const calls = [];
  const app = createApp({ ...env, SUPABASE_SERVICE_ROLE_KEY: "" }, { createClient: fakeClient(calls), openai: null });
  assert.equal(await call(app, "POST", "/api/learner-logins", "parent", { student_id: kid, username: "anamta", password: "tiger42" }), 503);
});
