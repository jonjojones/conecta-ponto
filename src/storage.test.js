import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readCommunityRequestDraft, readLocalValue, readPublicationDraft, removeLocalValue, writeLocalValue } from './storage.js';

function createStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
}

test('publication drafts restore only known fields with valid form values', () => {
  const storage = createStorage({
    'publication-draft': JSON.stringify({
      title: 'Ajuda com a horta',
      description: 'Preciso de ajuda para organizar o plantio.',
      category: 'comunidade',
      type: 'pedido',
      location: 'Centro',
      unexpected: 'ignored'
    })
  });

  assert.deepEqual(readPublicationDraft(storage), {
    value: {
      title: 'Ajuda com a horta',
      description: 'Preciso de ajuda para organizar o plantio.',
      category: 'comunidade',
      type: 'pedido',
      location: 'Centro'
    },
    error: null
  });
});

test('missing or malformed drafts return a safe blank form and report invalid data', () => {
  const storage = createStorage();
  assert.deepEqual(readPublicationDraft(storage), {
    value: { title: '', description: '', category: '', type: 'oferta', location: '' },
    error: null
  });

  storage.setItem('publication-draft', JSON.stringify({ title: 42 }));
  const result = readPublicationDraft(storage);
  assert.deepEqual(result.value, { title: '', description: '', category: '', type: 'oferta', location: '' });
  assert.ok(result.error);
});

test('browser storage failures are returned to callers rather than thrown or hidden', () => {
  const error = new Error('Storage unavailable');
  const storage = {
    getItem() { throw error; },
    setItem() { throw error; },
    removeItem() { throw error; }
  };

  assert.deepEqual(readLocalValue('key', storage), { value: null, error });
  assert.deepEqual(writeLocalValue('key', 'value', storage), { error });
  assert.deepEqual(removeLocalValue('key', storage), { error });
  assert.equal(readPublicationDraft(storage).error, error);
});

test('community request drafts restore validated fields without retaining a WhatsApp number', () => {
  const storage = createStorage({
    'community-request-draft': JSON.stringify({
      title: 'Preciso de eletricista',
      description: 'Preciso de ajuda com uma instalação elétrica em casa.',
      category: 'servicos',
      location: 'Centro',
      urgency: 'urgent',
      budget: '150',
      preferredAt: '2026-12-01T10:00',
      expirationDays: '14',
      preferredContact: 'whatsapp',
      shareWhatsApp: true,
      whatsapp: '5538999991234'
    })
  });

  assert.deepEqual(readCommunityRequestDraft(storage), {
    value: {
      title: 'Preciso de eletricista',
      description: 'Preciso de ajuda com uma instalação elétrica em casa.',
      category: 'servicos',
      location: 'Centro',
      urgency: 'urgent',
      budget: '150',
      preferredAt: '2026-12-01T10:00',
      expirationDays: '14',
      preferredContact: 'whatsapp',
      shareWhatsApp: true,
      whatsapp: ''
    },
    error: null
  });
});

test('older request drafts remain readable with defaults for newly added fields', () => {
  const storage = createStorage({
    'community-request-draft': JSON.stringify({
      title: 'Preciso de eletricista',
      description: 'Preciso de ajuda com uma instalação elétrica em casa.',
      category: 'servicos',
      location: 'Centro',
      urgency: 'normal',
      budget: '',
      preferredContact: 'responses',
      shareWhatsApp: false
    })
  });
  assert.deepEqual(readCommunityRequestDraft(storage).value, {
    title: 'Preciso de eletricista',
    description: 'Preciso de ajuda com uma instalação elétrica em casa.',
    category: 'servicos',
    location: 'Centro',
    urgency: 'normal',
    budget: '',
    preferredAt: '',
    expirationDays: '30',
    preferredContact: 'responses',
    shareWhatsApp: false,
    whatsapp: ''
  });
});

test('malformed community request drafts return a safe blank form', () => {
  const storage = createStorage({ 'community-request-draft': JSON.stringify({ title: 7 }) });
  const result = readCommunityRequestDraft(storage);
  assert.equal(result.value.title, '');
  assert.ok(result.error);
});
