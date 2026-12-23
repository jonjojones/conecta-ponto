import { categoryById, formatPrice, postTag, rideSummary } from './data.js';

// What a shared post link shows in WhatsApp (and Facebook, Telegram...): its title, price, a short
// description and its first photo. Used by the Worker (worker/index.js), which writes these into
// the page's <meta> tags for /p/<id> links; link previews do not run the app's JavaScript.

const DESCRIPTION_LENGTH = 160;

function shorten(text, length) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= length) return clean;
  const cut = clean.slice(0, length - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > length * 0.6 ? cut.slice(0, space) : cut).replace(/[\s.,;:!?-]+$/, '')}…`;
}

// post: a row of public.publications (title, description, category, type, location, price, photos,
// and for rides ride_date, ride_destination, ride_seats).
// photoUrl(path) gives a photo's public address; origin is the site's address.
export function shareMeta(post, { origin, photoUrl }) {
  const price = post.price != null && post.price !== '' ? formatPrice(post.price) : '';
  const title = shorten(price ? `${post.title} · ${price}` : post.title, 90);
  const where = post.location || 'Ponto Chique';
  // A ride leads with its trip, with a fixed date: previews are cached and read on other days.
  const ride = rideSummary(post, undefined, { fixedDate: true });
  const lead = (ride.length ? [postTag(post), ...ride] : [postTag(post), categoryById(post.category)?.name, where]).filter(Boolean).join(' · ');
  const description = shorten(`${lead} — ${post.description || ''}`, DESCRIPTION_LENGTH);
  const photo = (post.photos || [])[0];
  return {
    title,
    description,
    image: photo ? photoUrl(photo) : `${origin}/og.png`,
    // The site's own drawing has a known size; photos vary.
    imageSize: photo ? null : { width: 1200, height: 630 },
    imageAlt: photo ? post.title : 'Desenho da praça, da Igreja Matriz de Sant’Ana e do Rio São Francisco',
    url: `${origin}/p/${post.id}`
  };
}

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
