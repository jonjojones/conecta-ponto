# Conecta Ponto

A mobile-first community bulletin board ("mural") for Ponto Chique, MG, built with React, Vite, Supabase and Cloudflare Workers. Residents post what they need or offer; others contact them by WhatsApp or reply in the app. All user-facing content is in Brazilian Portuguese.

**Status: prototype, not ready for public launch.** The mural, publishing, replies and CPF registration are implemented, but moderation, privacy, security and operational requirements remain. Do not use it to collect real residents' information until the limitations below are addressed and independently reviewed.

## How it works

- React and Vite provide a static, mobile-first app with three tabs: **Mural** (newest posts, five category chips, search behind a header icon), **Publicar** (kind → category → short form) and **Meus** (replies received, my posts and replies, account). See [docs/features.md](./docs/features.md).
- Supabase provides PostgreSQL and Google sign-in. Posts are *Preciso*, *Vendo/Ofereço* or *Aviso* in one of five categories (Vendas, Serviços, Trabalho, Caronas, Avisos), can carry up to three photos, go live immediately and stay 30 days (authors can renew). Residents can report posts; three reports hide a post until a moderator reviews it at `/moderar`. Replies are private to the replier and the author, who gets an in-app notification. Authors close their own posts. Publishing and replying require the account to register a CPF once: it must have valid check digits and may belong to only one account. Only a keyed hash is stored, never the number. This blocks duplicate accounts with the same CPF but does not prove identity: anyone can type a valid CPF that is not theirs.
- WhatsApp numbers are optional and only public when the author or replier types one in. Cards show "Chamar no WhatsApp" with a prepared message when a number exists; otherwise "Responder aqui".
- Service-offer submission records the account ID, publication ID, time and the IP reported by the `CF-Connecting-IP` request header in a private, RLS-protected table. A `pg_cron` job removes records at 30 days, checked every minute. Missing or invalid IP headers reject the submission and roll it back. The header is an **unverified network-reported value**, not proof of identity: proxy behavior can change and client-controlled forwarding headers may be spoofed. Verify the actual gateway overwrites this header and test missing/spoofed values in your own Supabase deployment before relying on the log. Do not use the reported IP as the sole basis for sanctions. Administrative access is through the SQL editor; clients cannot read the log.
- In development without credentials, the app runs a browser-local demo with fictional posts. Posts, replies and the CPF step work but stay in that browser; typed WhatsApp numbers and CPFs are not stored. Production builds require Supabase configuration and never include demo posts.
- A service worker caches the application shell and requested same-origin static images. It does not cache Supabase responses. Drafts are stored on the current device; do not put sensitive information in drafts.
- Remaining work includes push notifications, rate limiting, deleting photo files of removed posts, account data lifecycle, tenant isolation and security/integration testing before launch.

## Run locally

Requirements: Node.js 20.19+ or 22.12+ and npm.

```sh
npm install
npm run dev
```

Open the address printed by Vite. Without environment variables, the app runs in demonstration mode with fictional posts; everything you do stays in that browser.

```sh
npm test
npm run build
npm run preview
```

The unit tests use Node's built-in test runner. The SQL tests in `supabase/tests/` run against a **fresh, disposable PostgreSQL database** with the `pg_cron` and `pg_trgm` extensions, as a superuser; see [docs/testing.md](./docs/testing.md). They are not a substitute for testing against a real Supabase project.

## Supabase setup

1. Create a Supabase project and run every file in `supabase/migrations/` in filename order. `202612220001_auto_approve_and_cpf.sql` publishes any posts still waiting for approval, and `202612220002_bulletin_board.sql` moves existing posts into the five categories, and `202612220003_photos_expiry_reports.sql` creates the `post-photos` Storage bucket and gives existing offers and notices at least two more weeks before they expire.
2. Copy `.env.example` to `.env.local` and fill in the project URL and publishable/anon key from the project's API settings. Never put the service-role key in the frontend. Set `VITE_SITE_URL` to the public address so WhatsApp link previews can load `og.png`.
3. Configure Google as an auth provider in Supabase and set up Google OAuth credentials. Add the Supabase callback URL shown by the provider configuration to Google. In Supabase URL Configuration, set the site URL and allow the deployed and local app redirect URLs, including `/`, `/publicar`, `/meus` and `/p/*`.
4. Restart Vite after changing environment variables. Signed-in users with a registered CPF can publish immediately. To let someone review reports at `/moderar`, add their account in the SQL editor:

   ```sql
   insert into private.moderators (user_id) values ('<user-uuid>');
   ```

   Never grant administrative SQL access to ordinary users. Posts cannot be edited after publishing. A user who needs to correct a registered CPF must be handled by an administrator (`delete from private.user_cpf where user_id = '<user-uuid>';`, after which they register again).

