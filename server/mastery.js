// Mastery worked out from evidence (see mastery-core.js). The server
// recalculates a learner's skills after a teacher approves a check-in and after
// a tutor session ends, and parents and teachers read the result here.
import express from "express";
import rateLimit from "express-rate-limit";
import { checkInAttempts, tutorAttempts, observationAttempts, progressRows, STATUSES, STATUS_MEANING, applyDecisions, cleanDecision } from "./mastery-core.js";
import { strandsFromProgress, STAGES, SUBJECTS, objectives, findObjective } from "./mastery-framework.js";
import { RESULTS, SUPPORT_LEVELS } from "./assessment-core.js";

const isUuid = v => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

// Rebuilds skill_progress for one learner from all their evidence.
export async function refreshMastery(adminClient, studentId) {
  const [c, t, o] = await Promise.all([
    adminClient.from("ai_assessments").select("id,subject,status,items,started_at,finished_at").eq("student_id", studentId).eq("status", "approved").limit(500),
    adminClient.from("tutor_sessions").select("id,subject,evidence,started_at").eq("student_id", studentId).limit(1000),
    adminClient.from("observations").select("id,subject,objective_id,objective,observed_on,result,support").eq("student_id", studentId).limit(1000)
  ]);
  if (c.error) throw c.error;
  if (t.error) throw t.error;
  if (o.error) throw o.error;
  const rows = progressRows(studentId, [...checkInAttempts(c.data), ...tutorAttempts(t.data), ...observationAttempts(o.data)]);
  if (!rows.length) return 0;
  const { error } = await adminClient.from("skill_progress")
    .upsert(rows.map(r => ({ ...r, updated_at: new Date().toISOString() })), { onConflict: "student_id,subject,skill_key" });
  if (error) throw error;
  return rows.length;
}

// One learner's skill rows with the teacher's decisions applied (027). If the
// decisions can't be read, the evidence's levels are used as they are.
export async function withDecisions(adminClient, studentId, rows) {
  if (!adminClient || !rows?.length) return rows || [];
  try {
    const { data, error } = await adminClient.from("mastery_decisions").select("subject,skill_key,decision,teacher_status,reason,created_at")
      .eq("student_id", studentId).order("created_at", { ascending: false }).limit(500);
    if (error) return rows;
    return applyDecisions(rows, data);
  } catch { return rows; }
}

// Never lets a failed recalculation break the request that triggered it.
export async function refreshQuietly(adminClient, studentId) {
  try { if (adminClient) await refreshMastery(adminClient, studentId); }
  catch (e) { console.error("Updating mastery failed:", e?.message || e); }
}

