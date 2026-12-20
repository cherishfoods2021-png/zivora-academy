import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const sandbox = { module: { exports: {} } };
vm.runInNewContext(readFileSync(new URL("./sync-core.js", import.meta.url), "utf8"), sandbox);
const core = sandbox.module.exports;
const plain = v => JSON.parse(JSON.stringify(v));

function fakeStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    get length() { return m.size; }, key: i => [...m.keys()][i],
    getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k)
  };
}

test("only zivora- keys are synced", () => {
  const s = fakeStorage({ "zivora-assessments": "[]", "sb-auth-token": "secret", "other": "x", "zivora-bad key": "x" });
  assert.deepEqual(plain(Object.keys(core.snapshot(s))), ["zivora-assessments"]);
});

test("diff finds new, changed and removed keys", () => {
  const d = core.diff({ "zivora-a": "1", "zivora-b": "2" }, { "zivora-a": "1", "zivora-b": "3", "zivora-c": "4" });
  assert.deepEqual(plain(d.upserts), [["zivora-b", "3"], ["zivora-c", "4"]]);
  assert.deepEqual(plain(core.diff({ "zivora-a": "1" }, {}).deletes), ["zivora-a"]);
});

test("replaceAll makes storage match the cloud and leaves other keys alone", () => {
  const s = fakeStorage({ "zivora-old": "x", "zivora-keep": "1", "sb-auth-token": "t" });
  core.replaceAll(s, { "zivora-keep": "2", "zivora-new": "3" });
  assert.equal(s.getItem("zivora-old"), null);
  assert.equal(s.getItem("zivora-keep"), "2");
  assert.equal(s.getItem("zivora-new"), "3");
  assert.equal(s.getItem("sb-auth-token"), "t");
});
