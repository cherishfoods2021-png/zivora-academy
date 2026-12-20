# Backup and restore

**Status: not done.** This is not counted as done until a nightly run has backed up the live data and passed its restore drill.

## Why this is needed
The live Supabase project is on the **free plan**, which has no automatic backups. If the database were damaged or deleted, nothing could be restored. (Supabase's Pro plan, about US$25 a month, adds 7 days of daily backups. The nightly backup below is still worth keeping alongside it, because it is tested.)

## What runs
`.github/workflows/nightly-backup.yml` runs every night at 02:30 Pakistan time, and whenever you start it by hand (GitHub > Actions > Nightly database backup > Run workflow). It:

1. Dumps the live database (roles, schema, and all data including sign-in accounts) with the Supabase CLI, as Supabase's own guide recommends.
2. Counts the rows in every table.
3. Encrypts everything into one file with AES-256 and your passphrase, and keeps it as a GitHub Actions artifact for 30 days.
4. Runs a **restore drill**: it loads the backup into a throwaway, empty Supabase on the GitHub runner and checks that every table has the same number of rows. The run fails, and GitHub emails you, if anything is missing.

The backup holds children's records, so it is never stored unencrypted.

## Switching it on (owner, about 5 minutes)
1. **Database password:** in Supabase open Project Settings > Database ([link](https://supabase.com/dashboard/project/smzhntegoxqvjunrriqu/database/settings)), click **Reset database password**, then **Generate a password**, and save it in your password manager. Nothing else in Zivora uses this password.
2. **Passphrase:** make a long passphrase (for example five random words) and save it in your password manager. **Without it no backup can be opened.**
3. **GitHub secrets:** open [New repository secret](https://github.com/cherishfoods2021-png/zivora-academy/settings/secrets/actions/new) and add `SUPABASE_DB_PASSWORD` (the password) and `BACKUP_PASSPHRASE`. The workflow builds the connection string itself, through Supabase's Session pooler, which GitHub's machines can reach. A full connection string in a `SUPABASE_DB_URL` secret is used instead if you add one.
4. **First run:** open [Nightly database backup](https://github.com/cherishfoods2021-png/zivora-academy/actions/workflows/nightly-backup.yml), click **Run workflow**, then the green **Run workflow** button. It should end green with "RESTORE DRILL PASSED".

Keep a copy off GitHub too: once a month, download the newest artifact from a green run and keep it on another drive.

## Restoring for real
Only do this with a plan the owner has approved. Restore into a **new** Supabase project, check it, then point Railway at it. Never restore over the live project.

1. Create a new Supabase project, then copy its Session pooler connection string.
2. Download the backup artifact and unzip it, so you have `zivora-backup-<time>.tar.gz.gpg`.
3. With the Supabase CLI, `psql` and `gpg` installed:
   ```sh
   BACKUP_PASSPHRASE='...' scripts/restore-drill.sh zivora-backup-<time>.tar.gz.gpg '<new project connection string>'
   ```
   It refuses a database that already has tables, then restores and compares every row count.
4. In the new project, turn off "Allow new users to sign up" and set the Site URL (as in `docs/SETUP.md`).
5. On Railway, change `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` to the new project's values. Everyone signs in again with their same passwords.

## Making a backup by hand
```sh
SUPABASE_DB_URL='...' BACKUP_PASSPHRASE='...' scripts/backup-db.sh backups/
```
Run it before any risky change to the live data, as `CLAUDE.md` requires.

## Tested
On a local Supabase: a family with two test learners, records and a sign-in account was backed up, the database was wiped, and the drill restored it with all 19 tables matching, including `auth.users`. The drill also refused a target that already had tables. It has not yet run against the live data; the first run in GitHub Actions does that.
