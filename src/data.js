export const categories = [
  { id: 'comercio', name: 'Comércio local', short: 'Comércio', icon: 'Store', color: 'orange' },
  { id: 'servicos', name: 'Profissionais e serviços', short: 'Serviços', icon: 'Wrench', color: 'blue' },
  { id: 'produtos', name: 'Produtos', icon: 'Tag', color: 'yellow' },
  { id: 'produtores', name: 'Produtores rurais', short: 'Produtores', icon: 'Sprout', color: 'green' },
  { id: 'promocoes', name: 'Ofertas', short: 'Ofertas', icon: 'Tag', color: 'orange' },
  { id: 'caronas', name: 'Caronas', icon: 'CarFront', color: 'yellow' },
  { id: 'transporte', name: 'Transporte', icon: 'CarFront', color: 'yellow' },
  { id: 'empregos', name: 'Empregos', icon: 'BriefcaseBusiness', color: 'purple' },
  { id: 'saude', name: 'Saúde', icon: 'Heart', color: 'pink' },
  { id: 'servicos_publicos', name: 'Serviços públicos', icon: 'MapPin', color: 'blue' },
  { id: 'classificados', name: 'Classificados', icon: 'Tag', color: 'pink' },
  { id: 'eventos', name: 'Eventos', icon: 'CalendarDays', color: 'orange' },
  { id: 'turismo', name: 'Turismo', icon: 'MapPin', color: 'green' },
  { id: 'comunidade', name: 'Comunidade', icon: 'UsersRound', color: 'blue' },
  { id: 'avisos', name: 'Avisos', icon: 'Megaphone', color: 'yellow' }
];

export const DEFAULT_MUNICIPALITY_ID = 'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a';

