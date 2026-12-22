# Security and privacy assessment

## Existing safeguards

- The Supabase client uses only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; `.env` and `.env.local` are ignored by Git. Never place a service-role key in the browser or a `VITE_` variable.
- RLS and restrictive grants scope favorites and individual ratings to the authenticated user. Publication inserts constrain authorship and status, and authors can read their own non-public records. Publishing, responding and rating require a registered CPF, enforced by database triggers. Community RPCs enforce request ownership, reject responses from request authors, prevent duplicate active responses, and limit response reads to request participants.
- Notification reads and updates are recipient-scoped. Anonymous users can obtain only aggregate response counts, not private response messages or contact numbers.
- The private service audit schema/table revoke access from `public`, `anon`, and `authenticated`; security-definer trigger functions set an empty search path and are not executable by client roles.
- React renders content as text, not raw HTML. The service worker does not cache Supabase API or auth responses.
- Draft and demo information is stored locally, not sent to Supabase. Request and publication WhatsApp numbers are optional and public only after explicit consent. Response numbers are visible only to the responder and request author under the participant-only response policy.

## Remaining risks and required decisions

1. **Reported IP is not verified identity.** The service-offer trigger trusts a `cf-connecting-ip` request-header value, but the browser calls Supabase directly. Verify the exact gateway behavior and prove that client-supplied values are overwritten before relying on the value. Treat this as untrusted data and not as a sanction/rate-limit basis. A trusted server-side submission boundary or removal of this collection may be needed.
2. **No abuse controls.** There is no server-enforced rate limiting, spam defense, report flow, moderation queue, or admin-role model. All publications go live immediately and can be abused.
3. **No tenant isolation.** The current client passes the Ponto Chique municipality ID to discovery and request workflows, but public RLS does not enforce municipality membership and the search RPC accepts a municipality argument. Do not add another municipality until reads, writes, operator access, and tests enforce the intended boundaries.
4. **No user data lifecycle.** Account deletion/export, retention rules for publications/backups, privacy preferences, privacy notice, and LGPD review are incomplete.
5. **No media policy.** There is no upload feature or storage bucket policy. Define authorization, type/size limits, image metadata handling, deletion, and public/private access before enabling uploads.
6. **Public listing content.** Active listing text, approximate location, and opted-in contact numbers are intentionally public. Keep exact residential addresses and non-consensual contact data out of public content.
7. **Community moderation.** Requests publish immediately and can contain user text and public contact details. There is no report flow or moderation UI; monitor and define removal/escalation procedures before public launch.
8. **Operations.** Backups, restore drills, monitoring, dependency maintenance, security headers, and incident procedures need review before public launch.
9. **CPF is not identity verification.** The CPF check only enforces valid check digits and one account per CPF. Anyone can register a valid CPF that is not theirs, and that blocks the real owner until an administrator intervenes. CPFs are stored as a keyed SHA-256 hash; because there are only about 10⁹ possible CPFs, anyone who obtains both `private.user_cpf` and `private.cpf_hash_key` can recover them by brute force. Collecting CPFs needs an LGPD legal basis and must be covered by the privacy notice.

The community migrations and database flow tests have not been executed in this environment, and no production endpoint or database was tested. This document is a defensive codebase review, not a penetration test or legal opinion.
