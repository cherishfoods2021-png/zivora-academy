// Family settings that need the server-only service key.
// - A guardian adds a second parent or guardian to their own family: the
//   server makes the sign-in account, links it to the family as a guardian,
//   and returns a one-time sign-up link the guardian sends to that person
//   themselves. The new guardian picks their own password when they open it;
//   nobody else sees or sets one. Logins are never shared.
// - A new link for a guardian added this way who never signed in.
// Every request first checks, as the signed-in user, that they are a guardian
// of that family (family_members, member_role 'guardian').
import express from "express";
import rateLimit from "express-rate-limit";

const EMAIL = /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i;
const LEARNER_DOMAIN = "@learners.zivora.invalid";
const NAME_MAX = 60;
const isUuid = v => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

// { family_id, email, name, relationship } typed by a guardian -> cleaned values, or an error.
export function checkGuardianInvite(body) {
  const family = body?.family_id;
  if (!isUuid(family)) return { error: "Choose your family." };
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!EMAIL.test(email) || email.length > 200) return { error: "Type a full email address." };
  if (email.endsWith(LEARNER_DOMAIN)) return { error: "That address belongs to a learner login." };
  if (email.endsWith("@teachers.zivora.invalid")) return { error: "That address belongs to a teacher's username login." };
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) return { error: "Type their name." };
  if (name.length > NAME_MAX) return { error: "Keep the name under " + NAME_MAX + " letters." };
  const rel = typeof body?.relationship === "string" ? body.relationship.trim().slice(0, 40) : "";
  return { family, email, name, relationship: rel || "parent" };
}

export function familyRoutes({ requireUser, adminClient, appUrl = "" }) {
  const router = express.Router();
  const limit = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: "draft-7", legacyHeaders: false, keyGenerator: req => req.user?.id || "anonymous" });
  const ready = (_req, res, next) => (adminClient ? next() : res.status(503).json({ error: "Family settings are not set up on this server yet." }));
  const redirectTo = appUrl ? { redirectTo: appUrl.replace(/\/+$/, "") + "/" } : {};

  // Is the signed-in user a guardian of this family? Asked as the user, so the
  // database's own rules answer.
  async function guardianOf(req, familyId) {
    const { data } = await req.userDb.from("family_members").select("family_id")
      .eq("family_id", familyId).eq("profile_id", req.user.id).eq("member_role", "guardian").limit(1);
    return Boolean(data && data.length);
  }
  async function findUser(email) {
    for (let page = 1; page <= 20; page++) {
      const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage: 200 });
      if (error) throw error;
      const hit = data.users.find(u => (u.email || "").toLowerCase() === email);
      if (hit || data.users.length < 200) return hit || null;
    }
    return null;
  }

  // The family's guardians (names and whether they have signed in yet).
  router.get("/:familyId/guardians", requireUser, ready, async (req, res) => {
    const fid = req.params.familyId;
    if (!isUuid(fid) || !(await guardianOf(req, fid))) return res.status(403).json({ error: "Only a guardian of this family can see that." });
    const { data: members, error } = await adminClient.from("family_members").select("profile_id,relationship").eq("family_id", fid).eq("member_role", "guardian");
    if (error) return res.status(400).json({ error: "Could not load the family's guardians." });
    const ids = members.map(m => m.profile_id);
    const { data: profiles } = ids.length ? await adminClient.from("profiles").select("id,display_name").in("id", ids) : { data: [] };
    const out = [];
    for (const m of members) {
      const { data: u } = await adminClient.auth.admin.getUserById(m.profile_id);
      out.push({
        name: (profiles || []).find(p => p.id === m.profile_id)?.display_name || "Guardian",
        relationship: m.relationship || "", email: u?.user?.email || "", you: m.profile_id === req.user.id,
        signedIn: Boolean(u?.user?.last_sign_in_at)
      });
    }
    res.json({ guardians: out });
  });

  // Add a second parent or guardian.
  router.post("/guardians", requireUser, ready, limit, async (req, res) => {
    const c = checkGuardianInvite(req.body);
    if (c.error) return res.status(400).json({ error: c.error });
    if (!(await guardianOf(req, c.family))) return res.status(403).json({ error: "Only a guardian of this family can add another." });
    let existing;
    try { existing = await findUser(c.email); }
    catch (_) { return res.status(502).json({ error: "Could not check that email. Please try again." }); }
    if (existing) return res.status(409).json({ error: "That email already has a Zivora login. Ask the academy to link it to your family." });
    const { data: fam } = await adminClient.from("family_groups").select("organisation_id").eq("id", c.family).maybeSingle();
    if (!fam) return res.status(404).json({ error: "Family not found." });
    const { data, error } = await adminClient.auth.admin.generateLink({ type: "invite", email: c.email, options: redirectTo });
    if (error || !data?.properties?.action_link) return res.status(502).json({ error: "Could not make the sign-up link. Please try again." });
    const undo = async () => { await adminClient.auth.admin.deleteUser(data.user.id); };
    const { error: pErr } = await adminClient.from("profiles").insert({ id: data.user.id, display_name: c.name, role: "parent", organisation_id: fam.organisation_id });
    if (pErr) { await undo(); return res.status(400).json({ error: "Could not add them. Please try again." }); }
    const { error: mErr } = await adminClient.from("family_members").insert({ family_id: c.family, profile_id: data.user.id, relationship: c.relationship, member_role: "guardian" });
    if (mErr) { await undo(); return res.status(400).json({ error: "Could not add them. Please try again." }); }
    res.status(201).json({ email: c.email, name: c.name, link: data.properties.action_link });
  });

  // A new link for a guardian of this family who has never signed in.
  router.post("/guardians/link", requireUser, ready, limit, async (req, res) => {
    const fid = req.body?.family_id;
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!isUuid(fid) || !(await guardianOf(req, fid))) return res.status(403).json({ error: "Only a guardian of this family can do that." });
    if (!EMAIL.test(email)) return res.status(400).json({ error: "Type a full email address." });
    let user;
    try { user = await findUser(email); }
    catch (_) { return res.status(502).json({ error: "Could not check that email. Please try again." }); }
    const { data: member } = user ? await adminClient.from("family_members").select("profile_id")
      .eq("family_id", fid).eq("profile_id", user.id).eq("member_role", "guardian").maybeSingle() : { data: null };
    if (!member) return res.status(404).json({ error: "No guardian of your family has that email." });
    if (user.last_sign_in_at) return res.status(409).json({ error: "They have already signed in. They can't be sent a new sign-up link." });
    const { data, error } = await adminClient.auth.admin.generateLink({ type: "recovery", email, options: redirectTo });
    if (error || !data?.properties?.action_link) return res.status(502).json({ error: "Could not make the link. Please try again." });
    res.json({ email, link: data.properties.action_link });
  });

  return router;
}
