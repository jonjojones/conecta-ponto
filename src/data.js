export const categories = [
  { id: 'vendas', name: 'Vendas', hint: 'Produtos da roça, comida, usados', icon: 'ShoppingBasket', color: 'orange' },
  { id: 'servicos', name: 'Serviços', hint: 'Eletricista, pedreiro, costura, saúde', icon: 'Wrench', color: 'blue' },
  { id: 'trabalho', name: 'Trabalho', hint: 'Vagas e quem procura trabalho', icon: 'BriefcaseBusiness', color: 'purple' },
  { id: 'caronas', name: 'Caronas', hint: 'Caronas, transporte e encomendas', icon: 'CarFront', color: 'yellow' },
  { id: 'doacoes', name: 'Doações', hint: 'Doe ou peça roupas, móveis, alimentos', icon: 'HandHeart', color: 'red' },
  { id: 'avisos', name: 'Avisos', hint: 'Eventos, achados e perdidos, recados', icon: 'Megaphone', color: 'green' }
];

// What a post is: "Preciso" (type pedido), "Ofereço"/"Vendo"/"Doação" (type oferta) or "Aviso" (type anuncio).
export const kinds = {
  preciso: { type: 'pedido', label: 'Preciso de algo', help: 'Peça ajuda, um serviço, uma carona, uma doação ou um produto.' },
  ofereco: { type: 'oferta', label: 'Quero oferecer, vender ou doar', help: 'Venda algo, ofereça seu serviço, uma vaga, uma carona ou uma doação.' },
  aviso: { type: 'anuncio', label: 'Quero dar um aviso', help: 'Evento, achado e perdido ou recado para a cidade.' }
};

// Suggested when typing where a post is; free text is still accepted. The town has one bairro
// (Centro); the rural communities are those of the Paróquia Sant'Ana, confirmed locally.
export const places = [
  'Centro', 'Praça Santana', 'Beira do rio', 'Zona rural',
  'Bom Jardim', 'Caraíbas', 'Chiquinha', 'Pé da Serra', 'Repartimento', 'Russão', 'São Francisco', 'São Gregório'
];

// Who answers for the mural, and where privacy and moderation requests go (rules, privacy
// and terms pages). The e-mail must be filled in before launch.
export const RESPONSIBLE_NAME = 'moradores de Ponto Chique';
export const CONTACT_EMAIL = 'brasil.legal.projeto@gmail.com';
export const LEGAL_UPDATED = '23 de dezembro de 2026';

export const DEFAULT_MUNICIPALITY_ID = 'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a';

export function categoryById(id) {
  return categories.find(category => category.id === id);
}

export function kindOf(post) {
  return post.type === 'pedido' ? 'preciso' : post.type === 'anuncio' ? 'aviso' : 'ofereco';
}

export function postTag(post) {
  if (post.type === 'pedido') return 'Preciso';
  if (post.type === 'anuncio') return 'Aviso';
  return post.category === 'vendas' ? 'Vendo' : post.category === 'doacoes' ? 'Doação' : 'Ofereço';
}

// Donations are free: only sales and offers carry a price.
export function takesPrice(kind, category) {
  return kind === 'ofereco' && category !== 'doacoes';
}

const minutesAgo = (now, minutes) => new Date(now - minutes * 60000).toISOString();

