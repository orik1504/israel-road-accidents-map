// MapLibre draws the streets, deck.gl draws every accident, and numbered
// circles sum them up per area until the map is close enough for the dots.
import maplibregl from 'maplibre-gl';
import { MapboxOverlay } from '@deck.gl/mapbox';
import { ScatterplotLayer } from '@deck.gl/layers';
import { forceSimulation, forceCollide, forceX, forceY } from 'd3';
import land from './generated/land.json';
import { col, N } from './data.js';
import { DIMENSIONS, label } from './dimensions.js';
import { state, role, addTo, tallyInit, compare, country, pct, num, hitName, MIN } from './state.js';
import { HIT, REST, rgb, colourOf } from './palette.js';
import { showTip, hideTip } from './tooltip.js';

const STREETS = 'https://tiles.openfreemap.org/styles/positron';
// Shown until the streets load, and when they cannot be reached (offline).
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

// Most accidents are north of Be'er Sheva, so the first view starts there. The
// padding leaves room for the panels on both sides.
const HOME = [[34.25, 31.0], [35.85, 33.3]];
const PAD = () => ({ top: 20, bottom: document.body.classList.contains('cmp') ? 250 : 40, left: innerWidth < 900 ? 20 : 300, right: innerWidth < 900 ? 20 : 340 });
export let map;
let focused = null; // the chosen area: { dim, code, ids }
export const focus = () => focused;
let overlay, handlers, placeLayers = [], markers = [], cells = [], places = new Map();
// Which areas are summed up at this zoom; closer in only the dots remain.
const level = () => (map.getZoom() < 9.7 ? 'subdistrict' : map.getZoom() < 11.6 ? 'town' : null);

