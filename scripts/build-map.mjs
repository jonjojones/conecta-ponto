// Builds src/mapData.js, the street layout behind the /mapa sketch, from OpenStreetMap.
//
//   node scripts/build-map.mjs            downloads the town from the OSM API
//   node scripts/build-map.mjs town.osm   uses a file saved earlier
//
// Map data © OpenStreetMap contributors, available under the Open Database License (ODbL).
// The page that shows the map must keep that credit.
import { readFile, writeFile } from 'node:fs/promises';

// What the map shows. The town sits on the right bank of the São Francisco.
export const BOUNDS = { south: -16.6390, north: -16.6258, west: -45.0762, east: -45.0555 };
const WIDTH = 1000;
const DOWNLOAD = 'https://api.openstreetmap.org/api/0.6/map?bbox=-45.085,-16.648,-45.050,-16.618';

const kx = Math.cos(((BOUNDS.south + BOUNDS.north) / 2) * Math.PI / 180);
const scale = WIDTH / ((BOUNDS.east - BOUNDS.west) * kx);
export const HEIGHT = Math.round((BOUNDS.north - BOUNDS.south) * scale);
export const project = (lat, lon) => [
  +(((lon - BOUNDS.west) * kx) * scale).toFixed(1),
  +((BOUNDS.north - lat) * scale).toFixed(1)
];

function parse(xml) {
  const nodes = new Map();
  for (const m of xml.matchAll(/<node id="(\d+)"[^>]*?lat="([-\d.]+)" lon="([-\d.]+)"/g)) nodes.set(m[1], [+m[2], +m[3]]);
  const ways = [];
  for (const m of xml.matchAll(/<way id="(\d+)"[^>]*>([\s\S]*?)<\/way>/g)) {
    const refs = [...m[2].matchAll(/<nd ref="(\d+)"/g)].map(x => x[1]);
    const tags = Object.fromEntries([...m[2].matchAll(/<tag k="([^"]+)" v="([^"]*)"/g)].map(x => [x[1], unescape(x[2])]));
    ways.push({ id: m[1], tags, points: refs.map(r => nodes.get(r)).filter(Boolean) });
  }
  return { nodes, ways };
}
const unescape = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

// Douglas–Peucker in screen space, so the drawing keeps only the bends you can see.
function simplify(points, tolerance = 1.2) {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points[points.length - 1]];
  let index = 0, max = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const d = Math.abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / len;
    if (d > max) { max = d; index = i; }
  }
  if (max <= tolerance) return [a, b];
  return [...simplify(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(points.slice(index), tolerance)];
}

const inView = ([x, y], margin = 60) => x > -margin && x < WIDTH + margin && y > -margin && y < HEIGHT + margin;
const path = points => points.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join('');

