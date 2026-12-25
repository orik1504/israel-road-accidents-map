// The four questions. Each one highlights some values of one attribute and
// compares them with the rest of the accidents, never hiding the rest.
import { DIMENSIONS } from './dimensions.js';

Object.assign(DIMENSIONS, {
  wet: { label: 'גשם וכביש רטוב', none: 9, values: { 1: 'ירד גשם', 2: 'כביש רטוב, לא דווח גשם', 3: 'לא דווח גשם או כביש רטוב', 9: 'לא ידוע' } },
  dark: { label: 'תאורה בלילה', none: 9, values: { 1: 'חושך, בלי תאורה תקינה', 2: 'לילה, תאורה פעלה', 9: 'יום, דמדומים או לא ידוע' } },
  ped: { label: 'הולכי רגל', values: { 1: 'במעבר חצייה עם רמזור', 2: 'במעבר חצייה בלי רמזור', 3: 'בחצייה שלא במעבר חצייה', 4: 'הולך רגל, מקום אחר או לא ידוע', 5: 'תאונה בלי פגיעה בהולך רגל' } },
  headon: { label: 'חזית אל חזית', values: { 1: 'בדרך דו-סטרית עם קו הפרדה רצוף', 2: 'בדרך דו-סטרית בלי קו רצוף', 3: 'חזית אל חזית, מבנה דרך אחר', 4: 'סוג אחר של תאונה' } },
});

// `skip` lists attributes that say nearly the same thing as the question itself.
export const QUESTIONS = {
  rain: {
    tab: 'גשם', title: 'איפה גשם וכביש רטוב בולטים בתאונות?', dim: 'wet', codes: [1, 2], ring: 'month', units: [11, 12, 1, 2, 3],
    hit: 'בגשם או בכביש רטוב', rest: 'שאר התאונות', skip: ['weather', 'surface', 'lighting'], lens: [35.27, 32.63], km: 15, at: null,
    note: 'ההשוואה היא רק לחודשים נובמבר עד מרץ, כדי שהקיץ היבש לא יטה אותה. בצפון גם יורד יותר גשם, ואין בנתונים שעות גשם. לכן צבע כהה לא אומר שהגשם שם מסוכן יותר.',
  },
  dark: {
    tab: 'חושך', title: 'איפה תאונות לילה קורות בלי תאורה?', dim: 'dark', codes: [1], ring: 'hour', units: [],
    hit: 'בחושך בלי תאורה תקינה', rest: 'לילה עם תאורה', of: 'מתאונות הלילה', skip: ['lighting', 'daynight'], lens: [35.35, 32.92], km: 15, at: null,
    note: 'ההשוואה היא רק בין תאונות לילה שהתאורה בהן ידועה. דרכים בלי תאורה הן לרוב מהירות ובין-עירוניות, ולכן לא כל ההבדל בקטלניות נובע מהחושך.',
  },
  ped: {
    tab: 'הולכי רגל', title: 'איפה ומתי נפגעים הולכי רגל יותר מהרגיל?', dim: 'ped', codes: [1, 2, 3, 4], ring: 'hour', units: [],
    hit: 'עם פגיעה בהולך רגל', rest: 'שאר התאונות', skip: ['type', 'crossPlace'], lens: [34.755, 32.018], km: 2.5, at: [34.815, 32.05, 10.4],
    note: 'חלק גבוה של הולכי רגל אופייני למרכזי ערים, כי הולכים בהם יותר. אין בנתונים מספר הולכי רגל, ולכן זה לא סיכון.',
  },
  headon: {
    tab: 'חזית אל חזית', title: 'איפה בולטות התנגשויות חזית אל חזית?', dim: 'headon', codes: [1, 2, 3], ring: 'hour', units: [],
    hit: 'חזית אל חזית', rest: 'שאר התאונות', skip: ['type', 'carriageway'], lens: [35.13, 31.62], km: 15, at: null,
    note: 'התנגשות כזאת אפשרית בעיקר בדרך בלי הפרדה בין הכיוונים. אזור עם הרבה דרכים כאלה יבלוט גם אם הנהיגה בו רגילה.',
  },
};
export const FREE = ['type', 'road', 'speed', 'carriageway', 'daynight', 'lighting', 'weather', 'surface', 'weekday', 'daytype', 'severity'];
export const PROFILE = ['type', 'road', 'speed', 'carriageway', 'daynight', 'weather', 'weekday'];
export const RINGS = { month: { label: 'חודש', from: 1, n: 12 }, hour: { label: 'שעה', from: 0, n: 24 } };
