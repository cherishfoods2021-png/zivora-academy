import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { audioMime, audioType, checkAudio, cleanLanguage, cleanSpeakText, messageMode, modeTag, VOICE_LIMITS, VOICE_RULES, CHECKIN_VOICE_RULES } from "./voice-core.js";
import { voiceRoutes } from "./voice.js";
import { turnInput, tutorInstructions, evidenceFrom, forChild } from "./tutor-core.js";
import { turnInput as checkInTurnInput, assessorInstructions } from "./assessment-core.js";
import { openAiProvider } from "./ai-provider.js";

test("languages, audio types and sizes", () => {
  assert.equal(cleanLanguage("ur"), "ur");
  assert.equal(cleanLanguage("fr"), "en");
  assert.equal(cleanLanguage(undefined), "en");
  assert.equal(audioType("audio/webm;codecs=opus"), "audio/webm");
  assert.equal(audioType("text/html"), null);
  assert.equal(checkAudio(Buffer.alloc(5000), null).status, 415);
  assert.equal(checkAudio(Buffer.alloc(10), "audio/webm").status, 400);
  assert.equal(checkAudio(Buffer.alloc(VOICE_LIMITS.maxAudioBytes + 1), "audio/webm").status, 413);
  assert.equal(checkAudio(Buffer.alloc(5000), "audio/webm"), null);
  assert.equal(cleanSpeakText("  ").error, "Nothing to read.");
  assert.equal(cleanSpeakText("x".repeat(5000)).text.length, VOICE_LIMITS.maxSpeakChars);
});

test("spoken and Urdu messages are labelled for the AI", () => {
  assert.deepEqual(messageMode({ via: "voice", lang: "ur" }), { via: "voice", lang: "ur" });
  assert.deepEqual(messageMode({ via: "shout", lang: "de" }), { via: "typed", lang: "en" });
  assert.equal(modeTag({ via: "voice", lang: "ur" }), "[spoken, Urdu] ");
  assert.equal(modeTag({ via: "voice", lang: "en" }), "[spoken] ");
  assert.equal(modeTag({}), "");
  const input = turnInput([
    { role: "assistant", text: "Half of 8?" },
    { role: "user", text: "چار", via: "voice", lang: "ur" },
    { role: "user", text: "4" }
  ]);
  assert.equal(input[0].content, "Half of 8?");
  assert.equal(input[1].content, "[spoken, Urdu] چار");
  assert.equal(input[2].content, "4");
});

test("the tutor and check-in guide get the voice and Urdu rules", () => {
  const ctx = { subject: "Mathematics", learner: { first_name: "Sami", age: 8 } };
  assert.ok(tutorInstructions(ctx).includes(VOICE_RULES.trim()));
  assert.match(VOICE_RULES, /never judge\s+spelling/);
  const a = assessorInstructions("maths", 8);
  assert.ok(a.includes(CHECKIN_VOICE_RULES.trim()));
  assert.match(a, /Never mark down\s+spelling/);
});

test("check-in turns say when an answer was spoken or in Urdu", () => {
  const items = [{ level: "B", question: "What is 8 + 7?", answers: ["پندرہ"], spoken: true, lang: "ur" }];
  const t = JSON.parse(checkInTurnInput({ items, level: "B", transcript: [] })[0].content);
  assert.equal(t.current_question.answered_aloud, true);
  assert.equal(t.current_question.child_chose_urdu, true);
  const typed = JSON.parse(checkInTurnInput({ items: [{ level: "B", question: "Q", answers: ["15"] }], level: "B", transcript: [] })[0].content);
  assert.equal(typed.current_question.answered_aloud, undefined);
});

