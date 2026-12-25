// Academy admin routes: things the admin page cannot do with the admin's own
// database rights, because they need the server-only service key.
// - Invite a family or add a teacher: makes the sign-in account and returns a
//   one-time link the admin sends to the person themselves. The person picks
//   their own password when they open it; the admin never sees or sets one.
// - Archive or restore a learner: the status change goes through the admin's
//   own rights (migration 017); the server also stops or restarts the
//   learner's own sign-in, which only the service key can do.
// - Reset a learner's password: an owner or academic admin types the new
//   password for a child's username login. The server sets it and never
//   sends it back or keeps it. Only learner logins can be changed this way.
// - Teacher logins without email (owner's ask, 25 Dec 2026): an owner or
//   academic admin makes a teacher's login with a username and a password
//   they type, the way children's logins work, and resets that password when
//   it is forgotten. The server never sends the password back or keeps it.
// Every request first checks zivora_is_admin() as the signed-in user.
import express from "express";
import rateLimit from "express-rate-limit";
import { curriculumView } from "./curriculum-view.js";
import { buildReports, reportRange } from "./reports-core.js";
import { checkPassword, cleanUsername } from "./learner-logins.js";

const EMAIL = /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i;
const NAME_MAX = 60;
const LEARNER_DOMAIN = "@learners.zivora.invalid";
// Teacher username logins use a made-up address no mail can reach; the
// teacher types only the username on the teacher sign-in page.
export const TEACHER_DOMAIN = "@teachers.zivora.invalid";
export const teacherLoginEmail = username => username + TEACHER_DOMAIN;

// { name, username, password } typed by the admin for a teacher's login.
export function checkTeacherLogin(body) {
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) return { error: "Type the teacher's name." };
  if (name.length > NAME_MAX) return { error: "Keep the name under " + NAME_MAX + " letters." };
  const u = cleanUsername(body?.username);
  if (u.error) return { error: u.error };
  const p = checkPassword(body?.password);
  if (p.error) return { error: p.error };
  return { name, username: u.username, password: p.password };
}
const BAN_FOREVER = "876000h"; // 100 years: GoTrue's way of turning a login off
const isUuid = v => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export const ADMIN_LEVELS = ["owner", "academic", "finance"];

// { kind, email, name, level } typed by the admin -> cleaned values, or an error.
export function checkInvite(body) {
  const kind = body?.kind;
  if (kind !== "family" && kind !== "teacher" && kind !== "admin") return { error: "Choose a family, a teacher or an admin." };
  const level = kind === "admin" ? body?.level : undefined;
  if (kind === "admin" && !ADMIN_LEVELS.includes(level)) return { error: "Choose the admin's level." };
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!EMAIL.test(email) || email.length > 200) return { error: "Type a full email address." };
  if (email.endsWith(LEARNER_DOMAIN) || email.endsWith(TEACHER_DOMAIN)) return { error: "That address belongs to a username login." };
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) return { error: kind === "family" ? "Type the family's name." : kind === "admin" ? "Type the admin's name." : "Type the teacher's name." };
  if (name.length > NAME_MAX) return { error: "Keep the name under " + NAME_MAX + " letters." };
  return kind === "admin" ? { kind, email, name, level } : { kind, email, name };
}

