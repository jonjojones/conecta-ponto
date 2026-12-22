import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, MapPin, MessageCircle, Phone, Store, X } from 'lucide-react';
import { api } from '../api.js';
import { businessKindName, formatPhone } from '../business.js';
import { CONTACT_EMAIL } from '../data.js';
import { SOURCES_CHECKED, mapCategories, mapCategoryById, mapPins, mapPlaces, osmLink, telLink } from '../mapPlaces.js';
import SketchMap, { categoryIcons } from '../SketchMap.jsx';

const PREFEITURA_PAGES = [['estabelecimentos-de-saude', 'Prefeitura – lista de saúde'], ['secretarias', 'Prefeitura – secretarias'], ['telefones-uteis', 'Prefeitura – telefones úteis'], ['fale-conosco', 'Prefeitura – contato']];
const sourceName = url => url.includes('openstreetmap') ? 'OpenStreetMap'
  : url.includes('pontochique.mg.gov.br') ? (PREFEITURA_PAGES.find(([part]) => url.includes(part))?.[1] || 'site da Prefeitura')
    : new URL(url).hostname.replace(/^www\./, '');

// An approved business, in the same shape as the public places.
const businessPlace = business => ({
  id: `b-${business.id}`, businessId: business.id, category: 'comercio', where: 'exact', lat: business.lat, lon: business.lon,
  name: business.name, kind: businessKindName(business.category), address: business.address, hours: business.hours,
  details: business.description, phone: business.phone ? formatPhone(business.phone) : '', whatsapp: business.phone_is_whatsapp ? business.phone : '',
  sources: []
});

