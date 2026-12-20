# Current status

Last checked: 21 December 2026. "Live" means it is merged to `main`, deployed on Railway, and its migration is applied to the live Supabase database.

## Platform
| Part | Status |
|---|---|
| Hosting | Live. One Node.js service on Railway (Singapore) serves the pages and the API, and deploys from `main`. |
| Database and sign-in | Live. Supabase project `zivora-academy-live` (Mumbai, ap-south-1, **free plan**), migrations 001 to 009 applied. |
| AI provider | Live. OpenAI, called only from the server and swappable through `server/ai-provider.js`. The model is set by `OPENAI_MODEL` on Railway. |
| Custom domain | Not set up. It is pending at Domain.pk, so the Railway address is used. |
| Backups | **New in this change, not yet switched on.** A nightly encrypted backup and restore drill (`.github/workflows/nightly-backup.yml`) starts once its two GitHub secrets are added. The free plan has no Supabase backups of its own. See `docs/BACKUP_AND_RESTORE.md`. |
| Automatic tests on PRs | Not set up. Tests are run by hand before each PR. |
| Audit log of record changes | Not built. Records keep `assessed_by` and `updated_at`, but earlier values are not kept. |

## Features
| Feature | Status | Where |
|---|---|---|
| Parent sign-in, invite-only family setup, cloud saving across devices | Live (V24) | `frontend/cloud.js`, migration 003 |
| Family separation by Row Level Security | Live and tested | migrations 001 to 009, `database/tests/` |
| Assessments, mastery and reflections in their own tables | Live (V25) | migration 004, `frontend/records-core.js` |
| Learner logins and the children's learner space | Live (V26) | migration 005, `/learner.html` |
| AI check-ins (Mathematics, English reading, Logical reasoning) with teacher approval | Live (V27) | migration 006, `server/assessments.js`, `/teacher.html` |
| Check-ins that resume from earlier results and follow the assessment guidelines | Live | `server/assessment-core.js` |
| Learner tutor with memory across sessions (seven subjects) | Live (V28) | migration 008, `server/tutor-sessions.js` |
| Mastery labels from evidence, with spaced recall | Live (V29) | migration 009, `server/mastery.js` |
| Learning pathways, lesson plans and weekly reports drafted by the AI | In progress (PR 9, not merged) | |
| More check-in subjects, Blueprint v1.1 | Planned | |
| Voice, Urdu, Khan Academy and other external platforms | Planned for later. Nothing syncs with them today. | |
| Business side (enrolment, fees, website) in Odoo, linked to Zivora | Later phase | |
| Other dashboard modules (Growth Centre and others) | Still stored as the dashboard's own record groups in `family_app_state`, one row per group. If two devices save the same group at once, the later save wins. | |

## Not yet proven
- How well the real OpenAI model performs in check-ins and the tutor. The tests use a stand-in AI.
- A restore of the live data. The drill script has been tested on a local copy and runs on live data once the backup secrets are set.

## Where learner data lives
- **Supabase (live):** every table in `public`, plus sign-in accounts in `auth.users`. This is the main record.
- **Browsers:** the dashboard keeps a working copy in `localStorage` on devices where a parent is signed in, and clears it on sign-out. A copy opened straight from disk (not from the server) keeps records only in that browser.
- **OpenAI:** check-in and tutor messages are sent to OpenAI to produce replies. Nothing else is stored there by Zivora.
