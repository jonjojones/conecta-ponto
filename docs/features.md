# Feature inventory

Conecta Ponto is a bulletin board ("mural") for Ponto Chique: residents post what they need or offer, and others contact them by WhatsApp or reply in the app.

## Connected functionality

- **Mural (`/`)**: newest posts first, five category chips (Vendas, Serviços, Trabalho, Caronas, Avisos) and a search that opens from the header icon. Search is accent-insensitive and expands a few common words (for example *carona* also finds *viagem*). Category and search are kept in the URL (`?categoria=`, `?q=`).
- **Local look**: the mural opens with a hand-drawn sketch of Ponto Chique (Praça Santana with its coreto, the Matriz de Senhora Sant'Ana and the Rio São Francisco), a greeting by time of day, and a seasonal line during Folia de Reis (24 Dec–6 Jan) and in July, the month of the patron saint. The sketch is an illustration, not a survey of the real buildings. WhatsApp link previews use `public/og.png`.
- **Posts**: each post is *Preciso* (request), *Vendo/Ofereço* (offer) or *Aviso* (notice), with title, details, up to three photos, optional price on offers, approximate location and an optional WhatsApp number. Posts go live immediately and stay 30 days.
- **Photos**: shrunk on the phone to at most 1280 px JPEG before upload (which also drops camera metadata such as GPS location), stored in the public `post-photos` bucket under the author's folder.
- **Contact**: when the author shared a WhatsApp number, the card shows "Chamar no WhatsApp" with a prepared message. Without a number, people reply in the app; replies are private to the replier and the author, who is notified.
- **Publishing (`/publicar`)**: three steps — kind, category, short form. "Onde?" suggests Centro, Praça Santana, Beira do rio, Zona rural and the rural communities (Bom Jardim, Caraíbas, Chiquinha, Pé da Serra, Repartimento, Russão, São Francisco, São Gregório). The draft (without the WhatsApp number) is kept on the device.
- **Post page (`/p/<id>`)**: photos, full details, WhatsApp contact, sharing to WhatsApp, replying, withdrawing a reply, reporting. The author sees replies, how long the post stays up, can renew it for 30 more days once it is within 7 days of leaving (or after it left), and can close it ("Já resolvi" / "Encerrar").
- **Expiry**: every post leaves the mural after 30 days. Three days before, the author gets a notification in "Meus".
- **Reports (`Denunciar`)**: signed-in residents with a CPF pick a reason (golpe, ofensivo, proibido, repetido, outro) and an optional note. Three reports from different people hide the post until a moderator decides. Authors are told when their post is hidden, restored or removed; they never learn who reported.
- **Moderation (`/moderar`)**: for accounts in `private.moderators`. Lists reported and hidden posts with reasons and notes (not reporters) and offers "manter" or "remover".
- **Meus (`/meus`)**: replies and notices received (with unread badge on the tab), my posts and their state (on the mural, leaving soon, in review, removed), my replies, CPF status and sign-out. Links to the city page (`/nossa-cidade`) and, for moderators, to `/moderar`.
- **CPF**: publishing and replying require registering a CPF once (valid check digits, one account per CPF); enforced by the database.
- **Rules, privacy and terms** (`/regras`, `/privacidade`, `/termos`): plain-Portuguese drafts, linked from the footer, the CPF step, the publish form, the report form and the sign-in screen. The responsible party (`RESPONSIBLE_NAME`) and contact e-mail (`CONTACT_EMAIL`) are set in `src/data.js`. The texts are drafts and need legal review before launch.
- **Old addresses** (`/explorar`, `/comunidade`, `/pedidos`, `/publicacao/<id>`, `/perfil…`, `/respostas`, `/notificacoes`, `/favoritos`, `/oferecer-servico`, `/publicar/…`) still open the matching new screen.
- **Demo**: in development without Supabase settings, fictional posts are shown and everything the visitor does (posts, small copies of photos, replies, reports, CPF confirmation) stays in that browser. The visitor is also the moderator. Typed WhatsApp numbers and CPFs are not stored.

## Removed in the bulletin-board redesign

- Home dashboard, separate Explore/Community/Requests pages, the 10-option publishing menu, ratings and favorites. The database tables for ratings and favorites are kept but unused.

## Not implemented

- Editing a post after publishing.
- Deleting photo files when a post is closed, expires or is removed: the files stay in Storage (at an unguessable address) until deleted from the Supabase dashboard. Photos uploaded for a post that then failed to publish are deleted by the app; if the browser closes mid-way they can remain.
- Blocking an account. A moderator removes posts; banning a person still needs SQL.
- Push or e-mail notifications; notifications are in-app only.
- Tenant isolation for more municipalities; the app is fixed to Ponto Chique.

See [security.md](./security.md) for launch limitations.
