import 'maplibre-gl/dist/maplibre-gl.css';
import './style.css';
import * as store from './store.js';
import * as M from './map.js';
import { drawMonths, drawWeek, drawBreakdown, fmt, pct } from './charts.js';
import { DIMENSIONS, FILTER_GROUPS, BREAKDOWNS, naturalOrder, label, hourLabel } from './dimensions.js';
import { SEVERITY } from './palette.js';
import { showTip, hideTip, statRows } from './tooltip.js';

const $ = id => document.getElementById(id);
const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const { view } = M;
const ui = { breakdown: 'lighting', showAll: false, tab: 'charts', question: '' };
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

// Starting points: the analyst's three questions, then two follow-ups. Each one
// only sets filters and views that can also be set by hand.
const QUESTIONS = {
  where: { text: 'איפה מתרכזות התאונות הקשות?', view: { type: 'hex', measure: 'count' }, breakdown: 'town', filters: { severity: [1, 2] } },
  when: { text: 'מתי קורות התאונות?', view: { type: 'areas', measure: 'count' }, breakdown: 'daynight' },
  how: { text: 'באילו נסיבות התאונות קטלניות יותר?', view: { type: 'areas', measure: 'fatal' }, breakdown: 'lighting' },
  walk: { text: 'איפה ומתי נפגעים הולכי רגל?', view: { type: 'towns', measure: 'count' }, breakdown: 'crossPlace', filters: { type: [1] } },
  speed: { text: 'האם מהירות מותרת גבוהה הולכת עם יותר קטלניות?', view: { type: 'areas', measure: 'fatal' }, breakdown: 'speed' },
};

// ---- controls ---------------------------------------------------------------
function segmented(id, key, options, after = refresh) {
  $(id).replaceChildren(...options.map(([value, text, icon]) => {
    const b = h('button', { type: 'button', onclick: () => { view[key] = value; if (key === 'type') $('detail').hidden = true; after(value); } });
    if (icon) b.innerHTML = icon;
    b.append(text); b.dataset.v = value;
    return b;
  }));
}
const dots = (...p) => `<svg viewBox="0 0 54 30">${p.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</svg>`;
const hexes = [[18, 9, 1], [31, 9, .5], [11.5, 20, .4], [24.5, 20, 1], [37.5, 20, .7]].map(([x, y, o]) => `<path opacity="${o}" d="M${x} ${y - 7}l6 3.5v7l-6 3.5l-6-3.5v-7z"/>`).join('');
const bubbles = '<svg viewBox="0 0 54 30"><circle cx="17" cy="16" r="11"/><circle cx="39" cy="14" r="8" opacity=".7"/><text x="17" y="20" text-anchor="middle" style="font-size:11px;font-weight:700;fill:#fff">12</text><text x="39" y="18" text-anchor="middle" style="font-size:10px;font-weight:700;fill:#fff">7</text></svg>';
segmented('type', 'type', [
  ['areas', 'אזורים ומספרים', bubbles],
  ['points', 'נקודות', dots([10, 20, 2], [16, 12, 2], [22, 18, 2], [27, 9, 2], [31, 21, 2], [38, 13, 2], [44, 19, 2])],
  ['hex', 'משושים', `<svg viewBox="0 0 54 30">${hexes}</svg>`],
  ['heat', 'מפת חום', '<svg viewBox="0 0 54 30"><ellipse cx="27" cy="15" rx="22" ry="13" opacity=".25"/><ellipse cx="24" cy="15" rx="13" ry="9" opacity=".45"/><ellipse cx="22" cy="14" rx="6" ry="4.5"/></svg>'],
  ['towns', 'יישובים', dots([16, 12, 8], [32, 20, 5], [42, 9, 3.5], [6, 24, 2.5])],
]);
segmented('colorBy', 'colorBy', [['severity', 'חומרה'], ['daynight', 'יום/לילה'], ['setting', 'סוג דרך']]);
segmented('level', 'level', [['auto', 'לפי הזום'], ...Object.entries(M.LEVELS).map(([k, v]) => [k, v[0]])]);
segmented('classing', 'classing', [['quantile', 'קבוצות שוות'], ['equal', 'מרווחים שווים']]);
segmented('basemap', 'basemap', [['light', 'בהירה'], ['streets', 'רחובות'], ['none', 'ללא']], v => { M.setBasemap(v); refresh(); });
segmented('measure', 'measure', Object.entries(store.MEASURES).map(([k, m]) => [k, m.label]));

