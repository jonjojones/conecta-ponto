# Deployment

## Cloudflare Workers static assets

The project deploys as a Cloudflare Worker with static assets using the persistent root `wrangler.jsonc` configuration:

- `assets.directory` is `./dist`.
- `assets.not_found_handling` is `single-page-application`, so direct requests and refreshes for client-side React routes serve the app shell.
- There is no application Worker API. Do not add a catch-all Pages `_redirects` fallback.

Build and deploy:

```sh
npm run build
npx wrangler deploy
```

For Git-connected Workers Builds, use `npm run build` as the build command and `npx wrangler deploy` as the deploy command. Vite embeds `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_SITE_URL` into the static output at build time; they come from the committed `.env.production` (Cloudflare build variables override them). This Worker has only static assets, so Cloudflare's runtime variables do not apply. The live address is `https://conecta-ponto.brasil-legal-projeto.workers.dev`. Do not configure a service-role key in the build or Worker.

## Supabase and OAuth

Apply every migration in `supabase/migrations/` in filename order. The release migration requires `pg_trgm` and `pg_cron`; confirm the scheduled expiry job exists after applying it. `202612220001` publishes posts still waiting for approval, `202612220002` moves existing posts into the five mural categories, and `202612220003` creates the public `post-photos` Storage bucket with its upload policies, schedules the hourly expiry reminder, and sets an expiry on existing offers and notices. `202612220004` removes the service-offer IP log. Confirm the bucket exists in the Storage dashboard afterwards, and add at least one moderator (`insert into private.moderators (user_id) values ('<user-uuid>');`). Set the `VITE_SITE_URL` build variable to the public address so link previews use an absolute image URL. Run the SQL tests only against a fresh disposable database. Configure the deployed site origin and app redirect URLs, including `/`, `/publicar`, `/meus` and `/p/*`, in Supabase Auth URL Configuration. Configure Google's OAuth client with the Supabase callback URL provided by Supabase. Use HTTPS for OAuth and service-worker behavior.

## Post-deploy checks

- Open and refresh `/`, `/publicar`, `/meus`, `/p/<id>` and `/nossa-cidade` directly; confirm old addresses such as `/explorar`, `/perfil` and `/publicacao/<id>` open the matching new screen.
- Verify that all migrations are installed, search RPCs return municipality-filtered pages, requests/responses/notifications persist, response messages are private to participants, only owners change request status, new publications are active immediately, and accounts without a registered CPF cannot publish, respond or rate.
- Confirm public app assets load and that Supabase API/auth responses are not cached by the service worker.
- Test online install/update and offline shell behavior in supported browsers.
- Verify the actual network-header provenance used by the service-offer audit before allowing real submissions.
- Configure backups and verify a restore before storing real resident data.
