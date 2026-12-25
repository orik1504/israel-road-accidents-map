// The lens: a circle you drag over the map. It shows the accidents under it one
// by one, and the ring around it is a clock (or a calendar) of when they happened.
// Dragging along the ring chooses the hours or months that are compared.
import { arc, select } from 'd3';
import { col, N } from './data.js';
import { label } from './dimensions.js';
import { RINGS } from './questions.js';
import { state, role, inScope, update } from './state.js';
import { map, setLensIds, clearUnder, dotTip, nearestTown } from './map.js';
import { showTip, hideTip } from './tooltip.js';

const GAP = 7, BAR = 40, OUTER = GAP + BAR + 18;
export const lens = { on: true, lng: 35.27, lat: 32.63, px: 50 };
export let pin = null;
export let ids = [];
let svg, listener;
export const setPin = p => { pin = p; draw(); };

const metresPerPx = lat => (40075016.7 * Math.cos((lat * Math.PI) / 180)) / 2 ** (map.getZoom() + 9);
export const km = () => (lens.px * metresPerPx(lens.lat)) / 1000;
export const setKm = v => { lens.px = Math.max(30, Math.min(150, (v * 1000) / metresPerPx(lens.lat))); };
export function within(lng, lat, radius) {
  const inside = circle(lng, lat, radius), out = [];
  for (let i = 0; i < N; i++) if (inside(col, i)) out.push(i);
  return out;
}
export function circle(lng, lat, radius) {
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180), dx = radius / kx, dy = radius / 110.9;
  return (c, i) => {
    const x = c.lon[i], y = c.lat[i];
    if (x === null || Math.abs(x - lng) > dx || Math.abs(y - lat) > dy) return false;
    return ((x - lng) * kx) ** 2 + ((y - lat) * 110.9) ** 2 <= radius * radius;
  };
}
export const placeName = (p = lens) => { const t = nearestTown(p.lng, p.lat); return t.km < 3 ? t.name : `ליד ${t.name}`; };

export function createLens(onChange) {
  listener = onChange;
  svg = select(map.getCanvasContainer()).append('svg').attr('class', 'lens');
  // The map must not pan while the lens itself is being dragged.
  for (const type of ['mousedown', 'touchstart', 'dblclick', 'click']) svg.node().addEventListener(type, e => e.stopPropagation());
  map.on('move', place);
}
export function moveTo(lng, lat) { Object.assign(lens, { lng, lat, on: true }); refresh(); }
export function toggleLens(on) { lens.on = on; refresh(); }

let queued = false;
function refreshSoon() { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; refresh(); }); } }
let lastZoom;
function place() {
  if (map.getZoom() !== lastZoom) { lastZoom = map.getZoom(); refreshSoon(); } else draw();
}
export function refresh() {
  ids = lens.on ? within(lens.lng, lens.lat, km()) : [];
  setLensIds(ids);
  draw();
  listener();
}

const drag = (node, move, done) => {
  node.addEventListener('pointerdown', e => {
    if (e.button) return;
    e.preventDefault(); node.setPointerCapture(e.pointerId);
    const go = ev => { hideTip(); move(ev); };
    node.addEventListener('pointermove', go);
    node.addEventListener('pointerup', ev => { node.removeEventListener('pointermove', go); done?.(ev); }, { once: true });
    move(e, true);
  });
};
const spot = e => { const b = map.getContainer().getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };

// Counts per hour or month under the lens. The country's own pattern is scaled
// to the same number of accidents, so the outline shows what would be usual.
function ringData() {
  const { from, n } = RINGS[state.ring], unit = col[state.ring], none = i => role[i] === 0 && inScope[i];
  const rows = Array.from({ length: n }, (_, k) => ({ k, unit: from + k, all: 0, hit: 0, usual: 0 }));
  const v = col[state.dim];
  const known = i => !none(i);
  let here = 0, total = 0;
  for (const i of ids) if (known(i)) { const r = rows[unit[i] - from]; r.all++; here++; if (state.codes.has(v[i])) r.hit++; }
  for (let i = 0; i < N; i++) if (known(i)) { rows[unit[i] - from].usual++; total++; }
  for (const r of rows) r.usual *= here / total;
  return rows;
}

