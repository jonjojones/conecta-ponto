# WhatsApp integration

## Current behavior

- `normalizeWhatsApp` accepts 10–11 Brazilian local digits or an already country-prefixed `55` number and returns digits-only E.164-style input for `wa.me`.
- A service provider can opt in to displaying a WhatsApp number. Database constraints restrict it to service offers and digits in the expected Brazilian length.
- `createWhatsAppUrl` validates the number and URL-encodes the contextual message. Invalid or absent numbers do not produce a contact link.
- A listing can be shared via Web Share where available, with clipboard fallback. Local-only demo publications cannot be shared.

## Boundaries and future work

The current integration is click-to-chat only; it does not send messages or use the WhatsApp Business Platform. The provider must initiate and send the message. Do not add unofficial automation, group messaging, or scraping.

Future request-response, order-summary, promotion, and event messages should reuse the tested URL builder and disclose when a number will be public. Consider stricter telephone validation and per-entity contact preferences before expanding contact actions.