test("evidence and the child's view mark spoken messages", () => {
  const turn = { evidence: { recorded: true, objective: "Halves", objective_id: "", task: "Half of 8", response: "four", result: "correct", support: "independent", note: "" } };
  assert.equal(evidenceFrom(turn, "t", null, { via: "voice", lang: "ur" }).spoken, true);
  assert.equal(evidenceFrom(turn, "t", null, { via: "voice", lang: "ur" }).lang, "ur");
  assert.equal(evidenceFrom(turn, "t", null, { via: "typed", lang: "en" }).spoken, undefined);
  const v = forChild({ id: "1", subject: "Mathematics", status: "open", transcript: [{ role: "user", text: "four", via: "voice" }] });
  assert.equal(v.messages[0].spoken, true);
});

test("the OpenAI provider sends recordings to the new listening model and reads aloud with the Realtime voice", async () => {
  const seen = {};
  const client = { audio: {
    transcriptions: { create: async args => { seen.t = args; return { text: "  چار  " }; } },
    speech: { create: async args => { seen.s = args; return { arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer }; } }
  } };
  const realtime = async args => { seen.r = args; return { audio: Buffer.from("RIFF....WAVEdata"), transcript: args.text }; };
  const quiet = { log() {}, warn() {} };
  const p = openAiProvider({ model: "m", client, realtime, log: quiet });
  assert.equal(await p.transcribe({ audio: Buffer.alloc(2000), mime: "audio/webm", language: "ur" }), "چار");
  assert.equal(seen.t.model, "gpt-transcribe");
  assert.equal(seen.t.language, "ur");
  assert.equal(seen.t.file.name, "speech.webm");
  const audio = await p.speak({ text: "شاباش!", language: "ur" });
  assert.equal(audio.toString("latin1", 0, 4), "RIFF");
  assert.equal(seen.r.model, "gpt-realtime-2.1-mini");
  assert.equal(seen.r.voice, "coral");
  assert.match(seen.r.instructions, /Urdu/);
  assert.equal(seen.s, undefined);
  // A Railway setting that still names a retiring model is ignored.
  const old = openAiProvider({ model: "m", client, realtime, log: quiet, speechModel: "gpt-4o-mini-tts", transcribeModel: "gpt-4o-mini-transcribe" });
  await old.speak({ text: "Well done!", language: "en" });
  assert.equal(seen.r.model, "gpt-realtime-2.1-mini");
  await old.transcribe({ audio: Buffer.alloc(2000), mime: "audio/webm", language: "en" });
  assert.equal(seen.t.model, "gpt-transcribe");
});

test("until OpenAI switches them off, the older voice models are a fallback, but not when credits run out", async () => {
  const seen = { t: [] };
  const quiet = { log() {}, warn() {} };
  const client = { audio: {
    transcriptions: { create: async args => { seen.t.push(args.model); if (args.model === "gpt-transcribe") throw Object.assign(new Error("400 bad model"), { status: 400 }); return { text: "four" }; } },
    speech: { create: async args => { seen.s = args; return { arrayBuffer: async () => new Uint8Array([7]).buffer }; } }
  } };
  const p = openAiProvider({ model: "m", client, log: quiet, realtime: async () => { throw new Error("The Realtime connection closed early (1006)."); } });
  assert.equal(await p.transcribe({ audio: Buffer.alloc(2000), mime: "audio/webm" }), "four");
  assert.deepEqual(seen.t, ["gpt-transcribe", "gpt-4o-mini-transcribe"]);
  assert.deepEqual([...(await p.speak({ text: "Well done!" }))], [7]);
  assert.equal(seen.s.model, "gpt-4o-mini-tts");
  assert.equal(seen.s.voice, "coral");
  const broke = openAiProvider({ model: "m", client, log: quiet, realtime: async () => { throw Object.assign(new Error("You have no credits remaining."), { code: "insufficient_quota", status: 429 }); } });
  seen.s = undefined;
  await assert.rejects(broke.speak({ text: "Well done!" }), /no credits/);
  assert.equal(seen.s, undefined);
});

test("speak answers are sent with the right audio type", () => {
  assert.equal(audioMime(Buffer.from("RIFF\0\0\0\0WAVEfmt ")), "audio/wav");
  assert.equal(audioMime(Buffer.from("ID3fake")), "audio/mpeg");
  assert.equal(audioMime(null), "audio/mpeg");
});

