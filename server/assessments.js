// AI-run assessments. A child starts a check-in from their learner space; the
// server keeps the session, asks the AI for each question and mark, and writes
// the result. Children only ever get back the questions and friendly replies:
// marks, levels and reports go to parents and teachers.
//
// Only this server writes check-ins and AI results (with the service_role key),
// so a child cannot change their own marks. The learner's assigned teacher
// approves each result; parents can read results but not approve them.
import { aiOutOfCredits, AI_RESTING_MESSAGE } from "./ai-errors.js";
import { messageMode } from "./voice-core.js";
import { notifyWellbeing } from "./mailer.js";
import { approvedLevel } from "./levels.js";
import express from "express";
import { refreshQuietly, withDecisions } from "./mastery.js";
import { skillsForAi } from "./mastery-core.js";
import { frameworkForAi, objectiveFor } from "./mastery-framework.js";
import rateLimit from "express-rate-limit";
import {
  SUBJECTS, LIMITS, MARKS, LEVELS, isMark, ageFrom, startLevel, nextStep, outcomes, summarise, levelLabel,
  TURN_SCHEMA, FIRST_SCHEMA, REPORT_SCHEMA, assessorInstructions, turnInput, firstInput,
  reportInstructions, reportInput, recordFor, cleanAnswer, localDay, priorContext, RESULTS, SUPPORT_LEVELS, OPTIONAL_SUBJECTS, offered, probeText
} from "./assessment-core.js";

// A framework objective id from the AI is kept only if it is real and in this subject.
const idFor = (subjectName, id) => (objectiveFor(subjectName, id) ? { objective_id: id.trim() } : {});
const isUuid = v => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const keyOf = name => Object.keys(SUBJECTS).find(k => SUBJECTS[k].name === name);
const clip = (v, n) => String(v ?? "").slice(0, n);

// For the child: their conversation only.
const forChild = row => ({
  id: row.id,
  subject: row.subject,
  done: row.status !== "in_progress",
  messages: row.transcript.map(m => ({ from: m.role === "assistant" ? "zivora" : "me", text: m.text, ...(m.via === "voice" ? { spoken: true } : {}) }))
});

