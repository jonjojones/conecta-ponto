# Testing

## Automated checks

```sh
npm test
npm run build
```

`npm test` uses Node's built-in runner against `src/*.test.js`. Current unit coverage includes accent-insensitive filtering, publication input validation, Brazilian WhatsApp normalization and URL construction, safe draft restoration/storage failures, and rating calculations.

The SQL policy scripts are separate:

```sh
psql -v ON_ERROR_STOP=1 -f supabase/tests/ratings.sql
psql -v ON_ERROR_STOP=1 -f supabase/tests/service_offers.sql
```

Run them only against a fresh, disposable PostgreSQL database as a sufficiently privileged user. They create mock auth roles/schema; the service-offer script also waits for its scheduled cleanup. These tests are not a substitute for testing the hosted Supabase project.

## Current gaps

There is no linter, TypeScript check, browser end-to-end suite, automated accessibility test, real mobile-device test, or automated Worker deployment smoke test. No production Supabase project is used by the unit suite. Include direct-route refreshes, OAuth returns, network failures, offline PWA use, keyboard/screen-reader behavior, and municipality isolation in future integration coverage.
