# Feature inventory

## Connected functionality

- The home route (`/`) presents community requests, promotions, events, jobs, notices, rated businesses/services and recent activity from available records, with useful empty states.
- Unified discovery (`/explorar`) searches businesses, independent services, products, rural producers, promotions, jobs, classifieds, events, notices, and community publications through a paginated Supabase RPC. Search is accent-insensitive, expands common Portuguese terms, and supports category and locality filters. Request discovery (`/pedidos`) adds urgency/date filters and shareable URL-backed search state.
- The community route (`/comunidade`) presents recent requests and publications with category filters.
- Authenticated users can create, edit, close, resolve, renew, and expire community requests, respond once to another resident's open request, withdraw a response, and opt in to sharing a Brazilian WhatsApp number. Responses are private to request participants, with public response counts.
- Request owners receive in-app notifications for responses, status changes, and expiry; active responders receive status/renewal/expiry notifications. `/notificacoes` is recipient-scoped and supports marking notifications read.
- `/respostas` lists a resident's own responses and supports withdrawal. Request owners can view responses and contact a responder through WhatsApp when the responder explicitly opted in.
- The publishing hub (`/publicar`) links to request, service, commerce, product, producer, promotion, employment, classified, event and notice forms.
- All publications are active immediately; owners can find their submissions in `/perfil`. Publishing, responding to requests and rating require a registered CPF (valid check digits, one account per CPF), collected in-app on first use and shown in `/perfil/configuracoes`.
- Public content can be opened and refreshed through `/publicacao/<id>`. Available WhatsApp links include contextual messages and require a valid, opted-in number.
- The home route presents live requests, rated local businesses/services, and community activity with useful empty states. Five-item mobile navigation connects Início, Explorar, Publicar, Comunidade and Perfil.
- Google sign-in, user-scoped favorites and ratings, the PWA shell, and explicit local-only demo interactions remain available.

## Partial, placeholder, or absent

- Requests have no push/email notifications, provider matching, moderation or reporting. WhatsApp contact is contextual and only available when the relevant participant opts in and supplies a valid number.
- General publications have no in-app edit/withdrawal workflow, report flow or moderation queue.
- Businesses, independent professionals and rural producers are discoverable as publications, not dedicated profiles, claims or storefronts.
- Promotions, events, jobs and classifieds use the shared publication model. There are no event dates/calendar, dedicated job application flow, catalog, inventory, payments, reservations or rides coordination.
- Notifications are in-app only; there are no push/email alerts or category subscriptions. Demo interactions are browser-local only.
- Discovery has no typo matching or search suggestions. The UI currently fixes the municipality to Ponto Chique; the database does not enforce municipality membership or tenant isolation.
- No production AI integration, media uploads, analytics or crawler-readable per-record Open Graph metadata.
- Municipality selection and RLS-enforced tenant isolation are not implemented. Current searches explicitly filter to Ponto Chique.

See [implementation-plan.md](./implementation-plan.md) for phase status and [security.md](./security.md) for launch limitations.
