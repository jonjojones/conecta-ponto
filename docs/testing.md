# Testing

## Automated checks

```sh
npm test
npm run build
```

`npm test` uses Node's built-in runner against `src/*.test.js`. Current unit coverage includes the link-preview text for shared posts (`shareMeta`), ride validation, dates and wording, the six categories and post tags, the no-price rule for donations, accent-insensitive search with synonyms, post validation, price parsing, CPF and WhatsApp normalization, expiry wording, report reasons, the greeting and seasonal notes, post and WhatsApp URLs, and safe draft storage.

The SQL policy scripts are separate:

```sh
psql -v ON_ERROR_STOP=1 -f supabase/tests/ratings.sql
psql -v ON_ERROR_STOP=1 -f supabase/tests/service_offers.sql
psql -v ON_ERROR_STOP=1 -f supabase/tests/community.sql
psql -v ON_ERROR_STOP=1 -f supabase/tests/community_release.sql
psql -v ON_ERROR_STOP=1 -f supabase/tests/auto_approve_and_cpf.sql
psql -v ON_ERROR_STOP=1 -f supabase/tests/bulletin_board.sql
psql -v ON_ERROR_STOP=1 -f supabase/tests/photos_expiry_reports.sql
psql -v ON_ERROR_STOP=1 -f supabase/tests/remove_service_ip_log.sql
psql -v ON_ERROR_STOP=1 -f supabase/tests/rate_limits.sql
psql -v ON_ERROR_STOP=1 -f supabase/tests/report_safeguards.sql
psql -v ON_ERROR_STOP=1 -f supabase/tests/removed_post_photos.sql
psql -v ON_ERROR_STOP=1 -f supabase/tests/businesses.sql
```

Run them only against a fresh, disposable PostgreSQL database as a sufficiently privileged user. They create mock auth roles/schema and need the `pg_cron` and `pg_trgm` extensions. `community_release.sql` applies the migrations up to the community release and tests request persistence, filtered search, private responses, duplicate response prevention, notification privacy, ownership, lifecycle transitions, and expiry. The service-offer script also waits for its scheduled cleanup. These tests are not a substitute for testing the hosted Supabase project. `auto_approve_and_cpf.sql` tests immediate publication, CPF validation, one-account-per-CPF, keyed CPF storage, and that publishing, responding and rating are refused without a CPF. `bulletin_board.sql` applies every migration and tests the category mapping, prices, the newest-first mural and its filters, private replies on any post, notifications, and closing posts. `photos_expiry_reports.sql` stubs the parts of Supabase Storage it needs and tests the 30-day expiry, renewal, reminders, upload folder and CPF rules, photo attachment, reports, the three-report hide and the moderation queue. `businesses.sql` checks that only signed-in owners with a CPF can submit, that submissions stay private until approved, that edits go back to review, the per-account and daily limits, that owners cannot touch others' businesses, and which moderation actions are allowed in which state. `removed_post_photos.sql` checks that removing or deleting a post queues and detaches its photos, that only moderators can read the queue and delete only queued files, and that authors can see and delete their own files. `report_safeguards.sql` checks that new accounts and reporters with recently dismissed reports cannot hide a post, that a kept post stays up until edited, moderator notifications, report outcomes and their backfill. `rate_limits.sql` checks every per-account limit, that limits reset after 24 hours, that repeat reports do not count, that work without a signed-in user is not limited, and the new `register_cpf` statuses. `remove_service_ip_log.sql` checks that service offers publish without a gateway IP header and that the IP log, its triggers and its cleanup job are gone. `edit_posts.sql` checks that only the author with a CPF can edit an active post, every field rule, that refused edits change nothing, that an edit ends a moderator's keep, and the daily limit. `donations.sql` checks that donation offers and requests are accepted and unknown categories are refused. `rides.sql` checks offered and requested rides, that a ride leaves the mural when its day ends (also after renewing, moving its date or for a trip months ahead), every refusal (past or far dates, seats and destination limits, trips on other categories, `set_post_ride` only once and only by the author), the Caronas order, the destination filter, search and chips, editing a trip, and that rides get no renewal reminder. `ratings.sql`, `community.sql`, `community_release.sql`, `auto_approve_and_cpf.sql`, `bulletin_board.sql`, `photos_expiry_reports.sql`, `remove_service_ip_log.sql`, `rate_limits.sql`, `report_safeguards.sql`, `removed_post_photos.sql`, `businesses.sql`, `donations.sql`, `edit_posts.sql` and `rides.sql` pass on PostgreSQL 17; `service_offers.sql` needs a real `pg_cron` because it waits for the scheduled job.

## Current gaps

There is no linter, TypeScript check, committed browser end-to-end suite, automated accessibility test, real mobile-device test, or automated Worker deployment smoke test. Manual demo-mode browser checks covered direct-route refreshes, accent-insensitive search, request creation/edit/resolution/renewal, response withdrawal, no-result request prefill, publishing choices and mobile navigation; these do not verify Supabase persistence or authorization. No production Supabase project is used by the unit suite. Include hosted migration testing, two-account request/response flows, OAuth returns, network failures, offline PWA use, keyboard/screen-reader behavior, and municipality isolation in future integration coverage.
