// Finds the day a question is about: today, tomorrow, a weekday or a date, in English, Hindi or Hinglish.

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

const WEEKDAYS = [
  ['sunday', 'ravivar', 'raviwar', 'ravivaar', 'itvar', 'इतवार', 'रविवार'],
  ['monday', 'somvar', 'somwar', 'somvaar', 'सोमवार'],
  ['tuesday', 'mangalvar', 'mangalwar', 'mangalvaar', 'मंगलवार'],
  ['wednesday', 'budhvar', 'budhwar', 'budhvaar', 'बुधवार'],
  ['thursday', 'guruvar', 'guruwar', 'guruvaar', 'brihaspativar', 'गुरुवार', 'बृहस्पतिवार'],
  ['friday', 'shukravar', 'shukrawar', 'shukravaar', 'शुक्रवार'],
  ['saturday', 'shanivar', 'shaniwar', 'shanivaar', 'शनिवार'],
];

// A whole word in any script. \b only knows Latin letters, so कल would match inside आजकल.
const whole = (word) => `(?<![\\p{L}\\p{M}])${word}(?![\\p{L}\\p{M}])`;

const RELATIVE = [
  [new RegExp(`\\bday after tomorrow\\b|\\bparson?\\b|${whole('परसों')}`, 'iu'), 2],
  [new RegExp(`\\btomorrow\\b|\\btmrw\\b|\\bkal\\b(?![\\s-]*sarp)|${whole('कल')}`, 'iu'), 1],
  [/\byesterday\b/i, -1],
  [new RegExp(`\\btoday\\b|\\btonight\\b|\\baaj\\b|${whole('आज')}`, 'iu'), 0],
];

// 24/7 and a score out of ten are not dates.
const NOT_A_DATE = /^(?:24\/7|(?:10|\d)\/10)$/;

const pad = (n) => String(n).padStart(2, '0');

// The calendar date of `now` in the time zone, as [year, month, day].
function calendarDate(now, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(now);
  const get = (type) => Number(parts.find((p) => p.type === type).value);
  return [get('year'), get('month'), get('day')];
}

const iso = (y, m, d) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
};
const shift = ([y, m, d], days) => iso(y, m, d + days);
const valid = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= 31 && new Date(Date.UTC(y, m - 1, d)).getUTCDate() === d;

// A month and day with no year: the next time it comes round, allowing a month back for recent days.
function nearest(today, month, day) {
  const monthAgo = Date.UTC(today[0], today[1] - 1, today[2]) - 30 * 86400000;
  // From last year, so 31 Dec asked on 4 Jan is a few days ago; up to four years on, for 29 Feb.
  for (let year = today[0] - 1; year <= today[0] + 4; year++) {
    if (valid(year, month, day) && Date.UTC(year, month - 1, day) >= monthAgo) return iso(year, month, day);
  }
  return null;
}

// A two-digit year is the one nearest today: 26 is 2026, 98 is 1998.
function fullYear(y, today) {
  if (y.length !== 2) return +y;
  const year = 2000 + +y;
  return year > today[0] + 50 ? year - 100 : year;
}

// Slashed dates are day first, except on American time zones where they are month first.
function explicit(text, today, monthFirst) {
  let m = text.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (m) return valid(+m[1], +m[2], +m[3]) ? iso(+m[1], +m[2], +m[3]) : { invalid: m[0] };
  // A named month makes it a date, so one that does not exist, such as 29 Feb 2027, is reported, not moved.
  const named = (written, year, month, day) => {
    const date = year ? (valid(year, month, day) ? iso(year, month, day) : null) : nearest(today, month, day);
    return date ?? { invalid: written.trim() };
  };
  m = text.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\b(?:,?\\s+(\\d{4}))?`, 'i'));
  if (m) return named(m[0], m[3] && +m[3], MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, +m[1]);
  m = text.match(new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?`, 'i'));
  if (m) return named(m[0], m[3] && +m[3], MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, +m[2]);
  m = text.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b|\b(\d{1,2})[.-](\d{1,2})[.-](\d{2,4})\b/);
  if (m) {
    const [a, b, y] = m[1] ? [m[1], m[2], m[3]] : [m[4], m[5], m[6]];
    if (!y && NOT_A_DATE.test(`${a}/${b}`)) return null;
    const [day, month] = monthFirst ? [+b, +a] : [+a, +b];
    const year = y ? fullYear(y, today) : null;
    // With a year it is surely a date; without one, 12/15 may be a score, so it is left alone.
    if (year) return valid(year, month, day) ? iso(year, month, day) : { invalid: m[0] };
    return nearest(today, month, day);
  }
  return null;
}

// Parts of the day that make a Hinglish "11 baje" a clock time.
const PART_OF_DAY = { subah: 'am', savere: 'am', dopahar: 'pm', shaam: 'pm', sham: 'pm', raat: 'pm' };

// A clock time in a question, as 'HH:MM': "11 AM", "9.30 pm", "14:00", "noon", "shaam 6 baje". A bare "at 11" could be
// either half of the day, so it is not read.
export function findTime(text) {
  const clock = (hour, minute, half) => {
    if (hour < 1 || hour > 12 || minute > 59) return null;
    const h = half === 'am' ? hour % 12 : (hour % 12) + 12;
    return `${pad(h)}:${pad(minute)}`;
  };
  let m = text.match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*([ap])\.?m\b/i);
  if (m) return clock(+m[1], +(m[2] ?? 0), `${m[3].toLowerCase()}m`);
  const part = Object.keys(PART_OF_DAY).join('|');
  m = text.match(new RegExp(`\\b(?:(${part})\\s+)?(\\d{1,2})(?:[:.](\\d{2}))?\\s*baje\\b(?:\\s+(${part}))?`, 'i'));
  const when = m && (m[1] ?? m[4])?.toLowerCase();
  if (when) {
    // Raat 12 is midnight.
    const half = when === 'raat' && +m[2] === 12 ? 'am' : PART_OF_DAY[when];
    return clock(+m[2], +(m[3] ?? 0), half);
  }
  m = text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (m) return `${pad(+m[1])}:${m[2]}`;
  if (/\bnoon\b/i.test(text)) return '12:00';
  return null;
}

// Returns { date: 'YYYY-MM-DD', today: boolean } for the day the text asks about, { invalid: 'as written' } for a
// date that does not exist, or null.
export function findDate(text, now = new Date(), timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const today = calendarDate(now, timeZone);
  const todayIso = iso(...today);
  const found = (date) => (date ? { date, today: date === todayIso } : null);

  const date = explicit(text, today, timeZone.startsWith('America/'));
  if (date?.invalid) return date;
  if (date) return found(date);

  const ahead = text.match(/\bin\s+(\d{1,3})\s+days?\b|\b(\d{1,3})\s+din\s+(?:baad|bad)\b/i);
  if (ahead) return found(shift(today, Number(ahead[1] ?? ahead[2])));

  const weekday = WEEKDAYS.findIndex((names) => names.some((n) => new RegExp(whole(n), 'iu').test(text)));
  if (weekday >= 0) {
    const current = new Date(Date.UTC(...today.map((v, i) => (i === 1 ? v - 1 : v)))).getUTCDay();
    let days = (weekday - current + 7) % 7;
    if (/\bnext\s+\w+day\b|\bagle\b|अगले/i.test(text) && days === 0) days = 7;
    return found(shift(today, days));
  }

  for (const [pattern, days] of RELATIVE) {
    if (pattern.test(text)) return found(shift(today, days));
  }
  return null;
}
