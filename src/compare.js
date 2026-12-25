// Every area on one scale: its share, the 95% interval and the country's share.
// It shows the same areas and colours as the map, sorted, and the two are linked.
import { select, scaleLinear, max } from 'd3';
import { country, compare, interval, otherYear, pct, num, hitName } from './state.js';
import { colourOf, verdict } from './palette.js';
import { showTip, hideTip } from './tooltip.js';

const STEP = 62, H = 118, TOP = 12, BASE = H - 6;

export function drawCompare(node, areas, focus, { pick, over, close }) {
  const kept = node.querySelector('.scroll')?.scrollLeft ?? 0;
  const rows = areas.map(a => ({ ...a, p: a.t.hit / a.t.n, ci: interval(a.t.hit, a.t.n), look: colourOf(compare(a.t)), then: otherYear((c, i) => c[a.dim][i] === a.code) })).sort((a, b) => b.p - a.p);
  const all = country.n ? country.hit / country.n : 0, y = scaleLinear([0, max(rows, r => r.ci[1]) || 1], [BASE, TOP]).nice(4);
  const root = select(node).html('');
  const head = root.append('div').attr('class', 'head');
  head.append('h2').text(`${hitName()}: ${rows[0]?.dim !== 'town' ? 'כל הנפות' : focus?.dim === 'subdistrict' ? `היישובים באזור ${focus.name}` : 'כל היישובים'}, מהגבוה לנמוך`);
  head.append('small').text('העיגול: השיעור. הקו: טווח אי-הוודאות (95%). המקווקו: כל הארץ.' + (rows[0]?.then ? ` השורה התחתונה: ${rows[0].then.year}.` : ''));
  head.append('button').attr('class', 'link').text('סגירה').on('click', close);
  const plot = root.append('div').attr('class', 'plot');

  if (rows[0]?.then) plot.append('small').attr('class', 'yr').text(rows[0].then.year);
  const axis = plot.append('svg').attr('width', 40).attr('height', H);
  axis.selectAll('text').data(y.ticks(3)).join('text').attr('x', 36).attr('y', d => y(d) + 4).text(d => `${Math.round(100 * d)}%`);

  const list = plot.append('div').attr('class', 'scroll').append('div').attr('class', 'cols').style('width', `${rows.length * STEP}px`);
  const lines = list.append('svg').attr('class', 'grid').attr('width', rows.length * STEP).attr('height', H);
  lines.selectAll('.tick').data(y.ticks(3)).join('line').attr('class', 'tick').attr('x2', '100%').attr('y1', y).attr('y2', y);
  lines.append('line').attr('class', 'all').attr('x2', '100%').attr('y1', y(all)).attr('y2', y(all));

  const cols = list.selectAll('button').data(rows).join('button').attr('type', 'button').attr('class', r => (focus?.dim === r.dim && focus.code === r.code ? 'on' : null))
    .attr('aria-label', r => `${r.name}: ${pct(r.p)}, ${num(r.t.hit)} מתוך ${num(r.t.n)}`)
    .on('click', (e, r) => { hideTip(); pick(r); })
    .on('pointermove', (e, r) => { over(r.code); showTip(e, r.name, [[`${num(r.t.hit)} מתוך ${num(r.t.n)}`, hitName()], [`${pct(r.ci[0])} עד ${pct(r.ci[1])}`, 'טווח אי-הוודאות'], [pct(all), 'בכל הארץ'], ...(r.then ? [[r.then.few ? 'מעט מדי תאונות' : `${pct(r.then.p)}, ${verdict(r.then)}`, `ב-${r.then.year}`]] : [])]); })
    .on('pointerleave', () => { over(null); hideTip(); });
  const s = cols.append('svg').attr('width', STEP).attr('height', H);
  s.append('line').attr('class', 'ci').attr('x1', STEP / 2).attr('x2', STEP / 2).attr('y1', r => y(r.ci[0])).attr('y2', r => y(r.ci[1]));
  s.append('circle').attr('cx', STEP / 2).attr('cy', r => y(r.p)).attr('r', 7).attr('fill', r => r.look.fill);
  cols.append('b').text(r => pct(r.p));
  cols.append('span').text(r => r.name);
  cols.filter(r => r.then).append('em').text(r => (r.then.few ? 'מעט מדי' : pct(r.then.p))).style('background', r => (r.then.few ? null : colourOf(r.then).fill));
  node.querySelector('.scroll').scrollLeft = kept;
}
