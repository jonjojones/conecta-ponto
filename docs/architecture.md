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

- `src/main.jsx`: app shell — History API routing (including redirects from old addresses), header with expandable search, bottom navigation, session, CPF status and unread-reply badge.
- `src/pages/`: `Mural.jsx` (sketch header, feed, category chips, search results), `Post.jsx` (photos, details, contact, replies, closing, renewing, reporting), `Publish.jsx` (three-step publishing with photos), `Mine.jsx` (replies received, my posts and replies, account), `Moderate.jsx` (reports queue), `City.jsx`.
- `src/Sketch.jsx`: the hand-drawn SVG of the square, the Matriz and the river, used on the mural and the city page.
- `src/photos.js`: shrinking photos in the browser before upload.
- `src/ui.jsx`: post card, kind tag, WhatsApp/reply button, CPF step, empty state.
- `src/api.js`: the only module that talks to Supabase; also provides a browser-local demo backend with the same functions.
- `src/data.js`: the five categories, post kinds, demo posts, search terms, validation, price parsing, time-ago text, WhatsApp and CPF helpers.
- `src/storage.js`: guarded browser storage and the post draft.
- `src/sharing.js`: post links and WhatsApp click-to-chat/share URLs.
- `src/supabase.js`: optional browser Supabase client from Vite environment variables.
- `public/`: icons, manifest, static images and service worker.
- `supabase/migrations/`: ordered Postgres schema and policy changes.

## Important boundaries

- Fictional demo data is available only in development when Supabase is not configured. A production build without both Supabase variables shows a configuration error and no fictional listings.
- Listing text is rendered through React; do not introduce raw HTML rendering for user content.
- The service worker caches the app shell, build assets, and static images only. Supabase API and auth requests are excluded.
- If an updated worker is waiting, the app offers an explicit update action; activation reloads the page after the new worker takes control.
- Supabase RPCs provide the newest-first mural (`mural_posts`), request creation, replies on any post, closing and renewing posts, photos, reports and moderation, CPF registration, request expiry and expiry reminders. Persistent in-app notifications are stored in Supabase; push/email delivery is not implemented. There is no application API hosted by the Worker.
- Photos upload straight from the browser to Supabase Storage (bucket `post-photos`, public read, 1 MB and JPEG/WebP only, writes limited to the user's own folder and to accounts with a CPF), then `set_post_photos` attaches them to the post.
- The only role is moderator (`private.moderators`), checked by `is_moderator`, `moderation_queue` and `moderate_post`. There is no event-date model.
- The client currently uses Ponto Chique's municipality ID for discovery and request workflows. RLS does not enforce municipality membership or tenant isolation; do not add another municipality until this is implemented and tested.
