# Zivora Academy V23 — Cloud Foundation

## Purpose
This is the first infrastructure foundation for turning the V22 local prototype into a multi-family cloud application. It is deliberately a foundation, not a finished production deployment.

## Included
- V22 dashboard retained as a prototype starting point.
- Initial Supabase PostgreSQL schema for organisations, profiles, families, students, teacher assignments, assessment records, learning sessions and learning pathways.
- Row Level Security (RLS) policies intended to isolate family records and limit teacher access to assigned students.
- Railway-ready Express API starter that verifies Supabase Auth access tokens and uses the user's token for database queries so RLS applies.
- Environment variable example; no secrets or API keys included.

## Important security and product status
- Do not publish the V22 prototype publicly: it contains family-specific demo/assessment UI and stores data in browser localStorage.
- The V22 frontend is not yet connected to this API or Supabase. The next development step is to replace localStorage reads/writes with authenticated API calls and add a proper login/onboarding flow.
- The SQL is a starting schema and requires security review and tests before production. In particular, profile provisioning, organisation/family creation, admin bootstrap, student invitations, password recovery, consent, audit logging, deletion/export workflows and teacher assignment management must be implemented server-side.
- Do not expose a Supabase service-role key in the browser or commit secrets to source control.
- Use a NEW Supabase project for Zivora, separate from Cherish Foods and Subghar systems.
- The schema is designed for multiple families and future academy/teacher roles, but it has not yet undergone an independent penetration test or full RLS test suite.

## Deployment outline
1. Create a dedicated Supabase project for Zivora.
2. Apply `database/001_initial_schema.sql` in the Supabase SQL Editor.
3. Create a Railway project named `Zivora Academy` and deploy the `backend` folder from a repository.
4. Add `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `ALLOWED_ORIGINS` and `PORT` as Railway variables.
5. Deploy and test `/health`.
6. Configure Supabase Auth redirect URLs for the eventual Zivora frontend domain.
7. Only after the frontend is integrated and RLS tests pass, connect the domain and invite the family pilot.

## First role model
- Parent: can access only their family and children's records.
- Student: can access their own learning space (further student-specific policies must be added before enabling student logins).
- Teacher: can access only students assigned to them.
- Admin: controlled academy-wide access.

## Next build milestone
Implement frontend authentication, profile/family onboarding, and authenticated cloud data services; then migrate the existing assessment and learning modules from localStorage to the API.
