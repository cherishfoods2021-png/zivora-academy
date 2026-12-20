import express from "express";
import cors from "cors";
import helmet from "helmet";
import { createClient } from "@supabase/supabase-js";

const app = express();
app.use(helmet());
app.use(express.json({ limit: "1mb" }));
app.use(cors({ origin: (process.env.ALLOWED_ORIGINS || "").split(",").filter(Boolean) }));

const supabaseUrl = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
if (!supabaseUrl || !anonKey) {
  console.error("Missing SUPABASE_URL or SUPABASE_ANON_KEY");
  process.exit(1);
}

// Use the anon key with the user's access token so Supabase RLS remains active.
// NEVER use a service-role key in browser code.
const supabase = createClient(supabaseUrl, anonKey, {
  auth: { persistSession: false, autoRefreshToken: false }
});

async function requireUser(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Authentication required" });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return res.status(401).json({ error: "Invalid or expired session" });
  req.user = data.user;
  req.accessToken = token;
  req.userDb = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  next();
}

app.get("/health", (_req, res) => res.json({ status: "ok", service: "zivora-api" }));

app.get("/v1/me", requireUser, async (req, res) => {
  const { data, error } = await req.userDb.from("profiles")
    .select("id,display_name,role,organisation_id").eq("id", req.user.id).single();
  if (error) return res.status(404).json({ error: "Profile not provisioned" });
  res.json({ user: data });
});

app.get("/v1/students", requireUser, async (req, res) => {
  const { data, error } = await req.userDb.from("students")
    .select("id,display_name,family_id,created_at").order("created_at");
  if (error) return res.status(400).json({ error: error.message });
  res.json({ students: data });
});

app.get("/v1/students/:studentId/assessments", requireUser, async (req, res) => {
  const { data, error } = await req.userDb.from("assessment_records")
    .select("id,subject,topic,assessment_type,score,maximum_score,assessed_at")
    .eq("student_id", req.params.studentId).order("assessed_at", { ascending: false }).limit(100);
  if (error) return res.status(400).json({ error: error.message });
  res.json({ assessments: data });
});

app.post("/v1/students/:studentId/assessments", requireUser, async (req, res) => {
  const { subject, topic, assessment_type, score, maximum_score, responses } = req.body || {};
  if (!subject || typeof subject !== "string") return res.status(400).json({ error: "subject is required" });
  const { data, error } = await req.userDb.from("assessment_records").insert({
    student_id: req.params.studentId, subject, topic: topic || null,
    assessment_type: assessment_type || "diagnostic",
    score: score ?? null, maximum_score: maximum_score ?? null,
    responses: responses || {}, assessed_by: req.user.id
  }).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.status(201).json({ assessment: data });
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`Zivora API listening on ${port}`));
