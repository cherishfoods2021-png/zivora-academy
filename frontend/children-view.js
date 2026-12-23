// "My children" at the top of the parent dashboard: one child at a time, with
// progress in each subject (levels and how much was done on their own), what
// needs a look, recent achievements, check-ins and tutor sessions, the active
// pathways, the latest weekly report and this week's timetable.
// Read only. The database (Row Level Security) returns only this family's
// children and their records. Tutor sessions show the summary, never the
// conversation (that stays one tap away on the Assessments tab). Children are
// never compared or ranked. All text from the AI is set with textContent.
(function () {
  const core = () => window.ZivoraChildrenCore;
  const CHECKIN = { in_progress: "In progress", awaiting_review: "Waiting for the teacher's review", approved: "Approved by the teacher", discarded: "Discarded by the teacher" };
  let picked = null;

  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === "text") n.textContent = v; else n.setAttribute(k, v); }
    for (const c of kids) if (c) n.append(c);
    return n;
  }
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const daysAgo = n => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() - n * 86400000));
  const day = d => (d ? new Date(String(d).length === 10 ? d + "T12:00:00" : d).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");
  const go = (label, view) => { const b = el("button", { class: "btn light", type: "button", text: label, style: "margin-top:6px" }); b.addEventListener("click", () => window.show && window.show(view)); return b; };
  const section = (title, kids) => el("div", { class: "card", style: "margin:10px 0;padding:14px" }, [el("h3", { style: "margin:0 0 8px;font-size:16px", text: title }), ...kids]);
  const line = (text, attrs = {}) => el("p", { style: "margin:3px 0", text, ...attrs });
  const empty = text => el("p", { class: "empty", style: "margin:3px 0", text });

  async function load(sb, child) {
    const id = child.id;
    const q = (table, cols) => sb.from(table).select(cols).eq("student_id", id);
    const [sk, ci, ts, rp, pw, mem, sl, gr, hol] = await Promise.all([
      q("skill_progress", "subject,skill,status,independent_count,supported_count,not_yet_count,last_checked,next_review,updated_at"),
      q("ai_assessments", "id,subject,status,current_level,started_at,finished_at").order("started_at", { ascending: false }).limit(3),
      q("tutor_sessions", "id,subject,status,started_at,summary").order("started_at", { ascending: false }).limit(3),
      q("progress_reports", "id,kind,period_start,period_end,created_at").order("created_at", { ascending: false }).limit(1),
      q("pathway_versions", "id,subject,version,status").in("status", ["approved", "draft"]).order("subject"),
      q("class_group_members", "group_id,student_id"),
      sb.from("timetable_slots").select("group_id,subject,weekday,starts_at,minutes"),
      sb.from("class_groups").select("id,name"),
      sb.from("holidays").select("name,starts_on,ends_on").gte("ends_on", today()).order("starts_on").limit(3)
    ]);
    return {
      skills: sk.data || [], checkIns: ci.data || [], sessions: ts.data || [], report: (rp.data || [])[0] || null,
      pathways: pw.data || [], week: core().weekSlots(sl.data || [], mem.data || [], gr.data || [], id),
      holiday: core().nextHoliday(hol.data || [], today())
    };
  }

  function render(box, child, d) {
    const c = core();
    const parts = [];

    const subj = c.subjectRows(d.skills, child.optional_subjects);
    const table = el("div", { "data-child-subjects": child.display_name });
    for (const r of subj) {
      table.append(el("div", { "data-child-subject": r.subject, style: "display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-bottom:1px solid #eee;flex-wrap:wrap" }, [
        el("strong", { text: r.subject }),
        el("span", { class: r.skills ? "" : "sub", text: r.label + (r.help ? " · " + r.help : "") })
      ]));
    }
    parts.push(section("Progress by subject", [table,
      el("p", { class: "sub", text: "Levels come from approved check-ins, tutor sessions and observations: just started, practising, nearly secure, mastered (right on their own over several days, and remembered later). No percentages, and no comparison with other children." }),
      go("See skills and evidence", "assessments")]));

    const look = c.attention(d.skills, today());
    const wins = c.achievements(d.skills, daysAgo(14));
    parts.push(section("Worth a look", look.length ? look.map(a => line(`${a.subject}: ${a.skill}. ${a.why}.`, { "data-child-attention": "" })) : [empty("Nothing needs attention right now.")]));
    parts.push(section("Recent achievements", wins.length ? wins.map(a => line(`${a.subject}: ${a.skill} (${a.level.toLowerCase()})`, { "data-child-achievement": "" })) : [empty("New skills shown on their own will appear here.")]));

    const ci = d.checkIns.map(x => line(`${day(x.finished_at || x.started_at)} · ${x.subject} check-in · ${CHECKIN[x.status] || x.status}`));
    const ts = d.sessions.map(s => {
      const next = s.summary && s.summary.next_step;
      return line(`${day(s.started_at)} · ${s.subject} with the tutor` + (next ? ". Next step: " + next : ""), { "data-child-session": "" });
    });
    parts.push(section("Recent learning", (ci.length || ts.length) ? [...ci, ...ts, go("Open check-ins and tutor sessions", "assessments")] : [empty("No check-ins or tutor sessions yet. They start in the child's own learner space.")]));

    const pw = d.pathways.map(p => line(`${p.subject}: version ${p.version}, ${p.status === "approved" ? "active programme" : "draft waiting for the teacher"}`));
    parts.push(section("Learning pathway", pw.length ? [...pw, go("Open pathways", "pathway")] : [empty("No pathway yet."), go("Open pathways", "pathway")]));

    parts.push(section("Weekly report", d.report
      ? [line(`Latest: ${day(d.report.period_start)} to ${day(d.report.period_end)}`), go("Read reports", "reports")]
      : [empty("No report yet. You can ask for one on the Reports tab."), go("Open reports", "reports")]));

    const wk = d.week.map(s => line(`${s.day} ${s.time} · ${s.subject}` + (s.group ? ` (${s.group})` : ""), { "data-child-slot": "" }));
    if (d.holiday) wk.push(el("p", { class: "sub", style: "margin:6px 0 0", text: `Next holiday: ${d.holiday.name}, ${day(d.holiday.starts_on)} to ${day(d.holiday.ends_on)}` }));
    parts.push(section("This week", d.week.length ? wk : [empty("No class sessions set for " + child.display_name + " yet."), ...wk]));

    box.replaceChildren(...parts);
  }

  async function mount(host, sb, familyId) {
    if (!host || !sb || !core()) return;
    let q = sb.from("students").select("id,display_name,enrolment_status,optional_subjects,family_id").order("created_at");
    if (familyId) q = q.eq("family_id", familyId);
    const { data, error } = await q;
    const old = host.querySelector("#myChildren");
    if (old) old.remove();
    const kids = (data || []).filter(s => s.enrolment_status !== "withdrawn");
    if (error || !kids.length) return;
    if (!picked || !kids.some(k => k.id === picked)) picked = kids[0].id;
    const box = el("div", { "data-child-box": "" });
    const tabs = el("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin:6px 0", role: "tablist", "aria-label": "Choose a child" });
    const card = el("section", { class: "card", id: "myChildren", style: "margin-bottom:14px" }, [
      el("h2", { style: "margin:0 0 4px", text: "My children" }),
      el("p", { class: "sub", style: "margin:0", text: "One child at a time. Each child's progress is their own, never compared with anyone else's." }),
      tabs, box
    ]);
    async function show(child) {
      picked = child.id;
      for (const b of tabs.children) b.setAttribute("aria-selected", String(b.dataset.childTab === child.display_name));
      for (const b of tabs.children) b.className = b.dataset.childTab === child.display_name ? "btn" : "btn light";
      box.replaceChildren(empty("Loading…"));
      try { render(box, child, await load(sb, child)); }
      catch { box.replaceChildren(empty("Could not load " + child.display_name + "'s progress. Please try again.")); }
    }
    for (const k of kids) {
      const b = el("button", { type: "button", role: "tab", "data-child-tab": k.display_name, text: k.display_name });
      b.addEventListener("click", () => show(k));
      tabs.append(b);
    }
    host.prepend(card);
    await show(kids.find(k => k.id === picked));
  }
  window.ZivoraChildren = { mount };
})();
