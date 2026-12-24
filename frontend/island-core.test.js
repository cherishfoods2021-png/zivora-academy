import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import "./avatar-core.js";
import * as A from "./avatar3d-core.js";
import { ZONES, RING, PLAZA, zoneAngle, zoneSpot, standSpot, route, buildIsland, worldClass } from "./island-core.js";
import { TUTOR_SUBJECTS } from "../server/tutor-core.js";

// A stand-in browser, as for the avatar stage: no drawing, same order of events.
let frames = [], renders = 0, still = false;
globalThis.window = globalThis;
globalThis.devicePixelRatio = 2;
globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {} };
globalThis.matchMedia = () => ({ matches: still });
globalThis.ResizeObserver = class { observe() {} disconnect() {} };
globalThis.IntersectionObserver = class { constructor(cb) { this.cb = cb; } observe() { this.cb([{ isIntersecting: true }]); } disconnect() {} };
globalThis.requestAnimationFrame = f => { frames.push(f); return frames.length; };
globalThis.cancelAnimationFrame = () => {};
class FakeRenderer {
  constructor() { this.domElement = { setAttribute() {}, style: {}, addEventListener() {}, setPointerCapture() {}, remove() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 420 }) }; }
  setPixelRatio(r) { this.ratio = r; } setSize() {} dispose() {}
  render() { renders++; }
}
const World = worldClass({ ...THREE, WebGLRenderer: FakeRenderer }, A);
const core = globalThis.ZivoraAvatarCore;
const host = () => ({ clientWidth: 640, clientHeight: 420, prepend() {} });
let clock = 1000;
const step = (ms = 16) => { clock += ms; const due = frames; frames = []; for (const f of due) f(clock); };
const run = (ms, every = 16) => { for (let t = 0; t < ms; t += every) step(every); };

