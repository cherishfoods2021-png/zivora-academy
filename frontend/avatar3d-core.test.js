import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import "./avatar-core.js";
import { buildAvatar, buildCompanion, triangles, colourOf } from "./avatar3d-core.js";

const core = globalThis.ZivoraAvatarCore;

function finite(root) {
  let ok = true;
  root.updateMatrixWorld(true);
  root.traverse(o => {
    const e = o.matrixWorld.elements;
    if (e.some(v => !Number.isFinite(v))) ok = false;
    if (o.geometry && o.geometry.attributes.position.array.some(v => !Number.isFinite(v))) ok = false;
  });
  return ok;
}

test("every choice in every group builds a 3D avatar with sane shapes", () => {
  for (const g of core.GROUPS) for (const [id] of g.options) {
    const a = buildAvatar(T, core, { ...core.DEFAULT, [g.key]: id });
    assert.ok(a.root.children.length > 10, g.key + " " + id);
    assert.ok(finite(a.root), g.key + " " + id);
    a.dispose();
  }
});

test("avatars stay light enough for a school Chromebook", () => {
  let worst = 0;
  for (let i = 0; i < 40; i++) {
    const a = buildAvatar(T, core, core.random());
    worst = Math.max(worst, triangles(a.root));
    a.dispose();
  }
  assert.ok(worst < 40000, "worst " + worst);
});

test("an unknown or broken look still builds the default avatar", () => {
  for (const look of [null, "x", ["curly"], { hair: "<script>", skin: 5 }]) {
    const a = buildAvatar(T, core, look);
    assert.ok(finite(a.root));
    a.dispose();
  }
});

test("the chosen colours are used, and a hijab hides the hair", () => {
  const hex = c => "#" + c.getHexString().toUpperCase();
  const colours = root => { const s = new Set(); root.traverse(o => { if (o.material && o.material.color) s.add(hex(o.material.color)); }); return s; };
  const plain = buildAvatar(T, core, { ...core.DEFAULT, hair: "afro", hairColour: "pink", skin: "s7" });
  assert.ok(colours(plain.root).has(colourOf(core, "hairColour", "pink").toUpperCase()));
  assert.ok(colours(plain.root).has(colourOf(core, "skin", "s7").toUpperCase()));
  const covered = buildAvatar(T, core, { ...core.DEFAULT, hair: "afro", hairColour: "pink", headwear: "hijab", hatColour: "purple" });
  assert.equal(colours(covered.root).has(colourOf(core, "hairColour", "pink").toUpperCase()), false);
  assert.ok(colours(covered.root).has(colourOf(core, "hatColour", "purple").toUpperCase()));
});

test("the same look always draws the same avatar (thumbnails don't change)", () => {
  const look = { ...core.DEFAULT, hair: "curly" };
  const a = buildAvatar(T, core, look), b = buildAvatar(T, core, look);
  assert.equal(triangles(a.root), triangles(b.root));
  const pos = r => { const p = []; r.traverse(o => { if (o.isMesh) p.push(o.position.x.toFixed(3) + o.position.z.toFixed(3)); }); return p.join(); };
  assert.equal(pos(a.root), pos(b.root));
});

test("the avatar has eyes to blink and a right arm to wave", () => {
  const a = buildAvatar(T, core, core.DEFAULT);
  assert.equal(a.eyes.length, 2);
  assert.ok(a.rightArm && a.head);
  const calm = buildAvatar(T, core, { ...core.DEFAULT, expression: "calm" });
  assert.equal(calm.eyes.length, 0);
});

test("the six companions build, blink and stay light; none means no companion", () => {
  for (const id of ["zippy", "ollie", "piko", "lumi", "billo", "kachu"]) {
    const c = buildCompanion(T, id);
    assert.ok(c && finite(c.root), id);
    assert.equal(c.eyes.length, 2, id);
    assert.ok(triangles(c.root) < 15000, id + " " + triangles(c.root));
    c.dispose();
  }
  assert.equal(buildCompanion(T, "none"), null);
  assert.equal(buildCompanion(T, "<script>"), null);
});

test("every reward builds in 3D, and stays light", () => {
  for (const r of core.REWARDS) {
    const look = { ...core.DEFAULT, [r.key]: r.id };
    const a = buildAvatar(T, core, look), b = buildAvatar(T, core, core.DEFAULT);
    assert.ok(finite(a.root), r.id);
    assert.ok(triangles(a.root) < 40000, r.id + ": " + triangles(a.root));
    if (r.key !== "bg") assert.notEqual(triangles(a.root), triangles(b.root), r.id + " adds something");
    a.dispose(); b.dispose();
  }
});
