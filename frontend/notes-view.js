// Notes and small tasks from the teacher to a learner (learner portal part
// four, migration 032).
// - In the learner space, on My home: "Notes from my teacher". The child
//   reads their teacher's notes and ticks a task when they've done it. They
//   can't write back here: it goes one way, from the teacher.
// - On the teacher page: "Notes for learners". The learner's assigned
//   teacher writes a note or a small task (optional subject and due date) for
//   one learner, sees whether tasks are ticked, and can take a note back.
//   Words stay as written.
// The database (Row Level Security and a trigger) decides who may do what.
(function () {
  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "text") n.textContent = v;
      else if (k === "class") n.className = v;
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const c of [].concat(kids)) if (c) n.append(c);
    return n;
  }
  const day = iso => { const d = new Date(String(iso).length === 10 ? iso + "T12:00:00" : iso); return isNaN(d) ? "" : d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }); };

  // ---------- the learner's card ----------
  async function mountLearner(host, sb, student, opts = {}) {
    const list = el("div", { class: "list", id: "learnerNotes" });
    const card = el("section", { class: "card", id: "learnerNotesCard" }, [el("h2", { text: "Notes from my teacher" }), list]);
    host.replaceChildren(card);
    async function load() {
      const { data, error } = await sb.from("learner_notes").select("id,kind,body,subject,due_on,done_at,author_name,created_at")
        .eq("student_id", student.id).eq("withdrawn", false).order("created_at", { ascending: false }).limit(30);
      if (error) { card.hidden = true; return; }   // not set up yet (before migration 032)
      card.hidden = false;
      if (!data.length) { list.replaceChildren(el("p", { class: "muted", text: "When your teacher writes you a note or a small task, it shows here." })); return; }
      list.replaceChildren(...data.map(n => {
        const top = el("div", { class: "when", text: `${n.kind === "task" ? "📝 Task" : "💌 Note"} from ${n.author_name || "your teacher"}, ${day(n.created_at)}${n.subject ? " · " + n.subject : ""}${n.due_on ? " · for " + day(n.due_on) : ""}` });
        const item = el("div", { class: "item", "data-note": n.id }, [top, el("div", { style: "white-space:pre-wrap", text: n.body })]);
        if (n.kind === "task") {
          const b = el("button", { type: "button", class: n.done_at ? "light" : "", "data-note-done": n.id, text: n.done_at ? "✓ Done! (tap if not yet)" : "I did it ✓" });
          b.addEventListener("click", async () => {
            b.disabled = true;
            const { error: e } = await sb.from("learner_notes").update({ done_at: n.done_at ? null : new Date().toISOString() }).eq("id", n.id);
            b.disabled = false;
            if (!e) { await load(); if (opts.onChange) opts.onChange(); }
          });
          item.append(el("p", { class: "actions" }, [b]));
        }
        return item;
      }));
    }
    await load();
    return { reload: load };
  }

  // ---------- the teacher's card ----------
  async function mountTeacher(host, sb, opts = {}) {
    const learners = (opts.learners || []).filter(l => l && l.id && l.canReview !== false);
    // A Quran-only teacher (045) writes in one subject only, which the database also checks.
    const fixed = typeof opts.subject === "string" && opts.subject ? opts.subject : null;
    const card = el("section", { class: "card", id: "learnerNotesCard" }, [
      el("h2", { text: fixed ? `Feedback and tasks (${fixed})` : "Notes for learners" }),
      el("p", { class: "sub", text: fixed
        ? `Feedback or a small task (an assignment) for one child, about ${fixed}. They see it on their Zivora home and can tick a task done; their family and the Zivora admin see it too. They can't reply here.`
        : "A short note or a small task for one learner. They see it on their home screen and can tick a task; their family sees it too. They can't reply here." })]);
    host.append(card);
    if (!learners.length) { card.append(el("p", { class: "empty", text: "No learners assigned to you yet." })); return; }
    const who = el("select", { class: "field", "aria-label": "For which learner", "data-note-who": true }, learners.map(l => el("option", { value: l.id, text: l.name || "A learner" })));
    const kind = el("select", { class: "field", "aria-label": "Note or task", "data-note-kind": true }, [el("option", { value: "note", text: fixed ? "Feedback" : "A note" }), el("option", { value: "task", text: fixed ? "A task (assignment)" : "A small task" })]);
    const subject = el("input", { class: "field", maxlength: "60", "aria-label": "Subject (optional)", placeholder: "Subject (optional)", hidden: Boolean(fixed) });
    const due = el("input", { class: "field", type: "date", "aria-label": "Due date (tasks only)", hidden: true });
    const body = el("textarea", { class: "field", maxlength: "1000", "aria-label": "What to say", "data-note-body": true, style: "width:100%;min-height:70px", placeholder: "Write it as you'd say it to the child." });
    const send = el("button", { type: "button", "data-note-send": true, text: "Send to the learner" });
    const msg = el("span", { class: "sub" });
    const list = el("div");
    kind.addEventListener("change", () => { due.hidden = kind.value !== "task"; });
    card.append(el("div", { class: "note" }, [el("p", {}, [who, document.createTextNode(" "), kind, document.createTextNode(" "), subject, document.createTextNode(" "), due]), body, el("p", {}, [send, document.createTextNode(" "), msg])]), list);
    const nameOf = new Map(learners.map(l => [l.id, l.name || "A learner"]));

    send.addEventListener("click", async () => {
      msg.textContent = "";
      const text = body.value.trim();
      if (!text) { msg.textContent = "Write the note first."; return; }
      const row = { student_id: who.value, kind: kind.value, body: text.slice(0, 1000), subject: fixed || subject.value.trim().slice(0, 60) || null };
      if (kind.value === "task" && due.value) row.due_on = due.value;
      send.disabled = true;
      const { error } = await sb.from("learner_notes").insert(row);
      send.disabled = false;
      if (error) { msg.textContent = "It wasn't sent. Please try again."; return; }
      body.value = ""; subject.value = ""; due.value = "";
      msg.textContent = "Sent to " + nameOf.get(row.student_id) + ".";
      load();
    });

    async function load() {
      let q = sb.from("learner_notes").select("id,student_id,kind,body,subject,due_on,done_at,withdrawn,created_at")
        .in("student_id", learners.map(l => l.id));
      if (fixed) q = q.eq("subject", fixed);
      const { data, error } = await q.order("created_at", { ascending: false }).limit(100);
      if (error) { list.replaceChildren(el("p", { class: "empty", text: "Notes couldn't load." })); return; }
      if (!data.length) { list.replaceChildren(el("p", { class: "empty", text: "No notes yet." })); return; }
      list.replaceChildren(...data.map(n => {
        const status = n.withdrawn ? "taken back" : n.kind === "task" ? (n.done_at ? "ticked done " + day(n.done_at) : "not ticked yet") : "sent";
        const row = el("div", { class: "note", "data-teacher-note": n.id }, [
          el("strong", { text: `${nameOf.get(n.student_id) || "A learner"}: ${n.kind === "task" ? "task" : "note"}${n.subject ? " (" + n.subject + ")" : ""}` }),
          el("div", { class: "sub", text: `${day(n.created_at)}${n.due_on ? " · for " + day(n.due_on) : ""} · ${status}` }),
          el("p", { style: "white-space:pre-wrap;margin:4px 0", text: n.body })]);
        if (!n.withdrawn) {
          const back = el("button", { type: "button", class: "secondary", "data-note-withdraw": n.id, text: "Take back" });
          back.addEventListener("click", async () => {
            back.disabled = true;
            const { error: e } = await sb.from("learner_notes").update({ withdrawn: true }).eq("id", n.id);
            if (!e) load(); else back.disabled = false;
          });
          row.append(back);
        }
        return row;
      }));
    }
    await load();
  }

  window.ZivoraNotes = { mountLearner, mountTeacher };
})();
