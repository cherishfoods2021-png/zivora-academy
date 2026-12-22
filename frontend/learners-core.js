// Pure helpers that build the dashboard's learner cards from the signed-in
// family's own data. No child's details are written into the page itself.
// No browser or network code here, so it can be tested on its own.
//
// Names and ages come from the family's rows in `students`. The status, next
// step and daily task shown on a card come from the family's own record
// "zivora-learner-cards" (family_app_state, guardians only):
//   { "<students.id>": { "status": "...", "focus": "...", "task": ["Subject", "What to do"] } }
// A learner without an entry gets the neutral starting text below.
(function (root) {
  const CARDS_KEY = "zivora-learner-cards";
  const SUBJECTS = ["Mathematics", "English", "Science", "Logical reasoning", "Coding", "Life skills"];
  const START = { status: "Getting started", focus: "Take a first check-in", task: ["First check-in", "Find a starting point together"] };
  const SHARED = [
    ["All learners", "Reading", "Independent reading"],
    ["All learners", "Practical life skills", "Hands-on activity"],
    ["All learners", "Reflection", "Share one thing learned"]
  ];

  const text = (v, fallback) => (typeof v === "string" && v.trim() ? v : fallback);

  // Whole years, or null when the birth date is missing or not a date.
  function ageFrom(dateOfBirth, today) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateOfBirth || "");
    if (!m) return null;
    const now = today || new Date();
    const month = now.getMonth() + 1 - Number(m[2]);
    const age = now.getFullYear() - Number(m[1]) - (month < 0 || (month === 0 && now.getDate() < Number(m[3])) ? 1 : 0);
    return age >= 0 ? age : null;
  }

  function parseCards(json) {
    try {
      const v = JSON.parse(json || "{}");
      return v && typeof v === "object" && !Array.isArray(v) ? v : {};
    } catch (e) { return {}; }
  }

  // students rows + the family's card record -> the dashboard's learners,
  // oldest first (learners without a birth date last, by name).
  function build(students, cardsJson, today) {
    const cards = parseCards(cardsJson);
    return students.slice().sort((a, b) =>
      (a.date_of_birth || "9999").localeCompare(b.date_of_birth || "9999") || a.display_name.localeCompare(b.display_name)
    ).map(s => {
      const own = Object.prototype.hasOwnProperty.call(cards, s.id) && cards[s.id] || {};
      const task = Array.isArray(own.task) ? own.task : [];
      return {
        name: s.display_name,
        age: ageFrom(s.date_of_birth, today),
        initial: ([...s.display_name.trim()][0] || "?").toUpperCase(),
        status: text(own.status, START.status),
        focus: text(own.focus, START.focus),
        task: [text(task[0], START.task[0]), text(task[1], START.task[1])],
        subjects: SUBJECTS.slice()
      };
    });
  }

  // Today's plan. `slot` is the number in the saved tick's key (zivora-task-N):
  // 3 to 5 are the shared activities, so adding a learner never moves a tick.
  function activitiesFor(learners) {
    const own = learners.map((l, i) => ({ slot: i < 3 ? i : i + 3, who: l.name, subject: l.task[0], what: l.task[1] }));
    const shared = SHARED.map((a, i) => ({ slot: 3 + i, who: a[0], subject: a[1], what: a[2] }));
    return own.concat(shared);
  }

  const ageLabel = age => (age == null ? "Age not set" : "Age " + age);

  const api = { CARDS_KEY, ageFrom, build, activitiesFor, ageLabel };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ZivoraLearnersCore = api;
})(typeof window !== "undefined" ? window : globalThis);
