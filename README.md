# Conecta Ponto

A mobile-first community platform for Ponto Chique, MG, built with React, Vite, Supabase and Cloudflare Workers. All user-facing content is in Brazilian Portuguese.

**Status: community-experience prototype, not ready for public launch.** Core discovery and request workflows are implemented, but moderation, privacy, security, accessibility and operational requirements remain. Do not use it to collect real residents' information until the limitations below are addressed and independently reviewed.

## Architecture and implementation plan

- React and Vite provide a static, mobile-first application with a community dashboard, unified discovery, community feed, publishing hub, profile and five-item mobile navigation.
- Supabase provides PostgreSQL and Google authentication. Discovery uses municipality-filtered, paginated, accent-insensitive database search. Residents can create, edit, close, renew and resolve time-limited community requests, respond once to another resident's request, privately review responses, and receive persistent in-app request notifications. All publications go live immediately; there is no approval step and no moderation UI. Publishing, responding to requests and rating require the account to register a CPF once: it must have valid check digits and may belong to only one account. Only a keyed hash is stored, never the number. This blocks duplicate accounts with the same CPF but does not prove identity: anyone can type a valid CPF that is not theirs.
- Request and publication contact numbers are only made public after explicit consent. Contextual WhatsApp contact and sharing links are available when an opted-in number exists; demo contacts never send messages.
- Service-offer submission records the account ID, publication ID, time and the IP reported by the `CF-Connecting-IP` request header in a private, RLS-protected table. A `pg_cron` job removes records at 30 days, checked every minute. Missing or invalid IP headers reject the submission and roll it back. The header is an **unverified network-reported value**, not proof of identity: proxy behavior can change and client-controlled forwarding headers may be spoofed. Verify the actual gateway overwrites this header and test missing/spoofed values in your own Supabase deployment before relying on the log. Do not use the reported IP as the sole basis for sanctions. Administrative access is through the SQL editor; clients cannot read the log.
- Business and service **offer listings**, not provider profiles or requests, can receive one editable or removable 1–5-star rating per signed-in account; authors cannot rate their own listings. Only the aggregate count and average are public. The featured section ranks all rated, active, unexpired offers across the database by `(sum of stars + 15) / (number of ratings + 5)`; ties favor more ratings, then ID. This is a three-star, five-rating prior that prevents a single five-star rating from dominating established highly rated listings. There is no minimum rating count or score.
- In development without credentials, fictional examples are loaded locally and explicitly identified as such. Requests, responses, favorites, ratings and other example interactions stay in that browser; they are never inserted into the database. Production builds require Supabase configuration and show an error instead of fictional content when it is missing. Real mode never falls back to fictional records on an API error. A separate "Conheça nossa cidade" page links to official sources and distinguishes real background information from fictional listings.
- A service worker caches the application shell and requested same-origin static images. It does not cache Supabase responses. Drafts are stored on the current device; do not put sensitive information in drafts.
- Remaining work includes municipality tenant isolation, moderation, push/email notification delivery, business/producer profiles, event dates, rate limiting, account data lifecycle, and security/integration testing before launch.

## Run locally

Requirements: Node.js 20.19+ or 22.12+ and npm.

```sh
npm install
npm run dev
```

Open the address printed by Vite. In development without environment variables, the app runs in demonstration mode. Fictional listings, example ratings, favorites, event interest, a test contact action and example publications can be explored without credentials. Examples created by the visitor, their test ratings, favorites, interest and test activity are stored only in that browser; they are not submitted or shared with anyone. Sample ratings are fictional. The contact test never sends a message and no audit IP is collected in demo mode. Do not enter sensitive information in a test publication or draft. Real login, ratings, favorites and publication submission require a configured Supabase project; production builds do not enable demonstration mode.

```sh
npm test
npm run build
npm run preview
```

The current tests use Node's built-in test runner. Database policy/flow tests can be run with `psql -v ON_ERROR_STOP=1 -f supabase/tests/community.sql` and `psql -v ON_ERROR_STOP=1 -f supabase/tests/community_release.sql` against a **fresh, disposable PostgreSQL database** as a superuser; the scripts create mock Supabase auth roles and apply migrations. The service-offer SQL test also waits for its scheduled cleanup. These tests are not a substitute for testing against a real Supabase project. There is no lint/type-check configuration or committed Playwright suite.

## Supabase setup

1. Create a Supabase project and run the migrations in filename order: `supabase/migrations/202611270001_initial.sql`, `supabase/migrations/202611270002_ratings.sql`, `supabase/migrations/202611270003_service_offers.sql`, `supabase/migrations/202611300001_community_experience.sql`, then `supabase/migrations/202611300002_community_release.sql`. The service-offer and community-release migrations require the Supabase `pg_cron` extension and schedule cleanup/expiry jobs; verify that the jobs are enabled and monitor them. The community migrations add request lifecycle fields, private response and recipient-only notification access, municipality-aware search, new discovery categories, and guarded request RPCs. Migrations create the Ponto Chique municipality but **no fictional publications or ratings**. Existing projects should apply only migrations they have not yet applied. Validate the new migration and SQL journey test in a fresh disposable database before relying on backend persistence.
2. Copy `.env.example` to `.env.local` and fill in the project URL and publishable/anon key from the project's API settings. Never put the service-role key in the frontend.
3. Configure Google as an auth provider in Supabase and set up Google OAuth credentials. Add the Supabase callback URL shown by the provider configuration to Google. In Supabase URL Configuration, set the site URL and allow the deployed and local app redirect URLs, including `/perfil`, `/perfil/configuracoes`, `/respostas`, `/notificacoes`, `/pedidos`, `/oferecer-servico`, `/publicar/pedido`, `/publicar/publicacao`, `/comunidade` and `/publicacao/*`.
4. Restart Vite after changing environment variables. Signed-in users with a registered CPF can publish immediately. To take a publication down, use the Supabase SQL editor with an administrator account:

   ```sql
   update public.publications set status = 'removed' where id = '<publication-uuid>';
   ```

   Never grant administrative SQL access to ordinary users. There is no in-app moderation queue, report flow or author edit/withdrawal workflow for general publications. A user who needs to correct a registered CPF must be handled by an administrator (`delete from private.user_cpf where user_id = '<user-uuid>';`, after which they register again).

