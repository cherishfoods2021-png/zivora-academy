// Zivora teacher page: a teacher (or a parent assigned as their own children's
// teacher) signs in, sees Today and their learners, and reviews the AI's work.
// The server decides who may approve; this page only shows what it returns.
(function () {
  const cfg = window.ZIVORA_CONFIG || {};
  const $ = id => document.getElementById(id);
  const views = ["signInView", "noticeView", "reviewView"];
  let sb = null;
  const show = v => { for (const x of views) $(x).hidden = x !== v; };
  function notice(title, text) { $("noticeTitle").textContent = title; $("noticeText").textContent = text; show("noticeView"); }

  $("teacherSignInForm").addEventListener("submit", async e => {
    e.preventDefault();
    const msg = $("signInMsg"), btn = $("teacherSignIn");
    msg.textContent = "";
    btn.disabled = true;
    // A teacher whose login the admin made with a username (no email) types
    // just the username; it signs in with the made-up address behind it.
    const typed = $("teacherEmail").value.trim();
    const email = typed.includes("@") ? typed : typed.toLowerCase() + "@teachers.zivora.invalid";
    const { error } = await sb.auth.signInWithPassword({ email, password: $("teacherPassword").value });
    btn.disabled = false;
    if (error) { msg.textContent = typed.includes("@") ? "That email and password don't match." : "That username and password don't match."; return; }
    $("teacherPassword").value = "";
    start();
  });
  async function signOut() { await sb.auth.signOut(); show("signInView"); }
  $("teacherSignOut").addEventListener("click", signOut);
  $("noticeSignOut").addEventListener("click", signOut);

  async function start() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return show("signInView");
    const uid = session.user.id;
    $("reviewHost").replaceChildren();   // signing in again starts from an empty page
    const [{ data: taught }, { data: isAdmin }, { data: fam }, { data: self }] = await Promise.all([
      sb.from("teacher_assignments").select("student_id").eq("teacher_profile_id", uid).limit(1),
      sb.rpc("zivora_is_admin"),
      sb.from("family_members").select("family_id").eq("profile_id", uid).eq("member_role", "guardian").limit(1),
      sb.from("students").select("id").eq("profile_id", uid).limit(1)
    ]);
    if (self && self.length) { location.replace("/learner.html"); return; }
    if (!(taught && taught.length) && isAdmin !== true) {
      // A Quran-only teacher (045): only Quran for the learners linked to her,
      // with their first names from the database, and nothing else of theirs.
      const { data: quranKids, error: qErr } = await sb.rpc("zivora_quran_learners");
      if (!qErr && quranKids && quranKids.length) {
        $("toDashboard").hidden = !(fam && fam.length);
        show("reviewView");
        const learners = quranKids.map(k => ({ id: k.id, name: k.display_name }));
        if (window.ZivoraAnnouncements) await window.ZivoraAnnouncements.mount($("reviewHost"), sb).catch(() => {});
        if (window.ZivoraNotes) await window.ZivoraNotes.mountTeacher($("reviewHost"), sb, { learners, subject: "Quran" }).catch(() => {});
        if (window.ZivoraQuran) await window.ZivoraQuran.mountTeacher($("reviewHost"), sb, { learners }).catch(() => {});
        return;
      }
      // A teacher with timetable sessions but no linked learners yet still sees their timetable.
      const { data: mySlots } = await sb.from("timetable_slots").select("id").eq("teacher_profile_id", uid).limit(1);
      if (!(mySlots && mySlots.length) || !window.ZivoraTimetable) {
        return notice("No learners assigned", "This account isn't the teacher of any learner yet. Ask the Zivora administrator to assign your learners.");
      }
      $("toDashboard").hidden = !(fam && fam.length);
      show("reviewView");
      await window.ZivoraTimetable.mount($("reviewHost"), sb).catch(() => {});
      if (window.ZivoraAnnouncements) await window.ZivoraAnnouncements.mount($("reviewHost"), sb).catch(() => {});
      if (window.ZivoraResources) await window.ZivoraResources.mount($("reviewHost"), sb, async () => (await sb.auth.getSession()).data.session?.access_token).catch(() => {});
      if (window.ZivoraWorkload) await window.ZivoraWorkload.mount($("reviewHost"), sb).catch(() => {});
      if (window.ZivoraAssistant) await window.ZivoraAssistant.mount($("reviewHost"), sb, async () => (await sb.auth.getSession()).data.session?.access_token).catch(() => {});
      if (window.ZivoraDevelopment) await window.ZivoraDevelopment.mount($("reviewHost"), sb).catch(() => {});
      if (window.ZivoraCurriculumMap) await window.ZivoraCurriculumMap.mount($("reviewHost"), async () => (await sb.auth.getSession()).data.session?.access_token).catch(() => {});
      await arrange();
      return;
    }
    $("toDashboard").hidden = !(fam && fam.length);
    show("reviewView");
    const token = async () => (await sb.auth.getSession()).data.session?.access_token;
    await window.ZivoraAiReview.mount($("reviewHost"), token);
    if (window.ZivoraTutorReview) await window.ZivoraTutorReview.mount($("reviewHost"), token);
    if (window.ZivoraMasteryReview) await window.ZivoraMasteryReview.mount($("reviewHost"), token);
    if (window.ZivoraPlans) await window.ZivoraPlans.mount($("reviewHost"), token);
    if (window.ZivoraMessages) await window.ZivoraMessages.mountTeacher($("reviewHost"), sb).catch(() => {});  // under the wellbeing alerts
    if (window.ZivoraSupport) {   // support plans and the journal (part four)
      const h = { Authorization: "Bearer " + (await token()) };
      const get = u => fetch(u, { headers: h }).then(r => (r.ok ? r.json() : null)).catch(() => null);
      const [a, m] = await Promise.all([get("/api/assessments/review"), get("/api/mastery/review")]);
      await window.ZivoraSupport.mount($("reviewHost"), sb, token, { learners: a?.learners || [], skills: m?.skills || [] }).catch(() => {});
      // Learners' projects (learner portal part three, migration 031).
      if (window.ZivoraProjects) await window.ZivoraProjects.mountTeacher($("reviewHost"), sb, { learners: a?.learners || [] }).catch(() => {});
      // Notes and small tasks for learners (learner portal part four, migration 032).
      if (window.ZivoraNotes) await window.ZivoraNotes.mountTeacher($("reviewHost"), sb, { learners: a?.learners || [] }).catch(() => {});
      // Attendance (migration 035).
      if (window.ZivoraAttendance) await window.ZivoraAttendance.mountTeacher($("reviewHost"), sb, { learners: a?.learners || [] }).catch(() => {});
      // Quran notes (migration 042): the together class, reading and Friday at home.
      if (window.ZivoraQuran) await window.ZivoraQuran.mountTeacher($("reviewHost"), sb, { learners: a?.learners || [] }).catch(() => {});
      // The resource library (033): share with the learners this teacher teaches.
      if (window.ZivoraResources) await window.ZivoraResources.mount($("reviewHost"), sb, token, { learners: a?.learners || [] }).catch(() => {});
      // My workload (034): the week, meetings, leave and teaching hours.
      if (window.ZivoraWorkload) await window.ZivoraWorkload.mount($("reviewHost"), sb, { learners: a?.learners || [] }).catch(() => {});
      // AI teaching assistant (038): answers from these learners' records only.
      if (window.ZivoraAssistant) await window.ZivoraAssistant.mount($("reviewHost"), sb, token, { learners: a?.learners || [] }).catch(() => {});
      // My development (039): goals, training, reflections and feedback.
      if (window.ZivoraDevelopment) await window.ZivoraDevelopment.mount($("reviewHost"), sb).catch(() => {});
    }
    // The Curriculum Map (view only): objectives, prerequisites, evidence and resources.
    if (window.ZivoraCurriculumMap) await window.ZivoraCurriculumMap.mount($("reviewHost"), token).catch(() => {});
    if (window.ZivoraWellbeing) await window.ZivoraWellbeing.mount($("reviewHost"), token);  // goes to the top
    if (window.ZivoraTimetable) await window.ZivoraTimetable.mount($("reviewHost"), sb).catch(() => {});
    if (window.ZivoraAnnouncements) await window.ZivoraAnnouncements.mount($("reviewHost"), sb).catch(() => {});  // goes to the top
    await arrange();
  }
  // Teacher home (part one): menu, Today, My students, My account; the cards above move into their sections.
  async function arrange() {
    if (!window.ZivoraTeacherHome) return;
    const token = async () => (await sb.auth.getSession()).data.session?.access_token;
    await window.ZivoraTeacherHome.arrange($("reviewHost"), sb, token).catch(() => {});
  }

  function boot() {
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || !window.supabase || !window.ZivoraAiReview) {
      return notice("Teacher sign-in isn't available here", "Open Zivora from its web address to sign in.");
    }
    sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    start().catch(() => notice("Something went wrong", "Please try again in a moment."));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
