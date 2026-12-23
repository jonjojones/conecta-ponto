import { categories, kinds } from './data.js';

export const EMPTY_POST_DRAFT = Object.freeze({
  kind: '',
  category: '',
  title: '',
  description: '',
  location: '',
  price: '',
  rideDestination: '',
  rideDate: '',
  rideSeats: ''
});
const DRAFT_FIELDS = Object.keys(EMPTY_POST_DRAFT);
// Added later: drafts saved before rides existed do not have them.
const OPTIONAL_FIELDS = new Set(['rideDestination', 'rideDate', 'rideSeats']);
const CATEGORY_IDS = new Set(categories.map(category => category.id));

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

// The WhatsApp number is never part of the draft, so it is not left on shared phones.
export function readPostDraft(storage) {
  const stored = readLocalValue('post-draft', storage);
  if (stored.error) return { value: { ...EMPTY_POST_DRAFT }, error: stored.error };
  if (stored.value === null) return { value: { ...EMPTY_POST_DRAFT }, error: null };
  try {
    const parsed = JSON.parse(stored.value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)
      || DRAFT_FIELDS.some(field => typeof parsed[field] !== 'string' && !(OPTIONAL_FIELDS.has(field) && parsed[field] === undefined))
      || (parsed.kind !== '' && !kinds[parsed.kind])
      || (parsed.category !== '' && !CATEGORY_IDS.has(parsed.category))) {
      throw new TypeError('Invalid post draft');
    }
    return { value: Object.fromEntries(DRAFT_FIELDS.map(field => [field, parsed[field] ?? ''])), error: null };
  } catch (error) {
    return { value: { ...EMPTY_POST_DRAFT }, error };
  }
}

export function writePostDraft(draft, storage) {
  const value = Object.fromEntries(DRAFT_FIELDS.map(field => [field, draft[field] ?? '']));
  const empty = !value.title && !value.description && !value.location && !value.price && !value.rideDestination && !value.rideDate && !value.rideSeats;
  return empty ? removeLocalValue('post-draft', storage) : writeLocalValue('post-draft', JSON.stringify(value), storage);
}