5. To explore example content, remove the environment variables and restart the development server. Production builds require both Supabase variables and never include demo listings. There is intentionally no production seed script.

## Project documentation

- [Implementation plan and codebase assessment](./docs/implementation-plan.md)
- [Implementation progress](./docs/implementation-progress.md)
- [Architecture](./docs/architecture.md) · [Database and policies](./docs/database.md) · [Feature inventory](./docs/features.md)
- [Security and privacy](./docs/security.md) · [Testing](./docs/testing.md) · [Deployment](./docs/deployment.md)
- [WhatsApp integration](./docs/whatsapp-integration.md) · [AI integration](./docs/ai-integration.md)

## Deployment

Deploy this project as a Cloudflare Worker with static assets, not Cloudflare Pages. The persistent `wrangler.jsonc` config points Workers at `./dist` and sets `not_found_handling` to `single-page-application`, so direct visits and refreshes on React routes (such as `/meus`, `/publicar` and `/p/<id>`) serve the app shell. Do not add a catch-all SPA rule to `public/_redirects`; Workers' native SPA routing handles it, and the old fallback causes an invalid redirect loop.

For a local deployment, run `npm run build` followed by `npx wrangler deploy`. For a Git-connected Cloudflare Workers build, use `npm run build` as the build command and `npx wrangler deploy` as the deploy command. Production settings (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_SITE_URL`) are committed in `.env.production`, which Vite reads during `npm run build`; build variables set in Cloudflare override them. These values are public by design. Never add the service-role key. Production builds without the Supabase values show a configuration error rather than fictional content. Configure the deployed origin (currently `https://conecta-ponto.brasil-legal-projeto.workers.dev`) as the Site URL and `<origin>/**` as a redirect URL in Supabase Auth URL Configuration; retain the Supabase OAuth callback URL in your Google OAuth client. A Cloudflare-provided domain is sufficient. HTTPS is required for OAuth and service workers.

Set up database backups and test restoration before storing any real data. Plan retention for backups as well as the live database; the cleanup job cannot remove audit records from existing backups. Review the IP collection and retention with LGPD counsel and provide an appropriate privacy policy before launch. Consult the current Supabase and Cloudflare free-tier limits, retention rules, quotas and inactivity policies; limits can change, and free tiers are not a guarantee of availability or zero future cost.

## PWA manual checklist

Run `npm run build && npm run preview` and use a supported browser on localhost or HTTPS. Visit once online, wait for the service worker to install, then test a reload offline. When an updated service worker is waiting, use **Atualizar** to activate it and confirm the page reloads once. On Android Chrome, use the offered install action where available. On iOS Safari, use Share → Add to Home Screen. Check launch, navigation, safe areas and offline behavior on actual devices before claiming native installation support. Physical devices have not been tested.

## Important limitations

- Search covers title, details and location, is accent-insensitive and expands a few common words. There is no typo tolerance. The client uses Ponto Chique's fixed municipality ID; database-enforced tenant isolation is not implemented.
- Every post expires after 30 days unless renewed. Notifications are in-app only. Posts cannot be edited after publishing. Photo files are not deleted automatically when a post is removed.
- No business profiles, payments, event dates or account export/deletion are implemented.
- Municipality selection is not implemented and general publication RLS is not tenant-isolated. Search screens and direct detail queries select Ponto Chique, but public database access does not enforce municipality membership. Do not add municipalities until isolation is implemented and tested.
- No server-enforced rate limiting or spam prevention, admin roles or comprehensive Supabase security tests exist. Anonymous browsing exposes public post text and approximate locations by design.
- A privacy policy, terms of use, LGPD review, administrator verification of official contact information, recovery/backup procedures and an operational moderation process are still required. The city-information page cites official sources; it does not supply official contact details.
- Installation icons are basic; maskable icons, Apple touch icons, dark mode and comprehensive offline/update testing are not yet complete. Font loading uses Google Fonts with system fallbacks.
