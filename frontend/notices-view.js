// "What's new" at the top of the parent dashboard: what changed since this
// parent last marked it as seen, following their own choices (migration 025,
// set in Family settings). Read only, except saving when they marked it seen.
// In the app only: nothing is emailed or sent.
(function () {
  const core = () => window.ZivoraNoticesCore;
  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === "text") n.textContent = v; else n.setAttribute(k, v); }
    for (const c of kids) if (c) n.append(c);
    return n;
  }
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

  async function mount(host, sb, familyId) {
    if (!host || !sb || !familyId || !core()) return;
    const uid = (await sb.auth.getSession()).data.session?.user?.id;
    if (!uid) return;
    const old = host.querySelector("#whatsNew");
    if (old) old.remove();
    const [{ data: setting }, { data: kids }] = await Promise.all([
      sb.from("notice_settings").select("*").eq("profile_id", uid).maybeSingle(),
      sb.from("students").select("id,display_name").eq("family_id", familyId)
    ]);
    const ids = (kids || []).map(k => k.id);
    if (!ids.length) return;
    const names = Object.fromEntries((kids || []).map(k => [k.id, k.display_name]));
    const from = core().since(setting);
    const [m, c, r, s, a, f] = await Promise.all([
      sb.from("family_messages").select("student_id,author_id,author_role,created_at").in("student_id", ids).gt("created_at", from).limit(200),
      sb.from("ai_assessments").select("student_id,subject,status,reviewed_at").in("student_id", ids).gt("reviewed_at", from).limit(50),
      sb.from("progress_reports").select("student_id,kind,created_at,reviewed_at,teacher_comment_at").in("student_id", ids).eq("status", "approved").or(`created_at.gt."${from}",reviewed_at.gt."${from}",teacher_comment_at.gt."${from}"`).limit(50),
      sb.from("skill_progress").select("student_id,subject,skill,status,updated_at").in("student_id", ids).gt("updated_at", from).in("status", ["Demonstrated independently", "Secure mastery", "Retention confirmed"]).limit(50),
      sb.from("announcements").select("created_at").gt("created_at", from).limit(20),
      sb.from("fee_invoices").select("title,status,due_on").eq("status", "due").limit(20)
    ]);
    const items = core().whatsNew({ messages: m.data, checkIns: c.data, reports: r.data, skills: s.data, announcements: a.data, fees: f.data }, setting, from, today(), uid, names);
    if (!items.length) return;
    const list = el("div");
    for (const it of items) {
      const b = el("button", { type: "button", class: "btn ghost", "data-new-kind": it.kind, style: "display:block;text-align:left;margin:2px 0;padding:4px 6px", text: "• " + it.text });
      b.addEventListener("click", () => window.show && window.show(it.view));
      list.append(b);
    }
    const seen = el("button", { type: "button", class: "btn light", text: "Mark as seen", "data-mark-seen": "" });
    const card = el("section", { class: "card", id: "whatsNew", style: "margin-bottom:14px" }, [
      el("h2", { style: "margin:0 0 4px", text: "What's new" }),
      el("p", { class: "sub", style: "margin:0 0 4px", text: setting && setting.last_seen_at ? "Since you last looked." : "In the last two weeks." }),
      list, seen,
      el("p", { class: "sub", style: "margin:6px 0 0", text: "Choose what shows here in Family settings on the Parent Dashboard tab." })
    ]);
    seen.addEventListener("click", async () => {
      seen.disabled = true;
      const { error } = await sb.from("notice_settings").upsert({ profile_id: uid, last_seen_at: new Date().toISOString() }, { onConflict: "profile_id" });
      if (error) { seen.disabled = false; return; }
      card.remove();
    });
    host.prepend(card);
  }
  window.ZivoraNotices = { mount };
})();
