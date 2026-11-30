# Conecta Ponto: codebase assessment and implementation plan

## Assessment scope

Reviewed the current application, React routes and state, Supabase client, database migrations and policy tests, Cloudflare Workers configuration, PWA shell, package scripts, existing automated tests, and deployment documentation. No production database or deployment was accessed. The local `.env.local` file was not opened.

## Current architecture

- **Frontend:** React 19 and Vite 6, built as static files in `dist/`. `src/main.jsx` contains the custom History API router, page composition, authentication, queries, and forms. `src/data.js` owns category data, local demo listings, filtering, validation, and Brazilian WhatsApp number normalization. `src/ratings.js` owns rating calculations.
- **Backend:** The browser uses `@supabase/supabase-js` directly for Google OAuth and Supabase PostgREST queries. There is no application API or Cloudflare Worker request handler. The Supabase publishable/anon key is intended to be public; access control relies on database grants and RLS.
- **Hosting:** `wrangler.jsonc` deploys `dist/` as Workers static assets and enables native single-page-application routing. `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are build-time variables.
- **Database:** Ordered SQL migrations create municipalities, publications, favorites, ratings, aggregate rating summaries, request responses, recipient-scoped notifications, and a private service-submission audit table. Publications reference a municipality and default to Ponto Chique. There is no user-profile, business, institution, catalog, media, or moderator-role schema.
- **PWA:** `public/manifest.webmanifest` and `public/sw.js` provide installation metadata, an offline app shell, cached build assets and static images, and avoid caching Supabase API/auth responses. Waiting service-worker updates require user confirmation.
- **Tests:** `npm test` runs Node's built-in test runner. Coverage includes filtering/search terms, validation, WhatsApp normalization and URL construction, request/publication draft storage, and rating calculations. SQL policy scripts are separate and require a fresh disposable PostgreSQL database with suitable privileges. There is no configured linter, type checker, or committed browser end-to-end suite.

## Existing capability assessment

| Area | Status | Current implementation and gap |
| --- | --- | --- |
| Browsing and routes | Implemented, with gaps | Home, explore, community feed, request discovery, publishing hub, request and publication detail, service offer, profile, personal responses, notifications, and city-information routes use a small custom client-side router. Direct Worker route fallback is configured. Discovery uses a paginated, accent-insensitive Supabase search RPC filtered to the current municipality. Tenant enforcement and typo matching are absent. |
| Demo mode | Implemented | Development-only fictional examples and test interactions are stored in browser local storage and labeled as examples. They are not sent to Supabase, and production builds exclude the example listings. Storage access errors are returned to the UI; restored publication/request drafts are shape-checked. |
| Authentication | Partial | Google OAuth and Supabase session handling exist. There are no profile-management screens, application roles, admin interface, account deletion, or server-side return-to workflow beyond fixed profile/service routes. |
| Publishing | Partial | A centralized hub links to request, service, commerce, product, producer, promotion, employment, classified, event and notice forms. Community requests publish active; eligible authenticated service offers publish immediately; general submissions remain pending. Authors can view their submissions/status but cannot edit or withdraw them. |
| Ratings and favorites | Implemented | Ratings are limited by SQL grants/RLS and have aggregate-only public summaries. Favorites are user-scoped. The database policy tests cover important ownership cases. |
| Business and community workflows | Partial | Requests support active creation, editing, closure, resolution, renewal, expiry, private responses, response withdrawal, participant WhatsApp contact, and persistent in-app notifications. Promotions, jobs, events, notices, products and commerce use generic publications. No business profiles/claims, scheduled event dates, uploads, dedicated job/ride flows, or moderation queue. |
| WhatsApp and sharing | Partial | Brazilian phone normalization exists; opted-in publication/request/responder contacts can use contextual `wa.me` links. Public publication sharing uses Web Share with clipboard fallback. Helpers are centralized and tested. There are no canonical metadata/Open Graph responses for crawlers. |
| Municipality isolation | Partial | `publications.municipality_id` references `municipalities`, has a Ponto Chique default, and is used by current discovery/request queries. There are no municipality memberships or RLS-enforced tenant boundaries. Do not add a second municipality before isolation is implemented and tested. |
| Database access/security | Partial | Core tables have RLS, restrictive grants, and ownership checks. Public reads expose active, unexpired publication details; ratings are private except for aggregates. There are no application roles, moderation authorization, rate limits, comprehensive policy tests, or upload policies. |
| Service-offer audit | Risk requiring deployment verification | A database trigger trusts the `cf-connecting-ip` value available in request headers, stores it for 30 days, and publishes service offers immediately. The value is not proof of client identity unless the actual trusted gateway overwrites it; the browser talks directly to Supabase, so header provenance and spoof resistance must be verified before relying on it. Do not treat it as a production-grade abuse-control mechanism. |
| PWA and accessibility | Partial | A manifest, icons, offline shell, responsive layouts, reduced-motion handling, some ARIA labels, and lazy-loaded card images exist. Waiting-worker activation requires user confirmation; there is no automated accessibility, device, offline, or install test suite. A full WCAG 2.2 AA audit remains outstanding. |
| Operations and privacy | Missing/partial | README identifies prototype risks and recommends backups, privacy/LGPD review, and moderation before collecting real data. There is no in-app admin system, formal account-data lifecycle, analytics, operational monitoring, or tested restore procedure. |

## Phase plan

### Phase 1 — Foundation (completed)

1. Establish and document the architecture, data model, permissions, deployment, tests, and known limitations before adding product workflows.
2. Harden local storage and draft restoration: malformed or unavailable browser storage must not crash rendering or silently lose a draft; show a useful status/error.
3. Extract and test small shared URL/WhatsApp link helpers used by existing UI, preserving the existing opt-in contact behavior and public route format.
4. Make service-worker updates user-actionable while preserving the existing offline cache boundaries; do not cache private API or auth responses.
5. Keep the existing municipality/publication relationship and RLS model intact unless a backward-compatible migration is necessary. Do not create speculative profiles, roles, or storage buckets without concrete authorization rules.
6. Document PWA, accessibility, and policy gaps. Run the existing unit suite and production build; run SQL policy tests only against a fresh disposable database.
7. Defer real media storage until upload limits, metadata handling, bucket access policies, and deletion/retention rules are defined. No mock upload UI.

**Exit criteria:** completed for this bounded foundation scope. It does not make the project ready for production personal data.

### Phase 2 — Community experience (implemented locally; backend deployment pending)

- Added paginated accent-insensitive search, category/locality filtering, shareable search state, and useful empty states. Municipality tenant isolation and typo matching remain open.
- Added request creation/editing, owner lifecycle transitions, responses, withdrawal, duplicate prevention, persistent in-app notifications, expiry and request discovery with database authorization.
- Added a dynamic dashboard and community feed with clearly separated demo mode.
- Added a centralized publishing hub, contextual WhatsApp actions, and mobile-first navigation.
- Validate the migration and SQL journey test in a disposable PostgreSQL/Supabase-compatible database, then verify the hosted Supabase path after applying the migration in an authorized test project.
- Push/email notifications, provider matching, moderation, and event schedules remain out of scope.

### Phase 3 — Local business ecosystem

- Design verified business ownership claims, audited decisions, and role/resource authorization.
- Add storefronts, catalogs, promotions, and rural-producer/job workflows by reusing common business and publication entities.
- Keep order generation as a WhatsApp summary; do not add payments.

### Phase 4 — WhatsApp and sharing

- Expand the tested WhatsApp helper for contextual messages and all supported content types.
- Add stable canonical URLs, Web Share/copy fallbacks, and crawler-readable metadata using a Cloudflare-compatible rendering or metadata strategy.
- Do not add unofficial WhatsApp automation or require the paid Business Platform.

### Phase 5 — Optional AI

- Add a provider interface and authorized server-side Worker endpoint only after grounding, privacy, rate-limit, and resource-budget requirements are defined.
- Retrieve authorized database records before generation; return record links, validate outputs, and provide deterministic non-AI fallback behavior.
- Keep moderation suggestions advisory and require human review for consequential actions.

### Phase 6 — Administration and optimization

- Implement moderator/admin role management, verification and moderation queues, auditable operations, expiration handling, and privacy-conscious aggregated analytics.
- Complete accessibility, performance, restore, security, and device testing before public launch.
- Reassess multi-municipality boundaries before allowing additional municipalities.

## Cross-cutting decisions and safeguards

- Preserve the current React/Vite, Supabase, Workers, and PWA architecture.
- All user-facing content remains pt-BR; forms and server policies both validate data.
- Public content remains browsable without sign-in; ownership and privileged actions must be enforced server-side.
- Do not expose service-role credentials in Vite variables or client code.
- Do not claim production readiness while rate limits, moderation, data deletion, privacy review, service-header provenance, backups, and operational procedures remain unresolved.
- Avoid migrations that change existing records or broaden access without a dedicated compatibility and RLS test.
