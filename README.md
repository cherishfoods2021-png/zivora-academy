# Zivora Academy

A personalised learning platform: a parent dashboard, learner spaces, assessments, mastery tracking, a Growth Centre and an AI tutor. It is used first by one family and built to serve many.

## What's here

| Folder | What it is |
|---|---|
| `frontend/` | The dashboard (V22, built in ChatGPT) plus `cloud.js` for sign-in, family setup, cloud saving and learner logins, and `learner.html` / `learner.js`, the children's own learning space |
| `server/` | One Node.js service. It serves the dashboard, checks sign-ins and runs the AI tutor |
| `database/migrations/` | Supabase database: `001` schema (V23), `002` security fixes, `003` invites, family setup and cloud records, `004` tables for assessments, mastery and reflections, `005` learner logins, `006` AI check-ins |
| `database/tests/` | Row Level Security tests (17 checks for the V24 fixes, 79 with every migration) |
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
- **Learner logins** (V26): in the dashboard a parent opens **Learner logins** and makes a username and password for each child. The child signs in at `/learner.html` and sees only their own reflections and skills, and can add reflections, which appear in the parent dashboard. Children have no email address; their sign-in account is created by the server, and only a parent can change its password or remove it. Removing a login keeps the child's records.
- **Assessments are hidden from children.** A learner's sign-in cannot read any assessment record, their own included (005 removes the read rule 002 gave them). Assessments are for parents and teachers; children only take AI check-ins and never see their results.
- **AI check-ins** (V27): every assessment is run by the AI. The child takes a check-in in their learner space; the server (`server/assessments.js`, rules in `server/assessment-core.js`, AI provider in `server/ai-provider.js`) asks the AI for each question and mark, moves the level up after 3 right in a row and down after 2 misses in a row, and ends when the level is found or after 12 questions. Limits: one check-in per subject per day, at most 32 AI calls and 30 minutes each. Each check-in records its AI token use in `ai_assessments.usage` (007). Children cannot read any assessment record (005) or check-in (006); only the server writes check-ins. The learner's assigned teacher reviews them (at `/teacher.html`, or in the parent dashboard when a parent is assigned as their own child's teacher), can change marks, and approves: the result is then saved as an assessment record and feeds the dashboard's plans. Parents can read results but not approve them. The old manual assessment form and the browser-only Assessment Room are hidden.
- **Earlier results feed check-ins** (V28): when a check-in starts, the AI gets the learner's latest 3 assessment records in that subject (for example a baseline done before Zivora went live), so it skips what is already secure and rechecks what was only managed with help. If the newest record has `extra.resume_plan`, the check-in starts from that plan, until one check-in in that subject has used it.
- **Assessment guidelines** (V29): check-ins follow `zivora/baselines/Zivora_Future_Assessment_Guidelines.docx` (project files): each answer records its objective, result (correct / partly / incorrect / not attempted) and support level (independent / prompt / hint / explanation / not yet able), shown in the review table; questions start easier and include one "explain your thinking"; after a wrong answer the AI may explain briefly and ask a similar recheck question (at most 3 per check-in), and a right recheck counts as "after an explanation", never independent; the report says how strong the evidence is and gives a continuation point, which becomes the approved record's `extra.resume_plan` so the next check-in carries on from there.
- A learner cannot edit or delete a reflection after saving it (a parent can, in the dashboard).
- Some dashboard labels still say "saved in this browser" or "Local demo".
