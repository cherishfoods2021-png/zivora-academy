# Decisions

The project owner's decisions, newest first. A newer entry replaces anything older that it contradicts. Add new decisions at the top.

| Date | Decision | Why / notes |
|---|---|---|
| 2026-12-22 | Fees are kept inside Zivora for now, with no Odoo link and no online payment. Owner and finance admins manage them; guardians read their own family's; a finance admin may read family names only. | "Zivora only for now". The Odoo link waits until later. |
| 2026-12-22 | Admin levels: owner (everything, the only level that manages admins), academic (everything else), finance (fees only, no children's records). New admin profiles default to academic, never owner, and the academy always keeps one owner. Each admin belongs to one academy (their profile's organisation); scoping every rule by academy waits until a second academy joins. | Item 5 of admin portal part two. Levels are set only by the server, like roles. |
| 2026-12-22 | Announcements show only inside the app for now; none are emailed or sent as messages, and children don't see them. | Item 4 of admin portal part two. Email would reach people outside the app, so it waits for the owner's say. |
| 2026-12-22 | Admin reports show academy totals by subject and by teacher, never a list or ranking of learners. Tutor sessions are counted (date, subject, number of messages) without the admin reading any conversation. | Item 3 of admin portal part two ("Do all in order"). Keeps CLAUDE.md's no-ranking rule and decision 018 that the admin doesn't read tutor conversations. |
| 2026-12-22 | Curriculum and AI settings on the admin page are view only. Subjects, objectives and the AI's instructions stay in the repository and change only through a tested pull request the owner approves. | "View only". Keeps CLAUDE.md's rule that the repository copies are the source of truth. |
| 2026-12-22 | The academy admin does not read children's tutor conversations; only the learner's guardians and assigned teacher do. The admin page gains people management, a dashboard, and a privacy-and-records view (built in that order). | Owner asked for all three admin pieces "in sequence" after a comparison with a suggested 13-module admin portal. Migration 018. Admin levels, classes, curriculum and AI settings, fees and announcements are not built yet. |
| 2026-12-22 | The academy admin login is separate from the owner's parent login and belongs to no family. The owner's own login becomes a parent (and stays his children's teacher); the admin login uses its own admin page. | "separate my admin account from parent account", then "Admin outside family". The old prototype and owner tabs no longer show to anyone while no admin is a family guardian. |
| 2026-12-22 | The three children's cards move out of the dashboard page into the owner's family's own data, so a new family never sees them. | "Move them to our data". `frontend/learners-core.js`. |
| 2026-12-21 | Voice chat is a main feature of the academy: children talk with the AI tutor (and answer check-ins aloud) in English and Urdu, to practise speaking and so that writing difficulties don't hide what they know. | `docs/VOICE.md`. Built before the Odoo link ("Voice before Odoo"). |
| 2026-12-21 | A Listen button reads any question or explanation aloud, in English or Urdu. | `docs/VOICE.md`. |
| 2026-12-21 | Speech goes through OpenAI via Zivora's server (about Rs 1 a minute to understand speech, Rs 4 a minute to speak). Recordings are not stored; only the words are saved, marked spoken. | Same provider layer as the rest of the AI, so it can be swapped. |
| 2026-12-21 | Stage 5 Secondary wording (Mastery Framework v1.1) approved as written and put live. | `docs/MASTERY_FRAMEWORK.md`. |
| 2026-12-21 | Parents can see their children's details but not change them, add children or delete them. The learner's teacher or an admin changes child details (birth date, optional subjects such as Islamic studies); adding and deleting children is admin only. Parents still create and remove their children's logins. | Migration 013. Closes the gap where a parent could delete a child and all their records directly in the database. |
| 2026-12-21 | Mastery Framework: an observation by a parent or teacher counts toward "Mastered independently", but only alongside at least one independent success in an AI check (approved check-in or tutor session). A stage is secure when every objective in it is at least Nearly secure and at least half are Mastered independently. | Mastery never rests on a single source. `docs/MASTERY_FRAMEWORK.md` sections 5, 6 and 10. |
| 2026-12-21 | Add Urdu and Islamic studies to the Mastery Framework as subjects. Islamic studies is optional per learner, labelled as faith-specific, and assesses knowledge and skills, never a child's faith or practice. | Keeps Islamic teaching available within the inclusive values approach (blueprint 6). Not yet in check-ins or the tutor. |
| 2026-12-21 | Add a Stage 5 (Secondary, about age 13-15, check-in levels I-J) to the Mastery Framework within the next few months, before Mayeda is secure at Stage 4 in any strand. | Stage 4 tops out at about age 13. Recorded in `docs/MASTERY_FRAMEWORK.md` section 10. |
| 2026-12-21 | The repository's copies of the AI Agent Blueprint (v1.1) and the Assessment Guidelines are the source of truth. New specifications agreed with the owner are added to the repository before code relies on them. | Keeps one place to look. The guidelines were added as `docs/ASSESSMENT_GUIDELINES.md`. |
| 2026-12-21 | Backup and restore, the audit log, automatic PR tests, and child-data consent and retention are not treated as done until each is tested and documented. | |
| 2026-12-21 | Next educational priority: a Mastery Framework for all seven subjects, guiding the tutor, assessments, pathways and parent reports. | |
| 2026-12-21 | Adopt CLAUDE.md, this file, CURRENT_STATUS and CHANGELOG from the handover plan. Keep the current folder layout. ChatGPT is used for second opinions; the repo docs are the single source of truth. | The handover plan's folder layout and phase 0 to 3 audit no longer matched a live system. |
| 2026-12-21 | Back up the live database every night, encrypted, and run a restore drill on each backup. | The Supabase free plan has no backups of its own. |
| 2026-12-21 | The AI Agent Role and Development Blueprint (`docs/AI_AGENT_BLUEPRINT.md`) is the foundation spec. All dashboard and backend work follows it. | It keeps the AI tied to the educational programme rather than acting as a standalone chatbot. |
| 2026-12-21 | The Master Project Blueprint (project files) is reference material for anything not recorded elsewhere. Decisions made since it was written win. | Parts of it are outdated. |
| 2026-12-20 | In check-ins, after a wrong answer the AI briefly explains, then rechecks with a fresh similar question. A right recheck is marked "after explanation", not independent. At most 3 per check-in. | Follows the Future Assessment Guidelines. |
| 2026-12-20 | The Future Assessment Guidelines are the standard for capturing evidence. Baselines made before Zivora went live stay labelled provisional. | Their item-level evidence was not preserved. |
| 2026-12-20 | Use OpenAI's strongest model for the tutor and check-ins, not a small model. | Quality matters more than cost at one-family scale. |
| 2026-12-20 | The learner's assigned teacher approves AI check-in results. Parents can read results but not approve them. The owner acts as teacher of his own children until a teacher is hired. | |
| 2026-12-20 | All assessments are done by the AI agent, not entered by parents. Children never see assessment records or results. | |
| 2026-12-20 | Stack: Supabase (Postgres, sign-in, Row Level Security), one Node.js server on Railway, OpenAI behind the server through a swappable provider layer. Moodle is dropped. Zivora uses its own Supabase project, separate from the owner's business systems. | |
| 2026-12-20 | Development continues in Claude Code, not ChatGPT. | |
| 2026-12-20 | Odoo handles the business side later (enrolments, fees, website, staff), linked to Zivora; learning data stays in Supabase. | A later phase, not current work. |
| 2026-12-21 | Consent and retention (`docs/DATA_PROTECTION.md`): guardians agree to the notice as drafted; records kept while the family uses Zivora, then 12 months after it leaves; audit log 3 years; backups 30 days. | Owner approved all five suggestions. |
| 2026-12-21 | The owner is the contact for privacy and safeguarding questions, using a Zivora email address, until there is staff. | |
| 2026-12-21 | Safeguarding: the teacher (the owner for now) sees a wellbeing alert the same day; the AI stays calm, tells the child to talk to a trusted grown-up now, and never asks probing questions. | |
| 2026-12-21 | Families in Pakistan only for now; UK families after a legal check. | |
| 2026-12-21 | Dashboard tabs per role: parents see the parent tabs only; children use the learner space; teachers use the teacher page; the owner/admin sees every tab, including the old prototypes and owner tools. | Owner chose "build it as proposed". |

## Open questions
- Should one organisation-wide admin see every family?
- Should parents be able to edit teacher-approved assessments, or delete a learner?
- Should children be able to edit their own reflections after saving them?
- When to move to a paid Supabase plan, which adds daily backups made by Supabase.