async function main() {
  const file = process.argv[2];
  const xml = file ? await readFile(file, 'utf8')
    : await (await fetch(DOWNLOAD, { headers: { 'User-Agent': 'conecta-ponto-map-build/1.0' } })).text();
  const { ways } = parse(xml);

  const streets = [];
  for (const way of ways) {
    const kind = way.tags.highway;
    if (!kind || ['footway', 'path', 'track', 'service', 'steps'].includes(kind) && !way.tags.name) continue;
    const pts = simplify(way.points.map(([lat, lon]) => project(lat, lon)));
    if (!pts.some(p => inView(p, 0))) continue;
    const major = ['primary', 'secondary', 'tertiary', 'tertiary_link'].includes(kind);
    streets.push({ d: path(pts), name: way.tags.name || '', major });
  }

  // The river: the two banks of the water area, joined into one shape across the view.
  const banks = ways.filter(w => !Object.keys(w.tags).length && w.points.length > 500)
    .map(w => simplify(w.points.map(([lat, lon]) => project(lat, lon)), 1.5).filter(p => inView(p, 400)));
  const river = banks.length === 2 ? (() => {
    const [a, b] = banks;
    // Walk one bank downstream and the other back up, so the outline closes.
    const bb = (a[0][1] < a[a.length - 1][1]) === (b[0][1] < b[b.length - 1][1]) ? [...b].reverse() : b;
    return path([...a, ...bb]) + 'Z';
  })() : '';

  const areas = [];
  for (const way of ways) {
    const t = way.tags;
    const kind = t.leisure === 'park' ? 'park' : t.leisure === 'pitch' ? 'pitch' : t.landuse === 'cemetery' ? 'cemetery' : t.amenity === 'school' ? 'school' : '';
    if (!kind) continue;
    areas.push({ kind, d: path(way.points.map(([lat, lon]) => project(lat, lon))) + 'Z' });
  }

  // Street labels: the longest stretch of each named street, as a path the text can follow.
  const labels = new Map();
  for (const way of ways) {
    const name = way.tags.name;
    if (!name || !way.tags.highway || name.startsWith('Praça')) continue;
    const pts = way.points.map(([lat, lon]) => project(lat, lon)).filter(p => inView(p, 0));
    if (pts.length < 2) continue;
    const length = pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
    if (length < 90 || (labels.get(name)?.length || 0) >= length) continue;
    const ordered = pts[0][0] <= pts[pts.length - 1][0] ? pts : [...pts].reverse();
    labels.set(name, { name, length: Math.round(length), d: path(simplify(ordered, 3)) });
  }

  // Little houses along the streets, so the sketch reads as a town. They follow the real
  // streets but are decoration: not real buildings. Seeded, so every build draws the same town.
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const segments = [];
  for (const way of ways) {
    if (!way.tags.highway) continue;
    const pts = way.points.map(([lat, lon]) => project(lat, lon));
    for (let i = 1; i < pts.length; i++) segments.push([pts[i - 1], pts[i]]);
  }
  const distance = (p, [a, b]) => {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  };
  const houses = [];
  const riverPts = banks.flat();
  for (const way of ways) {
    if (!['residential', 'tertiary', 'secondary', 'unclassified'].includes(way.tags.highway)) continue;
    const pts = way.points.map(([lat, lon]) => project(lat, lon));
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
      for (let s = 8; s < len - 8; s += 15 + random() * 8) {
        for (const side of [-1, 1]) {
          if (random() < 0.35) continue;
          const off = 10 + random() * 3;
          const p = [a[0] + (b[0] - a[0]) * s / len + nx * off * side, a[1] + (b[1] - a[1]) * s / len + ny * off * side];
          if (!inView(p, -8) || segments.some(seg => distance(p, seg) < 8.5)) continue;
          if (houses.some(h => Math.hypot(h[0] - p[0], h[1] - p[1]) < 10)) continue;
          if (riverPts.some(r => Math.hypot(r[0] - p[0], r[1] - p[1]) < 30)) continue;
          houses.push([+p[0].toFixed(1), +p[1].toFixed(1), Math.floor(random() * 4), +(Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI).toFixed(0)]);
        }
      }
    }
  }

  const out = `// Generated by scripts/build-map.mjs from OpenStreetMap. Do not edit by hand.
// Map data © OpenStreetMap contributors, ODbL: https://www.openstreetmap.org/copyright
export const MAP_BOUNDS = ${JSON.stringify(BOUNDS)};
export const MAP_SIZE = { width: ${WIDTH}, height: ${HEIGHT} };
export const river = ${JSON.stringify(river)};
export const streets = ${JSON.stringify(streets)};
export const areas = ${JSON.stringify(areas)};
export const streetLabels = ${JSON.stringify([...labels.values()].sort((a, b) => b.length - a.length))};
// [x, y, colour variant, angle of the street]: decoration, not real buildings.
export const houses = ${JSON.stringify(houses)};
`;
  await writeFile(new URL('../src/mapData.js', import.meta.url), out);
  console.log(`houses ${houses.length}, streets ${streets.length}, labels ${labels.size}, areas ${areas.length}, river ${river ? 'yes' : 'no'}, ${WIDTH}x${HEIGHT}, ${out.length} bytes`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
