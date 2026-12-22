import assert from 'node:assert/strict';
import test from 'node:test';
import { MAP_SIZE, streets } from './mapData.js';
import { mapCategoryById, mapPins, mapPlaces, telLink, toMap } from './mapPlaces.js';

test('every place has a known category, a kind of location and an https source', () => {
  const ids = new Set();
  for (const place of mapPlaces) {
    assert.ok(!ids.has(place.id), `duplicate id ${place.id}`);
    ids.add(place.id);
    assert.ok(mapCategoryById(place.category), `${place.id}: unknown category`);
    assert.ok(['exact', 'approx', 'street', 'none', 'offmap'].includes(place.where), `${place.id}: unknown where`);
    assert.ok(place.sources.length > 0 && place.sources.every(url => url.startsWith('https://')), `${place.id}: needs an https source`);
  }
});

test('pinned places fall inside the drawn map; the ferry falls outside it', () => {
  for (const place of mapPlaces.filter(item => ['exact', 'approx', 'offmap'].includes(item.where))) {
    const [x, y] = toMap(place.lat, place.lon);
    const inside = x >= 0 && x <= MAP_SIZE.width && y >= 0 && y <= MAP_SIZE.height;
    assert.equal(inside, place.where !== 'offmap', `${place.id} at ${x.toFixed(0)},${y.toFixed(0)}`);
  }
});

test('street-only places name a street that is drawn', () => {
  for (const place of mapPlaces.filter(item => item.where === 'street')) {
    assert.ok(streets.some(street => street.name === place.street), `${place.id}: ${place.street} is not on the map`);
  }
});

test('places sharing a spot share one pin and the same coordinates', () => {
  const pins = mapPins(mapPlaces);
  const shared = pins.find(pin => pin.id === 'novo-horizonte');
  assert.equal(shared.places.length, 3);
  assert.equal(new Set(shared.places.map(place => `${place.lat},${place.lon}`)).size, 1);
  assert.ok(shared.approx);
  assert.ok(!pins.some(pin => pin.places.some(place => place.where === 'none' || place.where === 'street')));
});

test('phone numbers are Brazilian numbers with area code and become tel: links', () => {
  for (const place of mapPlaces.filter(item => item.phone)) {
    assert.match(place.phone, /^\(\d{2}\) \d{4,5}-\d{4}$/, place.id);
  }
  assert.equal(telLink('(38) 3624-9120'), 'tel:+553836249120');
});
