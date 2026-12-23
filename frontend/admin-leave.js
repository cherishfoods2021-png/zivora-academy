// Teachers' leave requests on the admin page (migration 030). An owner or
// academic admin approves or declines a request with an optional note; the
// database stamps who decided and refuses anyone else, and nobody decides on
// their own leave. Text people typed is set with textContent.
(function () {
  const $ = id => document.getElementById(id);
  const day = d => new Date(d + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const LEAVE = { requested: "Waiting", approved: "Approved", declined: "Declined", cancelled: "Cancelled" };

  async function load({ sb, el }) {
    const host = $("leaveList");
    if (!host) return;
    const { data, error } = await sb.from("teacher_leave").select("id,teacher_name,starts_on,ends_on,reason,status,decided_by_name,decision_note,created_at")
      .order("starts_on", { ascending: false }).limit(200);
    if (error) throw error;
    const rows = data || [];
    const waiting = rows.filter(r => r.status === "requested").sort((a, b) => a.starts_on.localeCompare(b.starts_on));
    const rest = rows.filter(r => r.status !== "requested").slice(0, 20);
    const span = r => `${day(r.starts_on)}${r.ends_on !== r.starts_on ? " to " + day(r.ends_on) : ""}`;
    host.replaceChildren();
    if (!waiting.length) host.append(el("p", { class: "empty", text: "No leave waiting for a decision." }));
    for (const r of waiting) {
      const note = el("input", { type: "text", maxlength: "500", "aria-label": "Note to the teacher", placeholder: "Note to the teacher (optional)" });
      const yes = el("button", { type: "button", "data-leave-approve": r.id, text: "Approve" });
      const no = el("button", { type: "button", class: "light", "data-leave-decline": r.id, text: "Decline" });
      const msg = el("p", { class: "msg", role: "status" });
      const decide = async status => {
        yes.disabled = no.disabled = true; msg.textContent = "";
        const { error: e } = await sb.from("teacher_leave").update({ status, decision_note: note.value.trim() || null }).eq("id", r.id);
        if (e) { yes.disabled = no.disabled = false; msg.textContent = /own leave/.test(e.message) ? "Someone else decides on your own leave." : "Could not save the decision. Please try again."; return; }
        await load({ sb, el });
      };
      yes.addEventListener("click", () => decide("approved"));
      no.addEventListener("click", () => decide("declined"));
      host.append(el("div", { "data-leave-request": r.id, style: "border-top:1px solid var(--line);padding:10px 0" }, [
        el("strong", { text: `${r.teacher_name || "A teacher"} · ${span(r)}` }),
        ...(r.reason ? [el("p", { style: "margin:4px 0", text: r.reason })] : []),
        el("div", { class: "row", style: "align-items:center" }, [note, yes, no]), msg]));
    }
    if (rest.length) {
      host.append(el("h3", { style: "margin:14px 0 4px;font-size:15px", text: "Recent decisions" }));
      for (const r of rest) host.append(el("p", { "data-leave-done": r.status, style: "margin:3px 0",
        text: `${r.teacher_name || "A teacher"} · ${span(r)} · ${LEAVE[r.status]}` + (r.decided_by_name && r.status !== "cancelled" ? ` by ${r.decided_by_name}` : "") + (r.decision_note ? `: ${r.decision_note}` : "") }));
    }
  }

  window.ZivoraAdminLeave = { load };
})();
