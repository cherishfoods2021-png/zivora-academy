# Children's data: consent, retention and deletion

**Status: approved by the owner on 21 Dec 2026 and live** (migration 014). Checked on the live setup: the owner agreed to the notice on the live site, and export and delete were run on a made-up test family in the live database. This is a practical plan, not legal advice. Zivora accepts families in Pakistan only for now; before taking UK families, have it checked against the UK GDPR and the Children's Code.

## 1. What Zivora keeps
| Data | Where | Who can see it |
|---|---|---|
| Parent and teacher accounts (email, name, password hash) | Supabase, Mumbai (ap-south-1) | The person themselves; platform admin |
| Child profiles (name, birth date, learning notes, goals) | Supabase | The child's guardians and assigned teacher |
| Child sign-ins (username, password hash, no email) | Supabase | Guardians manage them; nobody can read the password |
| Assessments, check-ins, mastery, tutor sessions, pathways, lessons, reports, reflections | Supabase | Guardians and the assigned teacher. Children see only their own reflections and skills, never assessments or labels. The platform admin can read these too, except tutor sessions (the child's conversations with the tutor), which since migration 018 only the guardians and the assigned teacher read; the admin reports count tutor sessions (date, subject, number of messages) without showing any conversation |
| Observations of a child (from migration 015) | Supabase | Guardians and the assigned teacher; never the child |
| Announcements (from migration 020): title, message, who it's for, who posted it | Supabase | Platform admin; guardians and teachers read the ones meant for them until they end |
| Fees (from migration 022): what each family is charged, when it is due, when and how it was paid | Supabase | Owner and finance admins; the family's guardians read their own |
| Messages between a family and the child's teacher (from migration 024): who wrote, when, message or meeting request, the text | Supabase | The child's guardians and assigned teacher; never the child, other families, other teachers or the platform admin. Kept as written (no edits or deletes); deleted with the family |
| Teacher comments on reports (from migration 025) | Supabase | Guardians and the assigned teacher, like the report itself |
| Each parent's What's new choices and when they last looked (from migration 025) | Supabase | That parent only |
| Consent records (from migration 014): who agreed to which notice, when | Supabase | Guardians of the family; platform admin |
| Audit log of changes (from migration 012) | Supabase | Guardians, for their own children; platform admin, except entries about tutor sessions (migration 018) |
| Nightly encrypted backups | GitHub Actions artifacts, 30 days | Only someone with the backup passphrase can open them |
| Working copy on a signed-in parent's device | The browser's local storage | That device; cleared on sign-out |
| What a child says aloud (voice chat, `docs/VOICE.md`) | The recording is sent once to OpenAI to turn it into text; Zivora does not store recordings. Only the words are kept, like typed messages, marked spoken | OpenAI processes it under its API terms (not used to train models). Zivora's spoken replies are made by OpenAI from the reply text and played on the device, not stored |
| A Spoken English "say it like me" recording (`docs/SPOKEN_ENGLISH.md`) | Sent once to Microsoft Azure AI Speech to score the pronunciation; Zivora does not store the recording. The scores and the words heard are kept on the child's message in the tutor session | Microsoft processes it under its Azure terms. Parents and the teacher see the scores; the child sees only a friendly tip |
| What a child types to the tutor or in a check-in | Sent to OpenAI to produce the reply | OpenAI processes it. Zivora asks OpenAI not to store responses (`store: false`); OpenAI's own policy governs any short-term abuse monitoring. Not used to train models under OpenAI's API terms |
| Teaching assistant questions (from migration 038): the teacher's question, the AI's answer, the model and tokens used | Supabase. To answer, the server sends OpenAI the question and, when a learner is chosen, that learner's first name, age and learning records (skill levels and counts, approved check-in results, tutor session summaries, observations, support plans, journal notes, the approved pathway's unit titles and recent lessons); never the child's chat words, reflections or wellbeing notes | The teacher who asked; owner and academic admins. Not used to train models under OpenAI's API terms, and Zivora asks OpenAI not to store responses |
| The running app | Railway, Singapore | Holds no learner data of its own; logs may show request paths |

Zivora sends no learner data to advertisers or analytics services.

## 2. Consent (approved)
Before using Zivora, a guardian reads a short notice and agrees to it. New families tick a box on the family setup screen; an existing guardian sees the notice once, before the dashboard opens, and chooses "I agree" or "Sign out". The notice (`frontend/privacy-notice.js`, version `2026-12-26-pronunciation`; the first version `2026-12-21` did not mention voice, and `2026-12-21-voice` did not mention the Spoken English pronunciation check) says, in plain words:
- what is collected (the table above, in simple language);
- that a Spoken English practice recording goes to Microsoft Azure only to check pronunciation, that Zivora keeps the scores and never the recording, and that the child sees a tip, not a score;
- that an AI (currently OpenAI) reads what the child types or says to teach and assess them, that a child's recording is sent to OpenAI only to turn it into text and Zivora never keeps recordings, is asked not to store them, does not train on them, and that a teacher reviews AI results before they count;
- who can see the records (guardians and the assigned teacher), that children never see marks or results, and that siblings are never compared;
- how long records are kept and how to get a copy or have them deleted (sections 3 and 4);
- what happens if a child seems upset or unsafe (section 5);
- who to contact (section 6).

