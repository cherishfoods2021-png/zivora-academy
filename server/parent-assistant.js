// The AI assistant for parents (migration 037). A guardian asks about one of
// their own children. Every record is read as that guardian (req.userDb), so
// the database's rules decide what the assistant can see; nothing is read
// with the server's own key except today's question count. The AI's answer
// is shown, not stored; only who asked, about which child, when and the
// token use are kept. Off until ZIVORA_PARENT_ASSISTANT=on is set on Railway
// (it adds AI cost per question).
import express from "express";
import rateLimit from "express-rate-limit";
import { ageFrom, localDay } from "./assessment-core.js";
import { ASSISTANT_LIMITS, ANSWER_SCHEMA, assistantContext, assistantInput, assistantInstructions, cleanQuestion } from "./parent-assistant-core.js";

const isUuid = v => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export function parentAssistantRoutes({ requireUser, adminClient, ai, enabled = false, timeZone = "Asia/Karachi", now = () => new Date() }) {
  const router = express.Router();
  const limit = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: "draft-7", legacyHeaders: false, keyGenerator: req => req.user?.id || "anonymous" });
  const on = () => Boolean(enabled && ai && adminClient);
  async function usedToday(uid) {
    const start = new Date(now().getTime() - 24 * 3600_000).toISOString();
    const { data } = await adminClient.from("parent_assistant_usage").select("asked_at").eq("profile_id", uid).gte("asked_at", start);
    const day = localDay(now(), timeZone);
    return (data || []).filter(r => localDay(r.asked_at, timeZone) === day).length;
  }

  router.get("/status", requireUser, async (req, res) => {
    if (!on()) return res.json({ enabled: false });
    res.json({ enabled: true, left: Math.max(0, ASSISTANT_LIMITS.perDay - await usedToday(req.user.id)) });
  });

  router.post("/ask", requireUser, limit, async (req, res) => {
    if (!on()) return res.status(503).json({ error: "The parent assistant isn't switched on yet." });
    const studentId = req.body?.student_id;
    if (!isUuid(studentId)) return res.status(400).json({ error: "Choose your child." });
    const { data: guardian } = await req.userDb.rpc("zivora_is_guardian_of", { target_student: studentId });
    if (guardian !== true) return res.status(403).json({ error: "You can ask about your own children only." });
    const q = cleanQuestion(req.body);
    if (q.error) return res.status(400).json({ error: q.error });
    if (await usedToday(req.user.id) >= ASSISTANT_LIMITS.perDay) return res.status(429).json({ error: "That's today's questions used. You can ask again tomorrow, or write to the teacher in Messages." });
    try {
      const db = req.userDb;
      const sq = (table, cols) => db.from(table).select(cols).eq("student_id", studentId);
      const since30 = new Date(now().getTime() - 30 * 86400_000).toISOString().slice(0, 10);
      const [child, sk, dec, rp, ts, ci, pw, nt, sp, at, pj, rf] = await Promise.all([
        db.from("students").select("id,display_name,date_of_birth").eq("id", studentId).maybeSingle(),
        sq("skill_progress", "subject,skill_key,skill,status,independent_count,supported_count,not_yet_count,last_checked,next_review").limit(200),
        sq("mastery_decisions", "subject,skill_key,decision,created_at").order("created_at", { ascending: true }),
        sq("progress_reports", "kind,period_start,period_end,content,teacher_comment").eq("status", "approved").order("created_at", { ascending: false }).limit(2),
        sq("tutor_sessions", "subject,started_at,summary").order("started_at", { ascending: false }).limit(8),
        sq("ai_assessments", "subject,status,started_at").order("started_at", { ascending: false }).limit(8),
        sq("pathway_versions", "subject,content").eq("status", "approved"),
        sq("learner_notes", "kind,body,done_at,created_at").eq("withdrawn", false).order("created_at", { ascending: false }).limit(8),
        sq("support_plans", "subject,skill,gap,plan,status").order("created_at", { ascending: false }).limit(5),
        sq("attendance_records", "on_date,subject,status").gte("on_date", since30),
        sq("learner_projects", "title,kind,in_portfolio,body").eq("archived", false).limit(8),
        sq("learner_reflections", "reflected_on,learned,challenge,feeling").order("reflected_on", { ascending: false, nullsFirst: false }).limit(5)
      ]);
      if (!child.data) return res.status(403).json({ error: "You can ask about your own children only." });
      const context = assistantContext({
        today: localDay(now(), timeZone), child: child.data, age: ageFrom(child.data.date_of_birth, now()),
        skills: sk.data, decisions: dec.data, reports: rp.data, sessions: ts.data, checkIns: ci.data, pathways: pw.data,
        notes: nt.data, plans: sp.data, attendance: at.data, projects: pj.data, reflections: rf.data
      });
      const usage = {};
      const out = await ai.generateJson({
        instructions: assistantInstructions(), input: assistantInput(context, q.question, q.history),
        schemaName: "zivora_parent_answer", schema: ANSWER_SCHEMA, maxOutputTokens: 900, usage
      });
      await adminClient.from("parent_assistant_usage").insert({ profile_id: req.user.id, student_id: studentId, ai_model: String(ai.model || ai.name || "").slice(0, 100), usage });
      res.json({
        answer: String(out?.answer || "").slice(0, 4000),
        based_on: (Array.isArray(out?.based_on) ? out.based_on : []).map(x => String(x).slice(0, 80)).slice(0, 8),
        ask_teacher: Boolean(out?.ask_teacher),
        left: Math.max(0, ASSISTANT_LIMITS.perDay - await usedToday(req.user.id))
      });
    } catch (e) {
      console.error("Parent assistant failed:", e?.message || e);
      res.status(500).json({ error: "The assistant couldn't answer just now. Please try again." });
    }
  });

  return router;
}
