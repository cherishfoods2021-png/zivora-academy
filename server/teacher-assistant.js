// The AI teaching assistant (migration 038). A teacher asks a question,
// optionally about one learner they teach; the server reads that learner's
// recorded evidence with its own key, asks the AI through ai-provider.js, and
// keeps the question and answer. Only the learner's teacher (or an owner or
// academic admin) can ask about a learner. Each teacher can ask a set number
// of questions a day, so the AI cost stays bounded.
import express from "express";
import rateLimit from "express-rate-limit";
import { ASSISTANT_SCHEMA, cleanQuestion, evidenceFor, assistantInstructions, assistantInput, cleanAnswer } from "./teacher-assistant-core.js";
import { ageFrom } from "./assessment-core.js";
import { withDecisions } from "./mastery.js";

const isUuid = v => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const DAILY_LIMIT = 40;

export function teacherAssistantRoutes({ requireUser, adminClient, ai, now = () => new Date(), dailyLimit = DAILY_LIMIT }) {
  const router = express.Router();
  const limit = rateLimit({ windowMs: 60_000, limit: 8, standardHeaders: "draft-7", legacyHeaders: false, keyGenerator: req => req.user?.id || "anonymous" });
  const ready = (_req, res, next) => {
    if (!adminClient) return res.status(503).json({ error: "The teaching assistant is not set up on this server yet." });
    if (!ai) return res.status(503).json({ error: "The AI service is not set up on this server yet." });
    next();
  };
  async function isTeacherOrAdmin(req) {
    const [t, a] = await Promise.all([req.userDb.rpc("zivora_is_any_teacher"), req.userDb.rpc("zivora_is_admin")]);
    return t.data === true || a.data === true;
  }

  async function evidence(studentId) {
    const q = (table, cols) => adminClient.from(table).select(cols).eq("student_id", studentId);
    const [st, sk, ci, ts, ob, sp, jn, pw, lp] = await Promise.all([
      adminClient.from("students").select("display_name,date_of_birth,optional_subjects").eq("id", studentId).maybeSingle(),
      q("skill_progress", "subject,skill_key,skill,status,independent_count,supported_count,not_yet_count,last_checked,next_review").order("last_checked", { ascending: false, nullsFirst: false }).limit(80),
      q("ai_assessments", "subject,status,result,started_at,finished_at").eq("status", "approved").order("started_at", { ascending: false }).limit(10),
      q("tutor_sessions", "subject,summary,started_at").order("started_at", { ascending: false }).limit(10),
      q("observations", "subject,objective,result,support,note,observed_on").order("observed_on", { ascending: false }).limit(15),
      q("support_plans", "subject,skill,gap,plan,status,outcome").order("created_at", { ascending: false }).limit(10),
      q("journal_entries", "area,observed_on,what_happened").order("observed_on", { ascending: false }).limit(10),
      q("pathway_versions", "subject,content,status").eq("status", "approved").order("version", { ascending: false }).limit(1),
      q("lesson_plans", "subject,unit,status,created_at").order("created_at", { ascending: false }).limit(5)
    ]);
    const s = st.data;
    if (!s) return null;
    const skills = await withDecisions(adminClient, studentId, sk.data || []);
    return evidenceFor({
      learner: { name: String(s.display_name || "").split(/\s+/)[0], age: ageFrom(s.date_of_birth, now()), optional_subjects: s.optional_subjects },
      skills: skills.map(r => ({ ...r, teacher_decision: r.teacher_decision && !r.teacher_decision.stale
        ? `${r.teacher_decision.kind}${r.teacher_decision.teacher_status ? " to " + r.teacher_decision.teacher_status : ""}` : null })),
      checkIns: ci.data || [], tutor: ts.data || [], observations: ob.data || [], plans: sp.data || [], journal: jn.data || [],
      pathway: (pw.data || [])[0] || null, lessons: lp.data || []
    });
  }

  router.post("/", requireUser, limit, ready, async (req, res) => {
    const q = cleanQuestion(req.body);
    if (q.error) return res.status(400).json({ error: q.error });
    if (q.studentId) {
      if (!isUuid(q.studentId)) return res.status(400).json({ error: "Choose a learner." });
      const [t, a] = await Promise.all([
        req.userDb.rpc("zivora_is_teacher_of", { target_student: q.studentId }),
        req.userDb.rpc("zivora_is_admin")
      ]);
      if (t.data !== true && a.data !== true) return res.status(403).json({ error: "You can ask about learners you teach." });
    } else if (!(await isTeacherOrAdmin(req))) {
      return res.status(403).json({ error: "The teaching assistant is for teachers." });
    }
    const since = new Date(now().getTime() - 86_400_000).toISOString();
    const { count } = await adminClient.from("teacher_assistant_requests").select("id", { count: "exact", head: true })
      .eq("teacher_profile_id", req.user.id).gte("created_at", since);
    if ((count || 0) >= dailyLimit) return res.status(429).json({ error: `You've asked ${dailyLimit} questions in the last day. Please try again later.` });
    try {
      const ev = q.studentId ? await evidence(q.studentId) : null;
      if (q.studentId && !ev) return res.status(404).json({ error: "That learner isn't in Zivora." });
      const usage = {};
      const raw = await ai.generateJson({
        instructions: assistantInstructions(), input: assistantInput({ question: q.question, evidence: ev }),
        schemaName: "zivora_teaching_assistant", schema: ASSISTANT_SCHEMA, maxOutputTokens: 2500, usage
      });
      const answer = cleanAnswer(raw);
      const { data: saved, error } = await adminClient.from("teacher_assistant_requests").insert({
        teacher_profile_id: req.user.id, student_id: q.studentId, question: q.question, answer,
        ai_model: String(ai.model || ai.name || "").slice(0, 100), usage
      }).select("id,created_at").single();
      if (error) throw error;
      res.status(201).json({ id: saved.id, created_at: saved.created_at, ...answer });
    } catch (e) {
      console.error("Teaching assistant failed:", e?.message || e);
      res.status(500).json({ error: "The assistant couldn't answer just now. Please try again." });
    }
  });

  return router;
}