The `consents` table records which guardian agreed, for which family, to which wording version, and when (the database's clock). Rows are never edited; they go only when the family is deleted. Changing the notice's wording means a new version, and every guardian is asked again.

Children see one line the first time they open their learning space on a device: "Zivora's helper reads what you type or say so it can help you learn. Your grown-ups and your teacher can see your work."

## 3. Retention (approved)
| Data | Keep for |
|---|---|
| Learning records of an active family | As long as the family uses Zivora |
| After a family leaves | 12 months (so a returning family keeps its history), then deleted |
| Audit log | 3 years, then deleted, or sooner if the guardian asks for deletion |
| Backups | 30 days (rolling), so a deleted family is gone from backups within 30 days |
| A child's sign-in | Removed as soon as a guardian removes it; the records stay with the guardian |

When a family leaves, the platform owner sets `family_groups.left_at` (SQL editor: `update public.family_groups set left_at = now() where id = '<family id>';`). `scripts/family-data.sh retention` lists what is due for deletion (families that left over 12 months ago, audit entries over 3 years old); `--apply` deletes it. Run it monthly. The audit log stays append-only; only these owner-only database functions can remove entries from it.

## 4. Guardians' rights (approved)
Requests go to the contact in section 6 and are completed within 30 days.
- **Copy:** `scripts/family-data.sh export <family id>` writes everything Zivora holds about the family as one JSON file (family, guardians, children, every learner record, family messages and fees from migration 024, check-in requests from migration 026, mastery decisions from migration 027, support plans, their steps and journal notes from migration 028, the teaching resources shared with each child from migration 033, meetings with the teacher from migration 034, what the teaching assistant said about each child from migration 038, consents, dashboard records and audit entries). Send it securely and delete your copy.
- **Correction:** guardians ask the child's teacher, who corrects child details (parents cannot change them directly, migration 013). Assessment evidence is corrected by adding a new record, never by editing the old one (`docs/ASSESSMENT_GUIDELINES.md`).
- **Deletion:** `scripts/family-data.sh delete <family id>` (asks you to type the family's name) deletes the family, its children and every record, the children's sign-ins, the guardians' accounts (unless they belong to another family, teach elsewhere or are admins), consents and the family's audit entries. Take a backup first. Backups holding the family age out within 30 days.

The export, delete and retention functions (`zivora_export_family`, `zivora_delete_family`, `zivora_purge_expired`) can be run only by the database owner: not by parents, teachers, children or the server's API key (tested in `database/tests/consent_retention_rls_tests.sql`).

## 5. Safeguarding (approved)
- If a child seems upset or unsafe, or says something suggesting they or someone else could be hurt, the tutor or check-in stops. The AI stays calm and kind, tells the child to talk to a trusted grown-up right now and that they did the right thing by saying it. It does not ask about what happened, does not counsel, and does not promise to keep secrets.
- The AI writes a note for the teacher and parents quoting the child's own words and what it replied.
- A **wellbeing alert** appears the same day at the top of the teacher page and the parent dashboard (any flag in the last 14 days). The owner, as teacher, talks with the child that day; later the assigned teacher does, and tells the owner.
- The server also **emails** the learner's teacher and parents straight away (`server/mailer.js`). The email names the child and says which session stopped, and asks the adult to talk with them today; it never contains what the child typed or the AI's note, which stay inside Zivora for the people allowed to see them. Email is sent only once the Railway variables `EMAIL_PROVIDER`, `EMAIL_API_KEY` and `EMAIL_FROM` are set (see `docs/SETUP.md`); until then the alert is seen when the teacher next opens Zivora. A failed email never stops the child's session. There are no SMS alerts.

## 6. Contact
The owner (Razwan) is the contact for privacy and safeguarding questions until Zivora has staff, using a Zivora email address rather than a personal one. The notice shows the name and address set in the Railway variables `ZIVORA_CONTACT_NAME` and `ZIVORA_CONTACT_EMAIL`. For now the owner's own email address is used (decided 21 Dec 2026); change the variable to a Zivora address once the domain is set up. The address lives only in Railway, not in this repository.

## 7. Who can join
Families in Pakistan only for now. UK families only after a legal check (UK GDPR and the Children's Code). Joining stays invite-only.
