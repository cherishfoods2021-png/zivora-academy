// Messages between a learner's family and their teacher (migration 024), for
// the parent dashboard (Parent Dashboard tab) and the teacher page. One
// conversation per learner: messages and meeting requests, kept as written.
// The database decides who reads and writes (the learner's guardians and
// assigned teacher only) and stamps who wrote each message. In the app only:
// nothing is emailed. Text people typed is set with textContent.
(function () {
  const KIND = { message: "Message", meeting_request: "Meeting request" };
  const ROLE = { parent: "parent", teacher: "teacher", "parent and teacher": "parent and teacher" };
  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === "text") n.textContent = v; else n.setAttribute(k, v); }
    for (const c of kids) if (c) n.append(c);
    return n;
  }
  const when = t => new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  function messageRow(m) {
    const who = (m.author_name || "Someone") + (ROLE[m.author_role] ? " (" + ROLE[m.author_role] + ")" : "");
    return el("div", { "data-message": m.id, style: "padding:8px 0;border-bottom:1px solid #eee" }, [
      el("div", { class: "sub", text: `${when(m.created_at)} · ${who}` + (m.kind === "meeting_request" ? " · Meeting request" : "") }),
      el("div", { style: "white-space:pre-wrap;margin-top:2px", text: m.body })
    ]);
  }

  // learners: [{ id, display_name }]; note(learner) -> optional line under the name.
  async function render(host, sb, learners, opts) {
    const old = host.querySelector("#familyMessages");
    if (old) old.remove();
    if (!learners.length) return;
    const ids = learners.map(l => l.id);
    const { data, error } = await sb.from("family_messages").select("id,student_id,author_name,author_role,kind,body,created_at")
      .in("student_id", ids).order("created_at", { ascending: true }).limit(500);
    const card = el("section", { class: "card", id: "familyMessages", style: "margin-bottom:14px" }, [
      el("h2", { style: "margin:0 0 4px", text: opts.title }),
      el("p", { class: "sub", style: "margin:0 0 6px", text: opts.intro })
    ]);
    if (error) { card.append(el("p", { class: "empty", text: "Could not load messages. Please try again." })); host.prepend(card); return; }
    for (const l of learners) {
      const mine = (data || []).filter(m => m.student_id === l.id);
      const d = el("details", { "data-messages-for": l.display_name, style: "margin:8px 0" });
      if (learners.length === 1) d.open = true;
      d.append(el("summary", { text: `${l.display_name} · ${mine.length ? mine.length + " message" + (mine.length === 1 ? "" : "s") : "no messages yet"}` }));
      const note = opts.note && opts.note(l);
      if (note) d.append(el("p", { class: "sub", text: note }));
      const list = el("div", { "data-thread": l.display_name });
      for (const m of mine.slice(-50)) list.append(messageRow(m));
      const kind = el("select", { class: "field", "aria-label": "Kind of message", style: "max-width:200px" });
      for (const [v, t] of Object.entries(KIND)) kind.append(el("option", { value: v, text: t }));
      const body = el("textarea", { class: "field", rows: "3", maxlength: "4000", "aria-label": "Message about " + l.display_name, placeholder: opts.placeholder });
      const send = el("button", { class: "btn", type: "submit", text: "Send" });
      const msg = el("p", { class: "sub", style: "min-height:1.2em;margin:4px 0" });
      const form = el("form", { "data-message-form": l.display_name, style: "margin-top:8px" }, [kind, body, send, msg]);
      form.addEventListener("submit", async e => {
        e.preventDefault();
        const text = body.value.trim();
        if (!text) { msg.textContent = "Write something first."; return; }
        send.disabled = true; msg.textContent = "";
        const { data: row, error: err } = await sb.from("family_messages").insert({ student_id: l.id, kind: kind.value, body: text })
          .select("id,student_id,author_name,author_role,kind,body,created_at").single();
        send.disabled = false;
        if (err) { msg.textContent = "Could not send. Please try again."; return; }
        body.value = ""; kind.value = "message";
        list.append(messageRow(row));
        msg.textContent = "Sent.";
      });
      d.append(list, form);
      card.append(d);
    }
    host.prepend(card);
  }

  // Parent dashboard: the family's children, with their teacher noted.
  async function mountParent(host, sb, familyId) {
    if (!host || !sb || !familyId) return;
    const { data: kids } = await sb.from("students").select("id,display_name,enrolment_status").eq("family_id", familyId).order("created_at");
    const learners = (kids || []).filter(k => k.enrolment_status !== "withdrawn");
    const { data: links } = learners.length ? await sb.from("teacher_assignments").select("student_id").in("student_id", learners.map(l => l.id)) : { data: [] };
    const taught = new Set((links || []).map(x => x.student_id));
    await render(host, sb, learners, {
      title: "Messages with the teacher",
      intro: "Write to your child's teacher, share what you noticed at home, or ask to meet. Only you, other guardians in your family and the child's teacher read these. Messages can't be edited or deleted. Nothing is emailed yet, so check back here for replies.",
      placeholder: "e.g. She worked out the change at the shop on her own today.",
      note: l => taught.has(l.id) ? "" : `No teacher is linked to ${l.display_name} yet. Their teacher will see your messages once the academy links one.`
    });
  }

  // Teacher page: the learners this account teaches.
  async function mountTeacher(host, sb) {
    if (!host || !sb) return;
    const uid = (await sb.auth.getSession()).data.session?.user?.id;
    if (!uid) return;
    const { data: links } = await sb.from("teacher_assignments").select("student_id").eq("teacher_profile_id", uid);
    const ids = (links || []).map(x => x.student_id);
    if (!ids.length) return;
    const { data: kids } = await sb.from("students").select("id,display_name,enrolment_status").in("id", ids).order("display_name");
    await render(host, sb, (kids || []).filter(k => k.enrolment_status !== "withdrawn"), {
      title: "Messages with families",
      intro: "Each learner's guardians and you read these. Messages can't be edited or deleted, and nothing is emailed yet.",
      placeholder: "Write to the family"
    });
  }

  window.ZivoraMessages = { mountParent, mountTeacher };
})();
