// Photos of a child's project work (migration 036). The child adds a photo to
// one of their own projects; the server removes its metadata and keeps it in a
// private bucket. Anyone the database lets read the project's photos (the
// child, their guardians, their teacher, admins) can view one through here.
// The browser never gets a storage address.
import express from "express";
import rateLimit from "express-rate-limit";
import { PHOTO_BUCKET, MAX_PHOTO_BYTES, MAX_PHOTOS_PER_PROJECT, checkPhoto } from "./project-photos-core.js";

const isUuid = v => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export function projectPhotoRoutes({ requireUser, adminClient }) {
  const router = express.Router();
  const limit = rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: "draft-7", legacyHeaders: false, keyGenerator: req => req.user?.id || "anonymous" });
  const readLimit = rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: "draft-7", legacyHeaders: false, keyGenerator: req => req.user?.id || "anonymous" });
  const ready = (_req, res, next) => (adminClient ? next() : res.status(503).json({ error: "Photos aren't set up on this server yet." }));
  let bucketReady = false;
  async function ensureBucket() {
    if (bucketReady) return;
    const { error } = await adminClient.storage.getBucket(PHOTO_BUCKET);
    if (error) {
      const made = await adminClient.storage.createBucket(PHOTO_BUCKET, { public: false, fileSizeLimit: MAX_PHOTO_BYTES, allowedMimeTypes: ["image/jpeg"] });
      if (made.error && !/exist/i.test(made.error.message || "")) throw made.error;
    }
    bucketReady = true;
  }
  // The signed-in learner, if any.
  async function learnerOf(req) {
    const { data } = await req.userDb.from("students").select("id").eq("profile_id", req.user.id).maybeSingle();
    return data || null;
  }

  // Add a photo to one of my own projects. Body: the JPEG itself.
  router.post("/:projectId/photos", requireUser, limit, ready,
    express.raw({ type: () => true, limit: MAX_PHOTO_BYTES + 1 }), async (req, res) => {
      if (!isUuid(req.params.projectId)) return res.status(400).json({ error: "Choose a project." });
      const me = await learnerOf(req);
      if (!me) return res.status(403).json({ error: "Only the learner who made the project can add photos." });
      const { data: project } = await req.userDb.from("learner_projects").select("id,student_id,archived").eq("id", req.params.projectId).maybeSingle();
      if (!project || project.student_id !== me.id) return res.status(403).json({ error: "Only the learner who made the project can add photos." });
      if (project.archived) return res.status(409).json({ error: "This project is put away." });
      const checked = checkPhoto(Buffer.isBuffer(req.body) ? req.body : null);
      if (checked.error) return res.status(400).json({ error: checked.error });
      const { count } = await adminClient.from("project_photos").select("id", { count: "exact", head: true }).eq("project_id", project.id).is("removed_at", null);
      if ((count || 0) >= MAX_PHOTOS_PER_PROJECT) return res.status(409).json({ error: `A project can have ${MAX_PHOTOS_PER_PROJECT} photos.` });
      try {
        await ensureBucket();
        const path = `${project.student_id}/${project.id}/${Date.now()}.jpg`;
        const up = await adminClient.storage.from(PHOTO_BUCKET).upload(path, checked.file, { contentType: "image/jpeg", upsert: false });
        if (up.error) throw up.error;
        const { data: row, error } = await adminClient.from("project_photos")
          .insert({ project_id: project.id, student_id: project.student_id, storage_path: path, bytes: checked.file.length, added_by: req.user.id })
          .select("id,created_at").single();
        if (error) { await adminClient.storage.from(PHOTO_BUCKET).remove([path]); throw error; }
        res.json(row);
      } catch {
        res.status(502).json({ error: "The photo wasn't saved. Please try again." });
      }
    });

  // View a photo: only if the database lets this person read it.
  router.get("/photos/:id", requireUser, readLimit, ready, async (req, res) => {
    if (!isUuid(req.params.id)) return res.status(400).json({ error: "Choose a photo." });
    const { data: row } = await req.userDb.from("project_photos").select("id,student_id,project_id,storage_path,removed_at").eq("id", req.params.id).maybeSingle();
    if (!row || row.removed_at || !row.storage_path.startsWith(`${row.student_id}/${row.project_id}/`)) return res.status(404).json({ error: "There is no such photo." });
    const { data, error } = await adminClient.storage.from(PHOTO_BUCKET).download(row.storage_path);
    if (error || !data) return res.status(502).json({ error: "Could not fetch the photo. Please try again." });
    res.set({ "Content-Type": "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox; default-src 'none'" });
    res.send(Buffer.from(await data.arrayBuffer()));
  });

  // Remove a photo: the learner who made the project, or an admin. The file
  // is deleted; the row keeps that it was removed.
  router.delete("/photos/:id", requireUser, limit, ready, async (req, res) => {
    if (!isUuid(req.params.id)) return res.status(400).json({ error: "Choose a photo." });
    const [{ data: row }, me, { data: admin }] = await Promise.all([
      req.userDb.from("project_photos").select("id,student_id,project_id,storage_path,removed_at").eq("id", req.params.id).maybeSingle(),
      learnerOf(req),
      req.userDb.rpc("zivora_is_admin")
    ]);
    if (!row || row.removed_at) return res.status(404).json({ error: "There is no such photo." });
    if (!(me && me.id === row.student_id) && admin !== true) return res.status(403).json({ error: "Only the learner who made the project can remove its photos." });
    const { error } = await adminClient.from("project_photos").update({ removed_at: new Date().toISOString(), removed_by: req.user.id }).eq("id", row.id);
    if (error) return res.status(502).json({ error: "The photo wasn't removed. Please try again." });
    if (row.storage_path.startsWith(`${row.student_id}/${row.project_id}/`)) await adminClient.storage.from(PHOTO_BUCKET).remove([row.storage_path]);
    res.json({ removed: true });
  });

  return router;
}
