import { categories } from './data.js';

const EMPTY_DRAFT = Object.freeze({
  title: '',
  description: '',
  category: '',
  type: 'oferta',
  location: ''
});
const DRAFT_FIELDS = Object.keys(EMPTY_DRAFT);
const PUBLICATION_TYPES = new Set(['oferta', 'pedido', 'anuncio']);
const CATEGORY_IDS = new Set(categories.map(category => category.id));
const EMPTY_REQUEST_DRAFT = Object.freeze({
  title: '',
  description: '',
  category: '',
  location: '',
  urgency: 'normal',
  budget: '',
  preferredAt: '',
  expirationDays: '30',
  preferredContact: 'responses',
  shareWhatsApp: false,
  whatsapp: ''
});
const REQUEST_DRAFT_FIELDS = Object.keys(EMPTY_REQUEST_DRAFT).filter(field => field !== 'whatsapp');
const REQUIRED_REQUEST_DRAFT_FIELDS = REQUEST_DRAFT_FIELDS.filter(field => !['preferredAt', 'expirationDays'].includes(field));

export function readLocalValue(key, storage) {
  try {
    return { value: (storage ?? globalThis.localStorage).getItem(key), error: null };
  } catch (error) {
    return { value: null, error };
  }
}

export function writeLocalValue(key, value, storage) {
  try {
    (storage ?? globalThis.localStorage).setItem(key, value);
    return { error: null };
  } catch (error) {
    return { error };
  }
}

export function removeLocalValue(key, storage) {
  try {
    (storage ?? globalThis.localStorage).removeItem(key);
    return { error: null };
  } catch (error) {
    return { error };
  }
}

export function readPublicationDraft(storage) {
  const stored = readLocalValue('publication-draft', storage);
  if (stored.error) return { value: { ...EMPTY_DRAFT }, error: stored.error };
  if (stored.value === null) return { value: { ...EMPTY_DRAFT }, error: null };

  try {
    const parsed = JSON.parse(stored.value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)
      || DRAFT_FIELDS.some(field => typeof parsed[field] !== 'string')
      || (parsed.category !== '' && !CATEGORY_IDS.has(parsed.category))
      || !PUBLICATION_TYPES.has(parsed.type)) {
      throw new TypeError('Invalid publication draft');
    }
    return { value: Object.fromEntries(DRAFT_FIELDS.map(field => [field, parsed[field]])), error: null };
  } catch (error) {
    return { value: { ...EMPTY_DRAFT }, error };
  }
}

export function readCommunityRequestDraft(storage) {
  const stored = readLocalValue('community-request-draft', storage);
  if (stored.error) return { value: { ...EMPTY_REQUEST_DRAFT }, error: stored.error };
  if (stored.value === null) return { value: { ...EMPTY_REQUEST_DRAFT }, error: null };

  try {
    const parsed = JSON.parse(stored.value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)
      || REQUIRED_REQUEST_DRAFT_FIELDS.some(field => typeof parsed[field] !== typeof EMPTY_REQUEST_DRAFT[field])
      || parsed.preferredAt !== undefined && typeof parsed.preferredAt !== 'string'
      || parsed.expirationDays !== undefined && !['7', '14', '30', '60', '90'].includes(parsed.expirationDays)
      || (parsed.category !== '' && !CATEGORY_IDS.has(parsed.category))
      || !['normal', 'urgent'].includes(parsed.urgency)
      || !['responses', 'whatsapp'].includes(parsed.preferredContact)
      || (parsed.budget !== '' && (!Number.isFinite(Number(parsed.budget)) || Number(parsed.budget) < 0))) {
      throw new TypeError('Invalid community request draft');
    }
    return {
      value: {
        ...EMPTY_REQUEST_DRAFT,
        ...Object.fromEntries(REQUEST_DRAFT_FIELDS.map(field => [field, parsed[field] ?? EMPTY_REQUEST_DRAFT[field]])),
        whatsapp: ''
      },
      error: null
    };
  } catch (error) {
    return { value: { ...EMPTY_REQUEST_DRAFT }, error };
  }
}
