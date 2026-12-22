import { MAP_BOUNDS, MAP_SIZE } from './mapData.js';

// Public places on the /mapa sketch. Only what a source states: the Prefeitura's website and
// its list of health establishments (May 2026), and OpenStreetMap. Nothing is guessed.
//
// where:
//   exact   the spot is on OpenStreetMap
//   approx  the street or square is known but not the exact spot; drawn with a dashed pin
//   street  only the street is known and it is long; the street lights up, no pin
//   none    no published address; listed below the map with its phone
// Places with the same `spot` share one pin.

const PREFEITURA = 'https://pontochique.mg.gov.br/fale-conosco';
const SECRETARIAS = 'https://pontochique.mg.gov.br/secretarias';
const TELEFONES = 'https://pontochique.mg.gov.br/telefones-uteis';
const SAUDE = 'https://pontochique.mg.gov.br/documento/relacao-de-estabelecimentos-de-saude--horarios-prestadores-de-servicos--local-e-especialidades-1160';
const OSM = 'https://www.openstreetmap.org/';
const OFFICE_HOURS = 'Segunda a sexta, 7h às 11h e 13h às 17h';

export const mapCategories = [
  { id: 'saude', name: 'Saúde', color: '#c0392b' },
  { id: 'prefeitura', name: 'Prefeitura e serviços', color: '#315b32' },
  { id: 'educacao', name: 'Escolas', color: '#b7791f' },
  { id: 'seguranca', name: 'Segurança', color: '#2c5282' },
  { id: 'lazer', name: 'Praças e lazer', color: '#6b8e23' },
  { id: 'transporte', name: 'Balsa', color: '#3a6f79' },
  { id: 'comercio', name: 'Comércio', color: '#8a4f7d' }
];
export const mapCategoryById = id => mapCategories.find(category => category.id === id);

