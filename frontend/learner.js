// Zivora learner space: a child signs in with the username and password their
// parent made, learns with the AI tutor, sees their own reflections and skills, and takes check-ins
// with the AI. Assessment results and mastery labels are for parents and the
// teacher and are never shown here. The space opens on My home (learner
// portal part one): a Today list from /api/learner/today and the child's
// subjects, with a menu to Learn with Zivora, Check-ins and My journal.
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

  // ---------- voice (voice.js) ----------
  const V = window.ZivoraVoice || null;
  // A chat bubble. Zivora's have a button to hear them again; the child's
  // show a small microphone when they were spoken.
  function bubble(box, from, text, spoken) {
    if (!text) return;
    const b = el("div", "bubble " + from, text);
    b.dir = "auto";
    if (from === "me" && spoken) b.append(el("span", "spoken", "🎤"));
    if (from === "zivora" && V) {
      // "Listen": read this question or explanation aloud, in English or Urdu.
      const say = el("button", "say", "🔊 Listen");
      say.type = "button";
      say.title = "Listen to this";
      say.addEventListener("click", () => V.speak(text, { force: true }));
      b.append(say);
    }
    box.append(b);
    box.scrollTop = box.scrollHeight;
  }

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
    if (V) V.stopPlaying();
    await sb.auth.signOut();
    student = null; checkIn = null; tutor = null;
    $("tutorChat").hidden = true; $("tutorPick").hidden = false;
    $("checkInChat").hidden = true; $("checkInPick").hidden = false;
    $("learnerUsername").value = "";
    delete document.body.dataset.band;
    showSection("home");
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
      feeling,
      // Learning journal (part two): kept in the reflection's extra fields,
      // which the parent dashboard shows as the same record.
      extra: journalExtra()
    });
    btn.disabled = false;
    if (error) { msg.textContent = "Your reflection wasn't saved. Please try again."; return; }
    $("refLearned").value = ""; $("refChallenge").value = ""; $("refProud").value = ""; $("refExplore").value = "";
    msg.className = "msg ok";
    msg.textContent = "Saved! Well done for thinking about your learning.";
    loadReflections();
    loadAchievements();
  });
  function journalExtra() {
    const out = {};
    const proud = $("refProud").value.trim(), explore = $("refExplore").value.trim();
    if (proud) out.proud = proud.slice(0, 2000);
    if (explore) out.explore = explore.slice(0, 2000);
    return out;
  }

  async function loadReflections() {
    const list = $("reflectionList");
    const { data, error } = await sb.from("learner_reflections")
      .select("id,reflected_on,learned,challenge,feeling,extra,created_at")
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
      const x = r.extra || {};
      if (typeof x.proud === "string" && x.proud) item.append(el("div", null, "⭐ Proud of: " + x.proud));
      if (typeof x.explore === "string" && x.explore) item.append(el("div", null, "🔭 Next I want to explore: " + x.explore));
      return item;
    }));
  }


  // Worksheets, videos and exercises the teacher shared (migration 033).
  async function loadShared() {
    const list = $("sharedResources");
    if (!list || !window.ZivoraResources) return;
    const token = async () => (await sb.auth.getSession()).data.session?.access_token;
    const items = await window.ZivoraResources.sharedWith(sb, token, student.id).catch(() => null);
    if (!items) return emptyLine(list, "Couldn't load what your teacher shared.");
    if (!items.length) return emptyLine(list, "When your teacher shares a worksheet, video or exercise, it appears here.");
    list.replaceChildren(...items);
  }

  // ---------- My home and the menu (learner portal part one) ----------
  const H = window.ZivoraLearnerHomeCore;
  const SECTIONS = H ? H.SECTIONS : ["home", "learn", "checkins", "journal", "projects", "avatar", "island"];
  function sectionFromHash() {
    const h = location.hash.replace("#", "");
    return SECTIONS.includes(h) ? h : "home";
  }
  function showSection(name) {
    if (!SECTIONS.includes(name)) name = "home";
    for (const box of document.querySelectorAll("[data-section]")) box.hidden = box.dataset.section !== name;
    for (const b of document.querySelectorAll("#menu [data-go]")) {
      if (b.dataset.go === name) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    }
    try { history.replaceState(null, "", name === "home" ? location.pathname : "#" + name); } catch (_) { /* ignore */ }
  }
  for (const b of document.querySelectorAll("#menu [data-go]")) b.addEventListener("click", () => {
    showSection(b.dataset.go);
    if (b.dataset.go === "home") { loadHome(); loadAchievements(); if (notes) notes.reload(); }
    window.scrollTo(0, 0);
  });
  // A tap on Today or a subject: open that place, and for a subject start
  // (or carry on) learning it with Zivora.
  function go(target) {
    if (!target) return;
    showSection(target.section);
    if (!target.notes) window.scrollTo(0, 0);
    if (target.notes && $("learnerNotesCard")) $("learnerNotesCard").scrollIntoView({ behavior: "smooth" });
    if (target.section === "learn" && target.subject && !$("tutorPick").hidden) {
      const b = document.querySelector(`#tutorSubjects button[data-subject="${CSS.escape(target.subject)}"]`);
      if (b && !b.disabled) b.click();
    }
  }
  // An online class on one of its days (migrations 043, 044): its line and a
  // Join button, all day. The link is the class's Zoom or Google Meet link,
  // already checked by the database and the server; it opens in a new tab.
  function joinLine(l) {
    const box = el("div", "line");
    box.style.cssText = "padding:12px 18px;border-radius:11px;background:var(--sun);font-weight:550";
    box.dataset.joinClass = l.join.label;
    const text = el("p", null, l.text);
    text.style.margin = "0";
    const a = el("a", "joinbtn", "🎥 " + l.join.label);
    a.href = l.join.url; a.target = "_blank"; a.rel = "noopener noreferrer";
    a.dataset.join = "open";
    a.style.cssText = "display:inline-block;margin-top:6px;padding:10px 16px;border-radius:12px;background:var(--c1, #2b63c6);color:#fff;font-weight:700;text-decoration:none";
    box.append(text, a);
    return box;
  }
  async function loadHome() {
    const list = $("todayList"), msg = $("todayMsg");
    msg.textContent = "";
    $("welcome").textContent = H ? H.welcome(document.body.dataset.band || "middle", new Date().getHours()) : "";
    let today;
    try {
      const { data: { session } } = await sb.auth.getSession();
      const r = await fetch("/api/learner/today", { headers: { Authorization: "Bearer " + (session ? session.access_token : "") } });
      today = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(today.error || "");
    } catch (e) {
      list.replaceChildren();
      msg.textContent = "Your plan for today couldn't load. You can still pick something from the menu.";
      return;
    }
    const band = ["young", "middle", "older"].includes(today.band) ? today.band : "middle";
    document.body.dataset.band = band;
    $("welcome").textContent = H.welcome(band, new Date().getHours());
    const t = H.todayLines(today, band);
    list.replaceChildren(...t.lines.map(l => {
      if (l.join) return joinLine(l);
      if (!l.go) return el("p", "line", l.text);
      const b = el("button", null, l.text);
      b.type = "button";
      b.dataset.today = l.go.section;
      b.addEventListener("click", () => go(l.go));
      return b;
    }));
    if (t.empty) list.append(el("p", "muted", t.empty));
    $("todayHoliday").hidden = !t.holiday; $("todayHoliday").textContent = t.holiday || "";
    $("todayLeft").hidden = !t.left; $("todayLeft").textContent = t.left || "";
    $("homeSubjects").replaceChildren(...(today.subjects || []).map((s, i) => {
      const b = el("button", null, H.icon(s.name) + " " + s.name);
      b.type = "button";
      b.style.setProperty("--tile", `var(--c${(i % 6) + 1})`);
      b.dataset.homeSubject = s.key;
      if (s.hint) b.append(el("small", null, s.hint));
      b.addEventListener("click", () => go({ section: "learn", subject: s.key }));
      return b;
    }));
  }

  // My projects and portfolio (part three, projects-view.js).
  async function loadProjects() {
    if (!window.ZivoraProjects) return;
    await window.ZivoraProjects.mountLearner($("projectsHost"), sb, student).catch(() => {
      $("projectsHost").replaceChildren(el("p", "muted", "Your projects couldn't load. Try again later."));
    });
  }

  // Notes and small tasks from the teacher (part four, notes-view.js).
  let notes = null;
  async function loadNotes() {
    if (!window.ZivoraNotes) return;
    notes = await window.ZivoraNotes.mountLearner($("notesHost"), sb, student, { onChange: loadHome }).catch(() => null);
  }

  // My stages (046): the stage in each subject and a progress bar, nothing more.
  async function loadStages() {
    if (!window.ZivoraLevels) return;
    await window.ZivoraLevels.mountLearner($("stagesHost"), async () => (await sb.auth.getSession()).data.session?.access_token).catch(() => {});
  }

  // Effort badges (part two): earned for trying, exploring and reflecting.
  async function loadAchievements() {
    const list = $("badgeList"), next = $("badgeNext");
    try {
      const { data: { session } } = await sb.auth.getSession();
      const r = await fetch("/api/learner/achievements", { headers: { Authorization: "Bearer " + (session ? session.access_token : "") } });
      const a = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error();
      // Shared with My avatar, where each badge unlocks a reward.
      window.ZivoraLastAchievements = a;
      showPoints(a.points, a.counts);
      window.dispatchEvent(new CustomEvent("zivora:achievements", { detail: a }));
      list.replaceChildren(...(a.earned || []).map(b => { const n = el("span", "badge", b.icon + " " + b.title); n.dataset.badge = b.key; return n; }));
      if (!(a.earned || []).length) list.replaceChildren(el("p", "muted", "Your first badge is one chat with Zivora away!"));
      next.textContent = (a.next || []).length ? "Coming up: " + a.next.map(b => b.icon + " " + b.title).join(", ") : "You've earned every badge. Amazing! 🎉";
      // Rewards (character world phase 4): each badge unlocks something for the avatar.
      if ((a.earned || []).length && window.ZivoraAvatar) {
        const see = el("button", "light", "🎁 See what my badges unlocked");
        see.type = "button"; see.id = "seeRewards";
        see.addEventListener("click", () => { if (avatar) avatar.openRewards(); showSection("avatar"); window.scrollTo(0, 0); });
        list.append(see);
      }
      const soon = (a.next || [])[0];
      $("badgeProgress").replaceChildren(...(soon && soon.need ? [
        window.ZivoraCharts.progress(soon.have || 0, soon.need, { label: `${soon.title}: ${soon.have || 0} of ${soon.need}` }),
        el("p", "muted note", `${soon.icon} ${soon.have || 0} of ${soon.need} for your next badge`)
      ] : []));
      showWeek(a.week);
    } catch (_) {
      list.replaceChildren(el("p", "muted", "Your badges couldn't load. Try again later."));
      if ($("pointsBox")) $("pointsBox").hidden = true;
      next.textContent = "";
      $("badgeProgress").replaceChildren();
      $("weekCard").hidden = true;
    }
  }

  // Learning points: one running total from effort (chats, check-ins, journal,
  // days of learning), worked out on the server. Never marks, never compared.
  function showPoints(p, counts) {
    const box = $("pointsBox");
    if (!box || !p || typeof p.total !== "number") { if (box) box.hidden = true; return; }
    box.hidden = false;
    $("pointsTotal").textContent = String(p.total);
    $("pointsWeek").textContent = p.week > 0 ? `+${p.week} this week. Keep going!` : "Learn today to earn your first points this week!";
    const per = p.per || {}, c = counts || {}, n = (k, one, many) => { const v = Number(c[k]) || 0; return `${v} ${v === 1 ? one : many}`; };
    $("pointsList").replaceChildren(...[
      ["chats", "💬 Each chat you finish with Zivora", n("chats", "chat", "chats")],
      ["checkins", "✅ Each check-in you finish", n("checkins", "check-in", "check-ins")],
      ["reflections", "📔 Each journal entry", n("reflections", "entry", "entries")],
      ["days", "📅 Each day you learn", n("days", "day", "days")]
    ].map(([k, what, have]) => { const li = el("li", null, `${what}: ${per[k] || 0} points (you have ${have}, ${(p.parts || {})[k] || 0} points)`); li.dataset.points = k; return li; }));
  }

  // My learning week: how many chats, check-ins and journal entries on each of
  // the last seven days. Effort only, never marks or levels.
  function showWeek(week) {
    const card = $("weekCard");
    if (!Array.isArray(week) || !week.length || !window.ZivoraCharts) { card.hidden = true; return; }
    card.hidden = false;
    const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const items = week.map((d, i) => ({ label: i === week.length - 1 ? "Today" : names[d.weekday] || "", value: Number(d.count) || 0, colour: window.ZivoraCharts.colourFor(i + 1) }));
    const days = items.filter(d => d.value > 0).length;
    $("weekLine").textContent = days ? `You learned on ${days} ${days === 1 ? "day" : "days"} this week. Every chat counts!` : "Your week starts with one chat with Zivora!";
    const chart = window.ZivoraCharts.bars(items, { width: 760, height: 150, max: 3, label: "My learning week: " + items.map(d => `${d.label} ${d.value}`).join(", ") });
    $("weekChart").replaceChildren(chart);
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
  function addBubble(from, text, spoken) { bubble($("checkInMessages"), from, text, spoken); }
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
    for (const m of data.messages) addBubble(m.from, m.text, m.spoken);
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
        if (s.askedByTeacher && s.available) { b.dataset.asked = ""; b.append(el("small", null, "Your teacher asked for this one")); }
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
    try {
      const data = await api("POST", "/start", { subject: key });
      showChat(data);
      if (V) V.speak(data.messages.filter(m => m.from === "zivora").slice(-2).map(m => m.text).join(" "));
    }
    catch (e) { msg.textContent = e.message; button.disabled = false; }
  }
  $("checkInForm").addEventListener("submit", async e => {
    e.preventDefault();
    const msg = $("checkInMsg"), btn = $("checkInSend"), box = $("checkInAnswer");
    const answer = box.value.trim();
    msg.textContent = "";
    if (!answer || !checkIn) return;
    const spoken = checkInSpoken;
    btn.disabled = true;
    addBubble("me", answer, spoken);
    box.value = "";
    checkInSpoken = false;
    try {
      const r = await api("POST", "/" + checkIn.id + "/answer", { answer, via: spoken ? "voice" : "typed", lang: V ? V.lang() : "en" });
      addBubble("zivora", r.reply);
      addBubble("zivora", r.question);
      if (V) V.speak([r.reply, r.question].filter(Boolean).join(" "));
      setDone(r.done);
    } catch (err) {
      $("checkInMessages").lastChild?.remove();
      box.value = answer;
      checkInSpoken = spoken;
      msg.textContent = err.message;
    } finally { btn.disabled = false; }
  });
  // A spoken answer goes into the box first, so the child can check what
  // Zivora heard before sending it (check-in answers are marked).
  let checkInSpoken = false;
  if (V) V.attachMic($("checkInMic"), {
    onStatus: t => { $("checkInMsg").textContent = t; },
    onText: text => {
      $("checkInAnswer").value = text;
      checkInSpoken = true;
      $("checkInMsg").textContent = "Is that what you said? Fix it if you need to, then press Send.";
    }
  });
  $("checkInPause").addEventListener("click", showPick);
  $("checkInBack").addEventListener("click", showPick);

  // ---------- learning with the AI tutor ----------
  // The server loads what the tutor knows from this child's records and keeps
  // the conversation; this page only shows the messages.
  let tutor = null, tutorInfo = { pronunciation: false };
  const QUICK_LABELS = { another_way: "Explain another way", example: "Show me an example", try_alone: "Let me try alone", break: "I need a break" };
  // Spoken English only (docs/SPOKEN_ENGLISH.md).
  const SPOKEN_LABELS = { slowly: "Say it slowly", urdu_help: "Help in Urdu", new_scene: "New scene" };
  const isSpokenLesson = () => Boolean(tutor && tutor.subject === "Spoken English");
  async function tutorApi(method, path, body) {
    const { data: { session } } = await sb.auth.getSession();
    const r = await fetch("/api/tutor-sessions" + path, {
      method,
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + (session ? session.access_token : "") },
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(data.error || "Something went wrong. Please try again."); e.status = r.status; e.data = data; throw e; }
    return data;
  }
  function tutorBubble(from, text, spoken) { bubble($("tutorMessages"), from, text, spoken); }
  // An outside activity the tutor suggested (Curriculum Map). The title and
  // link come from Zivora's own list, never from the AI; only https links on
  // the map's hosts are shown, and they open in a new tab.
  const RESOURCE_HOSTS = ["www.khanacademy.org", "www.thenational.academy", "studio.code.org", "readtheory.org"];
  function resourceCard(r) {
    if (!r || !r.title) return;
    const box = $("tutorMessages");
    const card = el("div", "bubble zivora resource");
    card.dataset.tutorResource = r.id || "";
    card.append(el("strong", null, r.provider ? r.provider + ": " : ""), document.createTextNode(r.title));
    let ok = false;
    try { const u = new URL(r.url); ok = u.protocol === "https:" && RESOURCE_HOSTS.includes(u.hostname); } catch { ok = false; }
    if (ok) {
      const a = el("a", "btn light", "Open in a new tab");
      a.href = r.url; a.target = "_blank"; a.rel = "noopener noreferrer";
      card.append(el("br"), a, el("small", "muted", " Come back and tell Zivora what you found."));
    } else card.append(el("small", "muted", " Open your book at home for this."));
    box.append(card);
    box.scrollTop = box.scrollHeight;
  }
  // "Say it like me": Zivora's sentence to say back. Only the newest card
  // stays; the page sends its number (i), and the server reads the sentence
  // from the saved conversation.
  function sayItCard(line, i) {
    if (!line) return;
    const box = $("tutorMessages");
    for (const old of box.querySelectorAll(".sayit")) old.remove();
    const card = el("div", "sayit");
    card.dataset.sayIt = String(i);
    const hear = el("button", "light", "🔊 Hear it");
    hear.type = "button";
    hear.addEventListener("click", () => V && V.speak(line, { force: true }));
    const say = el("button", "mic", "🎤 Say it");
    say.type = "button";
    say.dataset.sayItMic = "";
    const actions = el("p", "actions");
    actions.append(hear, say);
    card.append(el("small", "muted", "Say it like me"), el("strong", "line", line), actions);
    box.append(card);
    box.scrollTop = box.scrollHeight;
    if (V) V.attachSayIt(say, { onStatus: t => { $("tutorMsg").textContent = t; }, onWav: blob => sendSayIt(blob, line, i) });
  }
  async function sendSayIt(blob, line, i) {
    const msg = $("tutorMsg");
    msg.textContent = "";
    if (!tutor) return;
    if (!tutorInfo.pronunciation) {
      // Pronunciation checks are off: send what Zivora heard as a spoken message.
      try { const text = await V.transcribe(blob); await sendTutor({ text, via: "voice" }, text, true); }
      catch (e) { msg.textContent = e.message; }
      return;
    }
    const { data: { session } } = await sb.auth.getSession();
    try {
      const r = await fetch("/api/tutor-sessions/" + tutor.id + "/say-it?msg=" + encodeURIComponent(i), {
        method: "POST", headers: { "Content-Type": "audio/wav", Authorization: "Bearer " + (session ? session.access_token : "") }, body: blob
      });
      const data = await r.json().catch(() => ({}));
      if (r.status === 503 && data.off) { tutorInfo.pronunciation = false; return sendSayIt(blob, line, i); }
      if (!r.ok) { msg.textContent = data.error || "Zivora couldn't check that. Please try again."; return; }
      tutorBubble("me", data.heard || line, true);
      tutorBubble("zivora", data.reply);
      if (V) V.speak(data.reply);
      if (data.say_it) sayItCard(data.say_it, data.i);
      if (data.done) tutorDone(true, data.next);
    } catch (_) { msg.textContent = "Zivora couldn't check that. Please try again."; }
  }
  function paintQuick() {
    for (const b of $("tutorQuick").children) b.hidden = Boolean(b.dataset.spokenOnly) && !isSpokenLesson();
  }
  function tutorDone(done, next) {
    $("tutorForm").hidden = done;
    $("tutorDone").hidden = !done;
    $("tutorNext").textContent = next || "";
    if (!done) $("tutorText").focus();
  }
  function showTutorChat(data) {
    tutor = data;
    $("tutorPick").hidden = true;
    $("tutorChat").hidden = false;
    $("tutorMessages").replaceChildren();
    for (const m of data.messages) { tutorBubble(m.from, m.text, m.spoken); if (m.resource) resourceCard(m.resource); }
    const lastSay = data.done ? null : [...data.messages].reverse().find(m => m.from === "zivora");
    if (lastSay && lastSay.say_it) sayItCard(lastSay.say_it, lastSay.i);
    paintQuick();
    tutorDone(data.done, data.next);
  }
  function showTutorPick() {
    tutor = null;
    $("tutorChat").hidden = true;
    $("tutorPick").hidden = false;
    $("tutorMessages").replaceChildren();
    loadTutor();
  }
  async function loadTutor() {
    const box = $("tutorSubjects"), msg = $("tutorMsg");
    msg.textContent = "";
    try {
      const data = await tutorApi("GET", "/mine");
      tutorInfo = { pronunciation: Boolean(data.pronunciation) };
      if (data.open) return showTutorChat(data.open);
      box.replaceChildren(...data.subjects.map(s => {
        const b = el("button", null, s.name);
        b.type = "button";
        b.dataset.subject = s.key;
        b.append(el("small", null, s.next ? "Next: " + s.next : s.hint));
        b.disabled = data.left <= 0;
        b.addEventListener("click", () => startTutor(s.key, b));
        return b;
      }));
      if (data.left <= 0) msg.textContent = "That's lots of learning for today! Come back tomorrow.";
    } catch (e) {
      box.replaceChildren(el("p", "muted", e.status === 503 ? "The tutor isn't switched on yet." : "The tutor couldn't load. Try again later."));
    }
  }
  async function startTutor(key, button) {
    const msg = $("tutorMsg");
    msg.textContent = "";
    button.disabled = true;
    try {
      const data = await tutorApi("POST", "/start", { subject: key });
      showTutorChat(data);
      const first = data.messages.filter(m => m.from === "zivora").pop();
      if (V && first) V.speak(first.text);
    }
    catch (e) { msg.textContent = e.message; button.disabled = false; }
  }
  async function sendTutor(body, shown, spoken) {
    const msg = $("tutorMsg"), btn = $("tutorSend");
    msg.textContent = "";
    if (!tutor) return false;
    btn.disabled = true;
    for (const b of $("tutorQuick").children) b.disabled = true;
    tutorBubble("me", shown, spoken);
    try {
      const r = await tutorApi("POST", "/" + tutor.id + "/message", { ...body, lang: V ? V.lang() : "en" });
      tutorBubble("zivora", r.reply);
      if (r.resource) resourceCard(r.resource);
      if (r.say_it) sayItCard(r.say_it, r.i);
      if (V) V.speak(r.reply);
      if (r.done) tutorDone(true, r.next);
      return true;
    } catch (err) {
      $("tutorMessages").lastChild?.remove();
      msg.textContent = err.message;
      if (err.status === 409 && err.data && err.data.done) showTutorChat(err.data);
      return false;
    } finally {
      btn.disabled = false;
      for (const b of $("tutorQuick").children) b.disabled = false;
    }
  }
  for (const [key, label] of [...Object.entries(QUICK_LABELS), ...Object.entries(SPOKEN_LABELS)]) {
    const b = el("button", null, label);
    b.type = "button";
    b.dataset.quick = key;
    if (SPOKEN_LABELS[key]) { b.dataset.spokenOnly = "1"; b.hidden = true; }
    b.addEventListener("click", () => sendTutor({ quick: key }, label));
    $("tutorQuick").append(b);
  }
  // In the tutor, what the child says is sent straight away, like talking.
  if (V) V.attachMic($("tutorMic"), {
    onStatus: t => { $("tutorMsg").textContent = t; },
    onText: async text => {
      if (!(await sendTutor({ text, via: "voice" }, text, true))) $("tutorText").value = text;
    }
  });
  $("tutorForm").addEventListener("submit", async e => {
    e.preventDefault();
    const box = $("tutorText"), text = box.value.trim();
    if (!text) return;
    box.value = "";
    if (!(await sendTutor({ text }, text))) box.value = text;
  });
  $("tutorFinish").addEventListener("click", async () => {
    if (!tutor) return;
    $("tutorFinish").disabled = true;
    try { showTutorChat(await tutorApi("POST", "/" + tutor.id + "/finish")); }
    catch (e) { $("tutorMsg").textContent = e.message; }
    finally { $("tutorFinish").disabled = false; }
  });
  $("tutorBack").addEventListener("click", showTutorPick);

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
    showChildNotice(uid);
    showSection(sectionFromHash());
    await Promise.all([loadHome(), loadTutor(), loadReflections(), loadCheckIns(), loadAchievements(), loadProjects(), loadNotes(), loadShared(), loadAvatar(), loadStages()]);
    loadIsland();
  }

  // My avatar (041): the child's own character, beside Hello and in My avatar.
  let avatar = null;
  async function loadAvatar() {
    if (!window.ZivoraAvatar) return;
    try { avatar = await window.ZivoraAvatar.mountLearner({ sb, student, host: $("avatarHost"), hello: $("helloAvatar"), buddy: $("buddyHost"), refreshAchievements: loadAchievements }); }
    catch (_) { $("avatarHost").replaceChildren(); }
  }

  // Zivora Island (character world, phase 3): the child's avatar and buddy
  // walk to a learning zone, which opens that subject in Learn with Zivora.
  function loadIsland() {
    if (!window.ZivoraIsland) return;
    window.ZivoraIsland.mount({
      host: $("islandHost"),
      getLook: () => (avatar && avatar.saved) || null,
      onZone: subject => go({ section: "learn", subject }),
      refreshAchievements: loadAchievements,
      who: student.id
    });
  }

  // A one-line, child-friendly privacy note the first time on this device.
  function showChildNotice(uid) {
    const P = window.ZivoraPrivacy;
    if (!P) return;
    const key = "zv-child-notice-" + P.VERSION + "-" + uid;
    try { if (localStorage.getItem(key)) return; } catch (_) { /* storage off: show it each time */ }
    $("childNoticeText").textContent = P.CHILD_TEXT;
    $("childNotice").hidden = false;
    $("childNoticeOk").onclick = () => {
      $("childNotice").hidden = true;
      try { localStorage.setItem(key, "1"); } catch (_) { /* ignore */ }
    };
  }

  function boot() {
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || !window.supabase) {
      return notice("Learner sign-in isn't available here", "Open Zivora from its web address to sign in.", false);
    }
    sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    if (V) {
      V.init(async () => { const { data: { session } } = await sb.auth.getSession(); return session ? session.access_token : ""; });
      V.attachSettings({ langButtons: [...document.querySelectorAll("#voiceBar [data-lang]")], readAloudBox: $("readAloud"), note: $("voiceNote") });
    } else $("voiceBar").hidden = true;
    start().catch(() => notice("Something went wrong", "Please try again in a moment.", true));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
