# Testing

## Automated checks

```sh
npm test
npm run build
```

`npm test` uses Node's built-in runner against `src/*.test.js`. Current unit coverage includes accent-insensitive filtering, publication input validation, Brazilian WhatsApp normalization and URL construction, safe draft restoration/storage failures, request draft compatibility, discovery URL sharing, and rating calculations.

The SQL policy scripts are separate:

```sh
psql -v ON_ERROR_STOP=1 -f supabase/tests/ratings.sql
psql -v ON_ERROR_STOP=1 -f supabase/tests/service_offers.sql
psql -v ON_ERROR_STOP=1 -f supabase/tests/community.sql
psql -v ON_ERROR_STOP=1 -f supabase/tests/community_release.sql
psql -v ON_ERROR_STOP=1 -f supabase/tests/auto_approve_and_cpf.sql
```

Run them only against a fresh, disposable PostgreSQL database as a sufficiently privileged user. They create mock auth roles/schema and need the `pg_cron` and `pg_trgm` extensions. `community_release.sql` applies the migrations up to the community release and tests request persistence, filtered search, private responses, duplicate response prevention, notification privacy, ownership, lifecycle transitions, and expiry. The service-offer script also waits for its scheduled cleanup. These tests are not a substitute for testing the hosted Supabase project. `auto_approve_and_cpf.sql` applies every migration and tests immediate publication, CPF validation, one-account-per-CPF, keyed CPF storage, and that publishing, responding and rating are refused without a CPF. `ratings.sql`, `community.sql`, `community_release.sql` and `auto_approve_and_cpf.sql` pass on PostgreSQL 17; `service_offers.sql` needs a real `pg_cron` because it waits for the scheduled job.

## Current gaps

There is no linter, TypeScript check, committed browser end-to-end suite, automated accessibility test, real mobile-device test, or automated Worker deployment smoke test. Manual demo-mode browser checks covered direct-route refreshes, accent-insensitive search, request creation/edit/resolution/renewal, response withdrawal, no-result request prefill, publishing choices and mobile navigation; these do not verify Supabase persistence or authorization. No production Supabase project is used by the unit suite. Include hosted migration testing, two-account request/response flows, OAuth returns, network failures, offline PWA use, keyboard/screen-reader behavior, and municipality isolation in future integration coverage.