export const demoListings = import.meta.env?.PROD ? [] : [
  { id: 'mercado', title: 'Mercadinho da Praça', category: 'comercio', description: 'Um comércio de bairro com alimentos e produtos para o dia a dia.', subtitle: 'Mercado · Alimentos · Bebidas', location: 'Centro', image: '/images/market.jpg', type: 'oferta', demoRating: { count: 18, total: 86 } },
  { id: 'padaria', title: 'Padaria Pão da Vila', category: 'comercio', description: 'Pães e quitandas feitos com carinho para começar bem o dia.', subtitle: 'Padaria · Quitandas · Lanches', location: 'Centro', image: '/images/bakery.jpg', type: 'oferta', demoRating: { count: 24, total: 117 } },
  { id: 'mecanica', title: 'Oficina do João', category: 'servicos', description: 'Manutenção e cuidados para o seu veículo.', subtitle: 'Mecânica · Manutenção', location: 'Ponto Chique', image: '/images/mechanic.jpg', type: 'oferta', demoRating: { count: 12, total: 56 } },
  { id: 'horta', title: 'Horta da Dona Maria', category: 'produtores', description: 'Verduras e legumes fresquinhos produzidos na região.', subtitle: 'Hortaliças · Produtos da roça', location: 'Zona rural', image: '/images/produce.jpg', type: 'oferta' },
  { id: 'eletricista', title: 'Serviços de eletricista', category: 'servicos', description: 'Instalações e pequenos reparos elétricos. Entre em contato para conversar.', subtitle: 'Reparos · Instalações', location: 'Ponto Chique', image: '/images/construction.jpg', type: 'oferta', demoRating: { count: 7, total: 34 } },
  { id: 'carona', title: 'Carona para Montes Claros', category: 'caronas', description: 'Procuro companhia para dividir os custos de uma viagem. Combine os detalhes diretamente.', subtitle: 'Viagem compartilhada', location: 'Ponto Chique', type: 'pedido' },
  { id: 'trabalho', title: 'Oportunidade na agricultura', category: 'empregos', description: 'Trabalho temporário na zona rural. Consulte os detalhes com o responsável.', subtitle: 'Trabalho temporário', location: 'Zona rural', type: 'oferta' },
  { id: 'doacao', title: 'Doação de livros infantis', category: 'comunidade', description: 'Livros em bom estado procurando uma nova família.', subtitle: 'Doação · Livros', location: 'Centro', type: 'oferta' },
  { id: 'mesa', title: 'Mesa de madeira', category: 'classificados', description: 'Mesa usada em bom estado para quem precisa.', subtitle: 'Casa · Móveis', location: 'Centro', type: 'oferta' },
  { id: 'feira', title: 'Feira da comunidade', category: 'eventos', description: 'Um encontro para conhecer os produtores e artesãos da nossa região.', subtitle: 'Feira · Encontro', location: 'Praça central', image: '/images/fair.jpg', type: 'anuncio' },
  { id: 'aviso', title: 'Encontro da comunidade', category: 'avisos', description: 'Um exemplo de como divulgar uma conversa entre moradores sobre melhorias para a comunidade.', subtitle: 'Aviso de exemplo', location: 'Ponto Chique', type: 'anuncio' },
  { id: 'encanador', title: 'Encanador para pequenos consertos', category: 'servicos', description: 'Exemplo de serviço para consertar torneiras, canos e vazamentos.', subtitle: 'Encanador · Consertos', location: 'Ponto Chique', type: 'oferta' },
  { id: 'costura', title: 'Costura e pequenos ajustes', category: 'servicos', description: 'Exemplo de pessoa que faz barras, ajustes e consertos de roupas.', subtitle: 'Costura · Roupas', location: 'Ponto Chique', type: 'oferta' },
  { id: 'pedreiro', title: 'Pedreiro para reformas', category: 'servicos', description: 'Exemplo de serviço para pequenos reparos e reformas em casa.', subtitle: 'Construção · Reformas', location: 'Zona rural', type: 'oferta' },
  { id: 'diarista', title: 'Ajuda com limpeza da casa', category: 'servicos', description: 'Exemplo de serviço de limpeza. Os detalhes seriam combinados com a pessoa.', subtitle: 'Limpeza · Diarista', location: 'Ponto Chique', type: 'oferta' },
  { id: 'ovos', title: 'Ovos caipiras', category: 'produtores', description: 'Exemplo de produto da roça. A quantidade e o preço seriam combinados diretamente.', subtitle: 'Ovos · Produtos da roça', location: 'Zona rural', type: 'oferta' },
  { id: 'mandioca', title: 'Mandioca da roça', category: 'produtores', description: 'Exemplo de como um produtor poderia divulgar a mandioca disponível.', subtitle: 'Mandioca · Produtos da roça', location: 'Zona rural', type: 'oferta' },
  { id: 'milho', title: 'Milho verde', category: 'produtores', description: 'Exemplo de produto da roça. Consulte a disponibilidade antes de combinar a retirada.', subtitle: 'Milho · Produtos da roça', location: 'Zona rural', type: 'oferta' },
  { id: 'queijo', title: 'Queijo caseiro', category: 'produtores', description: 'Exemplo de produto caseiro para mostrar como a comunidade pode encontrar produtores.', subtitle: 'Queijo · Produto caseiro', location: 'Zona rural', type: 'oferta' },
  { id: 'pirapora', title: 'Carona para Pirapora', category: 'caronas', description: 'Exemplo de carona para dividir os custos de uma viagem. Pessoas adultas combinam os detalhes entre si.', subtitle: 'Carona · Viagem', location: 'Ponto Chique', type: 'oferta' },
  { id: 'encomenda', title: 'Ajuda para trazer uma encomenda', category: 'caronas', description: 'Exemplo de pedido de ajuda para trazer uma encomenda de outra cidade.', subtitle: 'Pedido · Transporte', location: 'Ponto Chique', type: 'pedido' },
  { id: 'colheita', title: 'Ajuda na colheita', category: 'empregos', description: 'Exemplo de trabalho temporário na roça. Antes de aceitar uma vaga, confirme as condições diretamente.', subtitle: 'Trabalho na roça · Temporário', location: 'Zona rural', type: 'oferta' },
  { id: 'procuro-trabalho', title: 'Procuro trabalho como ajudante', category: 'empregos', description: 'Exemplo de pessoa procurando uma oportunidade de trabalho.', subtitle: 'Procuro trabalho', location: 'Ponto Chique', type: 'pedido' },
  { id: 'bicicleta', title: 'Bicicleta usada', category: 'classificados', description: 'Exemplo de bicicleta usada. O preço e a entrega seriam combinados diretamente.', subtitle: 'Bicicleta · Usada', location: 'Ponto Chique', type: 'oferta' },
  { id: 'ferramentas', title: 'Ferramentas para a roça', category: 'classificados', description: 'Exemplo de ferramentas usadas à venda ou para troca.', subtitle: 'Ferramentas · Usadas', location: 'Zona rural', type: 'oferta' },
  { id: 'cao', title: 'Cachorro encontrado', category: 'comunidade', description: 'Exemplo de aviso para ajudar um animal a voltar para sua família.', subtitle: 'Animais · Encontrados', location: 'Ponto Chique', type: 'anuncio' },
  { id: 'mutirao', title: 'Vamos cuidar da praça?', category: 'comunidade', description: 'Exemplo de convite para moradores se juntarem em uma atividade de cuidado com a praça.', subtitle: 'Ajuda · Voluntariado', location: 'Ponto Chique', type: 'pedido' },
  { id: 'artesanato', title: 'Artesanato feito à mão', category: 'comercio', description: 'Exemplo de produtos feitos à mão para presentear ou enfeitar a casa.', subtitle: 'Artesanato · Presentes', location: 'Ponto Chique', type: 'oferta' },
  { id: 'futebol', title: 'Encontro de futebol', category: 'eventos', description: 'Exemplo de evento para mostrar como divulgar uma partida entre moradores. Não é um evento confirmado.', subtitle: 'Esporte · Exemplo de evento', location: 'Ponto Chique', type: 'anuncio' },
  { id: 'oficina', title: 'Oficina de artesanato', category: 'eventos', description: 'Exemplo de encontro para aprender e compartilhar saberes. Não é um evento confirmado.', subtitle: 'Encontro · Exemplo de evento', location: 'Ponto Chique', type: 'anuncio' }
];

