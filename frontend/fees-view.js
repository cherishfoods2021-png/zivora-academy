// The family's fees on the parent dashboard (migration 022): what is still
// due, with anything past its due date first, and the last few paid. The
// database returns only this family's fees, and only to its guardians.
// Kept in Zivora for now: nothing is paid online here.
(function () {
  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === "text") n.textContent = v; else n.setAttribute(k, v); }
    for (const c of kids) n.append(c);
    return n;
  }
  const rupees = n => "Rs " + Number(n || 0).toLocaleString("en-PK", { maximumFractionDigits: 2 });
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

  async function mount(host, sb) {
    if (!host || !sb) return;
    const { data, error } = await sb.from("fee_invoices").select("id,title,amount,due_on,status,paid_on").neq("status", "cancelled").order("due_on");
    const old = host.querySelector("#familyFees");
    if (old) old.remove();
    if (error || !(data && data.length)) return;
    const t = today();
    const due = data.filter(f => f.status === "due");
    const paid = data.filter(f => f.status === "paid").sort((a, b) => b.paid_on.localeCompare(a.paid_on)).slice(0, 3);
    const total = due.reduce((s, f) => s + Number(f.amount), 0);
    const card = el("section", { class: "card", id: "familyFees", style: "margin-bottom:14px" }, [
      el("h2", { style: "margin:0 0 6px", text: "Fees" }),
      el("p", { style: "margin:0 0 6px", text: due.length ? rupees(total) + " still to pay. Please pay the academy as you usually do; nothing is charged here." : "Nothing to pay right now. Thank you." })
    ]);
    for (const f of due) {
      const late = f.due_on < t;
      card.append(el("p", { "data-family-fee": f.id, style: "margin:2px 0" + (late ? ";color:#8a2323" : ""),
        text: f.title + ": " + rupees(f.amount) + (late ? ", was due " : ", due ") + f.due_on }));
    }
    for (const f of paid) card.append(el("p", { "data-family-fee": f.id, class: "sub", style: "margin:2px 0", text: f.title + ": " + rupees(f.amount) + ", paid " + f.paid_on }));
    host.prepend(card);
  }
  window.ZivoraFees = { mount };
})();
