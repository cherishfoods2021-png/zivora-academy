// Zivora Academy server: serves the dashboard, and the API it calls.
// One service, one address, so the browser never needs cross-site requests.
import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import OpenAI from "openai";
import { createClient } from "@supabase/supabase-js";
import { buildTutorInstructions, cleanTutorRequest } from "./tutor.js";
import { learnerLoginRoutes } from "./learner-logins.js";
import { curriculumRoutes } from "./curriculum-routes.js";
import { assessmentRoutes } from "./assessments.js";
import { tutorSessionRoutes } from "./tutor-sessions.js";
import { mailerFromEnv } from "./mailer.js";
import { masteryRoutes } from "./mastery.js";
import { levelRoutes } from "./levels.js";
import { planRoutes } from "./plans.js";
import { providerFromEnv } from "./ai-provider.js";
import { voiceRoutes } from "./voice.js";
import { pronunciationFromEnv } from "./pronunciation.js";
import { adminRoutes } from "./admin.js";
import { familyRoutes } from "./family.js";
import { resourceRoutes } from "./resources.js";
import { teacherAssistantRoutes } from "./teacher-assistant.js";
import { learnerHomeRoutes } from "./learner-home.js";
import { projectPhotoRoutes } from "./project-photos.js";
import { parentAssistantRoutes } from "./parent-assistant.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

