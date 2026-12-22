// Pure helpers for the academy admin page (/admin.html).
// The admin login is kept outside every family: it is not a guardian, so it
// never opens a family dashboard. What it may read or change is still decided
// by the database (Row Level Security, zivora_is_admin()); this file only
// shapes the rows the page has already been allowed to read.
// No browser or network code here, so it can be tested on its own.
(function (root) {
  const NAME_MAX = 60;

  function isAdmin(profile) {
    return !!(profile && profile.role === "admin");
  }

  // Whole years, or null when the birth date is missing or not a date.
  function ageFrom(dateOfBirth, today) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateOfBirth || "");
    if (!m) return null;
    const now = today || new Date();
    const month = now.getMonth() + 1 - Number(m[2]);
    const age = now.getFullYear() - Number(m[1]) - (month < 0 || (month === 0 && now.getDate() < Number(m[3])) ? 1 : 0);
    return age >= 0 ? age : null;
  }

  const byName = (a, b) => a.localeCompare(b);

  // Rows from family_groups, family_members, profiles, students and
  // teacher_assignments -> one summary per family, families by name, learners
  // oldest first. Only names, birth dates and who is linked to whom: no
  // learning records.
  function familySummaries({ families = [], members = [], profiles = [], students = [], teachers = [] }, today) {
    const nameOf = new Map(profiles.map(p => [p.id, p.display_name]));
    return families.slice().sort((a, b) => byName(a.name, b.name)).map(f => {
      const guardians = members
        .filter(m => m.family_id === f.id && m.member_role === "guardian")
        .map(m => nameOf.get(m.profile_id) || "Unnamed account").sort(byName);
      const learners = students.filter(s => s.family_id === f.id).sort((a, b) =>
        (a.date_of_birth || "9999").localeCompare(b.date_of_birth || "9999") || byName(a.display_name, b.display_name)
      ).map(s => ({
        id: s.id,
        name: s.display_name,
        dateOfBirth: s.date_of_birth || null,
        age: ageFrom(s.date_of_birth, today),
        hasLogin: !!s.profile_id,
        archived: s.enrolment_status === "withdrawn",
        teachers: teachers.filter(t => t.student_id === s.id)
          .map(t => ({ id: t.teacher_profile_id, name: nameOf.get(t.teacher_profile_id) || "Unnamed account" }))
          .sort((a, b) => byName(a.name, b.name))
      }));
      return { id: f.id, name: f.name, guardians, learners };
    });
  }

  // Every account that is not a child's login, with its role and families.
  function accountList({ families = [], members = [], profiles = [], teachers = [] }) {
    const famName = new Map(families.map(f => [f.id, f.name]));
    return profiles.filter(p => p.role !== "student").map(p => ({
      id: p.id,
      name: p.display_name,
      role: p.role,
      families: members.filter(m => m.profile_id === p.id && m.member_role === "guardian")
        .map(m => famName.get(m.family_id) || "Unknown family").sort(byName),
      teaches: teachers.filter(t => t.teacher_profile_id === p.id).length
    })).sort((a, b) => byName(a.name, b.name));
  }

  // Who can be linked as a learner's teacher: teacher and admin accounts, and
  // parents (a parent may teach their own children). Never a child's login.
  const ROLE_LABEL = { teacher: "teacher", admin: "admin", parent: "parent" };
  function teacherOptions(profiles = []) {
    return profiles.filter(p => ROLE_LABEL[p.role])
      .map(p => ({ id: p.id, label: p.display_name + " (" + ROLE_LABEL[p.role] + ")", role: p.role }))
      .sort((a, b) => (a.role === "teacher" ? 0 : 1) - (b.role === "teacher" ? 0 : 1) || byName(a.label, b.label));
  }

  // Families still to sign up: invitations not used yet, newest first.
  function pendingInvites(invites = []) {
    return invites.filter(i => !i.used_at).map(i => ({ email: i.email, family: i.family_name, invitedOn: (i.created_at || "").slice(0, 10) }));
  }

  // A new learner typed by the admin -> the students row to insert, or an error.
  function checkNewLearner(name, dateOfBirth, today) {
    const n = String(name || "").trim();
    if (!n) return { error: "Type the learner's name." };
    if (n.length > NAME_MAX) return { error: "Keep the name under " + NAME_MAX + " letters." };
    const d = String(dateOfBirth || "").trim();
    if (d) {
      const age = ageFrom(d, today);
      if (age === null) return { error: "That birth date isn't a past date." };
      if (age > 25) return { error: "That birth date makes the learner over 25. Check the year." };
    }
    return { row: { display_name: n, date_of_birth: d || null } };
  }

  const api = { isAdmin, ageFrom, familySummaries, accountList, teacherOptions, pendingInvites, checkNewLearner, NAME_MAX };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ZivoraAdminCore = api;
})(typeof window !== "undefined" ? window : globalThis);
