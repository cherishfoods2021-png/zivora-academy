import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "./server.js";
import { objectives } from "./mastery-framework.js";

const SID = "b0460000-0000-4000-8000-000000000001";
const stage2 = objectives("maths").filter(o => o.stage === 2);

// A fake Supabase. Each token is a person. `sees` says whose client may read the
// learner (as Row Level Security would); the server's own client reads everything.
function fake(state) {
  return (_url, _key, opts) => {
    const token = (opts?.global?.headers?.Authorization || "").replace("Bearer ", "");
    const server = !opts?.global;
    const sees = server || ["parent", "teacher", "admin", "kid"].includes(token);
    const table = name => {
      const q = { filters: {}, rows: null };
      const data = () => {
        if (!sees) return [];
        if (name === "students") {
          if (q.filters.profile_id) return token === "kid" && q.filters.profile_id === "kid" ? [{ ...state.student, profile_id: "kid" }] : [];
          return [state.student];
        }
        if (name === "skill_progress") return state.skills;
        if (name === "mastery_decisions") return [];
        if (name === "learner_stages") return state.stages;
        if (name === "profiles") return [{ display_name: token === "admin" ? "Admin A" : "Teacher T" }];
        if (name === "assessment_records") return state.baselines || [];
        return [];
      };
      const chain = {
        select: () => chain, eq: (k, v) => { q.filters[k] = v; return chain; }, order: () => chain, limit: () => chain, in: () => chain, is: () => chain, gte: () => chain, lte: () => chain, not: () => chain,
        maybeSingle: async () => ({ data: data()[0] || null }),
        single: async () => ({ data: q.rows ? { id: "new", ...q.rows } : data()[0] || null, error: null }),
        insert: row => { q.rows = row; state.inserts.push({ table: name, row }); return chain; },
        then: (ok, bad) => Promise.resolve({ data: q.rows ? [].concat(q.rows).map((r, i) => ({ id: "new" + i, ...r })) : data(), error: null }).then(ok, bad)
      };
      return chain;
    };
    return {
      auth: { getUser: async t => (["parent", "teacher", "admin", "kid", "stranger"].includes(t) ? { data: { user: { id: t } } } : { error: new Error("bad") }) },
      rpc: async name => ({ data: name === "zivora_is_admin" ? token === "admin" : name === "zivora_is_teacher_of" ? token === "teacher" : false }),
      from: table
    };
  };
}
function setup({ skills = [], stages = [], baselines = [], ai = null } = {}) {
  const state = { student: { id: SID, display_name: "Learner Z", optional_subjects: [], enrolment_status: "active" }, skills, stages, baselines, inserts: [], aiCalls: [] };
  const aiProvider = ai && { name: "fake", generateJson: async args => { state.aiCalls.push(args); return ai(args); } };
  const app = createApp({ SUPABASE_URL: "https://sb.test", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service" }, { createClient: fake(state), aiProvider });
  return { app, state };
}
async function call(app, method, path, token, body) {
  const server = app.listen(0);
  try {
    const r = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method, body: body ? JSON.stringify(body) : undefined,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }
    });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  } finally { server.close(); }
}
const secure = n => stage2.slice(0, n).map(o => ({ subject: "Mathematics", skill_key: o.id, status: "Secure mastery" }));
const placed = [{ id: "s1", subject: "Mathematics", stage: 2, kind: "placed", reason: "School report", created_at: "2026-12-20T00:00:00Z" }];

test("a parent sees each subject's stage, progress and O Level route; only the teacher or admin may set one", async () => {
  const { app } = setup({ skills: secure(2), stages: placed });
  const r = await call(app, "GET", `/api/levels/${SID}`, "parent");
  assert.equal(r.status, 200);
  const maths = r.body.subjects.find(s => s.subject === "Mathematics");
  assert.equal(maths.stage, 2);
  assert.equal(maths.secure, 2);
  assert.equal(maths.match.pakistan_class, "Class 3-4");
  assert.equal(maths.o_level.stages_to_go, 3);
  assert.ok(maths.holding.length > 0);
  assert.equal(r.body.can_set, false);
  assert.ok(!r.body.subjects.some(s => s.subject === "Islamic studies"), "optional subjects only when chosen");
  assert.equal((await call(app, "GET", `/api/levels/${SID}`, "teacher")).body.can_set, true);
});

test("someone who can't read the learner gets nothing", async () => {
  const { app } = setup({ stages: placed });
  assert.equal((await call(app, "GET", `/api/levels/${SID}`, "stranger")).status, 404);
  assert.equal((await call(app, "GET", `/api/levels/${SID}`, null)).status, 401);
  assert.equal((await call(app, "GET", `/api/levels/not-an-id`, "parent")).status, 400);
});

test("the teacher sets a starting stage with a reason; a parent cannot", async () => {
  const { app, state } = setup();
  assert.equal((await call(app, "POST", `/api/levels/${SID}/stages`, "parent", { subject: "Mathematics", action: "place", stage: 3, reason: "x" })).status, 403);
  assert.equal((await call(app, "POST", `/api/levels/${SID}/stages`, "teacher", { subject: "Mathematics", action: "place", stage: 3 })).status, 400);
  assert.equal((await call(app, "POST", `/api/levels/${SID}/stages`, "teacher", { subject: "Islamic studies", action: "place", stage: 3, reason: "x" })).status, 400);
  const r = await call(app, "POST", `/api/levels/${SID}/stages`, "teacher", { subject: "Mathematics", action: "place", stage: 3, reason: "Class 5 at school" });
  assert.equal(r.status, 201);
  const row = state.inserts.find(i => i.table === "learner_stages").row;
  assert.equal(row.kind, "placed");
  assert.equal(row.stage, 3);
  assert.equal(row.decided_by, "teacher");
  assert.equal(row.decided_by_name, "Teacher T");
});

