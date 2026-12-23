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
    const [sk, ci, ts, rp, pw, mem, sl, gr, hol, dec, sp, jn, mt] = await Promise.all([
      q("skill_progress", "subject,skill_key,skill,status,independent_count,supported_count,not_yet_count,last_checked,next_review,updated_at"),
      q("ai_assessments", "id,subject,status,current_level,started_at,finished_at").order("started_at", { ascending: false }).limit(3),
      q("tutor_sessions", "id,subject,status,started_at,summary").order("started_at", { ascending: false }).limit(3),
      q("progress_reports", "id,kind,period_start,period_end,created_at,home:content->how_parents_can_help").eq("status", "approved").order("created_at", { ascending: false }).limit(1),
      q("pathway_versions", "id,subject,version,status").in("status", ["approved", "draft"]).order("subject"),
      q("class_group_members", "group_id,student_id"),
      sb.from("timetable_slots").select("group_id,subject,weekday,starts_at,minutes"),
      sb.from("class_groups").select("id,name"),
      sb.from("holidays").select("name,starts_on,ends_on").gte("ends_on", today()).order("starts_on").limit(3),
      q("mastery_decisions", "subject,skill_key,decision,teacher_status,created_at"),   // the teacher's decisions (027)
      q("support_plans", "subject,skill,gap,plan,status,follow_up_on,created_at").eq("status", "open").order("created_at", { ascending: false }).limit(5),   // 028
      q("journal_entries", "area,observed_on,what_happened,author_name").order("observed_on", { ascending: false }).limit(3),
      q("teacher_meetings", "starts_at,minutes,title,notes,status,outcome,teacher_name").neq("status", "cancelled").order("starts_at", { ascending: false }).limit(5)   // 034
    ]);
    return {
      skills: core().applyDecisions(sk.data || [], dec.data || []), checkIns: ci.data || [], sessions: ts.data || [], report: (rp.data || [])[0] || null,
      pathways: pw.data || [], week: core().weekSlots(sl.data || [], mem.data || [], gr.data || [], id),
      holiday: core().nextHoliday(hol.data || [], today()),
      plans: (sp && sp.data) || [], journal: (jn && jn.data) || [], meetings: (mt && mt.data) || [],
      // Worksheets, videos and exercises the teacher shared (033).
      shared: window.ZivoraResources
        ? await window.ZivoraResources.sharedWith(sb, async () => (await sb.auth.getSession()).data.session?.access_token, id, 5).catch(() => [])
        : []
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
      el("p", { class: "sub", text: "Levels come from approved check-ins, tutor sessions and observations: just started, developing, right with help, right on their own, secure (right on their own over several days), and remembered over time (still right three weeks or more later). No percentages, and no comparison with other children." }),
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

    parts.push(section("Ideas for home", homeBlock(child, d, look)));

    // From the teacher (028): open support plans and the latest journal notes.
    const fromTeacher = [
      ...d.plans.map(x => line(`Support in ${x.subject}${x.skill ? " (" + x.skill + ")" : ""}: ${x.plan || x.gap}`, { "data-child-plan": "" })),
      ...d.journal.map(j => line(`${day(j.observed_on)} · ${j.area}: ${j.what_happened}`, { "data-child-journal": "" }))
    ];
    parts.push(section("From the teacher", fromTeacher.length ? fromTeacher : [empty("Support plans and notes from " + child.display_name + "'s teacher appear here.")]));

    const meet = d.meetings.map(m => line(new Date(m.starts_at).toLocaleString("en-GB", { timeZone: "Asia/Karachi", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
      + ` · ${m.title}` + (m.teacher_name ? ` with ${m.teacher_name}` : "") + (m.status === "done" ? `. Agreed: ${m.outcome}` : m.notes ? `. ${m.notes}` : ""), { "data-child-meeting": m.status }));
    parts.push(section("Meetings with the teacher", meet.length ? meet : [empty("Meetings the teacher sets up with you about " + child.display_name + " appear here. You can ask for one in Messages.")]));

    parts.push(section("Resources from the teacher", d.shared.length ? d.shared : [empty("Worksheets, videos and exercises the teacher shares with " + child.display_name + " appear here.")]));

    parts.push(section("Latest report", d.report
      ? [line(`Latest: ${d.report.kind === "monthly" ? "monthly" : "weekly"}, ${day(d.report.period_start)} to ${day(d.report.period_end)}`), go("Read reports", "reports")]
      : [empty("No report yet. You can ask for one on the Reports tab."), go("Open reports", "reports")]));

    const wk = d.week.map(s => line(`${s.day} ${s.time} · ${s.subject}` + (s.group ? ` (${s.group})` : ""), { "data-child-slot": "" }));
    if (d.holiday) wk.push(el("p", { class: "sub", style: "margin:6px 0 0", text: `Next holiday: ${d.holiday.name}, ${day(d.holiday.starts_on)} to ${day(d.holiday.ends_on)}` }));
    parts.push(section("This week", d.week.length ? wk : [empty("No class sessions set for " + child.display_name + " yet."), ...wk]));

    box.replaceChildren(...parts);
  }

  // Ideas for learning at home. "We did this" sends a short note to the
  // child's teacher in Messages (migration 024), so it is kept with the family's
  // conversation; it never changes a skill or a mark by itself.
  let sbRef = null;
  function homeBlock(child, d, look) {
    const c = core();
    const ideas = c.homeIdeas(d.report, look, child.display_name);
    const kids = [];
    if (!ideas.length) kids.push(empty("Ideas appear here once there is a report or a skill worth a look."));
    for (const idea of ideas) {
      const row = el("div", { "data-home-idea": "", style: "padding:6px 0;border-bottom:1px solid #eee" }, [line(idea.text), el("p", { class: "sub", style: "margin:0", text: idea.source })]);
      const done = el("button", { class: "btn light", type: "button", text: "We did this", style: "margin-top:4px" });
      done.addEventListener("click", () => {
        const note = el("textarea", { class: "field", rows: "2", maxlength: "1500", "aria-label": "What you noticed", placeholder: "What did you notice? Did they do it on their own or with help? (optional)" });
        const send = el("button", { class: "btn", type: "button", text: "Tell the teacher" });
        const msg = el("p", { class: "sub", style: "min-height:1.2em;margin:4px 0" });
        send.addEventListener("click", async () => {
          send.disabled = true;
          const body = "Home activity done: " + idea.text + (note.value.trim() ? "\n" + note.value.trim() : "");
          const { error } = await sbRef.from("family_messages").insert({ student_id: child.id, body: body.slice(0, 4000) });
          send.disabled = false;
          msg.textContent = error ? "Could not send. Please try again." : "Sent to the teacher. You'll find it in Messages on the Parent Dashboard tab.";
          if (!error) { note.remove(); send.remove(); }
        });
        done.replaceWith(note, send, msg);
      });
      row.append(done);
      kids.push(row);
    }
    kids.push(el("p", { class: "sub", style: "margin:8px 0 2px", text: "Helping at home:" }));
    for (const t of c.TIPS) kids.push(el("p", { class: "sub", style: "margin:0", text: "· " + t }));
    return kids;
  }

  async function mount(host, sb, familyId) {
    sbRef = sb;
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
