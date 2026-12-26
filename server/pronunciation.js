// Pronunciation checks through Microsoft Azure AI Speech (docs/SPOKEN_ENGLISH.md).
// The child's short "say it like me" recording (16 kHz mono WAV) is sent once
// to Azure's speech to text REST API with a Pronunciation-Assessment header
// naming the sentence; Azure scores each word and sound. Zivora never stores
// the recording, only the scores and the words heard.
//
// Railway variables (set by the owner, never in the repo or a chat):
//   AZURE_SPEECH_KEY     the Speech resource's key
//   AZURE_SPEECH_REGION  its region, for example eastus or centralindia
//   AZURE_SPEECH_ENDPOINT (optional) the resource's own endpoint instead,
//                        for example https://my-speech.cognitiveservices.azure.com
// Without a key, pronunciation checks are off and the lesson still works.

const PATH = "/speech/recognition/conversation/cognitiveservices/v1";

export function azureUrl({ region, endpoint }) {
  if (endpoint) {
    const base = String(endpoint).replace(/\/+$/, "");
    return (/\.cognitiveservices\.azure\.com$/i.test(new URL(base).host) ? base + "/stt" : base) + PATH;
  }
  if (!/^[a-z0-9-]{3,40}$/i.test(String(region || ""))) return null;
  return `https://${String(region).toLowerCase()}.stt.speech.microsoft.com${PATH}`;
}

export class PronunciationError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

export function azurePronunciation({ key, region, endpoint, fetchImpl = fetch, timeoutMs = 15_000 } = {}) {
  const url = key ? azureUrl({ region, endpoint }) : null;
  if (!url) return null;
  return {
    name: "azure",
    async assess({ wav, referenceText, language = "en-US" }) {
      const params = Buffer.from(JSON.stringify({
        ReferenceText: referenceText, GradingSystem: "HundredMark", Granularity: "Phoneme", Dimension: "Comprehensive", EnableMiscue: "True"
      }), "utf8").toString("base64");
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const r = await fetchImpl(`${url}?language=${encodeURIComponent(language)}&format=detailed`, {
          method: "POST",
          headers: {
            "Ocp-Apim-Subscription-Key": key,
            "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000",
            "Accept": "application/json",
            "Pronunciation-Assessment": params
          },
          body: wav,
          signal: ctrl.signal
        });
        if (!r.ok) throw new PronunciationError(`Azure pronunciation check failed (${r.status})`, r.status);
        return await r.json();
      } finally { clearTimeout(timer); }
    }
  };
}

export function pronunciationFromEnv(env = process.env, fetchImpl = fetch) {
  return azurePronunciation({ key: env.AZURE_SPEECH_KEY, region: env.AZURE_SPEECH_REGION, endpoint: env.AZURE_SPEECH_ENDPOINT, fetchImpl });
}
