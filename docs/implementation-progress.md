# Implementation progress

## Phase 1 — Foundation

**Status: completed for the bounded foundation scope; not a production-readiness sign-off.**

- Hardened browser storage and publication drafts, extracted link/WhatsApp helpers, and added user-confirmed service-worker updates.
- Documented the React/Vite, Supabase, Cloudflare Workers and PWA architecture and its known launch risks.

## Phase 2 — User-facing community experience

**Status: implemented locally in the client and migrations; hosted Supabase deployment is not verified.**

- Replaced the previous landing experience with a community dashboard, populated from available publication and rating data, plus meaningful empty states.
- Added unified discovery with paginated server search, category/locality filtering, accent-insensitive matching, common Portuguese term aliases and a request-oriented no-results action. Request discovery has urgency/date filters and shareable URL-backed search state.
- Added the `/comunidade` feed and five-item mobile navigation for Início, Explorar, Publicar, Comunidade and Perfil.
- Added a centralized publishing hub for requests, services, commerce, products, producers, promotions, employment, classifieds, events and notices.
- Added community request creation, editing, cancellation, resolution, renewal and expiry through guarded database functions.
- Added participant-only request responses, response withdrawal, owner/respondent WhatsApp actions, persistent in-app notifications, and personal response/notification screens. Authors can see their own pending publications and moderation status in Perfil.
- Added contextual WhatsApp contact and publication/discovery sharing links; development demo interactions remain local and are labeled as fictional. Production builds without Supabase configuration show an error instead of demo data.
- Added migrations `202611300001_community_experience.sql` and `202611300002_community_release.sql`, with SQL journey tests in `supabase/tests/community.sql` and `supabase/tests/community_release.sql`.

### Verification

- `npm test`: 20 tests passed.
- `npm run build`: passed; Vite reports the existing advisory that the main minified JavaScript chunk exceeds 500 kB. The production bundle was checked and contains no fictional listing names.
- Demo-mode browser checks covered direct route refresh, accent-insensitive search, request creation/edit/resolution/renewal, response withdrawal, publishing choices, URL-backed filters, and mobile navigation. These checks do not prove Supabase persistence or authorization.
- The community SQL migrations/tests were not run because `psql`, Supabase CLI, and Wrangler are unavailable in this environment. No live Supabase journey or production deployment was verified. Apply and validate the migrations in an authorized test project before relying on backend persistence.
- There is no configured TypeScript check, linter or committed browser end-to-end suite.

### Remaining limitations

No in-app moderation queue, pending-publication edit/withdrawal, business profiles/claims, scheduled event dates, push/email notification delivery, provider matching, municipality tenant isolation, media uploads, anti-abuse rate limiting, account export/deletion or AI integration. The database release migration is not hosted/verified. See [features.md](./features.md), [database.md](./database.md) and [security.md](./security.md).