export function createApp(env = process.env, deps = {}) {
  const supabaseUrl = env.SUPABASE_URL || "";
  const anonKey = env.SUPABASE_ANON_KEY || "";
  const cloudConfigured = Boolean(supabaseUrl && anonKey);
  const openai = deps.openai ?? (env.OPENAI_API_KEY ? new OpenAI({ apiKey: env.OPENAI_API_KEY, ...(env.OPENAI_BASE_URL ? { baseURL: env.OPENAI_BASE_URL } : {}) }) : null);
  // The AI that runs check-ins. Swappable: see ai-provider.js.
  const assessor = providerFromEnv(env, { aiProvider: deps.aiProvider, openai: deps.openai });
  // Pronunciation checks for Spoken English (Azure), off without a key.
  const pronunciation = deps.pronunciation !== undefined ? deps.pronunciation : pronunciationFromEnv(env);
  const mailer = deps.mailer ?? mailerFromEnv(env);
  const alerts = { mailer, appUrl: env.ZIVORA_APP_URL || "" };
  const makeClient = deps.createClient ?? createClient;
  const authClient = cloudConfigured
    ? makeClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
    : null;
  // Server-only key: creates and removes learner sign-in accounts a parent
  // asks for, and the sign-up links and learner logins the academy admin
  // manages (server/admin.js). Never sent to the browser.
  const adminClient = cloudConfigured && env.SUPABASE_SERVICE_ROLE_KEY
    ? makeClient(supabaseUrl, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
    : null;

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1); // Railway sits in front of the app
  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        // The dashboard still uses inline scripts and onclick handlers.
        // Moving those into files will let this tighten to 'self' only.
        "script-src": ["'self'", "'unsafe-inline'"],
        "script-src-attr": ["'unsafe-inline'"],
        "connect-src": ["'self'", ...(supabaseUrl ? [supabaseUrl] : [])],
        "img-src": ["'self'", "data:", "blob:"],
        // Zivora's spoken replies are played from blob: URLs (voice chat).
        "media-src": ["'self'", "blob:"]
      }
    }
  }));
  app.use(express.json({ limit: "64kb" }));

  app.get("/health", (_req, res) => res.json({
    status: "ok", service: "zivora", cloud: cloudConfigured, learnerLogins: Boolean(adminClient), ai: Boolean(openai),
    checkIns: Boolean(adminClient && assessor), tutor: Boolean(adminClient && assessor),
    voice: Boolean(assessor && typeof assessor.transcribe === "function")
  }));

  // Public browser settings. The anon key is designed to be public; Row Level
  // Security in the database is what protects each family's records.
  app.get("/config.js", (_req, res) => {
    res.type("application/javascript").set("Cache-Control", "no-store").send(
      "window.ZIVORA_CONFIG=" + JSON.stringify(cloudConfigured ? {
        supabaseUrl, supabaseAnonKey: anonKey,
        // Shown in the privacy notice (docs/DATA_PROTECTION.md).
        contactName: process.env.ZIVORA_CONTACT_NAME || "", contactEmail: process.env.ZIVORA_CONTACT_EMAIL || ""
      } : {}) + ";"
    );
  });
  app.get("/vendor/supabase.js", (_req, res) => {
    res.sendFile(require.resolve("@supabase/supabase-js/dist/umd/supabase.js"));
  });
  // three.js for the 3D avatars (frontend/avatar3d.js), served from our own
  // address so the page's rules (script-src 'self') still hold.
  app.get("/vendor/three.module.min.js", (_req, res) => {
    res.set("Cache-Control", "public, max-age=86400");
    res.sendFile(path.join(path.dirname(require.resolve("three")), "three.module.min.js"));
  });

  async function requireUser(req, res, next) {
    if (!authClient) return res.status(503).json({ error: "Cloud accounts are not configured on this server." });
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    if (!token) return res.status(401).json({ error: "Please sign in." });
    const { data, error } = await authClient.auth.getUser(token);
    if (error || !data?.user) return res.status(401).json({ error: "Your session has expired. Please sign in again." });
    req.user = data.user;
    req.userDb = makeClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false }
    });
    next();
  }

  // AI tutor. Signed-in family accounts only, so strangers can't spend the
  // OpenAI budget. 25 questions a minute per user.
  const tutorLimit = rateLimit({
    windowMs: 60_000, limit: 25, standardHeaders: "draft-7", legacyHeaders: false,
    keyGenerator: req => req.user?.id || "anonymous"
  });
  app.options("/api/tutor", (_req, res) => res.sendStatus(204));
  app.post("/api/tutor", requireUser, tutorLimit, async (req, res) => {
    const { data: profile } = await req.userDb.from("profiles").select("id").eq("id", req.user.id).maybeSingle();
    if (!profile) return res.status(403).json({ error: "Finish setting up your family account first." });
    if (!openai) return res.status(503).json({ error: "AI service is not configured on the server." });
    const cleaned = cleanTutorRequest(req.body);
    if (cleaned.error) return res.status(cleaned.status).json({ error: cleaned.error });
    try {
      const response = await openai.responses.create({
        model: env.OPENAI_MODEL || "gpt-6.3-astra",
        instructions: buildTutorInstructions(cleaned.context),
        input: [...cleaned.history, { role: "user", content: cleaned.message }],
        max_output_tokens: 450
      });
      res.json({ reply: response.output_text || "Let's try that together. Can you tell me what you have tried so far?" });
    } catch (error) {
      console.error("Tutor request failed:", error?.message || error);
      res.status(500).json({ error: "The tutor service had a problem. Please try again." });
    }
  });

  app.use("/api/learner-logins", learnerLoginRoutes({ requireUser, adminClient }));
  app.use("/api/assessments", assessmentRoutes({
    requireUser, adminClient, ai: assessor,
    timeZone: env.ZIVORA_TIME_ZONE || "Asia/Karachi",
    autoApprove: env.ZIVORA_AI_AUTO_APPROVE === "true",
    now: deps.now, alerts
  }));

  app.use("/api/tutor-sessions", tutorSessionRoutes({
    requireUser, adminClient, ai: assessor, pronunciation,
    timeZone: env.ZIVORA_TIME_ZONE || "Asia/Karachi",
    now: deps.now, alerts
  }));

  app.use("/api/voice", voiceRoutes({ requireUser, ai: assessor, timeZone: env.ZIVORA_TIME_ZONE || "Asia/Karachi", now: deps.now }));
  const aiPrices = Number(env.ZIVORA_AI_PRICE_INPUT) > 0 && Number(env.ZIVORA_AI_PRICE_OUTPUT) > 0
    ? { input: Number(env.ZIVORA_AI_PRICE_INPUT), output: Number(env.ZIVORA_AI_PRICE_OUTPUT) } : null;
  app.use("/api/admin", adminRoutes({
    requireUser, adminClient, appUrl: env.ZIVORA_APP_URL || "",
    timeZone: env.ZIVORA_TIME_ZONE || "Asia/Karachi", prices: aiPrices, now: deps.now, env
  }));

  app.use("/api/family", familyRoutes({ requireUser, adminClient, appUrl: env.ZIVORA_APP_URL || "" }));
  app.use("/api/mastery", masteryRoutes({ requireUser, adminClient }));
  app.use("/api/levels", levelRoutes({ requireUser, adminClient, ai: assessor, now: deps.now }));
  app.use("/api/curriculum", curriculumRoutes({ requireUser }));
  app.use("/api/resources", resourceRoutes({ requireUser, adminClient }));
  app.use("/api/projects", projectPhotoRoutes({ requireUser, adminClient }));
  app.use("/api/parent-assistant", parentAssistantRoutes({ requireUser, adminClient, ai: assessor, enabled: env.ZIVORA_PARENT_ASSISTANT === "on", timeZone: env.ZIVORA_TIME_ZONE || "Asia/Karachi", now: deps.now }));
  app.use("/api/teacher-assistant", teacherAssistantRoutes({ requireUser, adminClient, ai: assessor, now: deps.now }));
  app.use("/api/learner", learnerHomeRoutes({ requireUser, adminClient, timeZone: env.ZIVORA_TIME_ZONE || "Asia/Karachi", now: deps.now }));
  app.use("/api/plans", planRoutes({ requireUser, adminClient, ai: assessor, timeZone: env.ZIVORA_TIME_ZONE || "Asia/Karachi", now: deps.now }));

  // Structured records API from V23 (used as modules move off browser storage).
  app.get("/v1/me", requireUser, async (req, res) => {
    const { data, error } = await req.userDb.from("profiles")
      .select("id,display_name,role,organisation_id").eq("id", req.user.id).single();
    if (error) return res.status(404).json({ error: "Profile not provisioned" });
    res.json({ user: data });
  });
  app.get("/v1/students", requireUser, async (req, res) => {
    const { data, error } = await req.userDb.from("students")
      .select("id,display_name,family_id,created_at").order("created_at");
    if (error) return res.status(400).json({ error: "Could not load students." });
    res.json({ students: data });
  });
  app.get("/v1/students/:studentId/assessments", requireUser, async (req, res) => {
    const { data, error } = await req.userDb.from("assessment_records")
      .select("id,subject,topic,assessment_type,score,maximum_score,assessed_at")
      .eq("student_id", req.params.studentId).order("assessed_at", { ascending: false }).limit(100);
    if (error) return res.status(400).json({ error: "Could not load assessments." });
    res.json({ assessments: data });
  });
  app.post("/v1/students/:studentId/assessments", requireUser, async (req, res) => {
    const { subject, topic, assessment_type, score, maximum_score, responses } = req.body || {};
    if (!subject || typeof subject !== "string") return res.status(400).json({ error: "subject is required" });
    const { data, error } = await req.userDb.from("assessment_records").insert({
      student_id: req.params.studentId, subject, topic: topic || null,
      assessment_type: assessment_type || "diagnostic",
      score: score ?? null, maximum_score: maximum_score ?? null, responses: responses || {}
    }).select().single();
    if (error) return res.status(400).json({ error: "Could not save the assessment." });
    res.status(201).json({ assessment: data });
  });

  app.use(express.static(path.join(here, "..", "frontend"), { index: "index.html" }));
  return app;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  createApp().listen(port, () => console.log(`Zivora listening on ${port}`));
}
