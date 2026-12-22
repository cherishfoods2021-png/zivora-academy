import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "./learners-core.js";

const lc = globalThis.ZivoraLearnersCore;
const today = new Date(2026, 11, 22);
const row = (id, display_name, date_of_birth = null) => ({ id, display_name, date_of_birth });

test("ages count whole years and are null without a birth date", () => {
  assert.equal(lc.ageFrom("2017-12-22", today), 9);
  assert.equal(lc.ageFrom("2017-12-23", today), 8);
  assert.equal(lc.ageFrom(null, today), null);
  assert.equal(lc.ageLabel(null), "Age not set");
  assert.equal(lc.ageLabel(9), "Age 9");
});

test("cards are built from the family's own learners, oldest first", () => {
  const cards = JSON.stringify({ "id-b": { status: "Paused", focus: "Resume", task: ["Science", "Plants"] }, "id-other": { status: "Not ours" } });
  const list = lc.build([row("id-c", "Zed"), row("id-a", "Bilal", "2019-01-01"), row("id-b", "Aliya", "2014-05-05")], cards, today);
  assert.deepEqual(list.map(l => [l.name, l.age, l.initial]), [["Aliya", 12, "A"], ["Bilal", 7, "B"], ["Zed", null, "Z"]]);
  assert.deepEqual([list[0].status, list[0].focus, list[0].task], ["Paused", "Resume", ["Science", "Plants"]]);
  assert.equal(list[1].status, "Getting started");
  assert.ok(!JSON.stringify(list).includes("Not ours"));
});

test("a family without a card record, or with a damaged one, gets the starting text", () => {
  for (const json of [null, "", "not json", "[]", "null", '{"id-a":7}', '{"id-a":{"status":3,"task":"x"}}']) {
    const [l] = lc.build([row("id-a", "Aliya")], json, today);
    assert.equal(l.status, "Getting started");
    assert.deepEqual(l.task, ["First check-in", "Find a starting point together"]);
  }
});

test("shared activities keep their saved tick when learners are added", () => {
  const slots = n => lc.activitiesFor(lc.build(Array.from({ length: n }, (_, i) => row("id" + i, "Child " + i)), null, today)).map(a => a.slot);
  assert.deepEqual(slots(0), [3, 4, 5]);
  assert.deepEqual(slots(1), [0, 3, 4, 5]);
  assert.deepEqual(slots(3), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(slots(5), [0, 1, 2, 6, 7, 3, 4, 5]);
});

test("the dashboard page starts with no learners written into it", () => {
  const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
  assert.match(html, /const learners=\[\];/);
  assert.match(html, /<select class="field" id="selfStudent"><\/select>/);
  assert.match(html, /<select id="pilotIssueWho"><option>Parent<\/option><\/select>/);
});
