// Zivora academy admin page: the admin login, which belongs to no family,
// sees every family's learners and the academy's accounts; invites families
// and teachers; links teachers to learners; adds a learner, sets a birth date,
// archives or restores a learner, and resets a learner's password (the admin
// types it; the server never sends it back). Reads and simple changes go through the
// database's own rules (zivora_is_admin() in Row Level Security); account
// changes go through the server (/api/admin), which checks the same thing.
// A parent who opens this page reads nothing extra.
// Deleting a learner is left out on purpose: it removes all their records.
(function () {
  const cfg = window.ZIVORA_CONFIG || {};
  const core = window.ZivoraAdminCore;
  const $ = id => document.getElementById(id);
  const views = ["signInView", "noticeView", "adminView"];
  let sb = null;
  let teacherChoices = [];
  let usernames = new Map();   // learner id -> username they sign in with
  let quranLinks = [];   // Quran-only teacher links (045): { teacher_profile_id, student_id }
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

  async function api(method, path, body) {
    const token = (await sb.auth.getSession()).data.session?.access_token;
    const r = await fetch("/api/admin" + path, {
      method, headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || "Something went wrong. Please try again.");
    return data;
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

  // ---------- invitations ----------
  function showLink(who, link) {
    $("linkFor").textContent = "Sign-up link for " + who + ":";
    $("linkText").value = link;
    $("linkBox").hidden = false;
    $("linkText").select();
  }
  $("copyLink").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("linkText").value); }
    catch (_) { $("linkText").select(); document.execCommand("copy"); }
    $("copyLink").textContent = "Copied";
    setTimeout(() => { $("copyLink").textContent = "Copy"; }, 2000);
  });
  function inviteForm(formId, buttonId, kind, emailId, nameId) {
    $(formId).addEventListener("submit", async e => {
      e.preventDefault();
      $("inviteMsg").textContent = "";
      $("linkBox").hidden = true;
      $(buttonId).disabled = true;
      try {
        const name = $(nameId).value.trim();
        const r = await api("POST", "/invites", { kind, email: $(emailId).value, name });
        showLink((kind === "family" ? "the " + name + " family" : name) + " (" + r.email + ")", r.link);
        $(emailId).value = ""; $(nameId).value = "";
        await load();
      } catch (err) { $("inviteMsg").textContent = err.message; }
      $(buttonId).disabled = false;
    });
  }
  inviteForm("inviteFamilyForm", "inviteFamily", "family", "familyEmail", "familyName");
  inviteForm("addTeacherForm", "addTeacher", "teacher", "teacherEmail", "teacherName");

  // A teacher's login without email: a username and a password the admin
  // types (like a child's login). The server never sends the password back.
  $("teacherLoginForm").addEventListener("submit", async e => {
    e.preventDefault();
    $("inviteMsg").textContent = "";
    $("linkBox").hidden = true;
    const name = $("tlName").value.trim(), username = $("tlUsername").value.trim().toLowerCase();
    const p1 = $("tlPassword").value, p2 = $("tlPassword2").value;
    if (p1.length < 6) { $("inviteMsg").textContent = "Passwords need at least 6 characters."; return; }
    if (p1 !== p2) { $("inviteMsg").textContent = "The two passwords don't match."; return; }
    $("makeTeacherLogin").disabled = true;
    try {
      const r = await api("POST", "/teachers/logins", { name, username, password: p1 });
      for (const id of ["tlName", "tlUsername", "tlPassword", "tlPassword2"]) $(id).value = "";
      $("inviteMsg").textContent = r.name + " can now sign in at the teacher sign-in with the username " + r.username + " and the password you typed. Link them to learners under each learner's Teachers.";
      await load();
    } catch (err) { $("inviteMsg").textContent = err.message; }
    $("makeTeacherLogin").disabled = false;
  });
  async function renderTeacherLogins(profiles) {
    const host = $("teacherLoginList");
    if (!host) return;
    const r = await api("GET", "/teachers/logins").catch(() => null);
    host.replaceChildren();
    if (!r || !r.logins.length) return;
    const nameOf = new Map(profiles.map(p => [p.id, p.display_name]));
    host.append(el("h3", { class: "minor", style: "margin:6px 0 2px", text: "Teacher logins without email" }));
    for (const t of r.logins.slice().sort((a, b) => a.username.localeCompare(b.username))) {
      const who = { id: t.profile_id, name: nameOf.get(t.profile_id) || t.username };
      host.append(el("p", { "data-teacher-login": t.username, style: "margin:4px 0" }, [
        el("span", { text: who.name + " · username " + t.username + " " }),
        resetPassword(who, t.username, "/teachers/" + t.profile_id + "/password")]));
    }
  }

  function renderPending(list) {
    const host = $("pendingList");
    host.replaceChildren();
    if (!list.length) { host.append(el("p", { class: "empty", text: "None." })); return; }
    for (const i of list) {
      const again = el("button", { type: "button", class: "light small", text: "New link" });
      again.addEventListener("click", async () => {
        $("inviteMsg").textContent = "";
        again.disabled = true;
        try { const r = await api("POST", "/invites/link", { email: i.email }); showLink("the " + i.family + " family (" + r.email + ")", r.link); }
        catch (err) { $("inviteMsg").textContent = err.message; }
        again.disabled = false;
      });
      host.append(el("p", { "data-pending": i.email, style: "margin:4px 0" }, [i.family + " · " + i.email + " · invited " + i.invitedOn + " ", again]));
    }
  }

  // ---------- dashboard ----------
  const day = iso => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const fmt = n => Number(n || 0).toLocaleString("en-GB");
  async function loadSummary() {
    $("dashMsg").textContent = "";
    let d;
    try { d = await api("GET", "/summary"); }
    catch (err) { $("dashMsg").textContent = err.message; return; }
    $("dashMonth").textContent = "Month from " + day(d.monthStart);
    const tile = (n, label, id) => el("div", { class: "tile", "data-tile": id }, [el("b", { text: fmt(n) }), el("span", { text: label })]);
    $("dashTiles").replaceChildren(
      tile(d.families, d.families === 1 ? "family" : "families", "families"),
      tile(d.learners.active, "active learners" + (d.learners.archived ? " (" + d.learners.archived + " archived)" : ""), "learners"),
      tile(d.accounts.parents, "parent logins", "parents"),
      tile(d.accounts.teachers, d.accounts.teachers === 1 ? "teacher" : "teachers", "teachers"),
      tile(d.invitesPending, "families invited, not set up", "invites")
    );
    const w = d.checkinsWaiting;
    $("dashWaiting").replaceChildren(
      el("p", { "data-dash": "checkins", style: "margin:2px 0" }, [w.count
        ? fmt(w.count) + " check-in" + (w.count === 1 ? "" : "s") + " to approve, oldest from " + day(w.oldest) + ". "
        : "No check-ins to approve. ", w.count ? el("a", { href: "/teacher.html", text: "Teacher review" }) : ""]),
      el("p", { "data-dash": "pathways", style: "margin:2px 0", text: d.pathwaysWaiting ? fmt(d.pathwaysWaiting) + " learning path draft" + (d.pathwaysWaiting === 1 ? "" : "s") + " to approve." : "No learning path drafts waiting." })
    );
    $("dashWellbeing").replaceChildren(...(d.wellbeingThisWeek.length
      ? d.wellbeingThisWeek.map(a => el("p", { "data-dash": "wellbeing", style: "margin:2px 0", text: a.learner + ": " + a.kind.toLowerCase() + " stopped, " + day(a.at) }))
      : [el("p", { class: "empty", "data-dash": "wellbeing-none", style: "margin:2px 0", text: "None." })]));
    const ai = d.aiThisMonth;
    $("dashAi").replaceChildren(
      el("p", { "data-dash": "ai", style: "margin:2px 0", text: fmt(ai.checkins) + " check-ins and " + fmt(ai.tutorSessions) + " tutor sessions, " + fmt(ai.aiCalls) + " AI calls." }),
      el("p", { class: "sub", style: "margin:2px 0", text: "Tokens: " + fmt(ai.tokens.input) + " in, " + fmt(ai.tokens.output + ai.tokens.reasoning) + " out." }),
      el("p", { "data-dash": "cost", style: "margin:2px 0", text: ai.costUsd == null ? "Cost shows once the AI prices are set on Railway." : "About $" + ai.costUsd.toFixed(2) + " so far." })
    );
  }

  // ---------- privacy and records ----------
  const when = iso => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  async function loadRecords(all) {
    const [consents, changes] = await Promise.all([
      rows(sb.from("consents").select("family_id,profile_id,wording_version,agreed_at")),
      rows(sb.from("audit_log").select("id,at,actor,actor_kind,table_name,action,student_id,family_id,changed_columns").order("at", { ascending: false }).limit(50))
    ]);
    const version = (window.ZivoraPrivacy || {}).VERSION || "";
    const c = core.consentRows({ consents, families: all.families, members: all.members, profiles: all.profiles }, version);
    $("consentMissing").replaceChildren(c.missing.length
      ? el("p", { "data-consent-missing": "", style: "margin:2px 0 6px", text: "Not yet agreed to the current wording: " + c.missing.map(m => m.who + " (" + m.family + ")").join(", ") + ". They are asked when they next sign in." })
      : el("p", { class: "sub", style: "margin:2px 0 6px", text: "Every guardian has agreed to the current wording." }));
    $("consentRows").replaceChildren(...c.agreed.map(a => el("tr", { "data-consent": "" }, [
      el("td", { text: a.family }), el("td", { text: a.who }),
      el("td", { text: a.version + (a.current ? " (current)" : "") }), el("td", { text: day(a.at) })
    ])));
    const changeList = core.changeRows(changes, all);
    $("changeRows").replaceChildren(...(changeList.length ? changeList.map(r => el("tr", { "data-change": String(r.id) }, [
      el("td", { text: when(r.at) }), el("td", { text: r.who }), el("td", { text: r.what }),
      el("td", { text: r.learner + (r.family ? (r.learner ? ", " : "") + r.family : "") }), el("td", { text: r.fields })
    ])) : [el("tr", {}, [el("td", { colspan: "5", class: "empty", text: "No changes recorded yet." })])]));
  }

  // ---------- fees (owner and finance admins; kept in Zivora for now) ----------
  async function loadFees() {
    const canFees = myLevel === "owner" || myLevel === "finance";
    $("feesCard").hidden = !canFees;
    if (!canFees) return;
    const [fam, fees] = await Promise.all([
      sb.from("family_groups").select("id,name").is("left_at", null).order("name"),
      sb.from("fee_invoices").select("id,family_id,title,amount,due_on,status,paid_on,paid_how").order("due_on", { ascending: false })
    ]);
    if (fam.error || fees.error) { $("feeMsg").textContent = "Could not load the fees: " + (fam.error || fees.error).message; return; }
    const families = fam.data || [], list = fees.data || [];
    const nameOf = new Map(families.map(f => [f.id, f.name]));
    const keep = $("feeFamily").value;
    $("feeFamily").replaceChildren(el("option", { value: "", text: "Choose a family" }), ...families.map(f => el("option", { value: f.id, text: f.name })));
    $("feeFamily").value = keep;
    const today = todayHere();
    const t = core.feeTotals(list, today);
    $("feeTotals").textContent = "Still due: " + core.rupees(t.due) + " (" + t.dueCount + (t.dueCount === 1 ? " fee" : " fees") + "), of which " +
      core.rupees(t.overdue) + " is past its due date. Paid this month: " + core.rupees(t.paidThisMonth) + ".";
    $("feeRows").replaceChildren(...(list.length ? list.map(f => {
      const late = f.status === "due" && f.due_on < today;
      const status = f.status === "paid" ? "Paid " + f.paid_on + (f.paid_how ? ", " + f.paid_how : "") : f.status === "cancelled" ? "Cancelled" : late ? "Overdue" : "Due";
      const act = el("td");
      if (f.status === "due") {
        const paid = el("button", { type: "button", class: "light small", "data-fee-paid": f.id, text: "Mark paid" });
        paid.addEventListener("click", async () => {
          const how = prompt("How was it paid? For example: cash, bank transfer, JazzCash", "Bank transfer");
          if (how === null) return;
          const { error } = await sb.from("fee_invoices").update({ status: "paid", paid_on: today, paid_how: how.trim().slice(0, 120) || null }).eq("id", f.id);
          $("feeMsg").textContent = error ? "Could not mark it paid: " + error.message : "Marked paid.";
          await loadFees();
        });
        const cancel = el("button", { type: "button", class: "light small", "data-fee-cancel": f.id, text: "Cancel" });
        cancel.addEventListener("click", async () => {
          if (!confirm("Cancel \u201c" + f.title + "\u201d for " + (nameOf.get(f.family_id) || "this family") + "? The family will see it as cancelled.")) return;
          const { error } = await sb.from("fee_invoices").update({ status: "cancelled" }).eq("id", f.id);
          $("feeMsg").textContent = error ? "Could not cancel it: " + error.message : "Cancelled.";
          await loadFees();
        });
        act.append(paid, document.createTextNode(" "), cancel);
      }
      return el("tr", { "data-fee": f.id }, [el("td", { text: nameOf.get(f.family_id) || "A family that left" }), el("td", { text: f.title }),
        el("td", { text: core.rupees(f.amount) }), el("td", { text: f.due_on }), el("td", { text: status }), act]);
    }) : [el("tr", {}, [el("td", { colspan: "6", class: "empty", text: "No fees yet." })])]));
  }
  $("feeForm").addEventListener("submit", async e => {
    e.preventDefault();
    const c = core.checkFee({ familyId: $("feeFamily").value, title: $("feeTitle").value, amount: $("feeAmount").value, dueOn: $("feeDue").value });
    if (c.error) { $("feeMsg").textContent = c.error; return; }
    $("feeAdd").disabled = true;
    const { error } = await sb.from("fee_invoices").insert(c.row);
    $("feeAdd").disabled = false;
    if (error) { $("feeMsg").textContent = "Could not add the fee: " + error.message; return; }
    $("feeMsg").textContent = "Added. The family sees it on their dashboard.";
    $("feeTitle").value = ""; $("feeAmount").value = "";
    await loadFees();
  });

  // ---------- admin logins and levels (owner admins only) ----------
  const LEVEL_NAMES = { owner: "Owner", academic: "Academic coordinator", finance: "Finance" };
  let myLevel = null;
  async function loadAdmins() {
    $("adminsCard").hidden = myLevel !== "owner";
    if (myLevel !== "owner") return;
    let r;
    try { r = await api("GET", "/admins"); }
    catch (err) { $("adminsMsg").textContent = err.message; return; }
    const myId = (await sb.auth.getSession()).data.session?.user?.id;
    $("adminRows").replaceChildren(...r.admins.map(a => {
      const cell = el("td");
      if (a.id === myId) cell.append(document.createTextNode(LEVEL_NAMES[a.level] + " (you)"));
      else {
        const pick = el("select", { "aria-label": "Level for " + a.name, "data-admin-level": a.id });
        for (const [v, t] of Object.entries(LEVEL_NAMES)) { const o = el("option", { value: v, text: t }); if (v === a.level) o.selected = true; pick.append(o); }
        pick.addEventListener("change", async () => {
          $("adminsMsg").textContent = "";
          try { await api("POST", "/admins/" + a.id + "/level", { level: pick.value }); $("adminsMsg").textContent = a.name + " is now " + LEVEL_NAMES[pick.value].toLowerCase() + "."; }
          catch (err) { $("adminsMsg").textContent = err.message; pick.value = a.level; }
          await loadAdmins();
        });
        cell.append(pick);
      }
      return el("tr", { "data-admin": a.id }, [el("td", { text: a.name }), el("td", { text: a.email }), cell, el("td", { text: a.signedIn ? "Yes" : "Not yet" })]);
    }));
  }
  $("addAdminForm").addEventListener("submit", async e => {
    e.preventDefault();
    $("adminsMsg").textContent = "";
    $("addAdmin").disabled = true;
    try {
      const name = $("adminInviteName").value.trim();
      const r = await api("POST", "/invites", { kind: "admin", email: $("adminInviteEmail").value, name, level: $("adminInviteLevel").value });
      showLink(name + " (" + r.email + ")", r.link);
      $("adminInviteEmail").value = ""; $("adminInviteName").value = "";
      $("adminsMsg").textContent = "The sign-up link is in Invite people above. Send it to them yourself.";
      await loadAdmins();
    } catch (err) { $("adminsMsg").textContent = err.message; }
    $("addAdmin").disabled = false;
  });

  // ---------- announcements (in the app only) ----------
  const todayHere = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  async function loadAnnouncements() {
    const { data, error } = await sb.from("announcements").select("id,title,body,audience,show_until,created_at").order("created_at", { ascending: false });
    if (error) { $("announceMsg").textContent = "Could not load the announcements: " + error.message; return; }
    const today = todayHere();
    $("announceList").replaceChildren(...((data || []).length ? data.map(a => {
      const ended = a.show_until && a.show_until < today;
      const remove = el("button", { type: "button", "data-remove-notice": a.id, "aria-label": "Remove " + a.title, text: "Remove" });
      remove.addEventListener("click", async () => {
        if (!confirm("Remove \u201c" + a.title + "\u201d? Families and teachers will stop seeing it.")) return;
        const { error: e } = await sb.from("announcements").delete().eq("id", a.id);
        $("announceMsg").textContent = e ? "Could not remove it: " + e.message : "Removed.";
        await loadAnnouncements();
      });
      return el("div", { "data-notice": a.id, style: "border-top:1px solid var(--line);padding:8px 0" }, [
        el("strong", { text: a.title }),
        el("span", { class: "sub", style: "margin-left:8px", text: "For " + core.AUDIENCES[a.audience].toLowerCase() + ", posted " + a.created_at.slice(0, 10) +
          (a.show_until ? (ended ? ", ended " : ", shows until ") + a.show_until : "") }),
        el("p", { style: "margin:4px 0;white-space:pre-wrap", text: a.body }),
        remove
      ]);
    }) : [el("p", { class: "empty", text: "No announcements yet." })]));
  }
  $("announceForm").addEventListener("submit", async e => {
    e.preventDefault();
    const c = core.checkAnnouncement({ title: $("announceTitle").value, body: $("announceBody").value, audience: $("announceAudience").value, showUntil: $("announceUntil").value }, todayHere());
    if (c.error) { $("announceMsg").textContent = c.error; return; }
    $("announcePost").disabled = true;
    const { error } = await sb.from("announcements").insert(c.row);
    $("announcePost").disabled = false;
    if (error) { $("announceMsg").textContent = "Could not post it: " + error.message; return; }
    $("announceMsg").textContent = "Posted. It shows the next time they open the app.";
    $("announceTitle").value = ""; $("announceBody").value = ""; $("announceUntil").value = "";
    await loadAnnouncements();
  });

  // ---------- reports (totals only) ----------
  async function loadReports() {
    const from = $("reportFrom").value, to = $("reportTo").value;
    const qs = new URLSearchParams();
    if (from) qs.set("from", from);
    if (to) qs.set("to", to);
    $("reportMsg").textContent = "";
    let r;
    try { r = await api("GET", "/reports" + (qs.toString() ? "?" + qs : "")); }
    catch (err) { $("reportMsg").textContent = err.message; return; }
    $("reportFrom").value = r.from; $("reportTo").value = r.to;
    const T = r.totals;
    $("reportSummary").textContent = r.activeLearners + (r.activeLearners === 1 ? " learner" : " learners") +
      " used the tutor or check-ins from " + r.from + " to " + r.to + ": " + T.tutorSessions + " tutor sessions, " +
      T.checkinsApproved + " check-ins approved, " + T.observations + " teacher observations, " + T.lessonsDelivered + " lessons taught.";
    const td = t => el("td", { text: String(t) });
    const empty = (cols, text) => [el("tr", {}, [el("td", { colspan: String(cols), class: "empty", text })])];
    const levels = l => Object.keys(l).sort().map(k => k + " " + l[k]).join(", ") || "None";
    $("reportSubjects").replaceChildren(...(r.bySubject.length ? r.bySubject.map(s => el("tr", { "data-report-subject": s.subject }, [
      td(s.subject), td(s.checkinsStarted), td(s.checkinsApproved), td(levels(s.levels)), td(s.tutorSessions),
      td(s.observations), td(s.lessonsPlanned), td(s.lessonsDelivered)
    ])) : empty(8, "Nothing recorded in these dates.")));
    $("reportMastery").replaceChildren(...(r.mastery.length ? r.mastery.map(m => el("tr", { "data-mastery": m.subject }, [
      td(m.subject), ...["Not assessed", "Introduced", "Developing", "Supported understanding", "Demonstrated independently", "Secure mastery", "Retention confirmed"].map(k => td(m.counts[k] || 0))
    ])) : empty(6, "No skills tracked yet.")));
    $("reportTeachers").replaceChildren(...(r.teachers.length ? r.teachers.map(t => el("tr", { "data-report-teacher": t.name }, [
      td(t.name + (t.role === "admin" ? " (admin)" : t.role === "parent" ? " (parent)" : "")), td(t.learners),
      td(t.checkinsApproved), td(t.observations), td(t.lessonsRequested)
    ])) : empty(5, "No teacher activity yet.")));
  }
  $("reportForm").addEventListener("submit", e => { e.preventDefault(); loadReports(); });

  // ---------- curriculum and AI settings (view only) ----------
  async function loadCurriculum() {
    let v;
    try { v = await api("GET", "/curriculum"); }
    catch (err) { $("curriculumMsg").textContent = err.message; return; }
    $("curriculumVersion").textContent = "Zivora version " + v.version + (v.commit ? ", live code " + v.commit.slice(0, 7) : "") +
      ". To change a subject, objective or the AI's instructions, ask Claude: the change is tested and you approve it before it goes live.";
    const yes = b => b ? "Yes" : "Not yet";
    $("subjectRows").replaceChildren(...v.subjects.map(s => el("tr", { "data-subject": s.name }, [
      el("td", { text: s.name + (s.optional ? " (optional per learner)" : "") }),
      el("td", { text: s.strands.map(st => st.name).join(", ") }),
      el("td", { text: String(s.objectives) }),
      el("td", { text: yes(s.inTutor) }),
      el("td", { text: yes(s.inCheckins) })
    ])));
    const m = v.models;
    $("modelList").replaceChildren(...[
      "Tutor: " + m.tutor, "Check-ins: " + m.checkins, "Listening: " + m.listening, "Speaking: " + m.speaking,
      "Check-in results " + (m.autoApprove ? "count at once (auto-approve is on)" : "wait for the teacher's approval")
    ].map(t => el("p", { style: "margin:2px 0", text: t })));
    const t = v.tutor.limits, c = v.checkins.limits;
    $("limitList").replaceChildren(...[
      "Tutor: " + t.sessionsPerDay + " sessions a day, up to " + t.maxMinutes + " minutes and " + t.learnerMessages + " messages each",
      "Check-ins: " + c.perSubjectPerDay + " per subject a day, up to " + c.maxQuestions + " questions and " + c.maxMinutes + " minutes",
      "Levels: " + Object.entries(v.checkins.levels).map(([k, a]) => k + " " + a).join(", ")
    ].map(x => el("p", { style: "margin:2px 0", text: x })));
    const link = (href, text) => el("p", { style: "margin:2px 0" }, [el("a", { href, target: "_blank", rel: "noopener", text })]);
    const L = v.links;
    $("historyLinks").replaceChildren(
      link(L.history, "Changes to the tutor's instructions"), link(L.checkinHistory, "Changes to check-ins"),
      link(L.frameworkHistory, "Changes to the Mastery Framework"), link(L.framework, "Mastery Framework document"),
      ...(L.curriculum ? [link(L.curriculum, "Curriculum framework document"), link(L.curriculumHistory, "Changes to the curriculum map")] : []),
      link(L.blueprint, "AI Agent Blueprint"), link(L.changelog, "Changelog"),
      el("p", { class: "sub", style: "margin:2px 0", text: "These open on GitHub, signed in to the academy's account." }));
    $("tutorInstructions").textContent = v.tutor.exampleInstructions;
    // The full map loads the first time it is opened.
    const det = $("curriculumMapDetails");
    if (det && window.ZivoraCurriculumMap && !det.dataset.wired) {
      det.dataset.wired = "1";
      det.addEventListener("toggle", () => {
        if (det.open) window.ZivoraCurriculumMap.mount($("curriculumMapHost"), async () => (await sb.auth.getSession()).data.session?.access_token, { cardId: "adminCurriculumMap" }).catch(() => {});
      });
    }
  }

  // ---------- families and learners ----------
  async function rows(query) {
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  async function load() {
    const [families, members, profiles, students, teachers, inv, logins] = await Promise.all([
      rows(sb.from("family_groups").select("id,name")),
      rows(sb.from("family_members").select("family_id,profile_id,member_role")),
      rows(sb.from("profiles").select("id,display_name,role")),
      rows(sb.from("students").select("id,family_id,display_name,date_of_birth,profile_id,enrolment_status")),
      rows(sb.from("teacher_assignments").select("teacher_profile_id,student_id")),
      api("GET", "/invites").catch(() => ({ invites: [] })),
      api("GET", "/learners/logins").catch(() => ({ logins: [] })),
      // Quran-only teachers (045); before it is applied this read just returns nothing.
      sb.from("quran_teachers").select("teacher_profile_id,student_id").then(r => (r.error ? [] : r.data || []))
    ]).then(r => { quranLinks = r[7]; return r; });
    usernames = new Map((logins.logins || []).map(l => [l.student_id, l.username]));
    const all = { families, members, profiles, students, teachers };
    teacherChoices = core.teacherOptions(profiles);
    renderPending(core.pendingInvites(inv.invites));
    renderFamilies(core.familySummaries(all));
    renderAccounts(core.accountList(all));
    await renderTeacherLogins(profiles);
    await loadSummary();
    await loadCurriculum();
    await loadReports();
    await loadAdmins();
    await loadFees();
    await loadAnnouncements();
    try { await loadRecords(all); } catch (err) { $("dashMsg").textContent = "Could not load the records: " + err.message; }
    if (window.ZivoraAdminTeachers) {
      try { await window.ZivoraAdminTeachers.load({ sb, el }); } catch { /* the teachers card stays empty */ }
    }
    if (window.ZivoraLevels && $("levelsAdminPick")) {
      // Stages (046), one learner at a time.
      const pick = $("levelsAdminPick"), was = pick.value;
      const active = students.filter(s => s.enrolment_status !== "withdrawn");
      pick.replaceChildren(el("option", { value: "", text: "Choose a learner" }), ...active.map(s => el("option", { value: s.id, text: s.display_name })));
      if (active.some(s => s.id === was)) pick.value = was;
      const showLevels = () => pick.value
        ? window.ZivoraLevels.mount($("levelsAdminHost"), { getToken: async () => (await sb.auth.getSession()).data.session?.access_token, studentId: pick.value, name: pick.selectedOptions[0]?.textContent || "" }).catch(() => {})
        : $("levelsAdminHost").replaceChildren();
      pick.onchange = showLevels;
      showLevels();
    }
    if (window.ZivoraAdminQuran) {
      try { await window.ZivoraAdminQuran.load({ sb, el, students }); } catch { /* the Quran card stays empty */ }
    }
    if (window.ZivoraAdminLeave) {
      try { await window.ZivoraAdminLeave.load({ sb, el }); } catch { /* the leave card stays empty */ }
    }
    if (window.ZivoraAdminTimetable) {
      try { await window.ZivoraAdminTimetable.load({ sb, core, el, students, profiles, teacherChoices, reload: load }); }
      catch (err) { $("classMsg").textContent = "Could not load the timetable: " + err.message; }
    }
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
          el("thead", {}, [el("tr", {}, ["Learner", "Birth date", "Age", "Teachers", "Login", "Status"].map(t => el("th", { text: t })))]),
          body
        ])]));
      } else card.append(el("p", { class: "empty", text: "No learners yet." }));
      card.append(addLearnerForm(f));
      host.append(card);
    }
  }

  function learnerRow(l) {
    const msg = el("span", { class: "sub", role: "alert" });
    const fail = err => { msg.textContent = err.message || String(err); };

    const date = el("input", { type: "date", "aria-label": "Birth date of " + l.name, value: l.dateOfBirth || "" });
    const save = el("button", { type: "button", class: "light small", "data-action": "save-date", text: "Save" });
    save.addEventListener("click", async () => {
      msg.textContent = "";
      const check = core.checkNewLearner(l.name, date.value);
      if (check.error) { msg.textContent = check.error; return; }
      save.disabled = true;
      const { error } = await sb.from("students").update({ date_of_birth: check.row.date_of_birth }).eq("id", l.id);
      save.disabled = false;
      if (error) { msg.textContent = "Not saved: " + error.message; return; }
      await load();
    });

    const teacherCell = el("td", { "data-teachers": l.id });
    for (const t of l.teachers) {
      const x = el("button", { type: "button", "data-remove-teacher": t.id, "aria-label": "Remove " + t.name + " as " + l.name + "'s teacher", text: "×" });
      x.addEventListener("click", async () => {
        if (!confirm("Remove " + t.name + " as " + l.name + "'s teacher? They will stop seeing " + l.name + "'s check-ins and sessions.")) return;
        const { error } = await sb.from("teacher_assignments").delete().eq("teacher_profile_id", t.id).eq("student_id", l.id);
        if (error) return fail(error);
        await load();
      });
      teacherCell.append(el("span", { class: "chip" }, [t.name, x]));
    }
    const pick = el("select", { "aria-label": "Add a teacher for " + l.name }, [el("option", { value: "", text: "Add teacher…" })]);
    // A Quran-only teacher is never offered here for the same learner: a full link opens all their records.
    for (const o of teacherChoices) if (!l.teachers.some(t => t.id === o.id) && !quranLinks.some(q => q.student_id === l.id && q.teacher_profile_id === o.id)) pick.append(el("option", { value: o.id, text: o.label }));
    pick.addEventListener("change", async () => {
      if (!pick.value) return;
      const { error } = await sb.from("teacher_assignments").insert({ teacher_profile_id: pick.value, student_id: l.id });
      if (error) return fail(error);
      await load();
    });
    teacherCell.append(pick);
    // A Quran-only teacher (045): sees only Quran for this learner, never their other records.
    const nameOf = new Map(teacherChoices.map(o => [o.id, o.label.replace(/ \([^)]*\)$/, "")]));
    const quran = quranLinks.filter(q => q.student_id === l.id);
    for (const q of quran) {
      const name = nameOf.get(q.teacher_profile_id) || "A teacher";
      const x = el("button", { type: "button", "data-remove-quran-teacher": q.teacher_profile_id, "aria-label": "Remove " + name + " as " + l.name + "'s Quran teacher", text: "×" });
      x.addEventListener("click", async () => {
        if (!confirm("Remove " + name + " as " + l.name + "'s Quran teacher? She will stop seeing " + l.name + "'s Quran notes.")) return;
        const { error } = await sb.from("quran_teachers").delete().eq("teacher_profile_id", q.teacher_profile_id).eq("student_id", l.id);
        if (error) return fail(error);
        await load();
      });
      teacherCell.append(el("span", { class: "chip", "data-quran-teacher": q.teacher_profile_id }, [name + " (Quran only)", x]));
    }
    const quranPick = el("select", { "aria-label": "Add a Quran-only teacher for " + l.name }, [el("option", { value: "", text: "Add Quran-only teacher…" })]);
    for (const o of teacherChoices) if (o.role === "teacher" && !quran.some(q => q.teacher_profile_id === o.id) && !l.teachers.some(t => t.id === o.id)) quranPick.append(el("option", { value: o.id, text: o.label }));
    quranPick.addEventListener("change", async () => {
      if (!quranPick.value) return;
      const { error } = await sb.from("quran_teachers").insert({ teacher_profile_id: quranPick.value, student_id: l.id });
      if (error) return fail(error);
      await load();
    });
    if (quranPick.options.length > 1) teacherCell.append(quranPick);

    const statusBtn = el("button", { type: "button", class: "light small", "data-action": l.archived ? "restore" : "archive", text: l.archived ? "Restore" : "Archive" });
    statusBtn.addEventListener("click", async () => {
      const question = l.archived
        ? "Restore " + l.name + "? Their card comes back on the family dashboard and their own login works again."
        : "Archive " + l.name + "? All their records are kept. Their card leaves the family dashboard and their own login stops working until you restore them.";
      if (!confirm(question)) return;
      statusBtn.disabled = true;
      try { await api("POST", "/learners/" + l.id + "/status", { status: l.archived ? "active" : "withdrawn" }); await load(); }
      catch (err) { fail(err); statusBtn.disabled = false; }
    });

    const loginCell = el("td", { "data-login": l.id });
    if (l.hasLogin) {
      const username = usernames.get(l.id);
      loginCell.append(el("span", { text: username ? "Username: " + username + " " : "Yes " }));
      if (username) loginCell.append(resetPassword(l, username));
    } else loginCell.append(el("span", { text: "No" }));

    return el("tr", { "data-learner": l.id, class: l.archived ? "archived" : "" }, [
      el("td", { text: l.name }),
      el("td", {}, [date, " ", save, " ", msg]),
      el("td", { text: l.age == null ? "Not set" : String(l.age) }),
      teacherCell,
      loginCell,
      el("td", {}, [el("span", { text: (l.archived ? "Archived" : "Active") + " " }), statusBtn])
    ]);
  }

  // Reset password: the admin types the new one twice. It is sent once to
  // the server, cleared from the page and never shown back.
  function resetPassword(l, username, path = "/learners/" + l.id + "/password") {
    const open = el("button", { type: "button", class: "light small", "data-action": "reset-password", text: "Reset password" });
    const p1 = el("input", { type: "password", autocomplete: "new-password", "data-reset-new": l.id, "aria-label": "New password for " + l.name, maxlength: "72" });
    const p2 = el("input", { type: "password", autocomplete: "new-password", "data-reset-again": l.id, "aria-label": "New password again for " + l.name, maxlength: "72" });
    const save = el("button", { type: "submit", class: "small", "data-reset-save": l.id, text: "Save password" });
    const cancel = el("button", { type: "button", class: "light small", text: "Cancel" });
    const msg = el("p", { class: "sub", role: "alert", "data-reset-msg": l.id, style: "margin:4px 0 0" });
    const form = el("form", { hidden: "", "data-reset-form": l.id, style: "margin-top:6px" }, [
      el("label", { class: "sub", text: "New password for " + username + " (at least 6 characters)" }), p1,
      el("label", { class: "sub", text: "Type it again" }), p2,
      el("div", { style: "margin-top:4px" }, [save, " ", cancel])
    ]);
    const clear = () => { p1.value = ""; p2.value = ""; };
    open.addEventListener("click", () => { form.hidden = false; open.hidden = true; msg.textContent = ""; p1.focus(); });
    cancel.addEventListener("click", () => { clear(); form.hidden = true; open.hidden = false; });
    form.addEventListener("submit", async e => {
      e.preventDefault();
      msg.textContent = "";
      if (p1.value.length < 6) { msg.textContent = "Passwords need at least 6 characters."; return; }
      if (p1.value !== p2.value) { msg.textContent = "The two passwords don't match."; return; }
      save.disabled = true;
      try {
        const r = await api("POST", path, { password: p1.value });
        clear(); form.hidden = true; open.hidden = false;
        msg.textContent = "Saved. " + l.name + " now signs in as " + r.username + " with the new password you typed." + (l.archived ? " Their login stays off until you restore them." : "");
      } catch (err) { msg.textContent = err.message; }
      save.disabled = false;
    });
    return el("span", {}, [open, form, msg]);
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
    const { data: me } = await sb.from("profiles").select("role,admin_level").eq("id", session.user.id).limit(1);
    if (!core.isAdmin(me && me[0])) {
      return notice("This page is for the academy admin", "You're signed in with a parent, teacher or learner login. Use the parent dashboard instead.");
    }
    myLevel = me[0].admin_level || null;
    if (myLevel === "finance") {
      // Finance admins see fees only: no learners, members or records.
      show("adminView");
      for (const c of document.querySelectorAll("#adminView .card")) c.hidden = c.id !== "feesCard";
      $("adminIntro").textContent = "Finance admin: the academy's fees. This login can't see children's records.";
      try { await loadFees(); } catch (e) { $("feeMsg").textContent = e.message || String(e); }
      return;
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
