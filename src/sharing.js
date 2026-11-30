import { normalizeWhatsApp } from './data.js';

export function createPublicationUrl(origin, id) {
  return new URL(`/publicacao/${encodeURIComponent(id)}`, origin).toString();
}

export function createDiscoveryUrl(origin, { query = '', category = '', location = '', urgency = '', createdAfter = '', path = '/explorar' } = {}) {
  const url = new URL(path === '/pedidos' ? '/pedidos' : '/explorar', origin);
  if (query.trim()) url.searchParams.set('q', query.trim());
  if (category) url.searchParams.set('categoria', category);
  if (location.trim()) url.searchParams.set('local', location.trim());
  if (urgency) url.searchParams.set('urgencia', urgency);
  if (createdAfter) url.searchParams.set('desde', createdAfter);
  return url.toString();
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
