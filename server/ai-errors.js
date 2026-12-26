// Tells apart an AI provider that has run out of paid credits from other
// failures, so a child sees a calm message instead of "send that again"
// (retrying can't help until an adult adds credits). No network code.

export const AI_RESTING_MESSAGE = "Zivora's helper is having a rest right now. Please tell a grown-up, and try again later.";
export const AI_RESTING_VOICE_MESSAGE = "Zivora's voice is having a rest right now. Please tell a grown-up. You can still type and read.";

// OpenAI answers 429 with code "insufficient_quota" when the account has no
// credits left. An ordinary rate limit is also 429 but has another code, and
// passes again by itself, so it keeps the usual "try again" message.
export function aiOutOfCredits(e) {
  if (!e || typeof e !== "object") return false;
  const code = e.code ?? e.error?.code ?? e.error?.error?.code;
  if (code === "insufficient_quota") return true;
  const status = e.status ?? e.statusCode;
  const message = String(e.message || "");
  return status === 429 && /no credits remaining|exceeded your current quota|insufficient_quota/i.test(message);
}
