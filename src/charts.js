// The linked charts, drawn with D3. Clicking or dragging on a mark sets a filter.
import * as d3 from 'd3';
import { filters, groupBy, total, toggle, setFilters, setFilter, passesExcept, add, emptyStats, col, N, MEASURES, MIN_N, passes } from './store.js';
import { DIMENSIONS, naturalOrder, label, hourLabel } from './dimensions.js';
import { SEVERITY, classScale, NO_DATA } from './palette.js';
import { showTip, hideTip, statRows } from './tooltip.js';

const fmt = d3.format(','), pct = v => (v === null ? '–' : d3.format('.1%')(v));
export const SEV_KEYS = [['fatal', SEVERITY[1]], ['serious', SEVERITY[2]], ['slight', SEVERITY[3]]];
const svgIn = (el, w, h) => d3.select(el).selectAll('svg').data([0]).join('svg').attr('width', w).attr('height', h).attr('viewBox', `0 0 ${w} ${h}`);
const dimmed = (dim, code) => filters[dim] && !filters[dim].has(code);

function tips(sel, title, stats) {
  sel.on('pointerenter pointermove', (e, d) => showTip(e, title(d), statRows(stats(d)))).on('pointerleave', hideTip);
}
const onKey = fn => (e, d) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(e, d); } };

// Accidents per month, stacked by severity.
export function drawMonths(el) {
  const w = el.clientWidth, h = 150, m = { t: 8, r: 4, b: 22, l: 34 }, svg = svgIn(el, w, h).attr('role', 'group').attr('aria-label', 'תאונות לפי חודש וחומרה');
  const by = groupBy('month'), data = naturalOrder('month').map(code => ({ code, s: by.get(code) ?? emptyStats() }));
  const x = d3.scaleBand(data.map(d => d.code), [m.l, w - m.r]).padding(0.22);
  const y = d3.scaleLinear([0, d3.max(data, d => d.s.n) || 1], [h - m.b, m.t]).nice(4);
  svg.selectAll('*').remove();
  svg.append('g').attr('class', 'grid').selectAll('g').data(y.ticks(4).filter(Number.isInteger)).join('g').attr('transform', v => `translate(0,${y(v)})`)
    .call(g => { g.append('line').attr('x1', m.l).attr('x2', w - m.r); g.append('text').attr('x', m.l - 6).attr('dy', '.32em').attr('text-anchor', 'end').text(v => fmt(v)); });
  const bar = svg.append('g').selectAll('g').data(data).join('g').attr('class', 'mark').attr('opacity', d => (dimmed('month', d.code) ? 0.25 : 1))
    .attr('tabindex', 0).attr('role', 'button').attr('aria-label', d => `${label('month', d.code)}: ${d.s.n} תאונות, ${d.s.fatal} קטלניות`);
  bar.each(function (d) {
    let base = 0;
    for (const [k, c] of SEV_KEYS) {
      const v = d.s[k], y1 = y(base + v), y0 = y(base);
      if (v) d3.select(this).append('rect').attr('x', x(d.code)).attr('width', x.bandwidth()).attr('y', y1).attr('height', Math.max(0.5, y0 - y1 - 1)).attr('fill', c);
      base += v;
    }
  });
  bar.append('text').attr('class', 'tick').attr('x', d => x(d.code) + x.bandwidth() / 2).attr('y', h - 7).attr('text-anchor', 'middle').text(d => (x.step() < 38 ? d.code : label('month', d.code)));
  bar.append('rect').attr('class', 'hit').attr('x', d => x(d.code) - 2).attr('width', x.step()).attr('y', m.t).attr('height', h - m.t);
  bar.on('click', (e, d) => toggle('month', d.code)).on('keydown', onKey((e, d) => toggle('month', d.code)));
  tips(bar, d => label('month', d.code), d => d.s);
}

