import test from "node:test";
import assert from "node:assert/strict";
import "./avatar-core.js";

const a = globalThis.ZivoraAvatarCore;

test("an empty or broken look becomes the default avatar", () => {
  assert.deepEqual(a.normalize(null), a.DEFAULT);
  assert.deepEqual(a.normalize(["curly"]), a.DEFAULT);
  assert.deepEqual(a.normalize("x"), a.DEFAULT);
});

test("known choices are kept and unknown ones fall back to the default", () => {
  const n = a.normalize({ hair: "curly", skin: "s7", top: "spacesuit", hairColour: "<script>", extra: 5, stray: "x" });
  assert.equal(n.hair, "curly");
  assert.equal(n.skin, "s7");
  assert.equal(n.top, a.DEFAULT.top);
  assert.equal(n.hairColour, a.DEFAULT.hairColour);
  assert.equal(n.extra, "none");
  assert.equal("stray" in n, false);
  assert.equal(n.v, 1);
});

test("every look fits what the database accepts", () => {
  for (let i = 0; i < 50; i++) {
    const look = a.random();
    for (const [k, v] of Object.entries(look)) {
      assert.match(k, /^[a-zA-Z]{1,20}$/);
      if (k === "v") assert.equal(typeof v, "number"); else assert.match(v, /^[a-z0-9-]{1,24}$/);
    }
  }
});

test("Surprise me uses only real choices and can be repeated with the same dice", () => {
  let seed = 7;
  const dice = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  const one = a.random(dice);
  seed = 7;
  assert.deepEqual(a.random(dice), one);
  assert.deepEqual(a.normalize(one), one);
  assert.equal(a.random(() => 0.999).bg, "sea");
});

test("the drawing is an SVG built only from the file's own shapes and colours", () => {
  const s = a.svg({ hair: "<img src=x onerror=alert(1)>", skin: "\"/><script>" }, 64);
  assert.match(s, /^<svg [^>]*viewBox="0 0 200 200" width="64" height="64" aria-hidden="true"/);
  assert.equal(/script|onerror|<img/i.test(s), false);
  assert.ok(s.endsWith("</svg>"));
  assert.match(a.svg({}, "not a size"), /width="120"/);
});

test("every choice in every group can be drawn", () => {
  for (const g of a.GROUPS) for (const [id] of g.options) {
    const s = a.svg({ ...a.DEFAULT, [g.key]: id });
    assert.equal((s.match(/<svg/g) || []).length, 1, g.key + " " + id);
    assert.equal(/undefined|NaN/.test(s), false, g.key + " " + id);
  }
});

test("a hijab hides the hair and ears, and uses the hat colour", () => {
  const plain = a.svg({ ...a.DEFAULT, hair: "afro", hairColour: "pink" });
  const covered = a.svg({ ...a.DEFAULT, hair: "afro", hairColour: "pink", headwear: "hijab", hatColour: "purple" });
  assert.ok(plain.includes("#E0609A"));
  assert.equal(covered.includes("#E0609A"), false);
  assert.ok(covered.includes("#8A5BD0"));
});

test("different choices draw different avatars", () => {
  assert.notEqual(a.svg({ expression: "happy" }), a.svg({ expression: "surprised" }));
  assert.notEqual(a.svg({ skin: "s1" }), a.svg({ skin: "s8" }));
  assert.notEqual(a.svg({ glasses: "none" }), a.svg({ glasses: "round" }));
});

test("the description is short and readable", () => {
  assert.equal(a.describe({ hair: "curly", hairColour: "black", top: "hoodie", topColour: "teal", expression: "happy" }), "curly black hair, teal hoodie, happy");
  assert.equal(a.describe({ headwear: "hijab", hatColour: "navy", top: "kurta", topColour: "white", glasses: "round", expression: "calm" }), "navy hijab, white kurta, glasses, calm");
});

test("same compares looks by their drawn choices", () => {
  assert.ok(a.same({}, a.DEFAULT));
  assert.ok(a.same({ hair: "nope" }, {}));
  assert.equal(a.same({ hair: "curly" }, {}), false);
});

test("the choices cover what the owner asked for and stay inclusive", () => {
  const keys = a.GROUPS.map(g => g.key);
  for (const k of ["skin", "hair", "hairColour", "top", "headwear", "glasses", "extra", "expression"]) assert.ok(keys.includes(k), k);
  assert.ok(a.GROUPS.find(g => g.key === "skin").options.length >= 8);
  const heads = a.GROUPS.find(g => g.key === "headwear").options.map(o => o[0]);
  assert.ok(heads.includes("hijab") && heads.includes("topi"));
  assert.ok(a.GROUPS.find(g => g.key === "extra").options.some(o => o[0] === "hearingaid"));
  for (const g of a.GROUPS) assert.ok(a.TABS.some(t => t[0] === g.tab), g.key);
});

test("companions: four of Zivora's own, a friendly line a day, never about marks", () => {
  assert.deepEqual(Object.keys(a.COMPANIONS), ["zippy", "ollie", "piko", "lumi"]);
  assert.equal(a.normalize({}).companion, "none");
  assert.equal(a.normalize({ companion: "dragon" }).companion, "none");
  assert.equal(a.normalize({ companion: "lumi" }).companion, "lumi");
  const d = new Date(2026, 11, 24);
  assert.equal(a.buddyLine("piko", d), a.buddyLine("piko", new Date(2026, 11, 24, 23, 0)));
  const three = new Set([0, 1, 2].map(i => a.buddyLine("piko", new Date(2026, 11, 24 + i))));
  assert.equal(three.size, 3);
  assert.equal(a.buddyLine("nobody"), "");
  for (const c of Object.values(a.COMPANIONS)) for (const line of c.lines) assert.equal(/mark|score|level|master|secure|correct|wrong|fail/i.test(line), false, line);
  for (const id of ["none", "zippy", "ollie", "piko", "lumi", "<img onerror=x>"]) {
    const s = a.buddySvg(id, 48);
    assert.match(s, /^<svg [^>]*width="48"/);
    assert.equal(/script|onerror|undefined|NaN/.test(s), false, id);
  }
  assert.ok(a.describe({ companion: "zippy" }).endsWith("with Zippy the Fox"));
});
