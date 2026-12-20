# Zivora Academy V19 — Integrated Release Candidate

## Included
- `zivora_dashboard_v19.html`: integrated family dashboard.
- `backend/`: secure AI tutor backend starter, if present.

## V19 additions
- Academy Hub links the main learning modules in one place.
- Family-level counts summarize learner profiles, assessments, practice, mastery and tutor feedback.
- Full JSON export/import for local Zivora browser storage, with file-size and record-key validation.
- Release-readiness panel documents what is integrated and what still needs deployment or security work.

## Use
1. Open the dashboard in the same browser profile used for earlier versions to retain local records.
2. Visit Academy Hub for the system overview.
3. Export a backup before clearing browser data or moving to another device.
4. Restore a backup through Academy Hub if needed.

## Limitations
This remains a family-use release candidate, not a production multi-user platform. Browser local storage is device/browser-specific and is not cloud-synchronised. Parent and learner portal views are not authenticated or access-isolated. The AI Tutor requires a separately deployed backend and configured API key for live responses. Do not enrol other families or store sensitive records until identity, authorization, encrypted cloud storage, backups, consent, retention, monitoring and child-safety controls are implemented and independently tested.