export default function MapPage({ navigate, isModerator, notify, fail }) {
  const cardRef = useRef(null);
  const [category, setCategory] = useState('');
  const [selected, setSelected] = useState(null);
  const [focus, setFocus] = useState(null);
  const [businesses, setBusinesses] = useState([]);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    api.listBusinesses().then(({ data }) => { if (active && data) setBusinesses(data.map(businessPlace)); });
    return () => { active = false; };
  }, [version]);

  const allPlaces = useMemo(() => [...mapPlaces, ...businesses], [businesses]);
  const visiblePlaces = useMemo(() => allPlaces.filter(place => !category || place.category === category), [allPlaces, category]);
  const pins = useMemo(() => mapPins(visiblePlaces), [visiblePlaces]);
  const selectedPlaces = selected ? allPlaces.filter(place => selected.includes(place.spot || place.id)) : [];
  const highlighted = selectedPlaces.find(place => place.where === 'street')?.street || '';

  useEffect(() => {
    // On phones the card sits under the map; bring it into view when a place is chosen.
    if (selected && cardRef.current && getComputedStyle(cardRef.current).position !== 'absolute') cardRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [selected]);

  function chooseFromList(place) {
    setSelected([place.spot || place.id]);
    if (place.where === 'exact' || place.where === 'approx') setFocus({ lat: place.lat, lon: place.lon });
    if (place.where !== 'none') document.querySelector('.map-page .map-frame')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  async function removeBusiness(place) {
    const note = window.prompt(`Tirar “${place.name}” do mapa? Quem cadastrou será avisado. Motivo (opcional):`, '');
    if (note === null) return;
    const { error } = await api.moderateBusiness(place.businessId, 'remove', note);
    if (error) { fail('Não foi possível tirar do mapa.'); return; }
    notify('Comércio tirado do mapa. Quem cadastrou foi avisado.');
    setSelected(null);
    setVersion(value => value + 1);
  }

  const addButton = <button className="primary-button" onClick={() => navigate('/mapa/cadastrar')}><Store size={20} /> Cadastrar meu comércio</button>;

  return <div className="page map-page">
    <div className="map-heading">
      <h1>Mapa de Ponto Chique</h1>
      <p className="muted">Serviços públicos e comércios da cidade num desenho feito à mão sobre as ruas de verdade. Toque num ponto para ver endereço, horário e telefone. Arraste para mover o mapa.</p>
    </div>

    <div className="chips" role="group" aria-label="Filtrar o mapa">
      <button className={`chip ${category ? '' : 'selected'}`} onClick={() => setCategory('')}>Tudo</button>
      {mapCategories.map(item => {
        const Icon = categoryIcons[item.id];
        return <button key={item.id} className={`chip ${category === item.id ? 'selected' : ''}`} onClick={() => { setCategory(item.id); setSelected(null); }}><Icon size={18} /> {item.name}</button>;
      })}
    </div>

    <SketchMap pins={pins} selected={selected} onSelect={setSelected} highlightStreet={highlighted} focus={focus} showBalsa={!category || category === 'transporte'}>
      {selectedPlaces.length > 0 && <div ref={cardRef} className="map-card" role="dialog" aria-label="Detalhes do lugar">
        <button className="map-card-close" onClick={() => setSelected(null)} aria-label="Fechar"><X size={20} /></button>
        {selectedPlaces.map(place => <PlaceDetails key={place.id} place={place} isModerator={isModerator} onRemove={removeBusiness} />)}
      </div>}
    </SketchMap>

    <section className="panel map-list">
      <h2>{category ? mapCategoryById(category).name : 'Todos os lugares'}</h2>
      {category === 'comercio' && !businesses.length && <p className="muted">Ainda não há comércios no mapa.</p>}
      <ul className="row-list">
        {visiblePlaces.map(place => {
          const Icon = categoryIcons[place.category];
          return <li key={place.id}>
            <button className={`row ${selected?.includes(place.spot || place.id) ? 'unread' : ''}`} onClick={() => chooseFromList(place)}>
              <span className="map-list-icon" style={{ background: mapCategoryById(place.category).color }}><Icon size={16} color="#fff" /></span>
              <span><strong>{place.name}</strong><small>{place.kind ? `${place.kind} · ` : ''}{place.address || (place.phone ? `Telefone ${place.phone}` : 'Endereço não publicado')}{place.where === 'none' ? ' · sem lugar no mapa' : place.where === 'street' ? ' · rua marcada no mapa' : ''}</small></span>
            </button>
          </li>;
        })}
      </ul>
    </section>

    <section className="panel">
      <h2>Tem um comércio?</h2>
      <p>Coloque seu comércio no mapa: nome, o que vende, endereço, horário e telefone. A administração confere antes de aparecer, para o mapa não ter lugares inventados.</p>
      {addButton}
      <p className="muted">Viu algo errado num serviço público? Escreva para <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>
    </section>

    <p className="muted">Endereços, horários e telefones dos serviços públicos vêm do site da Prefeitura de Ponto Chique e da lista de estabelecimentos de saúde de maio de 2026; ruas e alguns lugares, do OpenStreetMap. Consultados em {SOURCES_CHECKED}. Os comércios são informados pelos responsáveis e conferidos pela administração. Confirme por telefone antes de ir. Pinos tracejados marcam um local aproximado. Este mapa não é da Prefeitura.</p>
  </div>;
}

function PlaceDetails({ place, isModerator, onRemove }) {
  const category = mapCategoryById(place.category);
  return <article className="map-place">
    <p className="map-place-kind" style={{ color: category.color }}>{place.kind || category.name}</p>
    <h2>{place.name}</h2>
    {place.address && <p><MapPin size={16} aria-hidden="true" /> {place.address}{place.where === 'approx' ? ' (local aproximado no mapa)' : place.where === 'street' ? ' (a rua está marcada no mapa)' : ''}</p>}
    {place.hours && <p className="muted">{place.hours}</p>}
    {place.details && <p>{place.details}</p>}
    <div className="map-place-links">
      {place.whatsapp && <a className="whatsapp-button" href={`https://wa.me/${place.whatsapp}?text=${encodeURIComponent('Olá! Vi seu comércio no mapa do Conecta Ponto.')}`} target="_blank" rel="noreferrer"><MessageCircle size={16} /> WhatsApp</a>}
      {place.phone && <a className="secondary-button" href={telLink(place.phone)}><Phone size={16} /> {place.phone}</a>}
      {(place.where === 'exact' || place.where === 'approx' || place.where === 'offmap') && <a href={osmLink(place)} target="_blank" rel="noreferrer">Abrir no OpenStreetMap <ExternalLink size={14} /></a>}
    </div>
    {place.businessId
      ? <p className="map-place-source">Informado pelo responsável e conferido pela administração.</p>
      : <p className="map-place-source">Fonte: {place.sources.map((url, index) => <React.Fragment key={url}>{index ? ', ' : ''}<a href={url} target="_blank" rel="noreferrer">{sourceName(url)}</a></React.Fragment>)}</p>}
    {place.businessId && isModerator && <button className="link-button danger" onClick={() => onRemove(place)}>Tirar do mapa</button>}
  </article>;
}
