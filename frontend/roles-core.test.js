import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const sandbox = { module: { exports: {} } };
vm.runInNewContext(readFileSync(new URL("./roles-core.js", import.meta.url), "utf8"), sandbox);
const roles = sandbox.module.exports;
const plain = v => JSON.parse(JSON.stringify(v));

test("every tab in the dashboard menu is known", () => {
  const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
  const inMenu = [...html.matchAll(/<button[^>]*data-view="([a-z]+)"/g)].map(m => m[1]);
  assert.deepEqual(plain(roles.ALL_TABS).sort(), [...new Set(inMenu)].sort());
});

test("a parent sees only the parent tabs", () => {
  const tabs = plain(roles.tabsFor({ role: "parent" }));
  assert.deepEqual(tabs, plain(roles.PARENT_TABS));
  for (const t of ["learnerportal", "studentspace", "tutor", "practice", "engine", "discovery", "studio", "academyhub", "pilot"]) {
    assert.ok(!tabs.includes(t), t + " should be hidden from parents");
  }
  for (const t of ["overview", "assessments", "pathway", "reports"]) assert.ok(tabs.includes(t));
});

test("an unknown or missing profile gets the parent menu, never more", () => {
  assert.deepEqual(plain(roles.tabsFor(null)), plain(roles.PARENT_TABS));
  assert.deepEqual(plain(roles.tabsFor({ role: "teacher" })), plain(roles.PARENT_TABS));
  assert.deepEqual(plain(roles.tabsFor({ role: "student" })), plain(roles.PARENT_TABS));
});

test("the owner/admin sees every tab", () => {
  assert.deepEqual(plain(roles.tabsFor({ role: "admin" })), plain(roles.ALL_TABS));
  assert.equal(roles.hiddenCss(roles.ALL_TABS, true), "");
});

test("hidden CSS covers menu buttons, views, links and owner-only actions", () => {
  const css = roles.hiddenCss(roles.PARENT_TABS, false);
  assert.match(css, /\.nav button\[data-view="academyhub"\]/);
  assert.match(css, /\.view#learnerportal/);
  assert.match(css, /\[onclick\*="show\('tutor'\)"\]/);
  assert.match(css, /openLearnerInPortal/);
  assert.match(css, /restoreFile/);
  assert.doesNotMatch(css, /data-view="overview"/);
  assert.doesNotMatch(css, /data-view="assessments"/);
});
