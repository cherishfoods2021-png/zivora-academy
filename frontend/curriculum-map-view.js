// The Curriculum Map (docs/CURRICULUM_FRAMEWORK.md), view only, for teachers
// and admins: the Cambridge spine, then one subject at a time with every
// objective's prerequisites, mastery evidence, assessment and resources. It
// reads /api/curriculum, which serves the copy in the repository; changes go
// through a tested pull request (owner decision, 22 December 2026). Text is set
// with textContent, and only https links on the map's own hosts are shown.
(function () {
  const HOSTS = ["www.khanacademy.org", "www.thenational.academy", "studio.code.org", "readtheory.org"];
  const FOR = { learner: "for learners", teacher: "for teachers", both: "family's own book" };
  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === "text") n.textContent = v; else n.setAttribute(k, v); }
    for (const c of kids) if (c) n.append(c);
    return n;
  }
  const safe = u => { try { const x = new URL(u); return x.protocol === "https:" && HOSTS.includes(x.hostname) ? x.href : null; } catch { return null; } };
  const list = (title, items) => items && items.length
    ? el("div", {}, [el("p", { style: "margin:6px 0 2px;font-weight:600", text: title }), el("ul", { style: "margin:0;padding-left:20px" }, items.map(t => (typeof t === "string" ? el("li", { text: t }) : t)))])
    : null;

  async function get(getToken, path) {
    const t = getToken ? await getToken() : null;
    const r = await fetch("/api/curriculum" + path, { headers: t ? { Authorization: "Bearer " + t } : {} });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || "Could not load the curriculum map.");
    return data;
  }

  function objectiveView(o) {
    const d = el("details", { "data-objective": o.id, style: "margin:4px 0;border-top:1px solid var(--line);padding-top:4px" });
    d.append(el("summary", { text: o.objective }));
    d.append(el("p", { class: "sub", style: "margin:4px 0", text: `${o.id} · Stage ${o.stage} ${o.stage_name} (levels ${o.levels}, about age ${o.ages}) · ${o.cambridge}` }));
    d.append(list("Builds on", o.prerequisites.map(p => `${p.text} (${p.id})`)) || el("p", { class: "sub", style: "margin:4px 0", text: "Builds on: nothing earlier in this subject." }));
    const leads = list("Leads to", o.leads_to.map(p => `${p.text} (${p.id})`));
    if (leads) d.append(leads);
    d.append(list("Mastery evidence", o.mastery_evidence));
    d.append(list("How it is assessed", o.assessment));
    if (o.practical) d.append(el("p", { style: "margin:6px 0 2px" }, [el("strong", { text: "Everyday use: " }), document.createTextNode(o.practical)]));
    const res = o.resources.map(r => {
      const li = el("li", { "data-map-resource": r.id });
      li.append(document.createTextNode(`${r.provider}: ${r.title} (${FOR[r.for] || r.for}) `));
      const href = r.url ? safe(r.url) : null;
      if (href) li.append(el("a", { href, target: "_blank", rel: "noopener noreferrer", text: "open" }));
      return li;
    });
    d.append(list("Outside resources", res) || el("p", { class: "sub", style: "margin:4px 0", text: "Outside resources: none; taught with the Zivora tutor's own explanations and practice." }));
    return d;
  }

  function subjectView(m) {
    const box = el("div", { "data-map-subject": m.key });
    const a = m.alignment || {};
    box.append(el("p", { class: "sub", style: "margin:6px 0", text: [a.primary, a.lower_secondary, ...(a.o_level || [])].filter(Boolean).join(" → ") }));
    for (const st of m.strands) {
      const d = el("details", { style: "margin:6px 0" });
      d.append(el("summary", { style: "font-weight:600", text: st.name + (st.checkin ? "" : " (observed by an adult)") }));
      if (st.practical) d.append(el("p", { class: "sub", style: "margin:2px 0", text: "Everyday use: " + st.practical }));
      for (const stage of st.stages) {
        d.append(el("p", { style: "margin:8px 0 2px;font-weight:600", text: "Stage " + stage.stage }));
        for (const o of stage.objectives) d.append(objectiveView(o));
      }
      box.append(d);
    }
    return box;
  }

  async function mount(host, getToken, { cardId = "curriculumMapCard" } = {}) {
    if (!host || document.getElementById(cardId)) return;
    const card = el("section", { class: "card", id: cardId });
    card.append(el("div", { class: "sectionhead" }, [el("h2", { text: "Curriculum map" }), el("span", { class: "tagline", text: "View only: Zivora's own curriculum on a Cambridge spine" })]));
    const msg = el("p", { class: "msg", role: "status" });
    const spine = el("div", { class: "tablewrap" });
    const pick = el("select", { class: "field", "aria-label": "Subject", "data-map-pick": "" });
    const body = el("div");
    card.append(spine, el("label", { style: "display:block;margin:10px 0 0;font-weight:600" }, [document.createTextNode("Subject "), pick]), body, msg);
    host.append(card);
    let ov;
    try { ov = await get(getToken, ""); } catch (e) { msg.textContent = e.message; return; }
    spine.append(el("table", {}, [
      el("thead", {}, [el("tr", {}, ["Zivora stage", "About age", "Cambridge", "Pakistan class"].map(t => el("th", { text: t })))]),
      el("tbody", {}, [
        ...ov.spine.map(s => el("tr", {}, [String(s.stage), s.ages, s.cambridge, s.pakistan_class].map(t => el("td", { text: t })))),
        ...ov.later_stages.map(s => el("tr", {}, [`${s.stage} ${s.name} (planned)`, s.ages, s.cambridge, ""].map(t => el("td", { text: t }))))
      ])
    ]));
    pick.replaceChildren(...ov.subjects.map(s => el("option", { value: s.key, text: `${s.name} (${s.objectives} objectives, ${s.with_resources} with outside resources)` })));
    const show = async () => {
      msg.textContent = "";
      body.replaceChildren(el("p", { class: "empty", text: "Loading…" }));
      try { body.replaceChildren(subjectView(await get(getToken, "/" + encodeURIComponent(pick.value)))); }
      catch (e) { body.replaceChildren(); msg.textContent = e.message; }
    };
    pick.addEventListener("change", show);
    await show();
  }

  window.ZivoraCurriculumMap = { mount };
})();
