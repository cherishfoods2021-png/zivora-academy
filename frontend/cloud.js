// Zivora cloud accounts: sign-in, family setup, and syncing the dashboard's
// records to the family's cloud account. Without cloud settings (for example
// when the file is opened straight from disk) the dashboard works locally as before.
(function () {
  const cfg = window.ZIVORA_CONFIG || {};
  const core = window.ZivoraSyncCore;
  const store = window.localStorage;
  const SYNC_EVERY_MS = 3000;
  const RELOAD_FLAG = "zivora-cloud-reloaded";

  let sb = null;
  let familyId = null;
  let lastSynced = null;
  let accessToken = null;
  let syncing = false;
  let badge = null;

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

  const overlayStyle = "position:fixed;inset:0;z-index:9999;background:#f7f7f1;display:grid;place-items:center;padding:20px;font:15px/1.5 Inter,system-ui,Segoe UI,sans-serif;color:#20312d";
  const cardStyle = "background:#fff;border:1px solid #e5e9e2;border-radius:16px;padding:28px;width:min(420px,100%);box-shadow:0 3px 14px #20312d14";
  const inputStyle = "display:block;width:100%;box-sizing:border-box;padding:10px;border:1px solid #e5e9e2;border-radius:8px;font:inherit;margin:6px 0 12px";
  const buttonStyle = "border:0;background:#245b4b;color:#fff;border-radius:9px;padding:10px 16px;font:inherit;cursor:pointer";
  const lightButtonStyle = "border:0;background:#e8f1eb;color:#245b4b;border-radius:9px;padding:10px 16px;font:inherit;cursor:pointer";

  let overlay = null;
  function showOverlay(title, intro, body) {
    hideOverlay();
    overlay = el("div", { id: "zivoraCloudOverlay", style: overlayStyle }, [
      el("div", { style: cardStyle }, [
        el("div", { style: "font-size:22px;font-weight:750;color:#183d34", text: "ZIVORA" }),
        el("h2", { style: "font-size:19px;margin:14px 0 6px", text: title }),
        el("p", { style: "color:#73817b;margin:0 0 16px", text: intro }),
        ...body
      ])
    ]);
    document.body.append(overlay);
  }
  function hideOverlay() { if (overlay) overlay.remove(); overlay = null; }
  function messageLine() { return el("p", { style: "color:#a33;min-height:1.4em;margin:8px 0 0" }); }

  function setBadge(text, tone) {
    if (!badge) {
      badge = el("div", { id: "zivoraCloudBadge", style: "position:fixed;right:14px;bottom:14px;z-index:9000;background:#fff;border:1px solid #e5e9e2;border-radius:30px;padding:7px 12px;font:12px system-ui,sans-serif;color:#245b4b;box-shadow:0 3px 14px #20312d14;display:flex;gap:10px;align-items:center" });
      document.body.append(badge);
    }
    badge.replaceChildren(el("span", { text }));
    badge.style.color = tone === "warn" ? "#8a5a00" : "#245b4b";
    if (sb && familyId) {
      const out = el("button", { style: "border:0;background:none;color:#245b4b;text-decoration:underline;cursor:pointer;font:inherit;padding:0", text: "Sign out" });
      out.addEventListener("click", signOut);
      badge.append(out);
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
    showOverlay("Parent sign-in", "Sign in to open your family's learning records.", [form]);
  }

  // ---------- family setup (first sign-in) ----------
  function defaultChildren() {
    try {
      // eslint-disable-next-line no-undef
      if (typeof learners !== "undefined" && Array.isArray(learners)) return learners.map(l => l.name);
    } catch (e) { /* not defined */ }
    return [""];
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
    defaultChildren().forEach(addRow);
    const add = el("button", { type: "button", style: lightButtonStyle + ";margin-right:8px", text: "Add learner" });
    add.addEventListener("click", () => addRow(""));
    const go = el("button", { type: "submit", id: "zivoraCreateFamily", style: buttonStyle, text: "Create family account" });
    const msg = messageLine();
    const form = el("form", {}, [rows, add, go, msg]);
    form.addEventListener("submit", async e => {
      e.preventDefault();
      const children = [...rows.children].map(r => {
        const [n, d] = r.querySelectorAll("input");
        return { name: n.value.trim(), date_of_birth: d.value || null };
      }).filter(c => c.name);
      if (!children.length) { msg.textContent = "Add at least one learner."; return; }
      go.disabled = true;
      const { error } = await sb.rpc("zivora_onboard_family", { children });
      go.disabled = false;
      if (error) { msg.textContent = error.message; return; }
      start();
    });
    showOverlay("Set up your family", "Add your children. Each one gets their own learning record. You can change this later.", [form]);
  }

  // ---------- data ----------
  async function loadCloud() {
    const { data, error } = await sb.from("family_app_state").select("key,value").eq("family_id", familyId);
    if (error) throw error;
    const out = {};
    for (const row of data) out[row.key] = row.value;
    return out;
  }

  async function pushChanges(changes) {
    if (changes.upserts.length) {
      const rows = changes.upserts.map(([key, value]) => ({ family_id: familyId, key, value }));
      const { error } = await sb.from("family_app_state").upsert(rows, { onConflict: "family_id,key" });
      if (error) throw error;
    }
    if (changes.deletes.length) {
      const { error } = await sb.from("family_app_state").delete().eq("family_id", familyId).in("key", changes.deletes);
      if (error) throw error;
    }
  }

  async function syncNow() {
    if (syncing || !familyId || !lastSynced) return;
    const current = core.snapshot(store);
    const changes = core.diff(lastSynced, current);
    if (!changes.upserts.length && !changes.deletes.length) return;
    syncing = true;
    try {
      await pushChanges(changes);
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
      if (!core.sameData(cloud, lastSynced)) {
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

  // ---------- main flow ----------
  async function start() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return showSignIn();
    accessToken = session.access_token;

    const { data: membership, error } = await sb.from("family_members")
      .select("family_id").eq("profile_id", session.user.id).eq("member_role", "guardian").limit(1);
    if (error) return showSignIn("Could not load your account: " + error.message);
    if (!membership.length) return showOnboarding();
    familyId = membership[0].family_id;

    let cloud;
    try { cloud = await loadCloud(); }
    catch (e) { return showSignIn("Could not load your family records: " + e.message); }
    const local = core.snapshot(store);

    if (Object.keys(cloud).length === 0 && Object.keys(local).length > 0) {
      // Only ask when this device held records before the dashboard opened;
      // otherwise these are just the dashboard's starting values.
      const upload = window.ZIVORA_HAD_LOCAL_DATA ? await askUpload(local) : true;
      if (upload) {
        await pushChanges(core.diff({}, local));
        cloud = local;
      } else {
        core.clearAll(store);
      }
    }

    if (!core.sameData(cloud, core.snapshot(store))) {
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
    hideOverlay();
    setBadge("☁ Saved to your family account");
    setInterval(syncNow, SYNC_EVERY_MS);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") syncNow();
      else checkOtherDevices();
    });
    window.addEventListener("pagehide", syncNow);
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

  function boot() {
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || !window.supabase || !core) {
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
