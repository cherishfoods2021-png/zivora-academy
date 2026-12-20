# Going live

You need: a Supabase account, a Railway account, and (optional) an OpenAI API key. Never paste passwords or secret keys into a chat.

## 1. Supabase (database and sign-in)
1. Create a **new** Supabase project for Zivora only. Keep it separate from business systems.
2. Open **SQL Editor** and run, in order: `database/migrations/001_initial_schema.sql`, `002_security_fixes.sql`, `003_family_onboarding_and_app_state.sql`, `004_structured_learning_records.sql`, `005_learner_logins.sql`.
3. **Authentication > Sign In / Providers:** turn off "Allow new users to sign up". You add parents yourself.
4. **Authentication > Users > Add user:** add your own email with a strong password, and tick "Auto confirm".
5. Back in **SQL Editor**, invite that email:
   `insert into public.zivora_invites(email, family_name) values ('you@example.com', 'Your family name');`
6. **Project Settings > API:** copy the Project URL, the `anon` public key and the `service_role` secret key. The `service_role` key goes **only** into Railway's Variables (step 2); never into the browser, a file in the repo, or a chat.

## 2. Railway (the app)
1. New project, then **Deploy from GitHub repo**, and pick `zivora-academy`. Railway runs `npm start`.
2. **Variables:** `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (the server uses it only to create, re-password and remove the children's logins that a parent asks for; without it everything else works and **Learner logins** says it is not set up), and optionally `OPENAI_API_KEY` and `OPENAI_MODEL` (check that the model name exists in your OpenAI account).
3. **Settings > Networking:** generate a domain, then open `https://<domain>/health`. It should show `"cloud": true` and `"learnerLogins": true`.
4. In Supabase **Authentication > URL Configuration**, set the Site URL to that address.
5. Later, point `learn.zivoraacademy.com` at Railway as a custom domain.

## 3. First sign-in
Open the site on the computer that already holds the children's records, sign in, confirm the learners, and choose **Upload to my family account**. Then sign in on the other devices.

## 4. Children's logins
In the dashboard, click **Learner logins** (bottom right), then **Create login** for each child. A username and an easy password are suggested; change them if you like and write them down for the child. Children sign in at `https://<domain>/learner.html`. Use **New password** if they forget it, and **Remove login** to stop them signing in (their records stay). On a shared computer, sign out of the parent dashboard before a child signs in.

Before going live, also download a backup from **Reports & Backup** in the old version as an extra copy.
