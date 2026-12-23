# Database

Schema is created by the ordered SQL migrations in `supabase/migrations/`. Apply each migration once, in filename order, to a Supabase project.

## Current entities

- `public.municipalities`: public municipality directory. Initial data contains Ponto Chique, MG.
- `public.publications`: resident-created content with municipality and author foreign keys, title/description constraints, category/type checks, moderation status, timestamps, optional expiry and optional consent-based WhatsApp contact. Community requests use `type = 'pedido'` with request status, urgency, optional budget and preferred contact fields.
- `public.favorites`: `(user_id, publication_id)` association with a unique primary key.
- `public.publication_ratings`: one 1–5-star rating per `(publication_id, user_id)`.
- `public.publication_rating_summaries`: public aggregate view for active, unexpired commerce/service offers; individual ratings are not public.
- `public.request_responses`: responses to community requests, with an optional consent-based WhatsApp number and `active`/`withdrawn` status. Active duplicate responses are prevented; reads are limited to the responder and request author.
- `public.post_reports`: one report per `(post_id, reporter_id)` with reason, note and `resolved_at`. No client can read it; moderators see reasons and notes through `moderation_queue`, never reporter ids.
- `private.moderators`: accounts that can review reports.
- `public.notifications`: persistent in-app request response, status-change, expiry, expiry-reminder and moderation notifications. Recipients alone can read and mark their notifications as read.

The `community_experience` migration adds request creation/response/status RPCs and accent-insensitive search. The `community_release` migration adds request editing, renewal, expiry, response withdrawal, private responses, persistent notifications, and `search_publications_v2` with category, type, municipality, locality, urgency, and date filters.

## Access and lifecycle