export const mapPlaces = [
  {
    id: 'prefeitura', category: 'prefeitura', where: 'exact', lat: -16.63316, lon: -45.06313,
    name: 'Prefeitura Municipal de Ponto Chique',
    address: "Praça Sant'Ana, 242 – Centro", hours: OFFICE_HOURS, phone: '(38) 3624-9120',
    details: 'As secretarias municipais atendem no mesmo endereço: Saúde; Educação; Obras e Transportes; Agricultura, Abastecimento e Desenvolvimento Econômico; Cultura, Esporte, Lazer e Turismo; Meio Ambiente e Serviços Urbanos; Desenvolvimento e Promoção Social; Administração, Fazenda e Planejamento; e Governo.',
    sources: [PREFEITURA, SECRETARIAS]
  },
  {
    id: 'cartorio', category: 'prefeitura', where: 'approx', lat: -16.63282, lon: -45.06372,
    name: 'Cartório de Registro Civil e Tabelionato de Notas',
    address: 'Praça Santana, 211', hours: 'Segunda a sexta, 8h às 11h e 13h às 17h', phone: '(38) 3624-9135',
    details: 'Nascimentos, casamentos, óbitos e escrituras.',
    sources: ['https://www.cidade-brasil.com.br/municipio-ponto-chique.html']
  },
  {
    id: 'ubs-augusto-ramos', category: 'saude', where: 'exact', lat: -16.62927, lon: -45.06237,
    name: 'Unidade Básica de Saúde Augusto Ramos – urgência e emergência',
    address: 'Avenida Durreizão, s/n – Novo Horizonte', hours: 'Aberta 24 horas',
    details: 'Atendimento de urgência e emergência em tempo integral: consulta médica, avaliação de enfermagem, eletrocardiograma e testes rápidos. Tem leitos de observação e encaminha para hospitais maiores quando precisa.',
    sources: [SAUDE, OSM]
  },
  {
    id: 'ubs-antonio-colivan', category: 'saude', where: 'approx', spot: 'novo-horizonte', lat: -16.62871, lon: -45.06239,
    name: 'Unidade Básica de Saúde Antônio Colivan (PSF)',
    address: 'Avenida Durreizão, s/n – Novo Horizonte', hours: OFFICE_HOURS,
    details: 'Consultas, vacinação, exames de rotina, testes rápidos, dentista, visitas em casa e grupos de apoio.',
    sources: [SAUDE]
  },
  {
    id: 'sala-de-vacina', category: 'saude', where: 'approx', spot: 'novo-horizonte', lat: -16.62871, lon: -45.06239,
    name: 'Sala de Vacina',
    address: 'Avenida Durreizão, s/n – Novo Horizonte', hours: OFFICE_HOURS,
    details: 'Vacinas do calendário nacional e campanhas de vacinação.',
    sources: [SAUDE]
  },
  {
    id: 'centro-especialidades', category: 'saude', where: 'approx', spot: 'novo-horizonte', lat: -16.62871, lon: -45.06239,
    name: 'Centro de Especialidades',
    address: 'Avenida Durreizão, s/n – Novo Horizonte', hours: OFFICE_HOURS,
    details: 'Nutricionista, fonoaudiólogo e psicólogo; coleta de exames de laboratório; uma vez por mês, especialistas pelo consórcio CIMESF (psiquiatria, cardiologia, pediatria, ortopedia, ultrassom e outros).',
    sources: [SAUDE]
  },
  {
    id: 'ubs-saude-para-todos', category: 'saude', where: 'approx', lat: -16.63290, lon: -45.06480,
    name: 'Unidade Básica de Saúde Saúde para Todos (PSF)',
    address: 'Praça Santana', hours: OFFICE_HOURS,
    details: 'Consultas, vacinação, exames de rotina, testes rápidos, dentista, visitas em casa e grupos de apoio.',
    sources: [SAUDE]
  },
  {
    id: 'fisioterapia', category: 'saude', where: 'approx', lat: -16.62900, lon: -45.06258,
    name: 'Unidade de Fisioterapia',
    address: 'Rua Luiz Cupim, s/n – Centro', hours: OFFICE_HOURS,
    details: 'Reabilitação com exercícios, terapia manual e eletroterapia.',
    sources: [SAUDE]
  },
  {
    id: 'farmacia-de-minas', category: 'saude', where: 'street', street: 'Rua João Ramos',
    name: 'Farmácia de Minas',
    address: 'Rua João Ramos, s/n – Centro', hours: OFFICE_HOURS,
    details: 'Remédios de graça pelo SUS, da lista do programa Farmácia de Minas.',
    sources: [SAUDE]
  },
  {
    id: 'vigilancia', category: 'saude', where: 'street', street: 'Rua do Reizão',
    name: 'Vigilância Sanitária e Epidemiológica',
    address: 'Avenida Durreizão, 48 – Novo Tempo', hours: OFFICE_HOURS,
    details: 'Fiscalização de alimentos e comércio, controle de mosquitos e de surtos.',
    sources: [SAUDE]
  },
  {
    id: 'academia-de-saude', category: 'saude', where: 'none',
    name: 'Academia de Saúde',
    address: 'Rua A, s/n – Novo Tempo', hours: OFFICE_HOURS,
    details: 'Atividades físicas e práticas artísticas e culturais para a saúde.',
    sources: [SAUDE]
  },
  {
    id: 'escola-municipal', category: 'educacao', where: 'exact', lat: -16.63015, lon: -45.06225,
    name: 'Escola Municipal', details: 'O nome da escola não está no OpenStreetMap.', sources: [OSM]
  },
  {
    id: 'escola-estadual', category: 'educacao', where: 'exact', lat: -16.62995, lon: -45.06380,
    name: 'Escola Estadual', details: 'O nome da escola não está no OpenStreetMap.', sources: [OSM]
  },
  {
    id: 'escola-alzira-veloso', category: 'educacao', where: 'none',
    name: 'Escola Municipal Alzira Veloso', address: 'Rua Antônio Adão Veloso Clementino, 109',
    details: 'Ensino fundamental, anos iniciais, de manhã.',
    sources: ['https://www.escol.as/356822-em-alzira-veloso']
  },
  {
    id: 'policia', category: 'seguranca', where: 'exact', lat: -16.63372, lon: -45.06303,
    name: 'Polícia', details: 'Marcado no OpenStreetMap, sem nome.', sources: [OSM]
  },
  {
    id: 'praca-santana', category: 'lazer', where: 'exact', lat: -16.63285, lon: -45.06439,
    name: 'Praça Santana e coreto', address: 'Centro',
    details: 'A praça central, com o coreto.',
    sources: [OSM, 'https://pontochique.mg.gov.br/']
  },
  {
    id: 'campo', category: 'lazer', where: 'exact', lat: -16.63145, lon: -45.06849,
    name: 'Campo de futebol', sources: [OSM]
  },
  {
    id: 'balsa', category: 'transporte', where: 'offmap', lat: -16.65887, lon: -45.07715,
    name: 'Balsa Ponto Chique', details: 'Travessia do Rio São Francisco, cerca de 3 km ao sul da praça.',
    sources: [OSM]
  },
  { id: 'cras', category: 'prefeitura', where: 'none', name: 'CRAS', phone: '(38) 99814-5367', details: 'Centro de Referência de Assistência Social.', sources: [TELEFONES] },
  { id: 'conselho-tutelar', category: 'prefeitura', where: 'none', name: 'Conselho Tutelar', phone: '(38) 99730-8928', sources: [TELEFONES] },
  { id: 'procon', category: 'prefeitura', where: 'none', name: 'Procon', phone: '(38) 99979-9939', sources: [TELEFONES] },
  { id: 'ouvidoria', category: 'prefeitura', where: 'none', name: 'Ouvidoria da Prefeitura', phone: '(38) 99997-2829', sources: [TELEFONES] },
  { id: 'sala-mineira', category: 'prefeitura', where: 'none', name: 'Sala Mineira do Empreendedor', phone: '(38) 99814-1445', details: 'Apoio para abrir e regularizar um negócio.', sources: [TELEFONES] }
];

