// Teacher home (teacher portal, part one): a menu of sections, "Today" with
// what is waiting for the teacher, "My students" one learner at a time, and
// "My account". It reads only what the teacher can already read (the same
// server routes and database rules as the review cards) and adds no tables.
// The existing cards (check-ins, tutor sessions, skills, pathways, reports,
// messages, timetable) are moved into their own sections, unchanged.
// Text from the AI, a child or a parent is set with textContent.
(function () {
  const core = () => window.ZivoraTeacherHomeCore;
  const kids = () => window.ZivoraChildrenCore;
  const tz = "Asia/Karachi";
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const day = d => (d ? new Date(String(d).length === 10 ? d + "T12:00:00" : d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: tz }) : "");
  function el(tag, attrs = {}, children = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === "text") n.textContent = v; else n.setAttribute(k, v); }
    for (const c of children) if (c) n.append(c);
    return n;
  }
  const line = (text, attrs = {}) => el("p", { style: "margin:3px 0", text, ...attrs });
  const empty = text => el("p", { class: "empty", style: "margin:3px 0", text });
  const block = (title, children) => el("div", { class: "note" }, [el("h3", { style: "margin:0 0 6px;font-size:15px", text: title }), ...children]);

  // Sections, in menu order. `card` is the id of an existing card moved in.
  const SECTIONS = [
    ["home", "Home"], ["students", "My students"], ["checkins", "Check-ins", "aiCheckInsCard"],
    ["tutor", "Tutor sessions", "tutorSessionsCard"], ["skills", "Skills and mastery", "masteryCard"],
    ["support", "Support plans", "supportPlansCard"], ["journal", "Observation journal", "journalCard"], ["projects", "Learners' projects", "learnerWorkCard"], ["notes", "Notes for learners", "learnerNotesCard"], ["attendance", "Attendance", "attendanceCard"], ["quran", "Quran", "quranCard"],
    ["plans", "Pathways and lessons", "pathwaysCard"], ["library", "Resource library", "resourcesCard"], ["curriculum", "Curriculum map", "curriculumMapCard"], ["workload", "My workload", "workloadCard"], ["assistant", "AI assistant", "assistantCard"], ["development", "My development", "developmentCard"], ["reports", "Reports", "progressReportsCard"],
    ["messages", "Messages", "familyMessages"], ["timetable", "Timetable", "myTimetable"], ["account", "My account"]
  ];
  const CHECKIN = { in_progress: "in progress", awaiting_review: "waiting for your review", approved: "approved", discarded: "discarded" };

  let sb = null, getToken = null, host = null, menu = null, data = null, picked = null;
  const sections = {};

  async function api(path) {
    const t = getToken ? await getToken() : null;
    const r = await fetch(path, { headers: t ? { Authorization: "Bearer " + t } : {} });
    if (!r.ok) throw new Error("load");
    return r.json();
  }
  const quiet = p => p.catch(() => null);
  const addDaysLocal = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);

  async function load() {
    const uid = (await sb.auth.getSession()).data.session?.user?.id;
    const t = today();
    const [a, p, m, ts, msg, slots, groups, hol, plans, steps, journal] = await Promise.all([
      quiet(api("/api/assessments/review")), quiet(api("/api/plans/review")), quiet(api("/api/mastery/review")), quiet(api("/api/tutor-sessions/review")),
      sb.from("family_messages").select("student_id,author_id,author_role,author_name,kind,created_at").order("created_at", { ascending: false }).limit(300),
      sb.from("timetable_slots").select("id,group_id,subject,weekday,starts_at,minutes").eq("teacher_profile_id", uid || ""),
      sb.from("class_groups").select("id,name"),
      sb.from("holidays").select("name,starts_on,ends_on").gte("ends_on", t).order("starts_on").limit(5),
      sb.from("support_plans").select("id,student_id,subject,skill,gap,plan,follow_up_on,status,outcome,created_at,closed_at").limit(300),
      sb.from("support_plan_steps").select("plan_id,student_id,kind,body,created_at").limit(1000),
      sb.from("journal_entries").select("student_id,area,observed_on,what_happened,interpretation,author_name,created_at").order("observed_on", { ascending: false }).limit(300)
    ]);
    // Attendance for the learners table on Home (035); the database returns only the teacher's own learners.
    const att = await quiet(Promise.resolve(sb.from("attendance_records").select("student_id,on_date,status").gte("on_date", addDaysLocal(t, -29)).limit(3000)));
    data = {
      today: t, me: uid,
      learners: (a?.learners || []).filter(l => l.canReview),
      checkIns: a?.checkIns || [], pathways: p?.pathways || [], lessons: p?.lessons || [], reports: p?.reports || [],
      skills: m?.skills || [], observations: m?.observations || [], sessions: ts?.sessions || [],
      messages: msg.data || [], slots: slots.data || [], groups: groups.data || [], holidays: hol.data || [],
      plans: plans.data || [], steps: steps.data || [], journal: journal.data || [], decisions: m?.decisions || [], requests: a?.requests || [],
      attendance: (att && att.data) || []
    };
    return data;
  }

  function open(name) {
    if (!menu) return;   // not arranged yet
    if (!sections[name]) name = "home";
    for (const [key, node] of Object.entries(sections)) node.hidden = key !== name;
    for (const b of menu.querySelectorAll("button")) {
      const on = b.dataset.menu === name;
      b.className = on ? "" : "light";
      if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    }
    if (location.hash !== "#" + name) history.replaceState(null, "", "#" + name);
    if (name === "home" || name === "students") refresh(name);
    window.scrollTo(0, 0);
  }

  async function refresh(name) {
    try { await load(); } catch { /* keep what was shown */ }
    if (!data) return;
    if (name === "home") renderHome(); else renderStudents();
  }

  // ---------- Home ----------
  function renderHome() {
    const box = document.getElementById("teacherToday");
    if (!box) return;
    const c = core();
    const items = c.todayList(data);
    const list = items.length
      ? items.map(i => {
        const b = el("button", { type: "button", class: "light", "data-today": i.kind, style: "display:block;width:100%;text-align:left;margin:4px 0;font-weight:500" , text: i.text });
        b.addEventListener("click", () => { if (i.section === "home") document.getElementById("wellbeingAlerts")?.scrollIntoView(); else open(i.section); });
        return b;
      })
      : [empty("Nothing is waiting for you right now.")];
    const ses = c.sessionsOn(data.today, data.slots, data.groups, data.holidays);
    const teach = ses.holiday ? [line("No sessions today: " + ses.holiday + ".")]
      : ses.sessions.length ? ses.sessions.map(s => line(`${s.time} · ${s.subject}, ${s.group}`, { "data-today-session": "" }))
        : [empty("No class sessions on your timetable today.")];
    renderGlance(items);
    renderLearners(items);
    box.replaceChildren(
      el("div", { class: "sectionhead" }, [el("h2", { text: "Today" }), el("span", { class: "tagline", text: c.DAYS[c.weekdayOf(data.today)] + " " + day(data.today) })]),
      el("p", { class: "sub", style: "margin:0 0 6px", text: "What is waiting for you, worked out from your learners' records. Tap a line to open it." }),
      el("div", { id: "todayItems" }, list),
      el("h3", { style: "margin:14px 0 4px;font-size:15px", text: "Your sessions today" }),
      ...teach,
      el("p", { class: "sub", style: "margin:10px 0 0", text: `${data.learners.length} learner${data.learners.length === 1 ? "" : "s"} assigned to you.` })
    );
  }

  // Four counts at a glance above Today. Each opens its section.
  function renderGlance(items) {
    const box = document.getElementById("teacherGlance");
    if (!box) return;
    const n = kinds => items.filter(i => kinds.includes(i.kind)).length;
    const tiles = [
      ["Check-ins to review", n(["checkin"]), "checkins", "#f2795b"],
      ["Reports to approve", n(["report"]), "reports", "#8a6ee0"],
      ["Family messages", n(["message"]), "messages", "#f4b740"],
      ["Plans and lessons", n(["pathway", "lesson"]), "plans", "#2fa588"]
    ];
    box.replaceChildren(...tiles.map(([label, count, section, colour]) => {
      const b = el("button", { type: "button", class: "tile", "data-glance": section, style: `border-top-color:${colour}`, "aria-label": `${label}: ${count}` },
        [el("span", { class: "sub", text: label }), el("strong", { text: String(count) })]);
      b.addEventListener("click", () => open(section));
      return b;
    }));
  }

  // My learners at a glance, A to Z (never ranked): attendance over the last
  // 30 days, what is waiting, the last tutor session and open support plans.
  function renderLearners(items) {
    const box = document.getElementById("teacherLearners");
    if (!box) return;
    const ls = (data.learners || []).slice().sort((a, b) => String(a.name).localeCompare(String(b.name)));
    if (!ls.length) { box.hidden = true; return; }
    box.hidden = false;
    const charts = window.ZivoraCharts;
    const COL = ["#2b63c6", "#f4b740", "#e2665a", "#8a6ee0"];
    const rows = ls.map(l => {
      const a = { present: 0, late: 0, absent: 0, excused: 0 };
      for (const r of data.attendance || []) if (r.student_id === l.id && a[r.status] != null) a[r.status]++;
      const total = a.present + a.late + a.absent + a.excused;
      const attText = total ? `${a.present} present, ${a.late} late, ${a.absent} absent` + (a.excused ? `, ${a.excused} excused` : "") : "Not marked yet";
      const attCell = el("td", {}, [
        total && charts ? charts.stacked([a.present, a.late, a.absent, a.excused], COL, { width: 140, height: 12, label: attText }) : null,
        el("span", { class: "sub", text: attText })]);
      const waiting = items.filter(i => i.student_id === l.id).length;
      const last = (data.sessions || []).filter(x => x.student_id === l.id).sort((x, y) => String(y.started_at).localeCompare(String(x.started_at)))[0];
      const plans = (data.plans || []).filter(x => x.student_id === l.id && x.status === "open").length;
      return el("tr", { "data-learner-row": l.name }, [
        el("td", {}, [el("strong", { text: l.name })]), attCell,
        el("td", { text: waiting ? String(waiting) : "Nothing" }),
        el("td", { text: last ? `${day(last.started_at)}, ${last.subject}` : "None yet" }),
        el("td", { text: plans ? `${plans} open` : "None" })
      ]);
    });
    box.replaceChildren(
      el("div", { class: "sectionhead" }, [el("h2", { text: "My learners" }), el("span", { class: "tagline", text: "A to Z, never ranked" })]),
      el("div", { class: "tablewrap" }, [el("table", {}, [
        el("tr", {}, ["Learner", "Attendance, 30 days", "Waiting for you", "Last tutor session", "Support plans"].map(h => el("th", { text: h }))),
        ...rows])])
    );
  }

  // ---------- My students ----------
  function renderStudents() {
    const box = document.getElementById("myStudents");
    if (!box) return;
    const ls = data.learners;
    if (!ls.length) { box.replaceChildren(el("h2", { text: "My students" }), empty("No learners are assigned to you yet.")); return; }
    if (!picked || !ls.some(l => l.id === picked)) picked = ls[0].id;
    const tabs = el("div", { role: "tablist", "aria-label": "Choose a learner", style: "display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 10px" });
    for (const l of ls) {
      const b = el("button", { type: "button", role: "tab", "data-student-tab": l.name, class: l.id === picked ? "" : "light", "aria-selected": String(l.id === picked), text: l.name });
      b.addEventListener("click", () => { picked = l.id; renderStudents(); });
      tabs.append(b);
    }
    box.replaceChildren(
      el("h2", { text: "My students" }),
      el("p", { class: "sub", style: "margin:0", text: "One learner at a time, from their own records. Learners are never compared with each other." }),
      tabs, studentView(core().profile(picked, data)));
  }

  function studentView(p) {
    if (!p) return empty("Choose a learner.");
    const wrap = el("div", { "data-student-profile": p.name });
    const facts = [p.age != null ? `Age ${p.age}` : "Birth date not set", p.optional.length ? "Also takes " + p.optional.join(", ") : ""].filter(Boolean).join(" · ");
    wrap.append(el("p", { style: "margin:0 0 8px", text: facts }));
    wrap.append(block("Waiting for you", p.waiting.length ? p.waiting.map(w => {
      const b = el("button", { type: "button", class: "light", style: "display:block;margin:3px 0;text-align:left;font-weight:500", text: w.text });
      b.addEventListener("click", () => open(w.section === "home" ? "home" : w.section));
      return b;
    }) : [empty("Nothing waiting about " + p.name + ".")]));
    const k = kids();
    if (k) {
      const rows = k.subjectRows(p.skills, p.optional).map(r => el("div", { "data-student-subject": r.subject, style: "display:flex;justify-content:space-between;gap:12px;padding:4px 0;border-bottom:1px solid var(--line);flex-wrap:wrap" },
        [el("strong", { text: r.subject }), el("span", { class: r.skills ? "" : "sub", text: r.label + (r.help ? " · " + r.help : "") })]));
      wrap.append(block("Progress by subject", rows));
      // Stages and the way to O Level (046): the teacher sets and confirms stages here.
      if (window.ZivoraLevels) {
        const lh = el("div", { "data-levels-host": p.name });
        wrap.append(lh);
        window.ZivoraLevels.mount(lh, { getToken, studentId: p.id, name: p.name }).catch(() => {});
      }
      const look = k.attention(p.skills, data.today);
      wrap.append(block("Skills worth a look", look.length ? look.map(x => line(`${x.subject}: ${x.skill}. ${x.why}.`)) : [empty("Nothing flagged.")]));
    }
    wrap.append(block("Recent check-ins", p.checkIns.length ? p.checkIns.map(c => line(`${day(c.finished_at || c.started_at)} · ${c.subject} · ${CHECKIN[c.status] || c.status}`)) : [empty("No check-ins yet.")]));
    wrap.append(block("Recent tutor sessions", p.sessions.length ? p.sessions.map(s => line(`${day(s.started_at)} · ${s.subject}` + (s.next_step ? ". Next step: " + s.next_step : ""))) : [empty("No tutor sessions yet.")]));
    wrap.append(block("Pathways", p.pathways.length ? p.pathways.map(x => line(`${x.subject}: version ${x.version}, ${x.status === "approved" ? "active programme" : "draft waiting for you"}`)) : [empty("No pathway yet.")]));
    wrap.append(block("Your observations", p.observations.length ? p.observations.map(o => line(`${day(o.observed_on)} · ${o.subject || ""}: ${o.objective || ""}` + (o.note ? ". " + o.note : ""))) : [empty("None recorded yet. Add one in Skills and mastery.")]));
    wrap.append(block("Support plans", p.plans.length ? p.plans.map(x => line(`${x.subject}${x.skill ? ": " + x.skill : ""}. ${x.gap}` + (x.follow_up_on ? `. Follow up ${day(x.follow_up_on)}` : ""))) : [empty("No open support plan.")]));
    wrap.append(block("Journal", p.journal.length ? p.journal.map(j => line(`${day(j.observed_on)} · ${j.area}: ${j.what_happened}`)) : [empty("No journal notes yet.")]));
    wrap.append(block("Latest report", p.report ? [line(`${p.report.kind === "monthly" ? "Monthly" : "Weekly"}, ${day(p.report.period_start)} to ${day(p.report.period_end)}` + (p.report.teacher_comment ? ", with your comment" : ", no comment from you yet"))] : [empty("No report yet.")]));
    const tl = el("details", { "data-timeline": p.name }, [el("summary", { text: `Learning timeline (${p.timeline.length} events)` })]);
    for (const e of p.timeline) tl.append(line(`${day(e.at)} · ${e.text}`, { "data-timeline-event": e.kind }));
    if (!p.timeline.length) tl.append(empty("Nothing recorded yet."));
    wrap.append(block("Learning timeline", [el("p", { class: "sub", style: "margin:0 0 4px", text: "Lessons, check-ins, tutor sessions, observations, journal notes, support plans, pathway changes and mastery decisions, newest first." }), tl]));
    return wrap;
  }

  // ---------- My account ----------
  function accountView(name) {
    const p1 = el("input", { type: "password", autocomplete: "new-password", id: "teacherNewPassword", "aria-label": "New password" });
    const p2 = el("input", { type: "password", autocomplete: "new-password", id: "teacherNewPassword2", "aria-label": "New password again" });
    const msg = el("p", { class: "msg", role: "status" });
    const save = el("button", { type: "submit", id: "teacherSavePassword", text: "Change password" });
    const form = el("form", {}, [el("label", { for: "teacherNewPassword", text: "New password (8 or more characters)" }), p1, el("label", { for: "teacherNewPassword2", text: "New password again" }), p2, el("p", { style: "margin:12px 0 0" }, [save]), msg]);
    form.addEventListener("submit", async e => {
      e.preventDefault();
      msg.style.color = "";
      if (p1.value.length < 8) { msg.textContent = "Use 8 or more characters."; return; }
      if (p1.value !== p2.value) { msg.textContent = "The two passwords don't match."; return; }
      save.disabled = true;
      const { error } = await sb.auth.updateUser({ password: p1.value });
      save.disabled = false;
      p1.value = ""; p2.value = "";
      if (error) { msg.textContent = "Could not change the password. Please try again."; return; }
      msg.style.color = "var(--green)";
      msg.textContent = "Password changed.";
    });
    return el("section", { class: "card", id: "teacherAccount" }, [
      el("h2", { text: "My account" }),
      line(name ? "Signed in as " + name + "." : "Signed in."),
      el("p", { class: "sub", text: "Your learners are assigned by the academy. Ask the Zivora administrator to add or remove a learner." }),
      form
    ]);
  }

  // Build the menu and sections, and move the cards already on the page into them.
  async function arrange(target, supabase, tokenGetter) {
    host = target; sb = supabase; getToken = tokenGetter; data = null;
    for (const k of Object.keys(sections)) delete sections[k];
    if (!host || !sb || !core()) return;
    const uid = (await sb.auth.getSession()).data.session?.user?.id;
    const { data: me } = await sb.from("profiles").select("display_name").eq("id", uid || "").maybeSingle();
    const cards = {};
    for (const [, , id] of SECTIONS) if (id) cards[id] = document.getElementById(id);
    const notices = document.getElementById("academyNotices"), alerts = document.getElementById("wellbeingAlerts");
    for (const [key, label, id] of SECTIONS) {
      if (id && !cards[id]) continue;
      const s = el("section", { "data-teacher-section": key, "aria-label": label });
      if (key === "home") {
        if (notices) s.append(notices);
        if (alerts) s.append(alerts);
        s.append(el("div", { id: "teacherGlance", class: "glance" }));
        s.append(el("section", { class: "card", id: "teacherToday" }, [empty("Loading…")]));
        s.append(el("section", { class: "card", id: "teacherLearners", hidden: "" }));
      } else if (key === "students") s.append(el("section", { class: "card", id: "myStudents" }, [empty("Loading…")]));
      else if (key === "account") s.append(accountView(me?.display_name));
      else s.append(cards[id]);
      sections[key] = s;
    }
    // Anything else a card module added stays visible on Home, under Today.
    const leftovers = [...host.children];
    host.replaceChildren(...Object.values(sections));
    for (const n of leftovers) sections.home.append(n);

    menu = document.getElementById("teacherMenu");
    menu.replaceChildren(...Object.keys(sections).map(key => {
      const b = el("button", { type: "button", "data-menu": key, text: SECTIONS.find(x => x[0] === key)[1] });
      b.addEventListener("click", () => open(key));
      return b;
    }));
    menu.hidden = false;
    open((location.hash || "").slice(1) || "home");
  }

  window.ZivoraTeacherHome = { arrange, open };
})();
