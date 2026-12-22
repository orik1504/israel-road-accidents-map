// The map: MapLibre draws the basemap, deck.gl draws the accidents on top.
import maplibregl from 'maplibre-gl';
import { MapboxOverlay } from '@deck.gl/mapbox';
import { ScatterplotLayer, PolygonLayer } from '@deck.gl/layers';
import { HeatmapLayer } from '@deck.gl/aggregation-layers';
import Supercluster from 'supercluster';
import { forceSimulation, forceCollide, forceX, forceY } from 'd3';
import land from './generated/land.json';
import { col, N, passesExcept, filters, area, setArea, makeArea, toggle, add, emptyStats, MEASURES } from './store.js';
import { SEVERITY, RAMP, TWO, rgb, classScale } from './palette.js';
import { DIMENSIONS, label } from './dimensions.js';

// Free vector basemaps that need no key. A dark one is left out on purpose:
// the darkest class (fatal, highest) would disappear on it.
const BASEMAPS = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  streets: 'https://tiles.openfreemap.org/styles/bright',
};
// Drawn when no basemap is chosen, or when it cannot be reached (offline).
const OUTLINE = {
  version: 8,
  sources: { land: { type: 'geojson', data: land, attribution: 'Outline: Natural Earth' } },
  layers: [
    { id: 'sea', type: 'background', paint: { 'background-color': '#dfe6e9' } },
    { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': ['match', ['get', 'name'], ['Israel', 'Palestine'], '#fbfaf8', '#efede9'] } },
    { id: 'border', type: 'line', source: 'land', paint: { 'line-color': '#c9c4bc', 'line-width': 0.8 } },
  ],
};
// Hebrew and Arabic street names need this plugin to read right to left.
maplibregl.setRTLTextPlugin('https://unpkg.com/@mapbox/mapbox-gl-rtl-text@0.3.0/dist/mapbox-gl-rtl-text.js', true).catch(() => {});
const HOME = [[34.2, 29.45], [35.95, 33.35]];
const CITY_LABELS = [
  ['חיפה', 34.989, 32.794], ['תל אביב', 34.781, 32.085], ['ירושלים', 35.214, 31.768], ['באר שבע', 34.791, 31.252],
  ['אילת', 34.951, 29.558], ['טבריה', 35.531, 32.792], ['אשדוד', 34.65, 31.804], ['נתניה', 34.853, 32.321], ['נהרייה', 35.095, 33.006],
];
// Areas split as the map zooms in; past the last step single accidents and
// clusters of nearby ones are shown. [level, zoom where the next one starts]
export const LEVELS = { district: ['מחוזות', 7.7], subdistrict: ['נפות', 9.2], region: ['אזורים', 11], near: ['תאונות', Infinity] };
export const levelNow = () => (view.level !== 'auto' ? view.level : Object.keys(LEVELS).find(k => map.getZoom() < LEVELS[k][1]));

export const view = { type: 'areas', level: 'auto', colorBy: 'severity', measure: 'count', classing: 'quantile', hexKm: 3, radius: 2, opacity: 0.8, basemap: 'light' };
export let legend = null; // read by the legend after each draw
let map, overlay, handlers, plain = true; // plain: the outline is showing
let placeLayers = []; // the basemap's own place names

export function createMap(container, h) {
  handlers = h;
  map = new maplibregl.Map({
    container, bounds: HOME, fitBoundsOptions: { padding: 16 }, minZoom: 5, maxZoom: 18,
    dragRotate: false, boxZoom: false, locale: { 'NavigationControl.ZoomIn': 'התקרבות', 'NavigationControl.ZoomOut': 'התרחקות', 'AttributionControl.ToggleAttribution': 'קרדיטים', 'ScaleControl.Kilometers': 'ק״מ', 'ScaleControl.Meters': 'מ׳', 'Map.Title': 'מפה' }, pitchWithRotate: false, attributionControl: false,
    style: OUTLINE,
  });
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(new maplibregl.ScaleControl({ maxWidth: 90 }), 'bottom-left');
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
  overlay = new MapboxOverlay({ interleaved: false, layers: [], getCursor: ({ isHovering }) => (isHovering ? 'pointer' : 'grab') });
  map.addControl(overlay);
  map.on('load', () => { draw(); container.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'); });
  let shown;
  map.on('zoom', () => { if (view.type === 'areas' && shown && levelNow() !== shown) { shown = levelNow(); draw(); } });
  map.on('moveend', () => { if (view.type === 'areas') { shown = levelNow(); draw(); } handlers.onMove?.(); });
  map.on('style.load', showPlaceNames);
  setBasemap(view.basemap);
  return map;
}

// District names and the basemap's city names would print over each other, so
// the basemap's names wait until the map is closer in.
function showPlaceNames() {
  const visibility = view.type === 'areas' && levelNow() === 'district' ? 'none' : 'visible';
  for (const id of placeLayers) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visibility);
}

export async function setBasemap(name) {
  view.basemap = name;
  let style = OUTLINE;
  if (BASEMAPS[name]) {
    try {
      const r = await fetch(BASEMAPS[name]);
      if (!r.ok) throw new Error(r.status);
      style = await r.json();
      // Hebrew place names, to match the rest of the page.
      for (const l of style.layers) {
        if (l.type === 'symbol' && JSON.stringify(l.layout?.['text-field'] ?? '').includes('name')) l.layout['text-field'] = ['coalesce', ['get', 'name:he'], ['get', 'name']];
      }
    } catch { style = OUTLINE; }
    if (view.basemap !== name) return; // another basemap was picked meanwhile
  }
  plain = style === OUTLINE;
  placeLayers = style.layers.filter(l => l.type === 'symbol' && l['source-layer'] === 'place').map(l => l.id);
  map.setStyle(style, { diff: false });
  draw();
}
export const goHome = () => map.fitBounds(HOME, { padding: 16 });
export const camera = () => { const c = map.getCenter(); return [c.lng, c.lat, map.getZoom()]; };
export const setCamera = ([lng, lat, zoom]) => map.jumpTo({ center: [lng, lat], zoom });
export const zoomToTown = t => map.fitBounds(placesOf('town').get(t).bounds, { padding: 40, maxZoom: 14 });
export const flyTo = i => map.flyTo({ center: [col.lon[i], col.lat[i]], zoom: 14 });
export function viewArea() {
  const b = map.getBounds();
  return boxArea(b.getWest(), b.getSouth(), b.getEast(), b.getNorth(), 'התצוגה במפה', false);
}
function boxArea(w, s, e, n, name, outline = true) {
  return makeArea(name, [[w, s], [e, s], [e, n], [w, n], [w, s]], outline);
}

// Drag a rectangle over the map to select the accidents inside it.
export function drawBox(done) {
  const root = map.getContainer(), veil = document.createElement('div'), box = document.createElement('div');
  veil.className = 'veil'; box.className = 'rubber'; veil.append(box); root.append(veil);
  let start;
  const at = e => { const r = root.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const cancel = () => { veil.remove(); removeEventListener('keydown', esc); };
  const esc = e => { if (e.key === 'Escape') { cancel(); done(false); } };
  addEventListener('keydown', esc);
  veil.onpointerdown = e => { start = at(e); veil.setPointerCapture(e.pointerId); };
  veil.onpointermove = e => {
    if (!start) return;
    const [x, y] = at(e);
    Object.assign(box.style, { display: 'block', left: Math.min(x, start[0]) + 'px', top: Math.min(y, start[1]) + 'px', width: Math.abs(x - start[0]) + 'px', height: Math.abs(y - start[1]) + 'px' });
  };
  veil.onpointerup = e => {
    if (!start) return;
    const end = at(e), big = Math.abs(end[0] - start[0]) > 4 && Math.abs(end[1] - start[1]) > 4;
    cancel();
    if (big) {
      const a = map.unproject(start), b = map.unproject(end);
      setArea(boxArea(Math.min(a.lng, b.lng), Math.min(a.lat, b.lat), Math.max(a.lng, b.lng), Math.max(a.lat, b.lat), 'מלבן שסומן'));
    }
    done(big);
  };
  return cancel;
}

// ---- hexagon grid ---------------------------------------------------------
// A pointy-top grid on a local plane in km, centred on 31.5°N. Over Israel's
// small extent this keeps the cells within about 2% of the same size.
const KX = 111.32 * Math.cos((31.5 * Math.PI) / 180), KY = 110.9;
function hexbin(indices, r) {
  const dx = r * Math.sqrt(3), dy = r * 1.5, bins = new Map();
  for (const i of indices) {
    const x = (col.lon[i] - 34) * KX, y = (col.lat[i] - 29) * KY;
    let row = Math.round(y / dy), c = Math.round(x / dx - (row & 1) / 2);
    // Near a slanted edge the neighbouring row's centre can be closer.
    let best = Infinity, key;
    for (let j = row - 1; j <= row + 1; j++) {
      const k = Math.round(x / dx - (j & 1) / 2), cx = (k + (j & 1) / 2) * dx, cy = j * dy, d = (x - cx) ** 2 + (y - cy) ** 2;
      if (d < best) { best = d; row = j; c = k; key = `${k},${j}`; }
    }
    let b = bins.get(key);
    if (!b) {
      const cx = (c + (row & 1) / 2) * dx, cy = row * dy;
      const ring = Array.from({ length: 7 }, (_, k) => {
        const a = (Math.PI / 3) * k + Math.PI / 6;
        return [34 + (cx + r * Math.cos(a)) / KX, 29 + (cy + r * Math.sin(a)) / KY];
      });
      bins.set(key, (b = { key, cx, cy, ring, ids: [], stats: emptyStats() }));
    }
    b.ids.push(i); add(b.stats, i);
  }
  return [...bins.values()];
}

// ---- towns: placed at the median position of their accidents ----------------------------------------------------------------
const mid = a => a.sort((x, y) => x - y)[a.length >> 1];
let townCentre;
export function locateTowns() {
  places.clear();
  townCentre = new Map();
  const at = new Map();
  for (let i = 0; i < N; i++) if (col.town[i] && col.lon[i] !== null) (at.get(col.town[i]) ?? at.set(col.town[i], []).get(col.town[i])).push(i);
  for (const [t, ids] of at) townCentre.set(t, [mid(ids.map(i => col.lon[i])), mid(ids.map(i => col.lat[i]))]);
}

const places = new Map(); // dimension -> code -> position and extent
locateTowns();

const COLOR_BY = {
  severity: { title: 'חומרה', of: i => SEVERITY[col.severity[i]], items: [['קטלנית', SEVERITY[1]], ['קשה', SEVERITY[2]], ['קלה', SEVERITY[3]]] },
  daynight: { title: 'יום או לילה', of: i => TWO[col.daynight[i] === 1 ? 0 : 1], items: [['יום', TWO[0]], ['לילה', TWO[1]]] },
  setting: { title: 'סוג דרך', of: i => TWO[col.road[i] <= 2 ? 0 : 1], items: [['עירונית', TWO[0]], ['לא עירונית', TWO[1]]] },
};

// ---- areas: numbered bubbles ------------------------------------------------
// HTML markers, because the browser lays out Hebrew text correctly.
let markers = [];
function clearMarkers() {
  handlers.onHover({});
  markers.forEach(m => m.remove()); markers = []; }
function bubble({ pos, r, text, name, fill, dark, dx = 0, dy = 0, title, onClick, onEnter }) {
  const el = document.createElement('div');
  el.className = 'bubble';
  if (Math.hypot(dx, dy) > 6) {
    const line = document.createElement('i');
    line.style.width = `${Math.hypot(dx, dy)}px`;
    line.style.transform = `rotate(${Math.atan2(-dy, -dx)}rad)`;
    el.append(line);
  }
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = text; b.setAttribute('aria-label', title);
  Object.assign(b.style, { width: `${2 * r}px`, height: `${2 * r}px`, background: fill, color: dark ? '#fff' : '#2b2826' });
  b.onclick = e => { e.stopPropagation(); onClick(e); };
  b.onpointermove = onEnter; b.onpointerleave = () => handlers.onHover({});
  el.append(b);
  if (name) { const s = document.createElement('span'); s.textContent = name; s.style.top = `${r + 1}px`; el.append(s); }
  markers.push(new maplibregl.Marker({ element: el, offset: [dx, dy] }).setLngLat(pos).addTo(map));
}
const at = (e, object, id) => { const q = map.getContainer().getBoundingClientRect(); handlers.onHover({ object, x: e.clientX - q.left, y: e.clientY - q.top, layer: { id } }); };
const FILL = '#a93616';
const isDark = hex => RAMP.indexOf(hex) > 2 || hex === FILL;

// Where each area sits and how far it reaches, from all its accidents, so
// filtering never moves a bubble.
function placesOf(dim) {
  if (places.has(dim)) return places.get(dim);
  const by = new Map();
  for (let i = 0; i < N; i++) if (col.lon[i] !== null) (by.get(col[dim][i]) ?? by.set(col[dim][i], []).get(col[dim][i])).push(i);
  const out = new Map();
  for (const [code, ids] of by) {
    const xs = ids.map(i => col.lon[i]).sort((a, b) => a - b), ys = ids.map(i => col.lat[i]).sort((a, b) => a - b), q = (v, p) => v[Math.round(p * (v.length - 1))];
    out.set(code, { pos: [q(xs, 0.5), q(ys, 0.5)], bounds: [[q(xs, 0.02), q(ys, 0.02)], [q(xs, 0.98), q(ys, 0.98)]] });
  }
  places.set(dim, out);
  return out;
}

function drawAreas(ids, dim) {
  const measure = MEASURES[view.measure], where = placesOf(dim), by = new Map();
  for (const i of ids) { const c = col[dim][i]; if (c === DIMENSIONS[dim].none) continue; if (!by.has(c)) by.set(c, { code: c, dim, stats: emptyStats() }); add(by.get(c).stats, i); }
  const cells = [...by.values()], top = Math.max(1, ...cells.map(c => c.stats.n)), scale = classScale(cells.map(c => measure.get(c.stats)), view.classing);
  for (const c of cells) {
    c.r = 13 + 17 * Math.sqrt(c.stats.n / top);
    const p = map.project(where.get(c.code).pos);
    Object.assign(c, { ax: p.x, ay: p.y, x: p.x, y: p.y });
  }
  // Push overlapping bubbles apart; a thin line ties each one to its true place.
  forceSimulation(cells).force('x', forceX(c => c.ax).strength(0.12)).force('y', forceY(c => c.ay).strength(0.12)).force('hit', forceCollide(c => c.r + 12).iterations(4)).stop().tick(160);
  const deepest = dim === 'region';
  for (const c of cells) {
    const v = measure.get(c.stats), fill = measure.share ? scale.color(v) : FILL;
    bubble({
      pos: where.get(c.code).pos, r: c.r, dx: c.x - c.ax, dy: c.y - c.ay, name: label(dim, c.code), fill, dark: isDark(fill),
      text: measure.share ? (v === null ? '–' : `${(100 * v).toFixed(v < 0.0995 ? 1 : 0)}%`) : c.stats.n.toLocaleString('en'),
      title: `${label(dim, c.code)}: ${c.stats.n} תאונות`, onEnter: e => at(e, c, 'areas'),
      onClick: e => {
        if (e.shiftKey) return toggle(dim, c.code);
        // Zoom to the area, at least far enough for the next level to appear.
        const cam = map.cameraForBounds(where.get(c.code).bounds, { padding: 30 }), next = LEVELS[dim][1] + 0.15;
        map.easeTo({ center: cam?.center ?? where.get(c.code).pos, zoom: view.level === 'auto' ? Math.max(next, Math.min(cam?.zoom ?? next, deepest ? 12 : LEVELS[dim === 'district' ? 'subdistrict' : 'region'][1] - 0.1)) : Math.max(map.getZoom(), cam?.zoom ?? 0) });
      },
    });
  }
  legend = measure.share ? { kind: 'classes', title: measure.label, breaks: scale.breaks, colors: scale.colors, share: true, note: `ב${LEVELS[dim][0]}. גודל העיגול מראה את מספר התאונות` }
    : { kind: 'text', title: 'מספר התאונות', note: `ב${LEVELS[dim][0]}. ככל שהעיגול גדול יותר, יש יותר תאונות` };
}

// Close up: nearby accidents share one numbered bubble, the rest are points.
let cluster = { key: null };
function drawNear(ids, points) {
  const key = ids.length + ':' + ids[0] + ':' + ids.reduce((h, i) => (h * 31 + i) >>> 0, 7);
  if (cluster.key !== key) {
    const index = new Supercluster({ radius: 46, maxZoom: 16, map: p => ({ fatal: +(p.v === 1), serious: +(p.v === 2) }), reduce: (a, p) => { a.fatal += p.fatal; a.serious += p.serious; } });
    index.load(ids.map(i => ({ type: 'Feature', properties: { i, v: col.severity[i] }, geometry: { type: 'Point', coordinates: [col.lon[i], col.lat[i]] } })));
    cluster = { key, index };
  }
  const { index } = cluster, b = map.getBounds(), single = [];
  const found = index.getClusters([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], Math.floor(map.getZoom()));
  for (const f of found) {
    const p = f.properties, pos = f.geometry.coordinates;
    if (!p.cluster) { single.push(p.i); continue; }
    const n = p.point_count, stats = { n, fatal: p.fatal, serious: p.serious, slight: n - p.fatal - p.serious };
    bubble({ pos, r: Math.min(26, 11 + 2.6 * Math.log2(n)), text: n.toLocaleString('en'), fill: FILL, dark: true, title: `${n} תאונות סמוכות`, onEnter: e => at(e, { stats }, 'near'),
      onClick: () => {
        const z = index.getClusterExpansionZoom(p.cluster_id);
        if (z <= 16) map.easeTo({ center: pos, zoom: Math.max(z, map.getZoom() + 1) });
        else handlers.onList(index.getLeaves(p.cluster_id, Infinity).map(l => l.properties.i));
      } });
  }
  return points(single, 5);
}

// The map ignores the area filter (its outline is drawn instead), so the
// surroundings of a selected area stay visible.
export function draw() {
  if (!overlay) return;
  showPlaceNames();
  const ignore = view.type === 'towns' ? ['area', 'town'] : ['area'];
  const ids = [];
  for (let i = 0; i < N; i++) if (col.lon[i] !== null && passesExcept(i, ...ignore)) ids.push(i);
  const measure = MEASURES[view.measure], layers = [], alpha = Math.round(view.opacity * 255);
  const hover = info => handlers.onHover(info);

  clearMarkers();
  const points = (ids, size) => {
    const by = COLOR_BY[view.colorBy];
    ids.sort((a, b) => col.severity[b] - col.severity[a]); // fatal on top
    layers.push(new ScatterplotLayer({
      id: 'points', data: ids, getPosition: i => [col.lon[i], col.lat[i]], getFillColor: i => rgb(by.of(i), alpha),
      getRadius: i => (view.colorBy === 'severity' && col.severity[i] === 1 ? 1.3 : 1), radiusUnits: 'pixels', radiusScale: size,
      stroked: true, lineWidthUnits: 'pixels', getLineWidth: 0.5, getLineColor: [255, 255, 255, alpha * 0.7],
      pickable: true, autoHighlight: true, highlightColor: [25, 25, 25, 255], onHover: hover, onClick: ({ object: i }) => handlers.onPick(i, ids),
      updateTriggers: { getFillColor: [view.colorBy, alpha], getRadius: view.colorBy, getLineColor: alpha },
    }));
    legend = { kind: 'items', title: by.title, items: by.items };
  };
  if (view.type === 'points') points(ids, view.radius);
  else if (view.type === 'areas') {
    const level = levelNow();
    if (level === 'near') drawNear(ids, points); else drawAreas(ids, level);
  } else if (view.type === 'heat') {
    layers.push(new HeatmapLayer({
      id: 'heat', data: ids, getPosition: i => [col.lon[i], col.lat[i]], getWeight: 1, radiusPixels: 14 + view.radius * 5,
      colorRange: RAMP.map((c, k) => rgb(c, k ? 255 : 150)), opacity: view.opacity, threshold: 0.04, debounceTimeout: 100,
    }));
    legend = { kind: 'gradient', title: 'צפיפות התאונות', colors: RAMP };
  } else {
    const isHex = view.type === 'hex';
    let cells;
    if (isHex) cells = hexbin(ids, view.hexKm);
    else {
      const by = new Map();
      for (const i of ids) {
        const t = col.town[i];
        if (!t) continue;
        if (!by.has(t)) by.set(t, { town: t, pos: townCentre.get(t), stats: emptyStats() });
        add(by.get(t).stats, i);
      }
      cells = [...by.values()].sort((a, b) => b.stats.n - a.stats.n);
    }
    const { color, breaks, colors } = classScale(cells.map(c => measure.get(c.stats)), view.classing);
    const fill = c => rgb(color(measure.get(c.stats)), !isHex && filters.town && !filters.town.has(c.town) ? alpha * 0.25 : alpha);
    const common = { data: cells, pickable: true, autoHighlight: true, highlightColor: [25, 25, 25, 90], onHover: hover, stroked: true, lineWidthUnits: 'pixels', getFillColor: fill };
    if (isHex) {
      layers.push(new PolygonLayer({ ...common, id: 'hex', getPolygon: c => c.ring, getLineColor: [255, 255, 255, 220], getLineWidth: 0.7,
        onClick: ({ object: c }) => setArea(makeArea('משושה שנבחר', c.ring)) }));
    } else {
      const top = cells[0]?.stats.n ?? 1;
      layers.push(new ScatterplotLayer({ ...common, id: 'towns', getPosition: c => c.pos, getRadius: c => 3 + 25 * Math.sqrt(c.stats.n / top), radiusUnits: 'pixels',
        radiusScale: 1, getLineColor: [255, 255, 255, 255], getLineWidth: 1, onClick: ({ object: c }) => toggle('town', c.town) }));
    }
    legend = { kind: 'classes', title: measure.label, breaks, colors, share: measure.share, note: isHex ? 'בכל משושה' : 'בכל יישוב. שטח העיגול מראה את מספר התאונות' };
  }
  if (area?.outline) layers.push(new PolygonLayer({ id: 'area', data: [area], getPolygon: a => a.ring, filled: false, stroked: true, lineWidthUnits: 'pixels', getLineWidth: 2, getLineColor: [25, 25, 25] }));
  if (plain && (view.type !== 'areas' || levelNow() === 'near')) {
    for (const [name, x, y] of CITY_LABELS) {
      const element = document.createElement('div');
      element.className = 'city'; element.textContent = name;
      markers.push(new maplibregl.Marker({ element }).setLngLat([x, y]).addTo(map));
    }
  }
  overlay.setProps({ layers });
  handlers.onDraw?.(ids.length);
}

// Accidents recorded at exactly the same coordinates (town centres hold many).
export const sameSpot = (i, ids) => ids.filter(j => col.lon[j] === col.lon[i] && col.lat[j] === col.lat[i]);
export const placeName = i => (col.town[i] ? label('town', col.town[i]) : col.route[i] > 0 ? `כביש ${col.route[i]}` : 'מחוץ ליישוב');