export const SOURCES_CHECKED = 'dezembro de 2026';

// Same projection as scripts/build-map.mjs.
const kx = Math.cos(((MAP_BOUNDS.south + MAP_BOUNDS.north) / 2) * Math.PI / 180);
const scale = MAP_SIZE.width / ((MAP_BOUNDS.east - MAP_BOUNDS.west) * kx);
export const toMap = (lat, lon) => [((lon - MAP_BOUNDS.west) * kx) * scale, (MAP_BOUNDS.north - lat) * scale];
export const fromMap = (x, y) => [MAP_BOUNDS.north - y / scale, MAP_BOUNDS.west + x / scale / kx];
export const insideMap = (lat, lon) => lat >= MAP_BOUNDS.south && lat <= MAP_BOUNDS.north && lon >= MAP_BOUNDS.west && lon <= MAP_BOUNDS.east;

// One pin per spot: places that share a spot share a pin. Shaped for SketchMap.
export function mapPins(places) {
  const pins = new Map();
  for (const place of places) {
    if (place.where !== 'exact' && place.where !== 'approx') continue;
    const key = place.spot || place.id;
    const pin = pins.get(key) || { id: key, lat: place.lat, lon: place.lon, category: place.category, approx: false, places: [] };
    pin.places.push(place);
    pin.approx = pin.approx || place.where === 'approx';
    pins.set(key, pin);
  }
  return [...pins.values()].map(pin => ({ ...pin, label: pin.places.map(place => place.name).join(', '), count: pin.places.length }));
}

export const telLink = phone => `tel:+55${phone.replace(/\D/g, '')}`;
export const osmLink = place => `https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lon}#map=18/${place.lat}/${place.lon}`;
