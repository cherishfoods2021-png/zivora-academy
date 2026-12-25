import test from "node:test";
import assert from "node:assert/strict";
import "./learner-home-core.js";

const h = globalThis.ZivoraLearnerHomeCore;

test("each kind of Today line says what it is and where a tap goes", () => {
  assert.deepEqual(h.lineFor({ kind: "continue", subject: "Science", key: "science" }, "middle"),
    { text: "🔬 Carry on your Science chat with Zivora", go: { section: "learn", subject: "science" } });
  assert.equal(h.lineFor({ kind: "checkin", subject: "English", recheck: true }, "older").text, "📖 Your teacher asked for a new English check-in");
  assert.deepEqual(h.lineFor({ kind: "checkin", subject: "English" }, "young").go, { section: "checkins", subject: null });
  assert.equal(h.lineFor({ kind: "lesson", subject: "Mathematics", at: "09:30", minutes: 45 }, "older").text, "🕘 09:30 to 10:15: Mathematics lesson");
  assert.equal(h.lineFor({ kind: "lesson", subject: "Mathematics", at: "09:30", minutes: 45 }, "young").go, null);
  assert.equal(h.lineFor({ kind: "next", subject: "Mathematics", unit: "Fractions", key: "maths" }, "middle").text, "🔢 In Mathematics you're learning Fractions");
  assert.equal(h.lineFor({ kind: "next", subject: "Mathematics", unit: "Fractions" }, "young").text, "🔢 Mathematics: Fractions");
  assert.equal(h.lineFor({ kind: "unknown" }, "middle"), null);
});

test("younger children get shorter lines; nobody sees marks or levels", () => {
  const today = { items: [{ kind: "continue", subject: "Coding & technology" }, { kind: "next", subject: "Creativity", unit: "Story starters" }], tutorLeft: 2 };
  const young = h.todayLines(today, "young"), older = h.todayLines(today, "older");
  assert.ok(young.lines.every((l, i) => l.text.length < older.lines[i].text.length));
  const all = JSON.stringify([young, older]);
  assert.ok(!/mark|score|level|mastery|correct|%/i.test(all));
});

test("empty days, holidays and a used-up tutor limit get a friendly line", () => {
  const t = h.todayLines({ items: [], holiday: "Winter break", tutorLeft: 0 }, "middle");
  assert.equal(t.lines.length, 0);
  assert.ok(t.empty.includes("Pick any subject"));
  assert.ok(t.holiday.includes("Winter break"));
  assert.ok(t.left.includes("Great work"));
  assert.equal(h.todayLines({ items: [], tutorLeft: 3 }, "middle").left, null);
});

test("welcome lines follow the time of day and the age band", () => {
  assert.ok(h.welcome("young", 9).startsWith("Good morning!"));
  assert.ok(h.welcome("older", 14).startsWith("Good afternoon."));
  assert.ok(h.welcome("middle", 19).startsWith("Good evening!"));
});

test("the end time of a lesson rolls over the hour", () => {
  assert.equal(h.until("09:50", 25), "10:15");
  assert.equal(h.until("23:30", 45), "00:15");
});

test("a teacher's task shows its own words, with the date for older children", () => {
  assert.equal(h.lineFor({ kind: "task", body: "Count coins", due: "2027-01-05", late: true }, "older").text, "📝 Task from your teacher: Count coins (it was for 2027-01-05)");
  assert.equal(h.lineFor({ kind: "task", body: "Count coins", due: "2027-01-05" }, "young").text, "📝 From your teacher: Count coins");
});

test("an online class gets a Join button that opens 15 minutes before and closes at the end", () => {
  const l = h.lineFor({ kind: "lesson", subject: "Quran", at: "16:00", minutes: 30, join: "https://meet.google.com/abc-defg-hij" }, "young");
  assert.deepEqual(l.join, { url: "https://meet.google.com/abc-defg-hij", label: "🎥 Join Quran class", at: "16:00", minutes: 30 });
  assert.equal(h.lineFor({ kind: "lesson", subject: "Mathematics", at: "09:30", minutes: 45 }, "older").join, undefined);
  assert.deepEqual(h.joinState("16:00", 30, "15:30"), { open: false, over: false, opensAt: "15:45" });
  assert.equal(h.joinState("16:00", 30, "15:45").open, true);
  assert.equal(h.joinState("16:00", 30, "16:30").open, true);
  assert.deepEqual(h.joinState("16:00", 30, "16:31"), { open: false, over: true, opensAt: null });
  assert.equal(h.until("00:05", -15), "23:50");
});
