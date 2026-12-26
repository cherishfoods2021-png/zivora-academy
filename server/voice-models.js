// Which OpenAI voice models Zivora uses. No network code.
// OpenAI's current voice models (docs/VOICE.md). The older ones are switched
// off by OpenAI: gpt-4o-mini-tts on 6 Jan 2027, gpt-4o-mini-transcribe on
// 26 Feb 2027. Until then they are kept only as a fallback.
export const SPEECH_MODEL = "gpt-realtime-2.1-mini";
export const OLD_SPEECH_MODEL = "gpt-4o-mini-tts";
export const TRANSCRIBE_MODEL = "gpt-transcribe";
export const OLD_TRANSCRIBE_MODEL = "gpt-4o-mini-transcribe";
const RETIRING_SPEECH = new Set(["gpt-4o-mini-tts", "gpt-4o-mini-tts-2025-03-20", "gpt-4o-mini-tts-2025-12-15", "tts-1", "tts-1-hd"]);
const RETIRING_TRANSCRIBE = new Set(["gpt-4o-mini-transcribe", "gpt-4o-mini-transcribe-2025-12-15"]);
// A Railway setting that still names a retiring model is ignored, so the
// switch-off date can't silence Zivora.
export const chooseSpeechModel = m => (!m || RETIRING_SPEECH.has(m) ? SPEECH_MODEL : m);
export const chooseTranscribeModel = m => (!m || RETIRING_TRANSCRIBE.has(m) ? TRANSCRIBE_MODEL : m);
