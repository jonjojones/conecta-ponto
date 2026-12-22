import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ExternalLink, GraduationCap, HeartPulse, Landmark, MapPin, Minus, Phone, Plus, RotateCcw, Shield, Ship, Trees, X } from 'lucide-react';
import { CONTACT_EMAIL } from '../data.js';
import { MAP_SIZE, areas, houses, river, streetLabels, streets } from '../mapData.js';
import { SOURCES_CHECKED, mapCategories, mapCategoryById, mapPins, mapPlaces, osmLink, telLink, toMap } from '../mapPlaces.js';

const { width: W, height: H } = MAP_SIZE;
const icons = { saude: HeartPulse, prefeitura: Landmark, educacao: GraduationCap, seguranca: Shield, lazer: Trees, transporte: Ship };
const MAX_ZOOM = 5;
const CENTER = toMap(-16.6312, -45.0638);
const PRACA = toMap(-16.63285, -45.06439);
const HOUSE_COLORS = [['#f6eedc', '#cf8f6c'], ['#f2d48f', '#b9714f'], ['#f7e3d3', '#cd8a69'], ['#e8efe0', '#a86a4a']];
const TITLE = toMap(-16.6270, -45.0590);
const HILLS = [toMap(-16.6378, -45.0580), toMap(-16.6268, -45.0668)];
// The map always shows its full height. On a narrow screen it is taller than its width allows,
// so it shows only part of the width (vw, in map units) and can be dragged sideways.
const clampView = ({ k, x, y }, vw) => {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, k));
  return { k: zoom, x: Math.min(0, Math.max(vw - W * zoom, x)), y: Math.min(0, Math.max(H - H * zoom, y)) };
};
const viewAround = ([cx, cy], k, vw) => clampView({ k, x: vw / 2 - cx * k, y: H / 2 - cy * k }, vw);
const PREFEITURA_PAGES = [['estabelecimentos-de-saude', 'Prefeitura – lista de saúde'], ['secretarias', 'Prefeitura – secretarias'], ['telefones-uteis', 'Prefeitura – telefones úteis'], ['fale-conosco', 'Prefeitura – contato']];
const sourceName = url => url.includes('openstreetmap') ? 'OpenStreetMap'
  : url.includes('pontochique.mg.gov.br') ? (PREFEITURA_PAGES.find(([part]) => url.includes(part))?.[1] || 'site da Prefeitura')
    : new URL(url).hostname.replace(/^www\./, '');

// Small fixed doodles: trees along the riverbank and in the squares.
const TREES = [[-16.6270, -45.0700], [-16.6290, -45.0712], [-16.6340, -45.0705], [-16.6365, -45.0690], [-16.6380, -45.0712],
  [-16.6298, -45.0655], [-16.6320, -45.0598], [-16.6262, -45.0630], [-16.6355, -45.0610], [-16.6328, -45.0659]].map(([lat, lon]) => toMap(lat, lon));

