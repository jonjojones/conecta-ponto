import { test } from 'node:test';
import assert from 'node:assert/strict';
import { demoListings, filterListings, normalize, normalizeWhatsApp, validateListing } from './data.js';

test('search ignores accents and filters by category', () => {
  assert.equal(normalize('  PÃO  '), 'pao');
  assert.deepEqual(filterListings(demoListings, 'comercio', 'pao').map(item => item.id), ['padaria']);
  assert.equal(filterListings(demoListings, 'servicos', 'pao').length, 0);
});

test('publication validation checks required fields and length', () => {
  assert.deepEqual(validateListing({ title: 'Ajuda', description: 'Preciso de ajuda com minha horta.', category: 'comunidade' }), {});
  assert.equal(Object.keys(validateListing({ title: 'Oi', description: '', category: '' })).length, 3);
  assert.ok(validateListing({ title: 'a'.repeat(101), description: 'a'.repeat(2001), category: 'comunidade' }).title);
});

test('new examples can be found by local product and service terms', () => {
  assert.deepEqual(filterListings(demoListings, 'produtores', 'mandioca').map(item => item.id), ['mandioca']);
  assert.deepEqual(filterListings(demoListings, 'servicos', 'costura').map(item => item.id), ['costura']);
  assert.equal(filterListings(demoListings, 'produtores', 'costura').length, 0);
});

test('WhatsApp numbers require a Brazilian area code and normalize formatting', () => {
  assert.equal(normalizeWhatsApp('(38) 99999-1234'), '5538999991234');
  assert.equal(normalizeWhatsApp('+55 38 99999-1234'), '5538999991234');
  assert.equal(normalizeWhatsApp('(55) 3333-1234'), '555533331234');
  assert.equal(normalizeWhatsApp('12345'), null);
  assert.equal(normalizeWhatsApp(null), null);
});