// The admin dashboard's numbers, from rows the server read with its own key.
// Counts and dates only: no child's words, no wellbeing note text, no marks.
// monthStart: an ISO time for the start of this month (Asia/Karachi);
// weekAgo: an ISO time seven days ago. prices: optional US dollars per
// million input / output tokens (from the server's settings), never guessed.
export function summarise({ families = [], students = [], profiles = [], invites = [], checkins = [], sessions = [], pathways = [], assistant = [] }, { monthStart, weekAgo, prices } = {}) {
  const nameOf = new Map(students.map(s => [s.id, s.display_name]));
  const tokens = { input: 0, cached: 0, output: 0, reasoning: 0 };
  let aiCalls = 0;
  const add = r => {
    aiCalls += Number(r.ai_calls) || 0;
    for (const k of Object.keys(tokens)) tokens[k] += Number(r.usage?.[k]) || 0;
  };
  const thisMonth = r => r.started_at >= monthStart;
  const monthCheckins = checkins.filter(thisMonth), monthSessions = sessions.filter(thisMonth);
  monthCheckins.forEach(add); monthSessions.forEach(add);
  // Teaching assistant questions (038): one AI call each.
  assistant.filter(r => r.created_at >= monthStart).forEach(r => add({ ai_calls: 1, usage: r.usage }));
  const waiting = checkins.filter(c => c.status === "awaiting_review").sort((a, b) => a.started_at.localeCompare(b.started_at));
  const alerts = [
    ...checkins.filter(c => c.wellbeing_flag && c.started_at >= weekAgo).map(c => ({ kind: "Check-in", at: c.started_at, student_id: c.student_id })),
    ...sessions.filter(t => t.wellbeing_flag && t.started_at >= weekAgo).map(t => ({ kind: "Tutor session", at: t.started_at, student_id: t.student_id }))
  ].sort((a, b) => b.at.localeCompare(a.at)).map(a => ({ kind: a.kind, at: a.at, learner: nameOf.get(a.student_id) || "A learner" }));
  const role = r => profiles.filter(p => p.role === r).length;
  let cost = null;
  if (prices && prices.input > 0 && prices.output > 0) {
    cost = Math.round(((tokens.input * prices.input) + ((tokens.output + tokens.reasoning) * prices.output)) / 1e4) / 100;
  }
  return {
    families: families.length,
    learners: { active: students.filter(s => s.enrolment_status !== "withdrawn").length, archived: students.filter(s => s.enrolment_status === "withdrawn").length },
    accounts: { parents: role("parent"), teachers: role("teacher"), admins: role("admin") },
    invitesPending: invites.filter(i => !i.used_at).length,
    checkinsWaiting: { count: waiting.length, oldest: waiting[0]?.started_at || null },
    pathwaysWaiting: pathways.filter(p => p.status === "draft").length,
    wellbeingThisWeek: alerts,
    aiThisMonth: { checkins: monthCheckins.length, tutorSessions: monthSessions.length, aiCalls, tokens, costUsd: cost }
  };
}

// The first moment of the current month in a time zone, as an ISO time.
export function monthStartIn(timeZone, now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })
    .formatToParts(now).map(p => [p.type, p.value]));
  const local = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour % 24, +parts.minute, +parts.second);
  const offset = local - Math.floor(now.getTime() / 1000) * 1000;
  return new Date(Date.UTC(+parts.year, +parts.month - 1, 1) - offset).toISOString();
}

