# Current status

Last checked: 21 December 2026. "Live" means it is merged to `main`, deployed on Railway, and its migration is applied to the live Supabase database.

## Platform
| Part | Status |
|---|---|
| Hosting | Live. One Node.js service on Railway (Singapore) serves the pages and the API, and deploys from `main`. |
| Database and sign-in | Live. Supabase project `zivora-academy-live` (Mumbai, ap-south-1, **free plan**), migrations 001 to 010 applied. |
| AI provider | Live. OpenAI, called only from the server and swappable through `server/ai-provider.js`. The model is set by `OPENAI_MODEL` on Railway. |
| Custom domain | Not set up. It is pending at Domain.pk, so the Railway address is used. |

## Features
| Feature | Status | Where |
|---|---|---|
| Parent sign-in, invite-only family setup, cloud saving across devices | Live (V24) | `frontend/cloud.js`, migration 003 |
| Family separation by Row Level Security | Live and tested | migrations 001 to 010, `database/tests/` |
| Assessments, mastery and reflections in their own tables | Live (V25) | migration 004, `frontend/records-core.js` |
| Learner logins and the children's learner space | Live (V26) | migration 005, `/learner.html` |
| AI check-ins (Mathematics, English reading, Logical reasoning) with teacher approval | Live (V27) | migration 006, `server/assessments.js`, `/teacher.html` |
| Check-ins that resume from earlier results and follow the assessment guidelines | Live | `server/assessment-core.js` |
| Learner tutor with memory across sessions (seven subjects) | Live (V28) | migration 008, `server/tutor-sessions.js` |
| Mastery labels from evidence, with spaced recall | Live (V29) | migration 009, `server/mastery.js` |
| AI-drafted learning pathways, lesson plans and weekly reports, approved by a parent or teacher | Live (V30) | migration 010, `server/plans.js` |
| Check-ins in all seven blueprint areas; Blueprint v1.1 | Live (V31) | `server/assessment-core.js`, `docs/AI_AGENT_BLUEPRINT.md` |
| Mastery Framework (nine subjects, incl. Urdu and Islamic studies) | v1.0 agreed with the owner. Connected to check-ins, the tutor, mastery labels (strands and working stages in the parent and teacher skills view), pathways and weekly reports in PR 12; not live until PR 12 is merged and deployed, and not yet tried with the real model. Urdu and Islamic studies (opt-in per child) are added to check-ins, the tutor and pathways in a later PR with migration 011; observation records are not built. | `docs/MASTERY_FRAMEWORK.md`, `server/mastery-framework.js` |
| Voice, Urdu, Khan Academy and other external platforms | Planned for later. Nothing syncs with them today. | |
| Business side (enrolment, fees, website) in Odoo, linked to Zivora | Later phase | |
| Other dashboard modules (Growth Centre and others) | Still stored as the dashboard's own record groups in `family_app_state`, one row per group. If two devices save the same group at once, the later save wins. | |

## Not done until tested and documented
Each of these stays **not done** until it has been tested against the real setup and documented. Code existing is not enough.

| Item | Where it stands |
|---|---|
| Backup and restore | **Not done.** The scripts and nightly workflow exist (`docs/BACKUP_AND_RESTORE.md`) and passed a drill on a local test database. They have not yet run against the live database, because the two GitHub secrets are not set. The Supabase free plan has no backups of its own. Done when a nightly run has backed up the live data and its restore drill has passed. |
| Audit log of record changes | **Not done.** Records keep `assessed_by` and `updated_at`, but earlier values are not kept. |
| Automatic tests on every PR | **Not done.** Tests are run by hand before each PR. |
| Child-data consent and retention | **Not done.** There is no written consent, retention period or deletion process yet (see the open questions in `docs/DECISIONS.md`). |

## Not yet proven
- How well the real OpenAI model performs in check-ins and the tutor. The tests use a stand-in AI.

## Where learner data lives
- **Supabase (live):** every table in `public`, plus sign-in accounts in `auth.users`. This is the main record.
- **Browsers:** the dashboard keeps a working copy in `localStorage` on devices where a parent is signed in, and clears it on sign-out. A copy opened straight from disk (not from the server) keeps records only in that browser.
- **OpenAI:** check-in and tutor messages are sent to OpenAI to produce replies. Nothing else is stored there by Zivora.
