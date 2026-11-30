# Database

Schema is created by the ordered SQL migrations in `supabase/migrations/`. Apply each migration once, in filename order, to a Supabase project.

## Current entities

- `public.municipalities`: public municipality directory. Initial data contains Ponto Chique, MG.
- `public.publications`: resident-created content with municipality and author foreign keys, title/description constraints, category/type checks, moderation status, timestamps, optional expiry, and an optional WhatsApp number for service offers.
- `public.favorites`: `(user_id, publication_id)` association with a unique primary key.
- `public.publication_ratings`: one 1–5-star rating per `(publication_id, user_id)`.
- `public.publication_rating_summaries`: public aggregate view for active, unexpired commerce/service offers; individual ratings are not public.
- `private.service_submission_audit`: account, publication, reported request IP, and timestamp for service offers; a scheduled job removes rows older than 30 days.

## Access and lifecycle

- RLS is enabled on municipalities, publications, favorites, ratings, and the private audit table.
- Anonymous and authenticated users can read municipality rows and active, unexpired publications.
- Authenticated users can insert their own allowed publications; non-service submissions remain pending. A trigger activates eligible service offers.
- Favorites and individual ratings are limited to the current account. Rating checks prevent self-rating and restrict targets to public commerce/service offers.
- Public rating access is through aggregates, not raw rating rows.
- There is no client-facing admin role or moderation API. Pending records are currently reviewed through privileged Supabase SQL-editor access.

## Compatibility and open work

`publications.municipality_id` already defaults to the Ponto Chique UUID and has an index. Existing queries do not filter by this ID, and there are no municipality memberships or scoped operator roles. Keep the one-municipality deployment until end-to-end municipality isolation exists.

No schema migration was needed for Phase 1. Community requests, businesses, claims, uploads, catalogs, promotions, notifications, and institutional roles are not present. Define authorization and data-retention requirements before adding these entities. The service-offer IP header's trust boundary is not established by the SQL schema alone; see [security.md](./security.md).

The SQL tests under `supabase/tests/` create roles and schemas and must only be run against a fresh, disposable PostgreSQL database with appropriate privileges. The service-offer test also waits for the scheduled cleanup job.