5. To explore example content, remove the environment variables and restart the development server. Production builds require both Supabase variables and never include demo listings. There is intentionally no production seed script.

## Project documentation

- [Implementation plan and codebase assessment](./docs/implementation-plan.md)
- [Implementation progress](./docs/implementation-progress.md)
- [Architecture](./docs/architecture.md) · [Database and policies](./docs/database.md) · [Feature inventory](./docs/features.md)
- [Security and privacy](./docs/security.md) · [Testing](./docs/testing.md) · [Deployment](./docs/deployment.md)
- [WhatsApp integration](./docs/whatsapp-integration.md) · [AI integration](./docs/ai-integration.md)

## Deployment

Deploy this project as a Cloudflare Worker with static assets, not Cloudflare Pages. The persistent `wrangler.jsonc` config points Workers at `./dist` and sets `not_found_handling` to `single-page-application`, so direct visits and refreshes on React routes (such as `/perfil`, `/oferecer-servico`, and `/publicacao/<id>`) serve the app shell. Do not add a catch-all SPA rule to `public/_redirects`; Workers' native SPA routing handles it, and the old fallback causes an invalid redirect loop.

For a local deployment, run `npm run build` followed by `npx wrangler deploy`. For a Git-connected Cloudflare Workers build, use `npm run build` as the build command and `npx wrangler deploy` as the deploy command. Set both `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as build environment variables; production builds without them show a configuration error rather than fictional content. Configure the deployed origin and app redirect routes (`/perfil`, `/perfil/configuracoes`, `/pedidos`, `/respostas`, `/notificacoes`, `/oferecer-servico`, `/publicar/pedido`, `/publicar/publicacao`, `/comunidade`, `/publicacao/*`) in Supabase Auth URL Configuration; retain the Supabase OAuth callback URL in your Google OAuth client. A Cloudflare-provided domain is sufficient. HTTPS is required for OAuth and service workers.

Set up database backups and test restoration before storing any real data. Plan retention for backups as well as the live database; the cleanup job cannot remove audit records from existing backups. Review the IP collection and retention with LGPD counsel and provide an appropriate privacy policy before launch. Consult the current Supabase and Cloudflare free-tier limits, retention rules, quotas and inactivity policies; limits can change, and free tiers are not a guarantee of availability or zero future cost.

## PWA manual checklist

Run `npm run build && npm run preview` and use a supported browser on localhost or HTTPS. Visit once online, wait for the service worker to install, then test a reload offline. When an updated service worker is waiting, use **Atualizar agora** to activate it and confirm the page reloads once. On Android Chrome, use the offered install action where available. On iOS Safari, use Share → Add to Home Screen. Check launch, navigation, safe areas and offline behavior on actual devices before claiming native installation support. Physical devices have not been tested.

## Important limitations

- Search is paginated through Supabase and accent-insensitive, with basic Portuguese term aliases, category/location filtering, URL-backed search state, and request urgency/date filters. The client currently uses Ponto Chique's fixed municipality ID; municipality membership and database-enforced tenant isolation are not implemented. There is no typo matching or search suggestion service.
- Community requests support creation, editing while active, cancellation, resolution, renewal, expiry, private participant responses, duplicate prevention, withdrawal, and persistent in-app request notifications. There is no category subscription, provider matching, Web Push, report or moderation UI.
- No production business/producer profiles, uploads, payments, reservations, dedicated rides workflow, polls, event dates/calendar, account management, export/deletion or moderation dashboard are implemented. Example images are used only by fictional examples.
- Municipality selection is not implemented and general publication RLS is not tenant-isolated. Search screens and direct detail queries select Ponto Chique, but public database access does not enforce municipality membership. Do not add municipalities until isolation is implemented and tested.
- No server-enforced rate limiting or spam prevention, admin roles, upload policies, or comprehensive Supabase security tests exist. The community release SQL test is present but has not been run here. Anonymous browsing exposes public publication text and approximate locations by design. Review content and privacy safeguards before enabling public use.
- Ratings have no verified-customer checks, review moderation or coordinated-fraud/Sybil protection; multiple accounts can manipulate results. Do not rely on the ranking for consequential decisions or enable public ratings before establishing moderation and anti-abuse controls. Ratings are attached to a listing, so a new listing starts without its predecessor's ratings.
- A privacy policy, terms of use, LGPD review, administrator verification of official contact information, recovery/backup procedures and an operational moderation process are still required. The city-information page cites official sources; it does not supply official contact details.
- Installation icons are basic; maskable icons, Apple touch icons, dark mode and comprehensive offline/update testing are not yet complete. Font loading uses Google Fonts with system fallbacks.
