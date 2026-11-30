# Conecta Ponto: codebase assessment and implementation plan

## Assessment scope

Reviewed the current application, React routes and state, Supabase client, database migrations and policy tests, Cloudflare Workers configuration, PWA shell, package scripts, existing automated tests, and deployment documentation. No production database or deployment was accessed. The local `.env.local` file was not opened.

## Current architecture

- **Frontend:** React 19 and Vite 6, built as static files in `dist/`. `src/main.jsx` contains the custom History API router, page composition, authentication, queries, and forms. `src/data.js` owns category data, local demo listings, filtering, validation, and Brazilian WhatsApp number normalization. `src/ratings.js` owns rating calculations.
- **Backend:** The browser uses `@supabase/supabase-js` directly for Google OAuth and Supabase PostgREST queries. There is no application API or Cloudflare Worker request handler. The Supabase publishable/anon key is intended to be public; access control relies on database grants and RLS.
- **Hosting:** `wrangler.jsonc` deploys `dist/` as Workers static assets and enables native single-page-application routing. `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are build-time variables.
- **Database:** Ordered SQL migrations create municipalities, publications, favorites, ratings, aggregate rating summaries, and a private service-submission audit table. Publications already reference a municipality and default to Ponto Chique. There is no user-profile, business, institution, request-response, catalog, media, notification, or moderator-role schema.
- **PWA:** `public/manifest.webmanifest` and `public/sw.js` provide installation metadata, an offline app shell, cached build assets and static images, and avoid caching Supabase API/auth responses. The service worker has no user-confirmed waiting-worker activation flow.
- **Tests:** `npm test` runs Node's built-in test runner. Existing coverage is focused on filtering, validation, WhatsApp number normalization, and rating calculations. SQL policy scripts are separate and require a fresh disposable PostgreSQL database with suitable privileges. There is no configured linter, type checker, or browser end-to-end suite.

## Existing capability assessment

| Area | Status | Current implementation and gap |
| --- | --- | --- |
| Browsing and routes | Partial | Home, explore, publication detail, publish, service offer, profile, favorites, notifications, and city-information routes use a small custom client-side router. Direct Worker route fallback is configured. General search only examines the latest 100 loaded public rows; service browsing pages through results, but other categories do not. |
| Demo mode | Implemented | Fictional examples and test interactions are stored in browser local storage and labeled as examples. They are not sent to Supabase. Storage access is not consistently guarded: some reads and writes can throw in restricted or full storage environments, and restored draft JSON is not shape-checked. |
| Authentication | Partial | Google OAuth and Supabase session handling exist. There are no profile-management screens, application roles, admin interface, account deletion, or server-side return-to workflow beyond fixed profile/service routes. |
| Publishing | Partial | One shared publication form supports existing categories and validates title, description, and category. Authenticated non-service submissions remain pending; authenticated service offers publish immediately. Authors cannot manage pending records after submission. |
| Ratings and favorites | Implemented | Ratings are limited by SQL grants/RLS and have aggregate-only public summaries. Favorites are user-scoped. The database policy tests cover important ownership cases. |
| Business and community workflows | Missing/placeholder | No business profiles or claims, catalogs, promotions, request lifecycle/responses, uploads, job-seeker profiles, institutional verification, moderation queue, or real notifications. Existing notifications and example-interest behavior are explicitly informational/demo-only. |
| WhatsApp and sharing | Partial | Brazilian phone normalization exists; service listings can expose an explicitly opted-in number and use a `wa.me` link. Public listing sharing uses Web Share with clipboard fallback. Link construction is embedded in the page component rather than a reusable tested helper. There are no canonical metadata/Open Graph responses for crawlers. |
| Municipality isolation | Partial | `publications.municipality_id` references `municipalities`, has a Ponto Chique default, and has an index. Current UI queries do not select a municipality, so they would span municipalities if more were added. There are no municipality memberships or scoped administrative roles. Do not add a second municipality before isolation is implemented and tested. |
| Database access/security | Partial | Core tables have RLS, restrictive grants, and ownership checks. Public reads expose active, unexpired publication details; ratings are private except for aggregates. There are no application roles, moderation authorization, rate limits, comprehensive policy tests, or upload policies. |
| Service-offer audit | Risk requiring deployment verification | A database trigger trusts the `cf-connecting-ip` value available in request headers, stores it for 30 days, and publishes service offers immediately. The value is not proof of client identity unless the actual trusted gateway overwrites it; the browser talks directly to Supabase, so header provenance and spoof resistance must be verified before relying on it. Do not treat it as a production-grade abuse-control mechanism. |
| PWA and accessibility | Partial | A manifest, icons, offline shell, responsive layouts, reduced-motion handling, some ARIA labels, and lazy-loaded card images exist. Phase 1 adds a user-confirmed waiting-worker activation flow; there is no automated accessibility, device, offline, or install test suite. A full WCAG 2.2 AA audit remains outstanding. |
| Operations and privacy | Missing/partial | README identifies prototype risks and recommends backups, privacy/LGPD review, and moderation before collecting real data. There is no in-app admin system, formal account-data lifecycle, analytics, operational monitoring, or tested restore procedure. |

## Phase plan

### Phase 1 — Foundation (current)

1. Establish and document the architecture, data model, permissions, deployment, tests, and known limitations before adding product workflows.
2. Harden local storage and draft restoration: malformed or unavailable browser storage must not crash rendering or silently lose a draft; show a useful status/error.
3. Extract and test small shared URL/WhatsApp link helpers used by existing UI, preserving the existing opt-in contact behavior and public route format.
4. Make service-worker updates user-actionable while preserving the existing offline cache boundaries; do not cache private API or auth responses.
5. Keep the existing municipality/publication relationship and RLS model intact unless a backward-compatible migration is necessary. Do not create speculative profiles, roles, or storage buckets without concrete authorization rules.
6. Document PWA, accessibility, and policy gaps. Run the existing unit suite and production build; run SQL policy tests only against a fresh disposable database.
7. Defer real media storage until upload limits, metadata handling, bucket access policies, and deletion/retention rules are defined. No mock upload UI.

**Exit criteria:** current routes and core flows remain unchanged; browser storage failures are handled explicitly; shared link helpers have focused tests; a user can activate an available PWA update; the production build and existing tests pass; deployment and security limitations are documented. This phase does not make the project ready for production personal data.

### Phase 2 — Community experience

- Add municipality-scoped server-side search, pagination, and useful empty states.
- Define community requests, lifecycle transitions, author ownership, responses, duplicate prevention, and deterministic category/keyword matching.
- Extend activity/home sections only with real database-backed records; keep current demo mode clearly separate.
- Add notification preferences and in-app notifications only after the underlying event and authorization model exists.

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
