// Learning pathways (syllabi), lesson plans and progress reports. The AI
// drafts each one from the learner's recorded evidence, on a parent's or the
// learner's teacher's request. A pathway becomes the active programme only when
// the learner's teacher (or an admin) approves it; earlier versions are kept.
// Parents read every version and can ask for a new draft, but do not approve.
// Only this server writes these tables (service_role key).
import { approvedLevel } from "./levels.js";
import express from "express";
import rateLimit from "express-rate-limit";
import {
  PLAN_SUBJECTS, PATHWAY_SCHEMA, cleanPathwayRequest, pathwayInstructions, pathwayInput,
  LESSON_SCHEMA, lessonInstructions, lessonInput, nextUnit, cleanDelivery,
  REPORT_SCHEMA, weekOf, monthOf, reportFacts, reportInstructions, reportInput, learnerFacts, cleanToSchema
} from "./plans-core.js";
import { ageFrom, localDay, startLevel, offered } from "./assessment-core.js";
import { skillsForAi } from "./mastery-core.js";
import { withDecisions } from "./mastery.js";
import { frameworkForAi, strandsFromProgress, subjectKeyByName } from "./mastery-framework.js";
import { curriculumForPlanner, curriculumForLesson } from "./curriculum-map.js";

const isUuid = v => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const clip = (v, n) => String(v ?? "").slice(0, n);

