// The one place that talks to an AI service. Everything else asks for
// "JSON that matches this schema" through generateJson, so moving from
// OpenAI to another provider means writing one more function here.
import OpenAI, { toFile } from "openai";
import { addUsage } from "./assessment-core.js";

// OpenAI Responses API with structured output.
export function openAiProvider({ apiKey, model, baseURL, client, transcribeModel, speechModel, speechVoice } = {}) {
  const openai = client ?? new OpenAI({ apiKey, ...(baseURL ? { baseURL } : {}) });
  return {
    name: "openai",
    model,
    // Voice (docs/VOICE.md). Speech to text: the child's recording is sent
    // once to be turned into text and is not kept by Zivora.
    async transcribe({ audio, mime = "audio/webm", language }) {
      const ext = (mime.split("/")[1] || "webm").split(";")[0].replace("mpeg", "mp3").replace("x-wav", "wav");
      const result = await openai.audio.transcriptions.create({
        file: await toFile(audio, "speech." + ext, { type: mime }),
        model: transcribeModel || "gpt-4o-mini-transcribe",
        ...(language ? { language } : {}),
        prompt: language === "ur"
          ? "ایک بچہ اپنے ٹیوٹر سے اردو میں بات کر رہا ہے۔"
          : "A child talking to their tutor about their lesson.",
        response_format: "json"
      });
      return String(result?.text ?? "").trim();
    },
    // Text to speech for Zivora's replies. Returns MP3 bytes.
    async speak({ text, language }) {
      const response = await openai.audio.speech.create({
        model: speechModel || "gpt-4o-mini-tts",
        voice: speechVoice || "coral",
        input: text,
        instructions: "You are Zivora, a warm, friendly and playful tutor talking to a child. Speak clearly and a little slowly, with a kind, encouraging tone." +
          (language === "ur" ? " The text is in Urdu: speak natural Pakistani Urdu; read any English words in English." : " Read any Urdu words with natural Pakistani Urdu pronunciation."),
        response_format: "mp3"
      });
      return Buffer.from(await response.arrayBuffer());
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
