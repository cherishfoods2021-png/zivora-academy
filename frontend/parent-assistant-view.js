// "Ask Zivora" in My children (migration 037): a parent asks the AI about the
// child they're looking at. The server answers from that child's records,
// read as this parent under the database's rules. The conversation stays in
// this page only (nothing of it is saved); a new child or a reload starts
// afresh. Hidden unless the academy has switched the assistant on.
(function () {
  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "text") n.textContent = v; else if (k === "class") n.className = v; else n.setAttribute(k, v === true ? "" : v);
    }
    for (const c of [].concat(kids)) if (c) n.append(c);
    return n;
  }
  async function token(sb) { return (await sb.auth.getSession()).data.session?.access_token || ""; }

  async function mount(host, sb, child) {
    host.replaceChildren();
    const st = await fetch("/api/parent-assistant/status", { headers: { Authorization: "Bearer " + await token(sb) } }).then(r => (r.ok ? r.json() : null)).catch(() => null);
    if (!st || !st.enabled) return;
    const history = [];
    const log = el("div", { "data-assistant-log": child.display_name, style: "display:grid;gap:8px;margin:8px 0" });
    const box = el("textarea", { class: "field", maxlength: "600", dir: "auto", "aria-label": "Your question", "data-assistant-question": true, style: "width:100%;min-height:60px", placeholder: `For example: How is ${child.display_name} getting on in Mathematics? What could we do at home this week?` });
    const ask = el("button", { class: "btn", type: "button", "data-assistant-ask": true, text: "Ask" });
    const left = el("span", { class: "sub", style: "margin-left:8px", text: `${st.left} questions left today` });
    const msg = el("p", { class: "sub", role: "status" });
    ask.addEventListener("click", async () => {
      const q = box.value.trim();
      msg.textContent = "";
      if (!q) { msg.textContent = "Type your question first."; return; }
      ask.disabled = true;
      log.append(el("div", { class: "note", style: "background:#fff8e6", text: "You: " + q }));
      const thinking = el("p", { class: "sub", text: "Zivora is reading " + child.display_name + "'s records…" });
      log.append(thinking);
      try {
        const r = await fetch("/api/parent-assistant/ask", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + await token(sb) }, body: JSON.stringify({ student_id: child.id, question: q, history }) });
        const j = await r.json().catch(() => ({}));
        thinking.remove();
        if (!r.ok) { msg.textContent = j.error || "The assistant couldn't answer just now."; log.lastChild?.remove(); return; }
        const a = el("div", { class: "note", "data-assistant-answer": true }, [el("p", { style: "margin:0;white-space:pre-wrap", text: j.answer })]);
        if (j.based_on && j.based_on.length) a.append(el("p", { class: "sub", style: "margin:6px 0 0", text: "From: " + j.based_on.join(", ") }));
        if (j.ask_teacher) {
          const b = el("button", { class: "btn light", type: "button", text: "Write to the teacher", style: "margin-top:6px" });
          b.addEventListener("click", () => window.show && window.show("parentportal"));
          a.append(b);
        }
        log.append(a);
        history.push({ role: "user", text: q }, { role: "assistant", text: j.answer });
        box.value = "";
        left.textContent = `${j.left} questions left today`;
      } catch {
        thinking.remove(); log.lastChild?.remove();
        msg.textContent = "The assistant couldn't answer just now.";
      } finally { ask.disabled = false; }
    });
    host.append(el("div", { class: "card", style: "margin:10px 0;padding:14px", "data-assistant": child.display_name }, [
      el("h3", { style: "margin:0 0 6px;font-size:16px", text: "Ask Zivora about " + child.display_name }),
      el("p", { class: "sub", style: "margin:0", text: `Answers come only from ${child.display_name}'s records here. Zivora can make mistakes, and decisions stay with the teacher. This conversation isn't saved.` }),
      log, box, el("p", {}, [ask, left]), msg]));
  }
  window.ZivoraParentAssistant = { mount };
})();
