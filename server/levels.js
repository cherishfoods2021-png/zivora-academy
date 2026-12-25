// Stage levels and O Level readiness (see levels-core.js, migration 046).
// GET  /api/levels/:studentId          a learner's stage in each subject, for
//                                      the learner's parents, teacher and admins
//                                      (Row Level Security decides who reads).
// POST /api/levels/:studentId/suggest  the learner's teacher or an owner or
//                                      academic admin asks Zivora to suggest a
//                                      starting stage per subject from the
//                                      learner's assessments (one AI call).
// POST /api/levels/:studentId/stages   the same people approve Zivora's
//                                      suggestion (or place the learner at another
//                                      stage, with a reason) and confirm a move up.
//                                      Kept as history.
// The child's own view is GET /api/learner/levels (learner-home.js).
import express from "express";
import rateLimit from "express-rate-limit";
import { levelsFor, levelFor, cleanMove, subjectsFor, latestRecord, levelForStage, suggestionEvidence, suggestionInstructions, suggestionInput, cleanSuggestions, SUGGESTION_SCHEMA, READY_SHARE, EXAM_NOTE, STAGE_NAMES, OLEVEL_STAGE } from "./levels-core.js";
import { ageFrom } from "./assessment-core.js";
import { applyDecisions } from "./mastery-core.js";
import { SUBJECTS } from "./mastery-framework.js";

const isUuid = v => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const SKILL_COLS = "subject,skill_key,status,last_checked";
const STAGE_COLS = "id,subject,stage,kind,reason,evidence,decided_by_name,created_at";

// The check-in level (A-J) of the learner's approved stage in a subject, for
// pathways and check-ins to start from; null when no stage is approved (or
// before migration 046 is applied).
export async function approvedLevel(adminClient, studentId, subjectName) {
  try {
    const { data, error } = await adminClient.from("learner_stages").select("subject,stage,kind,created_at")
      .eq("student_id", studentId).eq("subject", subjectName).order("created_at", { ascending: false }).limit(50);
    if (error) return null;
    const rec = latestRecord(data || [], subjectName);
    return rec ? levelForStage(Math.min(rec.stage, 5)) : null;
  } catch { return null; }
}

// Reads one learner's skills, the teacher's decisions and the stage records
// through `db` (the signed-in user's client, or the server's for a learner).
export async function loadLevels(db, student) {
  const [sk, dec, st] = await Promise.all([
    db.from("skill_progress").select(SKILL_COLS).eq("student_id", student.id).limit(2000),
    db.from("mastery_decisions").select("subject,skill_key,decision,teacher_status,created_at").eq("student_id", student.id).limit(1000),
    db.from("learner_stages").select(STAGE_COLS).eq("student_id", student.id).order("created_at", { ascending: false }).limit(500)
  ]);
  if (sk.error) throw sk.error;
  // Before migration 027 or 046 is applied these reads fail; levels then have no decisions or no stages.
  const rows = applyDecisions(sk.data || [], dec.error ? [] : dec.data || []);
  return { rows, records: st.error ? [] : st.data || [], stagesReady: !st.error };
}