let grab = null;
function draw() {
  if (!svg) return;
  const c = map.project([lens.lng, lens.lat]), R = lens.px;
  svg.selectAll('.pin').remove();
  if (pin) {
    const p = map.project([pin.lng, pin.lat]), g = svg.insert('g', '.body').attr('class', 'pin').attr('transform', `translate(${p.x},${p.y})`);
    g.append('circle').attr('r', (pin.km * 1000) / metresPerPx(pin.lat));
    g.append('text').attr('y', -(pin.km * 1000) / metresPerPx(pin.lat) - 5).text(`נעוץ: ${pin.name}`);
  }
  if (!lens.on) { svg.selectAll('.body').remove(); clearUnder(0, 0, -1e6); return; }
  clearUnder(c.x, c.y, R + OUTER - 6);
  let g = svg.select('.body');
  if (g.empty()) g = build();
  g.attr('transform', `translate(${c.x},${c.y})`);
  const key = [state.dim, [...state.codes], state.ring, [...state.units], R, ids.length, ids[0], ids.at(-1), N].join();
  if (g.attr('data-key') === key) return;
  g.attr('data-key', key);

  const rows = ringData(), step = (2 * Math.PI) / rows.length, r0 = R + GAP, top = Math.max(4, ...rows.map(r => Math.max(r.all, r.usual)));
  const len = v => (BAR * v) / top, ring = arc().startAngle(r => r.k * step).endAngle(r => (r.k + 1) * step), pad = 0.12 * step;
  g.select('.band').attr('d', arc()({ innerRadius: R + 1, outerRadius: R + OUTER, startAngle: 0, endAngle: 2 * Math.PI }));
  g.select('.disc').attr('r', R);
  g.select('.knob').attr('transform', `translate(${-R * Math.SQRT1_2},${R * Math.SQRT1_2})`);
  const on = r => !state.units.size || state.units.has(r.unit);
  g.selectAll('.unit').data(rows).join(e => { const u = e.append('g').attr('class', 'unit'); ['slot', 'all', 'hit', 'usual'].forEach(k => u.append('path').attr('class', k)); return u; })
    .classed('off', r => !on(r)).each(function (r) {
      const u = select(this), bar = (a, b) => ring.padAngle(0).startAngle(r.k * step + pad).endAngle((r.k + 1) * step - pad).innerRadius(a).outerRadius(b)(r);
      u.select('.slot').attr('d', arc()({ innerRadius: R + 1, outerRadius: R + OUTER, startAngle: r.k * step, endAngle: (r.k + 1) * step }));
      u.select('.all').attr('d', bar(r0, r0 + len(r.all)));
      u.select('.hit').attr('d', bar(r0, r0 + len(r.hit)));
      u.select('.usual').attr('d', arc()({ innerRadius: r0 + len(r.usual) - 0.6, outerRadius: r0 + len(r.usual) + 0.6, startAngle: r.k * step, endAngle: (r.k + 1) * step }));
    });
  const ticks = state.ring === 'hour' ? [0, 3, 6, 9, 12, 15, 18, 21].map(h => [h, String(h).padStart(2, '0')]) : rows.map(r => [r.k + 0.5, r.unit]);
  g.selectAll('.tick').data(ticks).join('text').attr('class', 'tick').attr('x', d => Math.sin(d[0] * step) * (R + OUTER - 9)).attr('y', d => -Math.cos(d[0] * step) * (R + OUTER - 9) + 4).text(d => d[1]);
}

