import { normalizeWhatsApp } from './data.js';

export function createPublicationUrl(origin, id) {
  return new URL(`/publicacao/${encodeURIComponent(id)}`, origin).toString();
}

export function createWhatsAppUrl(phone, message) {
  if (typeof phone !== 'string') return null;
  const normalized = normalizeWhatsApp(phone);
  if (!normalized || typeof message !== 'string') return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
