import express from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import OpenAI from "openai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const port = Number(process.env.PORT || 3000);
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "http://localhost:3000")
  .split(",").map(x => x.trim()).filter(Boolean);

app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("Origin not allowed by CORS"));
  }
}));
app.use(express.json({ limit: "64kb" }));
app.use("/api/", rateLimit({ windowMs: 60_000, limit: 25, standardHeaders: "draft-7", legacyHeaders: false }));

const client = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, aiConfigured: Boolean(client), service: "zivora-tutor-v16" });
});

app.options("/api/tutor", (_req, res) => res.sendStatus(204));

app.post("/api/tutor", async (req, res) => {
  try {
    if (!client) return res.status(503).json({ error: "AI service is not configured on the server." });
    const message = String(req.body?.message || "").trim();
    const context = req.body?.context || {};
    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-10) : [];
    if (!message) return res.status(400).json({ error: "A question is required." });
    if (message.length > 3000) return res.status(413).json({ error: "Question is too long." });

    const learner = context.student || {};
    const age = Number(learner.age) || 9;
    const safeContext = {
      student: { age, name: String(learner.name || "Learner").slice(0, 40) },
      subject: String(context.subject || "General learning").slice(0, 60),
      preferences: context.preferences || {},
      assessmentEvidence: Array.isArray(context.assessmentEvidence) ? context.assessmentEvidence.slice(-5) : [],
      previousTutorSessions: Array.isArray(context.previousTutorSessions) ? context.previousTutorSessions.slice(-5) : [],
      learnerFeedback: Array.isArray(context.learnerFeedback) ? context.learnerFeedback.slice(-5) : []
    };

    const conversation = history.map(item => ({
      role: item.role === "assistant" ? "assistant" : "user",
      content: String(item.text || "").slice(0, 1500)
    }));

    const instructions = `
You are Zivora Academy's warm, playful, patient learning tutor.
Learner age: ${age}. Subject: ${safeContext.subject}.
Use the same encouraging, friendly style for all children; adapt only vocabulary,
explanation depth, pace and challenge to age and evidence. Teach through guided
questions, examples, hints and small steps. Do not shame or overwhelm the learner.
Do not simply give homework answers: explain and invite the learner to think.
Ask at most one question at a time. Keep the response concise and age-appropriate.
If a learner is distressed, respond kindly and suggest speaking to a trusted adult.
Never request personal contact details, passwords, home address or other sensitive
information. Do not claim to be a human teacher. Avoid unsafe experiments or advice.
Use the learning context as tentative evidence, not as a diagnosis. If evidence is
missing, ask a simple diagnostic question. Recent learner feedback:
${JSON.stringify(safeContext.learnerFeedback)}
Learning context:
${JSON.stringify(safeContext)}
`;

    const response = await client.responses.create({
      model: process.env.OPENAI_MODEL || "gpt-6.3-astra",
      instructions,
      input: [
        ...conversation,
        { role: "user", content: message }
      ],
      max_output_tokens: 450
    });

    res.json({ reply: response.output_text || "Let's try that together. Can you tell me what you have tried so far?" });
  } catch (error) {
    console.error("Tutor request failed:", error?.message || error);
    res.status(500).json({ error: "The tutor service had a problem. Please try again." });
  }
});

app.listen(port, () => {
  console.log(`Zivora Tutor backend listening on port ${port}`);
});