function build() {
  const g = svg.append('g').attr('class', 'body');
  g.append('path').attr('class', 'band');
  const units = g.append('g'); // keeps the ring under the disc and its handle
  units.lower(); g.select('.band').lower();
  const disc = g.append('circle').attr('class', 'disc').attr('tabindex', 0).attr('role', 'button').attr('aria-label', 'עדשה. גוררים כדי להזיז, או משתמשים בחיצים');
  const knob = g.append('g').attr('class', 'knob').attr('role', 'button').attr('aria-label', 'שינוי גודל העדשה');
  knob.append('circle').attr('r', 9); knob.append('path').attr('d', 'M-3.5 3.5L3.5 -3.5M-3.5 0V3.5H0M3.5 0V-3.5H0');

  let off;
  drag(disc.node(), (e, first) => {
    const p = spot(e), c = map.project([lens.lng, lens.lat]);
    if (first) off = { x: p.x - c.x, y: p.y - c.y };
    const q = map.unproject([p.x - off.x, p.y - off.y]);
    Object.assign(lens, { lng: q.lng, lat: q.lat }); refreshSoon();
  });
  disc.on('mousemove', e => { if (!e.buttons) dotTip(e, true); }).on('mouseleave', hideTip).on('keydown', e => {
    const d = { ArrowUp: [0, -12], ArrowDown: [0, 12], ArrowLeft: [-12, 0], ArrowRight: [12, 0] }[e.key];
    if (e.key === '+' || e.key === '-') { lens.px = Math.max(30, Math.min(150, lens.px + (e.key === '+' ? 8 : -8))); refresh(); }
    if (!d) return;
    e.preventDefault(); e.stopPropagation();
    const c = map.project([lens.lng, lens.lat]), q = map.unproject([c.x + d[0], c.y + d[1]]);
    moveTo(q.lng, q.lat);
  });
  drag(knob.node(), e => { const p = spot(e), c = map.project([lens.lng, lens.lat]); lens.px = Math.max(30, Math.min(150, Math.hypot(p.x - c.x, p.y - c.y))); refreshSoon(); });

  // Ring: press one part to choose it, or drag along to choose a run.
  const unitAt = e => {
    const p = spot(e), c = map.project([lens.lng, lens.lat]), { n } = RINGS[state.ring];
    return Math.floor((((Math.atan2(p.x - c.x, c.y - p.y) + 2 * Math.PI) % (2 * Math.PI)) / (2 * Math.PI)) * n) % n;
  };
  const ringNode = g.append('path').attr('class', 'catch').node();
  g.select('.disc').raise(); g.select('.knob').raise();
  drag(ringNode, (e, first) => {
    const { from, n } = RINGS[state.ring], k = unitAt(e);
    if (first) grab = { start: k, last: k, span: 0, before: state.units };
    let d = k - grab.last; if (d > n / 2) d -= n; if (d < -n / 2) d += n;
    grab.last = k; grab.span = Math.max(1 - n, Math.min(n - 1, grab.span + d));
    if (!first && !d) return;
    const lo = Math.min(0, grab.span), units = new Set();
    for (let s = 0; s <= Math.abs(grab.span); s++) units.add(from + ((grab.start + lo + s + n) % n));
    update({ units });
  }, () => {
    // Pressing the only chosen part again clears the choice.
    if (grab.span === 0 && grab.before.size === 1 && grab.before.has(RINGS[state.ring].from + grab.start)) update({ units: new Set() });
    grab = null;
  });
  select(ringNode).on('mousemove', e => {
    if (e.buttons) return;
    const r = ringData()[unitAt(e)];
    showTip(e, state.ring === 'hour' ? `${label('hour', r.unit)} עד ${label('hour', (r.unit + 1) % 24)}` : label('month', r.unit), [[r.all, 'תאונות בעדשה'], [r.hit, 'מהן מסומנות'], [r.usual.toFixed(1), 'צפוי לפי הדפוס הארצי']]);
  }).on('mouseleave', hideTip);
  const fit = () => select(ringNode).attr('d', arc()({ innerRadius: lens.px, outerRadius: lens.px + OUTER, startAngle: 0, endAngle: 2 * Math.PI }));
  fit(); new MutationObserver(fit).observe(g.node(), { attributes: true, attributeFilter: ['data-key'] });
  return g;
}