export function assessmentRoutes({ requireUser, adminClient, ai, timeZone = "Asia/Karachi", autoApprove = false, now = () => new Date(), alerts = {} }) {
  const router = express.Router();
  const limit = rateLimit({
    windowMs: 60_000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false,
    keyGenerator: req => req.user?.id || "anonymous"
  });
  const ready = (_req, res, next) => {
    if (!adminClient) return res.status(503).json({ error: "Check-ins are not set up on this server yet." });
    if (!ai) return res.status(503).json({ error: "The AI service is not set up on this server yet." });
    next();
  };

  // The signed-in user must be a learner (a child signed in as themselves).
  async function learner(req, res, next) {
    const { data, error } = await req.userDb.from("students")
      .select("*").eq("profile_id", req.user.id).maybeSingle();   // "*": includes optional_subjects once migration 011 is applied
    if (error || !data) return res.status(403).json({ error: "Only a learner can take a check-in." });
    req.student = data;
    next();
  }

  // The learner's assigned teacher (or an admin) approves AI results.
  // Parents see them but do not approve them.
  async function teacherOf(req, res, studentId) {
    const [t, a] = await Promise.all([
      req.userDb.rpc("zivora_is_teacher_of", { target_student: studentId }),
      req.userDb.rpc("zivora_is_admin")
    ]);
    if (t.data === true || a.data === true) return true;
    res.status(403).json({ error: "Only this learner's teacher can review check-ins." });
    return false;
  }

  async function loadSession(id) {
    const { data } = await adminClient.from("ai_assessments").select("*").eq("id", id).maybeSingle();
    return data;
  }
  // Saves only if nobody else changed the session meanwhile (two taps at once).
  async function saveSession(row, changes) {
    const { data, error } = await adminClient.from("ai_assessments").update(changes)
      .eq("id", row.id).eq("ai_calls", row.ai_calls).eq("status", "in_progress").select("*");
    if (error) throw error;
    return data && data[0];
  }

  async function writeRecord(row, summary, reviewer, reviewNote) {
    const rec = recordFor({ ...row, subjectKey: keyOf(row.subject) }, summary, reviewNote);
    const { data, error } = await adminClient.from("assessment_records").insert({
      student_id: row.student_id, ...rec,
      assessed_on: localDay(row.finished_at || now(), timeZone),
      client_ref: String(Date.now()),   // so the dashboard lists it like its own records
      assessed_by: reviewer, ai_assessment_id: row.id
    }).select("id").single();
    if (error) throw error;
    return data.id;
  }

  // Ends a check-in: marks, levels, and (with enough answers) the AI's report.
  async function finish(row, reason, extra = {}) {
    const items = extra.items ?? row.items;
    const summary = summarise(items);
    let report = null, calls = (extra.ai_calls ?? row.ai_calls);
    const usage = { ...(extra.usage ?? row.usage ?? {}) };
    if (summary.questions >= 3 && calls < LIMITS.maxAiCalls) {
      try {
        report = await ai.generateJson({
          instructions: reportInstructions(keyOf(row.subject), row.age_used),
          input: reportInput(items, summary), schemaName: "zivora_report", schema: REPORT_SCHEMA, maxOutputTokens: 2000, usage
        });
        calls++;
      } catch (e) { console.error("Assessment report failed:", e?.message || e); }
    }
    const changes = {
      ...extra, items, ai_calls: calls, usage, status: "awaiting_review", end_reason: clip(reason, 200),
      finished_at: now().toISOString(), result: { summary, report }
    };
    const saved = await saveSession(row, changes);
    if (saved && autoApprove) {
      const recId = await writeRecord(saved, summary, null, "");
      await adminClient.from("ai_assessments").update({ status: "approved", assessment_record_id: recId, reviewed_at: now().toISOString() }).eq("id", saved.id);
      await refreshQuietly(adminClient, saved.student_id);
    }
    return saved;
  }

  // Latest assessment records in this subject, and whether a check-in has
  // started since the newest one (then its resume plan has been used).
  async function contextFor(studentId, subjectName, currentId = null) {
    let skills = null;
    try {
      const { data: sp } = await adminClient.from("skill_progress").select("subject,skill_key,skill,status,next_review,last_checked")
        .eq("student_id", studentId).eq("subject", subjectName).order("last_checked", { ascending: false }).limit(40);
      if (sp?.length) skills = skillsForAi(await withDecisions(adminClient, studentId, sp), localDay(now(), timeZone));
    } catch { skills = null; }
    const base = await recordsContext(studentId, subjectName, currentId);
    return skills ? { ...(base || {}), skills } : base;
  }
  async function recordsContext(studentId, subjectName, currentId) {
    try {
      const { data: recs } = await adminClient.from("assessment_records")
        .select("assessment_type,assessed_on,assessed_at,teacher_notes,extra,ai_assessment_id")
        .eq("student_id", studentId).eq("subject", subjectName).order("assessed_at", { ascending: false }).limit(3);
      if (!recs?.length) return null;
      let since = false;
      if (recs[0].extra?.resume_plan) {
        const q = adminClient.from("ai_assessments").select("id").eq("student_id", studentId)
          .eq("subject", subjectName).gt("started_at", recs[0].assessed_at).limit(2);
        const { data: later } = await q;
        since = (later || []).some(r => r.id !== currentId);
      }
      return priorContext(recs, { checkinSinceResume: since });
    } catch (e) {
      console.error("Loading earlier records failed:", e?.message || e);
      return null;
    }
  }

  const expired = row => now() - new Date(row.started_at) > LIMITS.maxMinutes * 60_000;

  // ---------- learner ----------

  // Which check-ins the child can start today. No results here.
  router.get("/mine", requireUser, ready, learner, async (req, res) => {
    const { data } = await adminClient.from("ai_assessments").select("subject,status,started_at")
      .eq("student_id", req.student.id).order("started_at", { ascending: false }).limit(50);
    const today = localDay(now(), timeZone);
    // The teacher's open requests (026): the child sees only which subject, never the note.
    const { data: reqs } = await adminClient.from("checkin_requests").select("subject").eq("student_id", req.student.id).eq("status", "open");
    const asked = new Set((reqs || []).map(r => r.subject));
    res.json({
      subjects: Object.entries(SUBJECTS).filter(([, s]) => offered(s.name, req.student)).map(([key, s]) => {
        const todays = (data || []).filter(r => r.subject === s.name && localDay(r.started_at, timeZone) === today);
        const open = todays.find(r => r.status === "in_progress");
        return { key, name: s.name, topic: s.topic, inProgress: Boolean(open), available: Boolean(open) || todays.length < LIMITS.perSubjectPerDay,
          askedByTeacher: asked.has(s.name) };
      })
    });
  });

  router.post("/start", requireUser, ready, limit, learner, async (req, res) => {
    const key = typeof req.body?.subject === "string" ? req.body.subject : "";
    const subject = SUBJECTS[key];
    if (!subject || !offered(subject.name, req.student)) return res.status(400).json({ error: "Choose a subject." });
    const today = localDay(now(), timeZone);
    try {
      const { data: rows } = await adminClient.from("ai_assessments").select("*")
        .eq("student_id", req.student.id).eq("subject", subject.name).order("started_at", { ascending: false }).limit(20);
      for (const open of (rows || []).filter(r => r.status === "in_progress")) {
        if (localDay(open.started_at, timeZone) === today && !expired(open)) return res.json(forChild(open));
        await finish(open, "left unfinished");   // an old one is closed with what it has
      }
      const todays = (rows || []).filter(r => localDay(r.started_at, timeZone) === today);
      if (todays.length >= LIMITS.perSubjectPerDay) {
        return res.status(429).json({ error: "You've done this check-in today. Come back tomorrow!" });
      }
      const age = ageFrom(req.student.date_of_birth, now());
      // A check-in starts at the learner's approved stage (046), else a little below their age band.
      const level = (await approvedLevel(adminClient, req.student.id, subject.name)) || startLevel(age);
      const usage = {};
      const context = { ...(await contextFor(req.student.id, subject.name) || {}), framework: frameworkForAi(key, level) };
      const first = await ai.generateJson({
        instructions: assessorInstructions(key, age), input: firstInput(level, context),
        schemaName: "zivora_first_question", schema: FIRST_SCHEMA, maxOutputTokens: 900, usage
      });
      const question = clip(first.question, 2000).trim();
      if (!question) throw new Error("No question came back.");
      const transcript = [
        ...(first.greeting ? [{ role: "assistant", text: clip(first.greeting, 600) }] : []),
        { role: "assistant", text: question }
      ];
      const { data: created, error } = await adminClient.from("ai_assessments").insert({
        student_id: req.student.id, subject: subject.name, age_used: age, start_level: level, current_level: level,
        items: [{ n: 1, level, objective: clip(first.objective, 200), ...idFor(subject.name, first.objective_id), question, answers: [], mark: null }], transcript, ai_calls: 1, usage, ai_model: clip(ai.model || ai.name, 100)
      }).select("*").single();
      if (error) {
        if (error.code === "23505") return res.status(409).json({ error: "This check-in has already started. Please try again." });
        throw error;
      }
      // Starting it answers the teacher's open request in this subject (026).
      await adminClient.from("checkin_requests").update({ status: "done", closed_at: now().toISOString(), ai_assessment_id: created.id })
        .eq("student_id", req.student.id).eq("subject", subject.name).eq("status", "open");
      res.status(201).json(forChild(created));
    } catch (e) {
      console.error("Starting a check-in failed:", e?.message || e);
      if (aiOutOfCredits(e)) return res.status(503).json({ error: AI_RESTING_MESSAGE, resting: true });
      res.status(500).json({ error: "Zivora couldn't start the check-in. Please try again." });
    }
  });

  router.post("/:id/answer", requireUser, ready, limit, learner, async (req, res) => {
    if (!isUuid(req.params.id)) return res.status(404).json({ error: "Check-in not found." });
    const a = cleanAnswer(req.body?.answer);
    if (a.error) return res.status(400).json({ error: a.error });
    const row = await loadSession(req.params.id);
    if (!row || row.student_id !== req.student.id) return res.status(404).json({ error: "Check-in not found." });
    if (row.status !== "in_progress") return res.status(409).json({ error: "This check-in is finished.", ...forChild(row) });

    const items = row.items.map(i => ({ ...i, answers: [...(i.answers || [])] }));
    const current = items[items.length - 1];
    current.answers.push(a.answer);
    // Spoken answers and Urdu are noted on the question and the transcript (docs/VOICE.md).
    const mode = messageMode(req.body);
    if (mode.via === "voice") current.spoken = true;
    if (mode.lang === "ur") current.lang = "ur";
    const transcript = [...row.transcript, { role: "user", text: a.answer,
      ...(mode.via === "voice" ? { via: "voice" } : {}), ...(mode.lang === "ur" ? { lang: "ur" } : {}) }];
    try {
      if (expired(row) || row.ai_calls >= LIMITS.maxAiCalls) {
        const goodbye = "Thank you! That's all for today. You worked really hard.";
        const saved = await finish(row, expired(row) ? "time limit reached" : "AI call limit reached",
          { transcript: [...transcript, { role: "assistant", text: goodbye }] });
        if (!saved) return res.status(409).json({ error: "Please wait a moment and try again." });
        return res.json({ reply: goodbye, question: "", done: true });
      }
      const usage = { ...(row.usage || {}) };
      const context = { ...(await contextFor(row.student_id, row.subject, row.id) || {}), framework: frameworkForAi(keyOf(row.subject), row.current_level) };
      const turn = await ai.generateJson({
        instructions: assessorInstructions(keyOf(row.subject), row.age_used),
        input: turnInput({ items, level: row.current_level, transcript, context }),
        schemaName: "zivora_turn", schema: TURN_SCHEMA, maxOutputTokens: 1500, usage
      });
      const calls = row.ai_calls + 1;
      const reply = clip(turn.reply_to_child, 800).trim();

      if (turn.action === "stop_wellbeing") {
        const text = reply || "Let's stop here for today. Please talk to your parent about how you're feeling.";
        const saved = await finish(row, "stopped for wellbeing", {
          items, ai_calls: calls, usage, wellbeing_flag: clip(turn.wellbeing_note || "The child seemed upset.", 2000),
          transcript: [...transcript, { role: "assistant", text }]
        });
        if (!saved) return res.status(409).json({ error: "Please wait a moment and try again." });
        notifyWellbeing(adminClient, alerts.mailer, { studentId: row.student_id, kind: "check-in", subject: row.subject, appUrl: alerts.appUrl });
        return res.json({ reply: text, question: "", done: true });
      }

      // One probe per question; after that the AI must mark it.
      if (turn.action === "probe" && !current.probe) {
        const probe = clip(probeText(reply, turn.next_question), 800);
        current.probe = probe;
        const saved = await saveSession(row, { items, ai_calls: calls, usage, transcript: [...transcript, { role: "assistant", text: probe }] });
        if (!saved) return res.status(409).json({ error: "Please wait a moment and try again." });
        return res.json({ reply: "", question: probe, done: false });
      }

      current.mark = isMark(turn.mark) ? turn.mark : "not_yet";
      // Explain then recheck (assessment guidelines): a short explanation after a
      // wrong answer, then a fresh similar question. A right recheck counts as
      // "after an explanation", never as independent.
      const explained = turn.action === "explain" && reply && !current.recheck_of && current.mark === "not_yet"
        && items.filter(i => i.explanation).length < LIMITS.maxExplanations;
      if (explained) current.explanation = clip(reply, 800);
      if (current.recheck_of && current.mark === "correct") { current.ai_said = "correct"; current.mark = "supported"; }
      current.note = clip(turn.note, 500);
      if (RESULTS.includes(turn.result)) current.result = turn.result;
      if (SUPPORT_LEVELS.includes(turn.support)) current.support = turn.support;
      if (current.recheck_of && current.mark === "supported") current.support = "explanation";
      const step = nextStep(items, row.current_level);
      const question = clip(turn.next_question, 2000).trim();
      const said = [];
      if (reply) said.push({ role: "assistant", text: reply });

      if (step.done || !question) {
        const saved = await finish(row, step.done ? step.reason : "no next question", { items, ai_calls: calls, usage, transcript: [...transcript, ...said], current_level: row.current_level });
        if (!saved) return res.status(409).json({ error: "Please wait a moment and try again." });
        return res.json({ reply: reply || "Thank you! That's all for today.", question: "", done: true });
      }
      // The next question rechecks the explained idea only if the level stays the same.
      const recheck = explained && step.level === current.level;
      items.push({ n: items.length + 1, level: step.level, objective: clip(turn.next_objective, 200), ...idFor(row.subject, turn.next_objective_id), question, answers: [], mark: null,
        ...(recheck ? { recheck_of: current.n } : {}) });
      said.push({ role: "assistant", text: question });
      const saved = await saveSession(row, { items, ai_calls: calls, usage, current_level: step.level, transcript: [...transcript, ...said] });
      if (!saved) return res.status(409).json({ error: "Please wait a moment and try again." });
      res.json({ reply, question, done: false });
    } catch (e) {
      console.error("Check-in answer failed:", e?.message || e);
      if (aiOutOfCredits(e)) return res.status(503).json({ error: AI_RESTING_MESSAGE, resting: true });
      res.status(500).json({ error: "Zivora had a problem. Please send your answer again." });
    }
  });

  // ---------- parents and teachers ----------

  // Check-ins of the learners this user may see (Row Level Security decides).
  router.get("/review", requireUser, async (req, res) => {
    const { data, error } = await req.userDb.from("ai_assessments")
      .select("id,student_id,subject,status,age_used,start_level,items,ai_calls,usage,ai_model,end_reason,wellbeing_flag,result,started_at,finished_at,reviewed_at,review_note,assessment_record_id")
      .order("started_at", { ascending: false }).limit(100);
    if (error) return res.status(400).json({ error: "Could not load check-ins." });
    const { data: students } = await req.userDb.from("students").select("*").order("created_at");
    const [{ data: taught }, { data: isAdmin }, { data: fam }] = await Promise.all([
      req.userDb.from("teacher_assignments").select("student_id").eq("teacher_profile_id", req.user.id),
      req.userDb.rpc("zivora_is_admin"),
      req.userDb.from("family_members").select("family_id").eq("profile_id", req.user.id).eq("member_role", "guardian")
    ]);
    const mine = new Set((taught || []).map(t => t.student_id));
    const canReview = id => isAdmin === true || mine.has(id);
    const { data: requests } = await req.userDb.from("checkin_requests")
      .select("id,student_id,subject,kind,note,status,created_at,closed_at,ai_assessment_id").order("created_at", { ascending: false }).limit(100);
    res.json({
      ready: Boolean(adminClient && ai), autoApprove, isParent: Boolean(fam && fam.length),
      learners: (students || []).map(s => ({ id: s.id, name: s.display_name, date_of_birth: s.date_of_birth, hasLogin: Boolean(s.profile_id), canReview: canReview(s.id), optional_subjects: s.optional_subjects || [] })),
      optionalSubjects: OPTIONAL_SUBJECTS,
      checkIns: data.map(r => ({ ...r, canReview: canReview(r.student_id), items: r.items.filter(i => isMark(i.mark)) })),
      requests: requests || [],
      subjects: Object.values(SUBJECTS).map(x => x.name)
    });
  });

  // The teacher approves (optionally changing marks) or discards a finished check-in.
  router.post("/:id/review", requireUser, limit, async (req, res) => {
    if (!adminClient) return res.status(503).json({ error: "Check-ins are not set up on this server yet." });
    if (!isUuid(req.params.id)) return res.status(404).json({ error: "Check-in not found." });
    const row = await loadSession(req.params.id);
    if (!row) return res.status(404).json({ error: "Check-in not found." });
    if (!(await teacherOf(req, res, row.student_id))) return;
    if (row.status !== "awaiting_review") return res.status(409).json({ error: "This check-in has already been reviewed or is not finished." });
    const action = req.body?.action;
    const note = clip(req.body?.note, 2000).trim();
    if (action === "discard") {
      await adminClient.from("ai_assessments").update({ status: "discarded", reviewed_by: req.user.id, reviewed_at: now().toISOString(), review_note: note || null })
        .eq("id", row.id).eq("status", "awaiting_review");
      return res.json({ status: "discarded" });
    }
    if (action !== "approve") return res.status(400).json({ error: "Choose approve or discard." });

    const changed = req.body?.marks && typeof req.body.marks === "object" ? req.body.marks : {};
    let edits = 0;
    const items = row.items.map(i => {
      const m = changed[String(i.n)];
      if (isMark(i.mark) && isMark(m) && m !== i.mark) { edits++; return { ...i, mark: m, ai_mark: i.mark }; }
      return i;
    });
    const summary = summarise(items);
    if (!summary.questions) return res.status(400).json({ error: "No questions were answered, so there is nothing to approve. Mark it as seen instead." });
    let report = row.result?.report || null;
    const usage = { ...(row.usage || {}) };
    if (edits && ai) {
      try {
        report = await ai.generateJson({
          instructions: reportInstructions(keyOf(row.subject), row.age_used),
          input: reportInput(items, summary), schemaName: "zivora_report", schema: REPORT_SCHEMA, maxOutputTokens: 2000, usage
        });
      } catch (e) { console.error("Report rewrite failed:", e?.message || e); }
    }
    const { data: claimed } = await adminClient.from("ai_assessments")
      .update({ status: "approved", items, usage, result: { summary, report, marksChangedByTeacher: edits }, reviewed_by: req.user.id, reviewed_at: now().toISOString(), review_note: note || null })
      .eq("id", row.id).eq("status", "awaiting_review").select("*");
    if (!claimed?.length) return res.status(409).json({ error: "This check-in has already been reviewed." });
    try {
      const recId = await writeRecord(claimed[0], summary, req.user.id, note);
      await adminClient.from("ai_assessments").update({ assessment_record_id: recId }).eq("id", row.id);
      await refreshQuietly(adminClient, row.student_id);
      res.json({ status: "approved", assessment_record_id: recId, summary });
    } catch (e) {
      console.error("Saving the approved result failed:", e?.message || e);
      await adminClient.from("ai_assessments").update({ status: "awaiting_review" }).eq("id", row.id);
      res.status(500).json({ error: "Could not save the result. Please try again." });
    }
  });

  // The learner's teacher (or an admin) asks the learner for a check-in, or a
  // re-check after one they reviewed (026). One open request per subject; the
  // child sees only the subject in their learner space.
  router.post("/requests", requireUser, limit, async (req, res) => {
    if (!adminClient) return res.status(503).json({ error: "Check-ins are not set up on this server yet." });
    const studentId = req.body?.student_id;
    if (!isUuid(studentId)) return res.status(400).json({ error: "Choose a learner." });
    if (!(await teacherOf(req, res, studentId))) return;
    const subject = Object.values(SUBJECTS).find(x => x.name === req.body?.subject);
    const { data: st } = await adminClient.from("students").select("*").eq("id", studentId).maybeSingle();
    if (!subject || !st || !offered(subject.name, st)) return res.status(400).json({ error: "Choose a subject this learner takes." });
    const after = isUuid(req.body?.after_assessment_id) ? req.body.after_assessment_id : null;
    if (after) {
      const { data: a } = await adminClient.from("ai_assessments").select("student_id,subject").eq("id", after).maybeSingle();
      if (!a || a.student_id !== studentId || a.subject !== subject.name) return res.status(400).json({ error: "That check-in is for another learner or subject." });
    }
    const { data, error } = await adminClient.from("checkin_requests").insert({
      student_id: studentId, subject: subject.name, kind: after ? "re-check" : "check-in", after_assessment_id: after,
      note: clip(req.body?.note, 500).trim() || null, requested_by: req.user.id
    }).select("id,subject,kind,status").single();
    if (error) {
      if (error.code === "23505") return res.status(409).json({ error: "There is already an open request for this subject." });
      return res.status(500).json({ error: "Could not save the request. Please try again." });
    }
    res.status(201).json(data);
  });

  router.post("/requests/:id/cancel", requireUser, limit, async (req, res) => {
    if (!adminClient) return res.status(503).json({ error: "Check-ins are not set up on this server yet." });
    if (!isUuid(req.params.id)) return res.status(404).json({ error: "Request not found." });
    const { data: row } = await adminClient.from("checkin_requests").select("id,student_id,status").eq("id", req.params.id).maybeSingle();
    if (!row) return res.status(404).json({ error: "Request not found." });
    if (!(await teacherOf(req, res, row.student_id))) return;
    if (row.status !== "open") return res.status(409).json({ error: "This request is already closed." });
    await adminClient.from("checkin_requests").update({ status: "cancelled", closed_at: now().toISOString() }).eq("id", row.id).eq("status", "open");
    res.json({ status: "cancelled" });
  });

  // Child details are set by the learner's teacher or an admin, not by
  // parents (owner decision, 21 Dec 2026). Migration 013 enforces the same in
  // the database.
  async function detailsEditor(req, res, studentId) {
    const [t, a] = await Promise.all([
      req.userDb.rpc("zivora_is_teacher_of", { target_student: studentId }),
      req.userDb.rpc("zivora_is_admin")
    ]);
    if (t.data === true || a.data === true) return true;
    res.status(403).json({ error: "Only this learner's teacher can change their details." });
    return false;
  }

  // The teacher sets a learner's birth date, which sets the starting level.
  router.post("/learners/:studentId/birth-date", requireUser, limit, async (req, res) => {
    if (!isUuid(req.params.studentId)) return res.status(400).json({ error: "Choose a learner." });
    if (!(await detailsEditor(req, res, req.params.studentId))) return;
    const d = String(req.body?.date_of_birth || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || ageFrom(d, now()) == null) return res.status(400).json({ error: "Enter a birth date for a child aged 3 to 19." });
    const { error } = await req.userDb.from("students").update({ date_of_birth: d }).eq("id", req.params.studentId);
    if (error) return res.status(400).json({ error: "Could not save the birth date." });
    res.json({ date_of_birth: d, start_level: levelLabel(startLevel(ageFrom(d, now()))) });
  });

  // The teacher turns an optional subject (Islamic studies) on or off for a
  // learner. Off for everyone until it is turned on.
  router.post("/learners/:studentId/optional-subjects", requireUser, limit, async (req, res) => {
    if (!isUuid(req.params.studentId)) return res.status(400).json({ error: "Choose a learner." });
    if (!(await detailsEditor(req, res, req.params.studentId))) return;
    const subject = req.body?.subject, on = req.body?.on;
    if (!OPTIONAL_SUBJECTS.includes(subject) || typeof on !== "boolean") return res.status(400).json({ error: "Choose a subject and whether it is on." });
    const { data: s, error: e1 } = await req.userDb.from("students").select("*").eq("id", req.params.studentId).maybeSingle();
    if (e1 || !s) return res.status(404).json({ error: "Learner not found." });
    if (!("optional_subjects" in s)) return res.status(503).json({ error: "Optional subjects are not set up on this server yet." });
    const list = on ? [...new Set([...(s.optional_subjects || []), subject])] : (s.optional_subjects || []).filter(x => x !== subject);
    const { error } = await req.userDb.from("students").update({ optional_subjects: list }).eq("id", req.params.studentId);
    if (error) return res.status(400).json({ error: "Could not save the choice." });
    res.json({ optional_subjects: list });
  });

  return router;
}

export { LEVELS, MARKS };
