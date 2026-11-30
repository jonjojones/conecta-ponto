import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPublicationUrl, createWhatsAppUrl } from './sharing.js';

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
