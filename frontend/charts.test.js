import { test } from "node:test";
import assert from "node:assert/strict";
import "./charts.js";
const C = globalThis.ZivoraCharts;

test("bars share the width and the tallest bar fills the chart", () => {
  const lay = C.barLayout([2, 0, 4], { width: 300, height: 120, gap: 10, top: 20, bottom: 20 });
  assert.equal(lay.length, 3);
  assert.equal(lay[0].x, 10);
  assert.equal(lay[1].h, 0);
  assert.equal(lay[2].h, 80);
  assert.equal(lay[0].h, 40);
  assert.ok(lay[2].x + lay[2].w <= 300);
});

test("a fixed maximum keeps small numbers small, and no data draws no bar", () => {
  assert.equal(C.barLayout([1], { height: 120, top: 20, bottom: 20, max: 4 })[0].h, 20);
  assert.equal(C.barLayout([0, 0], {})[0].h, 0);
});

test("stacked parts follow the counts and leave out zeros", () => {
  const parts = C.stackLayout([1, 0, 3], 200);
  assert.deepEqual(parts.map(p => [p.i, p.x, p.w]), [[0, 0, 50], [2, 50, 150]]);
  assert.deepEqual(C.stackLayout([0, 0], 200), []);
});

test("subject colours repeat in order", () => {
  assert.equal(C.colourFor(0), C.COLOURS[0]);
  assert.equal(C.colourFor(C.COLOURS.length + 1), C.COLOURS[1]);
});
