// The learner's AI tutor. A child signs in to their learner space, picks a
// subject and learns with Zivora. The server, not the browser, loads what the
// tutor knows about the child (from their own records), keeps the
// conversation, records each attempt with the help given, and at the end
// writes a summary and a next step that the next session starts from.
//
// Only this server writes tutor sessions (service_role key). Parents in the
// family and the learner's teacher read them; the child gets back only their
// conversation and a friendly "next time" line.
import { notifyWellbeing } from "./mailer.js";
import express from "express";
import rateLimit from "express-rate-limit";
import {
  TUTOR_SUBJECTS, TUTOR_LIMITS, QUICK, cleanMessage, staleReason, tutorContext, tutorInstructions,
  OPEN_SCHEMA, TURN_SCHEMA, SUMMARY_SCHEMA, openInput, turnInput, summaryInstructions, summaryInput,
  evidenceFrom, evidenceCounts, forChild, resourceFrom,
  SPOKEN_OPEN_SCHEMA, SPOKEN_TURN_SCHEMA, SPOKEN_QUICK, recordSubject, isSpoken
} from "./tutor-core.js";
import { spokenContext, STAGE_FROM_AGE, cleanSayIt, checkWav, pronunciationResult, PRONUNCIATION_LIMITS } from "./spoken-english-core.js";
import { dailyBudget } from "./voice-core.js";
import { latestRecord, levelForStage } from "./levels-core.js";
import { ageFrom, localDay, startLevel, offered } from "./assessment-core.js";
import { refreshQuietly, withDecisions } from "./mastery.js";
import { skillsForAi } from "./mastery-core.js";
import { aiOutOfCredits, AI_RESTING_MESSAGE } from "./ai-errors.js";
import { frameworkForAi, subjectKeyByName } from "./mastery-framework.js";
import { curriculumForTutor } from "./curriculum-map.js";

const isUuid = v => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const clip = (v, n) => String(v ?? "").slice(0, n);