export function masteryRoutes({ requireUser, adminClient }) {
  const router = express.Router();
  const limit = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: "draft-7", legacyHeaders: false, keyGenerator: req => req.user?.id || "anonymous" });

  // Skills of the learners this user may see (Row Level Security decides).
  router.get("/review", requireUser, async (req, res) => {
    const { data, error } = await req.userDb.from("skill_progress")
      .select("id,student_id,subject,skill_key,skill,status,independent_count,supported_count,not_yet_count,first_seen,last_checked,next_review,reason,evidence")
      .order("subject").order("skill").limit(1000);
    if (error) return res.status(400).json({ error: "Could not load skills." });
    const { data: students } = await req.userDb.from("students").select("id,display_name").order("created_at");
    // The teacher's decisions (027), applied per learner; the evidence's level stays in ai_status.
    const { data: decisions } = await req.userDb.from("mastery_decisions")
      .select("id,student_id,subject,skill_key,skill,decision,ai_status,teacher_status,reason,evidence,created_at").order("created_at", { ascending: false }).limit(1000);
    const skills = (students || []).flatMap(s => applyDecisions(data.filter(r => r.student_id === s.id), (decisions || []).filter(d => d.student_id === s.id)));
    const ids = (students || []).map(s => s.id);
    const [admin, ...teaches] = await Promise.all([req.userDb.rpc("zivora_is_admin"), ...ids.map(id => req.userDb.rpc("zivora_is_teacher_of", { target_student: id }))]);
    const canDecide = new Set(ids.filter((_, i) => admin.data === true || teaches[i].data === true));
    // Mastery Framework strands, per learner, from the skills tagged with an objective id.
    const strands = (students || []).map(s => ({ student_id: s.id, subjects: strandsFromProgress(data.filter(r => r.student_id === s.id)) }))
      .filter(x => x.subjects.length);
    const { data: obs } = await req.userDb.from("observations")
      .select("id,student_id,subject,objective_id,objective,observed_on,result,support,note,recorder_role,created_at")
      .order("observed_on", { ascending: false }).limit(300);
    res.json({ statuses: STATUSES, meaning: STATUS_MEANING, stages: STAGES, learners: (students || []).map(s => ({ id: s.id, name: s.display_name, canDecide: canDecide.has(s.id) })), skills, strands, observations: obs || [], decisions: decisions || [] });
  });

  // The framework's objectives, for choosing what an observation is about.
  router.get("/framework", requireUser, (_req, res) => {
    res.json({
      stages: STAGES,
      subjects: Object.entries(SUBJECTS).map(([key, sub]) => ({ key, name: sub.name })),
      objectives: objectives().map(o => ({ id: o.id, subject: o.subject, strand: o.strand, stage: o.stage, text: o.text }))
    });
  });

  // A parent or the learner's teacher records what they saw (migration 015).
  // The database checks who may add it and stamps who did; the server checks
  // the objective and then updates the learner's skills.
  router.post("/:studentId/observations", requireUser, limit, async (req, res) => {
    if (!isUuid(req.params.studentId)) return res.status(400).json({ error: "Choose a learner." });
    const b = req.body || {};
    const obj = findObjective(typeof b.objective_id === "string" ? b.objective_id.trim() : "");
    if (!obj) return res.status(400).json({ error: "Choose a skill from the framework." });
    if (!RESULTS.includes(b.result)) return res.status(400).json({ error: "Choose how it went." });
    if (!SUPPORT_LEVELS.includes(b.support)) return res.status(400).json({ error: "Choose how much help was given." });
    if (typeof b.observed_on !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(b.observed_on)) return res.status(400).json({ error: "Choose the date you saw it." });
    const note = typeof b.note === "string" ? b.note.trim().slice(0, 1000) : "";
    const { data, error } = await req.userDb.from("observations").insert([{
      student_id: req.params.studentId, subject: obj.subject, objective_id: obj.id, objective: obj.text,
      observed_on: b.observed_on, result: b.result, support: b.support, note, recorder_role: "parent"
    }]).select("id,recorder_role").single();
    if (error) {
      if (/future|last year/.test(error.message || "")) return res.status(400).json({ error: error.message });
      return res.status(403).json({ error: "Only this learner's parent or teacher can record an observation." });
    }
    await refreshQuietly(adminClient, req.params.studentId);
    res.status(201).json({ id: data.id, recorder_role: data.recorder_role });
  });

  // The learner's teacher (or an admin) confirms a skill's level, lowers it
  // with a reason, or asks for more practice (027). Kept as history.
  router.post("/:studentId/decisions", requireUser, limit, async (req, res) => {
    if (!adminClient) return res.status(503).json({ error: "Mastery tracking is not set up on this server yet." });
    const sid = req.params.studentId;
    if (!isUuid(sid)) return res.status(400).json({ error: "Choose a learner." });
    const [t, a] = await Promise.all([
      req.userDb.rpc("zivora_is_teacher_of", { target_student: sid }),
      req.userDb.rpc("zivora_is_admin")
    ]);
    if (t.data !== true && a.data !== true) return res.status(403).json({ error: "Only this learner's teacher can decide on a level." });
    const { data: row } = await adminClient.from("skill_progress").select("subject,skill_key,skill,status,independent_count,supported_count,not_yet_count,last_checked")
      .eq("student_id", sid).eq("subject", String(req.body?.subject || "")).eq("skill_key", String(req.body?.skill_key || "")).maybeSingle();
    if (!row) return res.status(404).json({ error: "Skill not found." });
    const d = cleanDecision(req.body, row.status);
    if (d.error) return res.status(400).json({ error: d.error });
    const { data, error } = await adminClient.from("mastery_decisions").insert({
      student_id: sid, subject: row.subject, skill_key: row.skill_key, skill: row.skill, ai_status: row.status, ...d, decided_by: req.user.id,
      evidence: { independent: row.independent_count, supported: row.supported_count, not_yet: row.not_yet_count, last_checked: row.last_checked }
    }).select("id,decision,teacher_status").single();
    if (error) return res.status(500).json({ error: "Could not save the decision. Please try again." });
    res.status(201).json(data);
  });

  // A parent or the learner's teacher asks for a recalculation.
  router.post("/:studentId/refresh", requireUser, limit, async (req, res) => {
    if (!adminClient) return res.status(503).json({ error: "Mastery tracking is not set up on this server yet." });
    if (!isUuid(req.params.studentId)) return res.status(400).json({ error: "Choose a learner." });
    const [g, t, a] = await Promise.all([
      req.userDb.rpc("zivora_is_guardian_of", { target_student: req.params.studentId }),
      req.userDb.rpc("zivora_is_teacher_of", { target_student: req.params.studentId }),
      req.userDb.rpc("zivora_is_admin")
    ]);
    if (g.data !== true && t.data !== true && a.data !== true) return res.status(403).json({ error: "Only this learner's parent or teacher can do that." });
    try { res.json({ skills: await refreshMastery(adminClient, req.params.studentId) }); }
    catch (e) { console.error("Mastery refresh failed:", e?.message || e); res.status(500).json({ error: "Could not update skills." }); }
  });
  return router;
}
