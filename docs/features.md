# Feature inventory

## Connected functionality

- Browse active publications, search loaded records, and filter by existing categories.
- Open a publication detail route and share its public URL.
- Sign in with Google through Supabase.
- Submit publications; standard submissions await moderation, while eligible authenticated service offers publish immediately.
- Save/remove per-account favorites and submit/update/remove ratings for eligible public offers.
- Publish and rate fictional examples locally in demo mode; no demo record is sent to Supabase.
- Use a service provider's WhatsApp only when the provider explicitly chose to publish a valid number.
- Install the PWA and access cached app-shell/static assets offline.

## Partial, placeholder, or absent

- Search is client-side over the latest 100 general rows; service browsing pages additional rows, but search does not query the full database.
- Notifications, event interest, and demo-only publication interactions are not real cross-user backend features.
- No profiles/storefronts, business verification, community-request lifecycle, provider responses, catalog, promotions, media uploads, job workflows, institutional roles, reporting, moderation UI, or account deletion.
- Public pages do not provide crawler-readable per-record Open Graph metadata.
- Municipality selection and query isolation are not implemented.
- There is no AI integration or analytics.

These gaps are deliberate scope boundaries for the phased implementation described in [implementation-plan.md](./implementation-plan.md); do not surface a placeholder as if it were a connected feature.
