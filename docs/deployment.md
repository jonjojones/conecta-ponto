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

For Git-connected Workers Builds, use `npm run build` as the build command and `npx wrangler deploy` as the deploy command. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as build-time variables because Vite embeds them into static output. Do not configure a service-role key in the build or Worker.

## Supabase and OAuth

Apply migrations in filename order. Configure the deployed site origin and the app's `/perfil` and `/oferecer-servico` return URLs in Supabase Auth URL Configuration. Configure Google's OAuth client with the Supabase callback URL provided by Supabase. Use HTTPS for OAuth and service-worker behavior.

## Post-deploy checks

- Open and refresh `/`, `/explorar`, `/publicar`, `/oferecer-servico`, `/perfil`, `/favoritos`, `/notificacoes`, `/nossa-cidade`, and a `/publicacao/<id>` URL directly.
- Confirm public app assets load and that Supabase API/auth responses are not cached by the service worker.
- Test online install/update and offline shell behavior in supported browsers.
- Verify the actual network-header provenance used by the service-offer audit before allowing real submissions.
- Configure backups and verify a restore before storing real resident data.
