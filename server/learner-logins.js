// Learner logins: a parent creates a simple username and password for a child.
// The sign-in account is made with the service_role key, which only this
// server holds; every request is first checked against the parent's own
// database rights (Row Level Security), so a parent can only manage logins
// for children in their own family.
import express from "express";
import rateLimit from "express-rate-limit";

export const LOGIN_DOMAIN = "learners.zivora.invalid";
const USERNAME = /^[a-z][a-z0-9.-]{2,29}$/;

export function cleanUsername(value) {
  const u = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!USERNAME.test(u)) {
    return { error: "Usernames are 3 to 30 characters: letters, numbers, dots or dashes, starting with a letter." };
  }
  return { username: u };
}

export function checkPassword(value) {
  if (typeof value !== "string" || value.length < 6) return { error: "Passwords need at least 6 characters." };
  if (value.length > 72) return { error: "Passwords can be at most 72 characters." };
  return { password: value };
}

export const loginEmail = username => `${username}@${LOGIN_DOMAIN}`;

const isUuid = v => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export function learnerLoginRoutes({ requireUser, adminClient }) {
  const router = express.Router();
  const limit = rateLimit({
    windowMs: 60_000, limit: 20, standardHeaders: "draft-7", legacyHeaders: false,
    keyGenerator: req => req.user?.id || "anonymous"
  });
  const ready = (_req, res, next) => adminClient
    ? next()
    : res.status(503).json({ error: "Learner logins are not set up on this server yet." });

  // The signed-in user must be a parent (guardian) of this learner.
  async function guardianOf(req, res, next) {
    const studentId = req.params.studentId ?? req.body?.student_id;
    if (!isUuid(studentId)) return res.status(400).json({ error: "Choose a learner." });
    const { data, error } = await req.userDb.rpc("zivora_is_guardian_of", { target_student: studentId });
    if (error || data !== true) return res.status(403).json({ error: "Only a parent in this learner's family can do that." });
    req.studentId = studentId;
    next();
  }

  // Learners in the parent's family, with their username if they have one.
  router.get("/", requireUser, async (req, res) => {
    const { data: fam } = await req.userDb.from("family_members").select("family_id")
      .eq("profile_id", req.user.id).eq("member_role", "guardian");
    const families = (fam || []).map(f => f.family_id);
    if (!families.length) return res.status(403).json({ error: "Only parents can manage learner logins." });
    const { data: students, error } = await req.userDb.from("students")
      .select("id,display_name,created_at").in("family_id", families).order("created_at");
    if (error) return res.status(400).json({ error: "Could not load learners." });
    const { data: logins } = await req.userDb.from("learner_logins").select("student_id,username");
    const byStudent = Object.fromEntries((logins || []).map(l => [l.student_id, l.username]));
    res.json({
      ready: Boolean(adminClient),
      learners: students.map(s => ({ id: s.id, name: s.display_name, username: byStudent[s.id] || null }))
    });
  });

  router.post("/", requireUser, ready, limit, guardianOf, async (req, res) => {
    const u = cleanUsername(req.body?.username);
    if (u.error) return res.status(400).json({ error: u.error });
    const p = checkPassword(req.body?.password);
    if (p.error) return res.status(400).json({ error: p.error });

    const { data: created, error: createError } = await adminClient.auth.admin.createUser({
      email: loginEmail(u.username), password: p.password, email_confirm: true,
      user_metadata: { zivora_learner: true }
    });
    if (createError || !created?.user) {
      const taken = /already|exists|registered/i.test(createError?.message || "");
      return res.status(taken ? 409 : 400).json({
        error: taken ? "That username is taken. Please choose another." : "Could not create the login."
      });
    }
    const { error: linkError } = await adminClient.rpc("zivora_link_learner_login", {
      target_student: req.studentId, login_user: created.user.id, login_username: u.username, parent: req.user.id
    });
    if (linkError) {
      await adminClient.auth.admin.deleteUser(created.user.id);
      const has = /already has a login/i.test(linkError.message || "");
      return res.status(has ? 409 : 400).json({ error: has ? "This learner already has a login." : "Could not create the login." });
    }
    res.status(201).json({ username: u.username });
  });

  async function loginOf(studentId) {
    const { data } = await adminClient.from("learner_logins").select("profile_id,username")
      .eq("student_id", studentId).maybeSingle();
    return data;
  }

  router.post("/:studentId/password", requireUser, ready, limit, guardianOf, async (req, res) => {
    const p = checkPassword(req.body?.password);
    if (p.error) return res.status(400).json({ error: p.error });
    const login = await loginOf(req.studentId);
    if (!login) return res.status(404).json({ error: "This learner has no login yet." });
    const { error } = await adminClient.auth.admin.updateUserById(login.profile_id, { password: p.password });
    if (error) return res.status(400).json({ error: "Could not change the password." });
    res.json({ username: login.username });
  });

  // Removes the sign-in account. The learner and all their records stay.
  router.delete("/:studentId", requireUser, ready, limit, guardianOf, async (req, res) => {
    const login = await loginOf(req.studentId);
    if (!login) return res.status(404).json({ error: "This learner has no login." });
    const { error } = await adminClient.auth.admin.deleteUser(login.profile_id);
    if (error) return res.status(400).json({ error: "Could not remove the login." });
    res.json({ removed: login.username });
  });

  return router;
}
