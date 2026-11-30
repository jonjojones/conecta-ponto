import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readLocalValue, readPublicationDraft, removeLocalValue, writeLocalValue } from './storage.js';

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
