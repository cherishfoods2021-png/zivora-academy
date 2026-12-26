import { test } from "node:test";
import assert from "node:assert/strict";
import { pcmToWav, readAloudEvents, realtimeSpeak, readFaithfully, REALTIME_RATE } from "./realtime-speech.js";
import { chooseSpeechModel, chooseTranscribeModel } from "./voice-models.js";

// A stand-in WebSocket that plays back a scripted server.
function fakeSocket(script) {
  return class {
    constructor(url, opts) {
      this.url = url; this.opts = opts; this.sent = []; this.handlers = {};
      fakeSocket.last = this;
      setTimeout(() => this.emit("open", {}), 0);
    }
    addEventListener(type, fn) { (this.handlers[type] ||= []).push(fn); }
    emit(type, ev) { for (const fn of this.handlers[type] || []) fn(ev); }
    send(data) {
      this.sent.push(JSON.parse(data));
      if (this.sent.length === 3) for (const ev of script) setTimeout(() => this.emit("message", { data: JSON.stringify(ev) }), 0);
    }
    close() { this.closed = true; }
  };
}

test("a WAV header wraps 24 kHz mono 16-bit audio", () => {
  const wav = pcmToWav(Buffer.alloc(480));
  assert.equal(wav.length, 44 + 480);
  assert.equal(wav.toString("latin1", 0, 4), "RIFF");
  assert.equal(wav.toString("latin1", 8, 12), "WAVE");
  assert.equal(wav.readUInt32LE(24), REALTIME_RATE);
  assert.equal(wav.readUInt16LE(22), 1);
  assert.equal(wav.readUInt16LE(34), 16);
  assert.equal(wav.readUInt32LE(40), 480);
});

test("the session asks for audio only, in Zivora's voice, read word for word", () => {
  const [session, item, response] = readAloudEvents({ text: "Well done!", voice: "coral", instructions: "Be kind." });
  assert.equal(session.type, "session.update");
  assert.equal(session.session.type, "realtime");
  assert.deepEqual(session.session.output_modalities, ["audio"]);
  assert.equal(session.session.audio.output.voice, "coral");
  assert.deepEqual(session.session.audio.output.format, { type: "audio/pcm", rate: 24000 });
  assert.match(session.session.instructions, /word for word/);
  assert.match(session.session.instructions, /Be kind\./);
  assert.deepEqual(item.item.content, [{ type: "input_text", text: "Well done!" }]);
  assert.equal(response.type, "response.create");
});

test("realtimeSpeak collects the audio and returns a WAV file", async () => {
  const pcm = Buffer.alloc(4800, 3);
  const Ws = fakeSocket([
    { type: "session.updated" },
    { type: "response.output_audio.delta", delta: pcm.subarray(0, 2400).toString("base64") },
    { type: "response.output_audio_transcript.delta", delta: "Well " },
    { type: "response.output_audio.delta", delta: pcm.subarray(2400).toString("base64") },
    { type: "response.output_audio_transcript.delta", delta: "done!" },
    { type: "response.done", response: { status: "completed" } }
  ]);
  const r = await realtimeSpeak({ apiKey: "sk-test", model: "gpt-realtime-2.1-mini", text: "Well done!", WebSocketImpl: Ws });
  assert.equal(r.audio.length, 44 + 4800);
  assert.equal(r.transcript, "Well done!");
  assert.equal(fakeSocket.last.url, "wss://api.openai.com/v1/realtime?model=gpt-realtime-2.1-mini");
  assert.equal(fakeSocket.last.opts.headers.Authorization, "Bearer sk-test");
  assert.equal(fakeSocket.last.closed, true);
});

test("realtimeSpeak passes on OpenAI's errors, so running out of credits is recognised", async () => {
  const Ws = fakeSocket([{ type: "error", error: { type: "insufficient_quota", code: "insufficient_quota", message: "You have no credits remaining." } }]);
  await assert.rejects(realtimeSpeak({ apiKey: "k", model: "m", text: "Hi", WebSocketImpl: Ws }), e => e.code === "insufficient_quota" && e.status === 429);
  const failed = fakeSocket([{ type: "response.done", response: { status: "failed", status_details: { error: { message: "boom", code: "server_error" } } } }]);
  await assert.rejects(realtimeSpeak({ apiKey: "k", model: "m", text: "Hi", WebSocketImpl: failed }), /boom/);
  const silent = fakeSocket([{ type: "response.done", response: { status: "completed" } }]);
  await assert.rejects(realtimeSpeak({ apiKey: "k", model: "m", text: "Hi", WebSocketImpl: silent }), /No audio/);
  const hang = fakeSocket([]);
  await assert.rejects(realtimeSpeak({ apiKey: "k", model: "m", text: "Hi", WebSocketImpl: hang, timeoutMs: 20 }), /too long/);
});

test("a rough word check notices when the model answered instead of reading", () => {
  assert.equal(readFaithfully("Great job! What is half of 8?", "Great job! What is half of eight?"), true);
  assert.equal(readFaithfully("What is half of 8?", "Sure! Half of 8 is 4, because 4 plus 4 makes 8, so the answer is four."), false);
  assert.equal(readFaithfully("Well done!", ""), true);
});

test("retiring voice models in the settings are replaced by the current ones", () => {
  for (const m of [undefined, "", "gpt-4o-mini-tts", "tts-1", "tts-1-hd"]) assert.equal(chooseSpeechModel(m), "gpt-realtime-2.1-mini");
  assert.equal(chooseSpeechModel("gpt-realtime-2.1"), "gpt-realtime-2.1");
  for (const m of [undefined, "gpt-4o-mini-transcribe"]) assert.equal(chooseTranscribeModel(m), "gpt-transcribe");
  assert.equal(chooseTranscribeModel("gpt-live-transcribe"), "gpt-live-transcribe");
});
