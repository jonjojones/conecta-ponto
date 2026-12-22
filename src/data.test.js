import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categories, demoListings, expandSearchTerms, filterListings, normalize, normalizeWhatsApp, validateListing, normalizeCpf, formatCpfInput } from './data.js';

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

test('unified discovery expands common terms without losing accent-insensitive matching', () => {
  assert.ok(expandSearchTerms('ELETRICISTA').includes('eletricidade'));
  assert.equal(filterListings(demoListings, '', 'produtor').some(item => item.id === 'horta'), true);
  assert.deepEqual(filterListings([
    { id: 'mandiaca', title: 'Mandiaca', category: 'produtores', description: 'Produto da roça' }
  ], 'produtores', 'mandiáca').map(item => item.id), ['mandiaca']);
});

test('discovery categories include local health, transport, public services and tourism', () => {
  assert.deepEqual(
    categories.filter(category => ['saude', 'transporte', 'servicos_publicos', 'turismo'].includes(category.id)).map(category => category.id),
    ['transporte', 'saude', 'servicos_publicos', 'turismo']
  );
});

test('WhatsApp numbers require a Brazilian area code and normalize formatting', () => {
  assert.equal(normalizeWhatsApp('(38) 99999-1234'), '5538999991234');
  assert.equal(normalizeWhatsApp('+55 38 99999-1234'), '5538999991234');
  assert.equal(normalizeWhatsApp('(55) 3333-1234'), '555533331234');
  assert.equal(normalizeWhatsApp('12345'), null);
  assert.equal(normalizeWhatsApp(null), null);
});

test('CPF validation accepts valid check digits with or without formatting', () => {
  assert.equal(normalizeCpf('529.982.247-25'), '52998224725');
  assert.equal(normalizeCpf('52998224725'), '52998224725');
  assert.equal(normalizeCpf(' 111.444.777-35 '), '11144477735');
  assert.equal(normalizeCpf('529.982.247-24'), null);
  assert.equal(normalizeCpf('111.111.111-11'), null);
  assert.equal(normalizeCpf('5299822472'), null);
  assert.equal(normalizeCpf('abc52998224725'), null);
  assert.equal(normalizeCpf('529.982.247/25'), null);
  assert.equal(normalizeCpf(null), null);
});

test('CPF input is masked progressively and capped at 11 digits', () => {
  assert.equal(formatCpfInput('529'), '529');
  assert.equal(formatCpfInput('5299'), '529.9');
  assert.equal(formatCpfInput('5299822'), '529.982.2');
  assert.equal(formatCpfInput('52998224725999'), '529.982.247-25');
  assert.equal(formatCpfInput('529.982.247-25'), '529.982.247-25');
});
