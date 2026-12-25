// What is highlighted, which part of the year or day is compared, and the
// numbers behind every view.
import { col, N, YEARS, byYear, dataset } from './data.js';
import { DIMENSIONS, label } from './dimensions.js';
import { QUESTIONS, PROFILE, RINGS } from './questions.js';

export const state = { q: 'rain', dim: 'wet', codes: new Set([1, 2]), ring: 'month', units: new Set() };
const listeners = [];
export const onChange = fn => listeners.push(fn);

// 0: outside the comparison, 1: one of the rest, 2: highlighted
export let role = new Uint8Array(N);
export let inScope = new Uint8Array(N);
export let country;
let yearRoles = [], yearCountry = [];

export function update(patch = {}) {
  Object.assign(state, patch);
  const v = col[state.dim], none = DIMENSIONS[state.dim].none, unit = col[state.ring], { units, codes } = state;
  role = new Uint8Array(N); inScope = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    inScope[i] = !units.size || units.has(unit[i]) ? 1 : 0;
    role[i] = !inScope[i] || v[i] === none ? 0 : codes.has(v[i]) ? 2 : 1;
  }
  country = tally(everyone());
  yearRoles = YEARS.map(y => {
    const c = byYear[y], w = c[state.dim], m = c[state.ring];
    return Uint8Array.from(w, (x, i) => ((units.size && !units.has(m[i])) || x === none ? 0 : codes.has(x) ? 2 : 1));
  });
  yearCountry = yearRoles.map(r => { const t = { n: 0, hit: 0 }; for (const x of r) if (x) { t.n++; if (x === 2) t.hit++; } return t; });
  listeners.forEach(fn => fn());
}
export function ask(q) {
  const { dim, codes, ring, units } = QUESTIONS[q];
  update({ q, dim, codes: new Set(codes), ring, units: new Set(units) });
}
// Any other attribute, for questions that come up along the way.
export const probe = (dim, codes) => update({ q: null, dim, codes: new Set(codes) });

function* everyone() { for (let i = 0; i < N; i++) yield i; }
export const tallyInit = () => ({ n: 0, hit: 0, hitFatal: 0, restFatal: 0, out: 0 });
export function addTo(t, i) {
  if (!role[i]) { t.out++; return; }
  t.n++;
  const fatal = col.severity[i] === 1;
  if (role[i] === 2) { t.hit++; if (fatal) t.hitFatal++; } else if (fatal) t.restFatal++;
}
export function tally(ids) { const t = tallyInit(); for (const i of ids) addTo(t, i); return t; }

// How far a place is from the country. Below MIN accidents, or when the gap is
// within what chance alone gives 95% of the time, it counts as "no clear difference".
export const MIN = 20;
export function compare(t, all = country) {
  const p0 = all.hit / all.n, p = t.hit / t.n;
  if (t.n < MIN) return { p, few: true, side: 0, ratio: null };
  const z = (p - p0) / Math.sqrt((p0 * (1 - p0)) / t.n);
  return { p, side: Math.abs(z) < 1.96 || !p0 ? 0 : Math.sign(z), ratio: p / p0 };
}
// The same question in every year, each year against its own country: does a
// place stand out again and again, or only once? keyOf names the place of an
// accident, or gives null when it is in none.
export function perYear(keyOf) {
  if (dataset === 'x10') return null;
  const places = new Map();
  YEARS.forEach((year, y) => {
    const c = byYear[year], r = yearRoles[y];
    for (let i = 0; i < r.length; i++) {
      if (!r[i]) continue;
      const k = keyOf(c, i);
      if (k === null) continue;
      if (!places.has(k)) places.set(k, YEARS.map(() => ({ n: 0, hit: 0 })));
      const t = places.get(k)[y];
      t.n++; if (r[i] === 2) t.hit++;
    }
  });
  return k => (places.get(k) ?? YEARS.map(() => ({ n: 0, hit: 0 }))).map((t, y) => ({ year: YEARS[y], ...t, ...compare(t, yearCountry[y]) }));
}
export function repeats(years) {
  const seen = years.filter(v => !v.few), count = side => seen.filter(v => v.side === side).length, up = count(1), down = count(-1);
  if (seen.length < 2) return 'מעט מדי תאונות כדי להשוות בין שנים.';
  if (!up && !down) return `אין הבדל ברור מהארץ באף אחת מ-${seen.length} השנים.`;
  return `${[up && `גבוה מהארץ ב-${up}`, down && `נמוך מהארץ ב-${down}`].filter(Boolean).join(', ')} מתוך ${seen.length} שנים.`;
}
// 95% Wilson interval of a share
export function interval(k, n) {
  const z = 1.96, p = k / n, d = 1 + (z * z) / n, m = (p + (z * z) / (2 * n)) / d, h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [m - h, m + h];
}
export const gap = (a, na, b, nb) => {
  const p = (a + b) / (na + nb);
  return (a / na - b / nb) / Math.sqrt(p * (1 - p) * (1 / na + 1 / nb) || 1);
};

// Which other attributes set group A apart from group B: the largest gap of
// each attribute, clearest first.
export function differences(inA, inB, skip = []) {
  const found = [];
  for (const dim of PROFILE) {
    if (skip.includes(dim)) continue;
    const v = col[dim], none = DIMENSIONS[dim].none, a = new Map(), b = new Map();
    let na = 0, nb = 0;
    for (let i = 0; i < N; i++) {
      if (v[i] === none) continue;
      if (inA(i)) { na++; a.set(v[i], (a.get(v[i]) ?? 0) + 1); } else if (inB(i)) { nb++; b.set(v[i], (b.get(v[i]) ?? 0) + 1); }
    }
    if (na < MIN || nb < MIN) continue;
    let best = null;
    for (const code of new Set([...a.keys(), ...b.keys()])) {
      const ka = a.get(code) ?? 0, kb = b.get(code) ?? 0, z = gap(ka, na, kb, nb);
      if (z > 3 && ka >= 10 && (!best || z > best.z)) best = { dim, code, z, a: ka / na, b: kb / nb, name: label(dim, code) };
    }
    if (best) found.push(best);
  }
  return found.sort((x, y) => y.z - x.z);
}

export const pct = p => `${(100 * p).toFixed(p < 0.0995 ? 1 : 0)}%`;
export const num = n => n.toLocaleString('en');
export function hitName() {
  const q = QUESTIONS[state.q];
  if (q && q.codes.length === state.codes.size && q.codes.every(c => state.codes.has(c))) return q.hit;
  const names = [...state.codes].map(c => label(state.dim, c));
  return names.length > 2 ? `${names.length} קטגוריות מסומנות` : names.join(' או ');
}
const runs = () => {
  const { from, n } = RINGS[state.ring], on = u => state.units.has(from + ((u + n) % n)), out = [];
  for (let u = 0; u < n; u++) if (on(u) && !on(u - 1)) { let e = u; while (on(e + 1)) e++; out.push([from + u, from + (e % n)]); }
  return out;
};
export function scopeName() {
  const { from, n } = RINGS[state.ring];
  if (!state.units.size || state.units.size === n) return state.ring === 'month' ? 'כל השנה' : 'כל היממה';
  const h = v => `${String(v % 24).padStart(2, '0')}:00`;
  return runs().map(([a, b]) => (state.ring === 'hour' ? `${h(a)} עד ${h(b + 1)}` : a === b ? label('month', a) : `${label('month', a)} עד ${label('month', b)}`)).join(', ');
}
