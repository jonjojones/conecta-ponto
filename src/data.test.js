import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categories, daysLeft, places, demoPosts, expiryText, greeting, reportReasons, seasonalNote, expandSearchTerms, formatCpfInput, kindOf, matchesSearch, normalize, normalizeCpf, normalizeWhatsApp, parsePrice, postTag, takesPrice, timeAgo, validatePost, addDays, localDateString, rideDateText, rideSummary, takesRide, tidyDestination } from './data.js';

test('the mural has exactly six categories, the same as the database allows', () => {
  assert.deepEqual(categories.map(category => category.id), ['vendas', 'servicos', 'trabalho', 'caronas', 'doacoes', 'avisos']);
});

test('demo posts only use mural categories and kinds', () => {
  const ids = new Set(categories.map(category => category.id));
  for (const post of demoPosts()) {
    assert.ok(ids.has(post.category), post.id);
    assert.ok(['pedido', 'oferta', 'anuncio'].includes(post.type), post.id);
  }
});

test('post tags say what the post is in plain words', () => {
  assert.equal(postTag({ type: 'pedido', category: 'servicos' }), 'Preciso');
  assert.equal(postTag({ type: 'oferta', category: 'vendas' }), 'Vendo');
  assert.equal(postTag({ type: 'oferta', category: 'caronas' }), 'Ofereço');
  assert.equal(postTag({ type: 'anuncio', category: 'avisos' }), 'Aviso');
  assert.equal(postTag({ type: 'oferta', category: 'doacoes' }), 'Doação');
  assert.equal(postTag({ type: 'pedido', category: 'doacoes' }), 'Preciso');
  assert.equal(kindOf({ type: 'pedido' }), 'preciso');
  assert.equal(kindOf({ type: 'anuncio' }), 'aviso');
});

test('search ignores accents and understands common synonyms', () => {
  assert.equal(normalize('  PÃO  '), 'pao');
  assert.deepEqual(expandSearchTerms('Carona'), ['carona', 'viagem', 'transporte']);
  assert.deepEqual(expandSearchTerms('preciso de um pedreiro'), ['preciso de um pedreiro', 'pedreiro', 'obra', 'reforma']);
  assert.equal(matchesSearch({ title: 'Carona para Montes Claros', description: '' }, 'ônibus carona'), true);
  assert.equal(matchesSearch({ title: 'Ônibus para Pirapora', description: '' }, 'onibus'), true);
  assert.equal(matchesSearch({ title: 'Diária na colheita', description: '' }, 'emprego'), true);
  assert.equal(matchesSearch({ title: 'Queijo', description: '' }, 'bicicleta'), false);
});

test('post validation checks the fields people fill in', () => {
  const valid = { kind: 'ofereco', category: 'vendas', title: 'Queijo caseiro', description: 'Queijo feito na roça toda semana.', location: 'Centro', price: '35,50', whatsapp: '(38) 99999-1234' };
  assert.deepEqual(validatePost(valid), {});
  assert.deepEqual(Object.keys(validatePost({ ...valid, kind: '', category: 'comercio', title: 'Oi', description: 'curta', price: 'barato', whatsapp: '123' })).sort(),
    ['category', 'description', 'kind', 'price', 'title', 'whatsapp']);
});

test('prices accept Brazilian formats', () => {
  assert.equal(parsePrice('35'), 35);
  assert.equal(parsePrice('35,50'), 35.5);
  assert.equal(parsePrice('R$ 1.200,00'), 1200);
  assert.equal(parsePrice('1.200'), 1200);
  assert.equal(parsePrice('12.5'), 12.5);
  assert.equal(parsePrice('-3'), null);
  assert.equal(parsePrice('barato'), null);
});

test('time ago reads naturally in Portuguese', () => {
  const now = Date.parse('2026-12-22T12:00:00Z');
  assert.equal(timeAgo('2026-12-22T11:59:40Z', now), 'agora');
  assert.equal(timeAgo('2026-12-22T11:25:00Z', now), 'há 35 min');
  assert.equal(timeAgo('2026-12-22T07:00:00Z', now), 'há 5 h');
  assert.equal(timeAgo('2026-12-21T10:00:00Z', now), 'ontem');
  assert.equal(timeAgo('2026-12-18T12:00:00Z', now), 'há 4 dias');
});