export function levelRoutes({ requireUser, adminClient, ai = null, now = () => new Date() }) {
  const router = express.Router();
  const limit = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false, keyGenerator: req => req.user?.id || "anonymous" });

  async function learnerFor(req, res) {
    // A learner's own login uses /api/learner/levels, which shows no goals or labels.
    const { data: own } = await req.userDb.from("students").select("id").eq("profile_id", req.user.id).maybeSingle();
    if (own) { res.status(403).json({ error: "Your stages are on your own home page." }); return null; }
    const sid = req.params.studentId;
    if (!isUuid(sid)) { res.status(400).json({ error: "Choose a learner." }); return null; }
    const { data } = await req.userDb.from("students").select("id,display_name,optional_subjects,enrolment_status,date_of_birth").eq("id", sid).maybeSingle();
    if (!data) { res.status(404).json({ error: "You can't see this learner's levels." }); return null; }
    return data;
  }
  async function canSet(req, sid) {
    const [t, a] = await Promise.all([
      req.userDb.rpc("zivora_is_teacher_of", { target_student: sid }),
      req.userDb.rpc("zivora_is_admin")
    ]);
    return t.data === true || a.data === true;
  }

  router.get("/:studentId", requireUser, limit, async (req, res) => {
    const student = await learnerFor(req, res);
    if (!student) return;
    try {
      const [{ rows, records, stagesReady }, can] = await Promise.all([loadLevels(req.userDb, student), canSet(req, student.id)]);
      res.json({
        learner: { id: student.id, name: student.display_name },
        can_set: can && stagesReady && Boolean(adminClient),
        can_suggest: can && stagesReady && Boolean(adminClient && ai),
        ready_share: READY_SHARE, exam_note: EXAM_NOTE, stages: STAGE_NAMES, o_level_stage: OLEVEL_STAGE,
        subjects: levelsFor(student, rows, records),
        history: records.slice(0, 50)
      });
    } catch (e) {
      console.error("Loading levels failed:", e?.message || e);
      res.status(500).json({ error: "Could not load the levels." });
    }
  });

  // Zivora reads the learner's assessments and suggests a starting stage for
  // each subject that has any. Nothing changes until a teacher or admin approves.
  const aiLimit = rateLimit({ windowMs: 60 * 60_000, limit: 10, standardHeaders: "draft-7", legacyHeaders: false, keyGenerator: req => req.user?.id || "anonymous" });
  router.post("/:studentId/suggest", requireUser, aiLimit, async (req, res) => {
    if (!adminClient || !ai) return res.status(503).json({ error: "Zivora's stage suggestions are not set up on this server yet." });
    const student = await learnerFor(req, res);
    if (!student) return;
    if (!(await canSet(req, student.id))) return res.status(403).json({ error: "Only this learner's teacher or an academy admin can ask for stage suggestions." });
    try {
      const [{ rows, stagesReady }, b, c] = await Promise.all([
        loadLevels(adminClient, student),
        adminClient.from("assessment_records").select("subject,topic,assessment_type,assessed_on,confidence,teacher_notes,extra").eq("student_id", student.id).order("assessed_on", { ascending: false }).limit(60),
        adminClient.from("ai_assessments").select("subject,status,current_level,started_at,finished_at,result").eq("student_id", student.id).eq("status", "approved").order("started_at", { ascending: false }).limit(60)
      ]);
      if (!stagesReady) return res.status(503).json({ error: "Levels are not set up on this server yet." });
      const evidence = suggestionEvidence(student, { baselines: b.data || [], checkins: c.data || [], rows, age: ageFrom(student.date_of_birth, now()) });
      if (!evidence.subjects.length) return res.status(409).json({ error: "There are no assessments for this learner yet. Start with a check-in in each subject." });
      const usage = {};
      const raw = await ai.generateJson({
        instructions: suggestionInstructions(), input: suggestionInput(student.display_name, evidence),
        schemaName: "zivora_stage_suggestion", schema: SUGGESTION_SCHEMA, maxOutputTokens: 3000, usage
      });
      const list = cleanSuggestions(raw, evidence);
      if (!list.length) return res.status(502).json({ error: "Zivora couldn't suggest stages just now. Please try again." });
      const { data, error } = await adminClient.from("learner_stages").insert(list.map(x => ({
        student_id: student.id, subject: x.subject, stage: x.stage, kind: "suggested", reason: x.reason,
        decided_by: req.user.id, decided_by_name: null,
        evidence: { confidence: x.confidence, check_next: x.check_next, sources: x.sources, ai_model: String(ai.model || ai.name || "").slice(0, 100), usage }
      }))).select(STAGE_COLS);
      if (error) throw error;
      res.status(201).json({ suggestions: data, without_evidence: subjectsFor(student).length - evidence.subjects.length });
    } catch (e) {
      console.error("Stage suggestion failed:", e?.message || e);
      res.status(500).json({ error: "Zivora couldn't suggest stages just now. Please try again." });
    }
  });

  router.post("/:studentId/stages", requireUser, limit, async (req, res) => {
    if (!adminClient) return res.status(503).json({ error: "Levels are not set up on this server yet." });
    const student = await learnerFor(req, res);
    if (!student) return;
    if (!(await canSet(req, student.id))) return res.status(403).json({ error: "Only this learner's teacher or an academy admin can set a stage." });
    const key = Object.keys(SUBJECTS).find(k => SUBJECTS[k].name === req.body?.subject);
    if (!key || !subjectsFor(student).includes(key)) return res.status(400).json({ error: "Choose a subject this learner studies." });
    try {
      // The level is worked out again on the server from the learner's own records.
      const { rows, records, stagesReady } = await loadLevels(adminClient, student);
      if (!stagesReady) return res.status(503).json({ error: "Levels are not set up on this server yet." });
      const level = levelFor(key, rows, records);
      const move = cleanMove(req.body, level);
      if (move.error) return res.status(400).json({ error: move.error });
      const { data: me } = await req.userDb.from("profiles").select("display_name").eq("id", req.user.id).maybeSingle();
      const { data, error } = await adminClient.from("learner_stages").insert({
        student_id: student.id, subject: level.subject, stage: move.stage, kind: move.kind, reason: move.reason,
        from_stage: level.stage, decided_by: req.user.id, decided_by_name: (me?.display_name || "").slice(0, 120) || null,
        suggestion_id: move.suggestion_id || null,
        evidence: { secure: level.secure, total: level.total, percent: level.percent, zivora_suggested: level.zivora_suggestion?.stage || null }
      }).select(STAGE_COLS).single();
      if (error) return res.status(500).json({ error: "Could not save the stage. Please try again." });
      res.status(201).json(data);
    } catch (e) {
      console.error("Saving a stage failed:", e?.message || e);
      res.status(500).json({ error: "Could not save the stage. Please try again." });
    }
  });
  return router;
}
