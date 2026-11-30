# Conecta Ponto

A React community directory and publication foundation for Ponto Chique, MG. The interface is in Brazilian Portuguese. The supplied brief requested Go, then the selected architecture was React and Supabase directly; there is no Go service.

**Status: early prototype, not ready for public launch.** It does not yet meet the full MVP brief or its security, accessibility, legal, performance and operational requirements. Do not use it to collect real residents' information until the limitations below are addressed and independently reviewed.

## Architecture and implementation plan

- React and Vite provide a static, mobile-first application. Reusable category and publication cards, shared search, and a single publication form cover the initial browsing flow.
- Supabase provides PostgreSQL and Google authentication. Row-level security exposes only active, unexpired publications and isolates favorites by user. Authenticated service offers publish immediately; other submissions remain pending for an administrator using the Supabase SQL editor. There is no administrator UI yet. The dedicated service form optionally publishes a WhatsApp number only after the submitter explicitly chooses to display it.
- Service-offer submission records the account ID, publication ID, time and the IP reported by the `CF-Connecting-IP` request header in a private, RLS-protected table. A `pg_cron` job removes records at 30 days, checked every minute. Missing or invalid IP headers reject the submission and roll it back. The header is an **unverified network-reported value**, not proof of identity: proxy behavior can change and client-controlled forwarding headers may be spoofed. Verify the actual gateway overwrites this header and test missing/spoofed values in your own Supabase deployment before relying on the log. Do not use the reported IP as the sole basis for sanctions. Administrative access is through the SQL editor; clients cannot read the log.
- Business and service **offer listings**, not provider profiles or requests, can receive one editable or removable 1–5-star rating per signed-in account; authors cannot rate their own listings. Only the aggregate count and average are public. The featured section ranks all rated, active, unexpired offers across the database by `(sum of stars + 15) / (number of ratings + 5)`; ties favor more ratings, then ID. This is a three-star, five-rating prior that prevents a single five-star rating from dominating established highly rated listings. There is no minimum rating count or score.
- With no credentials, fictional examples are loaded locally and explicitly identified as such. They are never inserted into the database. Real mode never falls back to fictional records on an API error. A separate "Conheça nossa cidade" page links to official sources and distinguishes real background information from the fictional listings.
- A service worker caches the application shell and requested same-origin static images. It does not cache Supabase responses. Drafts are stored on the current device; do not put sensitive information in drafts.
- Next increments should implement server-side paginated, municipality-scoped search and detail queries; secure administration and moderation; profile management; category-specific workflows; and security/integration testing before launch.

## Run locally

Requirements: Node.js 20.19+ or 22.12+ and npm.

```sh
npm install
npm run dev
```

Open the address printed by Vite. Without environment variables, the app runs in demonstration mode. Fictional listings, example ratings, favorites, event interest, a test contact action and example publications can be explored without credentials. Examples created by the visitor, their test ratings, favorites, interest and test activity are stored only in that browser; they are not submitted or shared with anyone. Sample ratings are fictional. The contact test never sends a message and no audit IP is collected in demo mode. Do not enter sensitive information in a test publication or draft. Real login, ratings, favorites and publication submission require a configured Supabase project.

```sh
npm test
npm run build
npm run preview
```

The current tests use Node's built-in test runner. The focused database policy test can be run with `psql -v ON_ERROR_STOP=1 -f supabase/tests/ratings.sql` against a **fresh, disposable PostgreSQL database** as a superuser; it creates mock Supabase auth roles and runs both migrations. It is not a substitute for testing against a real Supabase project. There is no lint/type-check configuration or Playwright suite yet.

## Supabase setup

1. Create a Supabase project and run the migrations in order: `supabase/migrations/202611270001_initial.sql`, `supabase/migrations/202611270002_ratings.sql`, then `supabase/migrations/202611270003_service_offers.sql`. The last migration requires the Supabase `pg_cron` extension and schedules the audit cleanup; verify that the job is enabled and monitor it. This creates the Ponto Chique municipality but **no fictional publications or ratings**. Existing projects should apply only migrations they have not yet applied.
2. Copy `.env.example` to `.env.local` and fill in the project URL and publishable/anon key from the project's API settings. Never put the service-role key in the frontend.
3. Configure Google as an auth provider in Supabase and set up Google OAuth credentials. Add the Supabase callback URL shown by the provider configuration to Google. In Supabase URL Configuration, set the site URL and allow the deployed `/perfil` and `/oferecer-servico` redirects and corresponding local development URLs.
4. Restart Vite after changing environment variables. Authenticated users can publish service offers immediately. Other publications remain pending. In the Supabase SQL editor, review pending rows and approve only appropriate entries using an administrator account:

   ```sql
   select id, title, description, category, location from public.publications where status = 'pending';
   update public.publications set status = 'active' where id = '<reviewed-publication-uuid>';
   ```

   Never grant administrative SQL access to ordinary users. There is currently no in-app way for an author to edit, view or remove a pending submission.

