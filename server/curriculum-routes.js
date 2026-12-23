// The Curriculum Map for teachers, parents and admins (read only). The map is
// curriculum content kept in the repository (server/curriculum-map.js), not
// learner data, so any signed-in adult may read it. Learner logins are turned
// away: children never see stages, labels or the map behind their learning.
import express from "express";
import { overview, subjectMap } from "./curriculum-map.js";

export function curriculumRoutes({ requireUser }) {
  const router = express.Router();
  async function adult(req, res, next) {
    const { data } = await req.userDb.from("students").select("id").eq("profile_id", req.user.id).maybeSingle();
    if (data) return res.status(403).json({ error: "The curriculum map is for teachers and parents." });
    next();
  }
  router.get("/", requireUser, adult, (_req, res) => res.json(overview()));
  router.get("/:subject", requireUser, adult, (req, res) => {
    const map = subjectMap(String(req.params.subject || ""));
    if (!map) return res.status(404).json({ error: "No such subject." });
    res.json(map);
  });
  return router;
}
