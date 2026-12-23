// My workload on the teacher page (migration 034): the teacher's week (class
// sessions, parent meetings), the check-ins they asked for and lessons still
// to teach, teaching hours for the week and the month, parent meetings, and
// leave requests. The database decides who reads and writes, and stamps who
// set up each meeting and asked for each leave. Hours are worked out on the
// page from the timetable (workload-core.js). Text people typed is set with
// textContent.
(function () {
  const W = () => window.ZivoraWorkloadCore;
  const tz = "Asia/Karachi";
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const day = d => (d ? new Date(String(d).length === 10 ? d + "T12:00:00" : d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : "");
  const when = iso => new Date(iso).toLocaleString("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const LEAVE = { requested: "Waiting for a decision", approved: "Approved", declined: "Declined", cancelled: "Cancelled" };
  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === "text") n.textContent = v; else n.setAttribute(k, v); }
    for (const c of kids) if (c) n.append(c);
    return n;
  }
  const field = (label, input) => el("label", { style: "display:block;margin:6px 0 0;font-weight:600" }, [document.createTextNode(label), input]);
  const msgLine = () => el("p", { class: "msg", role: "status" });
  const block = (title, kids) => el("div", { class: "note", style: "margin:10px 0" }, [el("h3", { style: "margin:0 0 6px;font-size:15px", text: title }), ...kids]);
  const empty = text => el("p", { class: "empty", style: "margin:3px 0", text });

  let sb = null, box = null, me = null, learners = [], monday = null, data = null;

  async function fetchAll() {
    const rows = async q => { const { data: d } = await q; return d || []; };
    const [slots, groups, holidays, meetings, leave, requests, lessons] = await Promise.all([
      rows(sb.from("timetable_slots").select("group_id,subject,weekday,starts_at,minutes").eq("teacher_profile_id", me)),
      rows(sb.from("class_groups").select("id,name")),
      rows(sb.from("holidays").select("name,starts_on,ends_on").order("starts_on")),
      rows(sb.from("teacher_meetings").select("id,student_id,starts_at,minutes,title,notes,status,outcome,teacher_profile_id").eq("teacher_profile_id", me).order("starts_at").limit(500)),
      rows(sb.from("teacher_leave").select("id,starts_on,ends_on,reason,status,decided_by_name,decision_note,created_at").eq("teacher_profile_id", me).order("starts_on", { ascending: false }).limit(100)),
      rows(sb.from("checkin_requests").select("id,student_id,subject,kind,created_at").eq("status", "open").eq("requested_by", me).limit(200)),
      rows(sb.from("lesson_plans").select("id,student_id,subject,unit,created_at").eq("status", "planned").limit(200))
    ]);
    const name = new Map(learners.map(l => [l.id, l.name]));
    for (const m of meetings) m.student_name = name.get(m.student_id) || "";
    data = { slots, groups, holidays, meetings, leave, requests, lessons, name };
  }

  function render() {
    const c = W();
    const days = c.week(monday, data);
    const h = c.hours(days);
    const t = today();
    const mStart = t.slice(0, 8) + "01";
    const mEnd = c.addDays(c.addDays(mStart, 32).slice(0, 8) + "01", -1);
    const monthMin = c.sessionMinutes(mStart, mEnd, data.slots, data.holidays, data.leave);
    const monthMeet = data.meetings.filter(m => m.status !== "cancelled" && c.localDay(m.starts_at) >= mStart && c.localDay(m.starts_at) <= mEnd).reduce((a, m) => a + (Number(m.minutes) || 0), 0);

    const prev = el("button", { type: "button", class: "light", "data-week-prev": "", text: "Earlier week" });
    const next = el("button", { type: "button", class: "light", "data-week-next": "", text: "Next week" });
    const now = el("button", { type: "button", class: "light", text: "This week" });
    prev.addEventListener("click", () => { monday = c.addDays(monday, -7); render(); });
    next.addEventListener("click", () => { monday = c.addDays(monday, 7); render(); });
    now.addEventListener("click", () => { monday = c.weekStart(today()); render(); });

    const hoursBox = el("div", { "data-workload-hours": "", style: "display:flex;gap:16px;flex-wrap:wrap" }, [
      el("p", { style: "margin:3px 0" }, [el("strong", { text: c.asHours(h.teaching) }), document.createTextNode(" of class sessions this week")]),
      el("p", { style: "margin:3px 0" }, [el("strong", { text: c.asHours(h.meetings) }), document.createTextNode(" of parent meetings")]),
      h.off ? el("p", { style: "margin:3px 0" }, [el("strong", { text: c.asHours(h.off) }), document.createTextNode(" off for a holiday or leave")]) : null,
      el("p", { class: "sub", style: "margin:3px 0", text: `This month: ${c.asHours(monthMin)} of class sessions and ${c.asHours(monthMeet)} of meetings.` })]);

    // A bar chart of the week: class sessions and parent meetings per day, in hours.
    const hoursChart = window.ZivoraCharts ? el("div", { "data-workload-chart": "", style: "margin:8px 0 4px" }, [
      window.ZivoraCharts.pairedBars(days.map(d => ({
        label: String(d.weekday).slice(0, 3),
        a: d.items.filter(i => i.kind === "session" && !i.off).reduce((n, i) => n + i.minutes, 0) / 60,
        b: d.items.filter(i => i.kind === "meeting").reduce((n, i) => n + i.minutes, 0) / 60
      })), { width: 560, height: 160, colours: ["#2b63c6", "#f4b740"], label: "Hours this week, class sessions and parent meetings: " + days.map(d => `${d.weekday} ${c.asHours(d.items.filter(i => !i.off).reduce((n, i) => n + i.minutes, 0))}`).join(", ") }),
      window.ZivoraCharts.legend([{ colour: "#2b63c6", label: "Class sessions" }, { colour: "#f4b740", label: "Parent meetings" }])
    ]) : null;
    const dayRows = days.map(d => {
      const row = el("div", { "data-workload-day": d.day, style: "padding:6px 0;border-bottom:1px solid #eee" }, [
        el("strong", { text: `${d.weekday} ${day(d.day).replace(/^\w+,? /, "")}` + (d.off ? ` · ${d.off.kind === "holiday" ? "Holiday: " + d.off.name : "On leave"}` : "") })]);
      if (!d.items.length) row.append(el("span", { class: "sub", text: " · nothing booked" }));
      for (const i of d.items) {
        row.append(el("p", { "data-workload-item": i.kind, style: "margin:2px 0" + (i.off ? ";text-decoration:line-through;opacity:.6" : ""),
          text: `${i.time} · ${i.minutes} min · ${i.kind === "meeting" ? "Meeting: " + i.title + (i.detail ? " (" + i.detail + "'s family)" : "") + (i.status === "done" ? ", held" : "") : i.title + (i.detail ? " (" + i.detail + ")" : "")}` }));
      }
      return row;
    });

    const asked = data.requests.map(r => el("p", { "data-workload-request": "", style: "margin:3px 0", text: `${data.name.get(r.student_id) || "A learner"} · ${r.subject} ${r.kind}, asked ${day(r.created_at)}` }));
    const toTeach = data.lessons.filter(l => data.name.has(l.student_id)).map(l => el("p", { style: "margin:3px 0", text: `${data.name.get(l.student_id)} · ${l.subject}${l.unit ? ": " + l.unit : ""}, planned ${day(l.created_at)}` }));

    box.replaceChildren(
      el("p", { style: "margin:0 0 6px;display:flex;gap:8px;flex-wrap:wrap;align-items:center" }, [el("strong", { "data-week-of": monday, text: "Week of " + day(monday) }), prev, now, next]),
      hoursBox,
      hoursChart,
      block("The week", dayRows),
      block("Check-ins you asked for, not yet taken", asked.length ? asked : [empty("None waiting.")]),
      block("Lessons planned, not yet taught", toTeach.length ? toTeach : [empty("None waiting.")]),
      meetingsBlock(),
      leaveBlock());
  }

  // ---------- parent meetings ----------
  function meetingsBlock() {
    const t = today();
    const who = el("select", { class: "field", "aria-label": "Learner" });
    for (const l of learners) who.append(el("option", { value: l.id, text: l.name }));
    const date = el("input", { class: "field", type: "date", "aria-label": "Meeting date", min: W().addDays(t, -30), style: "max-width:180px" });
    const time = el("input", { class: "field", type: "time", "aria-label": "Meeting time", value: "16:00", style: "max-width:140px" });
    const mins = el("input", { class: "field", type: "number", min: "5", max: "240", value: "30", "aria-label": "Minutes", style: "max-width:110px" });
    const title = el("input", { class: "field", maxlength: "160", "aria-label": "What it's about", placeholder: "e.g. Fractions progress" });
    const notes = el("textarea", { class: "field", rows: "2", maxlength: "2000", "aria-label": "Notes", placeholder: "What to talk about (the family can read this)" });
    const save = el("button", { type: "submit", text: "Add meeting" });
    const msg = msgLine();
    const form = el("form", { "data-new-meeting": "", style: "margin:8px 0" }, [field("Learner", who), field("Date", date), field("Time (Pakistan)", time), field("Minutes", mins), field("What it's about", title), field("Notes", notes),
      el("p", { style: "margin:8px 0 0" }, [save]), msg]);
    form.addEventListener("submit", async e => {
      e.preventDefault();
      if (!who.value) { msg.textContent = "You have no learners to meet about yet."; return; }
      if (!date.value || !time.value || !title.value.trim()) { msg.textContent = "Choose a date and time, and say what it's about."; return; }
      save.disabled = true; msg.textContent = "";
      const { error } = await sb.from("teacher_meetings").insert({ student_id: who.value, starts_at: `${date.value}T${time.value}:00+05:00`,
        minutes: Math.min(240, Math.max(5, Number(mins.value) || 30)), title: title.value.trim(), notes: notes.value.trim() || null });
      save.disabled = false;
      if (error) { msg.textContent = "Could not add the meeting. Please try again."; return; }
      await reload();
    });

    const open = data.meetings.filter(m => m.status === "scheduled");
    const held = data.meetings.filter(m => m.status === "done").slice(-5).reverse();
    const rows = open.map(m => {
      const row = el("div", { "data-meeting": m.id, style: "padding:6px 0;border-bottom:1px solid #eee" }, [
        el("strong", { text: `${when(m.starts_at)} · ${m.minutes} min · ${m.title}` }),
        el("p", { class: "sub", style: "margin:2px 0", text: `${m.student_name}'s family` + (new Date(m.starts_at) < new Date() ? ". This has passed: record how it went." : "") })]);
      if (m.notes) row.append(el("p", { style: "margin:2px 0;white-space:pre-wrap", text: m.notes }));
      const outcome = el("input", { class: "field", maxlength: "2000", "aria-label": "Outcome", placeholder: "What was agreed" });
      const done = el("button", { type: "button", class: "light", "data-meeting-done": "", text: "Mark as held" });
      const cancel = el("button", { type: "button", class: "light", "data-meeting-cancel": "", text: "Cancel meeting" });
      const msg2 = msgLine();
      done.addEventListener("click", async () => {
        if (!outcome.value.trim()) { msg2.textContent = "Say what was agreed."; return; }
        done.disabled = true;
        const { error } = await sb.from("teacher_meetings").update({ status: "done", outcome: outcome.value.trim() }).eq("id", m.id);
        if (error) { done.disabled = false; msg2.textContent = "Could not save it. Please try again."; return; }
        await reload();
      });
      cancel.addEventListener("click", async () => {
        cancel.disabled = true;
        const { error } = await sb.from("teacher_meetings").update({ status: "cancelled" }).eq("id", m.id);
        if (error) { cancel.disabled = false; msg2.textContent = "Could not cancel it. Please try again."; return; }
        await reload();
      });
      row.append(el("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin-top:4px" }, [outcome, done, cancel]), msg2);
      return row;
    });
    const past = held.map(m => el("p", { class: "sub", "data-meeting-held": m.id, style: "margin:3px 0", text: `${when(m.starts_at)} · ${m.title} (${m.student_name}): ${m.outcome}` }));
    return block("Parent meetings", [...(rows.length ? rows : [empty("No meetings booked.")]), ...(past.length ? [el("p", { style: "margin:8px 0 2px;font-weight:600", text: "Recently held" }), ...past] : []),
      el("details", {}, [el("summary", { text: "Set up a meeting" }), form]),
      el("p", { class: "sub", text: "The learner's parents see the meeting, its notes and what was agreed. Nothing is emailed." })]);
  }

  // ---------- leave ----------
  function leaveBlock() {
    const t = today();
    const from = el("input", { class: "field", type: "date", "aria-label": "First day of leave", min: t, style: "max-width:180px" });
    const to = el("input", { class: "field", type: "date", "aria-label": "Last day of leave", min: t, style: "max-width:180px" });
    const reason = el("input", { class: "field", maxlength: "500", "aria-label": "Reason", placeholder: "Optional, for example a family event. No medical detail is needed." });
    const save = el("button", { type: "submit", text: "Ask for leave" });
    const msg = msgLine();
    const form = el("form", { "data-new-leave": "", style: "margin:8px 0" }, [field("First day", from), field("Last day", to), field("Reason", reason), el("p", { style: "margin:8px 0 0" }, [save]), msg]);
    form.addEventListener("submit", async e => {
      e.preventDefault();
      if (!from.value || !to.value) { msg.textContent = "Choose the first and last day."; return; }
      if (to.value < from.value) { msg.textContent = "The last day can't be before the first."; return; }
      save.disabled = true; msg.textContent = "";
      const { error } = await sb.from("teacher_leave").insert({ starts_on: from.value, ends_on: to.value, reason: reason.value.trim() || null });
      save.disabled = false;
      if (error) { msg.textContent = "Could not send the request. Please try again."; return; }
      await reload();
    });
    const rows = data.leave.map(l => {
      const row = el("p", { "data-leave": l.status, style: "margin:3px 0;display:flex;gap:8px;flex-wrap:wrap;align-items:center" },
        [document.createTextNode(`${day(l.starts_on)}${l.ends_on !== l.starts_on ? " to " + day(l.ends_on) : ""} · ${LEAVE[l.status] || l.status}` +
          (l.decided_by_name && l.status !== "cancelled" ? ` by ${l.decided_by_name}` : "") + (l.decision_note ? `: ${l.decision_note}` : ""))]);
      if (l.status === "requested" || (l.status === "approved" && l.starts_on > t)) {
        const cancel = el("button", { type: "button", class: "light", "data-leave-cancel": "", text: l.status === "requested" ? "Withdraw" : "Cancel leave" });
        cancel.addEventListener("click", async () => {
          cancel.disabled = true;
          const { error } = await sb.from("teacher_leave").update({ status: "cancelled" }).eq("id", l.id);
          if (error) { cancel.disabled = false; return; }
          await reload();
        });
        row.append(cancel);
      }
      return row;
    });
    return block("Leave", [...(rows.length ? rows : [empty("No leave asked for.")]),
      el("details", {}, [el("summary", { text: "Ask for leave" }), form]),
      el("p", { class: "sub", text: "The academy's owner or academic coordinator decides. Approved leave takes those days off your teaching hours." })]);
  }

  async function reload() { await fetchAll(); render(); }

  async function mount(host, client, opts = {}) {
    if (!W()) return;
    sb = client; learners = opts.learners || [];
    const { data: { session } } = await sb.auth.getSession();
    me = session?.user?.id || null;
    monday = W().weekStart(today());
    const card = el("section", { class: "card", id: "workloadCard" }, [
      el("div", { class: "sectionhead" }, [el("h2", { style: "margin:0", text: "My workload" }), el("span", { class: "tagline", text: "Your week, meetings, leave and teaching hours" })])]);
    box = el("div", { "data-workload": "" });
    card.append(box);
    host.append(card);
    await reload();
  }

  window.ZivoraWorkload = { mount };
})();
