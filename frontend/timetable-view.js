// "My timetable" on the teacher page: the sessions this account teaches
// (migration 019 lets a teacher read only their own slots and classes) and
// the next holidays. Read only.
(function () {
  const DAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const hhmm = t => String(t || "").slice(0, 5);
  const until = (start, minutes) => {
    const [h, m] = hhmm(start).split(":").map(Number); const t = h * 60 + m + Number(minutes || 0);
    return String(Math.floor(t / 60) % 24).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0");
  };
  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === "text") n.textContent = v; else n.setAttribute(k, v); }
    for (const c of kids) n.append(c);
    return n;
  }
  async function mount(host, sb) {
    const uid = (await sb.auth.getSession()).data.session?.user?.id;
    if (!uid) return;
    const today = new Date().toISOString().slice(0, 10);
    const [{ data: slots }, { data: groups }, { data: holidays }] = await Promise.all([
      sb.from("timetable_slots").select("id,group_id,subject,weekday,starts_at,minutes").eq("teacher_profile_id", uid),
      sb.from("class_groups").select("id,name"),
      sb.from("holidays").select("name,starts_on,ends_on").gte("ends_on", today).order("starts_on").limit(3)
    ]);
    const mine = (slots || []).slice().sort((a, b) => a.weekday - b.weekday || hhmm(a.starts_at).localeCompare(hhmm(b.starts_at)));
    if (!mine.length && !(holidays || []).length) return;
    const name = new Map((groups || []).map(g => [g.id, g.name]));
    const card = el("div", { class: "card", id: "myTimetable" }, [el("div", { class: "sectionhead" }, [el("h2", { text: "My timetable" })])]);
    if (mine.length) for (const t of mine) card.append(el("p", { "data-my-slot": t.id, style: "margin:2px 0", text: DAYS[t.weekday] + " " + hhmm(t.starts_at) + " to " + until(t.starts_at, t.minutes) + ": " + t.subject + ", " + (name.get(t.group_id) || "a class") }));
    else card.append(el("p", { class: "empty", text: "No sessions on your timetable yet." }));
    if ((holidays || []).length) card.append(el("p", { class: "sub", style: "margin:8px 0 0", text: "Next holidays: " + holidays.map(h => h.name + " (" + h.starts_on + (h.ends_on !== h.starts_on ? " to " + h.ends_on : "") + ")").join(", ") }));
    host.append(card);
  }
  window.ZivoraTimetable = { mount };
})();