// Fictional posts for the local demonstration (no Supabase configured). Never used in production.
export function demoPosts(now = Date.now()) {
  return [
    { id: 'demo-eletricista', type: 'pedido', category: 'servicos', title: 'Preciso de eletricista', description: 'A luz da cozinha parou de funcionar e o disjuntor desarma. Alguém pode vir olhar esta semana?', location: 'Zona rural', created_at: minutesAgo(now, 35), contact_whatsapp: 'demo', request_status: 'open' },
    { id: 'demo-queijo', type: 'oferta', category: 'vendas', title: 'Queijo caseiro fresquinho', description: 'Queijo feito na roça toda semana. Entrego no Centro às sextas.', location: 'Zona rural', created_at: minutesAgo(now, 140), contact_whatsapp: 'demo', price: 35 },
    { id: 'demo-carona', type: 'oferta', category: 'caronas', title: 'Carona para Montes Claros no sábado', description: 'Saio às 6h e volto no fim da tarde. Tenho duas vagas para dividir a gasolina.', location: 'Centro', created_at: minutesAgo(now, 300), contact_whatsapp: 'demo' },
    { id: 'demo-colheita', type: 'oferta', category: 'trabalho', title: 'Ajuda na colheita de milho', description: 'Trabalho por diária durante duas semanas. Combinar valor e horário.', location: 'Zona rural', created_at: minutesAgo(now, 60 * 20), contact_whatsapp: null },
    { id: 'demo-cachorro', type: 'anuncio', category: 'avisos', title: 'Cachorro encontrado perto da praça', description: 'Cachorro marrom, manso, com coleira azul. Está comigo até achar a família.', location: 'Praça central', created_at: minutesAgo(now, 60 * 26), contact_whatsapp: 'demo' },
    { id: 'demo-bicicleta', type: 'oferta', category: 'vendas', title: 'Bicicleta usada', description: 'Bicicleta aro 26 em bom estado, pneus novos.', location: 'Centro', created_at: minutesAgo(now, 60 * 30), contact_whatsapp: null, price: 250 },
    { id: 'demo-encomenda', type: 'pedido', category: 'caronas', title: 'Alguém vai a Pirapora?', description: 'Preciso trazer um remédio que chegou na farmácia de lá. Pago o favor.', location: 'Centro', created_at: minutesAgo(now, 60 * 50), contact_whatsapp: null, request_status: 'open' },
    { id: 'demo-costura', type: 'oferta', category: 'servicos', title: 'Costura e ajustes de roupa', description: 'Faço barras, ajustes e consertos. Atendo em casa, no Centro.', location: 'Centro', created_at: minutesAgo(now, 60 * 72), contact_whatsapp: 'demo' },
    { id: 'demo-trabalho', type: 'pedido', category: 'trabalho', title: 'Procuro trabalho como ajudante', description: 'Tenho experiência em obra e na roça. Posso começar na hora.', location: 'Ponto Chique', created_at: minutesAgo(now, 60 * 96), contact_whatsapp: 'demo', request_status: 'open' },
    { id: 'demo-feira', type: 'anuncio', category: 'avisos', title: 'Feira da comunidade no domingo', description: 'Produtores e artesãos da região na praça, das 7h às 12h.', location: 'Praça Santana', created_at: minutesAgo(now, 60 * 120), contact_whatsapp: null },
    { id: 'demo-peixe', type: 'oferta', category: 'vendas', title: 'Peixe fresco do São Francisco', description: 'Curimatã e mandi pescados hoje cedo. Limpo na hora, é só chamar.', location: 'Beira do rio', created_at: minutesAgo(now, 75), contact_whatsapp: 'demo', price: 25 },
    { id: 'demo-barco', type: 'pedido', category: 'servicos', title: 'Preciso consertar o motor do barco', description: 'Motor de rabeta falhando. Procuro quem entenda de motor de popa aqui perto.', location: 'Beira do rio', created_at: minutesAgo(now, 60 * 8), contact_whatsapp: null, request_status: 'open' }
  ];
}

// Every post stays this many days on the mural; its author can renew it.
export const POST_LIFE_DAYS = 30;
export const RENEW_WINDOW_DAYS = 7;

export function daysLeft(expiresAt, now = Date.now()) {
  if (!expiresAt) return null;
  const left = (new Date(expiresAt).getTime() - now) / 86400000;
  return Number.isFinite(left) ? Math.ceil(left) : null;
}

export function expiryText(expiresAt, now = Date.now()) {
  const left = daysLeft(expiresAt, now);
  if (left === null) return '';
  if (left <= 0) return 'Saiu do mural';
  if (left === 1) return 'Sai do mural amanhã';
  return `Fica no mural por mais ${left} dias`;
}

export const reportReasons = [
  { id: 'golpe', label: 'Parece golpe', help: 'Pede dinheiro adiantado, promete demais, perfil estranho.' },
  { id: 'ofensivo', label: 'Ofensivo ou desrespeitoso', help: 'Xingamento, preconceito, exposição de alguém.' },
  { id: 'proibido', label: 'Venda proibida ou perigosa', help: 'Armas, remédios controlados, animais silvestres.' },
  { id: 'repetido', label: 'Repetido ou propaganda demais', help: 'A mesma coisa publicada várias vezes.' },
  { id: 'outro', label: 'Outro motivo', help: 'Conte o que aconteceu.' }
];

export function greeting(date = new Date()) {
  const hour = date.getHours();
  return hour < 5 ? 'Boa noite' : hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
}

// Dates the whole town knows: Folia de Reis (24 Dec to 6 Jan) and July, the month of
// Senhora Sant'Ana, the patron saint (feast day 26 July).
export function seasonalNote(date = new Date()) {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  if ((month === 12 && day >= 24) || (month === 1 && day <= 6)) return 'Tempo de Folia de Reis em Ponto Chique.';
  if (month === 7) return day <= 26 ? 'Julho é mês de Senhora Sant\u2019Ana, padroeira de Ponto Chique.' : 'Viva Senhora Sant\u2019Ana, padroeira de Ponto Chique!';
  return '';
}

