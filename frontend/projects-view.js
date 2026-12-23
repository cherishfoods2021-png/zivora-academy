// Learner projects and portfolio (learner portal part three, migration 031).
// - In the learner space: My projects. The child saves their own work (a
//   science project, a story, artwork described in words, a coding project,
//   a presentation, research, a practical life challenge) as text with an
//   optional https link, adds to it later, marks their best work for My
//   portfolio, and can put a project away. Nothing is deleted. They read
//   their teacher's comments; they can't write comments, so there is no
//   messaging between a child and an adult here.
// - On the teacher page: Learners' projects. The learner's assigned teacher
//   reads each of their learners' projects and adds comments, kept as
//   written.
// The database (Row Level Security) decides who reads and writes what; this
// file only shows what it returns.
(function () {
  const KINDS = [
    ["science", "🔬 Science project"], ["writing", "✍️ Story or writing"], ["art", "🎨 Art and design"],
    ["coding", "💻 Coding project"], ["presentation", "🎤 Presentation"], ["research", "🔎 Research"],
    ["life", "🧺 Practical life challenge"], ["other", "⭐ Something else"]
  ];
  const kindLabel = k => (KINDS.find(x => x[0] === k) || KINDS[KINDS.length - 1])[1];
  const LINK = /^https:\/\/[^\s<>"]+$/;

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
  const day = iso => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }); };

  // A link the child or teacher can open: https only, never run as script.
  function safeLink(url) {
    if (!url || !LINK.test(url)) return null;
    return el("a", { href: url, target: "_blank", rel: "noopener noreferrer", text: "🔗 Open the link" });
  }

  function commentList(comments) {
    if (!comments.length) return null;
    return el("div", { class: "comments" }, comments.map(c =>
      el("div", { class: "item", "data-project-comment": c.id }, [
        el("div", { class: "when", text: `💬 ${c.author_name || "Your teacher"}, ${day(c.created_at)}` }),
        el("div", { text: c.body })])));
  }

  // ---------- the learner's own projects ----------
  async function mountLearner(host, sb, student) {
    let showAll = true, editing = null;
    const msg = el("p", { class: "msg", role: "status" });
    const list = el("div", { class: "list", id: "projectList" });
    const toggle = el("p", { class: "actions" });
    const kind = el("select", { id: "projectKind", "aria-label": "What kind of project" }, KINDS.map(([v, t]) => el("option", { value: v, text: t })));
    const title = el("input", { id: "projectTitle", maxlength: "120", "aria-label": "Project name" });
    const body = el("textarea", { id: "projectBody", maxlength: "10000", dir: "auto", "aria-label": "About my project" });
    const link = el("input", { id: "projectLink", maxlength: "500", inputmode: "url", placeholder: "https://…", "aria-label": "A link (optional)" });
    const best = el("input", { type: "checkbox", id: "projectBest" });
    const save = el("button", { type: "submit", id: "projectSave", text: "Save my project" });
    const cancel = el("button", { type: "button", class: "light", id: "projectCancel", text: "Cancel", hidden: true });
    const heading = el("h2", { text: "Start a new project" });
    const form = el("form", { id: "projectForm" }, [
      el("label", { for: "projectKind", text: "What kind of project is it?" }), kind,
      el("label", { for: "projectTitle", text: "Name of my project" }), title,
      el("label", { for: "projectBody", text: "What I did, what I made or what I found out" }), body,
      el("label", { for: "projectLink", text: "A link to my work (optional)" }), link,
      el("label", { style: "display:flex;gap:8px;align-items:center;font-weight:550" }, [best, document.createTextNode("⭐ Put it in my portfolio (my best work)")]),
      el("p", { class: "actions" }, [save, cancel]), msg]);

    function resetForm() {
      editing = null; heading.textContent = "Start a new project"; save.textContent = "Save my project"; cancel.hidden = true;
      kind.value = "science"; title.value = ""; body.value = ""; link.value = ""; best.checked = false;
    }
    cancel.addEventListener("click", () => { resetForm(); msg.textContent = ""; });
    form.addEventListener("submit", async e => {
      e.preventDefault();
      msg.className = "msg"; msg.textContent = "";
      const t = title.value.trim(), url = link.value.trim();
      if (!t) { msg.textContent = "Give your project a name first."; return; }
      if (url && !LINK.test(url)) { msg.textContent = "A link must start with https://"; return; }
      const row = { kind: kind.value, title: t.slice(0, 120), body: body.value.slice(0, 10000), link: url || null, in_portfolio: best.checked };
      save.disabled = true;
      const { error } = editing
        ? await sb.from("learner_projects").update(row).eq("id", editing)
        : await sb.from("learner_projects").insert({ ...row, student_id: student.id });
      save.disabled = false;
      if (error) { msg.textContent = "Your project wasn't saved. Please try again."; return; }
      msg.className = "msg ok"; msg.textContent = editing ? "Saved your changes!" : "Saved! Your teacher can see it now.";
      resetForm();
      load();
    });

    async function setFlag(id, patch) {
      const { error } = await sb.from("learner_projects").update(patch).eq("id", id);
      if (error) { msg.className = "msg"; msg.textContent = "That didn't work. Please try again."; return; }
      load();
    }

    async function load() {
      const { data: projects, error } = await sb.from("learner_projects")
        .select("id,kind,title,body,link,in_portfolio,archived,created_at,updated_at").eq("student_id", student.id)
        .eq("archived", false).order("updated_at", { ascending: false }).limit(200);
      if (error) { list.replaceChildren(el("p", { class: "muted", text: "Your projects couldn't load. Try again later." })); return; }
      const ids = projects.map(p => p.id);
      const { data: comments } = ids.length
        ? await sb.from("project_comments").select("id,project_id,body,author_name,created_at").in("project_id", ids).order("created_at")
        : { data: [] };
      const shown = showAll ? projects : projects.filter(p => p.in_portfolio);
      toggle.replaceChildren(
        el("button", { type: "button", class: showAll ? "" : "light", "data-projects": "all", text: `All my projects (${projects.length})` }),
        el("button", { type: "button", class: showAll ? "light" : "", "data-projects": "portfolio", text: `⭐ My portfolio (${projects.filter(p => p.in_portfolio).length})` }));
      toggle.querySelector('[data-projects="all"]').addEventListener("click", () => { showAll = true; load(); });
      toggle.querySelector('[data-projects="portfolio"]').addEventListener("click", () => { showAll = false; load(); });
      if (!shown.length) {
        list.replaceChildren(el("p", { class: "muted", text: showAll ? "No projects yet. Start your first one above!" : "Tap ⭐ on a project you're proud of to add it to your portfolio." }));
        return;
      }
      list.replaceChildren(...shown.map(p => {
        const mine = (comments || []).filter(c => c.project_id === p.id);
        const edit = el("button", { type: "button", class: "light", "data-project-edit": p.id, text: "Add to it" });
        edit.addEventListener("click", () => {
          editing = p.id; heading.textContent = "Add to my project"; save.textContent = "Save changes"; cancel.hidden = false;
          kind.value = p.kind; title.value = p.title; body.value = p.body || ""; link.value = p.link || ""; best.checked = p.in_portfolio;
          title.focus();
        });
        const star = el("button", { type: "button", class: "light", "data-project-best": p.id, text: p.in_portfolio ? "Take out of portfolio" : "⭐ Add to portfolio" });
        star.addEventListener("click", () => setFlag(p.id, { in_portfolio: !p.in_portfolio }));
        const away = el("button", { type: "button", class: "light", "data-project-away": p.id, text: "Put away" });
        away.addEventListener("click", () => setFlag(p.id, { archived: true }));
        return el("div", { class: "item", "data-project": p.id }, [
          el("div", { class: "when", text: `${kindLabel(p.kind)} · ${day(p.updated_at)}${p.in_portfolio ? " · ⭐ in my portfolio" : ""}` }),
          el("div", { style: "font-weight:650", text: p.title }),
          p.body ? el("div", { style: "white-space:pre-wrap", text: p.body }) : null,
          safeLink(p.link),
          commentList(mine),
          el("p", { class: "actions" }, [edit, star, away])]);
      }));
    }

    host.replaceChildren(
      el("section", { class: "card", id: "projectFormCard" }, [heading, form]),
      el("section", { class: "card", id: "projectsCard" }, [el("h2", { text: "My projects" }), toggle, list]));
    resetForm();
    await load();
  }

  // ---------- the teacher's view ----------
  async function mountTeacher(host, sb, opts = {}) {
    const learners = (opts.learners || []).filter(l => l && l.id);
    const card = el("section", { class: "card", id: "learnerWorkCard" }, [
      el("h2", { text: "Learners' projects" }),
      el("p", { class: "sub", text: "What your learners saved in My projects. Add a comment: they and their family see it. Children can't reply here." })]);
    const box = el("div");
    card.append(box);
    host.append(card);
    const nameOf = new Map(learners.map(l => [l.id, l.name || l.display_name || "A learner"]));

    async function load() {
      const { data: projects, error } = await sb.from("learner_projects")
        .select("id,student_id,kind,title,body,link,in_portfolio,archived,updated_at").order("updated_at", { ascending: false }).limit(300);
      if (error) { box.replaceChildren(el("p", { class: "empty", text: "Projects couldn't load." })); return; }
      const ids = projects.map(p => p.id);
      const { data: comments } = ids.length
        ? await sb.from("project_comments").select("id,project_id,body,author_name,created_at").in("project_id", ids).order("created_at")
        : { data: [] };
      if (!projects.length) { box.replaceChildren(el("p", { class: "empty", text: "No projects yet." })); return; }
      box.replaceChildren(...projects.map(p => {
        const input = el("textarea", { maxlength: "2000", "aria-label": "Comment on " + p.title, "data-comment-for": p.id, style: "width:100%;min-height:60px" });
        const send = el("button", { type: "button", "data-comment-send": p.id, text: "Add comment" });
        const note = el("span", { class: "sub" });
        send.addEventListener("click", async () => {
          const text = input.value.trim();
          if (!text) { note.textContent = "Write a comment first."; return; }
          send.disabled = true;
          const { error: e } = await sb.from("project_comments").insert({ project_id: p.id, body: text.slice(0, 2000) });
          send.disabled = false;
          if (e) { note.textContent = "The comment wasn't saved."; return; }
          load();
        });
        return el("div", { class: "note", "data-teacher-project": p.id }, [
          el("strong", { text: `${nameOf.get(p.student_id) || "A learner"}: ${p.title}` }),
          el("div", { class: "sub", text: `${kindLabel(p.kind)} · updated ${day(p.updated_at)}${p.in_portfolio ? " · in their portfolio" : ""}${p.archived ? " · put away" : ""}` }),
          p.body ? el("p", { style: "white-space:pre-wrap", text: p.body }) : null,
          safeLink(p.link),
          commentList((comments || []).filter(c => c.project_id === p.id)),
          input, el("p", {}, [send, document.createTextNode(" "), note])]);
      }));
    }
    await load();
  }

  window.ZivoraProjects = { KINDS, mountLearner, mountTeacher };
})();
