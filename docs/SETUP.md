# Going live

You need: a Supabase account, a Railway account, and (optional) an OpenAI API key. Never paste passwords or secret keys into a chat.

## 1. Supabase (database and sign-in)
1. Create a **new** Supabase project for Zivora only. Keep it separate from business systems.
2. Open **SQL Editor** and run, in order: `database/migrations/001_initial_schema.sql`, `002_security_fixes.sql`, `003_family_onboarding_and_app_state.sql`, `004_structured_learning_records.sql`.
3. **Authentication > Sign In / Providers:** turn off "Allow new users to sign up". You add parents yourself.
4. **Authentication > Users > Add user:** add your own email with a strong password, and tick "Auto confirm".
5. Back in **SQL Editor**, invite that email:
   `insert into public.zivora_invites(email, family_name) values ('you@example.com', 'Your family name');`
6. **Project Settings > API:** copy the Project URL and the `anon` public key. Do **not** use the `service_role` key anywhere.

## 2. Railway (the app)
1. New project, then **Deploy from GitHub repo**, and pick `zivora-academy`. Railway runs `npm start`.
2. **Variables:** `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and optionally `OPENAI_API_KEY` and `OPENAI_MODEL` (check that the model name exists in your OpenAI account).
3. **Settings > Networking:** generate a domain, then open `https://<domain>/health`. It should show `"cloud": true`.
4. In Supabase **Authentication > URL Configuration**, set the Site URL to that address.
5. Later, point `learn.zivoraacademy.com` at Railway as a custom domain.

## 3. First sign-in
Open the site on the computer that already holds the children's records, sign in, confirm the learners, and choose **Upload to my family account**. Then sign in on the other devices.

Before going live, also download a backup from **Reports & Backup** in the old version as an extra copy.