test('WhatsApp numbers require a Brazilian area code and normalize formatting', () => {
  assert.equal(normalizeWhatsApp('(38) 99999-1234'), '5538999991234');
  assert.equal(normalizeWhatsApp('+55 38 99999-1234'), '5538999991234');
  assert.equal(normalizeWhatsApp('99999-1234'), null);
});

test('CPF validation accepts valid check digits with or without formatting', () => {
  assert.equal(normalizeCpf('529.982.247-25'), '52998224725');
  assert.equal(normalizeCpf(' 111.444.777-35 '), '11144477735');
  for (const bad of ['529.982.247-24', '111.111.111-11', '5299822472', 'abc52998224725', '529.982.247/25', null]) assert.equal(normalizeCpf(bad), null);
});

test('CPF input is masked progressively and capped at 11 digits', () => {
  assert.equal(formatCpfInput('5299'), '529.9');
  assert.equal(formatCpfInput('52998224725999'), '529.982.247-25');
});

test('expiry is described in days left', () => {
  const now = Date.parse('2026-12-22T12:00:00Z');
  assert.equal(daysLeft(null, now), null);
  assert.equal(daysLeft('2027-01-21T12:00:00Z', now), 30);
  assert.equal(expiryText('2026-12-23T10:00:00Z', now), 'Sai do mural amanhã');
  assert.equal(expiryText('2026-12-27T12:00:00Z', now), 'Fica no mural por mais 5 dias');
  assert.equal(expiryText('2026-12-21T12:00:00Z', now), 'Saiu do mural');
});

test('report reasons match the database', () => {
  assert.deepEqual(reportReasons.map(reason => reason.id), ['golpe', 'ofensivo', 'proibido', 'repetido', 'outro']);
});

test('greeting and seasonal notes follow the local calendar', () => {
  assert.equal(greeting(new Date(2026, 11, 22, 9)), 'Bom dia');
  assert.equal(greeting(new Date(2026, 11, 22, 15)), 'Boa tarde');
  assert.equal(greeting(new Date(2026, 11, 22, 21)), 'Boa noite');
  assert.equal(seasonalNote(new Date(2026, 11, 22)), '');
  assert.match(seasonalNote(new Date(2026, 11, 25)), /Folia de Reis/);
  assert.match(seasonalNote(new Date(2027, 0, 6)), /Folia de Reis/);
  assert.match(seasonalNote(new Date(2027, 6, 10)), /Sant’Ana/);
  assert.equal(seasonalNote(new Date(2027, 8, 1)), '');
});

test('place suggestions are unique and include the centre and the communities', () => {
  assert.equal(new Set(places).size, places.length);
  for (const place of ['Centro', 'Praça Santana', 'Repartimento', 'São Gregório']) assert.ok(places.includes(place), place);
});

test('donations never carry a price; sales and offers can', () => {
  assert.equal(takesPrice('ofereco', 'doacoes'), false);
  assert.equal(takesPrice('ofereco', 'vendas'), true);
  assert.equal(takesPrice('ofereco', 'servicos'), true);
  assert.equal(takesPrice('preciso', 'vendas'), false);
  assert.equal(takesPrice('aviso', 'avisos'), false);
});

const rideNow = new Date(2026, 11, 23, 10);
const rideForm = { kind: 'ofereco', category: 'caronas', title: 'Carona para Pirapora', description: 'Saio cedo da praça e volto à tarde.', location: 'Centro', price: '', whatsapp: '', rideDestination: 'Pirapora', rideDate: '2026-12-27', rideSeats: '3' };

