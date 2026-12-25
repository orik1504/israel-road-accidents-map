// Diverging, because the country's share is a meaningful middle: red above
// it, blue below. These are the five colours of ColorBrewer RdBu, unchanged,
// which ColorBrewer marks as colour-blind safe. The highlighted accidents share
// the red. The rest are a light grey, so the two also differ in lightness.
export const HIT = '#ca0020';
export const REST = '#a3a3a3';
export const SCALE = [
  { max: 1 / 1.5, side: -1, fill: '#0571b0', ink: '#fff', text: 'פחות מ-⅔' },
  { max: 1, side: -1, fill: '#92c5de', ink: '#2b2826', text: 'נמוך' },
  { side: 0, fill: '#f7f7f7', ink: '#2b2826', text: 'אין הבדל ברור' },
  { max: 1.5, side: 1, fill: '#f4a582', ink: '#2b2826', text: 'גבוה' },
  { max: Infinity, side: 1, fill: '#ca0020', ink: '#fff', text: 'פי 1.5 ומעלה' },
];
export const colourOf = c => (c.side === 0 ? SCALE[2] : SCALE.find(s => s.side === c.side && c.ratio < s.max) ?? SCALE[4]);
export const rgb = (hex, a = 255) => [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16)).concat(a);
