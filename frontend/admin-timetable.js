// Classes, timetable and academic calendar on the admin page (migration 019).
// Everything here is read and changed with the admin's own database rights;
// only an admin can change these tables. Helpers are in admin-core.js.
(function () {
  const $ = id => document.getElementById(id);

  async function load({ sb, core, el, students, profiles, teacherChoices, reload }) {
    const rows = async q => { const { data, error } = await q; if (error) throw error; return data || []; };
    const [groups, members, slots, terms, holidays] = await Promise.all([
      // join_url is migration 043; until it is applied the plain read keeps working.
      sb.from("class_groups").select("id,name,join_url,join_days").then(r => (r.error ? rows(sb.from("class_groups").select("id,name")) : r.data || [])),
      rows(sb.from("class_group_members").select("group_id,student_id")),
      rows(sb.from("timetable_slots").select("id,group_id,subject,weekday,starts_at,minutes,teacher_profile_id")),
      rows(sb.from("academic_terms").select("id,name,starts_on,ends_on").order("starts_on")),
      rows(sb.from("holidays").select("id,name,starts_on,ends_on").order("starts_on"))
    ]);
    const msg = $("classMsg");
    const fail = e => { msg.textContent = e.message || String(e); };
    const run = async q => { msg.textContent = ""; const { error } = await q; if (error) return fail(error); await reload(); };
    const active = students.filter(s => s.enrolment_status !== "withdrawn");

    const form = $("newClassForm");
    form.onsubmit = async e => {
      e.preventDefault();
      const name = $("newClassName").value.trim();
      if (!name) { msg.textContent = "Type the class's name."; return; }
      $("newClassName").value = "";
      await run(sb.from("class_groups").insert({ name: name.slice(0, 60) }));
    };

    const host = $("classList");
    host.replaceChildren();
    const classes = core.classSummaries({ groups, members, slots, students, profiles });
    if (!classes.length) host.append(el("p", { class: "empty", text: "No classes yet." }));
    for (const c of classes) {
      const box = el("div", { "data-class": c.id, style: "border-top:1px solid var(--line);padding:10px 0" });
      const remove = el("button", { type: "button", class: "light small", "data-action": "delete-class", text: "Delete class" });
      remove.onclick = async () => {
        if (!confirm("Delete the class " + c.name + " and its timetable? Learners and their records are not affected.")) return;
        await run(sb.from("class_groups").delete().eq("id", c.id));
      };
      box.append(el("div", { class: "sectionhead" }, [el("h3", { style: "margin:0;font-size:16px", text: c.name }), remove]));

      const people = el("p", { style: "margin:4px 0" }, [el("span", { class: "sub", text: "Learners: " })]);
      for (const l of c.learners) {
        const x = el("button", { type: "button", "aria-label": "Take " + l.name + " out of " + c.name, text: "×" });
        x.onclick = () => run(sb.from("class_group_members").delete().eq("group_id", c.id).eq("student_id", l.id));
        people.append(el("span", { class: "chip", "data-member": l.id }, [l.name, x]));
      }
      const addLearner = el("select", { "aria-label": "Add a learner to " + c.name }, [el("option", { value: "", text: "Add learner…" })]);
      for (const s of active) if (!c.learners.some(l => l.id === s.id)) addLearner.append(el("option", { value: s.id, text: s.display_name }));
      addLearner.onchange = () => addLearner.value && run(sb.from("class_group_members").insert({ group_id: c.id, student_id: addLearner.value }));
      people.append(addLearner);
      box.append(people);

      // The class's online link (043): the Zoom or Google Meet link its teacher
      // uses every time. Learners in the class get a Join button on their Today.
      const link = el("input", { type: "url", "aria-label": "Join link for " + c.name, placeholder: "Zoom or Google Meet link (optional)", maxlength: "300", value: c.joinUrl, "data-join-url": c.id });
      const saveLink = el("button", { type: "submit", class: "small", text: c.joinUrl ? "Save link" : "Add link" });
      // The days the Join button shows (044): all day, because the teacher's time can move.
      const ticks = core.DAYS.slice(1).map((d, i) => {
        const t = el("input", { type: "checkbox", "aria-label": "Join button on " + d, "data-join-day": String(i + 1) });
        t.checked = c.joinDays.includes(i + 1);
        return el("label", { style: "display:inline-flex;gap:3px;align-items:center;margin-right:8px" }, [t, d.slice(0, 3)]);
      });
      const linkForm = el("form", { class: "row", "data-join-form": c.id, style: "align-items:flex-end;margin-top:4px" },
        [el("div", { style: "flex:1;min-width:220px" }, [link]), el("div", { style: "flex:0" }, [saveLink])]);
      const dayRow = el("p", { "data-join-days": c.id, style: "margin:4px 0" }, [el("span", { class: "sub", text: "Join button on: " }), ...ticks]);
      linkForm.onsubmit = async e => {
        e.preventDefault();
        const days = [...dayRow.querySelectorAll("[data-join-day]")].filter(t => t.checked).map(t => Number(t.dataset.joinDay));
        const check = core.checkJoinUrl(link.value, days);
        if (check.error) { msg.textContent = check.error; return; }
        await run(sb.from("class_groups").update({ join_url: check.url, join_days: check.url ? check.days : [] }).eq("id", c.id));
      };
      const on = c.joinDays.map(n => core.DAYS[n]).join(", ");
      box.append(el("p", { class: "sub", style: "margin:6px 0 0", text: c.joinUrl && on ? `Online class: learners in this class see a Join button on their Today all day on ${on}.` : "For an online class, add its Zoom or Google Meet link and tick its days: learners get a Join button on their Today all day on those days." }), linkForm, dayRow);

      const list = el("div", { "data-slots": c.id });
      if (!c.slots.length) list.append(el("p", { class: "empty", style: "margin:2px 0", text: "No sessions yet." }));
      for (const t of c.slots) {
        const x = el("button", { type: "button", class: "light small", "aria-label": "Remove " + t.subject + " on " + t.day, text: "Remove" });
        x.onclick = () => confirm("Remove " + t.subject + " on " + t.day + " at " + t.from + "?") && run(sb.from("timetable_slots").delete().eq("id", t.id));
        list.append(el("p", { "data-slot": t.id, style: "margin:2px 0" }, [t.day + " " + t.from + " to " + t.to + ": " + t.subject + " (" + t.teacher + ") ", x]));
      }
      box.append(list);

      const subject = el("input", { type: "text", list: "subjectNames", "aria-label": "Subject", placeholder: "Subject", maxlength: "60" });
      const day = el("select", { "aria-label": "Day" }, core.DAYS.slice(1).map((d, i) => el("option", { value: String(i + 1), text: d })));
      const time = el("input", { type: "time", "aria-label": "Start time", value: "09:00" });
      const minutes = el("input", { type: "number", "aria-label": "Minutes", min: "5", max: "240", value: "45", style: "width:80px" });
      const teacher = el("select", { "aria-label": "Teacher" }, [el("option", { value: "", text: "No teacher" }), ...teacherChoices.map(o => el("option", { value: o.id, text: o.label }))]);
      const add = el("button", { type: "submit", class: "small", text: "Add session" });
      const slotForm = el("form", { "data-add-slot": c.id, class: "row", style: "align-items:flex-end;margin-top:6px" },
        [subject, day, time, minutes, teacher, el("div", { style: "flex:0" }, [add])].map(x => x.tagName === "DIV" ? x : el("div", { style: "flex:1;min-width:110px" }, [x])));
      slotForm.onsubmit = async e => {
        e.preventDefault();
        const check = core.checkSlot({ group_id: c.id, subject: subject.value, weekday: day.value, starts_at: time.value, minutes: minutes.value, teacher_profile_id: teacher.value }, slots);
        if (check.error) { msg.textContent = check.error; return; }
        await run(sb.from("timetable_slots").insert(check.row));
      };
      box.append(slotForm);
      host.append(box);
    }
    if (!$("subjectNames")) host.after(el("datalist", { id: "subjectNames" }, core.SUBJECT_NAMES.map(n => el("option", { value: n }))));

    for (const [kind, table, items] of [["term", "academic_terms", terms], ["holiday", "holidays", holidays]]) {
      const list = $(kind + "List");
      list.replaceChildren(...(items.length ? items.map(i => {
        const x = el("button", { type: "button", "aria-label": "Remove " + i.name, text: "×" });
        x.onclick = () => confirm("Remove " + i.name + "?") && run(sb.from(table).delete().eq("id", i.id));
        return el("p", { "data-date": i.id, style: "margin:2px 0" }, [el("span", { class: "chip" }, [i.name + ": " + i.starts_on + (i.ends_on !== i.starts_on ? " to " + i.ends_on : ""), x])]);
      }) : [el("p", { class: "empty", style: "margin:2px 0", text: "None yet." })]));
      const f = $(kind + "Form");
      const name = el("input", { type: "text", "aria-label": kind === "term" ? "Term name" : "Holiday name", placeholder: "Name", maxlength: "60" });
      const from = el("input", { type: "date", "aria-label": "From" }), to = el("input", { type: "date", "aria-label": "To" });
      f.replaceChildren(el("div", { class: "row", style: "align-items:flex-end;margin-top:4px" },
        [el("div", {}, [name]), el("div", {}, [from]), el("div", {}, [to]), el("div", { style: "flex:0" }, [el("button", { type: "submit", class: "small", text: "Add" })])]));
      f.onsubmit = async e => {
        e.preventDefault();
        const check = core.checkDates(name.value, from.value, to.value || from.value);
        if (check.error) { msg.textContent = check.error; return; }
        await run(sb.from(table).insert(check.row));
      };
    }
  }

  window.ZivoraAdminTimetable = { load };
})();
