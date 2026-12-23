// Teacher workload (migration 030): pure helpers that turn a teacher's
// timetable, meetings, check-in requests, holidays and leave into their week
// and their teaching hours. Rules only, no AI, no browser or network code, so
// it can be tested on its own. Days are YYYY-MM-DD in Pakistan time.
(function (root) {
  const DAY_MS = 86400000;
  const TZ = "Asia/Karachi";
  const DAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const addDays = (day, n) => new Date(Date.parse(day + "T12:00:00Z") + n * DAY_MS).toISOString().slice(0, 10);
  const weekdayOf = day => { const w = new Date(day + "T12:00:00Z").getUTCDay(); return w === 0 ? 7 : w; };
  const hhmm = t => String(t || "").slice(0, 5);
  const localDay = iso => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
  const localTime = iso => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));

  // The Monday of the week a day falls in.
  const weekStart = day => addDays(day, 1 - weekdayOf(day));
  const weekDays = monday => Array.from({ length: 7 }, (_, i) => addDays(monday, i));

  // Why a teacher has a day off, if they do: a holiday, or their approved leave.
  function dayOff(day, holidays, leave) {
    const h = (holidays || []).find(x => x.starts_on <= day && day <= x.ends_on);
    if (h) return { kind: "holiday", name: h.name };
    const l = (leave || []).find(x => x.status === "approved" && x.starts_on <= day && day <= x.ends_on);
    if (l) return { kind: "leave", name: "Leave" };
    return null;
  }

  // One week, day by day: class sessions (marked off on a holiday or leave),
  // meetings that are not cancelled, in time order.
  function week(monday, { slots = [], groups = [], holidays = [], leave = [], meetings = [] } = {}) {
    const name = new Map(groups.map(g => [g.id, g.name]));
    return weekDays(monday).map(day => {
      const off = dayOff(day, holidays, leave);
      const items = [];
      for (const s of slots) if (Number(s.weekday) === weekdayOf(day)) {
        items.push({ kind: "session", time: hhmm(s.starts_at), minutes: Number(s.minutes) || 0, title: s.subject, detail: name.get(s.group_id) || "", off: Boolean(off) });
      }
      for (const m of meetings) if (m.status !== "cancelled" && localDay(m.starts_at) === day) {
        items.push({ kind: "meeting", id: m.id, time: localTime(m.starts_at), minutes: Number(m.minutes) || 0, title: m.title, detail: m.student_name || "", status: m.status, off: false });
      }
      items.sort((a, b) => a.time.localeCompare(b.time) || a.kind.localeCompare(b.kind));
      return { day, weekday: DAYS[weekdayOf(day)], off, items };
    });
  }

  // Minutes in a week: class sessions taught, sessions not taught because of a
  // holiday or leave, and parent meetings (scheduled or held).
  function hours(days) {
    let teaching = 0, off = 0, meetings = 0;
    for (const d of days) for (const i of d.items) {
      if (i.kind === "session") { if (i.off) off += i.minutes; else teaching += i.minutes; }
      else if (i.kind === "meeting") meetings += i.minutes;
    }
    return { teaching, off, meetings, total: teaching + meetings };
  }

  // Teaching minutes over a run of days (for example a month), from the
  // timetable, less holidays and approved leave.
  function sessionMinutes(from, to, slots, holidays, leave) {
    let total = 0;
    for (let d = from; d <= to; d = addDays(d, 1)) {
      if (dayOff(d, holidays, leave)) continue;
      for (const s of slots || []) if (Number(s.weekday) === weekdayOf(d)) total += Number(s.minutes) || 0;
    }
    return total;
  }

  const asHours = min => {
    const h = Math.floor(min / 60), m = min % 60;
    return h && m ? `${h} h ${m} min` : h ? `${h} h` : `${m} min`;
  };

  // Approved or waiting leave that touches the days given.
  const leaveIn = (from, to, leave) => (leave || []).filter(l => ["approved", "requested"].includes(l.status) && l.starts_on <= to && l.ends_on >= from);

  const api = { weekStart, weekDays, weekdayOf, dayOff, week, hours, sessionMinutes, asHours, leaveIn, localDay, addDays };
  root.ZivoraWorkloadCore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
