import test from "node:test";
import assert from "node:assert/strict";
import "./levels-view.js";

const { headline } = globalThis.ZivoraLevels;

test("adults read the stage as counts, never percentages", () => {
  const h = headline({ stage: 3, stage_name: "Extending", secure: 6, total: 15, percent: 40 });
  assert.equal(h, "Stage 3 Extending: 6 of 15 goals secure.");
  assert.ok(!h.includes("%"));
});
test("no stage yet: Zivora's suggestion waiting, or no assessment yet", () => {
  assert.match(headline({ stage: null, zivora_suggestion: { stage: 4, stage_name: "Advanced" } }), /Zivora suggests Stage 4 \(Advanced\)/);
  assert.match(headline({ stage: null, suggested: 2 }), /Ask Zivora/);
  assert.match(headline({ stage: null, suggested: null }), /no assessment in this subject yet/);
});
test("after Stage 5: ready for the O Level course", () => {
  assert.match(headline({ stage: 6 }), /ready for the O Level course/);
});