const RANGES = { hexKm: v => `${v} ק״מ`, radius: v => `${v}`, opacity: v => `${Math.round(v * 100)}%` };
for (const id of Object.keys(RANGES)) $(id).oninput = e => { view[id] = +e.target.value; M.draw(); syncControls(); saveSoon(); };

// Filter panel: one collapsible checklist per column, with live counts. Long
// lists get a search box.
const lists = {}, ALL_FILTERS = Object.values(FILTER_GROUPS).flat();
for (const [title, dims] of Object.entries(FILTER_GROUPS)) {
  $('filters').append(h('h3', { textContent: title }));
  for (const dim of dims) {
    const note = h('em'), opts = h('div', { className: 'opts' }), name = DIMENSIONS[dim].label;
    const box = h('details', { ontoggle: () => box.open && fillList(dim) }, h('summary', {}, name, note));
    lists[dim] = { box, note, opts, query: '' };
    if (Object.keys(DIMENSIONS[dim].values).length > 24) {
      box.append(h('input', { type: 'search', placeholder: `חיפוש ${name}`, ariaLabel: `חיפוש ${name}`, oninput: e => { lists[dim].query = e.target.value.trim(); fillList(dim); } }));
    }
    box.append(opts);
    $('filters').append(box);
  }
}
function fillList(dim) {
  const { opts, query } = lists[dim], by = store.groupBy(dim), chosen = store.filters[dim], d = DIMENSIONS[dim];
  let codes = naturalOrder(dim).filter(c => by.has(c) || chosen?.has(c));
  if (!d.ordinal) codes.sort((a, b) => (a === d.none) - (b === d.none) || (by.get(b)?.n ?? 0) - (by.get(a)?.n ?? 0));
  if (query) codes = codes.filter(c => label(dim, c).includes(query));
  const focus = opts.contains(document.activeElement) && document.activeElement.dataset.code, top = opts.scrollTop;
  opts.replaceChildren(...codes.map(c => {
    const box = h('input', { type: 'checkbox', checked: !!chosen?.has(c), onchange: () => store.toggle(dim, c) });
    box.dataset.code = c;
    return h('label', {}, box, h('span', { textContent: label(dim, c) }), h('small', { textContent: fmt(by.get(c)?.n ?? 0) }));
  }));
  opts.scrollTop = top;
  if (focus) opts.querySelector(`[data-code="${focus}"]`)?.focus();
}

$('breakdown').append(...BREAKDOWNS.map(d => h('option', { value: d, textContent: DIMENSIONS[d].label })));
$('breakdown').onchange = e => { ui.breakdown = e.target.value; ui.showAll = false; refresh(); };
$('more').onclick = () => { ui.showAll = !ui.showAll; refresh(); };
$('question').append(h('option', { value: '', textContent: 'בחירת שאלה…' }), ...Object.entries(QUESTIONS).map(([k, q]) => h('option', { value: k, textContent: q.text })));
$('question').onchange = e => {
  const q = QUESTIONS[e.target.value];
  if (!q) return;
  Object.assign(view, { hexKm: 3, level: 'auto' }, q.view); ui.breakdown = q.breakdown; ui.showAll = false; ui.question = e.target.value;
  $('detail').hidden = true; M.goHome();
  store.setFilters(q.filters ?? {}, true);
};
// Town picker for an analyst of one local authority: filters and zooms to it.
const townCodes = new Map(naturalOrder('town').filter(c => c && store.col.town.includes(c)).map(c => [label('town', c), c]));
$('towns').append(...[...townCodes.keys()].sort((a, b) => a.localeCompare(b, 'he')).map(value => h('option', { value })));
$('townPick').onchange = e => {
  const code = townCodes.get(e.target.value.trim());
  if (code) { M.zoomToTown(code); store.setFilter('town', [code]); } else if (!e.target.value.trim()) { M.goHome(); store.setFilter('town', null); }
};
$('dataset').onchange = e => { hideTip(); $('detail').hidden = true; switchData(e.target.value); };
function switchData(name) { store.setDataset(name); M.locateTowns(); refresh(); }
$('clear').onclick = () => store.setFilters({}, true);
$('home').onclick = () => M.goHome();
$('inview').onclick = () => (store.area?.label === 'התצוגה במפה' ? store.setArea(null) : store.setArea(M.viewArea()));
let stopBox = null;
$('box').onclick = () => {
  if (stopBox) { stopBox(); stopBox = null; $('box').classList.remove('on'); return; }
  $('box').classList.add('on');
  stopBox = M.drawBox(() => { stopBox = null; $('box').classList.remove('on'); });
};
for (const [id, tab] of [['tabCharts', 'charts'], ['tabTable', 'table']]) $(id).onclick = () => { ui.tab = tab; refresh(); };