- RLS is enabled on municipalities, publications, favorites, ratings, request responses, notifications, and the private audit table.
- Anonymous and authenticated users can read municipality rows and active, unexpired publications. Authenticated authors can also read their own non-public records (for example expired requests, or legacy pending rows).
- Authenticated users can insert their own publications, which are active immediately (`202612220001` changed the status default and approved rows that were still pending).
- `202612220002_bulletin_board.sql` limits `category` to `vendas`, `servicos`, `trabalho`, `caronas`, `avisos` (mapping older categories), adds an optional `price` on non-request posts, lets `create_community_request_response` reply to any active post (replies stay private to the replier and author), adds `close_post` for authors and the newest-first `mural_posts` feed RPC. Ratings and favorites tables remain but the app no longer uses them.
- `private.user_cpf` stores one keyed SHA-256 hash per account (key in `private.cpf_hash_key`), unique across accounts. `register_cpf` validates check digits and registers once; `has_registered_cpf` reports the current account's state. A `check_registered_cpf` trigger on inserts into publications and request responses, and on inserts/updates of ratings, rejects signed-in users without a CPF with SQLSTATE `CPF01` (also when the insert comes from a community RPC).
- `create_community_request_v2` creates an active request with validated dates and an expiry period from 1 to 90 days. `update_community_request`, `set_community_request_status`, and `renew_community_request` are restricted to the request author.
- `create_community_request_response` validates request state, blocks the request author, and allows one active response per account. `withdraw_community_request_response` is restricted to the responder. Request authors and responders can read participant responses; anonymous visitors can read only aggregate response counts.
- `expire_community_requests` transitions expired requests and creates notifications. A `pg_cron` job invokes it every 15 minutes. Response, request-status, renewal, and expiry notifications are written to the recipient-only table.
- Favorites and individual ratings are limited to the current account. Rating checks prevent self-rating and restrict targets to public commerce/service offers.
- Public rating access is through aggregates, not raw rating rows.
- Every post gets `expires_at` 30 days after insert (`set_post_expiry` trigger for offers and notices; requests through `create_community_request_v2`). `renew_post` lets the author add 30 days, and reopens an expired request. `remind_expiring_posts` runs hourly from `pg_cron` and notifies authors once per expiry date, three days before.
- `publications.photos` holds up to three Storage paths, each `<author id>/<uuid>.jpg|webp`, checked by `are_valid_photo_paths`. Clients cannot write the column; `set_post_photos` checks ownership and that each file exists in `storage.objects`.
- `report_post` requires a CPF, rejects reports on one's own or non-public posts and counts each person once. At three open reports the post becomes `pending` (hidden) and its author is notified. `moderate_post(id, 'keep' | 'remove')` closes the open reports and sets the post back to `active` or to `removed`, notifying the author.
- Businesses (`202612220008`): `public.businesses` holds owner-submitted businesses with a pin inside the drawn map area. Clients only read it (approved rows publicly, their own rows always); writes go through `save_business` (create or edit; requires a CPF; edits return the business to `pending`; at most 3 pending or approved per account and 3 submissions a day, SQLSTATE `RATE1`), `remove_my_business`, and for moderators `business_queue` and `moderate_business` (`approve` or `reject` a pending one, `remove` an approved one, with an optional note the owner reads). Moderators get a `moderation_needed` notification for each submission; owners get `business_approved` or `business_rejected`.
- Donations (`202612230001`): `public.is_post_category` also accepts `doacoes`, the sixth mural category. The table check and the post functions all go through it.
- Removed posts' photos (`202612220007`): removing a post (status `removed`) or deleting its row moves its photo paths into `private.photo_deletions` and empties `photos`. Supabase blocks deleting Storage files with SQL, so moderators call `photos_to_delete()` (which first drops paths whose file is gone) and delete the files through the Storage API; storage policies let moderators select and delete only queued files. Authors can now select their own files, which the Storage API needs before it deletes them.
- Report safeguards (`202612220006`): only reports from accounts whose CPF is at least 7 days old and that had no report dismissed in the last 90 days count toward the three that hide a post; every report still reaches the queue. `moderate_post` records each report's `outcome` (`upheld` on remove, `dismissed` on keep), and keeping a post adds it to `private.post_clearances`, which stops reports from hiding it again until its title, description, category, location, price, photos or WhatsApp change. Moderators get a `moderation_needed` notification when a post is hidden or reaches three open reports. `moderation_queue` also returns `counting_reports` and `cleared`.
- Rate limits per account over a rolling 24 hours: 5 posts (trigger on `publications`, covering the request function too), 30 replies (`request_responses`), 10 reports (`post_reports`, repeats not counted), 20 photo uploads (Storage insert policy via `can_upload_post_photo`) and 5 CPF attempts. Limits raise SQLSTATE `RATE1`, except Storage, which answers with a generic error. Work without a signed-in user is not limited. `register_cpf` now returns `registered`, `already_registered`, `taken`, `invalid` or `too_many_attempts` instead of raising, so failed attempts are counted in `private.cpf_attempts` (cleared daily by `pg_cron`).
- Moderators are added in SQL: `insert into private.moderators (user_id) values ('<user-uuid>');`. Resetting a CPF registration still requires the SQL editor.

## Compatibility and open work

`publications.municipality_id` defaults to the Ponto Chique UUID. Client discovery and request RPCs currently pass that municipality ID, and `search_publications_v2` filters by it. There are no municipality memberships or scoped operator roles, and public RLS does not enforce tenant isolation. Keep the one-municipality deployment until end-to-end isolation is implemented and tested.

Businesses, claims, uploads, catalogs, event schedules, and institutional roles are not present as dedicated entities. Promotions and other content use generic publications. Define authorization and data-retention requirements before adding new entities. The service-offer IP header's trust boundary is not established by the SQL schema alone; see [security.md](./security.md).

The SQL tests under `supabase/tests/` create roles and schemas and must only be run against a fresh, disposable PostgreSQL database with appropriate privileges. `bulletin_board.sql` applies every migration; see [testing.md](./testing.md).
