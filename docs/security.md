# Security and privacy assessment

## Existing safeguards

- The Supabase client uses only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; `.env` and `.env.local` are ignored by Git. Never place a service-role key in the browser or a `VITE_` variable.
- RLS and restrictive grants scope favorites and individual ratings to the authenticated user. Publication inserts constrain authorship and status. Rating policy tests check self-rating, hidden/expired targets, and visibility.
- The private service audit schema/table revoke access from `public`, `anon`, and `authenticated`; security-definer trigger functions set an empty search path and are not executable by client roles.
- React renders content as text, not raw HTML. The service worker does not cache Supabase API or auth responses.
- Draft and demo information is stored locally, not sent to Supabase, and the service offer's WhatsApp field is optional and explicitly disclosed as public.

## Remaining risks and required decisions

1. **Reported IP is not verified identity.** The service-offer trigger trusts a `cf-connecting-ip` request-header value, but the browser calls Supabase directly. Verify the exact gateway behavior and prove that client-supplied values are overwritten before relying on the value. Treat this as untrusted data and not as a sanction/rate-limit basis. A trusted server-side submission boundary or removal of this collection may be needed.
2. **No abuse controls.** There is no server-enforced rate limiting, spam defense, report flow, moderation queue, or admin-role model. Public content and immediate service offers can be abused.
3. **No municipality isolation.** Publication rows carry a municipality ID, but public client queries are not scoped. Do not insert another municipality until reads, writes, admin access, and tests are scoped.
4. **No user data lifecycle.** Account deletion/export, retention rules for publications/backups, privacy preferences, privacy notice, and LGPD review are incomplete.
5. **No media policy.** There is no upload feature or storage bucket policy. Define authorization, type/size limits, image metadata handling, deletion, and public/private access before enabling uploads.
6. **Public listing content.** Active listing text, approximate location, and opted-in contact numbers are intentionally public. Keep exact residential addresses and non-consensual contact data out of public content.
7. **Operations.** Backups, restore drills, monitoring, dependency maintenance, security headers, and incident procedures need review before public launch.

No production endpoint or database was tested in this assessment. This document is a defensive codebase review, not a penetration test or legal opinion.