test('dates are counted on the phone\'s own calendar, across months and years', () => {
  assert.equal(localDateString(rideNow), '2026-12-23');
  assert.equal(addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(addDays('2027-03-01', -1), '2027-02-28');
});

test('only carona offers and requests take a trip', () => {
  assert.equal(takesRide('ofereco', 'caronas'), true);
  assert.equal(takesRide('preciso', 'caronas'), true);
  assert.equal(takesRide('ofereco', 'vendas'), false);
  assert.equal(takesRide('aviso', 'avisos'), false);
});

test('a ride needs a destination and a day from today to four months ahead; offers say their seats', () => {
  assert.deepEqual(validatePost(rideForm, rideNow), {});
  assert.deepEqual(validatePost({ ...rideForm, rideDate: '2026-12-23' }, rideNow), {});
  assert.ok(validatePost({ ...rideForm, rideDestination: ' P ' }, rideNow).rideDestination);
  assert.ok(validatePost({ ...rideForm, rideDate: '' }, rideNow).rideDate);
  assert.match(validatePost({ ...rideForm, rideDate: '2026-12-22' }, rideNow).rideDate, /já passou/);
  assert.ok(validatePost({ ...rideForm, rideDate: '2027-04-23' }, rideNow).rideDate);
  assert.deepEqual(validatePost({ ...rideForm, rideDate: '2027-04-22' }, rideNow), {});
  assert.ok(validatePost({ ...rideForm, rideSeats: '' }, rideNow).rideSeats);
  assert.ok(validatePost({ ...rideForm, rideSeats: '9' }, rideNow).rideSeats);
  assert.ok(validatePost({ ...rideForm, rideSeats: '1.5' }, rideNow).rideSeats);
  assert.deepEqual(validatePost({ ...rideForm, kind: 'preciso', rideSeats: '' }, rideNow), {});
  // Other categories ignore the trip fields.
  assert.deepEqual(validatePost({ ...rideForm, category: 'vendas', rideDate: '', rideDestination: '' }, rideNow), {});
});

test('a trip reads as where, when and how many', () => {
  assert.equal(rideDateText('2026-12-23', rideNow), 'hoje');
  assert.equal(rideDateText('2026-12-24', rideNow), 'amanhã');
  assert.match(rideDateText('2026-12-27', rideNow), /27\/12/);
  assert.equal(rideDateText('', rideNow), '');
  const offer = { type: 'oferta', category: 'caronas', ride_destination: 'Pirapora', ride_date: '2026-12-24', ride_seats: 3 };
  assert.deepEqual(rideSummary(offer, rideNow), ['Para Pirapora', 'amanhã', '3 vagas']);
  assert.deepEqual(rideSummary({ ...offer, ride_seats: 1 }, rideNow), ['Para Pirapora', 'amanhã', '1 vaga']);
  assert.deepEqual(rideSummary({ ...offer, type: 'pedido', ride_seats: 2 }, rideNow), ['Para Pirapora', 'amanhã', '2 pessoas']);
  assert.deepEqual(rideSummary({ ...offer, type: 'pedido', ride_seats: null }, rideNow), ['Para Pirapora', 'amanhã']);
  assert.deepEqual(rideSummary({ ...offer, ride_destination: null }, rideNow), []);
  assert.deepEqual(rideSummary({ ...offer, category: 'vendas' }, rideNow), []);
});

test('a search finds a ride by its destination', () => {
  assert.equal(matchesSearch({ title: 'Carona no sábado', description: 'Saio cedo.', ride_destination: 'Montes Claros' }, 'montes claros'), true);
});

test('demo rides are on the mural in the coming days', () => {
  const rides = demoPosts().filter(post => post.ride_date);
  assert.equal(rides.length, 2);
  assert.ok(rides.every(post => post.ride_date > localDateString() && post.expires_at > new Date().toISOString()));
});

test('a destination is trimmed and starts with a capital letter, like the database saves it', () => {
  assert.equal(tidyDestination('  pirapora '), 'Pirapora');
  assert.equal(tidyDestination('ibiaí'), 'Ibiaí');
  assert.equal(tidyDestination('Montes Claros'), 'Montes Claros');
  assert.equal(tidyDestination(''), '');
});
