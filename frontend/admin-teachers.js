// Teachers, for the academic coordinator (owner and academic admins) on the
// admin page. One row per teacher, in name order and never ranked: their
// learners, this week's class hours, work waiting on their learners, parent
// meetings, leave, their development entries and questions to the AI
// assistant, with a place to write feedback (migration 039). Everything is
// read with the admin's own database rights. Text people typed is set with
// textContent.
(function () {
  const $ = id => document.getElementById(id);
  const tz = "Asia/Karachi";
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const day = d => (d ? new Date(String(d).length === 10 ? d + "T12:00:00" : d).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");

  async function load({ sb, el }) {
    const host = $("teachersList");
    if (!host) return;
    const W = window.ZivoraWorkloadCore;
    const rows = async q => { const { data } = await q; return data || []; };
    const monthStart = today().slice(0, 8) + "01";
    const [profiles, links, students, slots, holidays, leave, checkins, reports, pathways, plans, meetings, dev, asked] = await Promise.all([
      rows(sb.from("profiles").select("id,display_name,role")),
      rows(sb.from("teacher_assignments").select("teacher_profile_id,student_id")),
      rows(sb.from("students").select("id,display_name,enrolment_status")),
      rows(sb.from("timetable_slots").select("teacher_profile_id,weekday,starts_at,minutes,subject,group_id")),
      rows(sb.from("holidays").select("name,starts_on,ends_on")),
      rows(sb.from("teacher_leave").select("teacher_profile_id,starts_on,ends_on,status")),
      rows(sb.from("ai_assessments").select("student_id").eq("status", "awaiting_review")),
      rows(sb.from("progress_reports").select("student_id").eq("status", "draft")),
      rows(sb.from("pathway_versions").select("student_id").eq("status", "draft")),
      rows(sb.from("support_plans").select("student_id").eq("status", "open")),
      rows(sb.from("teacher_meetings").select("teacher_profile_id,starts_at,status").eq("status", "scheduled")),
      rows(sb.from("teacher_development").select("teacher_profile_id,kind,title,hours,done_on,status,author_name,created_at").order("created_at", { ascending: false }).limit(1000)),
      rows(sb.from("teacher_assistant_requests").select("teacher_profile_id,student_id,question,created_at").gte("created_at", monthStart + "T00:00:00+05:00").order("created_at", { ascending: false }).limit(500))
    ]);
    const name = new Map(profiles.map(p => [p.id, p.display_name || "Unnamed"]));
    const learnerName = new Map(students.map(s => [s.id, s.display_name]));
    const ids = new Set([...profiles.filter(p => p.role === "teacher").map(p => p.id), ...links.map(l => l.teacher_profile_id), ...slots.map(s => s.teacher_profile_id).filter(Boolean)]);
    const teachers = [...ids].map(id => ({ id, name: name.get(id) || "Unnamed" })).sort((a, b) => a.name.localeCompare(b.name));
    const countFor = (list, kids) => list.filter(r => kids.has(r.student_id)).length;
    const monday = W ? W.weekStart(today()) : today();
    host.replaceChildren();
    if (!teachers.length) { host.append(el("p", { class: "empty", text: "No teachers yet. Make a teacher sign-up link above." })); return; }
    for (const t of teachers) {
      const kids = new Set(links.filter(l => l.teacher_profile_id === t.id).map(l => l.student_id));
      const myLeave = leave.filter(l => l.teacher_profile_id === t.id);
      const hours = W ? W.hours(W.week(monday, { slots: slots.filter(s => s.teacher_profile_id === t.id), holidays, leave: myLeave })) : { teaching: 0 };
      const waiting = countFor(checkins, kids) + countFor(reports, kids) + countFor(pathways, kids);
      const mine = dev.filter(d => d.teacher_profile_id === t.id);
      const trainingHours = mine.filter(d => d.kind === "training" && (d.done_on || d.created_at.slice(0, 10)) >= today().slice(0, 4) + "-01-01").reduce((a, d) => a + Number(d.hours || 0), 0);
      const qs = asked.filter(a => a.teacher_profile_id === t.id);
      const upcomingLeave = myLeave.filter(l => ["requested", "approved"].includes(l.status) && l.ends_on >= today());
      const facts = [
        `${kids.size} learner${kids.size === 1 ? "" : "s"}${kids.size ? ": " + [...kids].map(k => learnerName.get(k) || "a learner").join(", ") : ""}`,
        `${W ? W.asHours(hours.teaching) : "0 min"} of class sessions this week`,
        `${waiting} item${waiting === 1 ? "" : "s"} waiting on their review (check-ins, report drafts, pathway drafts)`,
        `${countFor(plans, kids)} open support plan${countFor(plans, kids) === 1 ? "" : "s"}`,
        `${meetings.filter(m => m.teacher_profile_id === t.id).length} parent meeting(s) booked`,
        upcomingLeave.length ? "Leave: " + upcomingLeave.map(l => `${day(l.starts_on)}${l.ends_on !== l.starts_on ? " to " + day(l.ends_on) : ""} (${l.status === "approved" ? "approved" : "waiting"})`).join(", ") : "No leave booked",
        `Development: ${mine.filter(d => d.kind === "goal" && d.status === "open").length} open goal(s), ${trainingHours} h training this year`,
        `${qs.length} question(s) to the AI assistant this month`
      ];
      const fb = el("textarea", { class: "field", rows: "2", maxlength: "4000", "aria-label": "Feedback for " + t.name, placeholder: "What went well, and one thing to try next" });
      const fbTitle = el("input", { type: "text", maxlength: "160", "aria-label": "Feedback title", placeholder: "Title, e.g. Fractions lesson on 23 Dec" });
      const send = el("button", { type: "button", "data-feedback-send": t.id, text: "Save feedback" });
      const msg = el("p", { class: "msg", role: "status" });
      send.addEventListener("click", async () => {
        if (!fbTitle.value.trim()) { msg.textContent = "Give the feedback a title."; return; }
        send.disabled = true; msg.textContent = "";
        const { error } = await sb.from("teacher_development").insert({ teacher_profile_id: t.id, kind: "feedback", title: fbTitle.value.trim(), body: fb.value.trim() || null });
        send.disabled = false;
        if (error) { msg.textContent = /someone else/.test(error.message) ? "Someone else writes feedback for you." : "Could not save the feedback. Please try again."; return; }
        await load({ sb, el });
        // Keep the teacher's row open, so the saved feedback shows straight away.
        const again = document.querySelector('#teachersList [data-teacher-row="' + t.id + '"]');
        if (again) again.open = true;
      });
      const devList = mine.slice(0, 8).map(d => el("p", { class: "sub", style: "margin:2px 0", text: `${day(d.created_at)} · ${d.kind === "self_assessment" ? "self-assessment" : d.kind}: ${d.title}${d.kind === "feedback" && d.author_name ? " (by " + d.author_name + ")" : ""}` }));
      const qList = qs.slice(0, 5).map(a => el("p", { class: "sub", style: "margin:2px 0", text: `${day(a.created_at)} · ${a.student_id ? (learnerName.get(a.student_id) || "a learner") + ": " : ""}${a.question.slice(0, 140)}` }));
      host.append(el("details", { "data-teacher-row": t.id, style: "border-top:1px solid var(--line);padding:10px 0" }, [
        el("summary", { text: t.name + " · " + facts[0].split(":")[0] }),
        ...facts.map(f => el("p", { style: "margin:3px 0", text: f })),
        ...(devList.length ? [el("p", { style: "margin:8px 0 2px;font-weight:600", text: "Development entries" }), ...devList] : []),
        ...(qList.length ? [el("p", { style: "margin:8px 0 2px;font-weight:600", text: "Questions to the AI assistant" }), ...qList] : []),
        el("p", { style: "margin:8px 0 2px;font-weight:600", text: "Feedback for " + t.name }),
        fbTitle, fb, el("div", { style: "margin-top:6px" }, [send]), msg
      ]));
    }
  }

  window.ZivoraAdminTeachers = { load };
})();
