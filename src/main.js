import 'maplibre-gl/dist/maplibre-gl.css';
import './style.css';
import { col, N, TOWNS, YEARS, dataset, setDataset } from './data.js';
import { DIMENSIONS, label, naturalOrder } from './dimensions.js';
import { QUESTIONS, FREE, RINGS } from './questions.js';
import { state, role, inScope, country, onChange, update, ask, probe, tally, compare, perYear, repeats, interval, gap, differences, pct, num, hitName, scopeName, MIN } from './state.js';
import { SCALE, HIT, REST, colourOf } from './palette.js';
import { createMap, map, draw as drawMap, goHome, townPlace, newData, sizeKey, focus, setFocus, flyToFocus, areaRows, inFocus, markArea } from './map.js';
import { drawCompare } from './compare.js';
import { lens, pin, ids, km, setKm, within, circle, setPin, createLens, moveTo, toggleLens, refresh, placeName } from './lens.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter(k => k != null)); return e; };
const button = (text, fn, cls = '') => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
const ofWhat = () => QUESTIONS[state.q]?.of ?? 'מהתאונות';
const restName = () => QUESTIONS[state.q]?.rest ?? 'שאר התאונות';

// ---- panel: the question, its legend and the answer for the country ---------
function drawPanel() {
  const q = QUESTIONS[state.q];
  $('tabs').replaceChildren(...Object.entries(QUESTIONS).map(([k, v]) => { const b = button(v.tab, () => openQuestion(k), k === state.q ? 'on' : ''); b.setAttribute('aria-pressed', k === state.q); return b; }));
  $('title').textContent = q?.title ?? `${DIMENSIONS[state.dim].label}: איפה בולט "${hitName()}"?`;
  $('answer').replaceChildren(el('b', '', country.n ? pct(country.hit / country.n) : '–'), ` ${ofWhat()} בארץ היו ${hitName()} (${num(country.hit)} מתוך ${num(country.n)}).`);

  // The legend is also the control: pressing a line adds it to the highlight.
  const counts = new Map();
  for (let i = 0; i < N; i++) if (inScope[i]) counts.set(col[state.dim][i], (counts.get(col[state.dim][i]) ?? 0) + 1);
  const none = DIMENSIONS[state.dim].none, known = naturalOrder(state.dim).filter(c => c !== none && counts.get(c));
  $('codes').replaceChildren(...known.map(c => {
    const on = state.codes.has(c), b = button('', () => {
      const next = new Set(state.codes);
      on ? next.delete(c) : next.add(c);
      if (next.size && next.size < known.length) update({ codes: next });
    }, on ? 'on' : '');
    b.setAttribute('aria-pressed', on);
    b.append(el('i'), el('span', '', label(state.dim, c)), el('small', '', num(counts.get(c))));
    return b;
  }), ...(counts.get(none) ? [el('div', 'none', el('i'), el('span', '', `${label(state.dim, none)} (לא בהשוואה)`), el('small', '', num(counts.get(none))))] : []));

  $('scope').replaceChildren(el('span', '', `${state.ring === 'hour' ? 'שעות' : 'חודשים'} בהשוואה: `), el('b', '', scopeName()), ...(state.units.size ? [button(state.ring === 'hour' ? 'כל היממה' : 'כל השנה', () => update({ units: new Set() }), 'link')] : []),
    button(state.ring === 'hour' ? 'טבעת לפי חודש' : 'טבעת לפי שעה', () => update({ ring: state.ring === 'hour' ? 'month' : 'hour', units: new Set() }), 'link'));

  $('scale').replaceChildren(el('h3', '', 'צבע העיגול: השיעור באזור לעומת הארץ'), el('div', 'steps', ...SCALE.map(s => { const d = el('div', '', el('i'), el('small', '', s.text)); d.firstChild.style.background = s.fill; return d; })), el('small', '', 'נקודה גדולה עם מסגרת כהה: תאונה קטלנית.'));
  $('note').textContent = q?.note ?? '';
  $('note').hidden = !q;
  $('free').value = q ? '' : state.dim;
  $('hintUnit').textContent = state.ring === 'hour' ? 'שעות' : 'חודשים';
  drawDifferences();
}

