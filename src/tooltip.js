// One shared tooltip for the map and the charts.
const tip = document.getElementById('tip');
const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text, className: cls ?? '' });
const share = (v, n) => (n ? ` (${((100 * v) / n).toFixed(1)}%)` : '');

export const statRows = s => [
  [s.n.toLocaleString('en'), 'תאונות'], [s.fatal + share(s.fatal, s.n), 'קטלניות'], [s.serious + share(s.serious, s.n), 'קשות'], [s.slight + share(s.slight, s.n), 'קלות'],
];
// Each row is [value, label]. It reads "label: value"; without a value it is a plain remark.
export function showTip(e, title, rows) {
  tip.replaceChildren(el('div', title, 'tip-title'), ...rows.map(([v, k]) => { const r = el('div', '', 'tip-row'); r.append(el('span', v === '' ? k : `${k}:`), el('b', v)); return r; }));
  tip.hidden = false;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.max(6, e.clientX + 14 + w > innerWidth ? e.clientX - w - 14 : e.clientX + 14) + 'px';
  tip.style.top = Math.max(6, Math.min(innerHeight - h - 6, e.clientY + 14)) + 'px';
}
export const hideTip = () => { tip.hidden = true; };
