import test from "node:test";
import assert from "node:assert/strict";
import { checkInvite } from "./admin.js";
import { createApp } from "./server.js";

test("an invitation needs a kind, a full email and a name", () => {
  assert.deepEqual(checkInvite({ kind: "family", email: " Sara@Example.com ", name: " Ahmed family " }),
    { kind: "family", email: "sara@example.com", name: "Ahmed family" });
  assert.deepEqual(checkInvite({ kind: "teacher", email: "noor@example.com", name: "Ms Noor" }),
    { kind: "teacher", email: "noor@example.com", name: "Ms Noor" });
  for (const bad of [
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
  return () => ({
    auth: {
      getUser: async t => ["parent", "admin"].includes(t) ? { data: { user: { id: t } } } : { error: new Error("bad") },
      admin: {
        listUsers: async () => { calls.push("listUsers"); return { data: { users: [{ email: "taken@example.com", last_sign_in_at: "2026-12-01" }] } }; },
        generateLink: async () => { calls.push("generateLink"); return { data: { user: { id: "u1" }, properties: { action_link: "https://sb.test/verify?t=1" } } }; },
        updateUserById: async () => { calls.push("updateUserById"); return {}; }
      }
    },
    rpc: async name => { calls.push(name); return { data: false }; },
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
  for (const c of ["listUsers", "generateLink", "updateUserById", "from"]) assert.ok(!calls.includes(c), c);
});

test("without the server key, admin account changes say they are not set up", async () => {
  const app = createApp({ ...env, SUPABASE_SERVICE_ROLE_KEY: "" }, { createClient: fakeClient([]), openai: null });
  assert.equal(await call(app, "POST", "/api/admin/invites", "admin", { kind: "family", email: "a@example.com", name: "A" }), 503);
});
