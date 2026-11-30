import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDiscoveryUrl, createPublicationUrl, createWhatsAppShareUrl, createWhatsAppUrl } from './sharing.js';

test('publication URLs encode the identifier while keeping the existing route', () => {
  assert.equal(
    createPublicationUrl('https://conecta.example', 'listing/one ?'),
    'https://conecta.example/publicacao/listing%2Fone%20%3F'
  );
});

test('WhatsApp URLs validate Brazilian numbers and encode contextual messages', () => {
  assert.equal(
    createWhatsAppUrl('(38) 99999-1234', 'Olá! Quero saber mais.'),
    'https://wa.me/5538999991234?text=Ol%C3%A1!%20Quero%20saber%20mais.'
  );
  assert.equal(createWhatsAppUrl('invalid', 'Olá'), null);
  assert.equal(createWhatsAppUrl(null, 'Olá'), null);
});

test('discovery URLs preserve search and filter parameters for sharing', () => {
  assert.equal(
    createDiscoveryUrl('https://conecta-ponto.example', {
      query: 'eletricista',
      category: 'servicos',
      location: 'Ponto Chique',
      urgency: 'urgent'
    }),
    'https://conecta-ponto.example/explorar?q=eletricista&categoria=servicos&local=Ponto+Chique&urgencia=urgent'
  );
});

test('request discovery links keep their route and selected filters', () => {
  assert.equal(
    createDiscoveryUrl('https://conecta-ponto.example', {
      query: 'pão',
      category: 'produtos',
      location: 'Centro',
      urgency: 'urgent',
      createdAfter: '2026-11-01',
      path: '/pedidos'
    }),
    'https://conecta-ponto.example/pedidos?q=p%C3%A3o&categoria=produtos&local=Centro&urgencia=urgent&desde=2026-11-01'
  );
});

test('WhatsApp share URLs encode the public page and message', () => {
  assert.equal(
    createWhatsAppShareUrl('Confira: https://example.com/pedidos?q=pão'),
    'https://wa.me/?text=Confira%3A%20https%3A%2F%2Fexample.com%2Fpedidos%3Fq%3Dp%C3%A3o'
  );
  assert.equal(createWhatsAppShareUrl('  '), null);
});
