// Today's timings for one place: the Moon's changes, tithi, and windows to use or avoid.
// The Vedic day runs from sunrise to the next sunrise.

import { houseFrom } from './chart.js';
import { WEEKDAYS, longitude, sunrises } from './ephemeris.js';
import { NAKSHATRA_SPAN } from './rules.js';

const HOUR = 3600000;
const MINUTE = 60000;

const TARAS = ['Janma', 'Sampat', 'Vipat', 'Kshema', 'Pratyari', 'Sadhana', 'Naidhana', 'Mitra', 'Param Mitra'];
const GOOD_TARAS = ['Sampat', 'Kshema', 'Sadhana', 'Mitra', 'Param Mitra'];
const GOOD_MOON_HOUSES = [1, 3, 6, 7, 10, 11];

// Eighth of daytime (1 to 8) for each weekday, Sunday first.
const RAHU_KAAL = [8, 2, 7, 5, 6, 4, 3];
const YAMAGANDA = [5, 4, 3, 2, 1, 7, 6];
const GULIKA = [7, 6, 5, 4, 3, 2, 1];

const CHOGHADIYA = ['Udveg', 'Char', 'Labh', 'Amrit', 'Kaal', 'Shubh', 'Rog'];
const CHOGHADIYA_QUALITY = { Udveg: 'avoid', Char: 'neutral', Labh: 'good', Amrit: 'good', Kaal: 'avoid', Shubh: 'good', Rog: 'avoid' };
const DAY_START = [0, 3, 6, 2, 5, 1, 4];

const elongation = (date) => (longitude('Moon', date) - longitude('Sun', date) + 360) % 360;

// Times in [from, to) where floor(value / step) changes, to the minute.
function changes(value, step, from, to) {
  const index = (t) => Math.floor(value(new Date(t)) / step);
  const out = [];
  let t = from.getTime();
  let current = index(t);
  while (t < to.getTime()) {
    const next = Math.min(t + HOUR, to.getTime());
    if (index(next) !== current) {
      let lo = t;
      let hi = next;
      while (hi - lo > MINUTE / 2) {
        const mid = (lo + hi) / 2;
        if (index(mid) === current) lo = mid; else hi = mid;
      }
      out.push({ at: new Date(hi), index: index(hi) });
      current = index(hi);
    }
    t = next;
  }
  return out;
}

// Splits [start, end) into eight equal parts.
function eighths(start, end) {
  const part = (end - start) / 8;
  return Array.from({ length: 8 }, (_, i) => ({ start: new Date(start.getTime() + i * part), end: new Date(start.getTime() + (i + 1) * part) }));
}

export function tithiName(index) {
  const names = ['Pratipada', 'Dwitiya', 'Tritiya', 'Chaturthi', 'Panchami', 'Shashthi', 'Saptami', 'Ashtami',
    'Navami', 'Dashami', 'Ekadashi', 'Dwadashi', 'Trayodashi', 'Chaturdashi'];
  if (index === 14) return 'Shukla Purnima';
  if (index === 29) return 'Krishna Amavasya';
  return `${index < 15 ? 'Shukla' : 'Krishna'} ${names[index % 15]}`;
}

export function tara(birthNakshatra, nakshatra) {
  const name = TARAS[((nakshatra - birthNakshatra + 27) % 27) % 9];
  return { name, good: GOOD_TARAS.includes(name) };
}

// place: { latitude, longitude, timezone }. Returns null where the Sun does not rise or set.
export function today(chart, date, place) {
  const sun = sunrises(date, place.latitude, place.longitude);
  if (!sun?.sunset) return null;
  const { sunrise, sunset, next } = sun;
  const day = new Date(sunrise.getTime() + (place.longitude / 15) * HOUR).getUTCDay();

  const moon = (t) => longitude('Moon', t);
  const span = (value, step, label) => {
    const first = Math.floor(value(sunrise) / step);
    return [{ from: sunrise, index: first }, ...changes(value, step, sunrise, next).map((c) => ({ from: c.at, index: c.index }))]
      .map((p, i, all) => ({ ...p, until: all[i + 1]?.from ?? null, label }));
  };

  const daytime = eighths(sunrise, sunset);
  const night = eighths(sunset, next);
  const length = sunset - sunrise;
  const noon = new Date(sunrise.getTime() + length / 2);
  const start = DAY_START[day];

  return {
    zone: place.timezone ?? null,
    weekday: WEEKDAYS[day],
    sunrise,
    sunset,
    next,
    tithi: span(elongation, 12, 'tithi').map((p) => ({ ...p, name: tithiName(p.index % 30) })),
    signs: span(moon, 30, 'sign').map((p) => ({
      ...p,
      sign: p.index % 12,
      fromLagna: houseFrom(p.index % 12, chart.ascendant.sign),
      fromMoon: houseFrom(p.index % 12, chart.planets.Moon.sign),
      good: GOOD_MOON_HOUSES.includes(houseFrom(p.index % 12, chart.planets.Moon.sign)),
    })),
    nakshatras: span(moon, NAKSHATRA_SPAN, 'nakshatra').map((p) => ({
      ...p,
      nakshatra: p.index % 27,
      tara: tara(chart.planets.Moon.nakshatra, p.index % 27),
    })),
    avoid: [
      { name: 'Rahu Kaal', ...daytime[RAHU_KAAL[day] - 1] },
      { name: 'Yamaganda', ...daytime[YAMAGANDA[day] - 1] },
      { name: 'Gulika', ...daytime[GULIKA[day] - 1] },
    ],
    abhijit: day === 3 ? null : { start: new Date(noon.getTime() - length / 30), end: new Date(noon.getTime() + length / 30) },
    choghadiya: [
      ...daytime.map((p, i) => ({ ...p, name: CHOGHADIYA[(start + i) % 7], night: false })),
      ...night.map((p, i) => ({ ...p, name: CHOGHADIYA[(((start + 5 - 2 * i) % 7) + 7) % 7], night: true })),
    ].map((p) => ({ ...p, quality: CHOGHADIYA_QUALITY[p.name] })),
  };
}