// ---- text around the views --------------------------------------------------
const describe = (dim, set) => {
  const codes = naturalOrder(dim).filter(c => set.has(c));
  if (dim === 'hour' && codes.length > 1 && codes.at(-1) - codes[0] === codes.length - 1) return `${hourLabel(codes[0])} עד ${hourLabel((codes.at(-1) + 1) % 24)}`;
  return codes.length > 3 ? `${codes.length} ערכים` : codes.map(c => label(dim, c)).join(', ');
};
function drawActive() {
  const chips = Object.entries(store.filters).map(([dim, set]) => {
    const text = `${DIMENSIONS[dim].label}: ${describe(dim, set)}`;
    return h('button', { textContent: `${text}  ×`, ariaLabel: `הסרת הסינון ${text}`, onclick: () => store.setFilter(dim, null) });
  });
  if (store.area) chips.push(h('button', { textContent: `אזור: ${store.area.label}  ×`, onclick: () => store.setArea(null) }));
  $('active').replaceChildren(...(chips.length ? chips : ['אין סינון. אפשר לסנן בלוח שמימין, או בלחיצה ובגרירה על התרשימים ועל המפה.']));
}
function drawSeverity() {
  const by = store.groupBy('severity'), chosen = store.filters.severity;
  $('severity').replaceChildren(...[1, 2, 3].map(c => {
    const b = h('button', { className: chosen && !chosen.has(c) ? 'off' : '', onclick: () => store.toggle('severity', c) }, h('i'), h('b', { textContent: label('severity', c) }), h('small', { textContent: fmt(by.get(c)?.n ?? 0) }));
    b.firstChild.style.background = SEVERITY[c];
    b.setAttribute('aria-pressed', !!chosen?.has(c));
    return b;
  }));
}
const TITLES = { points: 'כל התאונות', heat: 'צפיפות התאונות' };
function drawHead() {
  const s = store.total(), m = store.MEASURES[view.measure];
  $('mapTitle').textContent = TITLES[view.type] ?? (view.type === 'areas' && M.levelNow() === 'near' ? 'תאונות מקרוב' : `${m.label} לפי ${{ hex: 'משושה', towns: 'יישוב', district: 'מחוז', subdistrict: 'נפה', region: 'אזור' }[view.type === 'areas' ? M.levelNow() : view.type]}`);
  const test = store.dataset === 'x10' ? 'נתוני בדיקה מיוצרים. ' : '';
  const compare = s.n && s.n < store.N ? ` לעומת ${pct(store.OVERALL.fatal / store.OVERALL.n)} בכל הנתונים` : '';
  $('mapSub').textContent = `${test}${fmt(s.n)} מתוך ${fmt(store.N)} תאונות${s.n ? `, ${pct(s.fatal / s.n)} קטלניות${compare}` : ''}.`;
}
function classLegend({ breaks, colors, share }) {
  const f = share ? pct : v => fmt(Math.round(v));
  const row = h('div', { className: 'classes' });
  colors.forEach((c, i) => {
    const sw = h('i'); sw.style.background = c;
    const t = h('small', { textContent: f(breaks[i]) });
    if (i === colors.length - 1) t.replaceChildren(h('span', { textContent: f(breaks[i]) }), h('span', { textContent: f(breaks[i + 1]) }));
    row.append(h('div', {}, sw, t));
  });
  return row;
}
const HINTS = { points: 'לחיצה על נקודה מציגה את פרטי התאונה.', hex: 'לחיצה על משושה מסננת את התרשימים אליו.', towns: 'לחיצה על יישוב מסננת לפיו. תאונות מחוץ ליישובים לא מוצגות.', heat: 'התקרבות מציגה פירוט מקומי. הצבעים מותאמים למה שמוצג במסך.', areas: 'לחיצה מתקרבת לאזור ומפצלת אותו. Shift ולחיצה מסננת לפיו.', near: 'לחיצה על מספר מתקרבת, לחיצה על נקודה מציגה את פרטי התאונה.' };
function drawLegend(shown) {
  const L = M.legend, out = [h('strong', { textContent: L.title })];
  if (L.note) out.push(` ${L.note}`);
  if (L.kind === 'items') out.push(h('div', { className: 'keys' }, ...L.items.map(([t, c]) => { const i = h('i'); i.style.background = c; return h('span', {}, i, t); })));
  else if (L.kind === 'classes') { if (L.breaks.length) out.push(classLegend(L)); if (L.share) out.push(h('div', { textContent: `אפור: פחות מ-${store.MIN_N} תאונות, מעט מדי לחישוב שיעור.` })); }
  else if (L.kind === 'gradient') { const g = h('div', { className: 'grad' }); g.style.background = `linear-gradient(270deg, ${L.colors.join(',')})`; out.push(g); }
  let missing = 0;
  for (let i = 0; i < store.N; i++) if (store.col.lon[i] === null && store.passes(i)) missing++;
  out.push(h('div', { textContent: (shown ? HINTS[view.type === 'areas' && M.levelNow() === 'near' ? 'near' : view.type] : 'אין תאונות שמתאימות לסינון.') + (missing ? ` ל-${missing} מהתאונות שנבחרו אין מיקום.` : '') }));
  $('legend').replaceChildren(...out);
}

