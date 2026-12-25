// Zivora cloud accounts: sign-in, family setup, and syncing the dashboard's
// records to the family's cloud account. Without cloud settings (for example
// when the file is opened straight from disk) the dashboard works locally as before.
(function () {
  const cfg = window.ZIVORA_CONFIG || {};
  const core = window.ZivoraSyncCore;
  const records = window.ZivoraRecordsCore;
  const roles = window.ZivoraRolesCore;
  const learnersCore = window.ZivoraLearnersCore;
  const store = window.localStorage;
  const SYNC_EVERY_MS = 3000;
  const RELOAD_FLAG = "zivora-cloud-reloaded";

  let sb = null;
  let familyId = null;
  let studentIds = {};    // learner name -> students.id (names used by more than one learner are left out)
  let studentNames = {};  // students.id -> learner name
  let studentRows = [];   // the family's students, for the dashboard's learner cards
  let lastSynced = null;
  let accessToken = null;
  // A one-time link from the academy admin (a new family or teacher) or a new
  // sign-up link: the person chooses their password before anything else.
  let linkType = (/[#&]type=(invite|recovery)(&|$)/.exec(location.hash) || [])[1] || null;
  let syncing = false;
  let badge = null;
  let isTeacher = false;  // also the assigned teacher of a learner: show a link to the teacher page

  // ---------- small UI helpers (all text set with textContent) ----------
  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === "style") node.style.cssText = v;
      else if (k === "text") node.textContent = v;
      else node.setAttribute(k, v);
    }
    for (const c of children || []) node.append(c);
    return node;
  }

  const overlayStyle = "position:fixed;inset:0;z-index:9999;background:#f5f9ff;display:grid;justify-items:center;align-items:start;overflow:auto;padding:20px;font:15px/1.5 Inter,system-ui,Segoe UI,sans-serif;color:#1f2a44";
  const cardStyle = "background:#fff;border:1px solid #dbe4f1;border-radius:16px;padding:28px;width:min(420px,100%);box-shadow:0 3px 14px #1f2a4414;margin:auto 0;box-sizing:border-box";
  const inputStyle = "display:block;width:100%;box-sizing:border-box;padding:10px;border:1px solid #dbe4f1;border-radius:8px;font:inherit;margin:6px 0 12px";
  const buttonStyle = "border:0;background:#2b63c6;color:#fff;border-radius:9px;padding:10px 16px;font:inherit;cursor:pointer";
  const lightButtonStyle = "border:0;background:#e7f0fd;color:#2b63c6;border-radius:9px;padding:10px 16px;font:inherit;cursor:pointer";

  let overlay = null;
  function showOverlay(title, intro, body) {
    hideOverlay();
    overlay = el("div", { id: "zivoraCloudOverlay", style: overlayStyle }, [
      el("div", { style: cardStyle }, [
        el("div", { style: "font-size:22px;font-weight:750;color:#1b3a6b", text: "ZIVORA" }),
        el("h2", { style: "font-size:19px;margin:14px 0 6px", text: title }),
        el("p", { style: "color:#56647c;margin:0 0 16px", text: intro }),
        ...body
      ])
    ]);
    document.body.append(overlay);
  }
  function hideOverlay() { if (overlay) overlay.remove(); overlay = null; }
  function messageLine() { return el("p", { style: "color:#a33;min-height:1.4em;margin:8px 0 0" }); }

  function setBadge(text, tone) {
    if (!badge) {
      badge = el("div", { id: "zivoraCloudBadge", style: "position:fixed;right:14px;bottom:14px;z-index:9000;background:#fff;border:1px solid #dbe4f1;border-radius:30px;padding:7px 12px;font:12px system-ui,sans-serif;color:#2b63c6;box-shadow:0 3px 14px #1f2a4414;display:flex;gap:10px;align-items:center" });
      document.body.append(badge);
    }
    badge.replaceChildren(el("span", { text }));
    badge.style.color = tone === "warn" ? "#8a5a00" : "#2b63c6";
    if (sb && familyId) {
      const out = el("button", { style: "border:0;background:none;color:#2b63c6;text-decoration:underline;cursor:pointer;font:inherit;padding:0", text: "Sign out" });
      out.addEventListener("click", signOut);
      const logins = el("button", { id: "zivoraLearnerLogins", style: "border:0;background:none;color:#2b63c6;text-decoration:underline;cursor:pointer;font:inherit;padding:0", text: "Learner logins" });
      logins.addEventListener("click", showLearnerLogins);
      if (isTeacher) badge.append(el("a", { id: "zivoraTeacherLink", href: "/teacher.html", style: "color:#2b63c6", text: "Teacher review" }));
      badge.append(logins, out);
    }
  }

  // ---------- sign-in ----------
  function showSignIn(errorText) {
    const email = el("input", { type: "email", id: "zivoraEmail", autocomplete: "username", style: inputStyle });
    const password = el("input", { type: "password", id: "zivoraPassword", autocomplete: "current-password", style: inputStyle });
    const msg = messageLine();
    if (errorText) msg.textContent = errorText;
    const go = el("button", { type: "submit", id: "zivoraSignIn", style: buttonStyle, text: "Sign in" });
    const form = el("form", {}, [
      el("label", { text: "Email" }), email,
      el("label", { text: "Password" }), password,
      go, msg
    ]);
    form.addEventListener("submit", async e => {
      e.preventDefault();
      go.disabled = true;
      msg.textContent = "";
      const { error } = await sb.auth.signInWithPassword({ email: email.value.trim(), password: password.value });
      go.disabled = false;
      if (error) { msg.textContent = "Sign-in failed: " + error.message; return; }
      start();
    });
    const learnerLink = el("p", { style: "color:#56647c;font-size:14px;margin:14px 0 0" }, [
      "Teacher? ", el("a", { href: "/teacher.html", id: "zivoraTeacherSignInLink", style: "color:#2b63c6", text: "Teacher sign-in" }),
      " · Learner? ", el("a", { href: "/learner.html", id: "zivoraLearnerLink", style: "color:#2b63c6", text: "Go to your learning space" }),
      " · Academy admin? ", el("a", { href: "/admin.html", id: "zivoraAdminLink", style: "color:#2b63c6", text: "Admin sign-in" })
    ]);
    showOverlay("Sign in", "Parents open their family's learning records here. Teacher and academy admin logins work here too, and go to their own page.", [form, learnerLink]);
  }

  // ---------- family setup (first sign-in) ----------
  // ---------- privacy notice and consent ----------
  // A guardian agrees once per wording version (frontend/privacy-notice.js);
  // the database records who agreed, for which family, and when.
  const privacy = window.ZivoraPrivacy;
  function noticeList() {
    return el("ul", { id: "zivoraPrivacyNotice", style: "padding-left:18px;margin:0 0 12px;font-size:14px;max-height:46vh;overflow:auto" },
      privacy.parentPoints(cfg).map(t => el("li", { style: "margin:0 0 6px", text: t })));
  }
  async function hasConsent(fid, uid) {
    const { data, error } = await sb.from("consents").select("id")
      .eq("family_id", fid).eq("profile_id", uid).eq("wording_version", privacy.VERSION).limit(1);
    if (error) throw error;
    return data.length > 0;
  }
  async function recordConsent(fid, uid) {
    const { error } = await sb.from("consents").insert([{ family_id: fid, profile_id: uid, wording_version: privacy.VERSION }]);
    if (error && error.code !== "23505") throw error;  // 23505: already agreed
  }
  function askConsent(fid, uid) {
    return new Promise(resolve => {
      const agree = el("button", { type: "button", id: "zivoraAgree", style: buttonStyle + ";margin-right:8px", text: "I agree" });
      const out = el("button", { type: "button", style: lightButtonStyle, text: "Sign out" });
      const msg = messageLine();
      agree.addEventListener("click", async () => {
        agree.disabled = true;
        try { await recordConsent(fid, uid); resolve(true); }
        catch (e) { agree.disabled = false; msg.textContent = "Could not save your answer: " + e.message; }
      });
      out.addEventListener("click", async () => { await sb.auth.signOut(); location.reload(); resolve(false); });
      showOverlay("How Zivora looks after your family's information",
        "Please read this before using Zivora. You only need to agree once.",
        [noticeList(), el("div", {}, [agree, out]), msg]);
    });
  }

  function showOnboarding() {
    const rows = el("div");
    function addRow(name) {
      const row = el("div", { style: "display:flex;gap:8px" }, [
        el("input", { type: "text", "aria-label": "Learner name", placeholder: "Learner name", style: inputStyle + ";flex:2", value: name || "" }),
        el("input", { type: "date", "aria-label": "Date of birth (optional)", style: inputStyle + ";flex:1.4" })
      ]);
      rows.append(row);
    }
    addRow("");
    const add = el("button", { type: "button", style: lightButtonStyle + ";margin-right:8px", text: "Add learner" });
    add.addEventListener("click", () => addRow(""));
    const go = el("button", { type: "submit", id: "zivoraCreateFamily", style: buttonStyle, text: "Create family account" });
    const msg = messageLine();
    const consent = el("input", { type: "checkbox", id: "zivoraOnboardConsent", required: "required" });
    const consentRow = el("label", { style: "display:flex;gap:8px;align-items:flex-start;margin:4px 0 12px;font-size:14px" },
      [consent, el("span", { text: "I have read how Zivora looks after my family's information (above) and I agree." })]);
    const form = el("form", {}, [rows, add, el("h3", { style: "font-size:15px;margin:16px 0 6px", text: "How Zivora looks after your family's information" }), noticeList(), consentRow, go, msg]);
    form.addEventListener("submit", async e => {
      e.preventDefault();
      const children = [...rows.children].map(r => {
        const [n, d] = r.querySelectorAll("input");
        return { name: n.value.trim(), date_of_birth: d.value || null };
      }).filter(c => c.name);
      if (!children.length) { msg.textContent = "Add at least one learner."; return; }
      if (!consent.checked) { msg.textContent = "Please read and agree to the notice first."; return; }
      go.disabled = true;
      const { error } = await sb.rpc("zivora_onboard_family", { children });
      if (!error) {
        try {
          const { data: { session } } = await sb.auth.getSession();
          const { data: m } = await sb.from("family_members").select("family_id")
            .eq("profile_id", session.user.id).eq("member_role", "guardian").limit(1);
          if (m && m.length) await recordConsent(m[0].family_id, session.user.id);
        } catch (_) { /* start() asks again if it was not saved */ }
      }
      go.disabled = false;
      if (error) { msg.textContent = error.message; return; }
      start();
    });
    showOverlay("Set up your family", "Add your children. Each one gets their own learning record. Their teacher can update their details later.", [form]);
  }

  // ---------- learner logins (parents) ----------
  // Parents make a username and password for each child. The server creates
  // the sign-in account; children then sign in at /learner.html.
  const WORDS = ["sunny", "tiger", "maple", "rocket", "panda", "river", "comet", "lemon", "otter", "cloud", "mango", "star", "zebra", "pebble", "falcon", "berry"];
  function suggestPassword() {
    const n = new Uint32Array(3);
    crypto.getRandomValues(n);
    return WORDS[n[0] % WORDS.length] + "-" + WORDS[n[1] % WORDS.length] + "-" + String(10 + (n[2] % 90));
  }
  async function api(method, path, body) {
    const r = await fetch("/api/learner-logins" + path, {
      method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || "Something went wrong. Please try again.");
    return data;
  }

  async function showLearnerLogins(note) {
    const list = el("div", { id: "zivoraLoginList" });
    const msg = messageLine();
    if (typeof note === "string") { msg.style.color = "#2b63c6"; msg.textContent = note; }
    const close = el("button", { type: "button", id: "zivoraLoginsClose", style: lightButtonStyle + ";margin-top:8px", text: "Close" });
    close.addEventListener("click", hideOverlay);
    showOverlay("Learner logins",
      "Each child can sign in at " + location.origin + "/learner.html and see only their own records and reflections.",
      [list, msg, close]);
    let data;
    try { data = await api("GET", ""); } catch (e) { msg.style.color = "#a33"; msg.textContent = e.message; return; }
    if (!data.ready) { msg.style.color = "#a33"; msg.textContent = "Learner logins are not set up on this server yet (see docs/SETUP.md)."; }
    for (const learner of data.learners) list.append(loginRow(learner, msg, data.ready));
  }

  function loginRow(learner, msg, ready) {
    const row = el("div", { style: "border-top:1px solid #dbe4f1;padding:10px 0", "data-learner": learner.name });
    const head = el("div", { style: "display:flex;justify-content:space-between;align-items:center;gap:8px" }, [
      el("strong", { text: learner.name }),
      el("span", { style: "color:#56647c;font-size:14px", text: learner.username ? "Username: " + learner.username : "No login yet" })
    ]);
    const actions = el("div", { style: "margin-top:6px;display:flex;gap:6px;flex-wrap:wrap" });
    const form = el("form", { style: "display:none;margin-top:8px" });
    row.append(head, actions, form);
    const small = s => s + ";padding:7px 12px;font-size:14px";
    const fail = e => { msg.style.color = "#a33"; msg.textContent = e.message; };

    function openForm(withUsername, submitText, onSubmit) {
      const user = el("input", { type: "text", "aria-label": "Username", placeholder: "Username", autocomplete: "off", style: inputStyle, value: learner.name.toLowerCase().replace(/[^a-z0-9.-]/g, "") });
      const pass = el("input", { type: "text", "aria-label": "Password", placeholder: "Password (6+ characters)", autocomplete: "off", style: inputStyle, value: suggestPassword() });
      const again = el("button", { type: "button", style: small(lightButtonStyle) + ";margin-right:6px", text: "Suggest another" });
      again.addEventListener("click", () => { pass.value = suggestPassword(); });
      const go = el("button", { type: "submit", style: small(buttonStyle), text: submitText });
      form.replaceChildren(...(withUsername ? [user] : []), pass, again, go);
      form.style.display = "block";
      form.onsubmit = async e => {
        e.preventDefault();
        go.disabled = true;
        try { await onSubmit(user.value.trim().toLowerCase(), pass.value); }
        catch (err) { fail(err); go.disabled = false; }
      };
    }

    if (!ready) return row;
    if (!learner.username) {
      const make = el("button", { type: "button", style: small(buttonStyle), text: "Create login" });
      make.addEventListener("click", () => openForm(true, "Save login", async (username, password) => {
        await api("POST", "", { student_id: learner.id, username, password });
        showLearnerLogins(`${learner.name} can now sign in with username "${username}" and password "${password}". Write these down for them.`);
      }));
      actions.append(make);
    } else {
      const reset = el("button", { type: "button", style: small(lightButtonStyle), text: "New password" });
      reset.addEventListener("click", () => openForm(false, "Save password", async (_u, password) => {
        await api("POST", "/" + learner.id + "/password", { password });
        showLearnerLogins(`${learner.name}'s new password is "${password}".`);
      }));
      const remove = el("button", { type: "button", style: small(lightButtonStyle) + ";color:#a33", text: "Remove login" });
      remove.addEventListener("click", async () => {
        if (!confirm(`Remove ${learner.name}'s login? Their records stay; they just can't sign in until you make a new login.`)) return;
        try { await api("DELETE", "/" + learner.id); showLearnerLogins(`${learner.name}'s login was removed.`); }
        catch (e) { fail(e); }
      });
      actions.append(reset, remove);
    }
    return row;
  }

  // ---------- data ----------
  // Assessments, mastery and reflections live in their own tables, one row per
  // record and learner (see records-core.js). Every other dashboard record
  // group is kept as one row per group in family_app_state.
  async function loadStudents() {
    const { data, error } = await sb.from("students").select("id,display_name,date_of_birth,enrolment_status").eq("family_id", familyId);
    if (error) throw error;
    // An archived learner's records are kept, but their card leaves the dashboard.
    studentRows = data.filter(s => s.enrolment_status !== "withdrawn");
    studentIds = {}; studentNames = {};
    const seen = {};
    for (const s of data) seen[s.display_name] = (seen[s.display_name] || 0) + 1;
    for (const s of data) {
      studentNames[s.id] = s.display_name;
      if (seen[s.display_name] === 1) studentIds[s.display_name] = s.id;
    }
  }

  async function loadAppState() {
    const { data, error } = await sb.from("family_app_state").select("key,value").eq("family_id", familyId);
    if (error) throw error;
    const out = {};
    for (const row of data) out[row.key] = row.value;
    return out;
  }

  async function loadRows(table) {
    const ids = Object.keys(studentNames);
    if (!ids.length) return [];
    const out = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from(table).select("*").in("student_id", ids)
        .not("client_ref", "is", null).order("id").range(from, from + 999);
      if (error) throw error;
      out.push(...data);
      if (data.length < 1000) return out;
    }
  }

  // Everything the dashboard keeps, as browser-storage keys and values.
  async function loadCloud() {
    const out = await loadAppState();
    for (const key of records.KEYS) {
      const kept = out[key];
      if (kept != null && records.parseList(kept) === null) continue; // not a list: keep as it is
      const rows = await loadRows(records.TABLES[key].table);
      if (rows.length || kept != null) out[key] = JSON.stringify(records.buildList(key, rows, studentNames, kept));
    }
    return out;
  }

  // Records saved before these tables existed are still in family_app_state:
  // move the ones that belong to a known learner into the tables.
  async function moveOldRecords() {
    const state = await loadAppState();
    for (const key of records.KEYS) {
      if (state[key] == null) continue;
      const list = records.parseList(state[key]);
      if (!list) continue;
      const { stored, kept } = records.split(key, list, studentIds);
      if (!stored.length) continue;
      await saveRows(key, stored, []);
      await saveKept(key, kept);
    }
  }

  async function saveRows(key, upserts, deletes) {
    const table = records.TABLES[key].table;
    for (let i = 0; i < upserts.length; i += 500) {
      const { error } = await sb.from(table).upsert(upserts.slice(i, i + 500), { onConflict: "student_id,client_ref" });
      if (error) throw error;
    }
    const byStudent = {};
    for (const d of deletes) (byStudent[d.student_id] = byStudent[d.student_id] || []).push(d.client_ref);
    for (const [sid, refs] of Object.entries(byStudent)) {
      for (let i = 0; i < refs.length; i += 200) {
        const { error } = await sb.from(table).delete().eq("student_id", sid).in("client_ref", refs.slice(i, i + 200));
        if (error) throw error;
      }
    }
  }

  // Records that cannot go in a table yet (for example, for a learner name the
  // family account does not have) stay in family_app_state under the same key.
  async function saveKept(key, kept) {
    const q = kept.length
      ? sb.from("family_app_state").upsert([{ family_id: familyId, key, value: JSON.stringify(kept) }], { onConflict: "family_id,key" })
      : sb.from("family_app_state").delete().eq("family_id", familyId).eq("key", key);
    const { error } = await q;
    if (error) throw error;
  }

  async function pushChanges(changes, before) {
    const upserts = [], deletes = [];
    for (const [key, value] of changes.upserts) {
      if (!records.isRecordKey(key)) { upserts.push([key, value]); continue; }
      const ch = records.rowChanges(key, before[key], value, studentIds);
      if (!ch) { upserts.push([key, value]); continue; }   // not a list: keep it as one value
      await saveRows(key, ch.upserts, ch.deletes);
      await saveKept(key, ch.kept);
    }
    for (const key of changes.deletes) {
      if (!records.isRecordKey(key)) { deletes.push(key); continue; }
      const ch = records.rowChanges(key, before[key], "[]", studentIds);
      await saveRows(key, [], ch.deletes);
      await saveKept(key, []);
    }
    if (upserts.length) {
      const rows = upserts.map(([key, value]) => ({ family_id: familyId, key, value }));
      const { error } = await sb.from("family_app_state").upsert(rows, { onConflict: "family_id,key" });
      if (error) throw error;
    }
    if (deletes.length) {
      const { error } = await sb.from("family_app_state").delete().eq("family_id", familyId).in("key", deletes);
      if (error) throw error;
    }
  }

  // Same records? Record lists are compared by content, not field order.
  function sameCloud(a, b) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const key of keys) {
      if (a[key] === b[key]) continue;
      if (!(records.isRecordKey(key) && a[key] != null && b[key] != null && records.sameList(a[key], b[key]))) return false;
    }
    return true;
  }

  async function syncNow() {
    if (syncing || !familyId || !lastSynced) return;
    const current = core.snapshot(store);
    const changes = core.diff(lastSynced, current);
    if (!changes.upserts.length && !changes.deletes.length) return;
    syncing = true;
    try {
      await pushChanges(changes, lastSynced);
      lastSynced = current;
      setBadge("☁ Saved to your family account");
    } catch (e) {
      console.warn("Zivora sync failed", e);
      setBadge("⚠ Not saved to the cloud yet. Retrying…", "warn");
    } finally {
      syncing = false;
    }
  }

  async function checkOtherDevices() {
    if (!familyId || syncing) return;
    try {
      const cloud = await loadCloud();
      if (!sameCloud(cloud, lastSynced)) {
        const local = core.diff(lastSynced, core.snapshot(store));
        if (!local.upserts.length && !local.deletes.length) {
          core.replaceAll(store, cloud);
          sessionStorage.setItem(RELOAD_FLAG, "1");
          location.reload();
        }
      }
    } catch (e) { /* try again next time */ }
  }

  function askUpload(localData) {
    return new Promise(resolve => {
      const count = Object.keys(localData).length;
      const yes = el("button", { type: "button", id: "zivoraUploadYes", style: buttonStyle + ";margin-right:8px", text: "Upload to my family account" });
      const no = el("button", { type: "button", id: "zivoraUploadNo", style: lightButtonStyle, text: "Start fresh" });
      yes.addEventListener("click", () => resolve(true));
      no.addEventListener("click", () => resolve(false));
      showOverlay("Records found on this device",
        `This browser holds ${count} Zivora record groups saved before cloud accounts existed. Upload them so they are kept safely and appear on your other devices?`,
        [yes, no]);
    });
  }

  // ---------- choose a password (from a one-time link) ----------
  function showSetPassword(errorText) {
    const p1 = el("input", { type: "password", id: "zivoraNewPassword", autocomplete: "new-password", style: inputStyle });
    const p2 = el("input", { type: "password", id: "zivoraNewPassword2", autocomplete: "new-password", style: inputStyle });
    const msg = messageLine();
    if (errorText) msg.textContent = errorText;
    const go = el("button", { type: "submit", id: "zivoraSetPassword", style: buttonStyle, text: "Save my password" });
    const form = el("form", {}, [el("label", { text: "New password (at least 8 characters)" }), p1, el("label", { text: "Type it again" }), p2, go, msg]);
    form.addEventListener("submit", async e => {
      e.preventDefault();
      if (p1.value.length < 8) { msg.textContent = "Use at least 8 characters."; return; }
      if (p1.value !== p2.value) { msg.textContent = "The two passwords don't match."; return; }
      go.disabled = true;
      const { error } = await sb.auth.updateUser({ password: p1.value });
      go.disabled = false;
      if (error) { msg.textContent = "Not saved: " + error.message; return; }
      linkType = null;
      history.replaceState(null, "", location.pathname + location.search);
      start();
    });
    showOverlay("Choose your password", "Welcome to Zivora. Choose the password you'll use to sign in from now on.", [form]);
  }

  // ---------- main flow ----------
  async function start() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) {
      if (linkType) { linkType = null; return showSignIn("That link has expired or was already used. Ask the academy for a new one."); }
      return showSignIn();
    }
    accessToken = session.access_token;
    if (linkType) return showSetPassword();

    const { data: membership, error } = await sb.from("family_members")
      .select("family_id").eq("profile_id", session.user.id).eq("member_role", "guardian").limit(1);
    if (error) return showSignIn("Could not load your account: " + error.message);
    if (!membership.length) {
      // A child signed in here: their space is the learner page. Nothing from
      // this device is uploaded or loaded for them.
      const { data: self } = await sb.from("students").select("id").eq("profile_id", session.user.id).limit(1);
      if (self && self.length) { location.replace("/learner.html"); return; }
      // The academy admin login belongs to no family: its page is the admin page.
      const { data: me } = await sb.from("profiles").select("role").eq("id", session.user.id).limit(1);
      if (roles.isAdmin(me && me[0])) { location.replace("/admin.html"); return; }
      // A teacher the admin added, even before any learner is linked.
      if (me && me[0] && me[0].role === "teacher") { location.replace("/teacher.html"); return; }
      // A teacher's account: their page is the teacher review page.
      const { data: taught } = await sb.from("teacher_assignments").select("student_id").eq("teacher_profile_id", session.user.id).limit(1);
      if (taught && taught.length) { location.replace("/teacher.html"); return; }
      return showOnboarding();
    }
    try {
      if (!(await hasConsent(membership[0].family_id, session.user.id)) &&
          !(await askConsent(membership[0].family_id, session.user.id))) return;
    } catch (e) { return showSignIn("Could not load your account: " + e.message); }
    familyId = membership[0].family_id;
    await applyRoleMenu(session.user.id);

    let cloud;
    try {
      await loadStudents();
      await moveOldRecords();
      cloud = await loadCloud();
    }
    catch (e) { return showSignIn("Could not load your family records: " + e.message); }
    const local = core.snapshot(store);

    if (Object.keys(cloud).length === 0 && Object.keys(local).length > 0) {
      // Only ask when this device held records before the dashboard opened;
      // otherwise these are just the dashboard's starting values.
      const upload = window.ZIVORA_HAD_LOCAL_DATA ? await askUpload(local) : true;
      if (upload) {
        await pushChanges(core.diff({}, local), {});
        cloud = await loadCloud();
      } else {
        core.clearAll(store);
      }
    }

    if (!sameCloud(cloud, core.snapshot(store))) {
      if (sessionStorage.getItem(RELOAD_FLAG)) {
        console.warn("Zivora: cloud data still differs after reload; continuing.");
      } else {
        // Keep one copy of what this device had, then show the family's cloud records.
        store.setItem("zbak-before-cloud", JSON.stringify(core.snapshot(store)));
        core.replaceAll(store, cloud);
        sessionStorage.setItem(RELOAD_FLAG, "1");
        location.reload();
        return;
      }
    }
    sessionStorage.removeItem(RELOAD_FLAG);
    lastSynced = core.snapshot(store);
    window.setLearners(learnersCore.build(studentRows, store.getItem(learnersCore.CARDS_KEY)));
    hideOverlay();
    setBadge("☁ Saved to your family account");
    setInterval(syncNow, SYNC_EVERY_MS);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") syncNow();
      else checkOtherDevices();
    });
    window.addEventListener("pagehide", syncNow);
    window.dispatchEvent(new Event("zivora-cloud-ready"));
    // One after another, each added at the top: What's new, announcements, fees, then My children,
    // with the Quran card (042) placed just under My children.
    (async () => {
      const home = document.getElementById("overview");
      if (window.ZivoraChildren) await window.ZivoraChildren.mount(home, sb, familyId).catch(() => {});
      if (window.ZivoraQuran) await window.ZivoraQuran.mountParent(home, sb, familyId).catch(() => {});
      if (window.ZivoraFees) await window.ZivoraFees.mount(home, sb).catch(() => {});
      if (window.ZivoraAnnouncements) await window.ZivoraAnnouncements.mount(home, sb).catch(() => {});
      if (window.ZivoraNotices) await window.ZivoraNotices.mount(home, sb, familyId).catch(() => {});
    })();
    // Parent Dashboard tab: messages with the teacher on top, then family settings.
    (async () => {
      const pp = document.getElementById("parentportal");
      if (window.ZivoraFamilySettings) await window.ZivoraFamilySettings.mount(pp, sb, familyId).catch(() => {});
      if (window.ZivoraMessages) await window.ZivoraMessages.mountParent(pp, sb, familyId).catch(() => {});
    })();
  }

  // ---------- menu per role ----------
  // Parents see only the parent tabs; the owner/admin sees every tab. This
  // only tidies the menu: the database decides what each account can read.
  async function applyRoleMenu(userId) {
    let profile = null;
    try {
      const { data } = await sb.from("profiles").select("role").eq("id", userId).limit(1);
      profile = data && data[0];
      const { data: taught } = await sb.from("teacher_assignments").select("student_id").eq("teacher_profile_id", userId).limit(1);
      isTeacher = !!(taught && taught.length);
    } catch (_) { /* fall back to the parent menu */ }
    const allowed = roles.tabsFor(profile);
    const admin = roles.isAdmin(profile);
    document.body.dataset.zivoraRole = admin ? "admin" : "parent";
    let style = document.getElementById("zivoraRoleMenu");
    if (!style) { style = el("style", { id: "zivoraRoleMenu" }); document.head.append(style); }
    style.textContent = roles.hiddenCss(allowed, admin);
    if (typeof window.show === "function" && !window.show.zivoraGuarded) {
      const plainShow = window.show;
      window.show = function (id) { return plainShow(allowed.includes(id) ? id : "overview"); };
      window.show.zivoraGuarded = true;
    }
    const active = document.querySelector(".nav button.active");
    if (active && !allowed.includes(active.dataset.view)) window.show("overview");
  }

  async function signOut() {
    await syncNow();
    core.clearAll(store);
    store.removeItem("zbak-before-cloud");
    await sb.auth.signOut();
    location.reload();
  }

  // The AI tutor needs to know who is asking: add the sign-in token to
  // requests for this site's /api/ addresses.
  const plainFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    try {
      const url = new URL(typeof input === "string" ? input : input.url, location.href);
      if (accessToken && url.origin === location.origin && url.pathname.startsWith("/api/")) {
        const headers = new Headers((init && init.headers) || (typeof input !== "string" ? input.headers : undefined));
        headers.set("Authorization", "Bearer " + accessToken);
        init = Object.assign({}, init, { headers });
      }
    } catch (e) { /* leave the request as it was */ }
    return plainFetch(input, init);
  };

  // For ai-review.js: fetch the family's records again after a result is approved.
  window.ZivoraCloud = { refresh: checkOtherDevices };

  function boot() {
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || !window.supabase || !core || !records || !roles || !learnersCore) {
      setBadge("Local mode: records stay in this browser", "warn");
      return;
    }
    sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    sb.auth.onAuthStateChange((_event, session) => { accessToken = session ? session.access_token : null; });
    start().catch(e => showSignIn("Something went wrong: " + (e.message || e)));
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
