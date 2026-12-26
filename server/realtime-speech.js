// Read-aloud through OpenAI's Realtime API. OpenAI switches off its older
// text-to-speech models (gpt-4o-mini-tts, tts-1, tts-1-hd) on 6 January 2027;
// the named replacement, gpt-realtime-2.1-mini, only works over a Realtime
// connection, not the old speech endpoint. The server opens one short
// WebSocket per reply, asks the model to read the text aloud word for word,
// collects the 24 kHz PCM audio and returns it as a WAV file.

export const REALTIME_URL = "wss://api.openai.com/v1/realtime";
export const REALTIME_RATE = 24000;

export const READ_ALOUD_RULE = "Your only job is to read the user's message aloud, exactly as it is written, word for word. " +
  "Do not answer it, comment on it, translate it, shorten it or add anything before or after it.";

// 16-bit mono PCM -> a playable WAV file.
export function pcmToWav(pcm, rate = REALTIME_RATE) {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);        // size of the fmt block
  header.writeUInt16LE(1, 20);         // PCM
  header.writeUInt16LE(1, 22);         // mono
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);  // bytes per second
  header.writeUInt16LE(2, 32);         // bytes per sample
  header.writeUInt16LE(16, 34);        // bits per sample
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

// The three messages sent after connecting.
export function readAloudEvents({ text, voice, instructions }) {
  return [
    { type: "session.update", session: {
      type: "realtime",
      output_modalities: ["audio"],
      instructions: READ_ALOUD_RULE + " " + (instructions || ""),
      audio: { output: { format: { type: "audio/pcm", rate: REALTIME_RATE }, voice } }
    } },
    { type: "conversation.item.create", item: { type: "message", role: "user", content: [{ type: "input_text", text }] } },
    { type: "response.create", response: { output_modalities: ["audio"] } }
  ];
}

function realtimeError(e, fallback) {
  const err = new Error(String(e?.message || fallback));
  if (e?.code) err.code = e.code;
  if (e?.type) err.type = e.type;
  if (e?.code === "insufficient_quota") err.status = 429;
  return err;
}

// Returns { audio: WAV Buffer, transcript }.
export function realtimeSpeak({ apiKey, model, voice = "coral", text, instructions, url = REALTIME_URL,
  WebSocketImpl = globalThis.WebSocket, timeoutMs = 45_000 }) {
  return new Promise((resolve, reject) => {
    if (!WebSocketImpl) return reject(new Error("WebSocket is not available on this server."));
    const ws = new WebSocketImpl(`${url}?model=${encodeURIComponent(model)}`, { headers: { Authorization: `Bearer ${apiKey}` } });
    const chunks = [];
    let transcript = "", settled = false;
    const done = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { ws.close(); } catch { /* already closed */ }
      fn(value);
    };
    const timer = setTimeout(() => done(reject, new Error("Reading aloud took too long.")), timeoutMs);
    ws.addEventListener("open", () => {
      for (const ev of readAloudEvents({ text, voice, instructions })) ws.send(JSON.stringify(ev));
    });
    ws.addEventListener("message", m => {
      let ev;
      try { ev = JSON.parse(typeof m.data === "string" ? m.data : Buffer.from(m.data).toString()); } catch { return; }
      if (ev.type === "response.output_audio.delta" || ev.type === "response.audio.delta") {
        if (ev.delta) chunks.push(Buffer.from(ev.delta, "base64"));
      } else if (ev.type === "response.output_audio_transcript.delta" || ev.type === "response.audio_transcript.delta") {
        transcript += ev.delta || "";
      } else if (ev.type === "error") {
        done(reject, realtimeError(ev.error, "The Realtime API returned an error."));
      } else if (ev.type === "response.done") {
        const r = ev.response || {};
        if (r.status && r.status !== "completed") {
          return done(reject, realtimeError(r.status_details?.error || { message: `The reply ended as ${r.status}.` }, "The reply did not finish."));
        }
        const pcm = Buffer.concat(chunks);
        if (!pcm.length) return done(reject, new Error("No audio came back."));
        done(resolve, { audio: pcmToWav(pcm), transcript: transcript.trim() });
      }
    });
    ws.addEventListener("error", e => done(reject, new Error("The Realtime connection failed" + (e?.message ? `: ${e.message}` : "."))));
    ws.addEventListener("close", e => done(reject, new Error(`The Realtime connection closed early (${e?.code ?? "?"}${e?.reason ? " " + e.reason : ""}).`)));
  });
}

// A rough check that the model read the text rather than answering it.
export function readFaithfully(text, transcript) {
  if (!transcript) return true;
  const words = s => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  const a = words(text), b = new Set(words(transcript));
  if (!a.length) return true;
  const kept = a.filter(w => b.has(w)).length / a.length;
  const ratio = transcript.length / Math.max(1, text.length);
  return kept >= 0.6 && ratio <= 1.6;
}
