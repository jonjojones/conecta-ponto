import React, { memo, useEffect, useId, useRef, useState } from 'react';
import { GraduationCap, HeartPulse, Landmark, MapPinPlus, Minus, Plus, RotateCcw, Shield, Ship, Store, Trees } from 'lucide-react';
import { MAP_SIZE, areas, houses, river, streetLabels, streets } from './mapData.js';
import { fromMap, mapCategoryById, toMap } from './mapPlaces.js';
import { sketchPath } from './sketchPath.js';

// The pencil-sketch map of Ponto Chique, shared by /mapa, the business form and moderation.
//   pins        [{ id, lat, lon, category, approx, label }]; pins that overlap on screen merge
//   selected    ids of the selected pins; onSelect(ids or null)
//   focus       { lat, lon } to centre on (a new object each time)
//   onPick      when set, tapping the map picks a spot: onPick(lat, lon); `picked` shows it
//   children    drawn over the map (the details card)

const { width: W, height: H } = MAP_SIZE;
export const categoryIcons = { saude: HeartPulse, prefeitura: Landmark, educacao: GraduationCap, seguranca: Shield, lazer: Trees, transporte: Ship, comercio: Store };
const MAX_ZOOM = 5;
const DRAG_START = 6; // screen pixels before a press becomes a drag, so taps still reach pins
const CENTER = toMap(-16.6312, -45.0638);
const PRACA = toMap(-16.63285, -45.06439);
const HOUSE_COLORS = [['#f6eedc', '#cf8f6c'], ['#f2d48f', '#b9714f'], ['#f7e3d3', '#cd8a69'], ['#e8efe0', '#a86a4a']];
const TITLE = toMap(-16.6270, -45.0590);
const HILLS = [toMap(-16.6378, -45.0580), toMap(-16.6268, -45.0668)];
const TREES = [[-16.6270, -45.0700], [-16.6290, -45.0712], [-16.6340, -45.0705], [-16.6365, -45.0690], [-16.6380, -45.0712],
  [-16.6298, -45.0655], [-16.6320, -45.0598], [-16.6262, -45.0630], [-16.6355, -45.0610], [-16.6328, -45.0659]].map(([lat, lon]) => toMap(lat, lon));
const LABEL_SIZE = 9;

// The hand-drawn look, worked out once: a loose watercolour edge for the river and green areas,
// a slight pencil wobble for the streets and the river bank.
const WASH = { amount: 5, frequency: 0.02, step: 6, seed: 9 };
const RIVER_WASH = sketchPath(river, WASH);
const RIVER_BANK = sketchPath(river);
const AREAS = areas.map(area => ({ ...area, wash: sketchPath(area.d, WASH) }));
const STREETS = streets.map(street => ({ ...street, sketch: sketchPath(street.d) }));

// The map always shows its full height; vw is how many map units fit across the frame. On a narrow
// screen that is less than the map, which can then be dragged sideways; on a wide screen it can be
// more, and the drawing is centred until it is zoomed in far enough to fill the frame.
const clampView = ({ k, x, y }, vw) => {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, k));
  const left = W * zoom <= vw ? (vw - W * zoom) / 2 : Math.min(0, Math.max(vw - W * zoom, x));
  return { k: zoom, x: left, y: Math.min(0, Math.max(H - H * zoom, y)) };
};
const viewAround = ([cx, cy], k, vw) => clampView({ k, x: vw / 2 - cx * k, y: H / 2 - cy * k }, vw);

