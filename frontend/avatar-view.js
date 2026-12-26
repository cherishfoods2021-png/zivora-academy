// Zivora avatars (character world, phase 1), on the page.
//
// 1. In the learner's own space: "My avatar", where the child makes their
//    character (face, skin tone, hair, clothes, hats, extras, how they look)
//    and changes it whenever they like, plus their avatar beside "Hello".
//    Saved to learner_avatars (migration 041) by the child's own login; the
//    database stamps who changed it and when.
// 2. On the parent dashboard and the teacher page: the child's avatar on
//    their tab (My children, My students) and on the teacher's learner
//    profile. Read only. Row Level Security returns only children the reader
//    may already see, so another family's children never appear.
// The avatars are 3D (avatar3d.js, three.js, loaded only when needed), with
// the 2D drawing from avatar-core.js on devices that can't draw 3D. Both are
// built only from fixed shapes and colours (never from typed text).
(function () {
  const core = () => window.ZivoraAvatarCore;
  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === "text") n.textContent = v; else n.setAttribute(k, v); }
    for (const c of kids) if (c) n.append(c);
    return n;
  }
  // The SVG string holds only avatar-core.js's own shapes and colours.
  function drawing(look, size) {
    const t = document.createElement("template");
    t.innerHTML = core().svg(look, size);
    return t.content.firstElementChild;
  }

  // 3D (the owner's choice): three.js is fetched only when an avatar is shown.
  // Devices that can't draw 3D get the 2D drawing of the same choices.
  let p3d = null;
  const load3d = () => p3d || (p3d = import("/avatar3d.js").then(m => (m.supported() ? m : null)).catch(() => null));
  const bgHex = look => (core().GROUPS.find(g => g.key === "bg").options.find(o => o[0] === core().normalize(look).bg) || [])[2] || "#CFEFDC";
  // A round picture of the avatar: a 3D still where possible, else the 2D drawing.
  function picture(look, size, kind = "bust") {
    const box = el("span", { class: "zv-pic", style: `display:inline-block;width:${size}px;height:${size}px;border-radius:50%;overflow:hidden;line-height:0;vertical-align:middle;background:${bgHex(look)}` });
    load3d().then(m => {
      if (m) {
        try { box.replaceChildren(el("img", { src: m.snapshot(look, size, kind), width: String(size), height: String(size), alt: "", style: "display:block;width:100%;height:100%" })); return; }
        catch { /* fall through to 2D */ }
      }
      if (kind === "buddy") { const t = document.createElement("template"); t.innerHTML = core().buddySvg(core().normalize(look).companion, size); box.replaceChildren(t.content.firstElementChild); }
      else box.replaceChildren(drawing(look, size));
    });
    if (kind === "buddy") box.style.background = "#CFE6F7";
    return box;
  }

  // ---------- the learner's own space ----------
  let avatarSeen = null;   // kept so the observer lives as long as the page
  async function mountLearner({ sb, student, host, hello, buddy, refreshAchievements }) {
    const C = core();
    if (!C || !sb || !student || !host) return null;
    let saved = null, look = C.normalize(null), tab = "face", busy = false, stage = null, shown = "";
    const m3 = await load3d();
    const { data, error } = await sb.from("learner_avatars").select("look").eq("student_id", student.id).maybeSingle();
    if (!error && data) { saved = C.normalize(data.look); look = { ...saved }; }
    // Rewards (phase 4): the effort badges this child has earned unlock new
    // things for the avatar. Worked out on the server from what the child did
    // (never marks or levels), the same as the badges on My home.
    // The learner page loads the badges (My home) and shares them with an
    // event, so rewards never cost an extra request. Elsewhere (or if the
    // page passes nothing) the avatar asks for them itself.
    let earned = [], rewardsOk = false, fresh = [], lastEarned = 0;
    const seenKey = "zv-rewards-seen-" + student.id;
    function takeBadges(a) {
      earned = ((a && a.earned) || []).map(b => b.key); rewardsOk = true;
      // Rewards earned since this device last looked get a happy note.
      try {
        const seen = JSON.parse(localStorage.getItem(seenKey) || "null");
        if (Array.isArray(seen)) fresh = fresh.concat(C.REWARDS.filter(r => earned.includes(r.badge) && !seen.includes(r.badge) && !fresh.includes(r)));
        localStorage.setItem(seenKey, JSON.stringify(earned));
      } catch (_) { /* no storage: no "new" note */ }
    }
    async function loadEarned() {
      lastEarned = Date.now();
      if (refreshAchievements) { try { await refreshAchievements(); } catch (_) { /* keep what we have */ } return; }
      try {
        const { data: { session } } = await sb.auth.getSession();
        const r = await fetch("/api/learner/achievements", { headers: { Authorization: "Bearer " + (session ? session.access_token : "") } });
        const a = await r.json().catch(() => ({}));
        if (r.ok) takeBadges(a);
      } catch (_) { /* rewards stay as they were until they load */ }
    }
    let painted = false;
    window.addEventListener("zivora:achievements", e => { takeBadges(e.detail); if (painted) { cheer(); paint(); } });
    if (window.ZivoraLastAchievements) takeBadges(window.ZivoraLastAchievements);
    else if (!refreshAchievements) await loadEarned();
    const label = (key, id) => (C.GROUPS.find(g => g.key === key).options.find(o => o[0] === id) || [, id])[1];

    const preview = el("div", { class: m3 ? "avatar-stage3d" : "avatar-big", id: "avatarPreview", role: "img" });
    const wave = el("button", { type: "button", class: "light", id: "avatarWave", text: "👋 Wave" });
    const spin = el("button", { type: "button", class: "light", id: "avatarSpin", "aria-pressed": "false", text: "🔄 Spin" });
    wave.hidden = spin.hidden = !m3;
    const tabs = el("div", { class: "avatar-tabs", role: "tablist", "aria-label": "Parts of my avatar" });
    const options = el("div", { class: "avatar-options", id: "avatarOptions" });
    const save = el("button", { type: "button", id: "avatarSave", text: "Save my avatar" });
    const surprise = el("button", { type: "button", class: "light", id: "avatarSurprise", text: "🎲 Surprise me" });
    const undo = el("button", { type: "button", class: "light", id: "avatarUndo", text: "Undo changes" });
    const msg = el("p", { class: "msg", id: "avatarMsg", role: "status" });
    host.replaceChildren(el("section", { class: "card", id: "avatarCard" }, [
      el("h2", { text: "My avatar" }),
      el("p", { class: "muted", style: "margin-top:0", text: "Make a character that feels like you. You can change it any time." }),
      el("div", { class: "avatar-maker" }, [
        el("div", { class: "avatar-stage" }, [preview,
          el("p", { class: "actions", style: "justify-content:center;margin-top:6px" }, [wave, spin]),
          el("p", { class: "actions", style: "justify-content:center" }, [save, surprise, undo]), msg]),
        el("div", {}, [tabs, options])
      ]),
      el("p", { class: "muted note", "data-older-only": "", text: "Your grown-ups and your teacher see your avatar too." })
    ]));

    // My buddy on My home: the chosen companion and today's friendly line
    // (fixed lines, never about marks), or an invitation to pick one.
    function paintBuddy() {
      if (!buddy) return;
      const id = (saved || {}).companion;
      const info = C.COMPANIONS[id];
      const go = el("button", { type: "button", class: "light", id: "buddyChoose", text: info ? "Change my buddy" : "Pick my buddy" });
      go.addEventListener("click", () => { tab = "buddy"; paint(); const m = document.querySelector('#menu [data-go="avatar"]'); if (m) m.click(); });
      buddy.replaceChildren(el("section", { class: "card buddy-card", id: "buddyCard", "data-buddy": id || "none" }, info
        ? [el("div", { class: "buddy-pic" }, [picture(saved, 96, "buddy")]),
           el("div", {}, [el("h2", { text: info.name }), el("p", { class: "buddy-line", text: "“" + C.buddyLine(id) + "”" }),
             el("p", { class: "muted note", text: info.name.split(" ")[0] + " " + info.role + "." }), go])]
        : [el("div", { class: "buddy-pic" }, [picture({ companion: "none" }, 96, "buddy")]),
           el("div", {}, [el("h2", { text: "Pick a buddy" }), el("p", { text: "Zippy, Ollie, Piko, Lumi, Billo or Kachu can learn alongside you." }), go])]));
    }
    function paintHello() {
      if (!hello) return;
      const btn = el("button", { type: "button", class: "avatar-hello", id: "helloAvatar", "aria-label": saved ? "My avatar" : "Make my avatar" }, [picture(saved || look, 64)]);
      btn.addEventListener("click", () => { const go = document.querySelector('#menu [data-go="avatar"]'); if (go) go.click(); });
      hello.replaceChildren(btn);
    }
    function rewardsList() {
      const box = el("div", { class: "reward-list", id: "rewardList" });
      if (!rewardsOk) box.append(el("p", { class: "muted", text: "Your rewards couldn't load just now. Try again later." }));
      for (const r of C.REWARDS) {
        const have = earned.includes(r.badge), on = look[r.key] === r.id;
        const card = el("div", { class: "reward" + (have ? " earned" : ""), "data-reward": r.id }, [picture({ ...look, [r.key]: r.id }, 64), el("strong", { text: label(r.key, r.id) })]);
        if (have) {
          const b = el("button", { type: "button", class: on ? "" : "light", "data-reward-wear": r.key + ":" + r.id, "aria-pressed": String(on), text: on ? "Wearing it ✓" : "Wear it" });
          b.addEventListener("click", () => { look = C.normalize({ ...look, [r.key]: on ? C.DEFAULT[r.key] : r.id }); msg.textContent = ""; paint(); });
          card.append(b);
        } else card.append(el("span", { class: "muted", "data-reward-locked": "", text: "🔒 " + r.how }));
        box.append(card);
      }
      return el("div", {}, [el("h3", { text: "My rewards" }),
        el("p", { class: "muted", style: "margin-top:0", text: "Each badge you earn by learning unlocks something new for your avatar. Once it's yours, it stays yours." }), box]);
    }
    function paint() {
      const key = JSON.stringify(look);
      if (key !== shown) {
        shown = key;
        if (m3) { if (stage) stage.set(look); else { try { stage = new m3.Stage(preview, look); } catch { stage = null; preview.className = "avatar-big"; preview.replaceChildren(drawing(look, 220)); } } }
        else preview.replaceChildren(drawing(look, 220));
      }
      preview.setAttribute("aria-label", "My avatar: " + C.describe(look));
      const changed = !saved || !C.same(look, saved);
      save.disabled = busy || !changed;
      undo.hidden = !saved || !changed;
      tabs.replaceChildren(...C.TABS.map(([id, label]) => {
        const b = el("button", { type: "button", role: "tab", "data-avatar-tab": id, "aria-selected": String(id === tab), class: id === tab ? "" : "light", text: label });
        b.addEventListener("click", () => { tab = id; paint(); });
        return b;
      }));
      if (tab === "rewards") { options.replaceChildren(rewardsList()); return; }
      const groups = C.GROUPS.filter(g => g.tab === tab || (tab === "extras" && g.key === "hatColour"));
      options.replaceChildren(...groups.map(g => {
        const row = el("div", { class: "avatar-row", role: "group", "aria-label": g.label, "data-avatar-group": g.key });
        for (const [id, label, hex] of g.options) {
          const on = look[g.key] === id;
          const shut = C.locked(g.key, id, earned), rw = C.rewardOf(g.key, id);
          const name = shut ? label + " (locked: " + rw.how.toLowerCase() + ")" : label;
          const b = el("button", { type: "button", "data-avatar-choice": g.key + ":" + id, "aria-pressed": String(on), "aria-label": name, title: shut ? "🔒 " + rw.how : label,
            class: (g.kind === "colour" ? "swatch" : "choice") + (shut ? " locked" : "") });
          if (shut) b.disabled = true;
          if (g.kind === "colour") { b.style.background = hex; if (shut) b.textContent = "🔒"; }
          else b.append(picture({ ...look, [g.key]: id }, 64, g.key === "companion" ? "buddy" : "bust"), el("span", { text: (shut ? "🔒 " : rw ? "🎁 " : "") + label }));
          b.addEventListener("click", () => { if (shut) return; look = C.normalize({ ...look, [g.key]: id }); msg.textContent = ""; paint(); });
          row.append(b);
        }
        return el("div", {}, [el("h3", { text: g.label }), row]);
      }));
    }
    wave.addEventListener("click", () => { if (stage) stage.wave(); });
    spin.addEventListener("click", () => { if (stage) spin.setAttribute("aria-pressed", String(stage.toggleSpin())); });
    // Surprise me changes the look but keeps the child's buddy.
    surprise.addEventListener("click", () => { look = { ...C.random(), companion: look.companion }; msg.textContent = ""; paint(); });
    undo.addEventListener("click", () => { if (saved) look = { ...saved }; msg.textContent = ""; paint(); });
    save.addEventListener("click", async () => {
      busy = true; paint();
      msg.className = "msg"; msg.textContent = "";
      const row = C.unlockedOnly(look, earned);
      let res = await sb.from("learner_avatars").update({ look: row }).eq("student_id", student.id).select("student_id");
      if (!res.error && !(res.data || []).length) res = await sb.from("learner_avatars").insert({ student_id: student.id, look: row });
      busy = false;
      if (res.error) msg.textContent = "Your avatar didn't save. Please try again.";
      else { saved = row; look = { ...row }; msg.className = "msg ok"; msg.textContent = "Saved! Looking great. ✨"; paintHello(); paintBuddy(); }
      paint();
    });
    function cheer() {
      if (!fresh.length) return;
      msg.className = "msg ok";
      msg.textContent = "🎁 New for your avatar: " + fresh.map(r => label(r.key, r.id)).join(", ") + "! Find " + (fresh.length > 1 ? "them" : "it") + " in Rewards.";
      fresh = [];
    }
    // Badges earned while the page is open (a chat finished, a journal entry
    // written) unlock their rewards when the child next opens My avatar.
    avatarSeen = new IntersectionObserver(es => {
      if (!es.some(e => e.isIntersecting) || Date.now() - lastEarned < 20000) return;
      loadEarned().then(() => { cheer(); paint(); });
    });
    avatarSeen.observe(host);
    lastEarned = Date.now();
    cheer();
    paint(); paintHello(); paintBuddy(); painted = true;
    return { get look() { return look; }, get saved() { return saved; }, get earned() { return earned; },
      openRewards() { tab = "rewards"; paint(); } };
  }

  // ---------- parents and teachers: the child's avatar beside their name ----------
  // Reads with the page's own sign-in (the Supabase session in this browser),
  // so it needs nothing from the page's scripts and never makes a second
  // sign-in that could refresh the session behind the page's back.
  const TARGETS = "[data-child-tab],[data-student-tab],[data-student-profile]";
  let byName = null, loading = null, lastLoad = 0, lastTry = 0;
  function session() {
    const cfg = window.ZIVORA_CONFIG || {};
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) return null;
    try {
      const key = "sb-" + new URL(cfg.supabaseUrl).hostname.split(".")[0] + "-auth-token";
      const s = JSON.parse(localStorage.getItem(key) || "null");
      if (!s || !s.access_token || (s.expires_at && s.expires_at * 1000 < Date.now() + 30000)) return null;
      return { url: cfg.supabaseUrl, anon: cfg.supabaseAnonKey, token: s.access_token };
    } catch { return null; }
  }
  async function rest(s, path) {
    const r = await fetch(s.url + "/rest/v1/" + path, { headers: { apikey: s.anon, Authorization: "Bearer " + s.token } });
    if (!r.ok) throw new Error("status " + r.status);
    return r.json();
  }
  async function loadLooks() {
    const s = session();
    if (!s) return null;
    const [kids, looks] = await Promise.all([rest(s, "students?select=id,display_name"), rest(s, "learner_avatars?select=student_id,look")]);
    const lookOf = new Map(looks.map(a => [a.student_id, a.look]));
    const names = new Map();
    for (const k of kids) {
      // Two children with the same name: show neither, rather than guess.
      if (names.has(k.display_name)) names.set(k.display_name, undefined);
      else names.set(k.display_name, lookOf.has(k.id) ? lookOf.get(k.id) : null);
    }
    return names;
  }
  function decorate() {
    if (!byName) return;
    for (const n of document.querySelectorAll(TARGETS)) {
      const name = n.dataset.childTab || n.dataset.studentTab || n.dataset.studentProfile;
      const look = byName.get(name);
      const have = n.querySelector(":scope > [data-zv-avatar]");
      if (!look) { if (have) have.remove(); continue; }
      const sig = JSON.stringify(core().normalize(look));
      if (have && have.dataset.zvAvatar === sig) continue;
      const big = n.hasAttribute("data-student-profile");
      const badge = el("span", { "data-zv-avatar": sig, class: "zv-avatar", style: big
        ? "display:block;margin:0 0 8px" : "display:inline-block;vertical-align:middle;margin:-4px 8px -4px -4px;line-height:0" }, [picture(look, big ? 72 : 30)]);
      if (have) have.replaceWith(badge); else n.prepend(badge);
    }
  }
  async function refresh() {
    if (loading) return loading;
    lastTry = Date.now();
    loading = (async () => {
      try { const m = await loadLooks(); if (m) { byName = m; lastLoad = Date.now(); } } catch { /* the table may not exist yet: show nothing */ }
      finally { loading = null; }
      decorate();
    })();
    return loading;
  }
  let queued = false;
  function watch() {
    if (!core() || typeof MutationObserver === "undefined") return;
    let tapped = false;
    const tick = () => {
      queued = false;
      const fresh = tapped; tapped = false;
      if (!document.querySelector(TARGETS)) return;
      decorate();
      // Fresh looks when names appear that we haven't seen, or after a minute.
      const names = [...document.querySelectorAll(TARGETS)].map(n => n.dataset.childTab || n.dataset.studentTab || n.dataset.studentProfile);
      // After a tap (opening a section or a child's tab), read the looks again
      // so a child's new avatar shows without reloading the page.
      const stale = !byName || fresh || names.some(x => !byName.has(x)) || Date.now() - lastLoad > 60000;
      if (!stale) return;
      if (Date.now() - lastTry > (byName ? 3000 : 15000)) refresh();
      else if (fresh) { tapped = true; setTimeout(soon, 3000); }   // read again once the last read is 3 seconds old
    };
    const soon = () => { if (!queued) { queued = true; setTimeout(tick, 150); } };
    new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true });
    // Opening a section often only unhides it, which changes no elements, so
    // also look again after a tap, when the page comes back into view, and
    // every minute while it stays open.
    document.addEventListener("click", () => { tapped = true; soon(); }, true);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) soon(); });
    setInterval(soon, 60000);
    tick();
  }

  window.ZivoraAvatar = { mountLearner, refresh, drawing, picture };
  if (!document.querySelector("main#spaceView")) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch); else watch();
  }
})();