// Two dots on one scale per line: the highlighted accidents against the rest.
function drawDifferences() {
  const t = country, nr = t.n - t.hit, rows = [];
  $('whyTitle').textContent = `במה הן שונות משאר התאונות?`;
  if (t.hit >= MIN && nr >= MIN && state.dim !== 'severity') rows.push({ name: 'קטלנית', a: t.hitFatal / t.hit, b: t.restFatal / nr, clear: Math.abs(gap(t.hitFatal, t.hit, t.restFatal, nr)) >= 1.96 });
  rows.push(...differences(i => role[i] === 2, i => role[i] === 1, QUESTIONS[state.q]?.skip ?? [state.dim]).slice(0, 4).map(d => ({ ...d, clear: true })));
  const top = Math.max(0.01, ...rows.flatMap(r => [r.a, r.b]));
  const at = v => `${(100 * v) / top}%`;
  $('diff').replaceChildren(
    el('div', 'pair', el('span', 'a', el('i'), hitName()), el('span', 'b', el('i'), restName())),
    ...rows.map(r => {
      const track = el('div', 'track', el('u'), el('i', 'b'), el('i', 'a')), [u, b, a] = track.children;
      Object.assign(u.style, { insetInlineStart: at(Math.min(r.a, r.b)), width: at(Math.abs(r.a - r.b)) });
      a.style.insetInlineStart = at(r.a); b.style.insetInlineStart = at(r.b);
      return el('div', 'dumb', el('div', 'top', el('span', '', r.name), el('span', '', el('b', '', pct(r.a)), ` לעומת ${pct(r.b)}`)), track, r.clear ? null : el('small', '', 'אין הבדל ברור'));
    }));
}

