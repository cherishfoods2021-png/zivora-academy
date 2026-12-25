import test from "node:test";
import assert from "node:assert/strict";
import "./quran-view.js";

const q = globalThis.ZivoraQuran;

test("a Quran week starts on the Monday", () => {
  assert.equal(q.weekStart("2027-01-06"), "2027-01-04");   // Wednesday
  assert.equal(q.weekStart("2027-01-04"), "2027-01-04");   // Monday
  assert.equal(q.weekStart("2027-01-10"), "2027-01-04");   // Sunday
  assert.deepEqual(q.recentWeeks("2027-01-06", 3), ["2027-01-04", "2026-12-28", "2026-12-21"]);
  assert.match(q.weekName("2027-01-04", "2027-01-06"), /^This week/);
  assert.match(q.weekName("2026-12-28", "2027-01-06"), /^Last week/);
  assert.match(q.weekName("2026-12-21", "2027-01-06"), /^Week of Mon 21 Dec/);
});

test("a child's page shows where they are now, the weeks with notes and what they learned by heart", () => {
  const notes = [
    { student_id: "k", week_start: "2026-12-28", session: "reading", read_text: "Qaida page 13", mistakes: "Long vowels", next_target: "Page 14" },
    { student_id: "k", week_start: "2027-01-04", session: "family", read_text: "Recited Al-Fatiha well" },
    { student_id: "k", week_start: "2027-01-04", session: "reading", read_text: "Qaida page 14", next_target: "Page 15" },
    { student_id: "k", week_start: "2027-01-04", session: "together", read_text: "Wudu steps", next_target: "Dua after wudu" },
    { student_id: "k", week_start: "2026-10-05", session: "reading", read_text: "Too old for the 8 weeks" }
  ];
  const mem = [
    { kind: "surah", name: "Al-Ikhlas", with_meaning: true, learned_on: "2026-12-30" },
    { kind: "surah", name: "An-Nas", with_meaning: false, learned_on: "2027-01-05" },
    { kind: "dua", name: "Dua before eating", with_meaning: false, learned_on: "2026-12-01" }
  ];
  const v = q.childView(notes, mem, "2027-01-06");
  assert.deepEqual(v.now, { read: "Qaida page 14", next: "Page 15", week: "2027-01-04" });
  assert.deepEqual(v.together, { read: "Wudu steps", next: "Dua after wudu", week: "2027-01-04" });
  assert.equal(v.weeksWithNotes, 2);
  assert.deepEqual(v.weeks[0].items.map(n => n.session), ["together", "reading", "family"]);
  assert.equal(v.strip.length, 8);
  assert.deepEqual(v.strip.slice(-2).map(w => w.written), [true, true]);
  assert.deepEqual(v.surahs.map(s => s.name), ["An-Nas", "Al-Ikhlas"]);
  assert.equal(v.withMeaning, 1);
  assert.equal(v.duas.length, 1);
});

test("an empty page has no 'now' and no weeks", () => {
  const v = q.childView([], [], "2027-01-06");
  assert.equal(v.now, null);
  assert.equal(v.weeks.length, 0);
  assert.equal(v.weeksWithNotes, 0);
});

test("a note reads as one plain line", () => {
  assert.equal(q.noteLine({ session: "reading", read_text: "Qaida page 14.", mistakes: "Seen and saad", next_target: "Page 15" }),
    "Reading: Read: Qaida page 14. Main mistakes: Seen and saad. Next target: Page 15");
  assert.equal(q.noteLine({ session: "together", read_text: "Namaz steps" }), "Together class: Practised: Namaz steps");
  assert.equal(q.noteLine({ session: "family", read_text: "Al-Fatiha, no mistakes" }), "Friday at home: Al-Fatiha, no mistakes");
});

test("the week's form saves the together class once per ticked child and skips empty parts", () => {
  const rows = q.rowsFromForm({
    week: "2027-01-04",
    together: { ids: ["a", "b"], read_text: "  Dua Qunoot ", next_target: "", note: "" },
    reading: { a: { read_text: "Para 2", mistakes: "", next_target: "Para 3" }, b: { read_text: " ", mistakes: "", next_target: "" }, c: { read_text: "Qaida 5", mistakes: "x".repeat(900), next_target: "" } },
    family: { a: "", c: "Recited An-Nas" }
  });
  assert.deepEqual(rows.map(r => r.student_id + "|" + r.session), ["a|together", "b|together", "a|reading", "c|reading", "c|family"]);
  assert.equal(rows[0].read_text, "Dua Qunoot");
  assert.equal(rows[0].next_target, null);
  assert.equal(rows[3].mistakes.length, 500);
  assert.ok(rows.every(r => r.week_start === "2027-01-04"));
});

test("an empty together class saves nothing for anyone", () => {
  assert.deepEqual(q.rowsFromForm({ week: "2027-01-04", together: { ids: ["a"], read_text: "", next_target: " ", note: "" } }), []);
});

test("saving inserts new notes, updates changed ones and keeps notes that were emptied", () => {
  const existing = [
    { id: "1", student_id: "a", week_start: "2027-01-04", session: "reading", read_text: "Para 2", mistakes: null, next_target: "Para 3", note: null },
    { id: "2", student_id: "b", week_start: "2027-01-04", session: "reading", read_text: "Qaida 4", mistakes: null, next_target: null, note: null },
    { id: "3", student_id: "a", week_start: "2027-01-04", session: "family", read_text: "Al-Fatiha", mistakes: null, next_target: null, note: null },
    { id: "4", student_id: "a", week_start: "2026-12-28", session: "together", read_text: "Old week", mistakes: null, next_target: null, note: null }
  ];
  const rows = [
    { student_id: "a", week_start: "2027-01-04", session: "reading", read_text: "Para 2", mistakes: null, next_target: "Para 3", note: null },
    { student_id: "b", week_start: "2027-01-04", session: "reading", read_text: "Qaida 5", mistakes: null, next_target: null, note: null },
    { student_id: "a", week_start: "2027-01-04", session: "together", read_text: "Namaz", mistakes: null, next_target: null, note: null }
  ];
  const p = q.plan(rows, existing, ["a", "b"], "2027-01-04");
  assert.deepEqual(p.insert.map(r => r.student_id + "|" + r.session), ["a|together"]);
  assert.deepEqual(p.update, [{ id: "2", changes: { read_text: "Qaida 5", mistakes: null, next_target: null, note: null } }]);
  assert.deepEqual(p.keep.map(e => e.id), ["3"]);
});
