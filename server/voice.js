// Voice chat for learners (docs/VOICE.md): speech to text for what the child
// says, and text to speech for Zivora's replies, in English or Urdu.
// Learner logins only. Recordings pass through to the AI provider once and are
// never stored by Zivora; only the resulting text joins the session, as a typed
// message would.
import express from "express";
import rateLimit from "express-rate-limit";
import { aiOutOfCredits, AI_RESTING_VOICE_MESSAGE } from "./ai-errors.js";
import { VOICE_LIMITS, audioMime, audioType, checkAudio, cleanLanguage, cleanSpeakText, dailyBudget } from "./voice-core.js";

export function voiceRoutes({ requireUser, ai, timeZone = "Asia/Karachi", now = () => new Date() }) {
  const router = express.Router();
  const listenBudget = dailyBudget(VOICE_LIMITS.listenBytesPerDay), speakBudget = dailyBudget(VOICE_LIMITS.speakCharsPerDay);
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now());
  const limiter = () => rateLimit({
    windowMs: 60_000, limit: VOICE_LIMITS.perMinute, standardHeaders: "draft-7", legacyHeaders: false,
    keyGenerator: req => req.user?.id || "anonymous"
  });
  const listenLimit = limiter(), speakLimit = limiter();
  const ready = (_req, res, next) => {
    if (!ai || typeof ai.transcribe !== "function" || typeof ai.speak !== "function") {
      return res.status(503).json({ error: "Voice isn't switched on yet. Please type instead." });
    }
    next();
  };
  async function learner(req, res, next) {
    const { data, error } = await req.userDb.from("students").select("id").eq("profile_id", req.user.id).maybeSingle();
    if (error || !data) return res.status(403).json({ error: "Only a learner can use voice here." });
    next();
  }
  const raw = express.raw({ type: () => true, limit: VOICE_LIMITS.maxAudioBytes + 1 });

  // Body: the recording itself. ?lang=en|ur. Returns { text }.
  router.post("/transcribe", requireUser, ready, listenLimit, learner, (req, res, next) => {
    raw(req, res, err => {
      if (err) return res.status(err.status === 413 ? 413 : 400).json({ error: err.status === 413 ? "That was a long one! Please say it in a shorter piece." : "That recording couldn't be read." });
      next();
    });
  }, async (req, res) => {
    const type = audioType(req.headers["content-type"]);
    const bad = checkAudio(req.body, type);
    if (bad) return res.status(bad.status).json({ error: bad.error });
    const language = cleanLanguage(req.query.lang);
    if (!listenBudget.take(req.user.id, today(), req.body.length)) return res.status(429).json({ error: "That's lots of talking for today! Please type for now, and talk again tomorrow." });
    try {
      const text = (await ai.transcribe({ audio: req.body, mime: type, language })).replace(/\s+/g, " ").trim().slice(0, 1000);
      if (!text) return res.status(422).json({ error: "I couldn't hear any words. Please try again, a bit closer to the microphone." });
      res.json({ text, lang: language });
    } catch (e) {
      console.error("Transcribing failed:", e?.message || e);
      if (aiOutOfCredits(e)) return res.status(503).json({ error: AI_RESTING_VOICE_MESSAGE, resting: true });
      res.status(502).json({ error: "Zivora couldn't listen just now. Please try again or type it." });
    }
  });

  // Body: { text, lang }. Returns MP3 audio.
  router.post("/speak", requireUser, ready, speakLimit, learner, async (req, res) => {
    const t = cleanSpeakText(req.body?.text);
    if (t.error) return res.status(400).json({ error: t.error });
    if (!speakBudget.take(req.user.id, today(), t.text.length)) return res.status(429).json({ error: "Zivora has read aloud a lot today. You can read the messages, and listening is back tomorrow." });
    try {
      const audio = await ai.speak({ text: t.text, language: cleanLanguage(req.body?.lang) });
      res.set({ "Content-Type": audioMime(audio), "Cache-Control": "no-store" }).send(audio);
    } catch (e) {
      console.error("Speaking failed:", e?.message || e);
      if (aiOutOfCredits(e)) return res.status(503).json({ error: AI_RESTING_VOICE_MESSAGE, resting: true });
      res.status(502).json({ error: "Zivora couldn't read that aloud just now." });
    }
  });

  return router;
}
