import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "./server.js";

const RID = "b0290000-0000-4000-8000-000000000001";
// A fake Supabase. Each token is a person; `rows` is what the database lets them read.
function fake(state) {
  const visible = token => ({ owner: state.row, other: state.row, parent: state.row, admin: state.row }[token] ?? null);
  return (_url, _key, opts) => {
    const token = (opts?.global?.headers?.Authorization || "").replace("Bearer ", "");
    const server = !opts?.global;
    return {
      auth: { getUser: async t => (["owner", "other", "parent", "stranger", "admin"].includes(t) ? { data: { user: { id: t } } } : { error: new Error("bad") }) },
      rpc: async name => ({ data: name === "zivora_is_admin" ? token === "admin" : false }),
      from: () => ({
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: server ? state.row : visible(token) }) }) }),
        update: patch => ({ eq: async () => { state.updates.push(patch); Object.assign(state.row, patch); return {}; } })
      }),
      storage: {
        getBucket: async () => ({ data: {} }),
        createBucket: async () => ({}),
        from: () => ({
          upload: async (path, body, o) => { state.uploads.push({ path, size: body.length, type: o.contentType }); return {}; },
          remove: async paths => { state.removed.push(...paths); return {}; },
          download: async () => ({ data: new Blob([Buffer.from("%PDF-1.4 hello")]) })
        })
      }
    };
  };
}
function setup() {
  const state = { row: { id: RID, title: "Halves", created_by: "owner", archived_at: null, file_path: null, file_name: null, file_type: null }, updates: [], uploads: [], removed: [] };
  const app = createApp({ SUPABASE_URL: "https://sb.test", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service" }, { createClient: fake(state), aiProvider: null });
  return { app, state };
}
async function call(app, method, path, token, body, name) {
  const server = app.listen(0);
  try {
    const r = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method, body, headers: { "Content-Type": "application/octet-stream", ...(name ? { "X-File-Name": encodeURIComponent(name) } : {}), ...(token ? { Authorization: "Bearer " + token } : {}) }
    });
    return { status: r.status, headers: r.headers, body: Buffer.from(await r.arrayBuffer()) };
  } finally { server.close(); }
}

test("the teacher who added a resource attaches a checked file", async () => {
  const { app, state } = setup();
  const r = await call(app, "POST", `/api/resources/${RID}/file`, "owner", Buffer.from("%PDF-1.4 worksheet"), "Halves sheet.pdf");
  assert.equal(r.status, 200);
  assert.equal(state.uploads.length, 1);
  assert.ok(state.uploads[0].path.startsWith(RID + "/"), "files are kept under the resource's own folder");
  assert.equal(state.uploads[0].type, "application/pdf");
  assert.equal(state.updates[0].file_name, "Halves sheet.pdf");
});
test("another teacher, a parent or someone signed out cannot attach a file", async () => {
  const { app, state } = setup();
  assert.equal((await call(app, "POST", `/api/resources/${RID}/file`, "other", Buffer.from("%PDF-1.4"), "a.pdf")).status, 403);
  assert.equal((await call(app, "POST", `/api/resources/${RID}/file`, "parent", Buffer.from("%PDF-1.4"), "a.pdf")).status, 403);
  assert.equal((await call(app, "POST", `/api/resources/${RID}/file`, null, Buffer.from("%PDF-1.4"), "a.pdf")).status, 401);
  assert.equal(state.uploads.length, 0);
});
test("programs and unknown files are refused", async () => {
  const { app, state } = setup();
  const r = await call(app, "POST", `/api/resources/${RID}/file`, "owner", Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03]), "game.exe");
  assert.equal(r.status, 400);
  assert.equal(state.uploads.length, 0);
});
test("a family the resource is shared with downloads it; others get nothing", async () => {
  const { app, state } = setup();
  Object.assign(state.row, { file_path: `${RID}/1-a.pdf`, file_name: "a.pdf", file_type: "application/pdf" });
  const r = await call(app, "GET", `/api/resources/${RID}/file`, "parent");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-disposition"), /^attachment;/);
  assert.equal(r.headers.get("cache-control"), "private, no-store");
  assert.equal(r.body.toString(), "%PDF-1.4 hello");
  assert.equal((await call(app, "GET", `/api/resources/${RID}/file`, "stranger")).status, 404);
  state.row.file_path = "someone-else/secret.pdf";
  assert.equal((await call(app, "GET", `/api/resources/${RID}/file`, "parent")).status, 404, "only files in the resource's own folder");
});
test("removing a file clears it and deletes it from storage", async () => {
  const { app, state } = setup();
  Object.assign(state.row, { file_path: `${RID}/1-a.pdf`, file_name: "a.pdf", file_type: "application/pdf" });
  assert.equal((await call(app, "DELETE", `/api/resources/${RID}/file`, "owner")).status, 200);
  assert.deepEqual(state.removed, [`${RID}/1-a.pdf`]);
  assert.equal(state.row.file_path, null);
});