export function normalize(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

const searchAliases = {
  comercio: ['comercio local', 'loja'],
  loja: ['comercio', 'comercio local'],
  profissional: ['servicos', 'autonomo'],
  profissionais: ['servicos', 'autonomo'],
  servico: ['profissional', 'servicos'],
  saude: ['saude', 'medico', 'clinica'],
  oferta: ['promocoes', 'desconto'],
  ofertas: ['promocoes', 'desconto'],
  transporte: ['carona', 'caronas'],
  turismo: ['passeio', 'visita'],
  produtor: ['produtores', 'roca'],
  rural: ['produtores', 'roca'],
  produto: ['produtos', 'comercio'],
  promocao: ['promocoes', 'desconto'],
  descontos: ['desconto', 'promocoes'],
  eletricista: ['eletrica', 'eletricidade', 'instalacao'],
  eletrica: ['eletricista', 'eletricidade'],
  encanador: ['encanamento', 'hidraulica'],
  encanamento: ['encanador', 'hidraulica'],
  emprego: ['trabalho', 'vaga'],
  trabalho: ['emprego', 'vaga'],
  vaga: ['emprego', 'trabalho']
};

export function expandSearchTerms(value) {
  const search = normalize(value);
  if (!search) return [];
  const terms = new Set([search]);
  for (const word of search.split(/\s+/)) {
    for (const alias of searchAliases[word] || []) terms.add(alias);
  }
  return [...terms];
}

export function filterListings(listings, category, query) {
  const searchTerms = expandSearchTerms(query);
  return listings.filter(item => (!category || item.category === category) &&
    (!searchTerms.length || searchTerms.some(search =>
      normalize([item.title, item.description, item.subtitle, item.location, categoryById(item.category)?.name]
        .filter(Boolean).join(' ')).includes(search))));
}

function categoryById(id) {
  return categories.find(category => category.id === id);
}

export function validateListing(form) {
  const errors = {};
  if (form.title.trim().length < 5 || form.title.trim().length > 100) errors.title = 'Informe um título entre 5 e 100 caracteres.';
  if (form.description.trim().length < 20 || form.description.trim().length > 2000) errors.description = 'Informe uma descrição entre 20 e 2.000 caracteres.';
  if (!categories.some(category => category.id === form.category)) errors.category = 'Escolha uma categoria.';
  return errors;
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
