// Family settings on the parent dashboard (Parent Dashboard tab):
// - the family's guardians, and adding a second parent or guardian with their
//   own login (the server makes a one-time sign-up link the parent sends them;
//   logins are never shared);
// - changing your own password;
// - your agreement to the privacy notice, and how to ask for a copy of your
//   family's records or for them to be deleted.
// The server and the database check that the signed-in account is a guardian
// of this family. Text people typed is set with textContent.
(function () {
  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === "text") n.textContent = v; else n.setAttribute(k, v); }
    for (const c of kids) if (c) n.append(c);
    return n;
  }
  const day = t => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const block = (title, kids) => el("div", { style: "margin:12px 0 0" }, [el("h3", { style: "margin:0 0 6px;font-size:16px", text: title }), ...kids]);

  async function mount(host, sb, familyId) {
    if (!host || !sb || !familyId) return;
    const session = (await sb.auth.getSession()).data.session;
    if (!session) return;
    async function api(method, path, body) {
      const token = (await sb.auth.getSession()).data.session?.access_token;
      const r = await fetch("/api/family" + path, { method, headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: body ? JSON.stringify(body) : undefined });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Something went wrong. Please try again.");
      return j;
    }
    const old = host.querySelector("#familySettings");
    if (old) old.remove();
    const card = el("section", { class: "card", id: "familySettings", style: "margin-bottom:14px" }, [el("h2", { style: "margin:0", text: "Family settings" })]);

    // Guardians
    const list = el("div", { "data-guardians": "" });
    const linkOut = el("div", { "data-guardian-link": "", style: "margin-top:6px" });
    const showLink = (who, link) => {
      const box = el("input", { class: "field", readonly: "", value: link, "aria-label": "Sign-up link for " + who });
      const copy = el("button", { class: "btn light", type: "button", text: "Copy link" });
      copy.addEventListener("click", () => { box.select(); navigator.clipboard?.writeText(link).catch(() => {}); copy.textContent = "Copied"; });
      linkOut.replaceChildren(el("p", { style: "margin:4px 0", text: `Send this link to ${who} yourself, by WhatsApp or email. It works once, and they choose their own password when they open it. Don't share your own login.` }), box, copy);
    };
    async function loadGuardians() {
      try {
        const { guardians } = await api("GET", "/" + familyId + "/guardians");
        list.replaceChildren(...guardians.map(g => {
          const row = el("p", { "data-guardian": g.email, style: "margin:3px 0", text: `${g.name}${g.relationship ? " (" + g.relationship + ")" : ""} · ${g.email}${g.you ? " · you" : g.signedIn ? "" : " · hasn't signed in yet"}` });
          if (!g.you && !g.signedIn) {
            const again = el("button", { class: "btn ghost", type: "button", text: "New link", style: "margin-left:8px" });
            again.addEventListener("click", async () => {
              try { const r = await api("POST", "/guardians/link", { family_id: familyId, email: g.email }); showLink(g.name, r.link); }
              catch (e) { linkOut.replaceChildren(el("p", { class: "sub", text: e.message })); }
            });
            row.append(again);
          }
          return row;
        }));
      } catch (e) { list.replaceChildren(el("p", { class: "empty", text: e.message })); }
    }
    const name = el("input", { class: "field", placeholder: "Their name", "aria-label": "Their name", maxlength: "60" });
    const email = el("input", { class: "field", type: "email", placeholder: "Their email", "aria-label": "Their email" });
    const rel = el("input", { class: "field", placeholder: "Relationship, e.g. mother or grandfather (optional)", "aria-label": "Relationship", maxlength: "40" });
    const add = el("button", { class: "btn", type: "submit", text: "Add guardian" });
    const addMsg = el("p", { class: "sub", style: "min-height:1.2em;margin:4px 0" });
    const form = el("form", { "data-add-guardian": "" }, [name, email, rel, add, addMsg]);
    form.addEventListener("submit", async e => {
      e.preventDefault();
      add.disabled = true; addMsg.textContent = "";
      try {
        const r = await api("POST", "/guardians", { family_id: familyId, name: name.value, email: email.value, relationship: rel.value });
        showLink(r.name, r.link);
        name.value = email.value = rel.value = "";
        await loadGuardians();
      } catch (err) { addMsg.textContent = err.message; }
      add.disabled = false;
    });
    card.append(block("Parents and guardians", [
      el("p", { class: "sub", style: "margin:0 0 4px", text: "Each guardian has their own login and sees everything about your children that you see. Add only someone who should. To remove a guardian, ask the academy." }),
      list, form, linkOut
    ]));

    // Password
    const p1 = el("input", { class: "field", type: "password", autocomplete: "new-password", placeholder: "New password (8+ characters)", "aria-label": "New password" });
    const p2 = el("input", { class: "field", type: "password", autocomplete: "new-password", placeholder: "Type it again", "aria-label": "New password again" });
    const save = el("button", { class: "btn light", type: "submit", text: "Change password" });
    const pMsg = el("p", { class: "sub", style: "min-height:1.2em;margin:4px 0" });
    const pForm = el("form", { "data-password-form": "" }, [p1, p2, save, pMsg]);
    pForm.addEventListener("submit", async e => {
      e.preventDefault();
      pMsg.textContent = "";
      if (p1.value.length < 8) { pMsg.textContent = "Use at least 8 characters."; return; }
      if (p1.value !== p2.value) { pMsg.textContent = "The two passwords don't match."; return; }
      save.disabled = true;
      const { error } = await sb.auth.updateUser({ password: p1.value });
      save.disabled = false;
      p1.value = p2.value = "";
      pMsg.textContent = error ? "Could not change it. Please try again." : "Password changed.";
    });
    card.append(block("Your password", [pForm]));

    // What's new: which kinds of news show at the top of the dashboard (migration 025).
    const nc = window.ZivoraNoticesCore;
    if (nc) {
      const { data: mine } = await sb.from("notice_settings").select("*").eq("profile_id", session.user.id).maybeSingle();
      const on = nc.choices(mine);
      const boxes = {};
      const rows = nc.KINDS.map(([k, label]) => {
        const box = el("input", { type: "checkbox", "data-notice-kind": k });
        box.checked = on[k];
        boxes[k] = box;
        return el("label", { style: "display:block;margin:2px 0" }, [box, document.createTextNode(" " + label)]);
      });
      const saveN = el("button", { class: "btn light", type: "button", text: "Save choices", "data-save-notices": "" });
      const nMsg = el("p", { class: "sub", style: "min-height:1.2em;margin:4px 0" });
      saveN.addEventListener("click", async () => {
        saveN.disabled = true;
        const row = { profile_id: session.user.id };
        for (const [k] of nc.KINDS) row[k] = boxes[k].checked;
        const { error } = await sb.from("notice_settings").upsert(row, { onConflict: "profile_id" });
        saveN.disabled = false;
        nMsg.textContent = error ? "Could not save. Please try again." : "Saved.";
      });
      card.append(block("What's new on your dashboard", [
        el("p", { class: "sub", style: "margin:0 0 4px", text: "Choose what shows in What's new at the top of your home screen. These are shown in the app only; Zivora doesn't email them." }),
        ...rows, saveN, nMsg
      ]));
    }

    // Privacy
    const { data: consents } = await sb.from("consents").select("profile_id,wording_version,agreed_at").eq("family_id", familyId).eq("profile_id", session.user.id).order("agreed_at", { ascending: false }).limit(1);
    const cfg = window.ZIVORA_CONFIG || {};
    const contact = window.ZivoraPrivacy ? window.ZivoraPrivacy.contactLine(cfg) : "the academy";
    card.append(block("Privacy", [
      el("p", { "data-consent": "", style: "margin:3px 0", text: consents && consents.length ? `You agreed to the privacy notice (version ${consents[0].wording_version}) on ${day(consents[0].agreed_at)}.` : "You haven't agreed to the privacy notice yet." }),
      el("p", { class: "sub", style: "margin:3px 0", text: `To get a copy of everything Zivora holds about your family, to correct a child's details, or to have your family's records deleted, contact ${contact}. It is done within 30 days.` })
    ]));

    host.prepend(card);
    await loadGuardians();
  }
  window.ZivoraFamilySettings = { mount };
})();