// ---- card: what the lens shows ---------------------------------------------
function bar(name, t, cls) {
  if (!t.n) return null;
  const p = t.hit / t.n;
  return { name, p, t, cls, ci: interval(t.hit, t.n) };
}
function drawCard() {
  $('lensToggle').textContent = lens.on ? 'הסתרת העדשה' : 'הצגת העדשה';
  $('card').hidden = !lens.on; $('hint').hidden = !lens.on;
  if (!lens.on) return;
  const t = tally(ids), v = t.n ? compare(t) : { few: true, side: 0 }, radius = km();
  const kids = [el('div', 'head', el('h2', '', placeName()), el('small', '', `רדיוס ${radius < 1 ? `${Math.round(radius * 1000)} מ׳` : `${radius.toFixed(radius < 10 ? 1 : 0)} ק״מ`}`))];
  if (v.few) kids.push(el('p', '', `יש כאן ${num(t.n)} תאונות להשוואה. צריך לפחות ${MIN}, אז כדאי להגדיל את העדשה או להזיז אותה.`));
  else {
    const verdict = v.side ? (v.ratio >= 1.5 ? `פי ${v.ratio.toFixed(1)} מהשיעור בארץ` : v.side > 0 ? 'גבוה מהשיעור בארץ' : 'נמוך מהשיעור בארץ') : 'אין הבדל ברור מהארץ';
    const tone = colourOf(v), tag = el('span', 'tag', verdict);
    Object.assign(tag.style, { background: tone.fill });
    kids.push(el('p', 'big', el('b', '', pct(v.p)), ` ${ofWhat()} כאן היו ${hitName()}`), tag);
    const rows = [bar('בעדשה', t, 'here'), focus() && bar(focus().name, tally([...focus().ids]), 'area'), pin && bar(pin.name, tally(within(pin.lng, pin.lat, pin.km)), 'pinned'), bar('בארץ', country, 'all')].filter(Boolean), top = Math.max(...rows.map(r => r.ci[1]));
    kids.push(el('div', 'bars', ...rows.map(r => {
      const track = el('div', 'track', el('i', r.cls), el('u'));
      track.children[0].style.width = `${(100 * r.p) / top}%`;
      Object.assign(track.children[1].style, { insetInlineStart: `${(100 * r.ci[0]) / top}%`, width: `${(100 * (r.ci[1] - r.ci[0])) / top}%` });
      return el('div', 'row', el('span', '', r.name), track, el('small', '', `${pct(r.p)} · ${num(r.t.hit)}/${num(r.t.n)}`));
    })), el('small', '', 'הקו הדק: טווח אי-הוודאות (95%).'));
    const near = circle(lens.lng, lens.lat, radius), history = perYear((c, i) => (near(c, i) ? 1 : null));
    if (history) {
      const years = history(1);
      kids.push(el('h3', '', 'אותו מקום בכל שנה'), el('div', 'years', ...years.map(v => {
        const chip = el('b', v.few ? 'few' : '', v.few ? 'מעט' : pct(v.p));
        if (!v.few) chip.style.background = colourOf(v).fill;
        return el('span', String(v.year) === dataset ? 'on' : '', el('small', '', v.year), chip);
      })), el('p', 'repeat', repeats(years)));
    }
    const nr = t.n - t.hit;
    if (state.dim !== 'severity') kids.push(el('p', 'fatal', t.hit >= MIN && nr >= MIN ? `קטלניות: ${t.hitFatal} מתוך ${t.hit} המסומנות (${pct(t.hitFatal / t.hit)}), ${t.restFatal} מתוך ${num(nr)} האחרות (${pct(t.restFatal / nr)}).` : `קטלניות: ${t.hitFatal} מהמסומנות, ${t.restFatal} מהאחרות. מעט מדי להשוואה.`));
  }
  const inside = new Set(ids), also = differences(i => inside.has(i) && inScope[i], i => !inside.has(i) && inScope[i], QUESTIONS[state.q]?.skip ?? [state.dim]).slice(0, 3);
  if (also.length) kids.push(el('h3', '', 'מה עוד בולט כאן?'), el('div', 'also', ...also.map(d => { const b = button('', () => probe(d.dim, [d.code])); b.append(el('span', '', d.name), el('small', '', `${pct(d.a)}, מחוץ לעדשה ${pct(d.b)}`)); return b; })));
  kids.push(el('div', 'acts', pin ? button('ביטול הנעיצה', () => { setPin(null); drawCard(); }, 'btn') : button('נעיצה להשוואה', () => { setPin({ lng: lens.lng, lat: lens.lat, km: km(), name: placeName() }); drawCard(); save(); }, 'btn')));
  $('card').replaceChildren(...kids);
}
// Which year is shown, and the counts that go with it.
function drawYears() {
  $('years').replaceChildren(...[...YEARS.map(y => [String(y), String(y)]), ['all', 'כל השנים']].map(([k, name]) => { const b = button(name, () => showData(k), k === dataset ? 'on' : ''); b.setAttribute('aria-pressed', k === dataset); return b; }));
  $('dataset').checked = dataset === 'x10';
  let lost = 0, centre = 0;
  for (let i = 0; i < N; i++) { if (col.lon[i] === null) lost++; if (col.precision[i] === 2) centre++; }
  $('count').textContent = `${num(N)} תאונות עם נפגעים, ${dataset === 'x10' ? 'נתונים מיוצרים' : dataset === 'all' ? `${YEARS[0]} עד ${YEARS.at(-1)}` : dataset}`;
  $('gaps').textContent = `ל-${num(lost)} תאונות אין מיקום: הן נספרות במספרים הארציים ולא מופיעות על המפה. ${num(centre)} תאונות מסומנות במרכז היישוב שלהן.`;
}
function drawFocus() {
  $('focus').hidden = !focus();
  if (focus()) $('focus').replaceChildren(el('span', '', 'נבחר: '), el('b', '', focus().name), el('span', 'x', '×'));
  $('focus').setAttribute('aria-label', `ביטול הבחירה: ${focus()?.name ?? ''}`);
}
function choose(area) {
  const same = area && focus()?.dim === area.dim && focus()?.code === area.code;
  setFocus(...(area && !same ? [area.dim, area.code] : []));
  drawFocus(); drawMap();
  if (focus()) { moveTo(...focus().pos); flyToFocus(); }
  save();
}
const compareOpen = () => !$('cmp').hidden;
// Inside a chosen sub-district the chart compares its towns.
function drawAll() {
  drawSizes();
  if (!compareOpen()) return;
  const rows = areaRows();
  drawCompare($('cmp'), focus()?.dim === 'subdistrict' ? rows.filter(r => r.dim === 'subdistrict' || inFocus(r)) : rows, focus(), { pick: choose, over: markArea, close: () => toggleCompare() });
}
function toggleCompare(fit = true) {
  $('cmp').hidden = !$('cmp').hidden;
  document.body.classList.toggle('cmp', compareOpen());
  $('cmpToggle').setAttribute('aria-expanded', compareOpen()); $('cmpToggle').classList.toggle('on', compareOpen());
  drawAll(); saveSoon();
  if (fit && !focus() && map.getZoom() < 9) goHome(500); // keep the whole country clear of the chart
}
function drawSizes() {
  const key = sizeKey();
  $('sizes').hidden = !key.length;
  $('sizes').replaceChildren(el('span', '', 'תאונות בעיגול:'), ...key.map(k => { const i = el('i'); i.style.width = i.style.height = `${2 * k.r}px`; return el('span', 'size', i, el('small', '', num(k.n))); }));
}
// ---- wiring -----------------------------------------------------------------
function openQuestion(k) {
  const q = QUESTIONS[k];
  ask(k);
  Object.assign(lens, { on: true, lng: q.lens[0], lat: q.lens[1] });
  if (focus()) { Object.assign(lens, { lng: focus().pos[0], lat: focus().pos[1] }); } // the chosen area stays, so questions can be compared
  else if (q.at) map.jumpTo({ center: [q.at[0], q.at[1]], zoom: q.at[2] }); else goHome();
  setKm(q.km); // the same place and size on every screen
  refresh();
}
const save = () => {
  const c = map.getCenter(), f = (...v) => v.map(x => +x.toFixed(4)).join('_'), p = new URLSearchParams({
    ...(state.q && { q: state.q }), f: state.dim, c: [...state.codes].join('_'), r: state.ring, u: [...state.units].join('_'), at: f(c.lng, c.lat, map.getZoom()),
    ...(lens.on && { lens: f(lens.lng, lens.lat, km()) }), ...(pin && { pin: f(pin.lng, pin.lat, pin.km) }), ...(focus() && { a: `${focus().dim}_${focus().code}` }), ...(compareOpen() && { cmp: 1 }), ...(dataset !== '2024' && { d: dataset }),
  });
  try { history.replaceState(null, '', `#${p}`); } catch { /* some embedded viewers do not allow it */ }
};
let timer;
const saveSoon = () => { clearTimeout(timer); timer = setTimeout(save, 250); };
function load() {
  const p = new URLSearchParams(location.hash.slice(1)), nums = k => (p.get(k) ?? '').split('_').filter(Boolean).map(Number);
  const d = p.get('d') === 'both' ? 'all' : p.get('d'); // 'both' is from links made when there were two years
  if ([...YEARS.map(String), 'all', 'x10'].includes(d)) setDataset(d);
  drawYears();
  const [dim, code] = (p.get('a') ?? '').split('_');
  if (['subdistrict', 'town'].includes(dim)) { setFocus(dim, +code); drawFocus(); }
  if (!DIMENSIONS[p.get('f')] || !nums('c').length) return openQuestion('rain');
  update({ q: QUESTIONS[p.get('q')] ? p.get('q') : null, dim: p.get('f'), codes: new Set(nums('c')), ring: RINGS[p.get('r')] ? p.get('r') : 'hour', units: new Set(nums('u')) });
  if (p.get('cmp')) toggleCompare(false);
  const at = nums('at'), l = nums('lens'), n = nums('pin');
  if (at.length === 3) map.jumpTo({ center: at.slice(0, 2), zoom: at[2] });
  lens.on = l.length === 3;
  if (lens.on) { Object.assign(lens, { lng: l[0], lat: l[1] }); setKm(l[2]); }
  if (n.length === 3) setPin({ lng: n[0], lat: n[1], km: n[2], name: placeName({ lng: n[0], lat: n[1] }) });
  refresh();
}

