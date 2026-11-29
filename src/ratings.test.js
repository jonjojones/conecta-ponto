import { test } from 'node:test';
import assert from 'node:assert/strict';
import { demoSummary, isRateable, rankedListings, ratingScore } from './ratings.js';

test('only business and service offers can receive ratings', () => {
  assert.equal(isRateable({ category: 'servicos', type: 'oferta' }), true);
  assert.equal(isRateable({ category: 'servicos', type: 'pedido' }), false);
  assert.equal(isRateable({ category: 'produtores', type: 'oferta' }), false);
});

test('ranking weighs both stars and number of ratings, and excludes unrated items', () => {
  const listings = ['one', 'many', 'poor', 'none'].map(id => ({ id, category: 'comercio', type: 'oferta' }));
  const summaries = { one: { count: 1, total: 5 }, many: { count: 10, total: 45 }, poor: { count: 10, total: 20 }, none: { count: 0, total: 0 } };
  assert.ok(ratingScore(summaries.many) > ratingScore(summaries.one));
  assert.deepEqual(rankedListings(listings, summaries).map(entry => entry.id), ['many', 'one', 'poor']);
  assert.deepEqual(listings.map(entry => entry.id), ['one', 'many', 'poor', 'none']);
});

test('demo rating is added once to fictional totals and can be changed', () => {
  const entry = { demoRating: { count: 10, total: 45 } };
  assert.deepEqual(demoSummary(entry, 5), { count: 11, total: 50 });
  assert.deepEqual(demoSummary(entry, 2), { count: 11, total: 47 });
  assert.deepEqual(demoSummary({}, 0), { count: 0, total: 0 });
});
