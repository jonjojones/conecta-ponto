import { normalizeWhatsApp } from './data.js';
import { insideMap } from './mapPlaces.js';

// Businesses that owners add to the map. The database (save_business) checks the same rules.
export const businessKinds = [
  { id: 'mercado', name: 'Mercado e mercearia' },
  { id: 'comida', name: 'Bar, lanche e restaurante' },
  { id: 'loja', name: 'Loja' },
  { id: 'servicos', name: 'Serviços' },
  { id: 'beleza', name: 'Beleza' },
  { id: 'saude', name: 'Saúde e farmácia' },
  { id: 'outro', name: 'Outro' }
];
export const businessKindName = id => businessKinds.find(kind => kind.id === id)?.name || 'Comércio';

export const emptyBusiness = { name: '', category: '', description: '', address: '', hours: '', phone: '', whatsapp: true, lat: null, lon: null };

export function validateBusiness(form) {
  const errors = {};
  const name = form.name.trim();
  if (name.length < 2) errors.name = 'Escreva o nome do comércio.';
  else if (name.length > 80) errors.name = 'Use até 80 letras.';
  if (!businessKinds.some(kind => kind.id === form.category)) errors.category = 'Escolha o tipo.';
  if (form.description.trim().length > 300) errors.description = 'Use até 300 letras.';
  const address = form.address.trim();
  if (address.length < 3) errors.address = 'Escreva a rua e o número, ou um ponto de referência.';
  else if (address.length > 120) errors.address = 'Use até 120 letras.';
  if (form.hours.trim().length > 120) errors.hours = 'Use até 120 letras.';
  if (form.phone.trim() && !normalizeWhatsApp(form.phone)) errors.phone = 'Digite um número com DDD, como (38) 99999-1234.';
  if (form.lat == null || form.lon == null) errors.spot = 'Toque no mapa onde fica o comércio.';
  else if (!insideMap(form.lat, form.lon)) errors.spot = 'O ponto precisa ficar dentro do mapa.';
  return errors;
}

export function toBusinessRpc(form, id = null) {
  const phone = form.phone.trim() ? normalizeWhatsApp(form.phone) : null;
  return {
    p_id: id,
    p_name: form.name.trim(),
    p_category: form.category,
    p_description: form.description.trim(),
    p_address: form.address.trim(),
    p_hours: form.hours.trim(),
    p_phone: phone,
    p_phone_is_whatsapp: Boolean(phone && form.whatsapp),
    p_lat: +form.lat.toFixed(6),
    p_lon: +form.lon.toFixed(6)
  };
}

// "5538999991234" -> "(38) 99999-1234"
export function formatPhone(value) {
  const digits = (value || '').replace(/^55/, '');
  if (!/^\d{10,11}$/.test(digits)) return value || '';
  return `(${digits.slice(0, 2)}) ${digits.slice(2, -4)}-${digits.slice(-4)}`;
}

export function businessToForm(business) {
  return {
    name: business.name, category: business.category, description: business.description || '', address: business.address,
    hours: business.hours || '', phone: business.phone ? formatPhone(business.phone) : '', whatsapp: business.phone ? business.phone_is_whatsapp : true,
    lat: business.lat, lon: business.lon
  };
}

export const businessStatus = {
  pending: 'Esperando a administração conferir',
  active: 'No mapa',
  rejected: 'Não aprovado',
  removed: 'Fora do mapa'
};