export function planRoutes({ requireUser, adminClient, ai, timeZone = "Asia/Karachi", now = () => new Date() }) {
  const router = express.Router();
  const aiLimit = rateLimit({ windowMs: 60_000, limit: 6, standardHeaders: "draft-7", legacyHeaders: false, keyGenerator: req => req.user?.id || "anonymous" });
  const limit = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false, keyGenerator: req => req.user?.id || "anonymous" });
  const ready = (_req, res, next) => {
    if (!adminClient) return res.status(503).json({ error: "Plans are not set up on this server yet." });
    if (!ai) return res.status(503).json({ error: "The AI service is not set up on this server yet." });
    next();
  };
  const needServer = (_req, res, next) => (adminClient ? next() : res.status(503).json({ error: "Plans are not set up on this server yet." }));

  // A parent in the learner's family, the learner's teacher, or an admin.
  async function adultFor(req, res, studentId) {
    if (!isUuid(studentId)) { res.status(400).json({ error: "Choose a learner." }); return false; }
    const [g, t, a] = await Promise.all([
      req.userDb.rpc("zivora_is_guardian_of", { target_student: studentId }),
      req.userDb.rpc("zivora_is_teacher_of", { target_student: studentId }),
      req.userDb.rpc("zivora_is_admin")
    ]);
    if (g.data === true || t.data === true || a.data === true) return true;
    res.status(403).json({ error: "Only this learner's parent or teacher can do that." });
    return false;
  }
  // The learner's teacher, or an admin: the people who approve a pathway.
  async function teacherFor(req, res, studentId, message = "Only this learner's teacher can approve or reject a pathway.") {
    const [t, a] = await Promise.all([
      req.userDb.rpc("zivora_is_teacher_of", { target_student: studentId }),
      req.userDb.rpc("zivora_is_admin")
    ]);
    if (t.data === true || a.data === true) return true;
    res.status(403).json({ error: message });
    return false;
  }
  async function student(id) {
    const { data } = await adminClient.from("students").select("*").eq("id", id).maybeSingle();   // "*": includes optional_subjects once migration 011 is applied
    return data;
  }
  const today = () => localDay(now(), timeZone);

  // ---------- reading (Row Level Security decides who sees what) ----------

  router.get("/review", requireUser, async (req, res) => {
    const [p, l, r, s] = await Promise.all([
      req.userDb.from("pathway_versions").select("id,student_id,subject,version,status,content,request,change_reason,evidence_used,reviewed_at,review_note,edited_at,created_at").order("created_at", { ascending: false }).limit(200),
      req.userDb.from("lesson_plans").select("id,student_id,pathway_id,subject,unit,status,plan,delivery,edited_at,created_at,updated_at").order("created_at", { ascending: false }).limit(100),
      req.userDb.from("progress_reports").select("id,student_id,kind,period_start,period_end,facts,content,teacher_comment,teacher_comment_at,status,review_note,reviewed_at,edited_at,created_at").order("created_at", { ascending: false }).limit(60),
      req.userDb.from("students").select("id,display_name").order("created_at")
    ]);
    if (p.error || l.error || r.error) return res.status(400).json({ error: "Could not load plans." });
    // Which learners this account may approve pathways for (their teacher, or an admin).
    const ids = (s.data || []).map(x => x.id);
    const [admin, ...teaches] = await Promise.all([
      req.userDb.rpc("zivora_is_admin"),
      ...ids.map(id => req.userDb.rpc("zivora_is_teacher_of", { target_student: id }))
    ]);
    const canReview = ids.filter((_, i) => admin.data === true || teaches[i].data === true);
    // Reports still waiting for the teacher, for a parent who can't read drafts (026): when, never what.
    let waitingReports = [];
    const others = ids.filter(id => !canReview.includes(id));
    if (adminClient && others.length) {
      const { data: w } = await adminClient.from("progress_reports").select("student_id,kind,period_start,period_end,created_at")
        .in("student_id", others).eq("status", "draft").order("created_at", { ascending: false }).limit(20);
      waitingReports = w || [];
    }
    res.json({
      ready: Boolean(adminClient && ai), subjects: PLAN_SUBJECTS, thisWeek: weekOf(today()),
      learners: (s.data || []).map(x => ({ id: x.id, name: x.display_name, canReview: canReview.includes(x.id) })),
      pathways: p.data, lessons: l.data, reports: r.data, waitingReports,
      schemas: { pathway: PATHWAY_SCHEMA, lesson: LESSON_SCHEMA, report: REPORT_SCHEMA }
    });
  });

  // ---------- pathways ----------

  router.post("/pathways", requireUser, ready, aiLimit, async (req, res) => {
    const studentId = req.body?.student_id;
    if (!(await adultFor(req, res, studentId))) return;
    const request = cleanPathwayRequest(req.body);
    if (request.error) return res.status(400).json({ error: request.error });
    try {
      const s = await student(studentId);
      if (!offered(request.subject, s)) return res.status(409).json({ error: `${request.subject} is optional. Turn it on for this learner first (Assessments page).` });
      // The syllabus starts from the learner's approved stage (046), else from their age band.
      const planLevel = (await approvedLevel(adminClient, studentId, request.subject)) || startLevel(ageFrom(s?.date_of_birth, now()));
      const [a, sp, ts, mr, prev, last] = await Promise.all([
        adminClient.from("assessment_records").select("assessment_type,assessed_on,assessed_at,teacher_notes,confidence,extra").eq("student_id", studentId).eq("subject", request.subject).order("assessed_at", { ascending: false }).limit(5),
        adminClient.from("skill_progress").select("subject,skill_key,skill,status,independent_count,supported_count,not_yet_count,last_checked,next_review").eq("student_id", studentId).eq("subject", request.subject).limit(60)
          .then(async r => ({ ...r, data: await withDecisions(adminClient, studentId, r.data) })),
        adminClient.from("tutor_sessions").select("started_at,goal,summary").eq("student_id", studentId).eq("subject", request.subject).eq("status", "finished").order("started_at", { ascending: false }).limit(5),
        adminClient.from("mastery_records").select("skill,status,evidence,observed_on").eq("student_id", studentId).eq("subject", request.subject).limit(20),
        adminClient.from("pathway_versions").select("id,version,content").eq("student_id", studentId).eq("subject", request.subject).eq("status", "approved").maybeSingle(),
        adminClient.from("pathway_versions").select("version").eq("student_id", studentId).eq("subject", request.subject).order("version", { ascending: false }).limit(1)
      ]);
      const evidence = {
        assessments: (a.data || []).map(r => ({ date: r.assessed_on || clip(r.assessed_at, 10), type: clip(r.assessment_type, 80), support: r.confidence, notes: clip(r.teacher_notes, 1500), carry_on_from: r.extra?.resume_plan ? clip(r.extra.resume_plan, 500) : undefined })),
        skills: (sp.data || []).map(x => ({ skill: x.skill, status: x.status, on_own: x.independent_count, with_help: x.supported_count, not_yet: x.not_yet_count, last_checked: x.last_checked })),
        tutor_sessions: (ts.data || []).map(x => ({ date: clip(x.started_at, 10), goal: clip(x.goal, 200), worked_on: clip(x.summary?.worked_on, 300), independent: clip(x.summary?.independent, 300), with_help: clip(x.summary?.with_help, 300), misconceptions: clip(x.summary?.misconceptions, 300), next_step: clip(x.summary?.next_step, 300) })),
        parent_skill_notes: (mr.data || []).map(x => ({ skill: clip(x.skill, 150), status: clip(x.status, 60), evidence: clip(x.evidence, 300), date: x.observed_on })),
        // Mastery Framework: where the learner is in each strand, and the objectives to plan from.
        framework_strands: strandsFromProgress(sp.data || [])[0]?.strands.map(x => ({ strand: x.strand, working_stage: x.working_stage, secure_stages: x.secure_stages, evidence: x.evidence })) || null,
        framework: frameworkForAi(subjectKeyByName(request.subject), planLevel, { all: true, below: 2, above: 1 }),
        // Curriculum Map: what comes next from the evidence, prerequisites and resources.
        curriculum: curriculumForPlanner(subjectKeyByName(request.subject), sp.data || [], { level: planLevel })
      };
      const usage = {};
      const content = await ai.generateJson({
        instructions: pathwayInstructions(),
        input: pathwayInput({ learner: learnerFacts(s, ageFrom(s?.date_of_birth, now())), request, evidence, previous: prev.data?.content || null }),
        schemaName: "zivora_pathway", schema: PATHWAY_SCHEMA, maxOutputTokens: 6000, usage
      });
      const version = ((last.data || [])[0]?.version || 0) + 1;
      const { data, error } = await adminClient.from("pathway_versions").insert({
        student_id: studentId, subject: request.subject, version, status: "draft", content, request,
        change_reason: request.change_reason || (prev.data ? "Revision" : "First version"),
        evidence_used: { assessments: evidence.assessments.length, skills: evidence.skills.length, tutor_sessions: evidence.tutor_sessions.length, parent_skill_notes: evidence.parent_skill_notes.length, based_on_version: prev.data?.version || null },
        requested_by: req.user.id, ai_model: clip(ai.model || ai.name, 100), usage
      }).select("id,version,status").single();
      if (error) throw error;
      res.status(201).json(data);
    } catch (e) {
      console.error("Drafting a pathway failed:", e?.message || e);
      res.status(500).json({ error: "Zivora couldn't draft the pathway. Please try again." });
    }
  });

  // Approve (becomes the active programme; the previous one is kept as superseded) or reject a draft.
  router.post("/pathways/:id/review", requireUser, needServer, limit, async (req, res) => {
    if (!isUuid(req.params.id)) return res.status(404).json({ error: "Pathway not found." });
    const { data: row } = await adminClient.from("pathway_versions").select("id,student_id,subject,status").eq("id", req.params.id).maybeSingle();
    if (!row) return res.status(404).json({ error: "Pathway not found." });
    if (!(await teacherFor(req, res, row.student_id))) return;
    if (row.status !== "draft") return res.status(409).json({ error: "Only a draft can be approved or rejected." });
    const action = req.body?.action, note = clip(req.body?.note, 2000).trim() || null;
    const stamp = { reviewed_by: req.user.id, reviewed_at: now().toISOString(), review_note: note };
    if (action === "reject") {
      await adminClient.from("pathway_versions").update({ status: "rejected", ...stamp }).eq("id", row.id).eq("status", "draft");
      return res.json({ status: "rejected" });
    }
    if (action !== "approve") return res.status(400).json({ error: "Choose approve or reject." });
    await adminClient.from("pathway_versions").update({ status: "superseded" }).eq("student_id", row.student_id).eq("subject", row.subject).eq("status", "approved");
    const { data, error } = await adminClient.from("pathway_versions").update({ status: "approved", ...stamp }).eq("id", row.id).eq("status", "draft").select("id");
    if (error || !data?.length) return res.status(409).json({ error: "This pathway was already reviewed." });
    res.json({ status: "approved" });
  });

  // ---------- lessons ----------

  router.post("/lessons", requireUser, ready, aiLimit, async (req, res) => {
    const pathwayId = req.body?.pathway_id;
    if (!isUuid(pathwayId)) return res.status(400).json({ error: "Choose an approved pathway." });
    const { data: pathway } = await adminClient.from("pathway_versions").select("id,student_id,subject,status,content").eq("id", pathwayId).maybeSingle();
    if (!pathway) return res.status(404).json({ error: "Pathway not found." });
    if (!(await adultFor(req, res, pathway.student_id))) return;
    if (pathway.status !== "approved") return res.status(409).json({ error: "Approve the pathway before planning lessons from it." });
    try {
      const s = await student(pathway.student_id);
      const [lp, sp] = await Promise.all([
        adminClient.from("lesson_plans").select("unit,status,plan,delivery,created_at").eq("pathway_id", pathway.id).order("created_at", { ascending: false }).limit(20),
        adminClient.from("skill_progress").select("subject,skill_key,skill,status,next_review,last_checked").eq("student_id", pathway.student_id).eq("subject", pathway.subject).limit(40)
          .then(async r => ({ ...r, data: await withDecisions(adminClient, pathway.student_id, r.data) }))
      ]);
      const unit = nextUnit(pathway, lp.data || []);
      if (!unit) return res.status(409).json({ error: "This pathway has no units to plan from." });
      const usage = {};
      const plan = await ai.generateJson({
        instructions: lessonInstructions(),
        input: lessonInput({
          learner: learnerFacts(s, ageFrom(s?.date_of_birth, now())), pathway, unit, curriculum: curriculumForLesson(unit),
          skills: skillsForAi(sp.data || [], today()),
          lastLessons: (lp.data || []).slice(0, 4).map(l => ({ unit: l.unit, status: l.status, objective: clip(l.plan?.objective, 200), taught: clip(l.delivery?.taught, 300), unfinished: clip(l.delivery?.unfinished, 300) }))
        }),
        schemaName: "zivora_lesson", schema: LESSON_SCHEMA, maxOutputTokens: 3000, usage
      });
      const { data, error } = await adminClient.from("lesson_plans").insert({
        student_id: pathway.student_id, pathway_id: pathway.id, subject: pathway.subject, unit: clip(unit.title, 300),
        plan, requested_by: req.user.id, ai_model: clip(ai.model || ai.name, 100), usage
      }).select("id,unit,status").single();
      if (error) throw error;
      res.status(201).json(data);
    } catch (e) {
      console.error("Planning a lesson failed:", e?.message || e);
      res.status(500).json({ error: "Zivora couldn't plan the lesson. Please try again." });
    }
  });

  // What was actually taught (blueprint: never assume a planned lesson happened).
  router.post("/lessons/:id/delivery", requireUser, needServer, limit, async (req, res) => {
    if (!isUuid(req.params.id)) return res.status(404).json({ error: "Lesson not found." });
    const { data: row } = await adminClient.from("lesson_plans").select("id,student_id").eq("id", req.params.id).maybeSingle();
    if (!row) return res.status(404).json({ error: "Lesson not found." });
    if (!(await adultFor(req, res, row.student_id))) return;
    const d = cleanDelivery(req.body);
    if (d.error) return res.status(400).json({ error: d.error });
    const { error } = await adminClient.from("lesson_plans").update({
      status: d.status, delivery: { taught: d.taught, unfinished: d.unfinished, notes: d.notes, recorded_by: req.user.id, at: now().toISOString() }
    }).eq("id", row.id);
    if (error) return res.status(500).json({ error: "Could not save. Please try again." });
    res.json({ status: d.status });
  });

  // ---------- reports ----------

  router.post("/reports", requireUser, ready, aiLimit, async (req, res) => {
    const studentId = req.body?.student_id;
    if (!(await adultFor(req, res, studentId))) return;
    const kind = req.body?.kind === "monthly" ? "monthly" : "weekly";
    const day = /^\d{4}-\d{2}-\d{2}$/.test(req.body?.week_of || "") ? req.body.week_of : today();
    const { start, end } = kind === "monthly" ? monthOf(day) : weekOf(day);
    try {
      const s = await student(studentId);
      // A day either side, then filtered by the family's local day.
      const from = new Date(Date.parse(start + "T00:00:00Z") - 86_400_000).toISOString(), to = new Date(Date.parse(end + "T23:59:59Z") + 86_400_000).toISOString();
      const [ts, ci, sp, rf, lp] = await Promise.all([
        adminClient.from("tutor_sessions").select("subject,status,goal,summary,evidence,wellbeing_flag,started_at,finished_at,last_activity_at").eq("student_id", studentId).gte("started_at", from).lte("started_at", to).order("started_at").limit(kind === "monthly" ? 300 : 100),
        adminClient.from("ai_assessments").select("subject,status,result,wellbeing_flag,started_at,finished_at").eq("student_id", studentId).gte("started_at", from).lte("started_at", to).limit(50),
        adminClient.from("skill_progress").select("subject,skill_key,skill,status,independent_count,supported_count,not_yet_count,last_checked,next_review").eq("student_id", studentId).limit(200)
          .then(async r => ({ ...r, data: await withDecisions(adminClient, studentId, r.data) })),
        adminClient.from("learner_reflections").select("reflected_on,learned,challenge,feeling,created_at").eq("student_id", studentId).gte("reflected_on", start).lte("reflected_on", end).limit(30),
        adminClient.from("lesson_plans").select("subject,unit,status,plan,delivery,created_at,updated_at").eq("student_id", studentId).gte("updated_at", from).limit(30)
      ]);
      const strands = strandsFromProgress(sp.data || []);
      const inWeek = t => { const d = localDay(t, timeZone); return d >= start && d <= end; };
      const data = { tutorSessions: (ts.data || []).filter(x => inWeek(x.started_at)), checkIns: (ci.data || []).filter(x => inWeek(x.started_at)), skills: sp.data || [], reflections: rf.data || [], lessons: lp.data || [] };
      const facts = reportFacts({ start, end, ...data, dayOf: t => localDay(t, timeZone) });
      const usage = {};
      const content = await ai.generateJson({
        instructions: reportInstructions(kind),
        input: reportInput({ learner: learnerFacts(s, ageFrom(s?.date_of_birth, now())), facts, ...data, strands }),
        schemaName: "zivora_progress_report", schema: REPORT_SCHEMA, maxOutputTokens: 4000, usage
      });
      // A new report is a draft: parents read it once the learner's teacher approves it (026).
      const { data: saved, error } = await adminClient.from("progress_reports").insert({
        student_id: studentId, kind, period_start: start, period_end: end, facts, content, status: "draft",
        requested_by: req.user.id, ai_model: clip(ai.model || ai.name, 100), usage
      }).select("id,period_start,period_end,status").single();
      if (error) throw error;
      res.status(201).json(saved);
    } catch (e) {
      console.error("Writing a report failed:", e?.message || e);
      res.status(500).json({ error: "Zivora couldn't write the report. Please try again." });
    }
  });

  // The learner's teacher (or an admin) adds or changes their own comment on a
  // report. It is shown apart from the AI's write-up.
  router.post("/reports/:id/comment", requireUser, needServer, limit, async (req, res) => {
    if (!isUuid(req.params.id)) return res.status(404).json({ error: "Report not found." });
    const { data: row } = await adminClient.from("progress_reports").select("id,student_id").eq("id", req.params.id).maybeSingle();
    if (!row) return res.status(404).json({ error: "Report not found." });
    if (!(await teacherFor(req, res, row.student_id, "Only this learner's teacher can comment on a report."))) return;
    const comment = clip(req.body?.comment, 4000).trim();
    const { error } = await adminClient.from("progress_reports").update({
      teacher_comment: comment || null, teacher_comment_by: comment ? req.user.id : null, teacher_comment_at: comment ? now().toISOString() : null
    }).eq("id", row.id);
    if (error) return res.status(500).json({ error: "Could not save the comment. Please try again." });
    res.json({ saved: Boolean(comment) });
  });

  // The learner's teacher (or an admin) approves a draft report, so parents can
  // read it, or sends it back with a note (026).
  router.post("/reports/:id/review", requireUser, needServer, limit, async (req, res) => {
    if (!isUuid(req.params.id)) return res.status(404).json({ error: "Report not found." });
    const { data: row } = await adminClient.from("progress_reports").select("id,student_id,status").eq("id", req.params.id).maybeSingle();
    if (!row) return res.status(404).json({ error: "Report not found." });
    if (!(await teacherFor(req, res, row.student_id, "Only this learner's teacher can approve a report."))) return;
    const action = req.body?.action;
    if (action !== "approve" && action !== "reject") return res.status(400).json({ error: "Choose approve or send back." });
    if (row.status !== "draft") return res.status(409).json({ error: "This report has already been reviewed." });
    const { data, error } = await adminClient.from("progress_reports").update({
      status: action === "approve" ? "approved" : "rejected", reviewed_by: req.user.id, reviewed_at: now().toISOString(),
      review_note: clip(req.body?.note, 2000).trim() || null
    }).eq("id", row.id).eq("status", "draft").select("id");
    if (error || !data?.length) return res.status(409).json({ error: "This report has already been reviewed." });
    res.json({ status: action === "approve" ? "approved" : "rejected" });
  });

  // The learner's teacher (or an admin) edits AI work before it is used (026):
  // a draft report, a draft pathway or a planned lesson. The AI's first version
  // is kept beside the edited one.
  function editRoute(path, table, column, aiColumn, schema, editable, what) {
    router.post(path, requireUser, needServer, limit, async (req, res) => {
      if (!isUuid(req.params.id)) return res.status(404).json({ error: what + " not found." });
      const { data: row } = await adminClient.from(table).select(`id,student_id,status,${column},${aiColumn}`).eq("id", req.params.id).maybeSingle();
      if (!row) return res.status(404).json({ error: what + " not found." });
      if (!(await teacherFor(req, res, row.student_id, `Only this learner's teacher can edit this ${what.toLowerCase()}.`))) return;
      if (row.status !== editable) return res.status(409).json({ error: `Only a ${editable === "planned" ? "planned lesson" : "draft"} can be edited.` });
      const body = req.body?.[column];
      if (!body || typeof body !== "object" || Array.isArray(body)) return res.status(400).json({ error: "Nothing to save." });
      const cleaned = cleanToSchema(schema, body);
      const { data, error } = await adminClient.from(table).update({
        [column]: cleaned, [aiColumn]: row[aiColumn] ?? row[column], edited_by: req.user.id, edited_at: now().toISOString()
      }).eq("id", row.id).eq("status", editable).select("id");
      if (error || !data?.length) return res.status(409).json({ error: "This was reviewed meanwhile. Please reload." });
      res.json({ saved: true });
    });
  }
  editRoute("/reports/:id/edit", "progress_reports", "content", "ai_content", REPORT_SCHEMA, "draft", "Report");
  editRoute("/pathways/:id/edit", "pathway_versions", "content", "ai_content", PATHWAY_SCHEMA, "draft", "Pathway");
  editRoute("/lessons/:id/edit", "lesson_plans", "plan", "ai_plan", LESSON_SCHEMA, "planned", "Lesson");

  return router;
}
