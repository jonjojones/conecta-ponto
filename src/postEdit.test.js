import assert from 'node:assert/strict';
import test from 'node:test';
import { validatePost } from './data.js';
import { postToEditForm, toEditRpc } from './postEdit.js';

const bike = { id: 'b1', type: 'oferta', category: 'vendas', title: 'Bicicleta aro 26', description: 'Bicicleta em bom estado, pneus novos.', location: 'Centro', price: 280, contact_whatsapp: '5538999991234' };

test('the edit form starts with what the post says now', () => {
  assert.deepEqual(postToEditForm(bike), { kind: 'ofereco', category: 'vendas', title: 'Bicicleta aro 26', description: 'Bicicleta em bom estado, pneus novos.', location: 'Centro', price: '280', whatsapp: '(38) 99999-1234', rideDestination: '', rideDate: '', rideSeats: '' });
  assert.equal(postToEditForm({ ...bike, price: 1200.5 }).price, '1200,50');
  assert.equal(postToEditForm({ ...bike, price: null, contact_whatsapp: null }).price, '');
  assert.equal(postToEditForm({ ...bike, contact_whatsapp: 'demo' }).whatsapp, '');
});

test('an unchanged form passes the same checks as a new post and saves the same values', () => {
  const form = postToEditForm({ ...bike, price: 1200.5 });
  assert.deepEqual(validatePost(form), {});
  assert.deepEqual(toEditRpc(bike, form), { p_post_id: 'b1', p_title: 'Bicicleta aro 26', p_description: 'Bicicleta em bom estado, pneus novos.', p_location: 'Centro', p_price: 1200.5, p_contact_whatsapp: '5538999991234', p_ride_date: null, p_ride_destination: null, p_ride_seats: null });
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

test('a ride is edited with its trip; other posts never send one', () => {
  const now = new Date(2026, 11, 23, 10);
  const ride = { id: 'r1', type: 'oferta', category: 'caronas', title: 'Carona para Pirapora', description: 'Saio cedo da praça e volto à tarde.', location: 'Centro', price: null, contact_whatsapp: null, ride_date: '2026-12-27', ride_destination: 'Pirapora', ride_seats: 3 };
  const form = postToEditForm(ride);
  assert.deepEqual([form.rideDestination, form.rideDate, form.rideSeats], ['Pirapora', '2026-12-27', '3']);
  assert.deepEqual(validatePost({ ...form, whatsapp: '' }, now), {});
  const rpc = toEditRpc(ride, { ...form, rideDestination: ' Montes Claros ', rideSeats: '2' });
  assert.deepEqual([rpc.p_ride_date, rpc.p_ride_destination, rpc.p_ride_seats], ['2026-12-27', 'Montes Claros', 2]);
  const sneaky = toEditRpc(bike, { ...postToEditForm(bike), rideDate: '2026-12-27', rideDestination: 'Pirapora', rideSeats: '2' });
  assert.deepEqual([sneaky.p_ride_date, sneaky.p_ride_destination, sneaky.p_ride_seats], [null, null, null]);
});
