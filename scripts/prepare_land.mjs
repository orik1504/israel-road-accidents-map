// Extract the land outline that sits under the basemap (and replaces it offline).
// Source: Natural Earth 1:10m via the world-atlas package (public domain).
import fs from 'node:fs';
import { feature } from 'topojson-client';
const topo = JSON.parse(fs.readFileSync('node_modules/world-atlas/countries-10m.json'));
const keep = new Set(['Israel', 'Palestine', 'Lebanon', 'Syria', 'Jordan', 'Egypt', 'Saudi Arabia']);
const all = feature(topo, topo.objects.countries).features.filter(f => keep.has(f.properties.name));
const round = c => typeof c[0] === 'number' ? c.map(v => +v.toFixed(3)) : c.map(round);
const near = ring => ring.some(([x, y]) => x > 32 && x < 38 && y > 28 && y < 35);
const features = all.map(f => {
  const polys = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).filter(p => near(p[0]));
  return { type: 'Feature', properties: { name: f.properties.name }, geometry: { type: 'MultiPolygon', coordinates: round(polys) } };
});
fs.writeFileSync('src/generated/land.json', JSON.stringify({ type: 'FeatureCollection', features }));
