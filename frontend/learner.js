// Zivora learner space: a child signs in with the username and password their
// parent made, sees their own reflections and skills, and takes check-ins
// with the AI. Assessment results are for parents and are never shown here.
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
    student = null; checkIn = null;
    $("checkInChat").hidden = true; $("checkInPick").hidden = false;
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

  // ---------- check-ins with the AI ----------
  // The server keeps the check-in and its marks; this page only ever gets the
  // questions and friendly replies. Results go to parents, not here.
  let checkIn = null;
  async function api(method, path, body) {
    const { data: { session } } = await sb.auth.getSession();
    const r = await fetch("/api/assessments" + path, {
      method,
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + (session ? session.access_token : "") },
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(data.error || "Something went wrong. Please try again."); e.status = r.status; throw e; }
    return data;
  }
  function addBubble(from, text) {
    if (!text) return;
    $("checkInMessages").append(el("div", "bubble " + from, text));
    $("checkInMessages").scrollTop = $("checkInMessages").scrollHeight;
  }
  function showPick() {
    checkIn = null;
    $("checkInChat").hidden = true;
    $("checkInPick").hidden = false;
    loadCheckIns();
  }
  function showChat(data) {
    checkIn = data;
    $("checkInPick").hidden = true;
    $("checkInChat").hidden = false;
    $("checkInMessages").replaceChildren();
    for (const m of data.messages) addBubble(m.from, m.text);
    setDone(data.done);
  }
  function setDone(done) {
    $("checkInForm").hidden = done;
    $("checkInDone").hidden = !done;
    if (!done) $("checkInAnswer").focus();
  }
  async function loadCheckIns() {
    const box = $("checkInSubjects"), msg = $("checkInMsg");
    msg.textContent = "";
    try {
      const { subjects } = await api("GET", "/mine");
      box.replaceChildren(...subjects.map(s => {
        const b = el("button", null, s.name);
        b.type = "button";
        b.dataset.subject = s.key;
        b.append(el("small", null, s.inProgress ? "Carry on where you stopped" : s.available ? s.topic : "Done for today. Come back tomorrow!"));
        b.disabled = !s.available;
        b.addEventListener("click", () => startCheckIn(s.key, b));
        return b;
      }));
    } catch (e) {
      box.replaceChildren(el("p", "muted", e.status === 503 ? "Check-ins aren't switched on yet." : "Check-ins couldn't load. Try again later."));
    }
  }
  async function startCheckIn(key, button) {
    const msg = $("checkInMsg");
    msg.textContent = "";
    button.disabled = true;
    try { showChat(await api("POST", "/start", { subject: key })); }
    catch (e) { msg.textContent = e.message; button.disabled = false; }
  }
  $("checkInForm").addEventListener("submit", async e => {
    e.preventDefault();
    const msg = $("checkInMsg"), btn = $("checkInSend"), box = $("checkInAnswer");
    const answer = box.value.trim();
    msg.textContent = "";
    if (!answer || !checkIn) return;
    btn.disabled = true;
    addBubble("me", answer);
    box.value = "";
    try {
      const r = await api("POST", "/" + checkIn.id + "/answer", { answer });
      addBubble("zivora", r.reply);
      addBubble("zivora", r.question);
      setDone(r.done);
    } catch (err) {
      $("checkInMessages").lastChild?.remove();
      box.value = answer;
      msg.textContent = err.message;
    } finally { btn.disabled = false; }
  });
  $("checkInPause").addEventListener("click", showPick);
  $("checkInBack").addEventListener("click", showPick);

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
    await Promise.all([loadReflections(), loadMastery(), loadCheckIns()]);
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
