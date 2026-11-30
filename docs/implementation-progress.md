# Implementation progress

## Phase 1 — Foundation

**Status: completed for the bounded foundation scope; not a production-readiness sign-off.**

- Assessed the React/Vite, Supabase, Cloudflare Workers, migration, test, and PWA implementation; documented present, partial, missing, and risk areas in `implementation-plan.md`.
- Added guarded browser-storage operations and shape-checked saved publication drafts. Storage failures are returned and surfaced instead of escaping from render/effects.
- Centralized publication URL and validated WhatsApp click-to-chat URL construction, retaining the existing route and optional public-contact behavior.
- Added user-triggered activation of an installed service-worker update. Existing API/auth cache exclusions remain intact.
- Added focused unit tests for draft restoration and link helpers. No database schema changes or new dependencies were needed.
- Documented the current architecture, database/policies, features, WhatsApp behavior, AI non-implementation, security/privacy gaps, deployment, and testing setup.

### Verification

- `npm test`: 12 tests passed.
- `npm run build`: passed; Vite reports the existing advisory that the main minified JavaScript chunk exceeds 500 kB.
- SQL policy tests were not run because they require a fresh disposable PostgreSQL database and the service-offer test waits for scheduled cleanup.
- No live Cloudflare deployment, hosted Supabase, mobile browser, or accessibility audit was performed.

### Remaining before Phase 2

Municipality-scoped queries, server-side search/pagination, trusted service-submission header provenance, server-side abuse controls, real moderation/roles, account data lifecycle, media upload policy, and comprehensive integration/accessibility testing remain open. The app must not be treated as ready for real resident data until the risks in `security.md` are reviewed and addressed.
