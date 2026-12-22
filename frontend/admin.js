// Zivora academy admin page: the admin login, which belongs to no family,
// sees every family's learners and the academy's accounts, adds a learner to
// a family and sets a learner's birth date. Everything it reads or changes
// goes through the database's own rules (zivora_is_admin() in Row Level
// Security); a parent who opens this page reads nothing extra.
// Deleting a learner is left out on purpose: it removes all their records.
(function () {
  const cfg = window.ZIVORA_CONFIG || {};
  const core = window.ZivoraAdminCore;
  const $ = id => document.getElementById(id);
  const views = ["signInView", "noticeView", "adminView"];
  let sb = null;
  const show = v => { for (const x of views) $(x).hidden = x !== v; };
  function notice(title, text) { $("noticeTitle").textContent = title; $("noticeText").textContent = text; show("noticeView"); }
  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "text") n.textContent = v; else n.setAttribute(k, v);
    }
    for (const c of kids) n.append(c);
    return n;
  }

  $("adminSignInForm").addEventListener("submit", async e => {
    e.preventDefault();
    const msg = $("signInMsg"), btn = $("adminSignIn");
    msg.textContent = "";
    btn.disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email: $("adminEmail").value.trim(), password: $("adminPassword").value });
    btn.disabled = false;
    if (error) { msg.textContent = "That email and password don't match."; return; }
    $("adminPassword").value = "";
    start();
  });
  async function signOut() { await sb.auth.signOut(); show("signInView"); }
  $("adminSignOut").addEventListener("click", signOut);
  $("noticeSignOut").addEventListener("click", signOut);

  async function rows(query) {
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  async function load() {
    const [families, members, profiles, students, teachers] = await Promise.all([
      rows(sb.from("family_groups").select("id,name")),
      rows(sb.from("family_members").select("family_id,profile_id,member_role")),
      rows(sb.from("profiles").select("id,display_name,role")),
      rows(sb.from("students").select("id,family_id,display_name,date_of_birth,profile_id")),
      rows(sb.from("teacher_assignments").select("teacher_profile_id,student_id"))
    ]);
    const all = { families, members, profiles, students, teachers };
    renderFamilies(core.familySummaries(all));
    renderAccounts(core.accountList(all));
  }

  function renderFamilies(list) {
    const host = $("familyList");
    host.replaceChildren();
    $("familyCount").textContent = list.length === 1 ? "1 family" : list.length + " families";
    if (!list.length) { host.append(el("p", { class: "empty", text: "No families yet." })); return; }
    for (const f of list) {
      const card = el("div", { "data-family": f.id, style: "border-top:1px solid var(--line);padding:12px 0" });
      card.append(el("h3", { style: "margin:0 0 2px;font-size:17px", text: f.name }));
      card.append(el("p", { class: "sub", style: "margin:0 0 8px", text: "Guardians: " + (f.guardians.join(", ") || "none") }));
      if (f.learners.length) {
        const body = el("tbody");
        for (const l of f.learners) body.append(learnerRow(l));
        card.append(el("div", { class: "tablewrap" }, [el("table", {}, [
          el("thead", {}, [el("tr", {}, ["Learner", "Birth date", "Age", "Teacher", "Login"].map(t => el("th", { text: t })))]),
          body
        ])]));
      } else card.append(el("p", { class: "empty", text: "No learners yet." }));
      card.append(addLearnerForm(f));
      host.append(card);
    }
  }

  function learnerRow(l) {
    const date = el("input", { type: "date", "aria-label": "Birth date of " + l.name, value: l.dateOfBirth || "" });
    const save = el("button", { type: "button", class: "light small", text: "Save" });
    const msg = el("span", { class: "sub" });
    save.addEventListener("click", async () => {
      save.disabled = true;
      msg.textContent = "";
      const check = core.checkNewLearner(l.name, date.value);
      if (check.error) { msg.textContent = check.error; save.disabled = false; return; }
      const { error } = await sb.from("students").update({ date_of_birth: check.row.date_of_birth }).eq("id", l.id);
      save.disabled = false;
      if (error) { msg.textContent = "Not saved: " + error.message; return; }
      await load();
    });
    return el("tr", { "data-learner": l.id }, [
      el("td", { text: l.name }),
      el("td", {}, [date, " ", save, " ", msg]),
      el("td", { text: l.age == null ? "Not set" : String(l.age) }),
      el("td", { text: l.teachers.join(", ") || "None assigned" }),
      el("td", { text: l.hasLogin ? "Yes" : "No" })
    ]);
  }

  function addLearnerForm(f) {
    const name = el("input", { type: "text", "aria-label": "New learner's name in " + f.name, maxlength: String(core.NAME_MAX) });
    const date = el("input", { type: "date", "aria-label": "New learner's birth date in " + f.name });
    const go = el("button", { type: "submit", text: "Add learner" });
    const msg = el("p", { class: "msg", role: "alert" });
    const form = el("form", { "data-add-learner": f.id, style: "margin-top:10px" }, [
      el("div", { class: "row" }, [
        el("div", {}, [el("label", { text: "New learner's name" }), name]),
        el("div", {}, [el("label", { text: "Birth date (optional)" }), date]),
        el("div", { style: "flex:0" }, [go])
      ]), msg
    ]);
    form.addEventListener("submit", async e => {
      e.preventDefault();
      msg.textContent = "";
      const check = core.checkNewLearner(name.value, date.value);
      if (check.error) { msg.textContent = check.error; return; }
      go.disabled = true;
      const { error } = await sb.from("students").insert({ family_id: f.id, ...check.row });
      go.disabled = false;
      if (error) { msg.textContent = "Not added: " + error.message; return; }
      await load();
    });
    return form;
  }

  function renderAccounts(list) {
    const body = $("accountRows");
    body.replaceChildren();
    for (const a of list) {
      body.append(el("tr", { "data-account": a.id }, [
        el("td", { text: a.name }),
        el("td", { text: a.role }),
        el("td", { text: a.families.join(", ") || "None" }),
        el("td", { text: a.teaches ? a.teaches + (a.teaches === 1 ? " learner" : " learners") : "None" })
      ]));
    }
  }

  async function start() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return show("signInView");
    const { data: me } = await sb.from("profiles").select("role").eq("id", session.user.id).limit(1);
    if (!core.isAdmin(me && me[0])) {
      return notice("This page is for the academy admin", "You're signed in with a parent, teacher or learner login. Use the parent dashboard instead.");
    }
    show("adminView");
    try { await load(); }
    catch (e) { notice("Could not load the academy's records", e.message || String(e)); }
  }

  function boot() {
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || !window.supabase || !core) {
      return notice("Admin sign-in isn't available here", "Open Zivora from its web address to sign in.");
    }
    sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    start().catch(() => notice("Something went wrong", "Please try again in a moment."));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
