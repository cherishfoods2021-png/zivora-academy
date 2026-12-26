// The one place that talks to an AI service. Everything else asks for
// "JSON that matches this schema" through generateJson, so moving from
// OpenAI to another provider means writing one more function here.
import OpenAI, { toFile } from "openai";
import { addUsage } from "./assessment-core.js";
import { realtimeSpeak, readFaithfully } from "./realtime-speech.js";
import { aiOutOfCredits } from "./ai-errors.js";

import { OLD_SPEECH_MODEL, OLD_TRANSCRIBE_MODEL, chooseSpeechModel, chooseTranscribeModel } from "./voice-models.js";
let realtimeLogged = false;
// OPENAI_BASE_URL (a stand-in in tests, or a proxy) applies to the Realtime voice too.
export const realtimeUrl = base => base.replace(/^http/, "ws").replace(/\/+$/, "") + "/realtime";

// OpenAI Responses API with structured output.
export function openAiProvider({ apiKey, model, baseURL, client, transcribeModel, speechModel, speechVoice, realtime = realtimeSpeak, log = console } = {}) {
  const openai = client ?? new OpenAI({ apiKey, ...(baseURL ? { baseURL } : {}) });
  const sttModel = chooseTranscribeModel(transcribeModel);
  const ttsModel = chooseSpeechModel(speechModel);
  const voice = speechVoice || "coral";
  async function transcribeWith(m, { audio, mime, language }) {
    const ext = (mime.split("/")[1] || "webm").split(";")[0].replace("mpeg", "mp3").replace("x-wav", "wav");
    const result = await openai.audio.transcriptions.create({
      file: await toFile(audio, "speech." + ext, { type: mime }),
      model: m,
      ...(language ? { language } : {}),
      prompt: language === "ur"
        ? "ایک بچہ اپنے ٹیوٹر سے اردو میں بات کر رہا ہے۔"
        : "A child talking to their tutor about their lesson.",
      response_format: "json"
    });
    return String(result?.text ?? "").trim();
  }
  async function speakOld({ text, instructions }) {
    const response = await openai.audio.speech.create({
      model: OLD_SPEECH_MODEL, voice, input: text, instructions, response_format: "mp3"
    });
    return Buffer.from(await response.arrayBuffer());
  }
  return {
    name: "openai",
    model,
    // Voice (docs/VOICE.md). Speech to text: the child's recording is sent
    // once to be turned into text and is not kept by Zivora.
    async transcribe({ audio, mime = "audio/webm", language }) {
      try { return await transcribeWith(sttModel, { audio, mime, language }); }
      catch (e) {
        // Until OpenAI switches it off, the older model is a fallback if the new one refuses.
        if (aiOutOfCredits(e) || sttModel === OLD_TRANSCRIBE_MODEL) throw e;
        log.warn?.(`Listening with ${sttModel} failed, using ${OLD_TRANSCRIBE_MODEL}:`, e?.message || e);
        return transcribeWith(OLD_TRANSCRIBE_MODEL, { audio, mime, language });
      }
    },
    // Text to speech for Zivora's replies. Returns WAV bytes (Realtime voice),
    // or MP3 bytes from the older speech model when that is used.
    async speak({ text, language }) {
      const instructions = "You are Zivora, a warm, friendly and playful tutor talking to a child. Speak clearly and a little slowly, with a kind, encouraging tone." +
        (language === "ur" ? " The text is in Urdu: speak natural Pakistani Urdu; read any English words in English." : " Read any Urdu words with natural Pakistani Urdu pronunciation.");
      try {
        const { audio, transcript } = await realtime({ apiKey, model: ttsModel, voice, text, instructions, ...(baseURL ? { url: realtimeUrl(baseURL) } : {}) });
        if (!realtimeLogged) { realtimeLogged = true; log.log?.(`Read-aloud is using ${ttsModel} (voice ${voice}).`); }
        if (!readFaithfully(text, transcript)) log.warn?.("Read-aloud may not match the text it was given (word check failed).");
        return audio;
      } catch (e) {
        if (aiOutOfCredits(e)) throw e;
        log.warn?.(`Read-aloud with ${ttsModel} failed, using ${OLD_SPEECH_MODEL}:`, e?.message || e);
        return speakOld({ text, instructions });
      }
    },
    // `usage`, if given, is a running total that this call's token counts are added to.
    async generateJson({ instructions, input, schemaName, schema, maxOutputTokens = 900, usage }) {
      const response = await openai.responses.create({
        model,
        instructions,
        input,
        max_output_tokens: maxOutputTokens,
        // Children's messages: ask OpenAI not to keep the response for later retrieval.
        store: false,
        text: { format: { type: "json_schema", name: schemaName, schema, strict: true } }
      });
      if (usage) addUsage(usage, response.usage);
      const text = response.output_text || "";
      try { return JSON.parse(text); }
      catch { throw new Error("The AI answer was not valid JSON."); }
    }
  };
}

// Chooses the provider from the server settings. AI_PROVIDER defaults to openai.
export function providerFromEnv(env, deps = {}) {
  if (deps.aiProvider) return deps.aiProvider;
  const which = (env.AI_PROVIDER || "openai").toLowerCase();
  if (which === "openai") {
    if (!env.OPENAI_API_KEY && !deps.openai) return null;
    return openAiProvider({
      apiKey: env.OPENAI_API_KEY,
      model: env.OPENAI_ASSESSMENT_MODEL || env.OPENAI_MODEL || "gpt-6.3-astra",
      baseURL: env.OPENAI_BASE_URL,
      client: deps.openai,
      transcribeModel: env.OPENAI_TRANSCRIBE_MODEL,
      speechModel: env.OPENAI_TTS_MODEL,
      speechVoice: env.OPENAI_TTS_VOICE
    });
  }
  return null;
}