export function tutorSessionRoutes({ requireUser, adminClient, ai, pronunciation = null, timeZone = "Asia/Karachi", now = () => new Date(), alerts = {} }) {
  const router = express.Router();
  const pronBudget = dailyBudget(PRONUNCIATION_LIMITS.checksPerDay);
  const limit = rateLimit({
    windowMs: 60_000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false,
    keyGenerator: req => req.user?.id || "anonymous"
  });
  const ready = (_req, res, next) => {
    if (!adminClient) return res.status(503).json({ error: "The tutor is not set up on this server yet." });
    if (!ai) return res.status(503).json({ error: "The AI service is not set up on this server yet." });
    next();
  };
  async function learner(req, res, next) {
    const { data, error } = await req.userDb.from("students")
      .select("*").eq("profile_id", req.user.id).maybeSingle();   // "*": includes optional_subjects once migration 011 is applied
    if (error || !data) return res.status(403).json({ error: "Only a learner can use the tutor here." });
    req.student = data;
    next();
  }

  // The learner's approved English stage (046), or null.
  async function approvedStage(studentId, subjectName) {
    try {
      const { data, error } = await adminClient.from("learner_stages").select("subject,stage,kind,created_at")
        .eq("student_id", studentId).eq("subject", subjectName).order("created_at", { ascending: false }).limit(50);
      if (error) return null;
      const rec = latestRecord(data || [], subjectName);
      return rec ? Math.min(rec.stage, 5) : null;
    } catch { return null; }
  }

  // Everything the tutor is allowed to know, read from this learner's records.
  // A Spoken English lesson reads the learner's English records (recordSubject)
  // and its own earlier lessons.
  async function contextFor(student, subject) {
    const rec = recordSubject(subject), spoken = isSpoken(subject);
    const [a, m, s, p, pw, lp, st] = await Promise.all([
      adminClient.from("assessment_records").select("assessment_type,assessed_on,assessed_at,teacher_notes,extra")
        .eq("student_id", student.id).eq("subject", rec).order("assessed_at", { ascending: false }).limit(3),
      adminClient.from("mastery_records").select("skill,status,observed_on")
        .eq("student_id", student.id).eq("subject", rec).order("observed_on", { ascending: false, nullsFirst: false }).limit(12),
      adminClient.from("tutor_sessions").select("started_at,goal,summary,continuation_point")
        .eq("student_id", student.id).eq("subject", subject).eq("status", "finished").order("started_at", { ascending: false }).limit(3),
      adminClient.from("skill_progress").select("subject,skill_key,skill,status,next_review,last_checked")
        .eq("student_id", student.id).eq("subject", rec).order("last_checked", { ascending: false }).limit(40)
        .then(async r => ({ ...r, data: await withDecisions(adminClient, student.id, r.data) })),
      adminClient.from("pathway_versions").select("content").eq("student_id", student.id).eq("subject", subject).eq("status", "approved").maybeSingle(),
      adminClient.from("lesson_plans").select("unit,status,plan,delivery").eq("student_id", student.id).eq("subject", subject).order("created_at", { ascending: false }).limit(1),
      spoken ? approvedStage(student.id, rec) : Promise.resolve(null)
    ]);
    const age = ageFrom(student.date_of_birth, now());
    if (spoken) {
      const fw = frameworkForAi(subjectKeyByName(rec), st ? levelForStage(st) : startLevel(age), { all: true, below: 1, above: 1 });
      const speakingFirst = fw ? { ...fw, strands: fw.strands.filter(x => ["Speaking and listening", "Vocabulary", "Grammar and punctuation"].includes(x.strand)) } : null;
      return tutorContext({
        student, age, subject,
        assessments: a.data || [], mastery: m.data || [], sessions: s.data || [],
        tracked: p.data?.length ? skillsForAi(p.data, localDay(now(), timeZone)) : null,
        framework: speakingFirst,
        spoken: spokenContext({ stage: st || STAGE_FROM_AGE(age), stageSource: st ? "approved" : "age", day: localDay(now(), timeZone), learnerId: student.id })
      });
    }
    return tutorContext({
      student, age: ageFrom(student.date_of_birth, now()), subject,
      assessments: a.data || [], mastery: m.data || [], sessions: s.data || [],
      tracked: p.data?.length ? skillsForAi(p.data, localDay(now(), timeZone)) : null,
      pathway: pw.data?.content || null, lesson: (lp.data || [])[0] || null,
      // Mastery Framework objectives around the learner's age band (a starting
      // guide only; the AI adapts to what the evidence shows).
      framework: frameworkForAi(subjectKeyByName(subject), startLevel(ageFrom(student.date_of_birth, now())), { below: 2 }),
      // Curriculum Map: what the evidence says comes next, and the outside
      // resources the tutor may offer for it.
      curriculum: curriculumForTutor(subjectKeyByName(subject), p.data || [], { level: startLevel(ageFrom(student.date_of_birth, now())) })
    });
  }

  async function save(row, changes) {
    const { data, error } = await adminClient.from("tutor_sessions").update(changes)
      .eq("id", row.id).eq("ai_calls", row.ai_calls).eq("status", "open").select("*");
    if (error) throw error;
    return data && data[0];
  }

  // Ends a session and writes the summary (if the child said anything).
  async function finish(row, student, reason, extra = {}) {
    const merged = { ...row, ...extra, end_reason: reason };
    let summary = {}, calls = merged.ai_calls;
    const usage = { ...(merged.usage || {}) };
    const childSaid = (merged.transcript || []).some(m => m.role === "user");
    if (childSaid && calls < TUTOR_LIMITS.maxAiCalls) {
      try {
        const ctx = await contextFor(student, row.subject);
        summary = await ai.generateJson({
          instructions: summaryInstructions(ctx), input: summaryInput(merged),
          schemaName: "zivora_tutor_summary", schema: SUMMARY_SCHEMA, maxOutputTokens: 1500, usage
        });
        calls++;
      } catch (e) { console.error("Tutor summary failed:", e?.message || e); summary = {}; }
    }
    const counts = evidenceCounts(merged.evidence);
    const saved = await save(row, {
      ...extra, status: "finished", end_reason: clip(reason, 200), finished_at: now().toISOString(),
      ai_calls: calls, usage, summary: { ...summary, counts },
      continuation_point: summary.continuation_point ? clip(summary.continuation_point, 1500) : (row.continuation_point || null)
    });
    if (saved && (merged.evidence || []).length) await refreshQuietly(adminClient, row.student_id);
    return saved;
  }

  // Closes any open session that has gone stale. Returns the open one still in use, if any.
  async function tidy(student) {
    const { data: open } = await adminClient.from("tutor_sessions").select("*").eq("student_id", student.id).eq("status", "open");
    let live = null;
    for (const row of open || []) {
      const why = staleReason(row, now());
      if (why) await finish(row, student, why);
      else live = row;
    }
    return live;
  }

  // ---------- learner ----------

  router.get("/mine", requireUser, ready, learner, async (req, res) => {
    try {
      const open = await tidy(req.student);
      const { data } = await adminClient.from("tutor_sessions").select("subject,status,started_at,summary")
        .eq("student_id", req.student.id).order("started_at", { ascending: false }).limit(40);
      const today = localDay(now(), timeZone);
      const todayCount = (data || []).filter(r => localDay(r.started_at, timeZone) === today).length;
      res.json({
        open: open ? forChild(open) : null,
        left: Math.max(0, TUTOR_LIMITS.sessionsPerDay - todayCount),
        quick: QUICK,
        spoken_quick: SPOKEN_QUICK,
        pronunciation: Boolean(pronunciation),
        subjects: Object.entries(TUTOR_SUBJECTS).filter(([, s]) => offered(s.name, req.student)).map(([key, s]) => {
          const last = (data || []).find(r => r.subject === s.name && r.status === "finished");
          return { key, name: s.name, hint: s.hint, next: last?.summary?.for_child || null, ...(s.spoken ? { spoken: true } : {}) };
        })
      });
    } catch (e) {
      console.error("Loading tutor sessions failed:", e?.message || e);
      res.status(500).json({ error: "The tutor couldn't load. Please try again." });
    }
  });

  router.post("/start", requireUser, ready, limit, learner, async (req, res) => {
    const key = typeof req.body?.subject === "string" ? req.body.subject : "";
    const subject = TUTOR_SUBJECTS[key];
    if (!subject || !offered(subject.name, req.student)) return res.status(400).json({ error: "Choose a subject." });
    try {
      const open = await tidy(req.student);
      if (open && open.subject === subject.name) return res.json(forChild(open));
      if (open) await finish(open, req.student, "changed subject");
      const today = localDay(now(), timeZone);
      const { data: recent } = await adminClient.from("tutor_sessions").select("started_at")
        .eq("student_id", req.student.id).order("started_at", { ascending: false }).limit(TUTOR_LIMITS.sessionsPerDay + 1);
      if ((recent || []).filter(r => localDay(r.started_at, timeZone) === today).length >= TUTOR_LIMITS.sessionsPerDay) {
        return res.status(429).json({ error: "That's lots of learning for today! Come back tomorrow." });
      }
      const ctx = await contextFor(req.student, subject.name);
      const usage = {};
      const first = await ai.generateJson({
        instructions: tutorInstructions(ctx), input: openInput(),
        ...(subject.spoken ? { schemaName: "zivora_spoken_open", schema: SPOKEN_OPEN_SCHEMA } : { schemaName: "zivora_tutor_open", schema: OPEN_SCHEMA }),
        maxOutputTokens: 900, usage
      });
      const message = clip(first.message, 2000).trim();
      if (!message) throw new Error("No opening message came back.");
      const at = now().toISOString();
      const sayIt = subject.spoken ? cleanSayIt(first.say_it) : null;
      const { data: created, error } = await adminClient.from("tutor_sessions").insert({
        student_id: req.student.id, subject: subject.name, goal: clip(first.goal, 500),
        transcript: [{ role: "assistant", text: message, at, ...(sayIt ? { say_it: sayIt } : {}) }], ai_calls: 1, usage,
        ai_model: clip(ai.model || ai.name, 100), continuation_point: ctx.continuation_point,
        started_at: at, last_activity_at: at
      }).select("*").single();
      if (error) {
        if (error.code === "23505") return res.status(409).json({ error: "A session is already open. Please try again." });
        throw error;
      }
      res.status(201).json(forChild(created));
    } catch (e) {
      console.error("Starting a tutor session failed:", e?.message || e);
      if (aiOutOfCredits(e)) return res.status(503).json({ error: AI_RESTING_MESSAGE, resting: true });
      res.status(500).json({ error: "Zivora couldn't start. Please try again." });
    }
  });

  // The tutor's turn after the child's message (typed, spoken or a say-it check).
  async function respond(req, res, row, transcript, m, at, extra = {}) {
    try {
      const stale = staleReason(row, now());
      if (stale || row.learner_messages >= TUTOR_LIMITS.learnerMessages || row.ai_calls >= TUTOR_LIMITS.maxAiCalls - 1) {
        const bye = "Great work today! Let's stop here and carry on next time.";
        const saved = await finish(row, req.student, stale || "message limit reached",
          { transcript: [...transcript, { role: "assistant", text: bye, at }], learner_messages: row.learner_messages + 1 });
        if (!saved) return res.status(409).json({ error: "Please wait a moment and try again." });
        return res.json({ reply: bye, done: true, next: saved.summary?.for_child || null });
      }
      const usage = { ...(row.usage || {}) };
      const ctx = await contextFor(req.student, row.subject);
      const spoken = isSpoken(row.subject);
      const turn = await ai.generateJson({
        instructions: tutorInstructions(ctx), input: turnInput(transcript),
        ...(spoken ? { schemaName: "zivora_spoken_turn", schema: SPOKEN_TURN_SCHEMA } : { schemaName: "zivora_tutor_turn", schema: TURN_SCHEMA }),
        maxOutputTokens: 1500, usage
      });
      const reply = clip(turn.reply, 2000).trim() || "Let's think about that together. What have you tried so far?";
      // A say-it check is not evidence for a framework objective (the
      // pronunciation scores are kept on the message instead).
      const ev = extra.noEvidence ? null : evidenceFrom(turn, at, recordSubject(row.subject), m);
      const resource = resourceFrom(turn, row.subject, (ctx.curriculum?.resources || []).map(r => r.id));
      const sayIt = spoken ? cleanSayIt(turn.say_it) : null;
      const replyAt = now().toISOString();
      const changes = {
        transcript: [...transcript, { role: "assistant", text: reply, at: replyAt, ...(resource ? { resource } : {}), ...(sayIt ? { say_it: sayIt } : {}) }],
        evidence: ev ? [...row.evidence, ev] : row.evidence,
        ai_calls: row.ai_calls + 1, usage, learner_messages: row.learner_messages + 1, last_activity_at: at
      };
      const flag = clip(turn.wellbeing_flag, 2000).trim();
      if (flag) changes.wellbeing_flag = flag;
      if (turn.end_session || flag || m.quick === "break") {
        const saved = await finish({ ...row, ...changes, ai_calls: row.ai_calls }, req.student,
          flag ? "stopped for wellbeing" : m.quick === "break" ? "child asked for a break" : "tutor suggested a break", changes);
        if (!saved) return res.status(409).json({ error: "Please wait a moment and try again." });
        if (flag) notifyWellbeing(adminClient, alerts.mailer, { studentId: row.student_id, kind: "tutor", subject: row.subject, appUrl: alerts.appUrl });
        return res.json({ reply, done: true, next: saved.summary?.for_child || null, ...(resource ? { resource } : {}), ...(extra.heard != null ? { heard: extra.heard } : {}) });
      }
      const saved = await save(row, changes);
      if (!saved) return res.status(409).json({ error: "Please wait a moment and try again." });
      res.json({ reply, done: false, ...(resource ? { resource } : {}), ...(sayIt ? { say_it: sayIt, i: changes.transcript.length - 1 } : {}), ...(extra.heard != null ? { heard: extra.heard } : {}) });
    } catch (e) {
      console.error("Tutor message failed:", e?.message || e);
      if (aiOutOfCredits(e)) return res.status(503).json({ error: AI_RESTING_MESSAGE, resting: true });
      res.status(500).json({ error: "Zivora had a problem. Please send that again." });
    }
  }

  async function openRow(req, res) {
    if (!isUuid(req.params.id)) { res.status(404).json({ error: "Session not found." }); return null; }
    const { data: row } = await adminClient.from("tutor_sessions").select("*").eq("id", req.params.id).maybeSingle();
    if (!row || row.student_id !== req.student.id) { res.status(404).json({ error: "Session not found." }); return null; }
    if (row.status !== "open") { res.status(409).json({ error: "This session has finished.", ...forChild(row) }); return null; }
    return row;
  }

  router.post("/:id/message", requireUser, ready, limit, learner, async (req, res) => {
    if (!isUuid(req.params.id)) return res.status(404).json({ error: "Session not found." });
    const m = cleanMessage(req.body);
    if (m.error) return res.status(400).json({ error: m.error });
    const row = await openRow(req, res);
    if (!row) return;
    const at = now().toISOString();
    const transcript = [...row.transcript, { role: "user", text: m.text, at,
      ...(m.via === "voice" ? { via: "voice" } : {}), ...(m.lang === "ur" ? { lang: "ur" } : {}) }];
    return respond(req, res, row, transcript, m, at);
  });

  // Spoken English: the child says back a "say it like me" sentence. Body:
  // the recording (16 kHz mono WAV, at most 20 s); ?msg= the number of
  // Zivora's message in the conversation whose sentence it is. The sentence
  // comes from the saved conversation, never from the browser. Azure checks
  // the pronunciation; the scores are kept on the child's message for the
  // parent and teacher, and the tutor answers with a friendly tip.
  const wavBody = express.raw({ type: () => true, limit: PRONUNCIATION_LIMITS.maxBytes + 1 });
  router.post("/:id/say-it", requireUser, ready, limit, learner, (req, res, next) => {
    if (!pronunciation) return res.status(503).json({ error: "Pronunciation checks aren't switched on yet.", off: true });
    wavBody(req, res, err => {
      if (err) return res.status(err.status === 413 ? 413 : 400).json({ error: err.status === 413 ? "That was a long one! Just say the one sentence." : "That recording couldn't be read." });
      next();
    });
  }, async (req, res) => {
    const row = await openRow(req, res);
    if (!row) return;
    if (!isSpoken(row.subject)) return res.status(400).json({ error: "Pronunciation checks are for Spoken English." });
    const i = Number.parseInt(String(req.query.msg ?? ""), 10);
    const target = Number.isInteger(i) ? row.transcript[i] : null;
    if (!target || target.role !== "assistant" || !target.say_it) return res.status(400).json({ error: "Choose a sentence to say." });
    const bad = checkWav(req.body);
    if (bad) return res.status(bad.status).json({ error: bad.error });
    if (!pronBudget.take(req.user.id, localDay(now(), timeZone), 1)) return res.status(429).json({ error: "That's lots of practice for today! Keep talking with Zivora, and the sound checks are back tomorrow." });
    let pron;
    try {
      pron = pronunciationResult(await pronunciation.assess({ wav: req.body, referenceText: target.say_it, language: "en-US" }), target.say_it);
    } catch (e) {
      console.error("Pronunciation check failed:", e?.message || e);
      return res.status(502).json({ error: "Zivora couldn't check that just now. Please try again, or just talk." });
    }
    const at = now().toISOString();
    const heard = pron.heard || "";
    const m = { text: heard || target.say_it, quick: null, via: "voice", lang: "en" };
    const transcript = [...row.transcript, { role: "user", text: heard || "(I tried to say: " + target.say_it + ")", at, via: "voice", pron }];
    return respond(req, res, row, transcript, m, at, { noEvidence: true, heard });
  });

  // The child presses "Finish".
  router.post("/:id/finish", requireUser, ready, limit, learner, async (req, res) => {
    if (!isUuid(req.params.id)) return res.status(404).json({ error: "Session not found." });
    const { data: row } = await adminClient.from("tutor_sessions").select("*").eq("id", req.params.id).maybeSingle();
    if (!row || row.student_id !== req.student.id) return res.status(404).json({ error: "Session not found." });
    if (row.status !== "open") return res.json(forChild(row));
    try {
      const saved = await finish(row, req.student, "child finished");
      if (!saved) return res.status(409).json({ error: "Please wait a moment and try again." });
      res.json(forChild(saved));
    } catch (e) {
      console.error("Finishing a tutor session failed:", e?.message || e);
      res.status(500).json({ error: "Zivora couldn't finish. Please try again." });
    }
  });

  // ---------- parents and teachers ----------

  // Sessions of the learners this user may see (Row Level Security decides).
  router.get("/review", requireUser, async (req, res) => {
    const { data, error } = await req.userDb.from("tutor_sessions")
      .select("id,student_id,subject,status,goal,transcript,evidence,summary,continuation_point,end_reason,wellbeing_flag,learner_messages,ai_calls,usage,ai_model,started_at,finished_at")
      .order("started_at", { ascending: false }).limit(60);
    if (error) return res.status(400).json({ error: "Could not load tutor sessions." });
    const { data: students } = await req.userDb.from("students").select("id,display_name").order("created_at");
    res.json({
      ready: Boolean(adminClient && ai),
      learners: (students || []).map(s => ({ id: s.id, name: s.display_name })),
      sessions: data
    });
  });

  return router;
}
