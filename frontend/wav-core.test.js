import { test } from "node:test";
import assert from "node:assert/strict";
import "./wav-core.js";
const W = globalThis.ZivoraWav;

test("chunks join in order", () => {
  assert.deepEqual([...W.join([new Float32Array([0.5, 1]), new Float32Array([-1])])], [0.5, 1, -1]);
});

test("48 kHz comes down to 16 kHz by averaging each step of three", () => {
  const out = W.downsample(new Float32Array([0.3, 0.3, 0.3, -0.6, -0.6, -0.6, 0.1]), 48000);
  assert.equal(out.length, 2);
  assert.ok(Math.abs(out[0] - 0.3) < 1e-6 && Math.abs(out[1] + 0.6) < 1e-6);
  assert.equal(W.downsample(new Float32Array([0.1, 0.2]), 16000).length, 2);
});

test("the WAV file is 16 kHz, mono, 16-bit, with the samples clipped to range", () => {
  const bytes = W.encodeWav(new Float32Array([0, 1, -1, 2]));
  const v = new DataView(bytes.buffer);
  const text = (a, n) => String.fromCharCode(...bytes.slice(a, a + n));
  assert.equal(text(0, 4), "RIFF");
  assert.equal(text(8, 4), "WAVE");
  assert.equal(v.getUint16(22, true), 1);
  assert.equal(v.getUint32(24, true), 16000);
  assert.equal(v.getUint16(34, true), 16);
  assert.equal(v.getUint32(40, true), 8);
  assert.equal(bytes.length, 44 + 8);
  assert.equal(v.getInt16(46, true), 32767);
  assert.equal(v.getInt16(48, true), -32768);
  assert.equal(v.getInt16(50, true), 32767);
});
