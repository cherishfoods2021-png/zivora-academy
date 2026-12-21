// Which dashboard tabs each signed-in role sees.
// The dashboard came from the single-user V22 page, where every tab was shown
// to everyone. This only tidies the menu: who may read or change a record is
// still decided by the database (Row Level Security) and the server.
// No browser code here, so it can be tested on its own.
(function (root) {
  // Every tab in the dashboard menu, in menu order.
  const ALL_TABS = [
    "overview", "students", "parentportal", "learnerportal", "studentspace", "tutor",
    "personality", "discovery", "engine", "practice", "pathway", "assessments",
    "planner", "studio", "resources", "reports", "academyhub", "pilot", "growthcenter"
  ];

  // What a parent (guardian) needs. Left out:
  // - learnerportal, studentspace: children have their own learner space (/learner.html).
  // - tutor, practice, engine, discovery, studio: older prototypes, replaced by the
  //   AI check-ins, the learner tutor and the AI lesson plans.
  // - academyhub, pilot: owner tools (local backup import, pilot notes).
  const PARENT_TABS = [
    "overview", "students", "parentportal", "personality", "pathway", "assessments",
    "planner", "resources", "reports", "growthcenter"
  ];

  // Page actions only the owner/admin keeps: restoring a backup file replaces
  // the family's saved dashboard records.
  const ADMIN_ONLY_ACTIONS = ["restoreFile"];

  // profile: { role } from public.profiles. Only 'admin' sees every tab.
  function tabsFor(profile) {
    if (profile && profile.role === "admin") return ALL_TABS.slice();
    return PARENT_TABS.slice();
  }

  function isAdmin(profile) {
    return !!(profile && profile.role === "admin");
  }

  // CSS that hides links and buttons leading to tabs this role can't open,
  // and owner-only actions.
  function hiddenCss(allowed, admin) {
    const blocked = ALL_TABS.filter(t => !allowed.includes(t));
    const sel = [];
    for (const t of blocked) {
      sel.push('.nav button[data-view="' + t + '"]');
      sel.push(".view#" + t);
      sel.push("[onclick*=\"show('" + t + "')\"]");
    }
    if (blocked.includes("learnerportal")) sel.push('[onclick*="openLearnerInPortal"]');
    if (!admin) for (const a of ADMIN_ONLY_ACTIONS) sel.push('[onclick*="' + a + '"]');
    return sel.length ? sel.join(",\n") + " { display: none !important; }" : "";
  }

  const api = { ALL_TABS, PARENT_TABS, tabsFor, isAdmin, hiddenCss };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ZivoraRolesCore = api;
})(typeof window !== "undefined" ? window : globalThis);
