// Voice chat rules (docs/VOICE.md). Children can talk to Zivora in English or
// Urdu and hear its replies. The server turns speech into text and text into
// speech; recordings are never stored.

export const VOICE_LANGUAGES = { en: "English", ur: "Urdu" };

export const VOICE_LIMITS = {
  maxAudioBytes: 1_500_000,   // about 90 seconds of browser speech (webm/opus)
  minAudioBytes: 1_000,       // shorter than this is a click, not speech
  maxSpeakChars: 1200,        // one Zivora reply (replies are kept short)
  perMinute: 20,              // per learner, for listening and speaking each
  // Daily caps per learner, so voice can't run up a big bill (owner: a daily
  // cap on voice, 23 Dec 2026). About 20 minutes of listening (recordings are
  // about 16 KB a second) and about 9 minutes of Zivora speaking a day (owner's
  // "Shorter cap", 26 Dec 2026: the Realtime voice costs about 1.7 times the
  // old one, so the cap went down from 15 minutes to keep the most a day the same).
  listenBytesPerDay: 20_000_000,
  speakCharsPerDay: 9_000
};

// Counts each learner's use per day, in the server's memory (a restart starts
// the day's count again, which only ever happens on a deploy).
export function dailyBudget(limit) {
  const used = new Map();
  return {
    take(key, day, amount) {
      const k = key + "|" + day;
      const now = used.get(k) || 0;
      if (now + amount > limit) return false;
      used.set(k, now + amount);
      if (used.size > 5000) for (const old of used.keys()) if (!old.endsWith("|" + day)) used.delete(old);
      return true;
    },
    left(key, day) { return Math.max(0, limit - (used.get(key + "|" + day) || 0)); }
  };
}

const AUDIO_TYPES = ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav", "audio/x-wav", "audio/aac", "audio/m4a", "audio/x-m4a"];

// "en" unless the child chose Urdu.
export function cleanLanguage(value) {
  return value === "ur" ? "ur" : "en";
}

// The audio type without codec details, if it is one we accept.
export function audioType(header) {
  const t = String(header || "").split(";")[0].trim().toLowerCase();
  return AUDIO_TYPES.includes(t) ? t : null;
}

export function checkAudio(buffer, type) {
  if (!type) return { status: 415, error: "That recording type isn't supported. Please type instead." };
  if (!Buffer.isBuffer(buffer) || buffer.length < VOICE_LIMITS.minAudioBytes) return { status: 400, error: "I didn't hear anything. Hold the button a little longer and try again." };
  if (buffer.length > VOICE_LIMITS.maxAudioBytes) return { status: 413, error: "That was a long one! Please say it in a shorter piece." };
  return null;
}

// The audio type of what speak() returned: WAV from the Realtime voice, MP3 otherwise.
export function audioMime(buf) {
  return Buffer.isBuffer(buf) && buf.length >= 12 && buf.toString("latin1", 0, 4) === "RIFF" && buf.toString("latin1", 8, 12) === "WAVE"
    ? "audio/wav" : "audio/mpeg";
}

// Text to read aloud: plain, trimmed and capped.
export function cleanSpeakText(value) {
  const t = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  if (!t) return { error: "Nothing to read." };
  return { text: t.slice(0, VOICE_LIMITS.maxSpeakChars) };
}

// How a child's message arrived, taken from the request body: typed or
// spoken, and the language the child chose. Anything else means typed English.
export function messageMode(body) {
  return { via: body?.via === "voice" ? "voice" : "typed", lang: cleanLanguage(body?.lang) };
}

// The note put in front of a child's message for the AI, so it knows the
// message was spoken (speech recognition, not the child's spelling) and which
// language the child chose. Empty for typed English.
export function modeTag({ via, lang } = {}) {
  const parts = [];
  if (via === "voice") parts.push("spoken");
  if (lang === "ur") parts.push("Urdu");
  return parts.length ? `[${parts.join(", ")}] ` : "";
}

// Added to the tutor's and the check-in guide's instructions.
export const VOICE_RULES = `
Voice and language (English and Urdu):
- Children can talk to you instead of typing, in English or Urdu, and your
  replies are read aloud. A message starting with [spoken] was said aloud and
  turned into text by speech recognition. [Urdu] means the child chose Urdu.
- Spoken answers show understanding and spoken language just as well as typed
  ones. Odd spelling, missing punctuation or a misheard word in a spoken
  message come from the speech recognition, not the child: never judge
  spelling, punctuation or handwriting from a spoken message. If a task tests
  spelling or writing, ask the child to type that answer instead.
- If a spoken message is unclear, kindly ask the child to say it again rather
  than guessing what they meant.
- If the child chose Urdu or speaks Urdu, reply in simple, natural Pakistani
  Urdu in Urdu script. Keep maths symbols and numbers as digits. In English
  lessons, keep the English words, sentences and examples being learned in
  English and explain around them in Urdu. In Urdu lessons, use Urdu.
- Write replies that sound natural read aloud: short sentences, no lists,
  tables or emoji strings, and say symbols in words when that is clearer.
- When the child speaks English, you may gently model a better way to say
  something ("You could also say...") to help their spoken English, without
  correcting every small slip.`;

// Added to the check-in guide's instructions (no teaching beyond explain-then-recheck).
export const CHECKIN_VOICE_RULES = `
Spoken answers and Urdu:
- The child may say answers aloud instead of typing, in English or Urdu, and
  your words are read aloud to them. current_question.answered_aloud means the
  answer was spoken and turned into text by speech recognition;
  child_chose_urdu means they chose Urdu.
- Mark a spoken answer on what it shows about understanding. Never mark down
  spelling, punctuation or a misheard word in a spoken answer: those come from
  the speech recognition. If the question tests spelling or writing, ask the
  child (with a probe) to type that answer instead of marking the spoken one.
- If a spoken answer is unclear, use your probe to ask them to say it again.
- If the child chose Urdu or answers in Urdu, talk to them in simple Pakistani
  Urdu in Urdu script, with numbers as digits. In English reading checks, keep
  the English text and the English question being tested in English. Answers
  in Urdu are fine for understanding questions; mark the idea, not the language,
  unless the question tests English.
- Write so it sounds natural read aloud: short sentences, say symbols in words
  when that is clearer.`;
