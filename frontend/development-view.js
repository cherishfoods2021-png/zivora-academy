// My development on the teacher page (migration 036). What the teacher did in
// the last 30 days, counted from records that already exist (never children's
// scores, and never compared with other teachers); their goals, training log,
// reflections and self-assessments; feedback from the academic coordinator;
// and development resources from the library. The database decides who reads
// and writes. Text people typed is set with textContent.
(function () {
  const KIND = { goal: "Goal", training: "Training", reflection: "Reflection", self_assessment: "Self-assessment", feedback: "Feedback" };
  const tz = "Asia/Karachi";
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const day = d => (d ? new Date(String(d).length === 10 ? d + "T12:00:00" : d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === "text") n.textContent = v; else n.setAttribute(k, v); }
    for (const c of kids) if (c) n.append(c);
    return n;
  }
  const block = (title, kids, attrs = {}) => el("div", { class: "note", style: "margin:10px 0", ...attrs }, [el("h3", { style: "margin:0 0 6px;font-size:15px", text: title }), ...kids]);
  const empty = text => el("p", { class: "empty", style: "margin:3px 0", text });
  const field = (label, input) => el("label", { style: "display:block;margin:6px 0 0;font-weight:600" }, [document.createTextNode(label), input]);

  let sb = null, box = null, me = null;

  async function activity() {
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    const sinceDay = since.slice(0, 10);
    const count = async q => { const { count: n } = await q; return n || 0; };
    const head = t => sb.from(t).select("id", { count: "exact", head: true });
    const [checkins, reports, observations, journal, plansOpened, plansClosed, meetings, shares, lessons] = await Promise.all([
      count(head("ai_assessments").eq("reviewed_by", me).gte("reviewed_at", since)),
      count(head("progress_reports").eq("reviewed_by", me).gte("reviewed_at", since)),
      count(head("observations").eq("recorded_by", me).gte("observed_on", sinceDay)),
      count(head("journal_entries").eq("author_id", me).gte("observed_on", sinceDay)),
      count(head("support_plans").eq("created_by", me).gte("created_at", since)),
      count(head("support_plans").eq("created_by", me).eq("status", "closed").gte("closed_at", since)),
      count(head("teacher_meetings").eq("teacher_profile_id", me).eq("status", "done").gte("starts_at", since)),
      count(head("resource_shares").eq("shared_by", me).gte("created_at", since)),
      count(head("lesson_plans").eq("requested_by", me).gte("created_at", since))
    ]);
    return [["Check-ins reviewed", checkins], ["Reports approved or sent back", reports], ["Lessons planned", lessons], ["Observations recorded", observations],
      ["Journal notes", journal], ["Support plans started", plansOpened], ["Support plans closed", plansClosed], ["Parent meetings held", meetings], ["Resources shared", shares]];
  }

  function entryForm() {
    const kind = el("select", { class: "field", "aria-label": "Kind", style: "max-width:220px" });
    for (const k of ["goal", "training", "reflection", "self_assessment"]) kind.append(el("option", { value: k, text: KIND[k] }));
    const title = el("input", { class: "field", maxlength: "160", "aria-label": "Title", placeholder: "e.g. Use more visual models for fractions" });
    const body = el("textarea", { class: "field", rows: "3", maxlength: "4000", "aria-label": "Details" });
    const hours = el("input", { class: "field", type: "number", min: "0.5", max: "200", step: "0.5", "aria-label": "Hours", style: "max-width:120px" });
    const date = el("input", { class: "field", type: "date", "aria-label": "Date", style: "max-width:180px" });
    const hoursRow = field("Hours", hours), dateRow = field("Date", date);
    const save = el("button", { type: "submit", text: "Save" });
    const msg = el("p", { class: "msg", role: "status" });
    const hint = el("p", { class: "sub", style: "margin:4px 0 0" });
    const sync = () => {
      const k = kind.value;
      hoursRow.hidden = k !== "training";
      dateRow.firstChild.textContent = k === "goal" ? "Aim to finish by" : "Date";
      body.placeholder = k === "self_assessment" ? "What went well? What would you change? What support would help?" : k === "reflection" ? "What happened, and what you'd keep or change" : k === "training" ? "What you learned and how you'll use it" : "How you'll know you've reached it";
      hint.textContent = k === "self_assessment" ? "Only you and the academy's admins read this." : "";
    };
    kind.addEventListener("change", sync); sync();
    const form = el("form", { "data-new-development": "" }, [field("Kind", kind), field("Title", title), field("Details", body), hoursRow, dateRow, hint, el("p", { style: "margin:8px 0 0" }, [save]), msg]);
    form.addEventListener("submit", async e => {
      e.preventDefault();
      if (!title.value.trim()) { msg.textContent = "Give it a title."; return; }
      save.disabled = true; msg.textContent = "";
      const { error } = await sb.from("teacher_development").insert({ teacher_profile_id: me, kind: kind.value, title: title.value.trim(), body: body.value.trim() || null,
        hours: kind.value === "training" && hours.value ? Number(hours.value) : null, done_on: date.value || null });
      save.disabled = false;
      if (error) { msg.textContent = "Could not save it. Please try again."; return; }
      await load();
    });
    return form;
  }

  function line(r) {
    const p = el("div", { "data-development": r.kind, style: "padding:6px 0;border-bottom:1px solid #eee" }, [
      el("strong", { text: r.title }),
      el("span", { class: "sub", text: ` · ${[r.kind === "goal" && r.done_on ? "by " + day(r.done_on) : r.done_on ? day(r.done_on) : day(r.created_at), r.hours ? r.hours + " h" : "", r.kind === "feedback" ? "from " + (r.author_name || "the academy") : "", r.kind === "goal" ? (r.status === "done" ? "done" : "open") : ""].filter(Boolean).join(" · ")}` })]);
    if (r.body) p.append(el("p", { style: "margin:3px 0;white-space:pre-wrap", text: r.body }));
    if (r.kind === "goal" && r.status === "open" && r.author_id === me) {
      const done = el("button", { type: "button", class: "light", "data-goal-done": "", text: "Mark done" });
      done.addEventListener("click", async () => { done.disabled = true; await sb.from("teacher_development").update({ status: "done" }).eq("id", r.id); await load(); });
      p.append(done);
    }
    return p;
  }

  async function load() {
    const year = today().slice(0, 4) + "-01-01";
    const [counts, { data: rows }, { data: res }] = await Promise.all([
      activity().catch(() => []),
      sb.from("teacher_development").select("id,kind,title,body,hours,done_on,status,author_id,author_name,created_at").eq("teacher_profile_id", me).order("created_at", { ascending: false }).limit(300),
      sb.from("teaching_resources").select("id,title,kind,url,description").eq("subject", "Teacher development").is("archived_at", null).limit(20)
    ]);
    const list = rows || [];
    const of = k => list.filter(r => r.kind === k);
    const hours = of("training").filter(r => (r.done_on || r.created_at.slice(0, 10)) >= year).reduce((a, r) => a + Number(r.hours || 0), 0);
    box.replaceChildren(
      el("p", { class: "sub", text: "For your own growth. Zivora never ranks teachers or judges them by children's results, which depend on much more than teaching." }),
      block("Your last 30 days", [el("div", { "data-development-activity": "", style: "display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:4px" },
        counts.map(([label, n]) => el("p", { style: "margin:2px 0" }, [el("strong", { text: String(n) }), document.createTextNode(" " + label.toLowerCase())])))]),
      block("Feedback from the academy", of("feedback").length ? of("feedback").map(line) : [empty("Feedback from the academic coordinator appears here.")], { "data-development-feedback": "" }),
      block("Goals", of("goal").length ? of("goal").map(line) : [empty("No goals yet.")]),
      block(`Training log · ${hours} h this year`, of("training").length ? of("training").map(line) : [empty("Record courses, webinars and reading here.")]),
      block("Reflections and self-assessments", [...of("reflection"), ...of("self_assessment")].length ? [...of("reflection"), ...of("self_assessment")].sort((a, b) => b.created_at.localeCompare(a.created_at)).map(line) : [empty("Nothing written yet.")]),
      block("Development resources", (res || []).length ? res.map(r => el("p", { style: "margin:3px 0" }, [
        r.url && /^https:\/\//.test(r.url) ? el("a", { href: r.url, target: "_blank", rel: "noopener noreferrer", text: r.title }) : el("strong", { text: r.title }),
        r.description ? document.createTextNode(" · " + r.description.slice(0, 160)) : null])) : [empty("Library resources with the subject Teacher development appear here.")]),
      el("details", {}, [el("summary", { text: "Add a goal, training, reflection or self-assessment" }), entryForm()]));
  }

  async function mount(host, client) {
    sb = client;
    const { data: { session } } = await sb.auth.getSession();
    me = session?.user?.id || null;
    box = el("div", { "data-development": "" });
    host.append(el("section", { class: "card", id: "developmentCard" }, [
      el("div", { class: "sectionhead" }, [el("h2", { style: "margin:0", text: "My development" }), el("span", { class: "tagline", text: "Goals, training, reflections and feedback" })]), box]));
    await load();
  }

  window.ZivoraDevelopment = { mount };
})();
