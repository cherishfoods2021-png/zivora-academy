# Zivora Academy

A personalised learning platform: a parent dashboard, learner spaces, assessments, mastery tracking, a Growth Centre and an AI tutor. It is used first by one family and built to serve many.

## What's here

| Folder | What it is |
|---|---|
| `frontend/` | The dashboard (V22, built in ChatGPT) plus `cloud.js` for sign-in, family setup and cloud saving |
| `server/` | One Node.js service. It serves the dashboard, checks sign-ins and runs the AI tutor |
| `database/migrations/` | Supabase database: `001` schema (V23), `002` security fixes, `003` invites, family setup and cloud records |
| `database/tests/` | Row Level Security tests (17 checks) |
| `tests/e2e/` | Browser test of the whole flow against a local Supabase |
| `docs/` | Setup guide, development notes, guides and READMEs from earlier versions |

The git history has one commit per version from V1 to V23, so any earlier version can be looked at.

## How it works (V24)

- **Opened from disk** (double-clicking `frontend/index.html`): works as before, with records kept in that browser.
- **Opened from the server:** a parent signs in. On first sign-in they create their family and children. Records are saved to the family's cloud account every few seconds and appear on every device they sign in on. Signing out removes the records from that device.
- **Only invited email addresses** can create a family.
- **Each family's records are separated in the database** by Row Level Security. Other families, children's logins and strangers cannot read or change them. The tests check this.
- **The AI tutor only answers signed-in family accounts,** so nobody else can spend the OpenAI budget.

Go-live steps: [docs/SETUP.md](docs/SETUP.md). Running and testing locally: [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Known limits

- Records are stored per family as the dashboard's own record groups (one row per group). If two devices change the same group at the same moment, the later save wins. Modules move into the structured tables (`assessment_records`, `learning_sessions`, ...) one at a time, starting with assessments.
- There are no learner logins yet. That comes after assessments move into structured tables, because the current record groups mix all siblings together.
- Some dashboard labels still say "saved in this browser" or "Local demo".
