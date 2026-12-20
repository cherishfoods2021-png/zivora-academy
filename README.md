# Zivora Academy

A personalised learning platform: a parent dashboard, learner spaces, assessments, mastery tracking, a Growth Centre and an AI tutor. It is used first by one family and built to serve many.

## What's here

| Folder | What it is |
|---|---|
| `frontend/` | The dashboard (V22, built in ChatGPT) plus `cloud.js` for sign-in, family setup, cloud saving and learner logins, and `learner.html` / `learner.js`, the children's own learning space |
| `server/` | One Node.js service. It serves the dashboard, checks sign-ins and runs the AI tutor |
| `database/migrations/` | Supabase database: `001` schema (V23), `002` security fixes, `003` invites, family setup and cloud records, `004` tables for assessments, mastery and reflections, `005` learner logins |
| `database/tests/` | Row Level Security tests (17 checks for the V24 fixes, 64 with every migration) |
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

- **Assessments, mastery observations and learner reflections** (V25) are saved one row per record in `assessment_records`, `mastery_records` and `learner_reflections`, each linked to one learner. Parents manage their children's records; an assigned teacher can read and add; a learner signed in as themselves can read their own and add their own reflections. Two devices adding records at the same time no longer overwrite each other.
- The dashboard links a record to a learner by name. A record whose learner name is not in the family account stays in the family's shared records (not lost) until the names match.
- Every other module is still stored as the dashboard's own record groups (one row per group). If two devices change the same group at the same moment, the later save wins. These move into tables one at a time.
- **Learner logins** (V26): in the dashboard a parent opens **Learner logins** and makes a username and password for each child. The child signs in at `/learner.html` and sees only their own reflections, skills and check-ins, and can add reflections, which appear in the parent dashboard. Children have no email address; their sign-in account is created by the server, and only a parent can change its password or remove it. Removing a login keeps the child's records.
- The learner space shows check-ins by subject and date only. Scores and parents' notes are not shown on the page, but a learner's sign-in can still read their own assessment rows (including notes) through the database, as V24/V25 allowed. If notes should be private from the child, that needs a database change.
- A learner cannot edit or delete a reflection after saving it (a parent can, in the dashboard).
- Some dashboard labels still say "saved in this browser" or "Local demo".