// ---- details of one accident -------------------------------------------------
const FIELDS = ['severity', 'type', 'month', 'weekday', 'road', 'speed', 'carriageway', 'width', 'lighting', 'weather', 'surface', 'condition', 'signs', 'crossPlace', 'crossing', 'object', 'district', 'region', 'police', 'precision'];
function showDetail(ids, k = 0) {
  const i = ids[k], c = store.col, dl = h('dl');
  const row = (a, b) => dl.append(h('dt', { textContent: a }), h('dd', { textContent: b }));
  for (const f of FIELDS) {
    if (['crossPlace', 'crossing'].includes(f) && c.type[i] !== 1) continue; // pedestrians only
    if (f === 'object' && c.type[i] !== 8) continue; // fixed objects only
    row(DIMENSIONS[f].label, label(f, c[f][i]));
    if (f === 'weekday') row('שעה', `${String(c.hour[i]).padStart(2, '0')}:${String(c.quarter[i] * 15).padStart(2, '0')}`);
  }
  const kids = [h('header', {}, h('h3', { textContent: M.placeName(i) }), h('button', { className: 'link', textContent: 'סגירה', onclick: () => { $('detail').hidden = true; } })), dl];
  if (ids.length > 1) kids.push(h('nav', {}, h('button', { className: 'link', textContent: 'הקודמת', onclick: () => showDetail(ids, (k + ids.length - 1) % ids.length) }), `${k + 1} מתוך ${ids.length} בנקודה זו`, h('button', { className: 'link', textContent: 'הבאה', onclick: () => showDetail(ids, (k + 1) % ids.length) })));
  $('detail').replaceChildren(...kids); $('detail').hidden = false;
}

function onHover({ object: o, x, y, layer }) {
  if (o === undefined || o === null) return hideTip();
  const r = $('map').getBoundingClientRect(), e = { clientX: r.left + x, clientY: r.top + y };
  if (layer.id === 'points') {
    const c = store.col;
    showTip(e, M.placeName(o), [[`תאונה ${label('severity', c.severity[o])}`, ''], [label('type', c.type[o]), ''], [`יום ${label('weekday', c.weekday[o])}, ${hourLabel(c.hour[o])}`, label('month', c.month[o])]]);
  } else showTip(e, { towns: () => label('town', o.town), areas: () => label(o.dim, o.code), near: () => 'תאונות סמוכות', hex: () => 'משושה' }[layer.id](), statRows(o.stats));
}