5. To explore example content, remove the environment variables and restart the app. There is intentionally no production seed script.

## Project documentation

- [Implementation plan and codebase assessment](./docs/implementation-plan.md)
- [Implementation progress](./docs/implementation-progress.md)
- [Architecture](./docs/architecture.md) · [Database and policies](./docs/database.md) · [Feature inventory](./docs/features.md)
- [Security and privacy](./docs/security.md) · [Testing](./docs/testing.md) · [Deployment](./docs/deployment.md)
- [WhatsApp integration](./docs/whatsapp-integration.md) · [AI integration](./docs/ai-integration.md)

## Deployment

Deploy this project as a Cloudflare Worker with static assets, not Cloudflare Pages. The persistent `wrangler.jsonc` config points Workers at `./dist` and sets `not_found_handling` to `single-page-application`, so direct visits and refreshes on React routes (such as `/perfil`, `/oferecer-servico`, and `/publicacao/<id>`) serve the app shell. Do not add a catch-all SPA rule to `public/_redirects`; Workers' native SPA routing handles it, and the old fallback causes an invalid redirect loop.

For a local deployment, run `npm run build` followed by `npx wrangler deploy`. For a Git-connected Cloudflare Workers build, use `npm run build` as the build command and `npx wrangler deploy` as the deploy command. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as build environment variables so Vite includes them in the generated app. Configure the deployed origin and the `/perfil` and `/oferecer-servico` redirects in Supabase Auth URL Configuration; retain the Supabase OAuth callback URL in your Google OAuth client. A Cloudflare-provided domain is sufficient. HTTPS is required for OAuth and service workers.

Set up database backups and test restoration before storing any real data. Plan retention for backups as well as the live database; the cleanup job cannot remove audit records from existing backups. Review the IP collection and retention with LGPD counsel and provide an appropriate privacy policy before launch. Consult the current Supabase and Cloudflare free-tier limits, retention rules, quotas and inactivity policies; limits can change, and free tiers are not a guarantee of availability or zero future cost.

## PWA manual checklist

Run `npm run build && npm run preview` and use a supported browser on localhost or HTTPS. Visit once online, wait for the service worker to install, then test a reload offline. When an updated service worker is waiting, use **Atualizar agora** to activate it and confirm the page reloads once. On Android Chrome, use the offered install action where available. On iOS Safari, use Share → Add to Home Screen. Check launch, navigation, safe areas and offline behavior on actual devices before claiming native installation support. Physical devices have not been tested.

## Important limitations

- General search currently filters at most the latest 100 public rows plus featured and directly opened listings in the browser. The service category loads additional pages on demand, but its text search only searches loaded pages. There is no server-side text search, typo matching, advanced filters or matching notifications.
- No production business/producer profiles, contacts outside the optional service WhatsApp number, uploads, payments, reservations, rides workflow, polls, event dates/calendar, reports, notification system, account management, export/deletion or moderation dashboard are implemented. The notifications screen explicitly says so. Example images are cropped from the supplied design references and are used only by the fictional examples.
- Municipality scoping is not complete: submissions default to Ponto Chique and public queries currently span municipalities. Do not add municipalities until isolation is implemented and tested.
- No server-enforced rate limiting or spam prevention, admin roles, upload policies, formal audit logs, or comprehensive Supabase security tests exist. The focused ratings policy test uses mocked auth in local PostgreSQL. Anonymous browsing exposes publication text and approximate locations by design. Review content and privacy safeguards before enabling public use.
- Ratings have no verified-customer checks, review moderation or coordinated-fraud/Sybil protection; multiple accounts can manipulate results. Do not rely on the ranking for consequential decisions or enable public ratings before establishing moderation and anti-abuse controls. Ratings are attached to a listing, so a new listing starts without its predecessor's ratings.
- A privacy policy, terms of use, LGPD review, administrator verification of official contact information, recovery/backup procedures and an operational moderation process are still required. The city-information page cites official sources; it does not supply official contact details.
- Installation icons are basic; maskable icons, Apple touch icons, dark mode and comprehensive offline/update testing are not yet complete. Font loading uses Google Fonts with system fallbacks.
