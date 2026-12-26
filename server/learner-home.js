// Learner home (learner portal part one). GET /api/learner/today gives a
// signed-in learner a child-safe Today list: carry on an open tutor chat,
// check-ins their teacher asked for (subject only), today's timetable, and
// the current unit title of each teacher-approved pathway. It also gives an
// age band for the page's look (never the age or birth date). The learner
// is found as the signed-in user (students.profile_id); every read below is
// filtered to that one learner, so nothing about siblings, other families,
// marks, mastery labels or adults' notes can reach the page.
import express from "express";
import rateLimit from "express-rate-limit";
import { ageFrom, localDay, offered } from "./assessment-core.js";
import { TUTOR_SUBJECTS, TUTOR_LIMITS } from "./tutor-core.js";
import { loadLevels } from "./levels.js";
import { levelsFor, childView } from "./levels-core.js";
import { ageBand, holidayOn, todayList, unitsBySubject, effortCounts, achievements, effortWeek, pointsOf, weekRows, POINTS } from "./learner-home-core.js";

export function learnerHomeRoutes({ requireUser, adminClient, timeZone = "Asia/Karachi", now = () => new Date() }) {
  const router = express.Router();
  const limit = rateLimit({
    windowMs: 60_000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false,
    keyGenerator: req => req.user?.id || "anonymous"
  });
  const ready = (_req, res, next) => {
    if (!adminClient) return res.status(503).json({ error: "Your learning space isn't set up on this server yet." });
    next();
  };
  async function learner(req, res, next) {
    const { data, error } = await req.userDb.from("students")
      .select("*").eq("profile_id", req.user.id).maybeSingle();
    if (error || !data) return res.status(403).json({ error: "Only a learner can open this." });
    req.student = data;
    next();
  }

  // An open chat left idle too long is closed by the tutor the next time it
  // loads, so it isn't offered as "carry on".
  const stillOpen = (row, at) => row && at - new Date(row.last_activity_at || row.started_at) <= TUTOR_LIMITS.idleMinutes * 60_000 ? row : null;

  router.get("/today", requireUser, ready, limit, learner, async (req, res) => {
    try {
      const s = req.student;
      const day = localDay(now(), timeZone);
      const subjects = Object.entries(TUTOR_SUBJECTS).filter(([, t]) => offered(t.name, s)).map(([key, t]) => ({ key, name: t.name, hint: t.hint }));
      const [open, sessions, requests, pathways, lessons, members, holidays, tasks] = await Promise.all([
        adminClient.from("tutor_sessions").select("subject,started_at,last_activity_at").eq("student_id", s.id).eq("status", "open").order("started_at", { ascending: false }).limit(1),
        adminClient.from("tutor_sessions").select("started_at").eq("student_id", s.id).order("started_at", { ascending: false }).limit(40),
        adminClient.from("checkin_requests").select("subject,kind,status").eq("student_id", s.id).eq("status", "open").order("created_at").limit(20),
        adminClient.from("pathway_versions").select("subject,status,content").eq("student_id", s.id).eq("status", "approved"),
        adminClient.from("lesson_plans").select("subject,unit,status").eq("student_id", s.id).order("created_at", { ascending: false }).limit(200),
        adminClient.from("class_group_members").select("group_id").eq("student_id", s.id),
        adminClient.from("holidays").select("name,starts_on,ends_on").lte("starts_on", day).gte("ends_on", day).limit(5),
        // Teacher's tasks (migration 032; before it is applied this read just returns nothing).
        adminClient.from("learner_notes").select("kind,body,due_on,done_at,withdrawn").eq("student_id", s.id).eq("kind", "task").is("done_at", null).eq("withdrawn", false).limit(20)
      ]);
      const groups = (members.data || []).map(m => m.group_id);
      const [slotRows, links] = groups.length
        ? await Promise.all([
            adminClient.from("timetable_slots").select("group_id,subject,weekday,starts_at,minutes").in("group_id", groups),
            // A class's join link and days (043, 044); before they are applied this read just fails and no button shows.
            adminClient.from("class_groups").select("id,name,join_url,join_days").in("id", groups)])
        : [{ data: [] }, { data: [] }];
      const classes = ((links && !links.error && links.data) || []).map(g => ({ name: g.name, join_url: g.join_url, join_days: g.join_days || [] }));
      const slots = ((slotRows && slotRows.data) || []).map(t => ({ subject: t.subject, weekday: t.weekday, starts_at: t.starts_at, minutes: t.minutes }));
      const usedToday = (sessions.data || []).filter(r => localDay(r.started_at, timeZone) === day).length;
      const today = todayList({
        day,
        open: stillOpen((open.data || [])[0], now()),
        requests: (requests.data || []).filter(r => offered(r.subject, s)),
        tasks: tasks.data || [],
        slots,
        classes,
        holiday: holidayOn(holidays.data || [], day),
        units: unitsBySubject((pathways.data || []).filter(p => offered(p.subject, s)), lessons.data || []),
        left: TUTOR_LIMITS.sessionsPerDay - usedToday,
        subjects
      });
      res.json({ ...today, band: ageBand(ageFrom(s.date_of_birth, now())), subjects });
    } catch (e) {
      console.error("Loading the learner home failed:", e?.message || e);
      res.status(500).json({ error: "Your plan for today couldn't load. Please try again." });
    }
  });

  // Effort achievements (learner portal part two): counts of what the child
  // did and the badges they earned. No marks, results, help levels or mastery.
  router.get("/achievements", requireUser, ready, limit, learner, async (req, res) => {
    try {
      const id = req.student.id;
      const [sessions, checkins, reflections] = await Promise.all([
        adminClient.from("tutor_sessions").select("subject,status,learner_messages,started_at").eq("student_id", id).limit(2000),
        adminClient.from("ai_assessments").select("subject,started_at,finished_at").eq("student_id", id).not("finished_at", "is", null).limit(2000),
        adminClient.from("learner_reflections").select("reflected_on,created_at").eq("student_id", id).limit(5000)
      ]);
      if (sessions.error || checkins.error || reflections.error) throw sessions.error || checkins.error || reflections.error;
      const dayOf = t => localDay(t, timeZone);
      const rows = { sessions: sessions.data, checkins: checkins.data, reflections: reflections.data, dayOf };
      const today = localDay(now(), timeZone);
      const counts = effortCounts(rows);
      const out = achievements(counts, effortWeek({ ...rows, today }));
      out.points = { ...pointsOf(counts), week: pointsOf(effortCounts(weekRows({ ...rows, today }))).total, per: POINTS };
      res.json(out);
    } catch (e) {
      console.error("Loading achievements failed:", e?.message || e);
      res.status(500).json({ error: "Your achievements couldn't load. Please try again." });
    }
  });

  // The child's own stage in each subject (046): the stage, a progress bar and
  // the stage's goals as done or still growing, never mastery labels.
  router.get("/levels", requireUser, ready, limit, learner, async (req, res) => {
    try {
      const { rows, records } = await loadLevels(adminClient, req.student);
      res.json({ subjects: levelsFor(req.student, rows, records).map(l => childView(l, rows)) });
    } catch (e) {
      console.error("Loading the learner's levels failed:", e?.message || e);
      res.status(500).json({ error: "Your stages couldn't load. Please try again." });
    }
  });

  return router;
}
