# Current status

Last checked: 22 December 2026. "Live" means it is merged to `main`, deployed on Railway, and its migration is applied to the live Supabase database.

## Platform
| Part | Status |
|---|---|
| Hosting | Live. One Node.js service on Railway (Singapore) serves the pages and the API, and deploys from `main`. |
| Database and sign-in | Live. Supabase project `zivora-academy-live` (Mumbai, ap-south-1, **free plan**), migrations 001 to 018 applied. |
| AI provider | Live. OpenAI, called only from the server and swappable through `server/ai-provider.js`. The model is set by `OPENAI_MODEL` on Railway. |
| Custom domain | Not set up. It is pending at Domain.pk, so the Railway address is used. |

## Features
| Feature | Status | Where |
|---|---|---|
| Parent sign-in, invite-only family setup, cloud saving across devices | Live (V24) | `frontend/cloud.js`, migration 003 |
| Family separation by Row Level Security | Live and tested | migrations 001 to 016, `database/tests/` |
| Child details changed only by the learner's teacher or an admin | Live since 21 Dec 2026 (migration 013 applied; live policies checked: insert and delete admin only, update teacher or admin) | `database/migrations/013_child_details_teacher_only.sql`, `server/assessments.js` |
| Observation records by a parent or teacher | Live since 21 Dec 2026 (migration 015) | `database/migrations/015_observations.sql`, `server/mastery.js`, `frontend/mastery-review.js` |
| Assessments, mastery and reflections in their own tables | Live (V25) | migration 004, `frontend/records-core.js` |
| Learner logins and the children's learner space | Live (V26) | migration 005, `/learner.html` |
| AI check-ins (Mathematics, English reading, Logical reasoning) with teacher approval | Live (V27) | migration 006, `server/assessments.js`, `/teacher.html` |
| Check-ins that resume from earlier results and follow the assessment guidelines | Live | `server/assessment-core.js` |
| Learner tutor with memory across sessions (seven subjects) | Live (V28) | migration 008, `server/tutor-sessions.js` |
| Wellbeing alerts by email to the teacher and parents | Built and tested (browser test with a stand-in email service); off on the live site until an email provider (ZeptoMail or Resend) is set up and its Railway variables are added. Not yet tried with a real provider. | `server/mailer.js`, `docs/DATA_PROTECTION.md` |
| Mastery labels from evidence, with spaced recall | Live (V29) | migration 009, `server/mastery.js` |
| AI-drafted learning pathways, lesson plans and weekly reports, approved by a parent or teacher | Live (V30) | migration 010, `server/plans.js` |
| Check-ins in all seven blueprint areas; Blueprint v1.1 | Live (V31) | `server/assessment-core.js`, `docs/AI_AGENT_BLUEPRINT.md` |
| Mastery Framework (nine subjects, incl. Urdu and Islamic studies) | v1.0 agreed with the owner and live: connected to check-ins, the tutor, mastery labels, pathways and weekly reports, with Urdu and Islamic studies (opt-in per child). v1.1 adds Stage 5 Secondary (about age 13-15, check-in levels I-J, 76 new objectives, 319 in all); built and tested; the owner approved it as written and it is live since 21 Dec 2026 (migration 016 applied). Not yet tried with the real model. | `docs/MASTERY_FRAMEWORK.md`, `server/mastery-framework.js` |
| Voice chat in English and Urdu (talk to the tutor, answer check-ins aloud, Listen button on every message) | Built and tested (unit tests and the browser test with a pretend microphone and stand-in speech services). Not live yet; not yet tried with the real speech models. Recordings are not stored. | `docs/VOICE.md`, `server/voice.js`, `frontend/voice.js` |
| Khan Academy and other external platforms | Planned for later. Nothing syncs with them today. | |
| Business side (enrolment, fees, website) in Odoo, linked to Zivora | Later phase | |
| Dashboard tabs per role (parents see 10 parent tabs; admin sees all 19; teacher link for a parent who teaches) | Live (deployed 21 Dec 2026; the owner's account is marked admin in the live database, checked 22 Dec). | `frontend/roles-core.js`, `frontend/cloud.js` |
| Learner cards from each family's own data (no child's details in the page) | Live since 22 Dec 2026 (deployed from `main`; in the live database all three of the owner's learners have a birth date and an entry in the family's card record). The card status and next step are fixed text; they do not follow check-in results. | `frontend/learners-core.js`, `frontend/cloud.js` |
| Academy admin login kept outside every family (`/admin.html`: every family's learners and guardians, the academy's accounts, add a learner, set a birth date; no delete) | Built and tested (unit tests; the same reads and changes run as an admin and as a parent against a local Supabase; the browser test runs on the PR). Not live yet: needs the PR merged, the admin login created in Supabase, and the owner's current account changed from admin to parent (`docs/SETUP.md`, section 6). | `frontend/admin.html`, `frontend/admin.js`, `frontend/admin-core.js`, `frontend/cloud.js` |
| People management on the admin page (sign-up links for families and teachers, teacher links, archive and restore) | Live since 22 Dec 2026 (migration 017 applied; trigger and teacher-link policies checked on the live database). Sign-up links land on the Site URL set in Supabase. Not yet tried with a real family or teacher. | `server/admin.js`, `frontend/admin.js`, `frontend/cloud.js`, `database/migrations/017_people_management.sql` |
| Admin dashboard (totals, check-ins and path drafts waiting, wellbeing stops this week, AI use this month) | Live since 22 Dec 2026. Cost shows only when the AI prices are set on Railway. Backup status is not shown. | `server/admin.js` (`/api/admin/summary`), `frontend/admin.js` |
| Privacy and records on the admin page (privacy notice agreements, the change record without values); the admin no longer reads tutor conversations | Live since 22 Dec 2026 (migration 018 applied; the live tutor-session and audit-log read policies checked). | `frontend/admin.js`, `frontend/admin-core.js`, `database/migrations/018_admin_privacy.sql` |
| Classes and timetable (classes, weekly sessions, terms and holidays; teacher's My timetable) | Live since 22 Dec 2026 (migration 019 applied; RLS and two policies on each new table checked on the live database). Parents can read their children's timetable; My children shows it once that PR is live. | `frontend/admin-timetable.js`, `frontend/timetable-view.js`, `database/migrations/019_classes_and_timetable.sql` |
| Curriculum and AI settings on the admin page (view only) | Live since 22 Dec 2026. Nothing on it can be edited; changes go through a pull request. | `server/curriculum-view.js`, `frontend/admin.js` |
| Reports on the admin page (by subject, where learners stand on the mastery levels, teacher activity; any date range up to a year) | Live since 22 Dec 2026. Counts only: no learner is named, compared or ranked. Date ranges are whole days in UTC. | `server/reports-core.js`, `server/admin.js` (`/api/admin/reports`), `frontend/admin.js` |
| Announcements (admin posts to families, teachers or everyone, with an optional end date; shown at the top of the parent dashboard and the teacher page) | Built and tested (unit tests, 10 database rule tests, and the browser test on the PR). Live since 22 Dec 2026 (migration 020 applied; RLS and both policies checked on the live database). In the app only: nothing is emailed, and children don't see them. | `database/migrations/020_announcements.sql`, `frontend/announcements-view.js`, `frontend/admin.js` |
| Admin levels (owner, academic, finance; owners add admins and change levels) | Live since 22 Dec 2026 (migration 021 applied; the one admin login is the owner). A finance admin reads no child's records and sees only Fees. One academy per admin: each admin keeps their academy's organisation; per-academy rules wait for a second academy. | `database/migrations/021_admin_levels.sql`, `server/admin.js` (`/api/admin/admins`), `frontend/admin.js` |
| Fees inside Zivora (owner or finance admin adds a fee per family, marks it paid with the date and how, or cancels it; parents see theirs on the dashboard) | Built and tested (unit tests, 15 database rule tests, and the browser test on the PR). Not live yet: needs the PR merged and migration 022 applied. No Odoo link yet (owner's choice: Zivora only for now) and nothing is paid online. Fee changes go in the change log. | `database/migrations/022_fees.sql`, `frontend/admin.js`, `frontend/fees-view.js` |
| My children on the parent's home screen (one child at a time: progress by subject, what needs a look, achievements, recent check-ins and tutor sessions, pathway, weekly report, this week's timetable) | Built and tested (unit tests and the browser test on the PR). Not live yet: needs the PR merged. No new tables: it reads what the database already lets parents read. | `frontend/children-core.js`, `frontend/children-view.js`, `frontend/cloud.js` |
| Other dashboard modules (Growth Centre and others) | Still stored as the dashboard's own record groups in `family_app_state`, one row per group. If two devices save the same group at once, the later save wins. | |

## Not done until tested and documented
Each of these stays **not done** until it has been tested against the real setup and documented. Code existing is not enough.

| Item | Where it stands |
|---|---|
| Backup and restore | **Done** (21 December 2026). The nightly workflow backed up the live database and its restore drill passed: every table's row count matched after restoring into an empty database (GitHub Actions run 50694073337). It runs every night at 02:30 Pakistan time, and encrypted backups are kept for 30 days. The Supabase free plan has no backups of its own, so this is the only backup. See `docs/BACKUP_AND_RESTORE.md`. |
| Audit log of record changes | **Done (live since 21 Dec 2026).** Migration 012 logs every insert, update and delete on learner tables (who, when, which record, what changed), cannot be edited or deleted, and only guardians (for their own children) and admins can read it. Tested: 15 database tests and the browser test on every PR; on the live database, 15 audit triggers are present, a test change inside a rolled-back transaction was logged with the right record, student, family and changed column, and an attempt to edit the log was refused. |
| Automatic tests on every PR | **Done** (21 December 2026). `.github/workflows/tests.yml` runs the unit, database security and browser tests on every PR and on `main`; its first runs on PR 14 were green. A red run blocks nothing automatically, so check it before merging. |
| Child-data consent and retention | **Done (live since 21 Dec 2026).** The owner approved `docs/DATA_PROTECTION.md`. Migration 014 adds consent records, the consent screen, the children's one-line note, wellbeing alerts for the teacher and parents, and owner-only export, delete and retention tools (`scripts/family-data.sh`). Tested: 25 database tests (179 in all), the browser test (129/129), unit tests (80); on the live database, export and delete were run on a made-up family (everything else unchanged), and the owner's agreement to the notice was recorded on the live site. Still to do: run `scripts/family-data.sh retention` monthly, and move the contact to a Zivora email address. |

## Not yet proven
- How well the real OpenAI model performs in check-ins and the tutor. The tests use a stand-in AI. First dry run on the live site (21 Dec 2026, a made-up 9-year-old, deleted afterwards): a 9-question maths check-in marked every answer accurately, with sensible support levels, explain-then-recheck and a clear parent report; a tutor session taught counting up for change step by step, kept hints separate from independent work, refused to just give answers, stopped kindly when the child was tired, and wrote a useful summary and next step. One bug found and fixed: the check-in's "how did you work that out?" follow-up sometimes reached the child as just "Thanks!" with no question. Still to try: the other subjects, younger and older children, and the wellbeing stop with the real model.

## Where learner data lives
- **Supabase (live):** every table in `public`, plus sign-in accounts in `auth.users`. This is the main record.
- **Browsers:** the dashboard keeps a working copy in `localStorage` on devices where a parent is signed in, and clears it on sign-out. A copy opened straight from disk (not from the server) keeps records only in that browser.
- **OpenAI:** check-in and tutor messages are sent to OpenAI to produce replies. Nothing else is stored there by Zivora.
