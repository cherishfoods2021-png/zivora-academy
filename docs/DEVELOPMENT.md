# Development

```sh
npm install
npm test                      # unit tests
```

## Local Supabase
Needs Docker. If public.ecr.aws is blocked, use Docker Hub images:
```sh
SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io npx supabase start -x studio,imgproxy,mailpit,edge-runtime,logflare,vector,realtime,storage-api,supavisor,postgres-meta
for f in database/migrations/*.sql; do psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -f $f; done
PORT=3999 SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_ANON_KEY=<anon key printed by supabase start> npm start
```

## Database rule tests (plain PostgreSQL)
```sh
database/tests/run_tests.sh -h <host> -p <port> -U postgres
```
Builds throwaway databases and prints PASS/FAIL for 001 alone and 001 + 002.

## Browser test
With the local Supabase on a fresh database and the server on port 3999:
```sh
cd tests/e2e && npm install
ANON=<anon key> SERVICE=<service_role key> node cloud-accounts.e2e.mjs
```
It creates test users, so use a local database only. It checks sign-in, family setup, uploading earlier records, sync across two devices, separation between families, blocking an uninvited account, tutor access and sign-out (15 checks).