// Everything under the pins: drawn again only when the street labels or the highlight change,
// not on every frame of a drag (the parent just moves it).
const MapDrawing = memo(function MapDrawing({ id, highlightStreet, showLabels }) {
  return <>
    {/* River: a watercolour wash, wave strokes and a pencilled bank. */}
    <path d={RIVER_WASH} fill="#a9cfcc" />
    <path d={river} fill={`url(#waves-${id})`} />
    <path d={RIVER_BANK} fill="none" stroke="#3a6f79" strokeWidth="1.4" />
    <text className="map-river-label" transform={`translate(${toMap(-16.6335, -45.0742).join(' ')}) rotate(-78)`}>Rio São Francisco</text>
    <g transform={`translate(${toMap(-16.6290, -45.0738).join(' ')})`} className="map-doodle">
      <path d="M-16 0 Q0 7 16 0 Z" fill="#8a5a3c" /><line x1="2" y1="0" x2="10" y2="-14" stroke="#5a3b26" strokeWidth="1.2" />
    </g>

    <g opacity=".9">
      {AREAS.map((area, index) => <path key={index} d={area.wash}
        fill={area.kind === 'park' ? '#bcd39a' : area.kind === 'pitch' ? '#cfe0a8' : area.kind === 'cemetery' ? '#ddd6c4' : '#f1dfb6'} />)}
    </g>
    {AREAS.filter(area => area.kind === 'school').map((area, index) => <path key={index} d={area.d} fill={`url(#hatch-${id})`} opacity=".6" />)}

    <g strokeLinecap="round" strokeLinejoin="round" fill="none">
      {STREETS.map((street, index) => <path key={`c${index}`} d={street.sketch} stroke="#7d705c" strokeWidth={street.major ? 9 : 6.5} />)}
      {STREETS.map((street, index) => <path key={`f${index}`} d={street.sketch} stroke={street.major ? '#f3d9a4' : '#fffaf0'} strokeWidth={street.major ? 7 : 4.6} />)}
      {highlightStreet && STREETS.filter(street => street.name === highlightStreet).map((street, index) =>
        <path key={`h${index}`} d={street.sketch} stroke="#c95a26" strokeWidth="5" opacity=".75" />)}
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
      <text className="map-street-label" fontSize={LABEL_SIZE}><textPath href={`#label-${id}-${index}`} startOffset="50%" textAnchor="middle">{label.name}</textPath></text>
    </g>)}

    <g className="map-doodle">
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
  </>;
});

