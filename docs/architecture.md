# Architecture

## Runtime shape

```text
Browser (React/Vite static SPA + PWA)
  ├─ Cloudflare Worker static assets from dist/
  │    └─ native SPA fallback serves index.html for application routes
  └─ Supabase Auth and PostgREST (direct browser requests)
       └─ PostgreSQL tables, RLS policies, views, and scheduled cleanup
```

There is no application API hosted by the Worker. All privileged data access must therefore be enforced by Supabase grants and row-level security. The Supabase publishable/anon key is embedded at Vite build time and is not a secret.

## Source layout

- `src/main.jsx`: single React app, custom History API navigation, page sections, Supabase data loading, OAuth, and publication/rating/favorite actions.
- `src/data.js`: categories, demo listings, accent-insensitive in-memory filtering, validation, and Brazilian WhatsApp number normalization.
- `src/ratings.js`: rateable-listing checks, Bayesian-style ranking, and demo summaries.
- `src/storage.js`: guarded browser storage access and publication-draft restoration.
- `src/sharing.js`: canonical in-app publication links and validated WhatsApp click-to-chat URLs.
- `src/supabase.js`: optional browser Supabase client initialized from Vite environment variables.
- `public/`: icons, manifest, static images, and service worker.
- `supabase/migrations/`: ordered Postgres schema and policy changes.

The route state is local to `main.jsx`; route content is selected from `window.location.pathname`. Cloudflare Workers' native SPA handling provides the app shell for direct navigation and refreshes.

## Important boundaries

- Demo data is browser-local and must remain distinct from real Supabase records.
- Listing text is rendered through React; do not introduce raw HTML rendering for user content.
- The service worker caches the app shell, build assets, and static images only. Supabase API and auth requests are excluded.
- If an updated worker is waiting, the app offers an explicit update action; activation reloads the page after the new worker takes control.
- No real image upload, server-side search, role management, moderation UI, or application API exists yet.
- Publications have a municipality foreign key, but frontend reads are not municipality-scoped. Do not add a municipality until scoping and authorization are implemented.
