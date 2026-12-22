import { normalizeWhatsApp } from './data.js';

export function createPostUrl(origin, id) {
  return new URL(`/p/${encodeURIComponent(id)}`, origin).toString();
}

export function createWhatsAppUrl(phone, message) {
  if (typeof phone !== 'string') return null;
  const normalized = normalizeWhatsApp(phone);
  if (!normalized || typeof message !== 'string') return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function createWhatsAppShareUrl(message) {
  if (typeof message !== 'string' || !message.trim()) return null;
  return `https://wa.me/?text=${encodeURIComponent(message.trim())}`;
}
