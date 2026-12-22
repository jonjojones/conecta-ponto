import assert from 'node:assert/strict';
import test from 'node:test';
import { businessToForm, emptyBusiness, formatPhone, toBusinessRpc, validateBusiness } from './business.js';
import { fromMap, toMap } from './mapPlaces.js';

const filled = { ...emptyBusiness, name: 'Mercadinho Beira Rio', category: 'mercado', address: 'Rua João Ramos, 50', phone: '(38) 99999-1234', lat: -16.632, lon: -45.0635 };

test('a complete business passes; each missing piece is named', () => {
  assert.deepEqual(validateBusiness(filled), {});
  const errors = validateBusiness(emptyBusiness);
  assert.deepEqual(Object.keys(errors).sort(), ['address', 'category', 'name', 'spot']);
  assert.ok(validateBusiness({ ...filled, phone: '3899' }).phone);
  assert.ok(validateBusiness({ ...filled, lat: -16.70 }).spot);
  assert.ok(validateBusiness({ ...filled, description: 'x'.repeat(301) }).description);
});

test('the RPC payload trims text, normalises the phone and only marks WhatsApp with a phone', () => {
  const payload = toBusinessRpc({ ...filled, name: '  Mercadinho  ' });
  assert.equal(payload.p_name, 'Mercadinho');
  assert.equal(payload.p_phone, '5538999991234');
  assert.equal(payload.p_phone_is_whatsapp, true);
  assert.equal(payload.p_id, null);
  const noPhone = toBusinessRpc({ ...filled, phone: '' }, 'abc');
  assert.equal(noPhone.p_phone, null);
  assert.equal(noPhone.p_phone_is_whatsapp, false);
  assert.equal(noPhone.p_id, 'abc');
});

test('phones format for display and survive a round trip through the form', () => {
  assert.equal(formatPhone('5538999991234'), '(38) 99999-1234');
  assert.equal(formatPhone('553836249120'), '(38) 3624-9120');
  const form = businessToForm({ name: 'X', category: 'loja', address: 'Rua A', phone: '5538999991234', phone_is_whatsapp: false, lat: -16.63, lon: -45.06 });
  assert.equal(toBusinessRpc(form).p_phone, '5538999991234');
  assert.equal(form.whatsapp, false);
});

test('tapping the map converts back to the same coordinates', () => {
  const [x, y] = toMap(-16.6312, -45.0638);
  const [lat, lon] = fromMap(x, y);
  assert.ok(Math.abs(lat + 16.6312) < 1e-9 && Math.abs(lon + 45.0638) < 1e-9);
});
