# WhatsApp integration

## Current behavior

- `normalizeWhatsApp` accepts 10–11 Brazilian local digits or an already country-prefixed `55` number and returns digits-only E.164-style input for `wa.me`.
- A service provider can opt in to displaying a WhatsApp number. Database constraints restrict it to service offers and digits in the expected Brazilian length.
- `createWhatsAppUrl` validates the number and URL-encodes the contextual message. Invalid or absent numbers do not produce a contact link.
- Request owners can contact an opted-in respondent, and residents can respond to a request with an optional WhatsApp number. Publication links and URL-backed discovery filters can be shared via Web Share where available, with clipboard fallback. Local-only demo content cannot be shared as real content.

## Boundaries and future work

The integration remains click-to-chat only; it does not send messages or use the WhatsApp Business Platform. The provider must initiate and send each message. Do not add unofficial automation, group messaging, or scraping. Continue disclosing when a number will be public; consider stricter telephone validation before expanding contact actions.
