// Diverging, because the country's share is a meaningful middle: orange above
// it, purple below. ColorBrewer PuOr, which stays readable with red-green
// colour blindness. The highlighted accidents share the orange.
export const HIT = '#d45500';
export const REST = '#77716c';
export const SCALE = [
  { max: 1 / 1.5, side: -1, fill: '#5e3c99', ink: '#fff', text: 'פחות מ-⅔' },
  { max: 1, side: -1, fill: '#b2abd2', ink: '#2b2826', text: 'נמוך' },
  { side: 0, fill: '#ffffff', ink: '#2b2826', text: 'אין הבדל ברור' },
  { max: 1.5, side: 1, fill: '#fdb863', ink: '#2b2826', text: 'גבוה' },
  { max: Infinity, side: 1, fill: '#c24e00', ink: '#fff', text: 'פי 1.5 ומעלה' },
];
export const colourOf = c => (c.side === 0 ? SCALE[2] : SCALE.find(s => s.side === c.side && c.ratio < s.max) ?? SCALE[4]);
export const rgb = (hex, a = 255) => [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16)).concat(a);
