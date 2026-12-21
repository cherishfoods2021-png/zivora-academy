// Wellbeing alerts, for the teacher page and the parent dashboard
// (docs/DATA_PROTECTION.md section 5). Lists every check-in or tutor session
// in the last 14 days that the AI stopped because the child seemed upset or
// unsafe, newest first, at the top of the page. Shows nothing when there are
// none. Read-only; the server returns only learners this person may see.
// All text from the AI or a child is set with textContent.
(function () {
  const DAYS = 14;
  let getToken = null, target = null;

  function el(tag, cls, text, attrs) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, v);
    return n;
  }
  const when = t => (t ? new Date(t).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");

  async function get(path) {
    const headers = {};
    if (getToken) { const t = await getToken(); if (t) headers.Authorization = "Bearer " + t; }
    const r = await fetch(path, { headers });
    if (!r.ok) return null;
    return r.json().catch(() => null);
  }

  // Pure: turn the two review lists into alerts (exported for tests).
  function collect(checkIns, sessions, learners, now) {
    const names = Object.fromEntries((learners || []).map(l => [l.id, l.name]));
    const since = (now || Date.now()) - DAYS * 86400000;
    const out = [];
    for (const c of checkIns || []) if (c.wellbeing_flag) out.push({ kind: "Check-in", ...c });
    for (const s of sessions || []) if (s.wellbeing_flag) out.push({ kind: "Tutor session", ...s });
    return out
      .map(a => ({ kind: a.kind, id: a.id, name: names[a.student_id] || "Learner", subject: a.subject,
                   at: a.finished_at || a.started_at, note: a.wellbeing_flag }))
      .filter(a => a.at && Date.parse(a.at) >= since)
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  }

  function host() {
    return target || document.getElementById("overview");
  }

  async function load() {
    const h = host();
    if (!h || !(window.ZIVORA_CONFIG && window.ZIVORA_CONFIG.supabaseUrl)) return;
    const [a, t] = await Promise.all([get("/api/assessments/review"), get("/api/tutor-sessions/review")]);
    if (!a && !t) return;
    const learners = [...((a && a.learners) || []), ...((t && t.learners) || [])];
    const alerts = collect(a && a.checkIns, t && t.sessions, learners);
    const old = h.querySelector("#wellbeingAlerts");
    if (old) old.remove();
    if (!alerts.length) return;
    const card = el("section", "card", null, { id: "wellbeingAlerts", role: "alert",
      style: "margin-bottom:14px;border:2px solid #c66;background:#fff4f4" });
    card.append(el("h2", null, `⚠ Wellbeing alert${alerts.length > 1 ? "s" : ""}`, { style: "margin:0 0 4px;color:#8a2323" }),
      el("p", null, `In the last ${DAYS} days the AI stopped ${alerts.length === 1 ? "a session" : alerts.length + " sessions"} because a child seemed upset or unsafe. Please talk with the child today. The AI told them to talk to a trusted grown-up and did not ask about what happened.`, { style: "margin:0 0 10px" }));
    for (const x of alerts) {
      const row = el("div", "note", null, { "data-wellbeing-alert": x.id, style: "margin:6px 0;background:#fff" });
      row.append(el("strong", null, `${x.name} · ${x.kind} · ${x.subject || ""} · ${when(x.at)}`), el("br"), document.createTextNode(x.note));
      card.append(row);
    }
    h.prepend(card);
  }

  function mount(element, tokenGetter) {
    target = element; getToken = tokenGetter;
    return load().catch(() => {});
  }

  if (typeof window !== "undefined" && window.document) {
    window.addEventListener("zivora-cloud-ready", () => { load().catch(() => {}); });
    const original = window.show;
    if (typeof original === "function") {
      window.show = function (id) { const r = original.apply(this, arguments); if (id === "overview") load().catch(() => {}); return r; };
    }
  }
  const api = { load, mount, collect, DAYS };
  if (typeof module !== "undefined") module.exports = api;
  if (typeof window !== "undefined") window.ZivoraWellbeing = api;
})();
