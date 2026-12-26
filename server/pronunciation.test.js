import { test } from "node:test";
import assert from "node:assert/strict";
import { azureUrl, azurePronunciation, pronunciationFromEnv } from "./pronunciation.js";

test("the Azure address comes from the region or the resource's own endpoint", () => {
  assert.equal(azureUrl({ region: "centralindia" }), "https://centralindia.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1");
  assert.equal(azureUrl({ endpoint: "https://my-speech.cognitiveservices.azure.com/" }), "https://my-speech.cognitiveservices.azure.com/stt/speech/recognition/conversation/cognitiveservices/v1");
  assert.equal(azureUrl({ endpoint: "http://127.0.0.1:3998" }), "http://127.0.0.1:3998/speech/recognition/conversation/cognitiveservices/v1");
  assert.equal(azureUrl({ region: "bad region/x" }), null);
});

test("without a key (or a region) pronunciation checks are off", () => {
  assert.equal(pronunciationFromEnv({}), null);
  assert.equal(pronunciationFromEnv({ AZURE_SPEECH_KEY: "k" }), null);
  assert.ok(pronunciationFromEnv({ AZURE_SPEECH_KEY: "k", AZURE_SPEECH_REGION: "eastus" }));
});

test("a check sends the WAV with the key and the sentence in the Pronunciation-Assessment header", async () => {
  const seen = [];
  const fetchImpl = async (url, opts) => { seen.push({ url, opts }); return { ok: true, status: 200, json: async () => ({ RecognitionStatus: "Success" }) }; };
  const p = azurePronunciation({ key: "secret-key", region: "eastus", fetchImpl });
  const wav = Buffer.from("RIFF....WAVE");
  const out = await p.assess({ wav, referenceText: "Good morning." });
  assert.equal(out.RecognitionStatus, "Success");
  assert.match(seen[0].url, /\?language=en-US&format=detailed$/);
  assert.equal(seen[0].opts.headers["Ocp-Apim-Subscription-Key"], "secret-key");
  assert.equal(seen[0].opts.headers["Content-Type"], "audio/wav; codecs=audio/pcm; samplerate=16000");
  const params = JSON.parse(Buffer.from(seen[0].opts.headers["Pronunciation-Assessment"], "base64").toString("utf8"));
  assert.deepEqual(params, { ReferenceText: "Good morning.", GradingSystem: "HundredMark", Granularity: "Phoneme", Dimension: "Comprehensive", EnableMiscue: "True" });
  assert.equal(seen[0].opts.body, wav);
});

test("an Azure error is reported, without the key", async () => {
  const p = azurePronunciation({ key: "secret-key", region: "eastus", fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({}) }) });
  await assert.rejects(p.assess({ wav: Buffer.alloc(10), referenceText: "Hi there" }), e => e.status === 401 && !String(e.message).includes("secret-key"));
});