// Weekday by hour. Drag over cells to select a block, click a day to select it.
export function drawWeek(el, measureKey, classing) {
  const w = el.clientWidth, mr = 46, ml = 0, mt = 16, cw = (w - mr) / 24, ch = 19, h = mt + 7 * ch + 2;
  const svg = svgIn(el, w, h).attr('role', 'group').attr('aria-label', 'תאונות לפי יום ושעה'), measure = MEASURES[measureKey];
  const cells = d3.cross(d3.range(1, 8), d3.range(24)).map(([day, hour]) => ({ day, hour, s: emptyStats() }));
  for (let i = 0; i < N; i++) if (passesExcept(i, 'weekday', 'hour')) add(cells[(col.weekday[i] - 1) * 24 + col.hour[i]].s, i);
  const { color, breaks, colors } = classScale(cells.map(c => measure.get(c.s)), classing);
  svg.selectAll('*').remove();
  const isDim = c => dimmed('weekday', c.day) || dimmed('hour', c.hour);
  svg.append('g').selectAll('text').data(d3.range(0, 24, 3)).join('text').attr('class', 'tick').attr('x', v => ml + v * cw).attr('y', 10).text(v => String(v).padStart(2, '0'));
  svg.append('g').selectAll('text').data(d3.range(1, 8)).join('text').attr('class', 'tick click').attr('x', w).attr('text-anchor', 'end').attr('y', d => mt + (d - 0.5) * ch).attr('dy', '.32em')
    .attr('tabindex', 0).attr('role', 'button').text(d => label('weekday', d)).on('click', (e, d) => toggle('weekday', d)).on('keydown', onKey((e, d) => toggle('weekday', d)));
  const cell = svg.append('g').style('touch-action', 'none').selectAll('rect').data(cells).join('rect').attr('class', 'cell')
    .attr('x', c => ml + c.hour * cw + 0.75).attr('y', c => mt + (c.day - 1) * ch + 0.75).attr('width', cw - 1.5).attr('height', ch - 1.5).attr('rx', 2)
    .attr('fill', c => (c.s.n ? color(measure.get(c.s)) : '#f4f3f1')).attr('opacity', c => (isDim(c) ? 0.25 : 1));
  tips(cell, c => `יום ${label('weekday', c.day)}, ${hourLabel(c.hour)} עד ${hourLabel((c.hour + 1) % 24)}`, c => c.s);
  const frame = svg.append('rect').attr('class', 'brush').attr('display', 'none');
  let from = null, to = null;
  const at = e => { const [px, py] = d3.pointer(e, svg.node()); return { hour: Math.max(0, Math.min(23, Math.floor((px - ml) / cw))), day: Math.max(1, Math.min(7, 1 + Math.floor((py - mt) / ch))) }; };
  const span = () => ({ h0: Math.min(from.hour, to.hour), h1: Math.max(from.hour, to.hour), d0: Math.min(from.day, to.day), d1: Math.max(from.day, to.day) });
  cell.on('pointerdown', e => {
    from = to = at(e); hideTip(); e.preventDefault();
    const move = ev => { to = at(ev); const s = span(); frame.attr('display', null).attr('x', ml + s.h0 * cw).attr('y', mt + (s.d0 - 1) * ch).attr('width', (s.h1 - s.h0 + 1) * cw).attr('height', (s.d1 - s.d0 + 1) * ch); };
    move(e);
    addEventListener('pointermove', move);
    addEventListener('pointerup', () => {
      removeEventListener('pointermove', move);
      const s = span(), hours = d3.range(s.h0, s.h1 + 1), days = d3.range(s.d0, s.d1 + 1);
      const same = filters.hour?.size === 1 && filters.weekday?.size === 1 && hours.length === 1 && days.length === 1 && filters.hour.has(hours[0]) && filters.weekday.has(days[0]);
      setFilters(same ? { hour: null, weekday: null } : { hour: hours.length === 24 ? null : hours, weekday: days.length === 7 ? null : days });
    }, { once: true });
  });
  return { breaks, colors, measure };
}

