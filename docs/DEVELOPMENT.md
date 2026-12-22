# Development

```sh
npm install
npm test                      # unit tests
```

## Local Supabase
Needs Docker. If public.ecr.aws is blocked, use Docker Hub images:
```sh
SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io npx supabase start -x studio,imgproxy,mailpit,edge-runtime,logflare,vector,realtime,storage-api,supavisor,postgres-meta
for f in database/migrations/*.sql; do psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -f $f; done
PORT=3999 SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_ANON_KEY=<anon key> SUPABASE_SERVICE_ROLE_KEY=<service_role key> npm start   # both keys are printed by supabase start
```

## Database rule tests (plain PostgreSQL)
```sh
database/tests/run_tests.sh -h <host> -p <port> -U postgres
```
Builds throwaway databases and prints PASS/FAIL for 001 alone (shows the V23 holes), 001 + 002 (17 checks), and every migration together (113 checks, including the assessment, mastery and reflection tables from 004, the learner logins from 005 the AI check-ins from 006 the tutor sessions from 008 skill progress from 009 and pathways, lessons and reports from 010 and optional subjects from 011, the people management rules from 017, the admin privacy rules from 018, and classes and timetables from 019).

## Browser test
With the local Supabase on a fresh database and the server on port 3999:
```sh
cd tests/e2e && npm install
ANON=<anon key> SERVICE=<service_role key> node cloud-accounts.e2e.mjs   # CHROME=<path> if Chrome is not at /usr/bin/google-chrome
```
It creates test users, so use a local database only. It checks sign-in, family setup, uploading earlier records, sync across two devices, separation between families, blocking an uninvited account, tutor access and sign-out, plus assessments, mastery and reflections being saved, deleted and moved as rows in their own tables, and learner logins: a parent creating one, the child signing in to their own space, seeing only their records, adding a reflection the parent then sees, and the parent changing and removing the login, plus AI check-ins against a stand-in AI on port 3998 (start the server with `OPENAI_API_KEY=test OPENAI_BASE_URL=http://127.0.0.1:3998/v1`, and for the email checks `EMAIL_PROVIDER=resend EMAIL_API_KEY=test-email-key EMAIL_FROM="Zivora <alerts@example.com>" EMAIL_API_URL=http://127.0.0.1:3998/emails`, as `.github/workflows/tests.yml` does): a child taking an adaptive check-in without seeing marks, the daily limit, a wellbeing stop, and parents seeing results without approving them, a teacher changing a mark and approving on the teacher page, and a parent assigned as their own child's teacher approving on the dashboard plus the learner tutor: seven subjects, chatting and quick buttons, the session saved with each attempt and the help given, the next session starting from the recorded next step, breaks and wellbeing stops, and parents and the teacher seeing the sessions plus mastery: skills updated from approved check-ins and tutor attempts, recalculation rights and the parent's skills view plus pathways, lessons and reports: drafting from evidence, approval and versions, a lesson from the approved unit and what was taught, the tutor following the pathway, and a weekly report, plus the Mastery Framework: objective ids from the tutor and check-ins, ids from the wrong subject dropped, and strands in the parent's skills view, plus Urdu for everyone and Islamic studies only after the teacher ticks it for that child and that parents cannot change child details while the teacher can, plus the privacy notice: no family without agreeing, the agreement recorded, an existing parent asked before the dashboard, the children's one-line note shown once, and wellbeing alerts at the top of the parent dashboard and teacher page plus observation records: a parent who teaches the child records one from the dashboard, it counts toward the skill but not as mastery, and another family cannot add one, plus wellbeing emails to the parent and teacher without the child's words, plus the menu per role: parents see only the parent tabs and no backup restore, a parent who teaches gets the teacher link, and an admin sees every tab, plus learner cards: each family sees only its own learners, and none are written into the page, plus the academy admin login: in no family, it is linked from the main sign-in, opens the admin page, sees every family and the accounts, adds a learner and sets a birth date, has no delete button, and a parent who opens the admin page sees only a notice, plus people management: sign-up links for a new family and a teacher who each choose their own password, no new link once someone has signed in, linking and unlinking a teacher, and archiving and restoring a learner, none of which a parent can do, plus the admin dashboard: totals, check-ins waiting, wellbeing stops without the child's words, AI use, no guessed cost, and no dashboard for a parent, plus privacy and records: agreements, the change record without values or tutor sessions, and no tutor conversations for the admin while parents still read them, plus classes and timetables: a class with learners from two families, a weekly session, a refused clash, a holiday, each family seeing only its own child, no class-making for parents, and the teacher's My timetable, plus the curriculum view: nine subjects, the tutor's instructions, nothing editable and nothing for a parent, plus reports: counts by subject, no learner named, a reversed date range refused, and nothing for a parent, plus announcements: each audience reads only its own, parents can't post, the dashboard and teacher page show them, and the admin removes one (226 checks).

## Automatic tests
`.github/workflows/tests.yml` runs on every pull request and on `main`: unit tests, the database security tests (`database/tests/ci_check.sh`, which fails on any FAIL or ERROR once the security fixes are in), and the browser test against a throwaway local Supabase with the stand-in AI. It uses no secrets and never touches the live database. A PR should not be merged while it is red.