// ---- table --------------------------------------------------------------------
function drawTable() {
  const c = store.col, ids = [];
  for (let i = 0; i < store.N; i++) if (store.passes(i)) ids.push(i);
  const cols = ['severity', 'type', 'month', 'weekday', 'hour', 'speed'], shown = ids.slice(0, 200);
  const body = h('tbody', {}, ...shown.map(i => {
    const tr = h('tr', { tabIndex: 0, onclick: () => { showDetail([i]); if (c.lon[i] !== null) M.flyTo(i); }, onkeydown: e => e.key === 'Enter' && tr.click() }, h('td', { textContent: M.placeName(i) }), ...cols.map(k => h('td', { textContent: label(k, c[k][i]) })));
    return tr;
  }));
  $('table').replaceChildren(
    h('div', { className: 'cardrow' }, h('h2', { textContent: 'התאונות שנבחרו' }), h('button', { className: 'btn', textContent: 'הורדת CSV', onclick: () => download(ids) })),
    h('p', { textContent: `מוצגות ${fmt(shown.length)} מתוך ${fmt(ids.length)}. לחיצה על שורה מציגה אותה במפה.` }),
    h('div', { className: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ...['מקום', ...cols.map(k => DIMENSIONS[k].label)].map(t => h('th', { textContent: t })))), body)));
}
function download(ids) {
  const c = store.col, dims = Object.keys(DIMENSIONS), q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [['id', ...dims, 'lon', 'lat'].join(','), ...ids.map(i => [c.id[i], ...dims.map(d => q(label(d, c[d][i]))), c.lon[i] ?? '', c.lat[i] ?? ''].join(','))];
  const url = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv' }));
  h('a', { href: url, download: 'teunot-nivharot.csv' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---- the address bar holds the whole state, so any view can be reproduced -----
const VIEW_KEYS = ['type', 'level', 'colorBy', 'measure', 'classing', 'hexKm', 'radius', 'opacity', 'basemap'];
function saveState() {
  const p = new URLSearchParams();
  for (const k of VIEW_KEYS) p.set(k, view[k]);
  p.set('by', ui.breakdown); p.set('tab', ui.tab);
  if (ui.showAll) p.set('all', 1);
  if (store.dataset !== 'real') p.set('data', store.dataset);
  for (const [d, set] of Object.entries(store.filters)) p.set(`f.${d}`, [...set].join('.'));
  if (store.area) { p.set('area', store.area.ring.map(q => q.map(v => v.toFixed(5)).join(' ')).join('_')); p.set('areaName', store.area.label); }
  p.set('at', M.camera().map(v => v.toFixed(4)).join('_'));
  try { history.replaceState(null, '', `#${p}`); } catch { /* some embedded viewers do not allow it */ }
}
let saveTimer;
const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(saveState, 250); };
function loadState() {
  const p = new URLSearchParams(location.hash.slice(1)), f = {};
  if (!p.size) return null;
  const allowed = { type: ['areas', 'points', 'hex', 'heat', 'towns'], level: ['auto', ...Object.keys(M.LEVELS)], colorBy: ['severity', 'daynight', 'setting'], measure: Object.keys(store.MEASURES), classing: ['quantile', 'equal'], basemap: ['light', 'streets', 'none'] };
  for (const k of VIEW_KEYS) {
    const v = p.get(k);
    if (allowed[k]) { if (allowed[k].includes(v)) view[k] = v; }
    else if (v !== null && Number.isFinite(+v)) view[k] = Math.max(+$(k).min, Math.min(+$(k).max, +v));
  }
  if (BREAKDOWNS.includes(p.get('by'))) ui.breakdown = p.get('by');
  ui.tab = p.get('tab') === 'table' ? 'table' : 'charts'; ui.showAll = p.has('all');
  for (const [k, v] of p) if (k.startsWith('f.') && DIMENSIONS[k.slice(2)]) f[k.slice(2)] = v.split('.').map(Number);
  if (p.get('data') === 'x10') store.setDataset('x10'), M.locateTowns();
  store.setFilters(f, true);
  const ring = p.get('area')?.split('_').map(q => q.split(' ').map(Number));
  if (ring?.length > 3 && ring.flat().every(Number.isFinite)) store.setArea(store.makeArea(p.get('areaName') ?? 'Area', ring, p.get('areaName') !== 'התצוגה במפה'));
  const at = p.get('at')?.split('_').map(Number);
  return at?.length === 3 && at.every(Number.isFinite) ? at : null;
}
$('share').onclick = async () => {
  saveState();
  let ok = true;
  try { await navigator.clipboard.writeText(location.href); } catch { ok = false; }
  $('share').textContent = ok ? 'הקישור הועתק' : 'אפשר להעתיק משורת הכתובת';
  setTimeout(() => { $('share').textContent = 'העתקת קישור'; }, 2000);
};

// ---- drawing ------------------------------------------------------------------
function syncControls() {
  for (const key of ['type', 'level', 'colorBy', 'classing', 'basemap', 'measure']) for (const b of $(key).children) { b.classList.toggle('on', b.dataset.v === view[key]); b.setAttribute('aria-pressed', b.dataset.v === view[key]); }
  for (const [id, f] of Object.entries(RANGES)) { $(id).value = view[id]; $(id).parentElement.querySelector('output').textContent = f(view[id]); }
  $('colorByBox').hidden = !['points', 'areas'].includes(view.type);
  $('levelBox').hidden = view.type !== 'areas';
  $('classBox').hidden = ['points', 'heat'].includes(view.type) && !store.MEASURES[view.measure].share;
  $('hexBox').hidden = view.type !== 'hex';
  $('radiusBox').hidden = !['points', 'heat'].includes(view.type);
  $('classHint').textContent = view.classing === 'quantile' ? 'בכל צבע יש בערך אותו מספר פריטים.' : 'כל צבע מכסה טווח ערכים שווה.';
  $('breakdown').value = ui.breakdown; $('question').value = ui.question;
  if (document.activeElement !== $('townPick')) $('townPick').value = store.filters.town?.size === 1 ? label('town', [...store.filters.town][0]) : ''; $('dataset').value = store.dataset;
  $('inview').classList.toggle('on', store.area?.label === 'התצוגה במפה');
  $('clear').hidden = !Object.keys(store.filters).length && !store.area;
  $('charts').hidden = ui.tab !== 'charts'; $('table').hidden = ui.tab !== 'table';
  $('tabCharts').setAttribute('aria-selected', ui.tab === 'charts'); $('tabTable').setAttribute('aria-selected', ui.tab === 'table');
}
function drawCharts() {
  if (ui.tab === 'table') return drawTable();
  const m = store.MEASURES[view.measure], rate = m.share ? view.measure : 'fatal';
  const week = drawWeek($('week'), view.measure, view.classing);
  $('weekSub').textContent = `${m.label} לפי יום ושעה. גרירה בוחרת טווח זמן.`;
  $('weekLegend').replaceChildren(...(week.breaks.length ? [classLegend({ ...week, share: m.share })] : []), m.share ? `אפור: פחות מ-${store.MIN_N} תאונות.` : '');
  const b = drawBreakdown($('bars'), ui.breakdown, rate, ui.showAll);
  $('breakSub').textContent = `לחיצה על שורה מסננת.${b.avg !== null ? ` הקו האדום: ${pct(b.avg)}, כלל התאונות שנבחרו.` : ''}`;
  $('more').hidden = b.full <= 12; $('more').textContent = ui.showAll ? 'הצגת פחות' : `הצגת כל ה-${b.full}`;
  drawMonths($('months'));
}
function refresh() {
  hideTip();
  syncControls(); drawActive(); drawSeverity();
  for (const dim of ALL_FILTERS) {
    const set = store.filters[dim];
    lists[dim].note.textContent = set ? `${set.size}` : '';
    if (lists[dim].box.open) fillList(dim);
  }
  M.draw(); drawCharts(); saveSoon();
}

const start = loadState();
store.onChange(() => { if (store.area?.label !== 'התצוגה במפה') $('detail').hidden = true; refresh(); });
const map = M.createMap($('map'), {
  onHover, onDraw: shown => { drawLegend(shown); drawHead(); }, onList: ids => { hideTip(); showDetail(ids); },
  onPick: (i, ids) => { hideTip(); showDetail(M.sameSpot(i, ids)); },
  onMove: () => { if (store.area?.label === 'התצוגה במפה') store.setArea(M.viewArea()); else saveSoon(); },
});
if (start) M.setCamera(start);
refresh();
let resizeTimer;
new ResizeObserver(() => { clearTimeout(resizeTimer); resizeTimer = setTimeout(drawCharts, 80); }).observe($('charts'));
window.explorer = { store, map, view }; // handy for checking numbers in the console