export default function SketchMap({ pins = [], selected = null, onSelect = () => {}, highlightStreet = '', focus = null, showBalsa = false, onPick, picked = null, className = '', children }) {
  const id = useId().replace(/:/g, '');
  const svgRef = useRef(null);
  const vwRef = useRef(W);
  const [pxPerUnit, setPxPerUnit] = useState(0.4);
  const [vw, setVw] = useState(W);
  const [view, setViewState] = useState(() => viewAround(CENTER, 1.6, W));
  const viewRef = useRef(view);
  const frame = useRef(0);
  const drag = useRef({ pointers: new Map(), moved: 0, captured: false, box: null });

  // Pointer and wheel events can arrive faster than the screen redraws: keep the newest view
  // and draw it once per frame.
  function setView(next) {
    viewRef.current = typeof next === 'function' ? next(viewRef.current) : next;
    if (!frame.current) frame.current = requestAnimationFrame(() => { frame.current = 0; setViewState(viewRef.current); });
  }

  useEffect(() => {
    const svg = svgRef.current;
    let first = true;
    const measure = () => {
      const box = svg.getBoundingClientRect();
      if (!box.height) return;
      const ppu = box.height / H;
      const width = box.width / ppu;
      vwRef.current = width;
      setPxPerUnit(ppu);
      setVw(width);
      // Start zoomed in, so street names can be read and there is room to drag.
      if (first) { first = false; setView(viewAround(CENTER, Math.max(1.6, Math.min(3, 0.95 / ppu)), width)); }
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
    return () => { observer.disconnect(); svg.removeEventListener('wheel', wheel); cancelAnimationFrame(frame.current); frame.current = 0; };
  }, []);

  useEffect(() => {
    if (focus) setView(current => viewAround(toMap(focus.lat, focus.lon), Math.max(current.k, 2.4), vwRef.current));
  }, [focus]);

  // During a drag the map's box is measured once, not on every move.
  function toSvg(clientX, clientY, box = svgRef.current.getBoundingClientRect()) {
    return [((clientX - box.left) / box.width) * vwRef.current, ((clientY - box.top) / box.height) * H];
  }
  function zoomAt(current, px, py, factor) {
    const k = Math.min(MAX_ZOOM, Math.max(1, current.k * factor));
    const ratio = k / current.k;
    return clampView({ k, x: px - (px - current.x) * ratio, y: py - (py - current.y) * ratio }, vwRef.current);
  }

  function down(event) {
    if (event.button > 0) return;
    if (drag.current.pointers.size === 0) drag.current.box = svgRef.current.getBoundingClientRect();
    drag.current.pointers.set(event.pointerId, toSvg(event.clientX, event.clientY, drag.current.box));
    if (drag.current.pointers.size === 1) { drag.current.moved = 0; drag.current.captured = false; }
  }
  function move(event) {
    const pointers = drag.current.pointers;
    if (!pointers.has(event.pointerId)) return;
    const previous = [...pointers.values()];
    const point = toSvg(event.clientX, event.clientY, drag.current.box);
    const old = pointers.get(event.pointerId);
    pointers.set(event.pointerId, point);
    if (pointers.size === 1) {
      drag.current.moved += Math.hypot(point[0] - old[0], point[1] - old[1]) * pxPerUnit;
      if (drag.current.moved < DRAG_START) return;
      // Once it is clearly a drag, keep receiving the pointer even outside the map.
      if (!drag.current.captured) { drag.current.captured = true; svgRef.current.setPointerCapture?.(event.pointerId); }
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
  function up(event) {
    drag.current.pointers.delete(event.pointerId);
    if (svgRef.current?.hasPointerCapture?.(event.pointerId)) svgRef.current.releasePointerCapture(event.pointerId);
  }
  const tapped = () => drag.current.moved < DRAG_START;

  function background(event) {
    if (!tapped()) return;
    if (onPick) {
      const [px, py] = toSvg(event.clientX, event.clientY);
      const [lat, lon] = fromMap((px - view.x) / view.k, (py - view.y) / view.k);
      onPick(lat, lon);
    } else onSelect(null);
  }

  const unit = 1 / pxPerUnit; // SVG units per screen pixel, so pins keep their size at any zoom
  const showLabels = LABEL_SIZE * view.k * pxPerUnit >= 6.5;
  const screen = ([x, y]) => [x * view.k + view.x, y * view.k + view.y];

  // Group pins that would overlap on screen at the current zoom; the selected one is drawn last.
  const clusters = [];
  for (const pin of pins) {
    const xy = screen(toMap(pin.lat, pin.lon));
    const near = clusters.find(cluster => Math.hypot(cluster.xy[0] - xy[0], cluster.xy[1] - xy[1]) < 40 * unit);
    if (near) {
      near.pins.push(pin);
      near.xy = [(near.xy[0] * (near.pins.length - 1) + xy[0]) / near.pins.length, (near.xy[1] * (near.pins.length - 1) + xy[1]) / near.pins.length];
    } else clusters.push({ xy, pins: [pin] });
  }
  const isActive = cluster => Boolean(selected?.some(key => cluster.pins.some(pin => pin.id === key)));
  clusters.sort((a, b) => Number(isActive(a)) - Number(isActive(b)));
  const balsa = [Math.max(24, toMap(-16.65887, -45.07715)[0] + 60), H - 26];
  const pickedXY = picked && screen(toMap(picked.lat, picked.lon));

  return <div className={`map-frame ${onPick ? 'picking' : ''} ${className}`}>
    <svg ref={svgRef} className="sketch-map" viewBox={`0 0 ${vw} ${H}`} role="img"
      aria-label="Mapa desenhado de Ponto Chique, com as ruas, a Praça Santana e o Rio São Francisco"
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={background}>
      <defs>
        <pattern id={`waves-${id}`} width="38" height="16" patternUnits="userSpaceOnUse">
          <path d="M3 9 q5 -5 10 0 t10 0" fill="none" stroke="#e9f3f1" strokeWidth="1.2" strokeLinecap="round" opacity=".8" />
        </pattern>
        <pattern id={`hatch-${id}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="#c9a96b" strokeWidth="1.2" />
        </pattern>
      </defs>

      <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
        <MapDrawing id={id} highlightStreet={highlightStreet} showLabels={showLabels} />
      </g>

      {/* Fixed decorations, drawn over the map at screen size. */}
      <g transform={`translate(${vw - 48 * unit} ${48 * unit}) scale(${unit})`} className="map-compass" aria-hidden="true">
        <circle r="22" fill="#fbf3e2" stroke="#7d705c" strokeWidth="1.2" />
        <path d="M0 -18 L5 0 L0 18 L-5 0 Z" fill="#7d705c" /><path d="M0 -18 L5 0 L-5 0 Z" fill="#c95a26" />
        <text y="-25" textAnchor="middle" fontSize="11" fontWeight="700" fill="#5a4e3c">N</text>
      </g>
      {showBalsa && <g className="map-balsa" transform={`translate(${balsa[0]} ${balsa[1]}) scale(${unit})`}
        onClick={event => { event.stopPropagation(); if (tapped()) onSelect(['balsa']); }}>
        <rect x="-4" y="-16" width="128" height="30" rx="15" fill="#fff" stroke="#3a6f79" strokeWidth="1.5" />
        <Ship x="6" y="-11" size={20} color="#3a6f79" />
        <text x="32" y="4" fontSize="13" fontWeight="700" fill="#3a6f79">Balsa · 3 km ↓</text>
      </g>}

      {clusters.map(cluster => {
        const [sx, sy] = cluster.xy;
        if (sx < -20 || sy < -20 || sx > vw + 20 || sy > H + 20) return null;
        const ids = cluster.pins.map(pin => pin.id);
        const kinds = [...new Set(cluster.pins.map(pin => pin.category))];
        const count = cluster.pins.reduce((sum, pin) => sum + (pin.count || 1), 0);
        const color = kinds.length === 1 ? mapCategoryById(kinds[0]).color : '#5a4e3c';
        const Icon = categoryIcons[kinds[0]];
        const active = isActive(cluster);
        const label = cluster.pins.map(pin => pin.label).join(', ');
        // Pins too close to tell apart at this zoom: a tap zooms in, or lists them all at full zoom.
        const open = () => {
          if (cluster.pins.length > 1 && view.k < MAX_ZOOM - 0.01) setView(current => zoomAt(current, sx, sy, 2));
          else onSelect(ids);
        };
        return <g key={ids.join('+')} className={`map-pin ${active ? 'active' : ''}`} transform={`translate(${sx} ${sy}) scale(${unit * (active ? 1.25 : 1)})`}
          role="button" tabIndex="0" aria-label={cluster.pins.length > 1 ? `${count} lugares: ${label}` : label}
          onClick={event => { event.stopPropagation(); if (tapped()) open(); }}
          onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } }}>
          <path d="M0 0 C-4 -8 -14 -12 -14 -24 A14 14 0 1 1 14 -24 C14 -12 4 -8 0 0 Z" fill="#fff" stroke={color} strokeWidth="2.4"
            strokeDasharray={cluster.pins.some(pin => pin.approx) ? '5 3' : undefined} />
          <circle cy="-24" r="10" fill={color} />
          {kinds.length === 1 ? <Icon x="-7" y="-31" size={14} color="#fff" strokeWidth={2.4} /> : <text y="-20" textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff">{count}</text>}
          {kinds.length === 1 && count > 1 && <g transform="translate(11 -36)"><circle r="7" fill="#2f2b24" /><text y="3.5" textAnchor="middle" fontSize="10" fontWeight="700" fill="#fff">{count}</text></g>}
        </g>;
      })}

      {pickedXY && <g className="map-picked" transform={`translate(${pickedXY[0]} ${pickedXY[1]}) scale(${unit})`} aria-label="Lugar escolhido">
        <path d="M0 0 C-5 -10 -17 -15 -17 -29 A17 17 0 1 1 17 -29 C17 -15 5 -10 0 0 Z" fill="#c95a26" stroke="#fff" strokeWidth="2.5" />
        <MapPinPlus x="-9" y="-38" size={18} color="#fff" strokeWidth={2.4} />
      </g>}
    </svg>

    <div className="map-controls">
      <button type="button" onClick={() => setView(current => zoomAt(current, vw / 2, H / 2, 1.4))} aria-label="Aproximar"><Plus size={20} /></button>
      <button type="button" onClick={() => setView(current => zoomAt(current, vw / 2, H / 2, 1 / 1.4))} aria-label="Afastar"><Minus size={20} /></button>
      <button type="button" onClick={() => setView(viewAround(CENTER, 1, vw))} aria-label="Ver a cidade inteira"><RotateCcw size={18} /></button>
    </div>
    <a className="map-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer"><span className="map-credit-long">Ruas </span>© <span className="map-credit-long">colaboradores do </span>OpenStreetMap</a>
    {children}
  </div>;
}
