# Going live

You need: a Supabase account, a Railway account, and (optional) an OpenAI API key. Never paste passwords or secret keys into a chat.

## 1. Supabase (database and sign-in)
1. Create a **new** Supabase project for Zivora only. Keep it separate from business systems.
2. Open **SQL Editor** and run, in order: `database/migrations/001_initial_schema.sql`, `002_security_fixes.sql`, `003_family_onboarding_and_app_state.sql`, `004_structured_learning_records.sql`, `005_learner_logins.sql`, `006_ai_assessments.sql`, `007_ai_usage.sql`, `008_tutor_sessions.sql`, `009_skill_progress.sql`, `010_plans_and_reports.sql`, `011_optional_subjects.sql`, `012_audit_log.sql`, `013_child_details_teacher_only.sql`, `014_consent_and_retention.sql`, `015_observations.sql`, `016_levels_i_j.sql`, `017_people_management.sql`, `018_admin_privacy.sql`, `019_classes_and_timetable.sql`, `020_announcements.sql`, `021_admin_levels.sql`, `022_fees.sql`.
3. **Authentication > Sign In / Providers:** turn off "Allow new users to sign up". You add parents yourself.
4. **Authentication > Users > Add user:** add your own email with a strong password, and tick "Auto confirm".
5. Back in **SQL Editor**, invite that email:
   `insert into public.zivora_invites(email, family_name) values ('you@example.com', 'Your family name');`
6. **Project Settings > API:** copy the Project URL, the `anon` public key and the `service_role` secret key. The `service_role` key goes **only** into Railway's Variables (step 2); never into the browser, a file in the repo, or a chat.

## 2. Railway (the app)
1. New project, then **Deploy from GitHub repo**, and pick `zivora-academy`. Railway runs `npm start`.
2. **Variables:** `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (the server uses it only to create, re-password and remove the children's logins that a parent asks for; without it everything else works and **Learner logins** says it is not set up), and `OPENAI_API_KEY` with optionally `OPENAI_MODEL` (check that the model name exists in your OpenAI account). AI check-ins need both `SUPABASE_SERVICE_ROLE_KEY` and `OPENAI_API_KEY`. Optional: `OPENAI_ASSESSMENT_MODEL` (a different model for check-ins), `ZIVORA_TIME_ZONE` (default `Asia/Karachi`, used for the one-check-in-per-subject-per-day limit) and `ZIVORA_AI_AUTO_APPROVE=true` (AI results count at once, without a parent approving them). Voice chat uses `OPENAI_API_KEY` too; optional `OPENAI_TRANSCRIBE_MODEL` (default `gpt-4o-mini-transcribe`), `OPENAI_TTS_MODEL` (default `gpt-4o-mini-tts`) and `OPENAI_TTS_VOICE` (default `coral`), see `docs/VOICE.md`. For the privacy notice: `ZIVORA_CONTACT_NAME` and `ZIVORA_CONTACT_EMAIL` (who families contact about their data; see `docs/DATA_PROTECTION.md`). For the admin dashboard's AI cost estimate (optional): `ZIVORA_AI_PRICE_INPUT` and `ZIVORA_AI_PRICE_OUTPUT`, the model's price in US dollars per million input and output tokens, copied from OpenAI's pricing page; without them the dashboard shows token counts only. For wellbeing alert emails: `EMAIL_PROVIDER` (`zeptomail`, Zoho's sending service, or `resend`), `EMAIL_API_KEY` (the provider's sending key, a secret), `EMAIL_FROM` (for example `Zivora <alerts@zivoraacademy.com>`, on a domain verified with the provider) and `ZIVORA_APP_URL` (the site address put in the email). Railway blocks ordinary SMTP mail on its cheaper plans, so Zivora uses the provider's HTTPS API. Without these the server logs once that email is not set up and alerts stay on the dashboard only.
3. **Settings > Networking:** generate a domain, then open `https://<domain>/health`. It should show `"cloud": true` and `"learnerLogins": true`.
4. In Supabase **Authentication > URL Configuration**, set the Site URL to that address.
5. Later, point `learn.zivoraacademy.com` at Railway as a custom domain.

