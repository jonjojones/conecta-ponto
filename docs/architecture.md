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

- `src/main.jsx`: single React app, custom History API navigation, dashboard/discovery/community/publishing views, Supabase data loading, OAuth, and request/publication/rating/favorite actions.
- `src/data.js`: categories, development-only demo listings, accent-insensitive local filtering, search-term aliases, validation, and Brazilian WhatsApp number normalization.
- `src/ratings.js`: rateable-listing checks, Bayesian-style ranking, and demo summaries.
- `src/storage.js`: guarded browser storage access and publication-draft restoration.
- `src/sharing.js`: canonical in-app publication links and validated WhatsApp click-to-chat URLs.
- `src/supabase.js`: optional browser Supabase client initialized from Vite environment variables.
- `public/`: icons, manifest, static images, and service worker.
- `supabase/migrations/`: ordered Postgres schema and policy changes.

The route state is local to `main.jsx`; route content is selected from `window.location.pathname`. Cloudflare Workers' native SPA handling provides the app shell for direct navigation and refreshes.

## Important boundaries

- Fictional demo data is available only in development when Supabase is not configured. A production build without both Supabase variables shows a configuration error and no fictional listings.
- Listing text is rendered through React; do not introduce raw HTML rendering for user content.
- The service worker caches the app shell, build assets, and static images only. Supabase API and auth requests are excluded.
- If an updated worker is waiting, the app offers an explicit update action; activation reloads the page after the new worker takes control.
- Supabase RPCs provide paginated accent-insensitive municipality-filtered discovery and guarded community-request creation, editing, responses, status changes, and expiry. Persistent in-app notifications are stored in Supabase; push/email delivery is not implemented. There is no application API hosted by the Worker.
- No real image upload, role management, moderation UI, or event-date model exists yet.
- The client currently uses Ponto Chique's municipality ID for discovery and request workflows. RLS does not enforce municipality membership or tenant isolation; do not add another municipality until this is implemented and tested.
