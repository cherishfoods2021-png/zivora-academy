# Zivora Academy: rules for working in this repository

Zivora is an AI-supported learning platform for children. It is live: real
children's records are in the production database. Read this file before
any change.

## Sources of truth
The copies **in this repository** are the source of truth, not copies in chats, uploads or other tools.
1. The project owner's decisions, recorded in `docs/DECISIONS.md`. A newer decision wins over an older document.
2. `docs/AI_AGENT_BLUEPRINT.md` (v1.1): the specification for the AI agent (tutor, assessor, planner, reports). All AI, dashboard and server work follows it, so the AI stays tied to the educational programme instead of acting as a standalone chatbot.
3. `docs/ASSESSMENT_GUIDELINES.md`: how assessment evidence is captured and recorded. `docs/MASTERY_FRAMEWORK.md` and `docs/CURRICULUM_FRAMEWORK.md` (Cambridge spine, prerequisites, resources) say what is learned and in what order.
4. `docs/CURRENT_STATUS.md` for what is actually built and live.

Any new specification agreed with the owner (for example a mastery framework or curriculum) is added to `docs/` through a PR before code relies on it. A spec that exists only in a chat or an uploaded file is not yet a source of truth.

If two of these conflict, say so and ask. Do not quietly pick one.

## Learner data
- Never delete, overwrite, migrate or transform learner records without a reviewed plan and a fresh backup (`docs/BACKUP_AND_RESTORE.md`).
- Never invent marks, dates, answers, completed topics or mastery. Provisional records stay provisional until they are independently rechecked.
- Append assessment history. Do not overwrite earlier evidence.
- Record the support level for every answer (independent, prompt, hint, explanation or worked example, not yet able). A right answer after help is supported, never independent.
- Do not compare or rank siblings.
- Parents cannot change child details, add or delete children; only the learner's teacher or an admin can (migration 013).
- Children never see assessment records, check-in results or mastery labels. The one exception (owner's decision, 25 Dec 2026) is their own stage per subject, a progress bar and the stage's goals marked done or still growing, never the labels themselves (`server/levels-core.js` `childView`). Assessments are run by the AI and approved by the learner's assigned teacher, not by parents.
- Use only made-up test data in tests, fixtures, docs and examples. Never use real children's records.

## Security
- Every table has Row Level Security. Authorise on the server and in the database, never only by hiding things in the page.
- Families are strictly separated. New tables need RLS policies plus tests in `database/tests/` that prove another family, a learner login and an anonymous user cannot read or change them.
- Keep secrets (service_role key, OpenAI key, database password, backup passphrase) in Railway variables or GitHub secrets. Never put them in the repo, the browser or a chat.
- AI providers are reached only from the server through `server/ai-provider.js`, so the model can be swapped.

## Making changes
- Make small, reviewable PRs. Schema changes go in a new numbered file in `database/migrations/`. Never edit a migration that is already applied to the live database.
- Run the tests that cover the change and report the exact results: `npm test`, `database/tests/run_tests.sh`, and the browser test in `tests/e2e/` (see `docs/DEVELOPMENT.md`).
- Do not claim a feature works until code and tests show it. Untested parts are called untested. In particular, backup and restore, the audit log, automatic PR tests, and child-data consent and retention count as done only once each is tested against the real setup and documented. Until then `docs/CURRENT_STATUS.md` lists them as not done.
- Before any destructive or broad change (dropping columns, bulk updates, changes to production), explain the impact and get the owner's approval.
- After a change, update `docs/CURRENT_STATUS.md` and `CHANGELOG.md`, and add any owner decision to `docs/DECISIONS.md`.

## Values
- The tutor is friendly, encouraging and playful at every age. Challenge and depth change with age, warmth does not.
- Islamic values and teaching are available within an inclusive framework that does not exclude learners of other faiths or none.
- Parents and teachers can always see what the AI did and step in.
