# Changelog

Newest first. Each entry lists changes people will notice, then technical ones.

## Unreleased
- Fees inside Zivora (migration 022): an owner or finance admin adds a fee for a family (what it's for, amount in rupees, due date), marks it paid with the date and how it was paid, or cancels it, and sees what is still due, overdue and paid this month. Parents see their own family's fees at the top of the dashboard. Academic admins, teachers and children see none. Nothing is paid online and there is no Odoo link yet. Finance admins now see the Fees section and the family names it needs, and nothing else.
- Admin levels (migration 021): every admin login is an owner, academic or finance admin. Owners can do everything and are the only ones who add admins (Admin logins on the admin page) and change levels; the academy always keeps at least one owner. Academic admins have the rest of the admin page. Finance admins read no child's records and see a note until fees are built. The existing admin login becomes an owner. A new link for an admin login also needs an owner.
- Announcements (migration 020): the admin posts a notice to families, teachers or everyone, with an optional show-until date, and can remove it. Parents see it at the top of the dashboard and teachers at the top of the teacher page. Children see none, and nothing is emailed.
- Reports on the admin page: for a date range (the last 30 days unless you pick dates), check-ins started and approved with the levels reached, tutor sessions, teacher observations and lessons planned and taught, by subject; how many skills sit at each mastery level today; and each teacher's linked learners, approved check-ins, observations and lesson requests. Totals only: no learner is named, compared or ranked, and no conversation, mark or note is read. `GET /api/admin/reports?from&to` (admin only).
- Classes and timetable on the admin page (migration 019): the admin makes classes, puts learners from any family in them, adds weekly sessions (subject, day, start time, length, teacher; clashes for the same class or teacher are refused), and keeps terms and holidays. A teacher sees "My timetable" and the next holidays on the teacher page, even before any learner is linked to them. Parents can read their own children's classes and timetable (shown on the dashboard later), never other families' children.
- Curriculum and AI settings on the admin page, view only (owner's choice): the nine Mastery Framework subjects with their strands and objective counts, which have an AI tutor and check-ins, the AI models and limits in use, the tutor's full instructions (shown for a made-up 9-year-old), and links to the version history on GitHub. Changes still go through a tested pull request the owner approves.
- The main sign-in box is titled "Sign in" (it was "Parent sign-in"), says the admin login works there too, and links to the admin sign-in (`/admin.html`).
- Privacy and records on the admin page: who agreed to which privacy notice wording, and which guardians still need to agree to the current one; and the latest 50 changes to learner records (when, who, what kind of record, which fields; never the values). The admin no longer reads children's tutor conversations (migration 018): only the learner's guardians and assigned teacher do, and the admin's view of the change record leaves out tutor session entries. Check-in conversations stay readable by the admin, who may approve results.
- Admin dashboard at the top of the admin page: families, active and archived learners, parent and teacher logins, families invited but not set up; check-ins and learning-path drafts waiting for approval (with a link to teacher review); wellbeing stops in the last 7 days (learner, kind and day only, never the child's words or the note); and this month's AI use (check-ins, tutor sessions, AI calls, tokens). A cost estimate shows only once `ZIVORA_AI_PRICE_INPUT` and `ZIVORA_AI_PRICE_OUTPUT` (US dollars per million tokens) are set on Railway; the page never guesses prices. Backup status is not shown yet (the nightly backup runs on GitHub, which the server cannot read).
- People management on the admin page (migration 017): the admin makes a one-time sign-up link for a new family or a teacher and sends it to them (WhatsApp or email); they open it and choose their own password, then a family sets up as before and a teacher lands on the teacher page. Families invited but not set up yet are listed, with a new link if the first one expired. The admin links and unlinks teachers and learners, and archives a learner who leaves (all records kept; their card leaves the family dashboard and their own login stops) or restores them. Only the admin can change a learner's status or teacher links (database rules and server checks).
- A separate academy admin login. The admin login belongs to no family: signing in on the dashboard takes it to a new admin page (`/admin.html`) that lists every family with its guardians and learners, and the academy's accounts with their roles. From there the admin adds a learner to a family and sets a learner's birth date; deleting a learner is not offered. The owner's own login becomes a plain parent (still his children's teacher), so his everyday login can no longer reach other families. A parent who opens the admin page sees a notice and nothing else; the database decides what each login can read (`frontend/admin.html`, `frontend/admin-core.js`).
- Learner cards come from each family's own data. The dashboard page no longer has any child's name, age or progress written into it: names and ages come from the family's learners in the database, and the status, next step and daily task on each card come from the family's own `zivora-learner-cards` record. A new family sees only its own children, starting with "Getting started". Ages now follow birth dates ("Age not set" without one), family setup starts with an empty row, the self-check questions go by age group, and names are escaped wherever the page shows them (`frontend/learners-core.js`).
- Menu per role: parents now see only the parent tabs (Overview, Students, Parent Dashboard, Learning Preferences, Learning Path, Assessments, Planner, Resources, Reports, Growth Centre). The child tabs (Student Portal, Student Space), the older prototypes (AI Tutor V19, Practice & Check, Learning Engine, Discovery Centre, AI Learning Studio) and the owner tools (Academy Hub, Pilot & Feedback, restoring a backup file) show only to an admin account. A parent who is also a child's teacher gets a "Teacher review" link. This tidies the menu only; what each account can read is still decided by the database (`frontend/roles-core.js`).
- Voice chat in English and Urdu: children tap the microphone to talk to the tutor (sent straight away) or say a check-in answer (put in the box to check first), and every Zivora message has a Listen button; "Zivora reads to me" reads new messages aloud. Spoken messages are saved as text marked spoken, and the AI never marks spelling from speech. Recordings are not stored. Speech via OpenAI through the server (`server/voice.js`, `docs/VOICE.md`). The privacy notice gains a voice line (new version `2026-12-21-voice`, so parents are asked to agree again).
- Wellbeing alerts by email: when the AI stops a check-in or tutor session because a child seemed upset, the learner's teacher and parents get an email at once (never with the child's words). Off until the email variables are set on Railway (`docs/SETUP.md`); uses ZeptoMail (Zoho) or Resend over HTTPS.
- Mastery Framework v1.1: Stage 5 Secondary (about age 13-15) added to every strand of all nine subjects (76 new objectives; earlier ids unchanged), with check-in levels I and J (migration 016 widens the database's level check). Learners aged 14 start check-ins at I, 15 and over at J; a learner working at Stage 4 can be offered Stage 5 questions, so Mayeda can move up when ready.
- Observation records (migration 015): parents and teachers record what they saw a child do away from the screen (reading aloud, a practical task), against a framework skill with the help given. It counts toward the skill, but never makes mastery on its own.
- Check-ins: the follow-up after an answer always asks the child a question (a real-model dry run showed it could arrive as just "Thanks!").
- Consent and retention are live (21 Dec 2026): the owner agreed to the notice on the live site, and export and delete were checked on a made-up family in the live database.
- Privacy notice and consent (migration 014): parents agree to a plain-words notice before using Zivora (new families on the setup screen, existing parents once before the dashboard); children see a one-line note the first time. Wellbeing alerts at the top of the teacher page and parent dashboard when the AI stopped a session because a child seemed upset; the AI now tells the child to talk to a trusted grown-up and never asks probing questions. Owner-only tools to export or delete a family and to delete records past their retention period (`scripts/family-data.sh`).
- The audit log (012) and the child-details lock (013) are live on the live database (21 Dec 2026) and checked there.
- Child details are now set by the learner's teacher or an admin, not parents (migration 013). The birth date and Islamic studies controls show only to the learner's teacher; parents can no longer add or delete children.
- Draft data-protection plan (`docs/DATA_PROTECTION.md`) for the owner's decisions. AI calls ask OpenAI not to store responses (`store: false`).
- Audit log (migration 012): every change to a learner's records is logged with who, when and what changed; the log cannot be edited or deleted. Parents can read the entries about their own children.
- Automatic tests on every pull request (`.github/workflows/tests.yml`): unit, database security and browser tests.
- Nightly backups are switched on. The first run backed up the live database and passed its restore drill.
- Urdu in check-ins, the tutor and pathways for every learner, and Islamic studies for the children a parent chooses (a tick box per child on the Assessments page). Islamic studies teaches and checks understanding, never a child's faith or practice. Migration 011 (`students.optional_subjects`).
- Mastery Framework v1.0: `docs/MASTERY_FRAMEWORK.md`, with the same framework as data in `server/mastery-framework.js` (9 subjects including Urdu and optional Islamic studies, 54 strands, 4 stages, 243 objectives with permanent ids). Check-ins and the tutor now choose questions from the framework and tag every answer with an objective id; the parent and teacher skills view shows each strand's working stage; pathways and weekly reports are organised by strand. No database change. Skills recorded earlier keep their names.
- Assessment guidelines added to the repository (`docs/ASSESSMENT_GUIDELINES.md`) as the source of truth.
- Nightly encrypted database backup with an automatic restore drill (`.github/workflows/nightly-backup.yml`, `scripts/backup-db.sh`, `scripts/restore-drill.sh`). Off until two GitHub secrets are added; see `docs/BACKUP_AND_RESTORE.md`.
- Project rules for future work in `CLAUDE.md`, plus `docs/CURRENT_STATUS.md` and `docs/DECISIONS.md`.

## V31: check-ins in all seven areas, Blueprint v1.1 (PR 10)
- Check-ins add Science, Coding & technology, Creativity and Life skills. The AI agent blueprint is updated to v1.1.

## V30: pathways, lesson plans and weekly reports (PR 9)
- The AI drafts a learner's pathway from their evidence. A parent or teacher approves it, and earlier versions are kept. Lessons are planned from the approved unit, and weekly reports are written from that week's evidence. Migration 010.

## V29: mastery from evidence (PR 8)
- Skills get one of the blueprint's five mastery labels, worked out from approved check-ins and tutor sessions, with spaced recall checks. Parents and the teacher see the evidence. Migration 009.

## V28: learner tutor with memory (PR 7)
- Children learn with the AI tutor in seven subjects. Each session saves attempts with the help given, and the next session carries on from where the last one stopped. Migration 008.

## Check-ins follow the assessment guidelines (PRs 5 and 6)
- Check-ins build on earlier results and can resume an unfinished baseline. Every answer records its objective, result and support level. A wrong answer gets a short explanation and a recheck, which counts as "after explanation".

## Node 22 and AI token tracking (PR 4)
- The server runs on Node 22. Each check-in records its AI token use. Migration 007.

## V27: AI check-ins with teacher approval (PR 3)
- Assessments are run by the AI in the learner space. The assigned teacher reviews and approves the results. Children never see marks. Migration 006.

## V26: learner logins (PR 2)
- Parents create a username and password for each child. Children have their own learner space. Assessment records are hidden from children. Migration 005.

## V25: structured learning records (PR 1)
- Assessments, mastery observations and reflections are saved one row per record. Migration 004.

## V24: cloud sign-in and saving
- Parents sign in, set up their family by invitation only, and records are saved to the cloud across devices. Security fixes to the V23 schema (migration 002) and family setup (migration 003).

## V1 to V23 (built in ChatGPT)
- Dashboard versions V1 to V22 and the V23 cloud foundation, one commit per version in the git history.