// Two aligned panels per category: how many accidents, and how deadly they are.
export function drawBreakdown(el, dim, rateKey, showAll) {
  const by = groupBy(dim), d = DIMENSIONS[dim], rate = MEASURES[rateKey], all = total();
  let rows = [...by].map(([code, s]) => ({ code, s })).filter(r => !(dim === 'town' && r.code === 0));
  if (d.ordinal) { const order = naturalOrder(dim); rows.sort((a, b) => order.indexOf(a.code) - order.indexOf(b.code)); }
  else rows.sort((a, b) => (a.code === d.none) - (b.code === d.none) || b.s.n - a.s.n);
  const full = rows.length, limit = 12;
  if (!showAll) rows = rows.filter((r, k) => k < limit || filters[dim]?.has(r.code));
  // Right to left: names at the right edge, then the count panel, then the share panel.
  const w = el.clientWidth, lab = Math.min(178, w * 0.4), gap = 14, num = 46, rh = 24, top = 20, h = top + rows.length * rh + 4;
  const wa = (w - lab - gap) * 0.55, a0 = w - lab, xa = d3.scaleLinear([0, d3.max(rows, r => r.s.n) || 1], [0, wa - num]);
  const b0 = a0 - wa - gap, xb = d3.scaleLinear([0, Math.max(0.01, d3.max(rows, r => rate.get(r.s) ?? 0) ?? 0, rate.get(all) ?? 0)], [0, b0 - num - 4]);
  const svg = svgIn(el, w, h).attr('role', 'group').attr('aria-label', `פילוח לפי ${d.label}`);
  svg.selectAll('*').remove();
  svg.append('text').attr('class', 'head he').attr('x', a0).attr('y', 11).text('תאונות');
  svg.append('text').attr('class', 'head he').attr('x', b0).attr('y', 11).text(rate.short);
  const line = svg.append('line').attr('class', 'avg');
  const g = svg.append('g').selectAll('g').data(rows).join('g').attr('class', 'mark').attr('transform', (r, k) => `translate(0,${top + k * rh})`)
    .attr('opacity', r => (dimmed(dim, r.code) ? 0.3 : 1)).attr('tabindex', 0).attr('role', 'button').attr('aria-pressed', r => !!filters[dim]?.has(r.code))
    .attr('aria-label', r => `${label(dim, r.code)}: ${r.s.n} תאונות, ${pct(rate.get(r.s))} ${rate.short.slice(2)}`);
  g.append('text').attr('class', r => 'he name' + (filters[dim]?.has(r.code) ? ' on' : '')).attr('x', w).attr('y', rh / 2).attr('dy', '.32em').text(r => label(dim, r.code))
    .each(function () { let t = this.textContent; while (t.length > 4 && this.getComputedTextLength() > lab - 8) this.textContent = (t = t.slice(0, -1)).trimEnd() + '…'; });
  g.each(function (r) {
    let x0 = 0; const s = d3.select(this);
    for (const [k, c] of SEV_KEYS) {
      const width = Math.max(0.5, xa(r.s[k]) - 1);
      if (r.s[k]) s.append('rect').attr('x', a0 - xa(x0) - width).attr('width', width).attr('y', 6).attr('height', rh - 12).attr('fill', c);
      x0 += r.s[k];
    }
    s.append('text').attr('class', 'value').attr('text-anchor', 'end').attr('x', a0 - xa(r.s.n) - 5).attr('y', rh / 2).attr('dy', '.32em').text(fmt(r.s.n));
    const v = rate.get(r.s), none = r.code === d.none, width = v === null ? 0 : Math.max(1, xb(v));
    if (v !== null) s.append('rect').attr('x', b0 - width).attr('width', width).attr('y', 6).attr('height', rh - 12).attr('rx', 2).attr('fill', none ? NO_DATA : '#57504a');
    s.append('text').attr('class', 'value').attr('text-anchor', 'end').attr('x', b0 - (v === null ? 0 : width + 6)).attr('y', rh / 2).attr('dy', '.32em').text(v === null ? 'מעט מדי' : pct(v));
  });
  g.append('rect').attr('class', 'hit').attr('width', w).attr('height', rh);
  g.on('click', (e, r) => toggle(dim, r.code)).on('keydown', onKey((e, r) => toggle(dim, r.code)));
  tips(g, r => label(dim, r.code), r => r.s);
  const avg = rate.get(all);
  if (avg !== null) line.attr('x1', b0 - xb(avg)).attr('x2', b0 - xb(avg)).attr('y1', top).attr('y2', h - 4);
  return { full, shown: rows.length, avg };
}
export { fmt, pct, passes, setFilter };
