import assert from 'node:assert/strict';
import test from 'node:test';
import { validatePost } from './data.js';
import { postToEditForm, toEditRpc } from './postEdit.js';

const bike = { id: 'b1', type: 'oferta', category: 'vendas', title: 'Bicicleta aro 26', description: 'Bicicleta em bom estado, pneus novos.', location: 'Centro', price: 280, contact_whatsapp: '5538999991234' };

test('the edit form starts with what the post says now', () => {
  assert.deepEqual(postToEditForm(bike), { kind: 'ofereco', category: 'vendas', title: 'Bicicleta aro 26', description: 'Bicicleta em bom estado, pneus novos.', location: 'Centro', price: '280', whatsapp: '(38) 99999-1234' });
  assert.equal(postToEditForm({ ...bike, price: 1200.5 }).price, '1200,50');
  assert.equal(postToEditForm({ ...bike, price: null, contact_whatsapp: null }).price, '');
  assert.equal(postToEditForm({ ...bike, contact_whatsapp: 'demo' }).whatsapp, '');
});

test('an unchanged form passes the same checks as a new post and saves the same values', () => {
  const form = postToEditForm({ ...bike, price: 1200.5 });
  assert.deepEqual(validatePost(form), {});
  assert.deepEqual(toEditRpc(bike, form), { p_post_id: 'b1', p_title: 'Bicicleta aro 26', p_description: 'Bicicleta em bom estado, pneus novos.', p_location: 'Centro', p_price: 1200.5, p_contact_whatsapp: '5538999991234' });
});

test('corrections are trimmed, the number normalised, and a cleared price or number sent as empty', () => {
  const form = { ...postToEditForm(bike), title: '  Bicicleta revisada ', price: 'R$ 250,00', whatsapp: '38 98888-7777' };
  const rpc = toEditRpc(bike, form);
  assert.equal(rpc.p_title, 'Bicicleta revisada');
  assert.equal(rpc.p_price, 250);
  assert.equal(rpc.p_contact_whatsapp, '5538988887777');
  const cleared = toEditRpc(bike, { ...form, price: ' ', whatsapp: '' });
  assert.equal(cleared.p_price, null);
  assert.equal(cleared.p_contact_whatsapp, null);
});

test('requests and donations never send a price, even if the form has one', () => {
  const request = { ...bike, type: 'pedido', category: 'servicos', price: null };
  assert.equal(toEditRpc(request, { ...postToEditForm(request), price: '50' }).p_price, null);
  const donation = { ...bike, category: 'doacoes', price: null };
  assert.equal(toEditRpc(donation, { ...postToEditForm(donation), price: '50' }).p_price, null);
});
