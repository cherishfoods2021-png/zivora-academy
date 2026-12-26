import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import "./avatar-core.js";
import { stageClass } from "./avatar3d-core.js";

// A stand-in browser: no real drawing, but the same order of events.
let frames = [];
globalThis.window = globalThis;
globalThis.devicePixelRatio = 1;
globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {} };
globalThis.ResizeObserver = class { observe() {} disconnect() {} };
globalThis.IntersectionObserver = class { constructor(cb) { this.cb = cb; } observe() { this.cb([{ isIntersecting: true }]); } disconnect() {} };
globalThis.requestAnimationFrame = f => { frames.push(f); return frames.length; };
let renders = 0;
class FakeRenderer {
  constructor() { this.domElement = { setAttribute() {}, style: {}, addEventListener() {}, setPointerCapture() {} }; }
  setPixelRatio() {} setSize() {} dispose() {}
  render() { renders++; }
}
const Stage = stageClass({ ...THREE, WebGLRenderer: FakeRenderer });
const core = globalThis.ZivoraAvatarCore;
const host = { clientWidth: 300, clientHeight: 340, replaceChildren() {} };
const step = (t = 1000) => { const due = frames; frames = []; for (const f of due) f(t); };

test("the stage draws, and draws again after each change (it froze before the 24 Dec fix)", () => {
  frames = []; renders = 0;
  const s = new Stage(host, core.DEFAULT);
  step(1000);
  assert.ok(renders >= 1, "first picture drawn");
  const before = renders;
  s.set({ ...core.DEFAULT, hair: "curly" });
  step(1100);
  assert.ok(renders > before, "a new choice is drawn");
  s.dispose();
});

test("picking a buddy puts it beside the child, and none takes it away", () => {
  frames = []; renders = 0;
  const s = new Stage(host, core.DEFAULT);
  step(1000);
  for (const id of ["zippy", "ollie", "piko", "lumi", "billo", "kachu"]) {
    const before = renders;
    s.set({ ...core.DEFAULT, companion: id });
    step(1200);
    assert.ok(s.buddy && s.buddyId === id, id);
    assert.ok(renders > before, "drawn with " + id);
    assert.ok(s.avatar.root.position.x < 0, "child steps aside for " + id);
  }
  s.set({ ...core.DEFAULT, companion: "none" });
  step(1300);
  assert.equal(s.buddy, null);
  assert.equal(s.avatar.root.position.x, 0);
  s.dispose();
});

test("wave and spin keep the stage moving", () => {
  frames = []; renders = 0;
  const s = new Stage(host, core.DEFAULT);
  step(1000);
  s.wave();
  step(1050);
  assert.ok(frames.length > 0, "keeps asking for frames while waving");
  assert.equal(s.toggleSpin(), true);
  s.dispose();
});