createMap($('map'), { onArea: choose, onDraw: () => { drawAll(); refresh(); } });
createLens(() => { drawCard(); saveSoon(); });
onChange(() => { drawPanel(); drawMap(); });
map.on('moveend', saveSoon);

$('free').append(new Option('בחירה…', ''), ...FREE.map(d => new Option(DIMENSIONS[d].label, d)));
$('free').onchange = e => { const d = e.target.value; d ? probe(d, [naturalOrder(d)[0]]) : openQuestion('rain'); };
const showData = name => { setDataset(name); drawYears(); newData(); update(); };
$('dataset').onchange = e => showData(e.target.checked ? 'x10' : '2024');
$('towns').append(...Object.values(TOWNS).sort((a, b) => a.localeCompare(b, 'he')).map(t => new Option(t)));
$('town').onchange = e => { const pos = townPlace(e.target.value.trim()); if (!pos) return; e.target.value = ''; moveTo(...pos); map.easeTo({ center: pos, zoom: Math.max(map.getZoom(), 11.7) }); };
$('home').onclick = () => { setFocus(); drawFocus(); drawMap(); goHome(900); };
$('focus').onclick = () => choose(null);
$('cmpToggle').onclick = () => toggleCompare();
$('fold').onclick = () => { const shut = $('panel').classList.toggle('shut'); $('fold').setAttribute('aria-expanded', !shut); };
$('howOpen').onclick = () => $('how').showModal();
$('how').onclick = e => { if (e.target === $('how')) $('how').close(); };
$('lensToggle').onclick = () => {
  if (!lens.on && !map.getBounds().contains([lens.lng, lens.lat])) { const c = map.getCenter(); Object.assign(lens, { lng: c.lng, lat: c.lat }); }
  toggleLens(!lens.on);
};
$('share').onclick = async e => { save(); try { await navigator.clipboard.writeText(location.href); e.target.textContent = 'הקישור הועתק'; } catch { e.target.textContent = 'לא הועתק. אפשר להעתיק משורת הכתובת'; } setTimeout(() => { $('share').textContent = 'העתקת קישור'; }, 2500); };
load();
