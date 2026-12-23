// The AI teaching assistant on the teacher page (migration 038). The teacher
// asks a question, about one of their learners or in general; the server
// answers from that learner's recorded evidence only and keeps the answer.
// Answers are suggestions for the teacher to judge, never decisions. Text the
// AI or people wrote is set with textContent.
(function () {
  const QUICK = [
    ["Why is this learner finding a skill hard?", "Why is {name} finding a skill hard? Look at the skills that are not yet right on their own."],
    ["Explain it another way", "Give me a different way to explain a concept {name} is working on, with a real-life example."],
    ["Prepare a remedial lesson", "Prepare a short remedial lesson for {name}'s weakest skill in the evidence."],
    ["Fresh mastery-check question", "Suggest a fresh question to check {name}'s mastery of a skill they are close to, with its answer."],
    ["Summarise recent difficulties", "Summarise {name}'s recent learning difficulties from the evidence."]
  ];
  const when = iso => new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Karachi", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === "text") n.textContent = v; else n.setAttribute(k, v); }
    for (const c of kids) if (c) n.append(c);
    return n;
  }

  let sb = null, getToken = null, learners = [], historyBox = null;

  function answerBlock(a, extra = {}) {
    const box = el("div", { class: "note", "data-assistant-answer": "", style: "margin:8px 0" });
    if (extra.question) box.append(el("p", { class: "sub", style: "margin:0 0 4px", text: extra.question }));
    box.append(el("p", { style: "margin:0;white-space:pre-wrap", text: a.answer || "" }));
    if (a.suggestions?.length) {
      box.append(el("p", { style: "margin:8px 0 2px;font-weight:600", text: "Next steps" }));
      for (const s of a.suggestions) box.append(el("p", { style: "margin:2px 0", text: "- " + s }));
    }
    if (a.evidence_used?.length) box.append(el("p", { class: "sub", "data-assistant-evidence": "", style: "margin:8px 0 0", text: "From the records: " + a.evidence_used.join("; ") }));
    if (a.caution) box.append(el("p", { class: "sub", style: "margin:4px 0 0", text: "Keep in mind: " + a.caution }));
    return box;
  }

  async function loadHistory() {
    if (!historyBox) return;
    const { data: { session } } = await sb.auth.getSession();
    const { data } = await sb.from("teacher_assistant_requests").select("id,student_id,question,answer,created_at")
      .eq("teacher_profile_id", session?.user?.id || "").order("created_at", { ascending: false }).limit(10);
    const name = new Map(learners.map(l => [l.id, l.name]));
    historyBox.replaceChildren(...(data || []).map(r => el("details", { "data-assistant-past": r.id, style: "margin:4px 0" }, [
      el("summary", { text: `${when(r.created_at)} · ${r.student_id ? (name.get(r.student_id) || "A learner") + ": " : ""}${r.question.slice(0, 90)}` }),
      answerBlock(r.answer || {})
    ])));
    if (!(data || []).length) historyBox.append(el("p", { class: "empty", text: "Your questions and the answers appear here." }));
  }

  async function mount(host, client, tokenFn, opts = {}) {
    sb = client; getToken = tokenFn; learners = opts.learners || [];
    const who = el("select", { class: "field", "aria-label": "About which learner", style: "max-width:260px" });
    who.append(el("option", { value: "", text: "No learner: a general question" }));
    for (const l of learners) who.append(el("option", { value: l.id, text: l.name }));
    if (learners.length) who.value = learners[0].id;
    const q = el("textarea", { class: "field", rows: "3", maxlength: "2000", "aria-label": "Your question", placeholder: "For example: Why is she finding fractions hard?" });
    const quick = el("div", { style: "display:flex;gap:6px;flex-wrap:wrap;margin:6px 0" });
    for (const [label, text] of QUICK) {
      const b = el("button", { type: "button", class: "light", "data-assistant-quick": "", text: label });
      b.addEventListener("click", () => {
        const name = learners.find(l => l.id === who.value)?.name || "this learner";
        q.value = text.replaceAll("{name}", name); q.focus();
      });
      quick.append(b);
    }
    const askBtn = el("button", { type: "submit", text: "Ask" });
    const msg = el("p", { class: "msg", role: "status" });
    const out = el("div", { "data-assistant-out": "" });
    const form = el("form", { "data-assistant-form": "" }, [
      el("label", { style: "display:block;font-weight:600", text: "About" }), who, quick, q,
      el("p", { style: "margin:8px 0 0" }, [askBtn]), msg]);
    form.addEventListener("submit", async e => {
      e.preventDefault();
      if (q.value.trim().length < 3) { msg.textContent = "Type your question."; return; }
      askBtn.disabled = true; msg.textContent = "Thinking…";
      try {
        const t = await getToken();
        const r = await fetch("/api/teacher-assistant", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + t },
          body: JSON.stringify({ question: q.value.trim(), ...(who.value ? { student_id: who.value } : {}) }) });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || "The assistant couldn't answer just now.");
        msg.textContent = "";
        out.replaceChildren(answerBlock(data));
        await loadHistory();
      } catch (err) { msg.textContent = err.message; }
      askBtn.disabled = false;
    });
    historyBox = el("div", { "data-assistant-history": "" });
    host.append(el("section", { class: "card", id: "assistantCard" }, [
      el("div", { class: "sectionhead" }, [el("h2", { style: "margin:0", text: "AI teaching assistant" }), el("span", { class: "tagline", text: "Uses only your learners' records" })]),
      el("p", { class: "sub", text: "Ask about one of your learners or about teaching in general. Answers are suggestions for you to judge: they never change a mark or a level. Your questions are kept, and the academy's admins can read them." }),
      form, out,
      el("h3", { style: "margin:14px 0 4px;font-size:15px", text: "Earlier questions" }), historyBox]));
    await loadHistory();
  }

  window.ZivoraAssistant = { mount };
})();
