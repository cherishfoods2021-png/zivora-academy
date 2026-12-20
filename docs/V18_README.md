# Zivora Academy V18 — Student & Parent Portal Preview

## Files
- `zivora_dashboard_v18.html`: integrated dashboard with parent overview and learner portal preview.
- `backend/`: Node.js backend starter carried forward from V16 for the secure AI tutor connector.

## V18 additions
- Parent dashboard aggregates saved assessment, practice and mastery-map records by learner.
- Parent attention panel highlights review dates and evidence gaps.
- Student portal preview offers a learner greeting, a daily rotating mission, mastery summary and reflection journal.
- Reflection entries are stored locally and appear in the parent overview.

## Important limitations
This is still a local family-use prototype. The parent/learner views are not authenticated roles, and switching views does not provide privacy separation. Data is stored in the browser's local storage and does not sync between devices. Do not use it for other families or sensitive student records until authentication, authorization, secure cloud storage, backups and consent controls are implemented.
