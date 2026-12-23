// Files for the teaching resource library (migration 033). Listing, adding,
// editing and sharing resources go straight to the database under its rules;
// only files come through here, because they live in a private storage bucket
// that the browser never opens. The database (read as the signed-in person)
// decides who may see a resource; this server then fetches its file.
import express from "express";
import rateLimit from "express-rate-limit";
import { BUCKET, MAX_FILE_BYTES, FILE_TYPES, checkFile, downloadHeader } from "./resources-core.js";

const isUuid = v => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export function resourceRoutes({ requireUser, adminClient }) {
  const router = express.Router();
  const limit = rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: "draft-7", legacyHeaders: false, keyGenerator: req => req.user?.id || "anonymous" });
  const readLimit = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: "draft-7", legacyHeaders: false, keyGenerator: req => req.user?.id || "anonymous" });
  const ready = (_req, res, next) => (adminClient ? next() : res.status(503).json({ error: "The resource library is not set up on this server yet." }));
  let bucketReady = false;
  async function ensureBucket() {
    if (bucketReady) return;
    const { error } = await adminClient.storage.getBucket(BUCKET);
    if (error) {
      const made = await adminClient.storage.createBucket(BUCKET, { public: false, fileSizeLimit: MAX_FILE_BYTES, allowedMimeTypes: Object.keys(FILE_TYPES) });
      if (made.error && !/exist/i.test(made.error.message || "")) throw made.error;
    }
    bucketReady = true;
  }
  const cols = "id,title,created_by,archived_at,file_path,file_name,file_type";
  async function mine(req, res) {
    if (!isUuid(req.params.id)) { res.status(400).json({ error: "Choose a resource." }); return null; }
    const [{ data: row }, { data: admin }] = await Promise.all([
      req.userDb.from("teaching_resources").select(cols).eq("id", req.params.id).maybeSingle(),
      req.userDb.rpc("zivora_is_admin")
    ]);
    if (!row) { res.status(404).json({ error: "That resource isn't in the library." }); return null; }
    if (row.created_by !== req.user.id && admin !== true) { res.status(403).json({ error: "Only the teacher who added this resource can change its file." }); return null; }
    if (row.archived_at) { res.status(409).json({ error: "This resource is archived." }); return null; }
    return row;
  }

  router.post("/:id/file", requireUser, limit, ready,
    express.raw({ type: () => true, limit: MAX_FILE_BYTES }), async (req, res) => {
      const row = await mine(req, res);
      if (!row) return;
      const checked = checkFile(Buffer.isBuffer(req.body) ? req.body : null, decodeURIComponent(String(req.get("x-file-name") || "")));
      if (checked.error) return res.status(400).json({ error: checked.error });
      try {
        await ensureBucket();
        // The stored key is plain: the resource's folder, a time and the type's extension. The name people see is kept apart.
        const path = `${row.id}/${Date.now()}.${FILE_TYPES[checked.type].ext[0]}`;
        const old = row.file_path;
        const up = await adminClient.storage.from(BUCKET).upload(path, req.body, { contentType: checked.type, upsert: false });
        if (up.error) throw up.error;
        const { error } = await adminClient.from("teaching_resources")
          .update({ file_path: path, file_name: checked.name, file_type: checked.type, file_size: req.body.length }).eq("id", row.id);
        if (error) { await adminClient.storage.from(BUCKET).remove([path]); throw error; }
        if (old && old.startsWith(row.id + "/")) await adminClient.storage.from(BUCKET).remove([old]);
        res.json({ file_name: checked.name, file_type: checked.type, file_size: req.body.length });
      } catch {
        res.status(502).json({ error: "Could not save the file. Please try again." });
      }
    });

  router.delete("/:id/file", requireUser, limit, ready, async (req, res) => {
    const row = await mine(req, res);
    if (!row) return;
    if (!row.file_path) return res.json({ removed: false });
    const old = row.file_path;
    const { error } = await adminClient.from("teaching_resources")
      .update({ file_path: null, file_name: null, file_type: null, file_size: null }).eq("id", row.id);
    if (error) return res.status(502).json({ error: "Could not remove the file. Please try again." });
    if (old.startsWith(row.id + "/")) await adminClient.storage.from(BUCKET).remove([old]);
    res.json({ removed: true });
  });

  // Anyone the database lets read the resource (teachers, admins, and the
  // families and learners it is shared with) can download its file.
  router.get("/:id/file", requireUser, readLimit, ready, async (req, res) => {
    if (!isUuid(req.params.id)) return res.status(400).json({ error: "Choose a resource." });
    const { data: row } = await req.userDb.from("teaching_resources").select(cols).eq("id", req.params.id).maybeSingle();
    if (!row || !row.file_path || !row.file_path.startsWith(row.id + "/") || !FILE_TYPES[row.file_type]) {
      return res.status(404).json({ error: "There is no file to download." });
    }
    const { data, error } = await adminClient.storage.from(BUCKET).download(row.file_path);
    if (error || !data) return res.status(502).json({ error: "Could not fetch the file. Please try again." });
    const buf = Buffer.from(await data.arrayBuffer());
    res.set({
      "Content-Type": row.file_type,
      "Content-Disposition": downloadHeader(row.file_name || "file"),
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "sandbox; default-src 'none'"
    });
    res.send(buf);
  });

  return router;
}
