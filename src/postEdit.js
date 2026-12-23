import { formatPhone } from './business.js';
import { kindOf, normalizeWhatsApp, parsePrice, takesPrice, takesRide, tidyDestination } from './data.js';

// Editing a post: its kind and category stay; the rest can be corrected.

// The form, filled with what the post says now.
export function postToEditForm(post) {
  const price = post.price == null ? '' : Number.isInteger(Number(post.price)) ? String(Number(post.price)) : Number(post.price).toFixed(2).replace('.', ',');
  return {
    kind: kindOf(post),
    category: post.category,
    title: post.title || '',
    description: post.description || '',
    location: post.location || '',
    price,
    // The demo keeps only "demo" instead of a number; nothing to show then.
    whatsapp: post.contact_whatsapp && post.contact_whatsapp !== 'demo' ? formatPhone(post.contact_whatsapp) : '',
    rideDestination: post.ride_destination || '',
    rideDate: post.ride_date || '',
    rideSeats: post.ride_seats ? String(post.ride_seats) : ''
  };
}

// What edit_post receives. Call after validatePost(form) found nothing.
export function toEditRpc(post, form) {
  return {
    p_post_id: post.id,
    p_title: form.title.trim(),
    p_description: form.description.trim(),
    p_location: form.location.trim(),
    p_price: takesPrice(kindOf(post), post.category) && form.price.trim() ? parsePrice(form.price) : null,
    p_contact_whatsapp: form.whatsapp.trim() ? normalizeWhatsApp(form.whatsapp) : null,
    ...(takesRide(kindOf(post), post.category)
      ? { p_ride_date: form.rideDate, p_ride_destination: tidyDestination(form.rideDestination), p_ride_seats: form.rideSeats ? Number(form.rideSeats) : null }
      : { p_ride_date: null, p_ride_destination: null, p_ride_seats: null })
  };
}
