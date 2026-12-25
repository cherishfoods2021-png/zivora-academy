// Learner home (learner portal part one): pure helpers that turn the
// server's child-safe Today list into friendly lines, worded for the child's
// age band ("young" up to 7, "middle" 8 to 10, "older" 11 and up). The
// warmth stays the same at every age; only the length and detail change.
// Nothing here shows marks, results, levels or anything about another child.
// No browser or network code, so it can be tested on its own.
(function (root) {
  const ICONS = {
    "Mathematics": "🔢", "English": "📖", "Science": "🔬", "Logical reasoning": "🧩",
    "Coding & technology": "💻", "Creativity": "🎨", "Life skills": "🧺", "Urdu": "✍️", "Pakistan Studies": "🗺️", "Islamic studies": "🌙"
  };
  const SECTIONS = ["home", "learn", "checkins", "journal", "projects", "avatar", "island"];
  const icon = subject => ICONS[subject] || "⭐";

  function until(at, minutes) {
    const [h, m] = String(at || "0:0").split(":").map(Number);
    const t = (((h * 60 + m + (Number(minutes) || 0)) % 1440) + 1440) % 1440;
    return String(Math.floor(t / 60) % 24).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0");
  }

  // One Today line: what it says and where a tap takes the child.
  function lineFor(item, band) {
    const young = band === "young", older = band === "older";
    const s = item.subject;
    switch (item.kind) {
      case "continue":
        return { text: `${icon(s)} ${young ? "Carry on with " + s : "Carry on your " + s + " chat with Zivora"}`, go: { section: "learn", subject: item.key || null } };
      case "checkin":
        return { text: `${icon(s)} ${young ? "Your teacher asked for a " + s + " check-in" : `Your teacher asked for a ${item.recheck ? "new " : ""}${s} check-in`}`, go: { section: "checkins", subject: null } };
      case "task":
        return { text: `📝 ${young ? "From your teacher: " : "Task from your teacher: "}${item.body}${item.due && !young ? (item.late ? " (it was for " + item.due + ")" : " (by " + item.due + ")") : ""}`, go: { section: "home", subject: null, notes: true } };
      case "lesson":
        return { text: `🕘 ${item.at}${older && item.minutes ? " to " + until(item.at, item.minutes) : ""}: ${s}${young ? "" : " lesson"}`, go: null,
          ...(item.join ? { join: { url: item.join, label: `🎥 Join ${s} class`, at: item.at, minutes: item.minutes } } : {}) };
      case "next":
        return { text: `${icon(s)} ${young ? s + ": " + item.unit : older ? `Next in ${s}: ${item.unit}` : `In ${s} you're learning ${item.unit}`}`, go: { section: "learn", subject: item.key || null } };
      default:
        return null;
    }
  }

  // An online class's Join button (migration 043): open from 15 minutes
  // before the start until it ends; before that it says when it opens.
  // `now` is the time of day in Pakistan, "HH:MM".
  const JOIN_EARLY = 15;
  function joinState(at, minutes, now) {
    const mins = t => { const [h, m] = String(t || "0:0").split(":").map(Number); return h * 60 + m; };
    const start = mins(at), n = mins(now), end = start + (Number(minutes) || 0);
    if (n < start - JOIN_EARLY) return { open: false, over: false, opensAt: until(at, -JOIN_EARLY) };
    if (n > end) return { open: false, over: true, opensAt: null };
    return { open: true, over: false, opensAt: null };
  }

  // Everything the Today card shows, in the server's order.
  function todayLines(today, band) {
    const lines = (today?.items || []).map(i => lineFor(i, band)).filter(Boolean);
    const young = band === "young";
    let empty = null;
    if (!lines.length) empty = young ? "Pick a subject below and learn with Zivora!" : "Nothing set for today yet. Pick any subject below and learn with Zivora.";
    let holiday = null;
    if (today?.holiday) holiday = young ? `🎉 It's ${today.holiday}!` : `🎉 Today is ${today.holiday}. You can still learn with Zivora if you like.`;
    let left = null;
    if (today && today.tutorLeft === 0) left = young ? "That's lots of learning today! 🌟" : "You've done all your Zivora chats for today. Great work! 🌟";
    return { lines, empty, holiday, left };
  }

  // The line under "Hello, name!": what this space is for, by age band.
  function welcome(band, hour) {
    const part = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
    if (band === "young") return part + "! What shall we learn today? 🌈";
    if (band === "older") return part + ". Here's your plan for today, and everything you need to learn your way.";
    return part + "! Here's what's on today. Tap anything to start.";
  }

  const api = { ICONS, SECTIONS, JOIN_EARLY, icon, until, lineFor, joinState, todayLines, welcome };
  root.ZivoraLearnerHomeCore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
