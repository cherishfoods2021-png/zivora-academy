// Attendance (migration 035).
// - Teacher page: "Attendance". The learner's teacher picks a day (today or
//   up to 60 days back) and marks each of their learners present, late,
//   absent or excused, for the whole day or for each subject the timetable
//   has that day, with an optional short note. A mark can be changed later;
//   the change log keeps every version.
// - Parents read their own child's attendance in My children (lines()).
// Children don't see attendance. The database decides who reads and marks.
(function (root) {
  const STATUS = [["present", "Present"], ["late", "Late"], ["absent", "Absent"], ["excused", "Excused"]];
  const label = s => (STATUS.find(x => x[0] === s) || [s, s])[1];
  const karachiDay = (offset = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() - offset * 86400000));
  const weekdayOf = d => { const w = new Date(d + "T12:00:00Z").getUTCDay(); return w === 0 ? 7 : w; };
  const day = d => new Date(d + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "text") n.textContent = v; else if (k === "class") n.className = v; else n.setAttribute(k, v === true ? "" : v);
    }
    for (const c of [].concat(kids)) if (c) n.append(c);
    return n;
  }

  // Pure: the counts and the lines a parent sees for the last `days` days.
  function summary(records, today, days = 30) {
    const from = karachiDayFrom(today, days);
    const recent = (records || []).filter(r => r.on_date >= from && r.on_date <= today);
    const counts = { present: 0, late: 0, absent: 0, excused: 0 };
    for (const r of recent) if (counts[r.status] != null) counts[r.status]++;
    const lines = recent.filter(r => r.status !== "present")
      .sort((a, b) => b.on_date.localeCompare(a.on_date))
      .map(r => `${r.on_date} · ${r.subject === "Day" ? "the day" : r.subject}: ${label(r.status)}${r.note ? " (" + r.note + ")" : ""}`);
    return { counts, total: recent.length, lines };
  }
  function karachiDayFrom(today, days) {
    return new Date(Date.parse(today + "T12:00:00Z") - (days - 1) * 86400000).toISOString().slice(0, 10);
  }

  async function mountTeacher(host, sb, opts = {}) {
    const learners = (opts.learners || []).filter(l => l && l.id && l.canReview !== false);
    const card = el("section", { class: "card", id: "attendanceCard" }, [
      el("h2", { text: "Attendance" }),
      el("p", { class: "sub", text: "Mark each learner for the day, or for each subject on the timetable. Parents see it in My children; children don't." })]);
    host.append(card);
    if (!learners.length) { card.append(el("p", { class: "empty", text: "No learners assigned to you yet." })); return; }
    const date = el("input", { type: "date", class: "field", "aria-label": "Day", "data-attendance-day": true, max: karachiDay(), min: karachiDay(60), value: karachiDay() });
    const box = el("div");
    const msg = el("p", { class: "sub" });
    card.append(el("p", {}, [document.createTextNode("Day: "), date]), box, msg);
    date.addEventListener("change", load);

    async function load() {
      const d = date.value || karachiDay();
      const ids = learners.map(l => l.id);
      const [mem, slots, marks] = await Promise.all([
        sb.from("class_group_members").select("group_id,student_id").in("student_id", ids),
        sb.from("timetable_slots").select("group_id,subject,weekday,starts_at").eq("weekday", weekdayOf(d)),
        sb.from("attendance_records").select("id,student_id,subject,status,note").eq("on_date", d).in("student_id", ids)
      ]);
      if (marks.error) { box.replaceChildren(el("p", { class: "empty", text: "Attendance couldn't load." })); return; }
      const rows = [];
      for (const l of learners) {
        const groups = new Set((mem.data || []).filter(m => m.student_id === l.id).map(m => m.group_id));
        const subjects = [...new Set((slots.data || []).filter(s => groups.has(s.group_id)).sort((a, b) => String(a.starts_at).localeCompare(String(b.starts_at))).map(s => s.subject))];
        for (const subject of subjects.length ? subjects : ["Day"]) rows.push(row(l, subject, d, (marks.data || []).find(m => m.student_id === l.id && m.subject === subject)));
      }
      box.replaceChildren(...rows);
    }

    function row(l, subject, d, mark) {
      const note = el("input", { class: "field", maxlength: "300", placeholder: "Note (optional)", "aria-label": "Note", value: mark?.note || "" });
      const buttons = STATUS.map(([value, text]) => {
        const b = el("button", { type: "button", class: mark?.status === value ? "" : "secondary", "data-mark": value, "aria-pressed": String(mark?.status === value), text });
        b.addEventListener("click", async () => {
          msg.textContent = "";
          const n = note.value.trim().slice(0, 300) || null;
          const { error } = mark
            ? await sb.from("attendance_records").update({ status: value, note: n }).eq("id", mark.id)
            : await sb.from("attendance_records").insert({ student_id: l.id, on_date: d, subject, status: value, note: n });
          if (error) { msg.textContent = "That mark wasn't saved. Please try again."; return; }
          msg.textContent = `${l.name}: ${label(value)}${subject === "Day" ? "" : " in " + subject}, ${day(d)}.`;
          load();
        });
        return b;
      });
      return el("div", { class: "note", "data-attendance-row": l.name + "|" + subject }, [
        el("strong", { text: `${l.name}${subject === "Day" ? "" : " · " + subject}` }),
        el("span", { class: "sub", text: mark ? ` · marked ${label(mark.status).toLowerCase()}` : " · not marked yet" }),
        el("p", { style: "margin:6px 0" }, [...buttons.flatMap(b => [b, document.createTextNode(" ")]), note])]);
    }
    await load();
  }

  const api = { STATUS, summary, mountTeacher };
  root.ZivoraAttendance = api;
})(typeof window !== "undefined" ? window : globalThis);
