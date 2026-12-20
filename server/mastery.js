// Mastery worked out from evidence (see mastery-core.js). The server
// recalculates a learner's skills after a teacher approves a check-in and after
// a tutor session ends, and parents and teachers read the result here.
import express from "express";
import rateLimit from "express-rate-limit";
import { checkInAttempts, tutorAttempts, progressRows, STATUSES, STATUS_MEANING } from "./mastery-core.js";
import { strandsFromProgress, STAGES } from "./mastery-framework.js";

const isUuid = v => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

// Rebuilds skill_progress for one learner from all their evidence.
export async function refreshMastery(adminClient, studentId) {
  const [c, t] = await Promise.all([
    adminClient.from("ai_assessments").select("id,subject,status,items,started_at,finished_at").eq("student_id", studentId).eq("status", "approved").limit(500),
    adminClient.from("tutor_sessions").select("id,subject,evidence,started_at").eq("student_id", studentId).limit(1000)
  ]);
  if (c.error) throw c.error;
  if (t.error) throw t.error;
  const rows = progressRows(studentId, [...checkInAttempts(c.data), ...tutorAttempts(t.data)]);
  if (!rows.length) return 0;
  const { error } = await adminClient.from("skill_progress")
    .upsert(rows.map(r => ({ ...r, updated_at: new Date().toISOString() })), { onConflict: "student_id,subject,skill_key" });
  if (error) throw error;
  return rows.length;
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
    // Mastery Framework strands, per learner, from the skills tagged with an objective id.
    const strands = (students || []).map(s => ({ student_id: s.id, subjects: strandsFromProgress(data.filter(r => r.student_id === s.id)) }))
      .filter(x => x.subjects.length);
    res.json({ statuses: STATUSES, meaning: STATUS_MEANING, stages: STAGES, learners: (students || []).map(s => ({ id: s.id, name: s.display_name })), skills: data, strands });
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
