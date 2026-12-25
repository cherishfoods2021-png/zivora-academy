// Quran on the admin page (migrations 042 and 045): what the Quran-only
// teacher sent each child (feedback and tasks, and whether a task was ticked
// done), newest first, and each child's latest weekly Quran note. Read with
// the admin's own database rights. Text people typed is set with textContent.
(function () {
  const $ = id => document.getElementById(id);
  const day = d => new Date(String(d).length === 10 ? d + "T12:00:00" : d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

  async function load({ sb, el, students = [] }) {
    const host = $("quranAdminList");
    if (!host) return;
    const nameOf = new Map(students.map(s => [s.id, s.display_name]));
    const [notes, weekly] = await Promise.all([
      sb.from("learner_notes").select("id,student_id,kind,body,due_on,done_at,withdrawn,author_name,created_at").eq("subject", "Quran").order("created_at", { ascending: false }).limit(30),
      sb.from("quran_notes").select("student_id,week_start,session,read_text,next_target").eq("session", "reading").order("week_start", { ascending: false }).limit(60)
    ]);
    host.replaceChildren();
    if (weekly.error && notes.error) { host.append(el("p", { class: "empty", text: "The Quran records couldn't load." })); return; }
    const latest = new Map();
    for (const w of weekly.data || []) if (!latest.has(w.student_id)) latest.set(w.student_id, w);
    if (latest.size) {
      host.append(el("h3", { style: "margin:4px 0;font-size:15px", text: "Where each child is in their reading" }));
      for (const [id, w] of latest) host.append(el("p", { "data-quran-admin-now": nameOf.get(id) || "", style: "margin:2px 0", text: `${nameOf.get(id) || "A learner"}: ${w.read_text || "(not written)"}${w.next_target ? ". Next: " + w.next_target : ""} (week of ${day(w.week_start)})` }));
    }
    host.append(el("h3", { style: "margin:10px 0 4px;font-size:15px", text: "Feedback and tasks from the Quran teacher" }));
    const rows = notes.data || [];
    if (!rows.length) { host.append(el("p", { class: "empty", text: "Nothing sent yet." })); return; }
    for (const n of rows) {
      const status = n.withdrawn ? "taken back" : n.kind === "task" ? (n.done_at ? "ticked done " + day(n.done_at) : n.due_on ? "for " + day(n.due_on) + ", not ticked yet" : "not ticked yet") : "feedback";
      host.append(el("div", { "data-quran-admin-note": n.id, style: "border-top:1px solid var(--line);padding:8px 0" }, [
        el("strong", { text: `${nameOf.get(n.student_id) || "A learner"} · ${n.kind === "task" ? "Task" : "Feedback"}` }),
        el("span", { class: "sub", text: ` · ${day(n.created_at)} · ${n.author_name || "Teacher"} · ${status}` }),
        el("p", { style: "margin:4px 0;white-space:pre-wrap", text: n.body })]));
    }
  }
  window.ZivoraAdminQuran = { load };
})();
