import { scaleThreshold, quantileSorted, max, min } from 'd3';

// Severity is ordered, so it uses one hue from light to dark (checked for
// colour-blind safety and contrast). The five-step ramp extends the same hue.
export const SEVERITY = { 1: '#6b1d0c', 2: '#d94722', 3: '#f3a26b' };
export const RAMP = ['#fbe3d2', '#f3a26b', '#e5692f', '#b8380f', '#6b1d0c'];
export const TWO = ['#f47230', '#257de0']; // unordered pairs: day/night, urban/rural
export const NO_DATA = '#dddad6';

export const rgb = (hex, a = 255) => [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16)).concat(a);

// Classed colour scale: equal-sized groups (quantile) or equal-width steps.
export function classScale(values, method) {
  const v = values.filter(x => x !== null).sort((a, b) => a - b);
  if (!v.length) return { color: () => NO_DATA, breaks: [], colors: [] };
  const lo = min(v), hi = max(v), k = RAMP.length;
  let cuts = Array.from({ length: k - 1 }, (_, i) =>
    method === 'equal' ? lo + ((hi - lo) * (i + 1)) / k : quantileSorted(v, (i + 1) / k));
  cuts = [...new Set(cuts)].filter(c => c > lo);
  // Fewer distinct classes than colours: spread the ones we need over the ramp.
  const colors = Array.from({ length: cuts.length + 1 }, (_, i) =>
    RAMP[cuts.length ? Math.round((i * (k - 1)) / cuts.length) : 2]);
  const scale = scaleThreshold(cuts, colors);
  return { color: x => (x === null ? NO_DATA : scale(x)), breaks: [lo, ...cuts, hi], colors };
}
