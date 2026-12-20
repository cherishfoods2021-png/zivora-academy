# Children's data: consent, retention and deletion

**Status: DRAFT for the owner's decisions.** Nothing here counts as done until the owner has approved it, the deletion and export steps have been tested on the live setup, and `docs/CURRENT_STATUS.md` says so. This is a practical plan, not legal advice. Before Zivora takes families other than the owner's, have it checked against the law where those families live (for example Pakistan's data protection rules, or the UK GDPR and Children's Code for UK families).

## 1. What Zivora keeps
| Data | Where | Who can see it |
|---|---|---|
| Parent and teacher accounts (email, name, password hash) | Supabase, Mumbai (ap-south-1) | The person themselves; platform admin |
| Child profiles (name, birth date, learning notes, goals) | Supabase | The child's guardians and assigned teacher |
| Child sign-ins (username, password hash, no email) | Supabase | Guardians manage them; nobody can read the password |
| Assessments, check-ins, mastery, tutor sessions, pathways, lessons, reports, reflections | Supabase | Guardians and the assigned teacher. Children see only their own reflections and skills, never assessments or labels |
| Audit log of changes (from migration 011) | Supabase | Guardians, for their own children; platform admin |
| Nightly encrypted backups | GitHub Actions artifacts, 30 days | Only someone with the backup passphrase can open them |
| Working copy on a signed-in parent's device | The browser's local storage | That device; cleared on sign-out |
| What a child types to the tutor or in a check-in | Sent to OpenAI to produce the reply | OpenAI processes it. Zivora asks OpenAI not to store responses (`store: false`); OpenAI's own policy governs any short-term abuse monitoring. Not used to train models under OpenAI's API terms |
| The running app | Railway, Singapore | Holds no learner data of its own; logs may show request paths |

Zivora sends no learner data to advertisers or analytics services.

## 2. Consent (proposed)
Before a family's first sign-in, the guardian agrees to a short notice that says, in plain words:
- what is collected (the table above, in simple language);
- that an AI (currently OpenAI) reads the child's answers to teach and assess them, and that a teacher reviews AI results;
- who can see the records, and that siblings are never compared;
- how long records are kept and how to get a copy or have them deleted (sections 3 and 4);
- who to contact.

The date and wording version the guardian agreed to are stored with the family, so a later change of wording asks again. Children get a one-line, age-appropriate explanation the first time they sign in ("Zivora's helper reads what you type so it can help you learn. Your grown-ups can see your work.").

**To build once approved:** a consent screen in family setup, plus a `consents` table (family, guardian, wording version, date), with RLS and tests.

## 3. Retention (proposed)
| Data | Keep for |
|---|---|
| Learning records of an active family | As long as the family uses Zivora |
| After a family leaves | 12 months (so a returning family keeps its history), then deleted |
| Audit log | 3 years, then deleted, or sooner if the guardian asks for deletion |
| Backups | 30 days (rolling), so a deleted family is gone from backups within 30 days |
| A child's sign-in | Removed as soon as a guardian removes it; the records stay with the guardian |

## 4. Guardians' rights (proposed)
- **Copy:** a guardian can ask for an export of all their children's records (JSON), and receives it within 30 days.
- **Correction:** guardians can already correct profile details. Assessment evidence is corrected by adding a new record, never by editing the old one (`docs/ASSESSMENT_GUIDELINES.md`).
- **Deletion:** a guardian can ask for the whole family to be deleted. This deletes the family, its children and every record (database cascade), the sign-in accounts, and the family's audit entries. Backups age out within 30 days.

**To build once approved:** admin-run export and delete scripts, tested on a local copy and then on a test family in the live database.

## 5. Safeguarding
- The tutor and check-ins already stop and show a wellbeing note to the parent when a child seems upset.
- **Decision needed:** who is told when a child says something that suggests risk of harm, how fast, and what the AI says to the child at that moment. Until this is decided, the tutor tells the child to talk to their parent, and the parent sees the note.

## 6. Decisions needed from the owner
1. Approve or change the consent wording in section 2.
2. Approve or change the retention periods in section 3.
3. Name the contact for privacy and safeguarding questions.
4. Decide the safeguarding escalation in section 5.
5. Which countries' families Zivora will accept first, so the right law is checked.
