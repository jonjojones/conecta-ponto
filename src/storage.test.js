import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_POST_DRAFT, readLocalValue, readPostDraft, removeLocalValue, writeLocalValue, writePostDraft } from './storage.js';

function createStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
}

test('post drafts round-trip known fields and never keep a WhatsApp number', () => {
  const storage = createStorage();
  writePostDraft({ kind: 'ofereco', category: 'vendas', title: 'Queijo caseiro', description: 'Queijo da roça toda semana.', location: 'Centro', price: '35,50', whatsapp: '38999991234' }, storage);
  assert.equal(storage.getItem('post-draft').includes('38999991234'), false);
  assert.deepEqual(readPostDraft(storage), {
    value: { kind: 'ofereco', category: 'vendas', title: 'Queijo caseiro', description: 'Queijo da roça toda semana.', location: 'Centro', price: '35,50' },
    error: null
  });
});

test('an empty draft is removed instead of stored', () => {
  const storage = createStorage({ 'post-draft': '{}' });
  writePostDraft({ ...EMPTY_POST_DRAFT, kind: 'preciso', category: 'servicos' }, storage);
  assert.equal(storage.getItem('post-draft'), null);
});

test('missing or malformed drafts return a blank form and report invalid data', () => {
  const storage = createStorage();
  assert.deepEqual(readPostDraft(storage), { value: { ...EMPTY_POST_DRAFT }, error: null });
  for (const bad of [JSON.stringify({ title: 42 }), JSON.stringify({ ...EMPTY_POST_DRAFT, category: 'comercio' }), JSON.stringify({ ...EMPTY_POST_DRAFT, kind: 'x' }), 'not json']) {
    storage.setItem('post-draft', bad);
    const result = readPostDraft(storage);
    assert.deepEqual(result.value, { ...EMPTY_POST_DRAFT });
    assert.ok(result.error);
  }
});

test('browser storage failures are returned to callers rather than thrown', () => {
  const failing = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('full'); }, removeItem() { throw new Error('blocked'); } };
  assert.equal(readLocalValue('x', failing).error.message, 'blocked');
  assert.equal(writeLocalValue('x', '1', failing).error.message, 'full');
  assert.equal(removeLocalValue('x', failing).error.message, 'blocked');
  assert.ok(readPostDraft(failing).error);
});