export default function MapPage({ navigate }) {
  const id = useId().replace(/:/g, '');
  const svgRef = useRef(null);
  const cardRef = useRef(null);
  const vwRef = useRef(W);
  const [category, setCategory] = useState('');
  const [selected, setSelected] = useState(null);
  const [pxPerUnit, setPxPerUnit] = useState(0.4);
  const [vw, setVw] = useState(W);
  const [view, setView] = useState(() => viewAround(CENTER, 1, W));
  const drag = useRef({ pointers: new Map(), moved: 0 });

  const visiblePlaces = useMemo(() => mapPlaces.filter(place => !category || place.category === category), [category]);
  const pins = useMemo(() => mapPins(visiblePlaces), [visiblePlaces]);
  const selectedPlaces = selected ? mapPlaces.filter(place => selected.includes(place.spot || place.id)) : [];
  const highlighted = selectedPlaces.find(place => place.where === 'street')?.street;

  useEffect(() => {
    const svg = svgRef.current;
    let first = true;
    const measure = () => {
      const box = svg.getBoundingClientRect();
      if (!box.height) return;
      const ppu = box.height / H;
      const width = Math.min(W, box.width / ppu);
      vwRef.current = width;
      setPxPerUnit(ppu);
      setVw(width);
      // Start close enough to read street names: about one screen pixel per map unit.
      if (first) { first = false; setView(viewAround(CENTER, Math.max(1, Math.min(3, 0.95 / ppu)), width)); }
      else setView(current => clampView(current, width));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(svg);
    // Wheel zoom needs a non-passive listener so the page does not scroll at the same time.
    const wheel = event => {
      event.preventDefault();
      const [px, py] = toSvg(event.clientX, event.clientY);
      setView(current => zoomAt(current, px, py, event.deltaY < 0 ? 1.25 : 0.8));
    };
    svg.addEventListener('wheel', wheel, { passive: false });
    return () => { observer.disconnect(); svg.removeEventListener('wheel', wheel); };
  }, []);

  function toSvg(clientX, clientY) {
    const box = svgRef.current.getBoundingClientRect();
    return [((clientX - box.left) / box.width) * vwRef.current, ((clientY - box.top) / box.height) * H];
  }
  function zoomAt(current, px, py, factor) {
    const k = Math.min(MAX_ZOOM, Math.max(1, current.k * factor));
    const ratio = k / current.k;
    return clampView({ k, x: px - (px - current.x) * ratio, y: py - (py - current.y) * ratio }, vwRef.current);
  }

  function down(event) {
    drag.current.pointers.set(event.pointerId, toSvg(event.clientX, event.clientY));
    drag.current.moved = 0;
  }
  function move(event) {
    const pointers = drag.current.pointers;
    if (!pointers.has(event.pointerId)) return;
    const previous = [...pointers.values()];
    const point = toSvg(event.clientX, event.clientY);
    const old = pointers.get(event.pointerId);
    pointers.set(event.pointerId, point);
    if (pointers.size === 1) {
      drag.current.moved += Math.hypot(point[0] - old[0], point[1] - old[1]) * pxPerUnit;
      setView(current => clampView({ ...current, x: current.x + point[0] - old[0], y: current.y + point[1] - old[1] }, vwRef.current));
    } else if (pointers.size === 2) {
      // Pinch: zoom by the change in distance between the two fingers, around their middle.
      const [a, b] = previous;
      const [c, d] = [...pointers.values()];
      const before = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const after = Math.hypot(c[0] - d[0], c[1] - d[1]);
      drag.current.moved = 99;
      if (before > 0) setView(current => zoomAt(current, (c[0] + d[0]) / 2, (c[1] + d[1]) / 2, after / before));
    }
  }
  function up(event) { drag.current.pointers.delete(event.pointerId); }

  function choose(key, focus) {
    setSelected([key]);
    if (focus) setView(current => viewAround(focus, Math.max(current.k, 2.4), vwRef.current));
  }
  function chooseFromList(place) {
    const key = place.spot || place.id;
    if (place.where === 'exact' || place.where === 'approx') choose(key, toMap(place.lat, place.lon));
    else if (place.where === 'offmap') choose(key, [40, H - 40]);
    else setSelected([key]);
    if (place.where !== 'none') svgRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  useEffect(() => {
    // On phones the card sits under the map; bring it into view when a place is chosen.
    if (selected && cardRef.current && getComputedStyle(cardRef.current).position !== 'absolute') cardRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [selected]);

  const unit = 1 / pxPerUnit; // SVG units per screen pixel, so pins keep their size at any zoom
  const labelSize = 9;
  const showLabels = labelSize * view.k * pxPerUnit >= 6.5;
  // Group pins that would overlap on screen at the current zoom; the selected one is drawn last.
  const clusters = [];
  for (const pin of pins) {
    const xy = [pin.xy[0] * view.k + view.x, pin.xy[1] * view.k + view.y];
    const near = clusters.find(cluster => Math.hypot(cluster.xy[0] - xy[0], cluster.xy[1] - xy[1]) < 32 * unit);
    if (near) {
      near.pins.push(pin);
      near.xy = [(near.xy[0] * (near.pins.length - 1) + xy[0]) / near.pins.length, (near.xy[1] * (near.pins.length - 1) + xy[1]) / near.pins.length];
    } else clusters.push({ xy, pins: [pin] });
  }
  clusters.sort((a, b) => Number(Boolean(selected?.some(key => a.pins.some(pin => pin.id === key)))) - Number(Boolean(selected?.some(key => b.pins.some(pin => pin.id === key)))));
  const balsa = [Math.max(24, toMap(-16.65887, -45.07715)[0] + 60), H - 26];

  return <div className="page map-page">
    <div className="map-heading">
      <h1>Mapa de Ponto Chique</h1>
      <p className="muted">Serviços públicos da cidade num desenho feito à mão sobre as ruas de verdade. Toque num ponto para ver endereço, horário e telefone.</p>
    </div>

    <div className="chips" role="group" aria-label="Filtrar o mapa">
      <button className={`chip ${category ? '' : 'selected'}`} onClick={() => setCategory('')}>Tudo</button>
      {mapCategories.map(item => {
        const Icon = icons[item.id];
        return <button key={item.id} className={`chip ${category === item.id ? 'selected' : ''}`} onClick={() => { setCategory(item.id); setSelected(null); }}><Icon size={18} /> {item.name}</button>;
      })}
    </div>

    <div className="map-frame">
      <svg ref={svgRef} className="sketch-map" viewBox={`0 0 ${vw} ${H}`} role="img"
        aria-label="Mapa desenhado de Ponto Chique, com as ruas, a Praça Santana e o Rio São Francisco"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}
        onClick={() => { if (drag.current.moved < 6) setSelected(null); }}>
        <defs>
          <filter id={`pencil-${id}`} x="-2%" y="-2%" width="104%" height="104%">
            <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="4" />
            <feDisplacementMap in="SourceGraphic" scale="2.6" />
          </filter>
          <filter id={`wash-${id}`} x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="3" seed="9" />
            <feDisplacementMap in="SourceGraphic" scale="10" />
          </filter>
          <filter id={`paper-${id}`}>
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="2" />
            <feColorMatrix values="0 0 0 0 0.45  0 0 0 0 0.36  0 0 0 0 0.22  0 0 0 0.07 0" />
          </filter>
          <pattern id={`waves-${id}`} width="38" height="16" patternUnits="userSpaceOnUse">
            <path d="M3 9 q5 -5 10 0 t10 0" fill="none" stroke="#e9f3f1" strokeWidth="1.2" strokeLinecap="round" opacity=".8" />
          </pattern>
          <pattern id={`hatch-${id}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
            <line x1="0" y1="0" x2="0" y2="6" stroke="#c9a96b" strokeWidth="1.2" />
          </pattern>
        </defs>

        <rect width={W} height={H} fill="#fbf3e2" />
        <rect width={W} height={H} filter={`url(#paper-${id})`} />

        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          {/* River: a watercolour wash, wave strokes and a pencilled bank. */}
          <path d={river} fill="#a9cfcc" filter={`url(#wash-${id})`} />
          <path d={river} fill={`url(#waves-${id})`} />
          <path d={river} fill="none" stroke="#3a6f79" strokeWidth="1.4" filter={`url(#pencil-${id})`} />
          <text className="map-river-label" transform={`translate(${toMap(-16.6335, -45.0742).join(' ')}) rotate(-78)`}>Rio São Francisco</text>
          <g transform={`translate(${toMap(-16.6290, -45.0738).join(' ')})`} className="map-doodle">
            <path d="M-16 0 Q0 7 16 0 Z" fill="#8a5a3c" /><line x1="2" y1="0" x2="10" y2="-14" stroke="#5a3b26" strokeWidth="1.2" />
          </g>

          <g filter={`url(#wash-${id})`} opacity=".9">
            {areas.map((area, index) => <path key={index} d={area.d}
              fill={area.kind === 'park' ? '#bcd39a' : area.kind === 'pitch' ? '#cfe0a8' : area.kind === 'cemetery' ? '#ddd6c4' : '#f1dfb6'} />)}
          </g>
          {areas.filter(area => area.kind === 'school').map((area, index) => <path key={index} d={area.d} fill={`url(#hatch-${id})`} opacity=".6" />)}

          <g filter={`url(#pencil-${id})`} strokeLinecap="round" strokeLinejoin="round" fill="none">
            {streets.map((street, index) => <path key={`c${index}`} d={street.d} stroke="#7d705c" strokeWidth={street.major ? 9 : 6.5} />)}
            {streets.map((street, index) => <path key={`f${index}`} d={street.d} stroke={street.major ? '#f3d9a4' : '#fffaf0'} strokeWidth={street.major ? 7 : 4.6} />)}
            {highlighted && streets.filter(street => street.name === highlighted).map((street, index) =>
              <path key={`h${index}`} d={street.d} stroke="#c95a26" strokeWidth="5" opacity=".75" />)}
          </g>

          <g className="map-doodle">
            {houses.map(([x, y, variant, angle], index) => {
              const [wall, roof] = HOUSE_COLORS[variant];
              return <g key={index} transform={`translate(${x} ${y}) rotate(${angle})`}>
                <rect x="-3.6" y="-2.6" width="7.2" height="5.2" fill={wall} stroke="#7d6a52" strokeWidth=".55" />
                <path d="M-4.4 -2.4 L0 -5.6 L4.4 -2.4 Z" fill={roof} stroke="#7d6a52" strokeWidth=".55" />
              </g>;
            })}
            {HILLS.map(([x, y], index) => <path key={index} transform={`translate(${x} ${y})`} fill="none" stroke="#a08c6a" strokeWidth="1.3" strokeLinecap="round"
              d="M-40 0 Q-26 -22 -10 0 M-18 0 Q2 -30 22 0 M14 0 Q28 -16 42 0" />)}
            <g transform={`translate(${TITLE[0]} ${TITLE[1]}) rotate(-4)`}>
              <path d="M-78 -20 Q0 -28 78 -20 L72 0 L78 20 Q0 12 -78 20 L-72 0 Z" fill="#fffaf0" stroke="#7d705c" strokeWidth="1.3" />
              <text className="map-title" y="2" textAnchor="middle">Ponto Chique</text>
              <text className="map-subtitle" y="14" textAnchor="middle">Minas Gerais</text>
            </g>
          </g>

          {showLabels && streetLabels.map((label, index) => <g key={label.name}>
            <path id={`label-${id}-${index}`} d={label.d} fill="none" />
            <text className="map-street-label" fontSize={labelSize}><textPath href={`#label-${id}-${index}`} startOffset="50%" textAnchor="middle">{label.name}</textPath></text>
          </g>)}

          <g className="map-doodle" filter={`url(#pencil-${id})`}>
            {TREES.map(([x, y], index) => <g key={index} transform={`translate(${x} ${y})`}>
              <line x1="0" y1="2" x2="0" y2="9" stroke="#6b5136" strokeWidth="1.4" />
              <circle r="6" fill="#9bb37a" stroke="#4d6b3a" strokeWidth="1" />
            </g>)}
            {/* The coreto in Praça Santana. */}
            <g transform={`translate(${PRACA[0] + 4} ${PRACA[1] - 2})`}>
              <path d="M-9 -2 L0 -10 L9 -2 Z" fill="#cd8a69" stroke="#6b3f2a" strokeWidth="1" />
              <rect x="-7" y="-2" width="14" height="8" fill="#f7efdf" stroke="#6b3f2a" strokeWidth="1" />
              <line x1="-3" y1="-2" x2="-3" y2="6" stroke="#6b3f2a" strokeWidth=".8" />
              <line x1="3" y1="-2" x2="3" y2="6" stroke="#6b3f2a" strokeWidth=".8" />
            </g>
          </g>
        </g>

        {/* Fixed decorations, drawn over the map at screen size. */}
        <g transform={`translate(${vw - 48 * unit} ${48 * unit}) scale(${unit})`} className="map-compass" aria-hidden="true">
          <circle r="22" fill="#fbf3e2" stroke="#7d705c" strokeWidth="1.2" />
          <path d="M0 -18 L5 0 L0 18 L-5 0 Z" fill="#7d705c" /><path d="M0 -18 L5 0 L-5 0 Z" fill="#c95a26" />
          <text y="-25" textAnchor="middle" fontSize="11" fontWeight="700" fill="#5a4e3c">N</text>
        </g>
        <g className="map-balsa" transform={`translate(${balsa[0]} ${balsa[1]}) scale(${unit})`}
          onClick={event => { event.stopPropagation(); if (drag.current.moved < 6) setSelected(['balsa']); }}>
          <rect x="-4" y="-16" width="128" height="30" rx="15" fill="#fff" stroke="#3a6f79" strokeWidth="1.5" />
          <Ship x="6" y="-11" size={20} color="#3a6f79" />
          <text x="32" y="4" fontSize="13" fontWeight="700" fill="#3a6f79">Balsa · 3 km ↓</text>
        </g>

        {clusters.map(cluster => {
          const [sx, sy] = cluster.xy;
          if (sx < -20 || sy < -20 || sx > vw + 20 || sy > H + 20) return null;
          const places = cluster.pins.flatMap(pin => pin.places);
          const ids = cluster.pins.map(pin => pin.id);
          const kinds = [...new Set(places.map(place => place.category))];
          const color = kinds.length === 1 ? mapCategoryById(kinds[0]).color : '#5a4e3c';
          const Icon = icons[kinds[0]];
          const active = Boolean(selected?.some(key => ids.includes(key)));
          const label = places.map(place => place.name).join(', ');
          // Pins too close to tell apart at this zoom: a tap zooms in, or lists them all at full zoom.
          const open = () => {
            if (cluster.pins.length > 1 && view.k < MAX_ZOOM - 0.01) setView(current => zoomAt(current, sx, sy, 2));
            else setSelected(ids);
          };
          return <g key={ids.join('+')} className={`map-pin ${active ? 'active' : ''}`} transform={`translate(${sx} ${sy}) scale(${unit * (active ? 1.25 : 1)})`}
            role="button" tabIndex="0" aria-label={cluster.pins.length > 1 ? `${places.length} lugares: ${label}` : label}
            onClick={event => { event.stopPropagation(); if (drag.current.moved < 6) open(); }}
            onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } }}>
            <path d="M0 0 C-4 -8 -14 -12 -14 -24 A14 14 0 1 1 14 -24 C14 -12 4 -8 0 0 Z" fill="#fff" stroke={color} strokeWidth="2.4"
              strokeDasharray={cluster.pins.some(pin => pin.approx) ? '5 3' : undefined} />
            <circle cy="-24" r="10" fill={color} />
            {kinds.length === 1 ? <Icon x="-7" y="-31" size={14} color="#fff" strokeWidth={2.4} /> : <text y="-20" textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff">{places.length}</text>}
            {kinds.length === 1 && places.length > 1 && <g transform="translate(11 -36)"><circle r="7" fill="#2f2b24" /><text y="3.5" textAnchor="middle" fontSize="10" fontWeight="700" fill="#fff">{places.length}</text></g>}
          </g>;
        })}
      </svg>

      <div className="map-controls">
        <button onClick={() => setView(current => zoomAt(current, vw / 2, H / 2, 1.4))} aria-label="Aproximar"><Plus size={20} /></button>
        <button onClick={() => setView(current => zoomAt(current, vw / 2, H / 2, 1 / 1.4))} aria-label="Afastar"><Minus size={20} /></button>
        <button onClick={() => setView(viewAround(CENTER, 1, vw))} aria-label="Ver a cidade inteira"><RotateCcw size={18} /></button>
      </div>
      <a className="map-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer"><span className="map-credit-long">Ruas </span>© <span className="map-credit-long">colaboradores do </span>OpenStreetMap</a>

      {selectedPlaces.length > 0 && <div ref={cardRef} className="map-card" role="dialog" aria-label="Detalhes do lugar">
        <button className="map-card-close" onClick={() => setSelected(null)} aria-label="Fechar"><X size={20} /></button>
        {selectedPlaces.map(place => <PlaceDetails key={place.id} place={place} />)}
      </div>}
    </div>

    <section className="panel map-list">
      <h2>{category ? mapCategoryById(category).name : 'Todos os lugares'}</h2>
      <ul className="row-list">
        {visiblePlaces.map(place => {
          const Icon = icons[place.category];
          return <li key={place.id}>
            <button className={`row ${selected?.includes(place.spot || place.id) ? 'unread' : ''}`} onClick={() => chooseFromList(place)}>
              <span className="map-list-icon" style={{ background: mapCategoryById(place.category).color }}><Icon size={16} color="#fff" /></span>
              <span><strong>{place.name}</strong><small>{place.address || (place.phone ? `Telefone ${place.phone}` : 'Endereço não publicado')}{place.where === 'none' ? ' · sem lugar no mapa' : place.where === 'street' ? ' · rua marcada no mapa' : ''}</small></span>
            </button>
          </li>;
        })}
      </ul>
    </section>

    <section className="panel">
      <h2>Comércio</h2>
      <p>Ainda não há lojas, bares e outros comércios no mapa: as fontes públicas que consultamos não listam os comércios de Ponto Chique, e não colocamos nada que não pudemos conferir.</p>
      <p>Tem um comércio ou viu algo errado? Escreva para <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. Para divulgar agora, você pode <button className="link-button" onClick={() => navigate('/publicar')}>publicar no mural</button>.</p>
    </section>

    <p className="muted">Endereços, horários e telefones dos serviços públicos vêm do site da Prefeitura de Ponto Chique e da lista de estabelecimentos de saúde de maio de 2026; ruas e alguns lugares, do OpenStreetMap. Consultados em {SOURCES_CHECKED}. Confirme por telefone antes de ir. Pinos tracejados marcam um local aproximado. Este mapa não é da Prefeitura.</p>
  </div>;
}

function PlaceDetails({ place }) {
  const category = mapCategoryById(place.category);
  return <article className="map-place">
    <p className="map-place-kind" style={{ color: category.color }}>{category.name}</p>
    <h2>{place.name}</h2>
    {place.address && <p><MapPin size={16} aria-hidden="true" /> {place.address}{place.where === 'approx' ? ' (local aproximado no mapa)' : place.where === 'street' ? ' (a rua está marcada no mapa)' : ''}</p>}
    {place.hours && <p className="muted">{place.hours}</p>}
    {place.details && <p>{place.details}</p>}
    <div className="map-place-links">
      {place.phone && <a className="secondary-button" href={telLink(place.phone)}><Phone size={16} /> {place.phone}</a>}
      {(place.where === 'exact' || place.where === 'approx' || place.where === 'offmap') && <a href={osmLink(place)} target="_blank" rel="noreferrer">Abrir no OpenStreetMap <ExternalLink size={14} /></a>}
    </div>
    <p className="map-place-source">Fonte: {place.sources.map((url, index) => <React.Fragment key={url}>{index ? ', ' : ''}<a href={url} target="_blank" rel="noreferrer">{sourceName(url)}</a></React.Fragment>)}</p>
  </article>;
}