test("moving up is refused until the stage's goals are 80% secure, then the admin confirms it", async () => {
  const few = setup({ skills: secure(1), stages: placed });
  const no = await call(few.app, "POST", `/api/levels/${SID}/stages`, "admin", { subject: "Mathematics", action: "move_up" });
  assert.equal(no.status, 400);
  assert.match(no.body.error, /Secure mastery/);
  const all = setup({ skills: secure(stage2.length), stages: placed });
  const ok = await call(all.app, "POST", `/api/levels/${SID}/stages`, "admin", { subject: "Mathematics", action: "move_up" });
  assert.equal(ok.status, 201);
  const row = all.state.inserts.find(i => i.table === "learner_stages").row;
  assert.deepEqual([row.kind, row.stage, row.from_stage], ["moved_up", 3, 2]);
  assert.equal(row.evidence.secure, stage2.length);
});

test("Zivora suggests stages from the baseline reports; nothing is set until the teacher approves", async () => {
  const baselines = [{ subject: "Mathematics", topic: "Multiplication, fractions", assessment_type: "Baseline diagnostic", assessed_on: "2026-12-20", confidence: "Mostly independent", teacher_notes: "PROVISIONAL: multiplies on her own; fractions need support", extra: { evidence_status: "provisional" } }];
  const ai = () => ({ suggestions: [{ subject: "Mathematics", stage: 2, confidence: "medium", reason: "Multiplies on her own; fractions not yet.", check_next: "Fractions of amounts", sources: ["Baseline 20 Dec"] },
    { subject: "Science", stage: 4, confidence: "high", reason: "No evidence was given.", check_next: "", sources: [] }] });
  const t = setup({ baselines, ai });
  assert.equal((await call(t.app, "POST", `/api/levels/${SID}/suggest`, "parent")).status, 403);
  const r = await call(t.app, "POST", `/api/levels/${SID}/suggest`, "teacher");
  assert.equal(r.status, 201);
  const saved = t.state.inserts.find(i => i.table === "learner_stages").row;
  assert.equal(saved.length, 1, "only subjects with evidence");
  assert.deepEqual([saved[0].subject, saved[0].stage, saved[0].kind], ["Mathematics", 2, "suggested"]);
  assert.equal(t.state.aiCalls[0].schemaName, "zivora_stage_suggestion");
  assert.match(t.state.aiCalls[0].input, /PROVISIONAL/);
  assert.match(t.state.aiCalls[0].instructions, /Never place a learner by age alone/);

  const sug = [{ id: "sg1", subject: "Mathematics", stage: 2, kind: "suggested", reason: "Multiplies on her own; fractions not yet.", evidence: { confidence: "medium" }, created_at: "2026-12-25T10:00:00Z" }];
  const a = setup({ stages: sug });
  const view = await call(a.app, "GET", `/api/levels/${SID}`, "parent");
  const m = view.body.subjects.find(s => s.subject === "Mathematics");
  assert.equal(m.stage, null);
  assert.equal(m.zivora_suggestion.stage, 2);
  const ok = await call(a.app, "POST", `/api/levels/${SID}/stages`, "admin", { subject: "Mathematics", action: "approve", suggestion_id: "sg1" });
  assert.equal(ok.status, 201);
  const row = a.state.inserts.find(i => i.table === "learner_stages").row;
  assert.deepEqual([row.kind, row.stage, row.suggestion_id], ["placed", 2, "sg1"]);
});

test("no assessments: Zivora asks for a check-in first", async () => {
  const t = setup({ ai: () => ({ suggestions: [] }) });
  const r = await call(t.app, "POST", `/api/levels/${SID}/suggest`, "teacher");
  assert.equal(r.status, 409);
  assert.equal(t.state.aiCalls.length, 0);
});

test("the child gets her stage, bar and goals, with no mastery labels", async () => {
  const { app } = setup({ skills: secure(2), stages: placed });
  const r = await call(app, "GET", "/api/learner/levels", "kid");
  assert.equal(r.status, 200);
  const maths = r.body.subjects.find(s => s.subject === "Mathematics");
  assert.deepEqual(Object.keys(maths).sort(), ["done", "goals", "percent", "stage", "stage_name", "subject", "to_move_up", "total"]);
  assert.equal(maths.stage_name, "Building");
  assert.equal(maths.done, 2);
  assert.equal(maths.goals.filter(g => g.done).length, 2);
  assert.ok(!JSON.stringify(r.body).includes("Secure mastery"));
  assert.equal((await call(app, "GET", `/api/levels/${SID}`, "kid")).status, 403, "the child can't open the adults' view");
});

test("pathways and check-ins start from the approved stage, never from a suggestion", async () => {
  const { approvedLevel } = await import("./levels.js");
  const db = rows => ({ from: () => { const c = { select: () => c, eq: () => c, order: () => c, limit: async () => ({ data: rows, error: null }) }; return c; } });
  const sug = { subject: "Mathematics", stage: 3, kind: "suggested", created_at: "2026-12-25T10:00:00Z" };
  assert.equal(await approvedLevel(db([sug]), SID, "Mathematics"), null);
  assert.equal(await approvedLevel(db([sug, { subject: "Mathematics", stage: 3, kind: "placed", created_at: "2026-12-25T11:00:00Z" }]), SID, "Mathematics"), "E");
  assert.equal(await approvedLevel(db([{ subject: "Mathematics", stage: 6, kind: "moved_up", created_at: "2026-12-25T11:00:00Z" }]), SID, "Mathematics"), "I");
  assert.equal(await approvedLevel({ from: () => { throw new Error("no table"); } }, SID, "Mathematics"), null);
});