## 3. First sign-in
Open the site on the computer that already holds the children's records, sign in, confirm the learners, and choose **Upload to my family account**. Then sign in on the other devices.

## 4. Children's logins
In the dashboard, click **Learner logins** (bottom right), then **Create login** for each child. A username and an easy password are suggested; change them if you like and write them down for the child. Children sign in at `https://<domain>/learner.html`. Use **New password** if they forget it, and **Remove login** to stop them signing in (their records stay). On a shared computer, sign out of the parent dashboard before a child signs in.

Before going live, also download a backup from **Reports & Backup** in the old version as an extra copy. Once live, switch on the nightly database backup: [BACKUP_AND_RESTORE.md](BACKUP_AND_RESTORE.md).

## 5. AI check-ins (assessments)
Every assessment is run by the AI. A child signs in at `/learner.html`, opens **Check-in with Zivora** and picks Mathematics, English (reading) or Logical reasoning. The AI asks one question at a time, adapts the level (A to H, by age band) and marks each answer. It never shows the child marks or results; after a wrong answer it may give a short explanation and then ask a similar question, which is marked "after an explanation" (at most 3 per check-in). Parents see results in **Assessments > AI check-ins**, and add each child's birth date there so check-ins start at the right level.

**The learner's teacher approves each result** (changes any mark, then approves it into an assessment record, or discards it). Parents can read results but not approve them. Until results have a teacher they wait as "Waiting for the teacher's review".

Teachers are assigned in Supabase's **SQL Editor** (there is no screen for this yet):

To make **yourself** the teacher of your own children (you then approve in your parent dashboard):
```sql
insert into public.teacher_assignments(teacher_profile_id, student_id)
select u.id, s.id from auth.users u
join public.family_members fm on fm.profile_id = u.id and fm.member_role = 'guardian'
join public.students s on s.family_id = fm.family_id
where u.email = 'YOUR-EMAIL' on conflict do nothing;
```

To add **a teacher**: in **Authentication > Users > Add user**, create their email and password (tick auto-confirm), then:
```sql
insert into public.profiles(id, display_name, role, organisation_id)
select u.id, 'TEACHER NAME', 'teacher', (select id from public.organisations limit 1)
from auth.users u where u.email = 'TEACHER-EMAIL';
insert into public.teacher_assignments(teacher_profile_id, student_id)
select u.id, s.id from auth.users u, public.students s
where u.email = 'TEACHER-EMAIL' and s.display_name in ('Mayeda', 'Hoorab', 'Anamta');
```
The teacher signs in at `/teacher.html` and sees only the learners assigned to them.

## 6. The academy admin login (separate from your parent login)
The admin login belongs to no family. Signing in with it on the dashboard opens the admin page (`/admin.html`): every family with its guardians and learners, the academy's accounts, adding a learner to a family and setting a learner's birth date. Your own parent login then works like any parent's (and stays your children's teacher), so it can't reach other families.

Do these in this order, so there is always one admin:
1. **Authentication > Users > Add user:** add the email for the admin login. Type a strong password yourself and tick "Auto confirm". Never paste it into a chat. Use an email that is not your parent login's.
2. **SQL Editor:** make that login the admin (put its email in place of the example):
   ```sql
   insert into public.profiles(id, display_name, role, admin_level, organisation_id)
   select u.id, 'Academy admin', 'admin', 'owner', (select organisation_id from public.profiles where role = 'admin' limit 1)
   from auth.users u where u.email = 'admin@example.com';
   ```
3. Sign in with the admin login and check the admin page shows your family.
4. **SQL Editor:** make your own login a parent again (its email in place of the example):
   ```sql
   update public.profiles set role = 'parent'
   where id = (select id from auth.users where email = 'parent@example.com') and role = 'admin';
   ```
Your parent login keeps its family, its children's records and the teacher review for your children. It sees the 10 parent tabs.

This first admin is an **owner**. Add further admins from **Admin logins** on the admin page, as owner, academic (everything but admin logins) or finance (fees only, no children's records).

After that, add families and teachers from the admin page (**Invite people**), not the SQL Editor. Each gets a one-time link that you send them yourself; it works once, within 24 hours, and they choose their own password. The link opens the Site URL set in Supabase (section 2, step 4), so keep that set to the site's address.
