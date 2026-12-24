// The teaching resource library (migration 033). Teachers add worksheets,
// videos, reading, coding exercises and activities, tagged by subject, skill
// and level, and share each one with learners they teach. The database decides
// who reads and writes; files go through the server (/api/resources), which
// checks them and keeps them in a private store. Links must be https. Text
// people typed is set with textContent.
(function () {
  const KINDS = { worksheet: "Worksheet", video: "Video", reading: "Reading", coding: "Coding exercise", activity: "Activity", link: "Web link", other: "Other" };
  const SUBJECTS = ["Mathematics", "English", "Science", "Logical reasoning", "Coding & technology", "Creativity", "Life skills", "Urdu", "Pakistan Studies", "Islamic studies", "Teacher development"];
  const ACCEPT = ".pdf,.png,.jpg,.jpeg,.txt,.py,.js,.html,.css,.md,.csv,.docx,.pptx";
  const MAX = 10 * 1024 * 1024;
  const day = d => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
  const size = n => (n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");
  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === "text") n.textContent = v; else n.setAttribute(k, v); }
    for (const c of kids) if (c) n.append(c);
    return n;
  }
  const field = (label, input) => el("label", { style: "display:block;margin:6px 0 0;font-weight:600" }, [document.createTextNode(label), input]);
  const msgLine = () => el("p", { class: "msg", role: "status" });
  const select = (label, options, value) => {
    const s = el("select", { class: "field", "aria-label": label });
    for (const [v, t] of options) { const o = el("option", { value: v, text: t }); if (v === value) o.selected = true; s.append(o); }
    return s;
  };
  const safeLink = u => (typeof u === "string" && /^https:\/\/[^\s<>"]+$/.test(u) ? u : null);

  async function authHeader(getToken) {
    const t = getToken ? await getToken() : null;
    return t ? { Authorization: "Bearer " + t } : {};
  }
  // Download a resource's file through the server and save it.
  async function download(getToken, r) {
    const res = await fetch(`/api/resources/${encodeURIComponent(r.id)}/file`, { headers: await authHeader(getToken) });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Could not download the file.");
    const url = URL.createObjectURL(await res.blob());
    const a = el("a", { href: url, download: r.file_name || "file" });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  // The pieces of a resource anyone who can read it sees: what it is, its link, its file.
  function body(r, getToken) {
    const kids = [];
    kids.push(el("p", { class: "sub", style: "margin:2px 0", text: [KINDS[r.kind] || r.kind, r.subject, r.skill, r.level].filter(Boolean).join(" · ") }));
    if (r.description) kids.push(el("p", { style: "margin:4px 0;white-space:pre-wrap", text: r.description }));
    const acts = el("p", { style: "margin:6px 0 0;display:flex;gap:8px;flex-wrap:wrap" });
    const link = safeLink(r.url);
    if (link) acts.append(el("a", { href: link, target: "_blank", rel: "noopener noreferrer", "data-resource-link": "", class: "btn light", text: r.kind === "video" ? "Watch" : "Open link" }));
    const msg = msgLine();
    if (r.file_name) {
      const b = el("button", { type: "button", class: "light", "data-resource-download": "", text: `Download ${r.file_name} (${size(r.file_size || 0)})` });
      b.addEventListener("click", async () => {
        b.disabled = true; msg.textContent = "";
        try { await download(getToken, r); } catch (e) { msg.textContent = e.message; }
        b.disabled = false;
      });
      acts.append(b);
    }
    if (acts.childNodes.length) kids.push(acts);
    kids.push(msg);
    return kids;
  }

  // ---------- the teacher's library ----------
  let sb = null, getToken = null, box = null, learners = [], items = [], shares = [], me = null, isAdmin = false;
  const filters = { subject: "", kind: "", text: "", archived: false };

  async function uploadFile(id, file) {
    const res = await fetch(`/api/resources/${encodeURIComponent(id)}/file`, {
      method: "POST", body: file,
      headers: { "Content-Type": "application/octet-stream", "X-File-Name": encodeURIComponent(file.name), ...(await authHeader(getToken)) }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Could not save the file.");
    return data;
  }

  function form(existing) {
    const r = existing || {};
    const title = el("input", { class: "field", maxlength: "160", "aria-label": "Title", placeholder: "e.g. Halves with paper strips" });
    title.value = r.title || "";
    const kind = select("Kind", Object.entries(KINDS), r.kind || "worksheet");
    const subject = select("Subject", SUBJECTS.map(x => [x, x]), r.subject || "Mathematics");
    const skill = el("input", { class: "field", maxlength: "200", "aria-label": "Skill", placeholder: "Skill or topic (optional)" });
    skill.value = r.skill || "";
    const level = el("input", { class: "field", maxlength: "60", "aria-label": "Level", placeholder: "Age or level, e.g. Ages 7 to 9 (optional)" });
    level.value = r.level || "";
    const desc = el("textarea", { class: "field", rows: "3", maxlength: "4000", "aria-label": "Instructions or text", placeholder: "Instructions, a reading passage or an exercise (optional)" });
    desc.value = r.description || "";
    const url = el("input", { class: "field", type: "url", maxlength: "1000", "aria-label": "Web link", placeholder: "https://… (a video, a page or a shared document)" });
    url.value = r.url || "";
    const file = el("input", { class: "field", type: "file", accept: ACCEPT, "aria-label": "File" });
    const save = el("button", { type: "submit", text: existing ? "Save changes" : "Add to library" });
    const cancel = existing ? el("button", { type: "button", class: "light", text: "Cancel" }) : null;
    const msg = msgLine();
    const f = el("form", { [existing ? "data-edit-resource" : "data-new-resource"]: existing ? r.id : "", class: "note" }, [
      el("strong", { text: existing ? "Change this resource" : "Add a resource" }),
      field("Title", title), field("Kind", kind), field("Subject", subject), field("Skill", skill), field("Level", level),
      field("Instructions or text", desc), field("Web link", url),
      field(existing && r.file_name ? `Replace the file (now ${r.file_name})` : "File (optional)", file),
      el("p", { class: "sub", style: "margin:2px 0 0", text: "PDF, PNG, JPEG, Word, PowerPoint or a text or code file, up to 10 MB. Families see a resource only once you share it with their child." }),
      el("p", { style: "margin:10px 0 0;display:flex;gap:8px" }, [save, cancel]), msg]);
    if (cancel) cancel.addEventListener("click", () => render());
    f.addEventListener("submit", async e => {
      e.preventDefault();
      const picked = file.files && file.files[0];
      const link = url.value.trim();
      if (!title.value.trim()) { msg.textContent = "Give the resource a title."; return; }
      if (link && !safeLink(link)) { msg.textContent = "Links must start with https://"; return; }
      if (picked && picked.size > MAX) { msg.textContent = "Files can be at most 10 MB."; return; }
      if (!link && !picked && !desc.value.trim() && !(existing && r.file_name)) { msg.textContent = "Add a link, a file or some written text."; return; }
      save.disabled = true; msg.textContent = "Saving…";
      const row = { title: title.value.trim(), kind: kind.value, subject: subject.value, skill: skill.value.trim() || null,
        level: level.value.trim() || null, description: desc.value.trim() || null, url: link || null };
      let id = r.id;
      if (existing) {
        const { error } = await sb.from("teaching_resources").update(row).eq("id", id);
        if (error) { save.disabled = false; msg.textContent = "Could not save the changes. Please try again."; return; }
      } else {
        id = crypto.randomUUID();
        const { error } = await sb.from("teaching_resources").insert({ id, ...row });
        if (error) { save.disabled = false; msg.textContent = "Could not add the resource. Please try again."; return; }
      }
      if (picked) {
        try { await uploadFile(id, picked); }
        catch (err) { save.disabled = false; msg.textContent = `Saved, but the file was not added: ${err.message}`; await load(); return; }
      }
      await load();
    });
    return f;
  }

  function shareBlock(r) {
    const mine = shares.filter(s => s.resource_id === r.id);
    const wrap = el("div", { style: "margin:8px 0 0" });
    const names = new Map(learners.map(l => [l.id, l.name]));
    if (mine.length) {
      wrap.append(el("p", { class: "sub", style: "margin:2px 0", text: "Shared with:" }));
      for (const s of mine) {
        const row = el("p", { "data-resource-share": s.student_id, style: "margin:2px 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap" },
          [document.createTextNode(`${names.get(s.student_id) || "A learner"}, ${day(s.created_at)}${s.note ? ": " + s.note : ""}`)]);
        const un = el("button", { type: "button", class: "light", "data-unshare": "", text: "Stop sharing" });
        un.addEventListener("click", async () => {
          un.disabled = true;
          const { error } = await sb.from("resource_shares").delete().eq("id", s.id);
          if (error) { un.disabled = false; return; }
          await load();
        });
        row.append(un);
        wrap.append(row);
      }
    }
    const left = learners.filter(l => !mine.some(s => s.student_id === l.id));
    if (r.archived_at || !left.length) return wrap;
    const who = select("Share with", [["", "Share with a learner…"], ...left.map(l => [l.id, l.name])], "");
    const note = el("input", { class: "field", maxlength: "500", "aria-label": "Note for the learner", placeholder: "A note for the learner and family (optional)" });
    const go = el("button", { type: "button", class: "light", "data-share": "", text: "Share" });
    const msg = msgLine();
    go.addEventListener("click", async () => {
      if (!who.value) { msg.textContent = "Choose a learner."; return; }
      go.disabled = true; msg.textContent = "";
      const { error } = await sb.from("resource_shares").insert({ resource_id: r.id, student_id: who.value, note: note.value.trim() || null });
      go.disabled = false;
      if (error) { msg.textContent = "Could not share it. Please try again."; return; }
      await load();
    });
    wrap.append(el("div", { "data-share-form": "", style: "display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:4px" }, [who, note, go]), msg);
    return wrap;
  }

  function card(r) {
    const c = el("div", { class: "card", "data-resource": r.id, style: "margin:10px 0;padding:14px" });
    c.append(el("div", { class: "sectionhead" }, [el("h3", { style: "margin:0;font-size:16px", text: r.title }),
      el("span", { class: "tagline", text: r.archived_at ? "Archived " + day(r.archived_at) : `Added by ${r.created_by_name || "a teacher"}, ${day(r.created_at)}` })]));
    for (const k of body(r, getToken)) c.append(k);
    c.append(shareBlock(r));
    if (r.created_by === me || isAdmin) {
      const acts = el("p", { style: "margin:8px 0 0;display:flex;gap:8px;flex-wrap:wrap" });
      const msg = msgLine();
      if (!r.archived_at) {
        const edit = el("button", { type: "button", class: "light", "data-edit": "", text: "Change" });
        edit.addEventListener("click", () => c.replaceChildren(form(r)));
        acts.append(edit);
        if (r.file_name) {
          const rm = el("button", { type: "button", class: "light", "data-remove-file": "", text: "Remove file" });
          rm.addEventListener("click", async () => {
            rm.disabled = true;
            const res = await fetch(`/api/resources/${encodeURIComponent(r.id)}/file`, { method: "DELETE", headers: await authHeader(getToken) });
            if (!res.ok) { rm.disabled = false; msg.textContent = "Could not remove the file."; return; }
            await load();
          });
          acts.append(rm);
        }
      }
      const arch = el("button", { type: "button", class: "light", "data-archive": "", text: r.archived_at ? "Bring back" : "Archive" });
      arch.addEventListener("click", async () => {
        arch.disabled = true;
        const { error } = await sb.from("teaching_resources").update({ archived_at: r.archived_at ? null : new Date().toISOString() }).eq("id", r.id);
        if (error) { arch.disabled = false; msg.textContent = "Could not change it. Please try again."; return; }
        await load();
      });
      acts.append(arch);
      c.append(acts, msg);
    }
    return c;
  }

  function render(adding = false) {
    if (!box) return;
    const list = items.filter(r => (filters.archived ? r.archived_at : !r.archived_at)
      && (!filters.subject || r.subject === filters.subject) && (!filters.kind || r.kind === filters.kind)
      && (!filters.text || [r.title, r.skill, r.description, r.level].join(" ").toLowerCase().includes(filters.text.toLowerCase())));
    const subj = select("Subject", [["", "All subjects"], ...SUBJECTS.map(x => [x, x])], filters.subject);
    const kind = select("Kind", [["", "All kinds"], ...Object.entries(KINDS)], filters.kind);
    const text = el("input", { class: "field", type: "search", "aria-label": "Search the library", placeholder: "Search titles and skills" });
    text.value = filters.text;
    const arch = el("label", { style: "display:flex;gap:6px;align-items:center" }, [el("input", { type: "checkbox", "data-show-archived": "" }), document.createTextNode("Archived")]);
    arch.firstChild.checked = filters.archived;
    subj.addEventListener("change", () => { filters.subject = subj.value; render(); });
    kind.addEventListener("change", () => { filters.kind = kind.value; render(); });
    text.addEventListener("change", () => { filters.text = text.value.trim(); render(); });
    arch.firstChild.addEventListener("change", e => { filters.archived = e.target.checked; render(); });
    const add = el("button", { type: "button", "data-add-resource": "", text: "Add a resource" });
    add.addEventListener("click", () => render(true));
    box.replaceChildren(
      el("div", { style: "display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 8px" }, [subj, kind, text, arch, adding ? null : add]),
      adding ? form() : null,
      ...(list.length ? list.map(card) : [el("p", { class: "sub", text: items.length ? "Nothing matches these choices." : "The library is empty. Add the first worksheet, video or exercise." })]));
  }

  async function load() {
    const [{ data: r }, { data: s }] = await Promise.all([
      sb.from("teaching_resources").select("id,title,kind,subject,skill,level,description,url,file_name,file_type,file_size,created_by,created_by_name,created_at,archived_at")
        .order("created_at", { ascending: false }).limit(500),
      sb.from("resource_shares").select("id,resource_id,student_id,note,created_at").order("created_at").limit(2000)
    ]);
    items = r || []; shares = s || [];
    render();
  }

  async function mount(host, client, tokenFn, opts = {}) {
    sb = client; getToken = tokenFn; learners = opts.learners || [];
    const [{ data: { session } }, { data: admin }] = await Promise.all([sb.auth.getSession(), sb.rpc("zivora_is_admin")]);
    me = session?.user?.id || null; isAdmin = admin === true;
    const card0 = el("section", { class: "card", id: "resourcesCard" }, [
      el("div", { class: "sectionhead" }, [el("h2", { style: "margin:0", text: "Resource library" }),
        el("span", { class: "tagline", text: "Shared by every teacher at Zivora" })]),
      el("p", { class: "sub", text: "Worksheets, videos, reading, coding exercises and activities. Share one with a learner and they and their family see it in their space." })]);
    box = el("div", { "data-resource-list": "" });
    card0.append(box);
    host.append(card0);
    await load();
  }

  // ---------- what a learner or family sees ----------
  // Resources shared with one learner, newest first, as a list of items.
  async function sharedWith(client, tokenFn, studentId, limit = 20) {
    const { data: s } = await client.from("resource_shares").select("resource_id,note,shared_by_name,created_at")
      .eq("student_id", studentId).order("created_at", { ascending: false }).limit(limit);
    const ids = (s || []).map(x => x.resource_id);
    if (!ids.length) return [];
    const { data: r } = await client.from("teaching_resources").select("id,title,kind,subject,skill,level,description,url,file_name,file_size").in("id", ids);
    const byId = new Map((r || []).map(x => [x.id, x]));
    return (s || []).filter(x => byId.has(x.resource_id)).map(x => {
      const res = byId.get(x.resource_id);
      const item = el("div", { class: "item", "data-shared-resource": res.id, style: "padding:8px 0;border-bottom:1px solid #eee" },
        [el("strong", { text: res.title })]);
      if (x.note) item.append(el("p", { style: "margin:4px 0", text: `${x.shared_by_name || "Your teacher"}: ${x.note}` }));
      for (const k of body(res, tokenFn)) item.append(k);
      return item;
    });
  }

  window.ZivoraResources = { mount, sharedWith, download, KINDS };
})();