test("seven learning zones, each opening a subject the tutor teaches", () => {
  assert.equal(ZONES.length, 7);
  assert.equal(new Set(ZONES.map(z => z.key)).size, 7);
  for (const z of ZONES) {
    assert.ok(TUTOR_SUBJECTS[z.subject], z.name + " opens " + z.subject);
    assert.equal(z.subjectName, TUTOR_SUBJECTS[z.subject].name);
    assert.match(z.colour, /^#[0-9A-F]{6}$/i);
  }
  assert.deepEqual(ZONES.map(z => z.name), ["Math Mountain", "Story Forest", "Science Valley", "Code City", "Creative Cove", "Life Skills Village", "Heritage Hills"]);
});

test("a walk keeps to the paths: out of the plaza, round it, and along the zone's path", () => {
  const onPath = (p, i) => {
    const r = Math.hypot(p.x, p.z);
    if (r <= PLAZA + 1e-9) return true;
    const a = Math.atan2(p.x, p.z), d = Math.atan2(Math.sin(a - zoneAngle(i)), Math.cos(a - zoneAngle(i)));
    return Math.abs(d) < 1e-9 && r < RING - 1.5;
  };
  let at = { x: 0.9, z: 0.9 };
  for (const [from, to] of [[null, 0], [0, 3], [3, 5], [5, 5], [5, 1]]) {
    const pts = route(at, to);
    const end = pts[pts.length - 1], s = standSpot(to);
    assert.ok(Math.abs(end.x - s.x) < 1e-9 && Math.abs(end.z - s.z) < 1e-9, "ends in front of " + ZONES[to].name);
    for (const p of pts.slice(0, -1)) assert.ok(onPath(p, to) || (from != null && onPath(p, from)), "stays on a path");
    // In front of the landmark, never on it
    assert.ok(Math.hypot(s.x - zoneSpot(to).x, s.z - zoneSpot(to).z) > 1.9);
    at = end;
  }
});

test("the island is light enough for a Chromebook, and every zone can be tapped", () => {
  const isl = buildIsland(THREE, A.toonGradient(THREE));
  const tris = A.triangles(isl.root);
  assert.ok(tris < 20000, "island triangles: " + tris);
  for (let i = 0; i < ZONES.length; i++) assert.ok(isl.hits.some(h => h.userData.zone === i), ZONES[i].name);
  isl.dispose();
});

test("a tap walks the child and their buddy to the zone, then offers that subject", () => {
  frames = []; renders = 0; still = false;
  const arrived = [];
  const w = new World(host(), { ...core.DEFAULT, companion: "zippy" }, { onArrive: i => arrived.push(i) });
  w.resize();
  step();
  assert.ok(renders >= 1, "first picture drawn");
  assert.ok(w.buddy, "the buddy comes along");
  assert.ok(w.renderer.ratio <= 1.5, "drawn no sharper than 1.5x");
  w.goTo(3);
  run(300);
  assert.equal(arrived.length, 0, "still walking");
  const mid = { ...w.pos };
  run(6000);
  assert.deepEqual(arrived, [3]);
  const s = standSpot(3);
  assert.ok(Math.hypot(w.pos.x - s.x, w.pos.z - s.z) < 1e-6, "stands in front of Code City");
  assert.ok(Math.hypot(mid.x - s.x, mid.z - s.z) > 0.1, "walked there, didn't jump");
  assert.ok(Math.hypot(w.bpos.x - w.pos.x, w.bpos.z - w.pos.z) < 1.2, "the buddy kept up");
  // Tapping the zone it's already at offers it again
  w.goTo(3);
  assert.deepEqual(arrived, [3, 3]);
  w.destroy();
});

test("with less motion asked for, the child is simply there, and the island stays still", () => {
  frames = []; renders = 0; still = true;
  const arrived = [];
  const w = new World(host(), core.DEFAULT, { onArrive: i => arrived.push(i) });
  w.resize(); step();
  w.goTo(0);
  assert.deepEqual(arrived, [0]);
  step(); step();
  assert.equal(frames.length, 0, "no drawing until something changes");
  still = false;
  w.destroy();
});

test("idle drawing is slowed, and stops off screen", () => {
  frames = []; renders = 0; still = false;
  const w = new World(host(), core.DEFAULT, {});
  w.resize();
  run(1000, 16);
  assert.ok(renders <= 20, "about 15 idle drawings a second, not 60: " + renders);
  w.visible = false; frames = []; const before = renders;
  w.kick(); step(); step();
  assert.equal(renders, before, "nothing drawn off screen");
  w.destroy();
});

test("a new look or buddy on My avatar is brought to the island", () => {
  frames = []; still = false;
  const w = new World(host(), core.DEFAULT, {});
  w.resize(); step();
  w.set({ ...core.DEFAULT, companion: "lumi", hair: "curly" });
  assert.ok(w.buddy);
  const b = w.avatar;
  w.set({ ...core.DEFAULT, companion: "lumi", hair: "curly" });
  assert.equal(w.avatar, b, "the same look isn't rebuilt");
  w.set({ ...core.DEFAULT, companion: "none" });
  assert.equal(w.buddy, null);
  w.destroy();
});

test("zone names sit over their landmarks on screen", () => {
  frames = []; still = false;
  const w = new World(host(), core.DEFAULT, {});
  w.resize(); step();
  for (const s of w.labels()) { assert.ok(s.x > 0 && s.x < 1 && s.y > 0 && s.y < 1, JSON.stringify(s)); }
  w.destroy();
});

test("zones grow with days of learning in their subject, never shrink, and say so kindly", async () => {
  const { GROWTH, STAGES, STAGE_EMOJI, stageOf, gemsOf, growthOf, growthLine } = await import("./island-core.js");
  assert.deepEqual([0, 1, 2, 3, 5, 6, 10, 15, 21, 30, 400].map(stageOf), [0, 1, 1, 2, 2, 3, 4, 5, 6, 7, 7]);
  assert.equal(STAGES.length, GROWTH.length + 1); assert.equal(STAGE_EMOJI.length, STAGES.length);
  assert.deepEqual([29, 39, 40, 59, 60, 110, 999].map(gemsOf), [0, 0, 1, 2, 3, 8, 8]);
  const g = growthOf({ Mathematics: 4, English: 9, "Coding & technology": 1, Urdu: 30, Science: "x", Creativity: 75, "Pakistan Studies": 6 });
  assert.deepEqual(g.map(x => x.stage), [2, 3, 0, 1, 7, 0, 3]);
  assert.equal(g[4].gems, 4);
  assert.deepEqual(growthOf(null).map(x => x.stage), [0, 0, 0, 0, 0, 0, 0]);
  // It always has a next step until every gem is found
  for (let d = 0; d < 110; d++) assert.match(growthLine(d), /more days?|asleep/, String(d));
  assert.match(growthLine(110), /All 8 gems/);
  for (const d of [0, 1, 2, 3, 5, 6, 12, 18, 25, 35, 55, 110]) {
    const line = growthLine(d);
    assert.ok(line.length < 120 && !/mark|score|level|fast|behind|better than|lost|streak/i.test(line), line);
  }
  assert.match(growthLine(2), /1 more day and it grows/);
  assert.match(growthLine(0), /asleep/);
});

test("a grown island adds flowers, bushes and a turning star, and stays light", () => {
  const toon = A.toonGradient(THREE);
  const max = { stage: 7, gems: 8 };
  const small = buildIsland(THREE, toon, [0, 0, 0, 0, 0, 0]), mid = buildIsland(THREE, toon, [3, 3, 3, 3, 3, 3]), big = buildIsland(THREE, toon, Array(6).fill(max));
  assert.ok(A.triangles(big.root) > A.triangles(mid.root) && A.triangles(mid.root) > A.triangles(small.root));
  assert.ok(A.triangles(big.root) < 30000, "fully grown island: " + A.triangles(big.root));
  assert.equal(small.stars.length, 0); assert.equal(mid.stars.length, 6);
  assert.equal(big.movers.filter(m => m.kind === "gem").length, 48);
  assert.equal(big.movers.filter(m => m.kind === "butterfly").length, 18);
  mid.dispose();
  small.dispose(); big.dispose();
});

test("the live island takes new growth without losing the child's place", () => {
  frames = []; still = false;
  const w = new World(host(), core.DEFAULT, { growth: [0, 0, 0, 0, 0, 0] });
  w.resize(); step();
  w.goTo(1); run(6000);
  const at = { ...w.pos }, before = w.island;
  w.setGrowth([0, { stage: 7, gems: 2 }, 0, 0, 0, 0]);
  assert.notEqual(w.island, before, "rebuilt");
  assert.equal(w.island.stars.length, 1);
  assert.deepEqual(w.pos, at);
  const same = w.island; w.setGrowth([0, { stage: 7, gems: 2 }, 0, 0, 0, 0]); assert.equal(w.island, same, "no rebuild when nothing changed");
  run(500); // butterflies, sparkles and gems move without errors
  w.destroy();
});
