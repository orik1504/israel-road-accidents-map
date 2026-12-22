// Every column that can be filtered or broken down, with the Hebrew labels of
// the CBS codebook. `ordinal` dimensions keep their natural order in charts;
// the others are sorted by number of accidents. `none` is the code for "unknown".

const months = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
export const hourLabel = h => `${String(h).padStart(2, '0')}:00`;
const list = (names, from = 1) => Object.fromEntries(names.map((n, i) => [i + from, n]));
const NA = 'לא ידוע או לא רלוונטי';

export const DIMENSIONS = {
  // where
  district: { label: 'מחוז', none: 9, values: { ...list(['ירושלים', 'הצפון', 'חיפה', 'המרכז', 'תל אביב', 'הדרום', 'יהודה ושומרון']), 9: 'לא ידוע' } },
  subdistrict: { label: 'נפה', none: 99, values: { 99: 'לא ידוע', 77: 'יהודה ושומרון' } },
  region: { label: 'אזור טבעי', none: 999, values: { 999: 'לא ידוע', 777: 'יהודה ושומרון' } },
  town: { label: 'יישוב', values: {} },
  council: { label: 'מעמד מוניציפלי', none: -1, values: { '-1': 'לא רשום' } },
  settlement: { label: 'צורת יישוב', none: 99, values: { 99: 'מחוץ ליישוב' } },
  territory: { label: 'תחום גאוגרפי', ordinal: true, values: list(['ישראל ללא יהודה ושומרון', 'יהודה ושומרון']) },
  route: { label: 'מספר כביש', none: -1, values: { '-1': 'רחוב עירוני או לא רשום' } },
  precision: { label: 'דיוק המיקום', ordinal: true, none: 9, values: { ...list(['עיגון מדויק', 'מרכז יישוב', 'מרכז דרך', 'מרכז קילומטר']), 9: 'ללא מיקום' } },
  // when
  month: { label: 'חודש', ordinal: true, values: list(months) },
  weekday: { label: 'יום בשבוע', ordinal: true, values: list(['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']) },
  hour: { label: 'שעה', ordinal: true, values: list(Array.from({ length: 24 }, (_, h) => hourLabel(h)), 0) },
  daynight: { label: 'יום או לילה', ordinal: true, values: { 1: 'יום', 5: 'לילה' } },
  daytype: { label: 'חג או יום רגיל', ordinal: true, values: list(['חג', 'ערב חג', 'חול המועד', 'יום אחר']) },
  // the accident
  severity: { label: 'חומרה', ordinal: true, values: list(['קטלנית', 'קשה', 'קלה']) },
  type: {
    label: 'סוג תאונה',
    values: {
      ...list(['פגיעה בהולך רגל', 'חזית אל צד', 'חזית באחור', 'צד בצד', 'חזית אל חזית', 'ברכב שנעצר ללא חניה', 'ברכב חונה', 'בעצם דומם',
        'ירידה מהכביש או עלייה למדרכה', 'התהפכות', 'החלקה', 'פגיעה בנוסע בתוך הרכב', 'נפילה מרכב נע', 'שריפה', 'אחר']),
      17: 'אחור אל חזית', 18: 'אחור אל צד', 19: 'בעל חיים', 20: 'פגיעה ממטען של רכב',
    },
  },
  // road and conditions
  road: { label: 'סוג דרך', ordinal: true, values: list(['עירונית בצומת', 'עירונית לא בצומת', 'לא עירונית בצומת', 'לא עירונית לא בצומת']) },
  speed: { label: 'מהירות מותרת', ordinal: true, none: 0, values: { ...list(['עד 50 קמ״ש', '60 קמ״ש', '70 קמ״ש', '80 קמ״ש', '90 קמ״ש', '100 קמ״ש', '110 קמ״ש', '120 קמ״ש']), 0: 'לא ידוע' } },
  lighting: {
    label: 'תאורה',
    values: list(['אור יום רגיל', 'ראות מוגבלת עקב מזג אוויר', 'לילה, פעלה תאורה', 'תאורה לא תקינה או כבויה', 'לילה, אין תאורה', 'לילה, לא ידוע',
      'לילה, תאורה תקינה, ראות מוגבלת', 'לילה, תאורה לא תקינה, ראות מוגבלת', 'לילה, אין תאורה, ראות מוגבלת', 'דמדומים', 'יום, לא ידוע']),
  },
  weather: { label: 'מזג אוויר', none: 9, values: { ...list(['בהיר', 'גשום', 'שרבי', 'ערפילי', 'אחר']), 9: 'לא ידוע' } },
  surface: { label: 'פני הכביש', none: 9, values: { ...list(['יבש', 'רטוב ממים', 'מרוח בחומר דלק', 'מכוסה בבוץ', 'חול או חצץ', 'אחר']), 9: 'לא ידוע' } },
  carriageway: {
    label: 'מבנה הדרך', none: 9,
    values: {
      1: 'חד-סטרי', 2: 'דו-סטרי, קו הפרדה רצוף', 3: 'דו-סטרי, ללא קו רצוף', 4: 'חד-מסלולית, אחר', 9: 'לא ידוע',
      11: 'מפרדה מסומנת בצבע', 12: 'מפרדה עם גדר בטיחות', 13: 'מפרדה בנויה ללא גדר', 14: 'מפרדה לא בנויה', 15: 'רב-מסלולית, אחר',
    },
  },
  width: { label: 'רוחב הכביש', ordinal: true, none: 0, values: { ...list(['עד 5 מטר', '5 עד 7 מטר', '7 עד 10.5 מטר', '10.5 עד 14 מטר', 'יותר מ-14 מטר']), 0: 'לא ידוע' } },
  condition: { label: 'תקינות הדרך', none: 0, values: { ...list(['אין ליקוי', 'שוליים גרועים', 'כביש משובש', 'שוליים גרועים וכביש משובש']), 0: 'לא ידוע' } },
  signs: { label: 'סימון ותמרור', none: 5, values: list(['סימון לקוי או חסר', 'תמרור לקוי או חסר', 'אין ליקוי', 'לא נדרש תמרור', 'לא ידוע']) },
  // only recorded for pedestrian accidents
  crossing: { label: 'אופן חצייה', none: 0, values: { ...list(['התפרץ אל הכביש', 'חצה כשהוא מוסתר', 'חצה רגיל', 'אחר']), 8: 'לא חצה', 9: 'לא ידוע אם חצה', 0: 'אין ערך' } },
  crossPlace: { label: 'מקום חצייה', none: 0, values: { ...list(['לא במעבר חצייה, ליד צומת', 'לא במעבר חצייה, לא ליד צומת', 'במעבר חצייה בלי רמזור', 'במעבר חצייה עם רמזור']), 9: 'לא ידוע', 0: 'אין ערך' } },
  crossDir: { label: 'כיוון חצייה', none: 9, values: { ...list(['מימין לשמאל', 'משמאל לימין']), 9: NA } },
  notCrossing: { label: 'לא חצה: מה עשה', none: 9, values: { ...list(['הלך בכיוון התנועה', 'הלך נגד כיוון התנועה', 'שיחק על הכביש', 'עמד על הכביש', 'היה על אי הפרדה', 'היה על שוליים או מדרכה', 'אחר']), 9: NA } },
  // only recorded for collisions with a fixed object
  object: { label: 'סוג העצם', none: 9, values: { ...list(['עץ', 'עמוד חשמל, תאורה או טלפון', 'תמרור ושלט', 'גשר, סימניו ומגיניו', 'מבנה', 'גדר בטיחות לרכב', 'חבית', 'אחר']), 9: NA } },
  objectDist: { label: 'מרחק העצם', none: 9, values: { ...list(['עד מטר', '1 עד 3 מטר', 'על הכביש', 'על שטח הפרדה', 'אחר']), 9: NA } },
  police: { label: 'יחידה משטרתית', values: {} },
};

// The filter panel, grouped the way the questions are asked.
export const FILTER_GROUPS = {
  'איפה': ['district', 'subdistrict', 'region', 'town', 'route', 'council', 'settlement', 'territory', 'precision'],
  'מתי': ['month', 'weekday', 'hour', 'daynight', 'daytype'],
  'התאונה': ['severity', 'type'],
  'הדרך והתנאים': ['road', 'speed', 'lighting', 'weather', 'surface', 'carriageway', 'width', 'condition', 'signs'],
  'הולכי רגל': ['crossPlace', 'crossing', 'crossDir', 'notCrossing'],
  'פגיעה בעצם וגורם מטפל': ['object', 'objectDist', 'police'],
};
export const BREAKDOWNS = Object.values(FILTER_GROUPS).flat().filter(d => !['severity', 'month', 'weekday', 'hour'].includes(d));

export function naturalOrder(dim) {
  const d = DIMENSIONS[dim];
  return Object.keys(d.values).map(Number).sort((a, b) => (a === d.none) - (b === d.none) || a - b);
}
export const label = (dim, code) => DIMENSIONS[dim].values[code] ?? `קוד ${code}`;