// The routes, with a stand-in sign-in and AI.
async function serve({ isLearner = true, ai } = {}) {
  const calls = [];
  ai ??= {
    transcribe: async a => { calls.push(["t", a.language, a.mime, a.audio.length]); return "half of eight is four"; },
    speak: async a => { calls.push(["s", a.language, a.text]); return Buffer.from("ID3fake"); }
  };
  const requireUser = (req, res, next) => {
    if (req.headers.authorization !== "Bearer ok") return res.status(401).json({ error: "Please sign in." });
    req.user = { id: "u1" };
    req.userDb = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: isLearner ? { id: "s1" } : null, error: null }) }) }) }) };
    next();
  };
  const app = express();
  app.use(express.json({ limit: "64kb" }));
  app.use("/api/voice", voiceRoutes({ requireUser, ai }));
  const server = await new Promise(r => { const s = app.listen(0, () => r(s)); });
  const url = `http://127.0.0.1:${server.address().port}/api/voice`;
  return { url, calls, close: () => server.close() };
}
const auth = { Authorization: "Bearer ok" };

test("voice routes: learners only, and recordings become text", async () => {
  const s = await serve();
  try {
    let r = await fetch(s.url + "/transcribe", { method: "POST", body: Buffer.alloc(3000), headers: { "Content-Type": "audio/webm" } });
    assert.equal(r.status, 401);
    r = await fetch(s.url + "/transcribe?lang=ur", { method: "POST", body: Buffer.alloc(3000), headers: { ...auth, "Content-Type": "audio/webm;codecs=opus" } });
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { text: "half of eight is four", lang: "ur" });
    assert.deepEqual(s.calls[0], ["t", "ur", "audio/webm", 3000]);
    r = await fetch(s.url + "/transcribe", { method: "POST", body: "<html>", headers: { ...auth, "Content-Type": "text/html" } });
    assert.equal(r.status, 415);
    r = await fetch(s.url + "/transcribe", { method: "POST", body: Buffer.alloc(VOICE_LIMITS.maxAudioBytes + 10), headers: { ...auth, "Content-Type": "audio/webm" } });
    assert.equal(r.status, 413);
    r = await fetch(s.url + "/speak", { method: "POST", body: JSON.stringify({ text: "Well done!", lang: "en" }), headers: { ...auth, "Content-Type": "application/json" } });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("content-type"), "audio/mpeg");
    assert.equal(Buffer.from(await r.arrayBuffer()).toString(), "ID3fake");
    r = await fetch(s.url + "/speak", { method: "POST", body: JSON.stringify({ text: "" }), headers: { ...auth, "Content-Type": "application/json" } });
    assert.equal(r.status, 400);
  } finally { s.close(); }
  const parent = await serve({ isLearner: false });
  try {
    const r = await fetch(parent.url + "/speak", { method: "POST", body: JSON.stringify({ text: "hi" }), headers: { ...auth, "Content-Type": "application/json" } });
    assert.equal(r.status, 403);
    assert.equal(parent.calls.length, 0);
  } finally { parent.close(); }
  const off = await serve({ ai: { generateJson: async () => ({}) } });
  try {
    const r = await fetch(off.url + "/speak", { method: "POST", body: JSON.stringify({ text: "hi" }), headers: { ...auth, "Content-Type": "application/json" } });
    assert.equal(r.status, 503);
  } finally { off.close(); }
});

import { dailyBudget } from "./voice-core.js";
test("voice has a daily cap per learner, and a new day starts afresh", () => {
  const b = dailyBudget(100);
  assert.equal(b.take("kid", "2027-01-06", 60), true);
  assert.equal(b.take("kid", "2027-01-06", 50), false);
  assert.equal(b.left("kid", "2027-01-06"), 40);
  assert.equal(b.take("other", "2027-01-06", 100), true);
  assert.equal(b.take("kid", "2027-01-07", 100), true);
});
