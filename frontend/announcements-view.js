// Announcements from the academy, shown at the top of the parent dashboard
// and the teacher page. The database (migration 020) returns only the notices
// meant for this account (families, teachers or everyone) that haven't
// expired; children see none. Read only.
(function () {
  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === "text") n.textContent = v; else n.setAttribute(k, v); }
    for (const c of kids) n.append(c);
    return n;
  }
  const day = iso => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

  async function mount(host, sb) {
    if (!host || !sb) return;
    const { data, error } = await sb.from("announcements").select("id,title,body,created_at")
      .order("created_at", { ascending: false }).limit(5);
    const old = host.querySelector("#academyNotices");
    if (old) old.remove();
    if (error || !(data && data.length)) return;
    const card = el("section", { class: "card", id: "academyNotices", style: "margin-bottom:14px" },
      [el("h2", { style: "margin:0 0 6px", text: data.length === 1 ? "From the academy" : "From the academy (" + data.length + ")" })]);
    for (const a of data) {
      card.append(el("div", { "data-notice": a.id, style: "border-top:1px solid #e3e3e3;padding:8px 0" }, [
        el("strong", { text: a.title }),
        el("span", { style: "color:#777;font-size:13px;margin-left:8px", text: day(a.created_at) }),
        el("p", { style: "margin:4px 0 0;white-space:pre-wrap", text: a.body })
      ]));
    }
    host.prepend(card);
  }
  window.ZivoraAnnouncements = { mount };
})();