export function adminRoutes({ requireUser, adminClient, appUrl = "", timeZone = "Asia/Karachi", prices = null, now = () => new Date(), env = {} }) {
  const router = express.Router();
  const limit = rateLimit({
    windowMs: 60_000, limit: 20, standardHeaders: "draft-7", legacyHeaders: false,
    keyGenerator: req => req.user?.id || "anonymous"
  });
  const ready = (_req, res, next) => adminClient
    ? next()
    : res.status(503).json({ error: "Account changes are not set up on this server yet." });

  async function requireAdmin(req, res, next) {
    const { data, error } = await req.userDb.rpc("zivora_is_admin");
    if (error || data !== true) return res.status(403).json({ error: "Only the academy admin can do that." });
    next();
  }
  async function isOwner(req) {
    const { data, error } = await req.userDb.rpc("zivora_admin_level");
    return !error && data === "owner";
  }
  async function requireOwner(req, res, next) {
    if (!(await isOwner(req))) return res.status(403).json({ error: "Only an owner admin can do that." });
    next();
  }
  const redirectTo = appUrl ? { redirectTo: appUrl.replace(/\/+$/, "") + "/" } : {};

  async function findUser(email) {
    // Small academy: one page of users is enough; look further if it is full.
    for (let page = 1; page <= 20; page++) {
      const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage: 200 });
      if (error) throw error;
      const hit = data.users.find(u => (u.email || "").toLowerCase() === email);
      if (hit || data.users.length < 200) return hit || null;
    }
    return null;
  }

  // Families still to sign up, and accounts that were invited but have not
  // chosen a password yet (so the admin can make a new link).
  router.get("/invites", requireUser, ready, requireAdmin, async (_req, res) => {
    const { data, error } = await adminClient.from("zivora_invites")
      .select("email,family_name,created_at,used_at").order("created_at", { ascending: false });
    if (error) return res.status(400).json({ error: "Could not load invitations." });
    res.json({ invites: data });
  });

  router.post("/invites", requireUser, ready, requireAdmin, limit, async (req, res) => {
    const c = checkInvite(req.body);
    if (c.error) return res.status(400).json({ error: c.error });
    if (c.kind === "admin" && !(await isOwner(req))) return res.status(403).json({ error: "Only an owner admin can add admins." });
    let existing;
    try { existing = await findUser(c.email); }
    catch (_) { return res.status(502).json({ error: "Could not check that email. Please try again." }); }
    if (existing) return res.status(409).json({ error: "That email already has a Zivora login." });

    if (c.kind === "family") {
      const { error: invErr } = await adminClient.from("zivora_invites").insert({ email: c.email, family_name: c.name });
      if (invErr) return res.status(409).json({ error: "That email already has an invitation." });
    }
    const { data, error } = await adminClient.auth.admin.generateLink({ type: "invite", email: c.email, options: redirectTo });
    if (error || !data?.properties?.action_link) {
      if (c.kind === "family") await adminClient.from("zivora_invites").delete().eq("email", c.email).is("used_at", null);
      return res.status(502).json({ error: "Could not make the sign-up link. Please try again." });
    }
    if (c.kind === "teacher" || c.kind === "admin") {
      // One academy per admin: a new teacher or admin joins the inviting admin's academy.
      const { data: me } = await adminClient.from("profiles").select("organisation_id").eq("id", req.user.id).maybeSingle();
      const { error: profErr } = await adminClient.from("profiles").insert({
        id: data.user.id, display_name: c.name, role: c.kind, organisation_id: me?.organisation_id ?? null,
        ...(c.kind === "admin" ? { admin_level: c.level } : {})
      });
      if (profErr) {
        await adminClient.auth.admin.deleteUser(data.user.id);
        return res.status(400).json({ error: c.kind === "admin" ? "Could not add the admin. Please try again." : "Could not add the teacher. Please try again." });
      }
    }
    res.status(201).json({ kind: c.kind, email: c.email, link: data.properties.action_link });
  });

  // A new link for someone who was invited but never signed in (the first
  // link expired or got lost). Never for an account that is already in use.
  router.post("/invites/link", requireUser, ready, requireAdmin, limit, async (req, res) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!EMAIL.test(email)) return res.status(400).json({ error: "Type a full email address." });
    let user;
    try { user = await findUser(email); }
    catch (_) { return res.status(502).json({ error: "Could not check that email. Please try again." }); }
    if (!user) return res.status(404).json({ error: "No one with that email has been invited." });
    // A new link would let whoever holds it take the account, so an admin
    // account's link comes only from an owner.
    const { data: prof } = await adminClient.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (prof?.role === "admin" && !(await isOwner(req))) return res.status(403).json({ error: "Only an owner admin can make a link for an admin login." });
    if (user.last_sign_in_at) return res.status(409).json({ error: "That person has already signed in. They can't be sent a new sign-up link." });
    const { data, error } = await adminClient.auth.admin.generateLink({ type: "recovery", email, options: redirectTo });
    if (error || !data?.properties?.action_link) return res.status(502).json({ error: "Could not make the link. Please try again." });
    res.json({ email, link: data.properties.action_link });
  });

  // The admin dashboard: academy totals, what waits for review, wellbeing
  // alerts this week (learner and time only) and AI use this month.
  router.get("/summary", requireUser, ready, requireAdmin, async (_req, res) => {
    const t = now();
    const monthStart = monthStartIn(timeZone, t);
    const weekAgo = new Date(t.getTime() - 7 * 864e5).toISOString();
    const since = monthStart < weekAgo ? monthStart : weekAgo;
    const q = await Promise.all([
      adminClient.from("family_groups").select("id"),
      adminClient.from("students").select("id,display_name,enrolment_status"),
      adminClient.from("profiles").select("role"),
      adminClient.from("zivora_invites").select("used_at"),
      // Every check-in waiting for review, plus anything recent enough to count.
      adminClient.from("ai_assessments").select("student_id,status,started_at,wellbeing_flag,ai_calls,usage").or("status.eq.awaiting_review,started_at.gte." + since),
      adminClient.from("tutor_sessions").select("student_id,started_at,wellbeing_flag,ai_calls,usage").gte("started_at", since),
      adminClient.from("pathway_versions").select("status").eq("status", "draft"),
      adminClient.from("teacher_assistant_requests").select("created_at,usage").gte("created_at", monthStart)
    ]);
    const bad = q.slice(0, 7).find(x => x.error);   // the assistant's table is optional (migration 038)
    if (bad) return res.status(502).json({ error: "Could not load the academy's numbers. Please try again." });
    const [families, students, profiles, invites, checkins, sessions, pathways, assistant] = q.map(x => x.data || []);
    res.json({ monthStart, ...summarise({ families, students, profiles, invites, checkins, sessions, pathways, assistant }, { monthStart, weekAgo, prices }) });
  });

  // Curriculum and AI settings, view only: what the software uses now.
  router.get("/curriculum", requireUser, requireAdmin, (_req, res) => res.json(curriculumView(env)));

  // Reports: totals by subject and by teacher for a date range, and where
  // learners stand now across the mastery levels. Counts only: no learner is
  // named, compared or ranked, and no transcripts, marks or notes are read.
  router.get("/reports", requireUser, ready, requireAdmin, async (req, res) => {
    const range = reportRange(String(req.query.from || ""), String(req.query.to || ""), now(), timeZone);
    if (range.error) return res.status(400).json({ error: range.error });
    const { fromIso, toIso, from, to } = range;
    const q = await Promise.all([
      adminClient.from("ai_assessments").select("student_id,subject,status,started_at,reviewed_at,reviewed_by,current_level")
        .or(`and(started_at.gte.${fromIso},started_at.lte.${toIso}),and(reviewed_at.gte.${fromIso},reviewed_at.lte.${toIso})`),
      adminClient.from("tutor_sessions").select("student_id,subject,started_at,learner_messages").gte("started_at", fromIso).lte("started_at", toIso),
      adminClient.from("observations").select("subject,observed_on,recorded_by,recorder_role").gte("observed_on", from).lte("observed_on", to),
      adminClient.from("lesson_plans").select("subject,status,requested_by,created_at").gte("created_at", fromIso).lte("created_at", toIso),
      adminClient.from("skill_progress").select("subject,status"),
      adminClient.from("profiles").select("id,display_name,role"),
      adminClient.from("teacher_assignments").select("teacher_profile_id")
    ]);
    const bad = q.find(x => x.error);
    if (bad) return res.status(502).json({ error: "Could not load the reports. Please try again." });
    const [checkins, sessions, observations, lessons, skills, profiles, links] = q.map(x => x.data || []);
    res.json(buildReports({ checkins, sessions, observations, lessons, skills, profiles, links }, range));
  });

  // Admin logins and their levels: owner admins only.
  router.get("/admins", requireUser, ready, requireOwner, async (_req, res) => {
    const { data, error } = await adminClient.from("profiles").select("id,display_name,admin_level").eq("role", "admin");
    if (error) return res.status(502).json({ error: "Could not load the admin logins. Please try again." });
    const admins = [];
    for (const p of data || []) {
      const { data: u } = await adminClient.auth.admin.getUserById(p.id);
      admins.push({ id: p.id, name: p.display_name, level: p.admin_level, email: u?.user?.email || "", signedIn: Boolean(u?.user?.last_sign_in_at) });
    }
    admins.sort((a, b) => ADMIN_LEVELS.indexOf(a.level) - ADMIN_LEVELS.indexOf(b.level) || a.name.localeCompare(b.name));
    res.json({ admins });
  });

  router.post("/admins/:profileId/level", requireUser, ready, requireOwner, limit, async (req, res) => {
    const id = req.params.profileId, level = req.body?.level;
    if (!isUuid(id) || !ADMIN_LEVELS.includes(level)) return res.status(400).json({ error: "Choose an admin and a level." });
    if (id === req.user.id) return res.status(400).json({ error: "You can't change your own level. Ask another owner admin." });
    const { data: target } = await adminClient.from("profiles").select("role").eq("id", id).maybeSingle();
    if (target?.role !== "admin") return res.status(404).json({ error: "That login isn't an admin." });
    const { error } = await adminClient.from("profiles").update({ admin_level: level }).eq("id", id);
    if (error) return res.status(409).json({ error: /owner/.test(error.message) ? "The academy needs at least one owner admin." : "Could not change the level. Please try again." });
    res.json({ id, level });
  });

  // Learner logins: owner and academic admins only (finance admins see no children).
  async function requireLearnerAdmin(req, res, next) {
    const { data, error } = await req.userDb.rpc("zivora_admin_level");
    if (error || (data !== "owner" && data !== "academic")) return res.status(403).json({ error: "Only an owner or academic admin can manage username logins." });
    next();
  }

  // Which learners have a login, and the username they type. No passwords.
  router.get("/learners/logins", requireUser, ready, requireAdmin, requireLearnerAdmin, async (_req, res) => {
    const { data, error } = await adminClient.from("learner_logins").select("student_id,username");
    if (error) return res.status(502).json({ error: "Could not load the learner logins. Please try again." });
    res.json({ logins: data || [] });
  });

  // A new password for a learner's login, typed by the admin. The response
  // carries the username only, never the password.
  router.post("/learners/:studentId/password", requireUser, ready, requireAdmin, requireLearnerAdmin, limit, async (req, res) => {
    const id = req.params.studentId;
    if (!isUuid(id)) return res.status(400).json({ error: "Choose a learner." });
    const p = checkPassword(req.body?.password);
    if (p.error) return res.status(400).json({ error: p.error });
    const { data: login, error } = await adminClient.from("learner_logins").select("profile_id,username").eq("student_id", id).maybeSingle();
    if (error) return res.status(502).json({ error: "Could not check that learner's login. Please try again." });
    if (!login) return res.status(404).json({ error: "This learner has no login yet. A parent makes one on the family dashboard." });
    // Belt and braces: the account must be a learner's username login.
    const { data: u } = await adminClient.auth.admin.getUserById(login.profile_id);
    if (!(u?.user?.email || "").toLowerCase().endsWith(LEARNER_DOMAIN)) return res.status(409).json({ error: "That login isn't a learner's username login." });
    const { error: upErr } = await adminClient.auth.admin.updateUserById(login.profile_id, { password: p.password });
    if (upErr) return res.status(502).json({ error: "Could not change the password. Please try again." });
    res.json({ username: login.username });
  });

  // Teachers' username logins (no email): which teachers have one, by
  // username. No passwords.
  async function teacherLogins() {
    const out = [];
    for (let page = 1; page <= 20; page++) {
      const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage: 200 });
      if (error) throw error;
      for (const u of data.users) {
        const e = (u.email || "").toLowerCase();
        if (e.endsWith(TEACHER_DOMAIN)) out.push({ profile_id: u.id, username: e.slice(0, -TEACHER_DOMAIN.length) });
      }
      if (data.users.length < 200) break;
    }
    return out;
  }
  router.get("/teachers/logins", requireUser, ready, requireAdmin, requireLearnerAdmin, async (_req, res) => {
    try { res.json({ logins: await teacherLogins() }); }
    catch (_) { res.status(502).json({ error: "Could not load the teacher logins. Please try again." }); }
  });

  // A teacher's login with a username and the password the admin typed. The
  // response carries the username and the new account's id, never the password.
  router.post("/teachers/logins", requireUser, ready, requireAdmin, requireLearnerAdmin, limit, async (req, res) => {
    const c = checkTeacherLogin(req.body);
    if (c.error) return res.status(400).json({ error: c.error });
    const { data, error } = await adminClient.auth.admin.createUser({ email: teacherLoginEmail(c.username), password: c.password, email_confirm: true });
    if (error || !data?.user) {
      return res.status(/already|exists|registered/i.test(error?.message || "") ? 409 : 502)
        .json({ error: /already|exists|registered/i.test(error?.message || "") ? "That username is taken. Choose another." : "Could not make the login. Please try again." });
    }
    const { data: me } = await adminClient.from("profiles").select("organisation_id").eq("id", req.user.id).maybeSingle();
    const { error: profErr } = await adminClient.from("profiles").insert({ id: data.user.id, display_name: c.name, role: "teacher", organisation_id: me?.organisation_id ?? null });
    if (profErr) {
      await adminClient.auth.admin.deleteUser(data.user.id);
      return res.status(400).json({ error: "Could not add the teacher. Please try again." });
    }
    res.status(201).json({ profile_id: data.user.id, username: c.username, name: c.name });
  });

  // A new password for a teacher's username login, typed by the admin.
  router.post("/teachers/:profileId/password", requireUser, ready, requireAdmin, requireLearnerAdmin, limit, async (req, res) => {
    const id = req.params.profileId;
    if (!isUuid(id)) return res.status(400).json({ error: "Choose a teacher." });
    const p = checkPassword(req.body?.password);
    if (p.error) return res.status(400).json({ error: p.error });
    const { data: u, error } = await adminClient.auth.admin.getUserById(id);
    const email = (u?.user?.email || "").toLowerCase();
    if (error || !email.endsWith(TEACHER_DOMAIN)) return res.status(409).json({ error: "That login isn't a teacher's username login." });
    const { data: prof } = await adminClient.from("profiles").select("role").eq("id", id).maybeSingle();
    if (prof?.role !== "teacher") return res.status(409).json({ error: "That login isn't a teacher's username login." });
    const { error: upErr } = await adminClient.auth.admin.updateUserById(id, { password: p.password });
    if (upErr) return res.status(502).json({ error: "Could not change the password. Please try again." });
    res.json({ username: email.slice(0, -TEACHER_DOMAIN.length) });
  });

  // Archive (withdrawn) or restore (active) a learner. Records are kept.
  router.post("/learners/:studentId/status", requireUser, ready, requireAdmin, limit, async (req, res) => {
    const id = req.params.studentId;
    const status = req.body?.status;
    if (!isUuid(id)) return res.status(400).json({ error: "Choose a learner." });
    if (status !== "active" && status !== "withdrawn") return res.status(400).json({ error: "Choose archive or restore." });
    const { data, error } = await req.userDb.from("students").update({ enrolment_status: status })
      .eq("id", id).select("id,profile_id,enrolment_status").maybeSingle();
    if (error || !data) return res.status(400).json({ error: "Could not change that learner." });
    if (data.profile_id) {
      const { error: banErr } = await adminClient.auth.admin.updateUserById(data.profile_id, { ban_duration: status === "withdrawn" ? BAN_FOREVER : "none" });
      if (banErr) return res.status(502).json({ error: "The learner was " + (status === "withdrawn" ? "archived" : "restored") + ", but their login could not be changed. Please try again." });
    }
    res.json({ id: data.id, status: data.enrolment_status, loginChanged: Boolean(data.profile_id) });
  });

  return router;
}
