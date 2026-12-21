// Zivora's privacy notice, as approved by the owner on 21 Dec 2026
// (docs/DATA_PROTECTION.md section 2). Changing any wording here means a new
// VERSION, so every guardian is asked to agree again.
(function () {
  const VERSION = "2026-12-21";
  function contactLine(cfg) {
    const who = (cfg && cfg.contactName) || "the Zivora owner";
    return (cfg && cfg.contactEmail) ? `${who}, ${cfg.contactEmail}` : who;
  }
  function parentPoints(cfg) {
    return [
      "What we keep: your account, your children's names, birth dates and learning notes, and their learning records (check-ins, tutor sessions, skills, plans, reports and reflections). Data is stored with Supabase (Mumbai region).",
      "An AI (currently OpenAI) reads what your child types so it can teach and check their learning. We ask OpenAI not to store it, and it is not used to train AI models. The child's teacher reviews the AI's results before they count.",
      "Who can see it: you and your child's assigned teacher. Your child sees only their own reflections and learning space, never marks or results. Children are never compared with each other, siblings included. Nothing is sold or shared with advertisers.",
      "How long we keep it: while your family uses Zivora, then 12 months after you leave, then it is deleted. A log of changes is kept for up to 3 years. Encrypted backups are kept for 30 days.",
      "Your rights: ask for a copy of everything we hold, or for your family's records to be deleted, and we will do it within 30 days.",
      "Wellbeing: if your child seems upset or unsafe during a session, the AI stops, tells them to talk to a trusted grown-up, and the teacher sees an alert the same day.",
      "Questions or requests: " + contactLine(cfg) + "."
    ];
  }
  const CHILD_TEXT = "Zivora's helper reads what you type so it can help you learn. Your grown-ups and your teacher can see your work.";
  window.ZivoraPrivacy = { VERSION, parentPoints, contactLine, CHILD_TEXT };
})();
