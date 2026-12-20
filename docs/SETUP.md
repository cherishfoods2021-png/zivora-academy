# Going live

You need: a Supabase account, a Railway account, and (optional) an OpenAI API key. Never paste passwords or secret keys into a chat.

## 1. Supabase (database and sign-in)
1. Create a **new** Supabase project for Zivora only. Keep it separate from business systems.
2. Open **SQL Editor** and run, in order: `database/migrations/001_initial_schema.sql`, `002_security_fixes.sql`, `003_family_onboarding_and_app_state.sql`, `004_structured_learning_records.sql`, `005_learner_logins.sql`, `006_ai_assessments.sql`.
3. **Authentication > Sign In / Providers:** turn off "Allow new users to sign up". You add parents yourself.
4. **Authentication > Users > Add user:** add your own email with a strong password, and tick "Auto confirm".
5. Back in **SQL Editor**, invite that email:
   `insert into public.zivora_invites(email, family_name) values ('you@example.com', 'Your family name');`
6. **Project Settings > API:** copy the Project URL, the `anon` public key and the `service_role` secret key. The `service_role` key goes **only** into Railway's Variables (step 2); never into the browser, a file in the repo, or a chat.

## 2. Railway (the app)
1. New project, then **Deploy from GitHub repo**, and pick `zivora-academy`. Railway runs `npm start`.
2. **Variables:** `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (the server uses it only to create, re-password and remove the children's logins that a parent asks for; without it everything else works and **Learner logins** says it is not set up), and `OPENAI_API_KEY` with optionally `OPENAI_MODEL` (check that the model name exists in your OpenAI account). AI check-ins need both `SUPABASE_SERVICE_ROLE_KEY` and `OPENAI_API_KEY`. Optional: `OPENAI_ASSESSMENT_MODEL` (a different model for check-ins), `ZIVORA_TIME_ZONE` (default `Asia/Karachi`, used for the one-check-in-per-subject-per-day limit) and `ZIVORA_AI_AUTO_APPROVE=true` (AI results count at once, without a parent approving them).
3. **Settings > Networking:** generate a domain, then open `https://<domain>/health`. It should show `"cloud": true` and `"learnerLogins": true`.
4. In Supabase **Authentication > URL Configuration**, set the Site URL to that address.
5. Later, point `learn.zivoraacademy.com` at Railway as a custom domain.

## 3. First sign-in
Open the site on the computer that already holds the children's records, sign in, confirm the learners, and choose **Upload to my family account**. Then sign in on the other devices.

## 4. Children's logins
In the dashboard, click **Learner logins** (bottom right), then **Create login** for each child. A username and an easy password are suggested; change them if you like and write them down for the child. Children sign in at `https://<domain>/learner.html`. Use **New password** if they forget it, and **Remove login** to stop them signing in (their records stay). On a shared computer, sign out of the parent dashboard before a child signs in.

Before going live, also download a backup from **Reports & Backup** in the old version as an extra copy.

## 5. AI check-ins (assessments)
Every assessment is run by the AI. A child signs in at `/learner.html`, opens **Check-in with Zivora** and picks Mathematics, English (reading) or Logical reasoning. The AI asks one question at a time, adapts the level (A to H, by age band) and marks each answer, but never tells the child whether it was right. Results go to **Assessments > AI check-ins** in the parent dashboard: change any mark, then approve (it becomes an assessment record) or discard. Add each child's birth date there so check-ins start at the right level.
