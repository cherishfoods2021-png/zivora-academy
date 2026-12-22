// Academy admin routes: things the admin page cannot do with the admin's own
// database rights, because they need the server-only service key.
// - Invite a family or add a teacher: makes the sign-in account and returns a
//   one-time link the admin sends to the person themselves. The person picks
//   their own password when they open it; the admin never sees or sets one.
// - Archive or restore a learner: the status change goes through the admin's
//   own rights (migration 017); the server also stops or restarts the
//   learner's own sign-in, which only the service key can do.
// Every request first checks zivora_is_admin() as the signed-in user.
import express from "express";
import rateLimit from "express-rate-limit";

const EMAIL = /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i;
const NAME_MAX = 60;
const LEARNER_DOMAIN = "@learners.zivora.invalid";
const BAN_FOREVER = "876000h"; // 100 years: GoTrue's way of turning a login off
const isUuid = v => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

// { kind, email, name } typed by the admin -> cleaned values, or an error.
export function checkInvite(body) {
  const kind = body?.kind;
  if (kind !== "family" && kind !== "teacher") return { error: "Choose a family or a teacher." };
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!EMAIL.test(email) || email.length > 200) return { error: "Type a full email address." };
  if (email.endsWith(LEARNER_DOMAIN)) return { error: "That address belongs to a learner login." };
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) return { error: kind === "family" ? "Type the family's name." : "Type the teacher's name." };
  if (name.length > NAME_MAX) return { error: "Keep the name under " + NAME_MAX + " letters." };
  return { kind, email, name };
}

export function adminRoutes({ requireUser, adminClient, appUrl = "" }) {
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
    if (c.kind === "teacher") {
      const { data: me } = await adminClient.from("profiles").select("organisation_id").eq("id", req.user.id).maybeSingle();
      const { error: profErr } = await adminClient.from("profiles").insert({
        id: data.user.id, display_name: c.name, role: "teacher", organisation_id: me?.organisation_id ?? null
      });
      if (profErr) {
        await adminClient.auth.admin.deleteUser(data.user.id);
        return res.status(400).json({ error: "Could not add the teacher. Please try again." });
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
    if (user.last_sign_in_at) return res.status(409).json({ error: "That person has already signed in. They can't be sent a new sign-up link." });
    const { data, error } = await adminClient.auth.admin.generateLink({ type: "recovery", email, options: redirectTo });
    if (error || !data?.properties?.action_link) return res.status(502).json({ error: "Could not make the link. Please try again." });
    res.json({ email, link: data.properties.action_link });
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
