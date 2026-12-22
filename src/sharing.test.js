import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPostUrl, createWhatsAppShareUrl, createWhatsAppUrl } from './sharing.js';

test('post URLs use the short route and encode the identifier', () => {
  assert.equal(createPostUrl('https://conecta.example', 'listing/one ?'), 'https://conecta.example/p/listing%2Fone%20%3F');
});

test('WhatsApp URLs validate Brazilian numbers and encode contextual messages', () => {
  assert.equal(
    createWhatsAppUrl('(38) 99999-1234', 'Olá! Quero saber mais.'),
    'https://wa.me/5538999991234?text=Ol%C3%A1!%20Quero%20saber%20mais.'
  );
  assert.equal(createWhatsAppUrl('invalid', 'Olá'), null);
  assert.equal(createWhatsAppUrl(null, 'Olá'), null);
});

test('WhatsApp share URLs encode the message and reject empty text', () => {
  assert.equal(createWhatsAppShareUrl(' Veja isto https://x.test/p/1 '), 'https://wa.me/?text=Veja%20isto%20https%3A%2F%2Fx.test%2Fp%2F1');
  assert.equal(createWhatsAppShareUrl('  '), null);
});
