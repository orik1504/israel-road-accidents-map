// The three colours of ColorBrewer's sequential YlOrBr scheme, unchanged:
// https://colorbrewer2.org/#type=sequential&scheme=YlOrBr&n=3 (colour-blind safe).
// Three ordered classes, light to dark: below the country, like it, above it.
// The highlighted accidents share the darkest one. The rest are a light grey, so
// the two also differ in lightness. Black text is readable on all three.
export const HIT = '#d95f0e';
export const REST = '#b0b0b0';
export const SCALE = [
  { side: -1, fill: '#fff7bc', text: 'נמוך מהארץ' },
  { side: 0, fill: '#fec44f', text: 'אין הבדל ברור' },
  { side: 1, fill: '#d95f0e', text: 'גבוה מהארץ' },
];
export const colourOf = c => SCALE[c.side + 1];
export const verdict = c => (c.side ? `${c.side > 0 ? 'גבוה' : 'נמוך'} מהארץ` : 'אין הבדל ברור מהארץ');
export const rgb = (hex, a = 255) => [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16)).concat(a);