export function createMap(container, h) {
  handlers = h;
  map = new maplibregl.Map({
    container, bounds: HOME, fitBoundsOptions: { padding: PAD() }, minZoom: 6, maxZoom: 18, style: OUTLINE, attributionControl: false,
    dragRotate: false, pitchWithRotate: false, boxZoom: false,
    locale: { 'NavigationControl.ZoomIn': 'התקרבות', 'NavigationControl.ZoomOut': 'התרחקות', 'AttributionControl.ToggleAttribution': 'קרדיטים', 'ScaleControl.Kilometers': 'ק״מ', 'ScaleControl.Meters': 'מ׳', 'Map.Title': 'מפה' },
  });
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-left');
  map.addControl(new maplibregl.ScaleControl({ maxWidth: 90 }), 'bottom-left');
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
  overlay = new MapboxOverlay({ interleaved: true, layers: [] });
  map.addControl(overlay);
  map.on('load', () => container.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
  map.on('style.load', showPlaceNames);
  map.on('zoomend', draw);
  // The lens shows its own tooltips.
  map.on('mousemove', e => { if (!e.originalEvent.target.closest?.('.lens')) dotTip(e.originalEvent, map.getZoom() >= 11); });
  map.on('mouseout', hideTip);
  loadStreets();
  return map;
}
async function loadStreets() {
  try {
    const r = await fetch(STREETS);
    if (!r.ok) return;
    const style = await r.json();
    for (const l of style.layers) {
      if (l.type === 'symbol' && JSON.stringify(l.layout?.['text-field'] ?? '').includes('name')) l.layout['text-field'] = ['coalesce', ['get', 'name:he'], ['get', 'name']];
    }
    placeLayers = style.layers.filter(l => l['source-layer'] === 'place').map(l => l.id);
    map.setStyle(style, { diff: false });
  } catch { /* offline: the outline stays */ }
}
// Area names and the street map's own names would print over each other.
function showPlaceNames() {
  for (const id of placeLayers) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', level() ? 'none' : 'visible');
}
// Example circles for the legend, in the sizes used right now.
const radius = (n, top) => 15 + 17 * Math.sqrt(n / top);
export function sizeKey() {
  if (!cells.length) return [];
  const top = Math.max(...cells.map(c => c.t.n)), round = v => { const p = 10 ** Math.floor(Math.log10(v)); return Math.floor(v / p) * p; };
  return [...new Set([Math.max(MIN, round(top / 10)), round(top)])].map(n => ({ n, r: radius(n, top) }));
}
export const goHome = (duration = 0) => map.fitBounds(HOME, { padding: PAD(), duration });
export const newData = () => { places = new Map(); lensIds = new Set(); if (focused) setFocus(focused.dim, focused.code); };

// ---- the chosen area ----------------------------------------------------------
// Choosing an area only fades the others. Nothing disappears and no number changes.
export function setFocus(dim, code) {
  const p = dim && placesOf(dim).find(q => q.code === code);
  focused = p ? { dim, code, name: label(dim, code), ids: new Set(p.ids), pos: p.pos } : null;
}
export function flyToFocus() {
  const ids = [...focused.ids], lon = ids.map(i => col.lon[i]).sort((a, b) => a - b), lat = ids.map(i => col.lat[i]).sort((a, b) => a - b);
  const at = (v, q) => v[Math.floor((v.length - 1) * q)]; // a few far accidents must not decide the zoom
  map.fitBounds([[at(lon, 0.03), at(lat, 0.03)], [at(lon, 0.97), at(lat, 0.97)]], { padding: PAD(), maxZoom: focused.dim === 'town' ? 13 : 11.4, duration: 900 });
}

// ---- dots -------------------------------------------------------------------
export let lensIds = new Set();
export function setLensIds(ids) { lensIds = new Set(ids); drawDots(); }

let groups, faded;
function groupDots() {
  groups = [[], [], []]; faded = [[], [], []];
  for (let i = 0; i < N; i++) if (col.lon[i] !== null) (!focused || focused.ids.has(i) ? groups : faded)[role[i]].push(i);
}
function drawDots() {
  const z = map.getZoom(), r = Math.max(1.1, Math.min(6, 1.2 + (z - 7.5) * 0.75)), near = !level();
  const dots = (id, data, colour, alpha, radius, ring) => new ScatterplotLayer({
    id, data, getPosition: i => [col.lon[i], col.lat[i]], getFillColor: rgb(colour, alpha), getRadius: i => (ring && col.severity[i] === 1 ? radius * 1.45 : radius), radiusUnits: 'pixels',
    stroked: !!ring, getLineColor: i => (ring && col.severity[i] === 1 ? [30, 20, 16, 255] : [255, 255, 255, 200]), getLineWidth: i => (ring && col.severity[i] === 1 ? 2 : 0.7), lineWidthUnits: 'pixels',
    updateTriggers: { getPosition: N, getFillColor: [colour, alpha], getLineColor: ring, getLineWidth: ring, getRadius: [radius, ring] },
  });
  const inside = [[], [], []];
  for (const i of lensIds) inside[role[i]].push(i);
  const lr = Math.max(r, 2.6);
  overlay.setProps({ layers: [
    dots('far-rest', [...faded[0], ...faded[1]], REST, 60, r * 0.8),
    dots('far-hit', faded[2], HIT, 60, r),
    dots('out', groups[0], REST, 45, r * 0.8),
    dots('rest', groups[1], REST, near ? 190 : 115, r),
    dots('hit', groups[2], HIT, near ? 235 : 150, r * 1.15, near),
    dots('lens-out', inside[0], REST, 80, lr * 0.8),
    dots('lens-rest', inside[1], REST, 235, lr),
    dots('lens-hit', inside[2], HIT, 245, lr * 1.3, true),
  ] });
}
// The accident under the pointer, by nearest dot.
export function dotTip(e, allowed) {
  const box = map.getContainer().getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
  if (e.target?.closest?.('button')) return;
  let best = null, d = 81;
  if (allowed) {
    const a = map.unproject([x - 9, y + 9]), b = map.unproject([x + 9, y - 9]);
    for (let i = 0; i < N; i++) {
      if (col.lon[i] === null || col.lon[i] < a.lng || col.lon[i] > b.lng || col.lat[i] < a.lat || col.lat[i] > b.lat) continue;
      const p = map.project([col.lon[i], col.lat[i]]), q = (p.x - x) ** 2 + (p.y - y) ** 2 - role[i] * 4;
      if (q < d) { d = q; best = i; }
    }
  }
  if (best === null) return hideTip();
  const L = dim => label(dim, col[dim][best]);
  showTip(e, L('type'), [[L('severity'), 'חומרה'], [`${L('weekday')}, ${L('hour')}, ${L('month')}`, 'מתי'], [L('road'), 'דרך'], [L('lighting'), 'תאורה'], [L('weather'), 'מזג אוויר'], [L('surface'), 'פני הכביש']]);
}

// ---- areas ------------------------------------------------------------------
// An area sits at the middle of all its accidents, so highlighting never moves it.
function placesOf(dim) {
  if (places.has(dim)) return places.get(dim);
  const by = new Map(), mid = v => v.sort((a, b) => a - b)[v.length >> 1];
  for (let i = 0; i < N; i++) {
    const c = col[dim][i];
    if (col.lon[i] === null || c === DIMENSIONS[dim].none || (dim === 'town' && !c)) continue;
    if (!by.has(c)) by.set(c, []);
    by.get(c).push(i);
  }
  const out = [...by].map(([code, ids]) => ({ code, ids, pos: [mid(ids.map(i => col.lon[i])), mid(ids.map(i => col.lat[i]))] }));
  places.set(dim, out);
  return out;
}
export const nearestTown = (lng, lat) => {
  let best = null, d = Infinity;
  for (const p of placesOf('town')) { const q = ((p.pos[0] - lng) * 0.85) ** 2 + (p.pos[1] - lat) ** 2; if (q < d && !/^יישוב קטן/.test(label('town', p.code))) { d = q; best = p; } }
  return { name: label('town', best.code), km: Math.sqrt(d) * 111 };
};
export const townPlace = name => placesOf('town').find(p => label('town', p.code) === name)?.pos;

// Every area with enough accidents, with its counts for the current question.
export function areaRows(dim = level() ?? 'town') {
  const rows = [];
  for (const p of placesOf(dim)) {
    const t = tallyInit();
    for (const i of p.ids) addTo(t, i);
    if (t.n >= MIN) rows.push({ ...p, dim, name: label(dim, p.code), t });
  }
  return rows;
}
export const inFocus = c => !focused || (c.dim === focused.dim ? c.code === focused.code : c.ids.some(i => focused.ids.has(i)));
export const markArea = code => { for (const c of cells) c.el.classList.toggle('hot', c.code === code); };

function drawAreas() {
  markers.forEach(m => m.remove()); markers = []; cells = [];
  const dim = level();
  if (!dim) return;
  cells = areaRows(dim);
  const top = Math.max(...cells.map(c => c.t.n));
  for (const c of cells) {
    const p = map.project(c.pos);
    Object.assign(c, { r: radius(c.t.n, top), ax: p.x, ay: p.y, x: p.x, y: p.y });
  }
  forceSimulation(cells).force('x', forceX(c => c.ax).strength(0.15)).force('y', forceY(c => c.ay).strength(0.15)).force('hit', forceCollide(c => c.r + 10).iterations(4)).stop().tick(160);
  for (const c of cells) {
    const v = compare(c.t), tone = colourOf(v), name = c.name, el = document.createElement('div'), b = document.createElement('button'), s = document.createElement('span');
    el.className = `bubble${inFocus(c) ? '' : ' far'}`;
    c.dx = c.x - c.ax; c.dy = c.y - c.ay; c.el = el;
    if (Math.hypot(c.dx, c.dy) > 6) {
      const line = document.createElement('i');
      Object.assign(line.style, { width: `${Math.hypot(c.dx, c.dy)}px`, transform: `rotate(${Math.atan2(-c.dy, -c.dx)}rad)` });
      el.append(line);
    }
    b.type = 'button'; b.textContent = pct(v.p);
    b.setAttribute('aria-label', `${name}: ${pct(v.p)} ${hitName()}`);
    Object.assign(b.style, { width: `${2 * c.r}px`, height: `${2 * c.r}px`, background: tone.fill });
    b.onpointermove = e => { e.stopPropagation(); showTip(e, name, [[`${num(c.t.hit)} מתוך ${num(c.t.n)}`, hitName()], [pct(country.hit / country.n), 'בכל הארץ'], ['', v.side ? `${v.side > 0 ? 'גבוה' : 'נמוך'} מהארץ מעבר למקריות` : 'אין הבדל ברור מהארץ']]); };
    b.onpointerleave = hideTip;
    b.onclick = e => { e.stopPropagation(); handlers.onArea(c); };
    b.ondblclick = e => e.stopPropagation();
    s.textContent = name; s.style.top = `${c.r + 1}px`;
    el.append(b, s);
    markers.push(new maplibregl.Marker({ element: el, offset: [c.dx, c.dy] }).setLngLat(c.pos).addTo(map));
  }
}
// Inside the lens the sums give way to the accidents themselves.
export function clearUnder(x, y, r) {
  for (const c of cells) { const p = map.project(c.pos); c.el.classList.toggle('under', Math.hypot(p.x + c.dx - x, p.y + c.dy - y) < r + c.r); }
}
export function draw() {
  hideTip(); showPlaceNames(); groupDots(); drawDots(); drawAreas(); handlers.onDraw();
}
