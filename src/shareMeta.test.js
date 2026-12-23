import assert from 'node:assert/strict';
import test from 'node:test';
import { escapeHtml, shareMeta } from './shareMeta.js';

const options = { origin: 'https://conecta.example', photoUrl: path => `https://cdn.example/${path}` };
const cheese = { id: 'abc', type: 'oferta', category: 'vendas', title: 'Queijo minas curado', description: 'Queijo curado de 15 dias, feito com leite da nossa vaca.', location: 'Bom Jardim', price: 38, photos: ['u1/p1.jpg', 'u1/p2.jpg'] };

test('a sale shows its price, kind, place and first photo', () => {
  const meta = shareMeta(cheese, options);
  assert.equal(meta.title, 'Queijo minas curado · R$ 38,00');
  assert.equal(meta.description, 'Vendo · Vendas · Bom Jardim — Queijo curado de 15 dias, feito com leite da nossa vaca.');
  assert.equal(meta.image, 'https://cdn.example/u1/p1.jpg');
  assert.equal(meta.imageSize, null);
  assert.equal(meta.url, 'https://conecta.example/p/abc');
});

test('without a photo or price it falls back to the town drawing and plain title', () => {
  const meta = shareMeta({ ...cheese, type: 'pedido', category: 'servicos', price: null, photos: [], location: '' }, options);
  assert.equal(meta.title, 'Queijo minas curado');
  assert.ok(meta.description.startsWith('Preciso · Serviços · Ponto Chique — '));
  assert.equal(meta.image, 'https://conecta.example/og.png');
  assert.deepEqual(meta.imageSize, { width: 1200, height: 630 });
});

test('donations say so', () => {
  assert.ok(shareMeta({ ...cheese, category: 'doacoes', price: null }, options).description.startsWith('Doação · Doações · '));
});

test('long text is cut at a word with an ellipsis', () => {
  const meta = shareMeta({ ...cheese, description: 'palavra '.repeat(60) }, options);
  assert.ok(meta.description.length <= 160);
  assert.ok(meta.description.endsWith('palavra…'));
  assert.ok(shareMeta({ ...cheese, title: 'x'.repeat(100), price: null }, options).title.length <= 90);
});

test('values are escaped before going into HTML', () => {
  assert.equal(escapeHtml(`<script>"a" & 'b'</script>`), '&lt;script&gt;&quot;a&quot; &amp; &#39;b&#39;&lt;/script&gt;');
});

test('a ride preview leads with where, the fixed day and the seats', () => {
  const ride = { id: 'r1', type: 'oferta', category: 'caronas', title: 'Carona para Pirapora', description: 'Saio cedo da praça.', location: 'Centro', price: null, photos: [], ride_date: '2026-12-26', ride_destination: 'Pirapora', ride_seats: 3 };
  const meta = shareMeta(ride, { origin: 'https://example.test', photoUrl: path => path });
  assert.match(meta.description, /^Ofereço · Para Pirapora · sáb\.?, 26\/12 · 3 vagas — Saio cedo/);
});
