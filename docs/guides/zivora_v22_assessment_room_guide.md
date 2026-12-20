# Zivora Academy V22 — Student Assessment Room

## What changed
- Added a Student Assessment Room inside the Assessment Centre.
- Learners can select their name and a learning area, then complete a short three-question check.
- Questions are age-adjusted for Mayeda (12), Hoorab (9), and Anamta (7).
- Learners can save and pause, resume later, move back to a previous question, and view completed checks.
- Completed checks are added to the existing assessment history so the learning engine and parent reports can use the evidence.

## Important limitations
- This remains a browser prototype. Data is stored in localStorage on the current browser/device.
- The learner selector is not authentication. It does not provide secure individual accounts or prevent one learner from viewing another learner's records.
- Results are only an initial signal. The three-question checks are not a full baseline assessment and should be followed by discussion, explanation and additional questions.
- No cloud database, cross-device sync, deployed website or live AI service is included in this version.

## Suggested use
1. Open the dashboard on the shared learning computer or tablet.
2. Choose the learner and subject.
3. Let the child complete the short check independently.
4. They can pause and resume later in the same browser.
5. Parent reviews completed checks and adds observations in the existing assessment form.

## Next production steps
1. Choose hosting and domain.
2. Deploy a backend with secure authentication and role-based access (parent and learner).
3. Add a cloud database and migrate the current local data model.
4. Connect the AI Tutor through a server-side API; never place an API key in the browser.
5. Test on the actual Chromebooks, tablet and mobile devices before inviting external learners.
