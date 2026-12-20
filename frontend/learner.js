// Zivora learner space: a child signs in with the username and password their
// parent made, and sees only their own reflections, skills and check-ins.
// The database (Row Level Security) is what keeps siblings' and other families'
// records out; this page only shows what the database returns.
(function () {
  const cfg = window.ZIVORA_CONFIG || {};
  const LOGIN_DOMAIN = "learners.zivora.invalid";   // same as server/learner-logins.js
  const FEELINGS = ["😊 Confident", "🙂 Getting there", "😐 It was tricky", "🤔 I need help"];  // same as the dashboard
  const $ = id => document.getElementById(id);
  const views = ["signInView", "parentView", "noticeView", "spaceView"];
  let sb = null, student = null, feeling = FEELINGS[0];

  function show(view) { for (const v of views) $(v).hidden = v !== view; }
  function notice(title, text, canSignOut) {
    $("noticeTitle").textContent = title;
    $("noticeText").textContent = text;
    $("noticeSignOut").hidden = !canSignOut;
    show("noticeView");
  }
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function niceDate(d) {
    if (!d) return "";
    const t = new Date(d + (d.length === 10 ? "T12:00:00" : ""));
    return isNaN(t) ? d : t.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  }
  function emptyLine(list, text) { list.replaceChildren(el("p", "muted", text)); }

  // ---------- sign-in ----------
  $("learnerSignInForm").addEventListener("submit", async e => {
    e.preventDefault();
    const msg = $("signInMsg"), btn = $("learnerSignIn");
    const username = $("learnerUsername").value.trim().toLowerCase();
    msg.textContent = "";
    if (!/^[a-z][a-z0-9.-]{2,29}$/.test(username)) { msg.textContent = "Check your username and try again."; return; }
    btn.disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email: `${username}@${LOGIN_DOMAIN}`, password: $("learnerPassword").value });
    btn.disabled = false;
    if (error) { msg.textContent = "That username and password don't match. Ask your parent if you're stuck."; return; }
    $("learnerPassword").value = "";
    start();
  });

  async function signOut() {
    await sb.auth.signOut();
    student = null;
    $("learnerUsername").value = "";
    show("signInView");
  }
  $("learnerSignOut").addEventListener("click", signOut);
  $("noticeSignOut").addEventListener("click", signOut);
  $("parentSignOut").addEventListener("click", async () => {
    // Same as the dashboard's sign-out: leave no family records on the device.
    for (const k of Object.keys(localStorage)) if (k.startsWith("zivora-") || k === "zbak-before-cloud") localStorage.removeItem(k);
    await signOut();
  });
  $("toParent").addEventListener("click", () => { location.href = "/"; });

  // ---------- reflections ----------
  for (const f of FEELINGS) {
    const b = el("button", null, f);
    b.type = "button";
    b.setAttribute("aria-pressed", String(f === feeling));
    b.addEventListener("click", () => {
      feeling = f;
      for (const x of $("feelings").children) x.setAttribute("aria-pressed", String(x.textContent === f));
    });
    $("feelings").append(b);
  }

  $("reflectionForm").addEventListener("submit", async e => {
    e.preventDefault();
    const msg = $("reflectionMsg"), btn = $("saveReflection");
    const learned = $("refLearned").value.trim();
    msg.className = "msg";
    if (!learned) { msg.textContent = "Write one thing you learned first."; return; }
    btn.disabled = true;
    // Same shape as a reflection saved in the parent dashboard, so it shows up
    // there too (client_ref is the dashboard's record id).
    const { error } = await sb.from("learner_reflections").insert({
      student_id: student.id,
      client_ref: String(Date.now()),
      reflected_on: new Date().toISOString().slice(0, 10),
      learned,
      challenge: $("refChallenge").value.trim(),
      feeling
    });
    btn.disabled = false;
    if (error) { msg.textContent = "Your reflection wasn't saved. Please try again."; return; }
    $("refLearned").value = ""; $("refChallenge").value = "";
    msg.className = "msg ok";
    msg.textContent = "Saved! Well done for thinking about your learning.";
    loadReflections();
  });

  async function loadReflections() {
    const list = $("reflectionList");
    const { data, error } = await sb.from("learner_reflections")
      .select("id,reflected_on,learned,challenge,feeling,created_at")
      .eq("student_id", student.id).order("reflected_on", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false }).limit(50);
    if (error) return emptyLine(list, "Your reflections couldn't load. Try again later.");
    if (!data.length) return emptyLine(list, "No reflections yet. Write your first one above!");
    list.replaceChildren(...data.map(r => {
      const item = el("div", "item");
      const top = el("div", "when", niceDate(r.reflected_on));
      if (r.feeling) top.append(el("span", "tag", r.feeling));
      item.append(top, el("div", null, r.learned || ""));
      if (r.challenge) item.append(el("div", "muted", "Tricky: " + r.challenge));
      return item;
    }));
  }

  async function loadMastery() {
    const list = $("masteryList");
    const { data, error } = await sb.from("mastery_records")
      .select("subject,skill,status,observed_on").eq("student_id", student.id)
      .order("observed_on", { ascending: false, nullsFirst: false }).limit(50);
    if (error) return emptyLine(list, "Couldn't load your skills.");
    if (!data.length) return emptyLine(list, "Your parent hasn't added any skills yet.");
    list.replaceChildren(...data.map(m => {
      const item = el("div", "item");
      const top = el("div", null, m.skill || m.subject || "Skill");
      if (m.status) top.append(el("span", "tag", m.status));
      item.append(top, el("div", "when", [m.subject, niceDate(m.observed_on)].filter(Boolean).join(" · ")));
      return item;
    }));
  }

  // Subject, what it was and when. Scores and parents' notes stay in the parent dashboard.
  async function loadAssessments() {
    const list = $("assessmentList");
    const { data, error } = await sb.from("assessment_records")
      .select("subject,topic,assessment_type,assessed_on,assessed_at").eq("student_id", student.id)
      .order("assessed_at", { ascending: false }).limit(50);
    if (error) return emptyLine(list, "Couldn't load your check-ins.");
    if (!data.length) return emptyLine(list, "No check-ins yet.");
    list.replaceChildren(...data.map(a => {
      const item = el("div", "item");
      item.append(el("div", null, [a.subject, a.topic].filter(Boolean).join(": ") || "Check-in"),
        el("div", "when", [a.assessment_type, niceDate(a.assessed_on || (a.assessed_at || "").slice(0, 10))].filter(Boolean).join(" · ")));
      return item;
    }));
  }

  // ---------- main flow ----------
  async function start() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return show("signInView");
    const uid = session.user.id;
    const { data: mine, error } = await sb.from("students").select("id,display_name").eq("profile_id", uid).limit(1);
    if (error) return notice("Something went wrong", "Please try again in a moment.", true);
    if (!mine.length) {
      const { data: g } = await sb.from("family_members").select("family_id").eq("profile_id", uid).eq("member_role", "guardian").limit(1);
      if (g && g.length) return show("parentView");
      return notice("Not linked to a learner", "This account isn't set up as a learner. Ask your parent to make your login.", true);
    }
    student = mine[0];
    $("hello").textContent = `Hello, ${student.display_name}!`;
    show("spaceView");
    await Promise.all([loadReflections(), loadMastery(), loadAssessments()]);
  }

  function boot() {
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || !window.supabase) {
      return notice("Learner sign-in isn't available here", "Open Zivora from its web address to sign in.", false);
    }
    sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    start().catch(() => notice("Something went wrong", "Please try again in a moment.", true));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