export function normalize(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

const searchAliases = {
  eletricista: ['eletrica', 'luz'],
  encanador: ['encanamento', 'cano', 'vazamento'],
  pedreiro: ['obra', 'reforma'],
  emprego: ['trabalho', 'vaga', 'diaria'],
  trabalho: ['emprego', 'vaga', 'diaria'],
  vaga: ['emprego', 'trabalho'],
  carona: ['viagem', 'transporte'],
  transporte: ['carona', 'viagem'],
  roca: ['rural', 'produtor']
};

const stopWords = new Set(['para', 'com', 'uma', 'uns', 'umas', 'que', 'dos', 'das', 'por', 'pra', 'pro', 'tem', 'quem', 'alguem', 'preciso', 'procuro', 'vendo']);

// The search text, each meaningful word in it, and common synonyms, all accent-free.
// A post matches when it contains any of them; the mural stays ordered newest first.
export function expandSearchTerms(value) {
  const search = normalize(value);
  if (!search) return [];
  const terms = new Set([search]);
  for (const word of search.split(/\s+/)) {
    if (word.length >= 3 && !stopWords.has(word)) terms.add(word);
    for (const alias of searchAliases[word] || []) terms.add(alias);
  }
  return [...terms];
}

export function matchesSearch(post, query) {
  const terms = expandSearchTerms(query);
  if (!terms.length) return true;
  const text = normalize([post.title, post.description, post.location].filter(Boolean).join(' '));
  return terms.some(term => text.includes(term));
}

export function validatePost(form) {
  const errors = {};
  const title = form.title.trim();
  const description = form.description.trim();
  if (!kinds[form.kind]) errors.kind = 'Escolha o tipo de publicação.';
  if (!categoryById(form.category)) errors.category = 'Escolha uma categoria.';
  if (title.length < 5 || title.length > 100) errors.title = 'Escreva um título com 5 a 100 letras.';
  if (description.length < 20 || description.length > 2000) errors.description = 'Conte um pouco mais: de 20 a 2.000 letras.';
  if (form.location.trim().length > 100) errors.location = 'Use até 100 letras.';
  if (form.price.trim() && parsePrice(form.price) === null) errors.price = 'Digite um valor como 35 ou 35,50, ou deixe em branco.';
  if (form.whatsapp.trim() && !normalizeWhatsApp(form.whatsapp)) errors.whatsapp = 'Digite um número com DDD, como (38) 99999-1234.';
  return errors;
}

// Accepts "35", "35,50", "R$ 1.200,00" or "1200.5"; returns a number or null.
export function parsePrice(value) {
  if (typeof value !== 'string') return null;
  let text = value.replace(/r\$/i, '').replace(/\s/g, '');
  if (!/^\d[\d.,]*$/.test(text)) return null;
  if (text.includes(',')) text = text.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(text)) text = text.replace(/\./g, '');
  const price = Number(text);
  return Number.isFinite(price) && price >= 0 && price < 100000000 ? Math.round(price * 100) / 100 : null;
}

export function formatPrice(value) {
  return Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function timeAgo(value, now = Date.now()) {
  const minutes = Math.floor((now - new Date(value).getTime()) / 60000);
  if (!Number.isFinite(minutes)) return '';
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'ontem';
  if (days < 30) return `há ${days} dias`;
  return new Date(value).toLocaleDateString('pt-BR');
}

export function normalizeWhatsApp(value) {
  if (typeof value !== 'string') return null;
  const digits = value.replace(/\D/g, '');
  if (/^\d{10,11}$/.test(digits)) return `55${digits}`;
  if (/^55\d{10,11}$/.test(digits)) return digits;
  return null;
}

// Mirrors public.is_valid_cpf in the database: formatted or plain digits, valid check digits.
export function normalizeCpf(value) {
  if (typeof value !== 'string' || !/^\s*\d{3}\.?\d{3}\.?\d{3}-?\d{2}\s*$/.test(value)) return null;
  const digits = value.replace(/\D/g, '');
  if (/^(\d)\1{10}$/.test(digits)) return null;
  for (const checkPosition of [10, 11]) {
    let total = 0;
    for (let index = 1; index < checkPosition; index += 1) total += Number(digits[index - 1]) * (checkPosition + 1 - index);
    if ((total * 10) % 11 % 10 !== Number(digits[checkPosition - 1])) return null;
  }
  return digits;
}

export function formatCpfInput(value) {
  const digits = String(value).replace(/\D/g, '').slice(0, 11);
  return digits
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/^(\d{3})\.(\d{3})\.(\d{3})(\d)/, '$1.$2.$3-$4');
}
