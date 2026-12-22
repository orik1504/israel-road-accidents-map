// Data and cross-filtering. A filter is a Set of allowed codes per dimension,
// plus one optional area. Each chart is counted with every filter applied
// except its own, so it keeps showing the alternatives you could pick.
import raw from './generated/accidents.json';
import { DIMENSIONS } from './dimensions.js';

export let N = raw.n;
export let col = raw.columns;
export let dataset = 'real';

for (const code of new Set(raw.columns.town)) {
  DIMENSIONS.town.values[code] = code === 0 ? 'מחוץ ליישוב' : raw.towns[code] ?? `יישוב קטן (סמל ${code})`;
}
for (const code of new Set(raw.columns.route)) if (code > 0) DIMENSIONS.route.values[code] = `כביש ${code}`;
for (const [dim, names] of Object.entries(raw.labels)) Object.assign(DIMENSIONS[dim].values, names);
for (const c in DIMENSIONS.council.values) if (c > 0 && c < 98) DIMENSIONS.council.values[c] = `מ״א ${DIMENSIONS.council.values[c]}`;

export const filters = {}; // dimension -> Set of codes
export let area = null; // { label, ring, outline, test(lon, lat) }

// Build an area filter from a closed ring of [lon, lat] points.
export function makeArea(label, ring, outline = true) {
  const test = (x, y) => {
    let hit = false;
    for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
      const [xa, ya] = ring[a], [xb, yb] = ring[b];
      if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) hit = !hit;
    }
    return hit;
  };
  return { label, ring, outline, test };
}

const listeners = [];
export const onChange = fn => listeners.push(fn);
const notify = () => { recount(); listeners.forEach(fn => fn()); };

export function setFilter(dim, codes) {
  const set = codes && new Set(codes);
  if (!set || set.size === 0) delete filters[dim];
  else filters[dim] = set;
  notify();
}
export function setFilters(map, replace = false) {
  if (replace) { Object.keys(filters).forEach(k => delete filters[k]); area = null; }
  for (const [k, v] of Object.entries(map)) v ? (filters[k] = new Set(v)) : delete filters[k];
  notify();
}
export function toggle(dim, code) {
  const set = new Set(filters[dim]);
  set.has(code) ? set.delete(code) : set.add(code);
  setFilter(dim, set);
}
export function setArea(a) { area = a; notify(); }

// For each accident: how many filters reject it, and which one did last.
let fails = new Uint8Array(N);
let failedBy = new Array(N);
function recount() {
  fails.fill(0);
  for (const [dim, set] of Object.entries(filters)) {
    const c = col[dim];
    for (let i = 0; i < N; i++) if (!set.has(c[i])) { fails[i]++; failedBy[i] = dim; }
  }
  if (area) {
    for (let i = 0; i < N; i++) {
      if (col.lon[i] === null || !area.test(col.lon[i], col.lat[i])) { fails[i]++; failedBy[i] = 'area'; }
    }
  }
}
recount();

export const passes = i => fails[i] === 0;
// True when the accident passes all filters, ignoring the ones named in `except`.
export function passesExcept(i, ...except) {
  if (fails[i] === 0) return true;
  if (fails[i] === 1) return except.includes(failedBy[i]);
  if (fails[i] > except.length) return false;
  let own = 0;
  for (const d of except) {
    if (d === 'area') own += !!area && (col.lon[i] === null || !area.test(col.lon[i], col.lat[i]));
    else own += !!filters[d] && !filters[d].has(col[d][i]);
  }
  return own === fails[i];
}

export const emptyStats = () => ({ n: 0, fatal: 0, serious: 0, slight: 0 });
export function add(s, i) {
  s.n++;
  const v = col.severity[i];
  if (v === 1) s.fatal++; else if (v === 2) s.serious++; else s.slight++;
}
export function total(test = passes) {
  const s = emptyStats();
  for (let i = 0; i < N; i++) if (test(i)) add(s, i);
  return s;
}
export function groupBy(dim, ...alsoExcept) {
  const out = new Map(), c = col[dim];
  for (let i = 0; i < N; i++) {
    if (!passesExcept(i, dim, ...alsoExcept)) continue;
    let s = out.get(c[i]);
    if (!s) out.set(c[i], (s = emptyStats()));
    add(s, i);
  }
  return out;
}

// The three measures. Shares are hidden below MIN_N accidents, where one
// death more or less would swing them too much.
export const MIN_N = 20;
export const MEASURES = {
  count: { label: 'מספר התאונות', short: 'תאונות', get: s => s.n },
  fatal: { label: 'שיעור הקטלניות', short: '% קטלניות', share: true, get: s => (s.n >= MIN_N ? s.fatal / s.n : null) },
  ksi: { label: 'שיעור הקשות והקטלניות', short: '% קשות וקטלניות', share: true, get: s => (s.n >= MIN_N ? (s.fatal + s.serious) / s.n : null) },
};
export let OVERALL = total(() => true);

// Scalability test: ten generated accidents per real one. Every copy keeps the
// attributes of its original (so shares stay realistic) but moves up to about
// 1 km and shifts by up to one hour. Seeded, so the result is always the same.
function tenTimes() {
  let seed = 2024;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const out = Object.fromEntries(Object.keys(raw.columns).map(k => [k, new Array(raw.n * 10)]));
  for (let i = 0; i < raw.n * 10; i++) {
    const j = i % raw.n, copy = i >= raw.n;
    for (const k in out) out[k][i] = raw.columns[k][j];
    if (!copy) continue;
    out.id[i] = `generated-${i}`;
    out.hour[i] = Math.max(0, Math.min(23, out.hour[i] + Math.floor(rnd() * 3) - 1));
    if (out.lon[i] !== null) { out.lon[i] += (rnd() - 0.5) * 0.02; out.lat[i] += (rnd() - 0.5) * 0.02; }
  }
  return out;
}
export function setDataset(name) {
  dataset = name;
  col = name === 'x10' ? tenTimes() : raw.columns;
  N = col.id.length;
  fails = new Uint8Array(N);
  failedBy = new Array(N);
  OVERALL = total(() => true);
  notify();
}
