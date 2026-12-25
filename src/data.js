// The accidents, one array per column, and the attributes derived for the questions.
import raw from './generated/accidents.json';
import { DIMENSIONS } from './dimensions.js';

export const YEARS = [2023, 2024];
export let N;
export let col;
export let dataset; // '2023', '2024', 'both' or 'x10'
export let other = null; // the year that is not shown, to check whether a pattern repeats

for (const code of new Set(raw.columns.town)) DIMENSIONS.town.values[code] = code === 0 ? 'מחוץ ליישוב' : raw.towns[code] ?? `יישוב קטן (סמל ${code})`;
for (const [dim, names] of Object.entries(raw.labels)) Object.assign(DIMENSIONS[dim].values, names);
export const TOWNS = raw.towns;

// 9 means "not part of the comparison": unknown, or a case the question is not about.
function derive(c) {
  const each = fn => Array.from({ length: c.id.length }, (_, i) => fn(i));
  c.wet = each(i => (c.weather[i] === 2 ? 1 : c.surface[i] === 2 ? 2 : c.weather[i] === 9 && c.surface[i] === 9 ? 9 : 3));
  c.dark = each(i => ([4, 5, 8, 9].includes(c.lighting[i]) ? 1 : [3, 7].includes(c.lighting[i]) ? 2 : 9));
  c.ped = each(i => (c.type[i] !== 1 ? 5 : { 1: 3, 2: 3, 3: 2, 4: 1 }[c.crossPlace[i]] ?? 4));
  c.headon = each(i => (c.type[i] !== 5 ? 4 : { 2: 1, 3: 2 }[c.carriageway[i]] ?? 3));
  return c;
}

// Each year on its own, both together, or the scale test.
const pick = keep => {
  const at = Array.from({ length: raw.n }, (_, i) => i).filter(i => keep(raw.columns.year[i]));
  return Object.fromEntries(Object.entries(raw.columns).map(([k, v]) => [k, at.map(i => v[i])]));
};
const byYear = Object.fromEntries(YEARS.map(y => [y, derive(pick(v => v === y))]));

// Scalability test: ten generated accidents per real one of 2024. Every copy keeps
// the attributes of its original (so shares stay realistic) but moves up to about
// 1 km and shifts by up to one hour. Seeded, so the result is always the same.
function tenTimes() {
  let seed = 2024;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const real = byYear[2024], n = real.id.length, out = Object.fromEntries(Object.keys(raw.columns).map(k => [k, new Array(n * 10)]));
  for (let i = 0; i < n * 10; i++) {
    const j = i % n;
    for (const k in out) out[k][i] = real[k][j];
    if (i < n) continue;
    out.id[i] = `generated-${i}`;
    out.hour[i] = Math.max(0, Math.min(23, out.hour[i] + Math.floor(rnd() * 3) - 1));
    if (out.lon[i] !== null) { out.lon[i] += (rnd() - 0.5) * 0.02; out.lat[i] += (rnd() - 0.5) * 0.02; }
  }
  return derive(out);
}
export function setDataset(name) {
  dataset = name;
  col = byYear[name] ?? (name === 'x10' ? tenTimes() : derive(pick(() => true)));
  other = byYear[name] ? { year: YEARS.find(y => String(y) !== name), col: byYear[YEARS.find(y => String(y) !== name)] } : null;
  N = col.id.length;
}
setDataset('2024');
