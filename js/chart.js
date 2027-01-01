// Vedic birth chart: placements, divisional charts, strength, dasha, yogas and transits.

import { ascendantAt, positions, weekday } from './ephemeris.js';
import {
  ASHTAKAVARGA, COMBUSTION, DASHA_ORDER, DASHA_TOTAL, DASHA_YEARS, DAYS_PER_YEAR, DEBILITATION,
  DUSTHANAS, ENEMIES, EXALTATION, FRIENDS, FUNCTIONAL, KENDRAS, MANGLIK_HOUSES, MERCURY_RETRO_COMBUSTION,
  MOOLATRIKONA, NAKSHATRAS, NAKSHATRA_LORDS, NAKSHATRA_SPAN, OWN_SIGNS, PADA_SPAN, PLANETS, SIGNS,
  SIGN_LORDS, SPECIAL_ASPECTS, TRIKONAS, VENUS_RETRO_COMBUSTION,
} from './rules.js';

const DAY_MS = 86400000;
const TARA_GRAHAS = ['Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
const MALEFICS = ['Saturn', 'Mars', 'Rahu', 'Ketu'];

// How close to an edge a placement is uncertain: degrees for planets, minutes of birth time for the Lagna.
const SIGN_EDGE = 1;
const DIVISION_EDGE = 0.1;
const NAKSHATRA_EDGE = 0.25;
const TIME_MARGIN = 5;

export const houseFrom = (sign, fromSign) => ((sign - fromSign + 12) % 12) + 1;
const ordinal = (n) => `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n] || 'th'}`;

function placement(longitude) {
  const sign = Math.floor(longitude / 30);
  const nakshatra = Math.floor(longitude / NAKSHATRA_SPAN);
  return {
    longitude,
    sign,
    degree: longitude - sign * 30,
    nakshatra,
    pada: Math.min(Math.floor((longitude % NAKSHATRA_SPAN) / PADA_SPAN) + 1, 4),
    nakshatraLord: NAKSHATRA_LORDS[nakshatra % 9],
  };
}

function navamsa(longitude) {
  const sign = Math.floor(longitude / 30);
  const start = [0, 9, 6, 3][sign % 4];
  return (start + Math.floor((longitude % 30) / (30 / 9))) % 12;
}

function dasamsa(longitude) {
  const sign = Math.floor(longitude / 30);
  const start = sign % 2 === 0 ? sign : (sign + 8) % 12;
  return (start + Math.floor((longitude % 30) / 3)) % 12;
}

export function dignity(planet, sign, degree) {
  const name = SIGNS[sign];
  // The Moon and Mercury have their moolatrikona inside their exaltation sign, so check it first.
  const mt = MOOLATRIKONA[planet];
  if (mt && mt[0] === name) {
    if (degree >= mt[1] && degree < mt[2]) return 'moolatrikona';
    if (EXALTATION[planet] === name && degree >= mt[2] && OWN_SIGNS[planet].includes(name)) return 'own sign';
  }
  if (EXALTATION[planet] === name) return 'exalted';
  if (DEBILITATION[planet] === name) return 'debilitated';
  if (OWN_SIGNS[planet].includes(name) || SIGN_LORDS[sign] === planet) return 'own sign';
  if (FRIENDS[planet].includes(SIGN_LORDS[sign])) return 'friendly';
  if (ENEMIES[planet].includes(SIGN_LORDS[sign])) return 'enemy';
  return 'neutral';
}

function separation(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

function isCombust(planet, distance, retrograde) {
  if (!(planet in COMBUSTION)) return false;
  const retro = { Mercury: MERCURY_RETRO_COMBUSTION, Venus: VENUS_RETRO_COMBUSTION };
  const limit = retrograde && planet in retro ? retro[planet] : COMBUSTION[planet];
  return distance <= limit;
}

export function aspectedHouses(planet, house) {
  const offsets = [7, ...(SPECIAL_ASPECTS[planet] || [])];
  return offsets.map((n) => ((house - 1 + n - 1) % 12) + 1);
}

function ashtakavarga(signs) {
  const bav = {};
  const sav = new Array(12).fill(0);
  for (const [planet, table] of Object.entries(ASHTAKAVARGA)) {
    bav[planet] = new Array(12).fill(0);
    for (const [ref, houses] of Object.entries(table)) {
      for (const h of houses) bav[planet][(signs[ref] + h - 1) % 12] += 1;
    }
    bav[planet].forEach((points, i) => { sav[i] += points; });
  }
  return { bav, sav };
}

function periods(lord, start, totalDays, depth) {
  const order = [...DASHA_ORDER.slice(DASHA_ORDER.indexOf(lord)), ...DASHA_ORDER.slice(0, DASHA_ORDER.indexOf(lord))];
  let t = start;
  return order.map((sub) => {
    const days = (totalDays * DASHA_YEARS[sub]) / DASHA_TOTAL;
    const period = { lord: sub, start: new Date(t), end: new Date(t + days * DAY_MS) };
    if (depth > 1) period.sub = periods(sub, t, days, depth - 1);
    t += days * DAY_MS;
    return period;
  });
}

function vimshottari(moonLongitude, birth) {
  const moon = placement(moonLongitude);
  const lord = moon.nakshatraLord;
  const elapsed = (moonLongitude - moon.nakshatra * NAKSHATRA_SPAN) / NAKSHATRA_SPAN;
  const balanceYears = DASHA_YEARS[lord] * (1 - elapsed);
  const fullDays = DASHA_YEARS[lord] * DAYS_PER_YEAR;
  const startOfFirst = birth.getTime() - elapsed * fullDays * DAY_MS;
  const cycle = periods(lord, startOfFirst, DASHA_TOTAL * DAYS_PER_YEAR, 3);
  return { birth, balanceYears, mahadashas: cycle.map(({ lord: l, start, end, sub }) => ({ lord: l, start, end, antardashas: sub })) };
}

export function dashaAt(dasha, date) {
  const t = date.getTime();
  if (t < dasha.birth.getTime()) return {};
  const find = (list) => list.find((p) => p.start.getTime() <= t && t < p.end.getTime());
  const md = find(dasha.mahadashas);
  const ad = md && find(md.antardashas);
  const pd = ad && find(ad.sub);
  return { mahadasha: md, antardasha: ad, pratyantardasha: pd };
}

function lordsOf(lagna) {
  const houses = {};
  for (let h = 1; h <= 12; h++) {
    const lord = SIGN_LORDS[(lagna + h - 1) % 12];
    (houses[lord] ||= []).push(h);
  }
  return houses;
}

function functionalRoles(lagna, rules) {
  const badhakaHouse = [11, 9, 7][lagna % 3];
  const [benefics, malefics] = FUNCTIONAL[SIGNS[lagna]];
  const roles = {};
  for (const planet of PLANETS.slice(0, 7)) {
    const owned = rules[planet] || [];
    const list = [];
    const kendra = owned.some((h) => [4, 7, 10].includes(h));
    const trikona = owned.some((h) => [5, 9].includes(h));
    if (kendra && trikona) list.push('yogakaraka');
    // The Lagna lord always works for the person, whatever else it rules.
    if (owned.includes(1) || benefics.includes(planet)) list.push('functional benefic');
    else if (malefics.includes(planet)) list.push('functional malefic');
    if (owned.includes(badhakaHouse)) list.push('badhaka');
    roles[planet] = list;
  }
  return { roles, badhakaHouse };
}

function connection(chart, a, b, oneSided) {
  if (a === b) return 'same planet';
  const pa = chart.planets[a];
  const pb = chart.planets[b];
  if (pa.sign === pb.sign) return `conjunction in house ${pa.house}`;
  if (SIGN_LORDS[pa.sign] === b && SIGN_LORDS[pb.sign] === a) return 'exchange';
  if (aspectedHouses(a, pa.house).includes(pb.house) && aspectedHouses(b, pb.house).includes(pa.house)) {
    return 'mutual aspect';
  }
  if (oneSided && SIGN_LORDS[pa.sign] === b) return `${a} in a sign of ${b}`;
  if (oneSided && SIGN_LORDS[pb.sign] === a) return `${b} in a sign of ${a}`;
  return null;
}

function lordOf(chart, house) {
  return SIGN_LORDS[(chart.ascendant.sign + house - 1) % 12];
}

function yogas(chart) {
  const found = [];
  const { planets } = chart;
  const moon = planets.Moon.sign;
  const fromMoon = (p) => houseFrom(planets[p].sign, moon);

  if (KENDRAS.includes(fromMoon('Jupiter'))) {
    found.push({ name: 'Gajakesari', detail: `Jupiter in house ${fromMoon('Jupiter')} from the Moon` });
  }
  if (planets.Sun.sign === planets.Mercury.sign) {
    found.push({
      name: 'Budhaditya',
      detail: planets.Mercury.combust ? 'Sun with Mercury, weakened because Mercury is combust' : 'Sun with Mercury',
    });
  }
  const second = TARA_GRAHAS.filter((p) => fromMoon(p) === 2);
  const twelfth = TARA_GRAHAS.filter((p) => fromMoon(p) === 12);
  if (second.length && twelfth.length) {
    found.push({ name: 'Durudhara', detail: `${second.join(', ')} 2nd and ${twelfth.join(', ')} 12th from the Moon` });
  } else if (second.length) {
    found.push({ name: 'Sunapha', detail: `${second.join(', ')} 2nd from the Moon` });
  } else if (twelfth.length) {
    found.push({ name: 'Anapha', detail: `${twelfth.join(', ')} 12th from the Moon` });
  } else if (!TARA_GRAHAS.some((p) => KENDRAS.includes(fromMoon(p)))) {
    const reasons = [];
    if (!chart.timeUnknown && KENDRAS.includes(planets.Moon.house)) reasons.push('Moon in a kendra');
    if (PLANETS.some((p) => p !== 'Moon' && planets[p].sign === moon)) reasons.push('Moon conjunct a planet');
    if (aspectedHouses('Jupiter', planets.Jupiter.house).includes(planets.Moon.house)) {
      reasons.push('Jupiter aspects the Moon');
    }
    found.push({
      name: 'Kemadruma',
      detail: reasons.length ? `cancelled: ${reasons.join(', ')}` : 'no planets around the Moon',
    });
  }

  // The rest are counted from the Lagna, which an unknown birth time does not give.
  if (chart.timeUnknown) return found;

  const mahapurusha = { Mars: 'Ruchaka', Mercury: 'Bhadra', Jupiter: 'Hamsa', Venus: 'Malavya', Saturn: 'Shasha' };
  for (const [planet, name] of Object.entries(mahapurusha)) {
    const p = planets[planet];
    if (KENDRAS.includes(p.house) && ['exalted', 'own sign', 'moolatrikona'].includes(p.dignity)) {
      found.push({ name, detail: `${planet} ${p.dignity} in house ${p.house}` });
    }
  }

  // A Raja yoga counts only between two planets that can deliver it.
  const fallen = (p) => planets[p].dignity === 'debilitated' && !chart.cancelled[p]?.length;
  const weak = (p) => fallen(p) || planets[p].combust || DUSTHANAS.includes(planets[p].house);
  const pairs = [
    ['Raja', [1, 4, 7, 10], [1, 5, 9], false, true],
    ['Dhana', [2], [11], true, false],
    ['Dhana', [1], [2], false, false],
    ['Dharma-Karma Adhipati', [9], [10], false, true],
  ];
  const seen = new Set();
  for (const [name, left, right, oneSided, strongOnly] of pairs) {
    for (const h1 of left) {
      for (const h2 of right) {
        if (h1 === h2) continue;
        const a = lordOf(chart, h1);
        const b = lordOf(chart, h2);
        if (strongOnly && (a === b || weak(a) || weak(b))) continue;
        const how = connection(chart, a, b, oneSided);
        const key = `${name}:${[a, b].sort().join('+')}`;
        if (!how || seen.has(key)) continue;
        seen.add(key);
        const detail = how === 'same planet'
          ? `${a} rules houses ${h1} and ${h2}`
          : `${ordinal(h1)} lord ${a} and ${ordinal(h2)} lord ${b}, ${how}`;
        found.push({ name, detail });
      }
    }
  }

  // A dusthana lord in a dusthana turns loss into gain (Vipareeta Raja Yoga).
  for (const [h, name] of [[6, 'Harsha'], [8, 'Sarala'], [12, 'Vimala']]) {
    const lord = lordOf(chart, h);
    if (DUSTHANAS.includes(planets[lord].house)) {
      found.push({ name, detail: `${ordinal(h)} lord ${lord} in house ${planets[lord].house}, a Vipareeta Raja Yoga` });
    }
  }

  const lagnaLord = lordOf(chart, 1);
  const ninthLord = lordOf(chart, 9);
  const ninth = planets[ninthLord];
  const ownOrExalted = ['exalted', 'own sign', 'moolatrikona'].includes(ninth.dignity);
  if (!weak(lagnaLord) && ownOrExalted && [...KENDRAS, ...TRIKONAS].includes(ninth.house)) {
    found.push({ name: 'Lakshmi', detail: `9th lord ${ninthLord} ${ninth.dignity} in house ${ninth.house}, with the Lagna lord ${lagnaLord} strong` });
  }

  const saraswatiHouses = [1, 2, 4, 5, 7, 9, 10];
  const jupiterStrong = ['exalted', 'own sign', 'moolatrikona', 'friendly'].includes(planets.Jupiter.dignity);
  if (jupiterStrong && ['Mercury', 'Jupiter', 'Venus'].every((p) => saraswatiHouses.includes(planets[p].house))) {
    found.push({ name: 'Saraswati', detail: 'Mercury, Jupiter and Venus in kendras, trikonas or the 2nd, with Jupiter strong' });
  }

  const daridra = [2, 11].filter((h) => DUSTHANAS.includes(planets[lordOf(chart, h)].house));
  if (daridra.length === 2) {
    found.push({
      name: 'Daridra',
      detail: daridra.map((h) => `${ordinal(h)} lord ${lordOf(chart, h)} in house ${planets[lordOf(chart, h)].house}`).join(', '),
    });
  }
  return found;
}

// For each debilitated planet, the reasons its debilitation is cancelled (neecha bhanga), if any.
function cancellations(chart) {
  const { planets } = chart;
  const grahas = PLANETS.slice(0, 7);
  const refs = [...(chart.timeUnknown ? [] : [['the Lagna', chart.ascendant.sign]]), ['the Moon', planets.Moon.sign]];
  const kendraFrom = (p) => refs.filter(([, sign]) => KENDRAS.includes(houseFrom(planets[p].sign, sign))).map(([name]) => name);
  const out = {};
  for (const planet of grahas.filter((g) => planets[g].dignity === 'debilitated')) {
    const p = planets[planet];
    const signLord = SIGN_LORDS[p.sign];
    const helpers = [
      [signLord, 'its sign lord'],
      [SIGN_LORDS[SIGNS.indexOf(EXALTATION[planet])], 'the lord of its exaltation sign'],
      [grahas.find((g) => EXALTATION[g] === SIGNS[p.sign]), `the planet exalted in ${SIGNS[p.sign]}`],
    ].filter(([helper]) => helper && helper !== planet);
    const reasons = helpers
      .filter(([helper]) => kendraFrom(helper).length)
      .map(([helper, role]) => `${helper}, ${role}, is in a kendra from ${kendraFrom(helper).join(' and ')}`);
    if (signLord !== planet && planets[signLord].sign === p.sign) reasons.push(`${signLord}, its sign lord, is with it`);
    else if (signLord !== planet && aspectedHouses(signLord, planets[signLord].house).includes(p.house)) reasons.push(`${signLord}, its sign lord, aspects it`);
    if (SIGNS[p.d9] === EXALTATION[planet]) reasons.push('it is exalted in the Navamsa');
    out[planet] = reasons;
  }
  return out;
}

function manglik(chart) {
  const mars = chart.planets.Mars;
  const from = {
    ...(chart.timeUnknown ? {} : { Lagna: houseFrom(mars.sign, chart.ascendant.sign) }),
    Moon: houseFrom(mars.sign, chart.planets.Moon.sign),
    Venus: houseFrom(mars.sign, chart.planets.Venus.sign),
  };
  const refs = Object.keys(from).filter((r) => MANGLIK_HOUSES.includes(from[r]));
  const relief = [];
  if (['Aries', 'Scorpio', 'Capricorn'].includes(SIGNS[mars.sign])) relief.push('Mars in own or exaltation sign');
  const jupiter = aspectedHouses('Jupiter', chart.planets.Jupiter.house);
  if (jupiter.includes(mars.house)) relief.push('Jupiter aspects Mars');
  if (!chart.timeUnknown) {
    if (jupiter.includes(7)) relief.push('Jupiter aspects the 7th house');
    if (mars.house === 2 && ['Gemini', 'Virgo'].includes(SIGNS[mars.sign])) relief.push('Mars in the 2nd in a Mercury sign');
    if ([1, 4, 7, 8, 12].includes(chart.planets.Saturn.house)) relief.push(`Saturn in house ${chart.planets.Saturn.house}`);
    if (chart.weekday === 'Tuesday') relief.push('born on a Tuesday');
  }
  return { from, refs, relief };
}

function afflictions(chart, planet) {
  const p = chart.planets[planet];
  const list = [];
  const node = planet === 'Rahu' || planet === 'Ketu';
  if (!node && p.dignity === 'debilitated') list.push(chart.cancelled[planet].length ? 'debilitated but cancelled' : 'debilitated');
  if (!node && p.dignity === 'enemy') list.push('in an enemy sign');
  if (p.combust) list.push('combust');
  if (DUSTHANAS.includes(p.house)) list.push(`in dusthana house ${p.house}`);
  const with_ = MALEFICS.filter((m) => m !== planet && chart.planets[m].sign === p.sign);
  if (with_.length) list.push(`with ${with_.join(', ')}`);
  const aspecting = MALEFICS.filter((m) => m !== planet && chart.planets[m].sign !== p.sign
    && !(node && (m === 'Rahu' || m === 'Ketu'))
    && aspectedHouses(m, chart.planets[m].house).includes(p.house));
  if (aspecting.length) list.push(`aspected by ${aspecting.join(', ')}`);
  return list;
}

// Distance to the nearest edge of a span, and a longitude just across that edge.
function edge(longitude, span) {
  const into = longitude % span;
  const [distance, side] = into <= span - into ? [into, -1] : [span - into, 1];
  return { distance, across: (longitude + side * (distance + 1e-6) + 360) % 360 };
}

// Placements that a small birth time error or another ayanamsa would change.
function uncertain(chart) {
  const { birth, planets } = chart;
  const notes = [];
  for (const name of PLANETS) {
    const { longitude } = planets[name];
    const sign = edge(longitude, 30);
    if (sign.distance < SIGN_EDGE) {
      notes.push(`${name} is ${sign.distance.toFixed(1)}° from ${SIGNS[Math.floor(sign.across / 30)]}, so its sign results are weak`);
    }
    for (const [label, span, signOf] of [['D9', 30 / 9, navamsa], ['D10', 3, dasamsa]]) {
      const division = edge(longitude, span);
      if (division.distance < DIVISION_EDGE && signOf(division.across) !== signOf(longitude)) {
        notes.push(`${name} could be in ${SIGNS[signOf(division.across)]} in the ${label}, not ${SIGNS[signOf(longitude)]}`);
      }
    }
  }
  const moon = edge(planets.Moon.longitude, NAKSHATRA_SPAN);
  if (moon.distance < NAKSHATRA_EDGE) {
    const other = NAKSHATRAS[Math.floor(moon.across / NAKSHATRA_SPAN)];
    notes.push(`The Moon is at the edge of ${NAKSHATRAS[planets.Moon.nakshatra]}, next to ${other}, which would change every dasha`);
  }
  if (chart.timeUnknown) return [...notes, ...birthDay(chart)];
  const ascendantAfter = (minutes) => ascendantAt(new Date(birth.date.getTime() + minutes * 60000), birth.latitude, birth.longitude);
  for (const [label, signOf] of [['Lagna', (x) => Math.floor(x / 30)], ['D9 Lagna', navamsa], ['D10 Lagna', dasamsa]]) {
    const here = signOf(chart.ascendant.longitude);
    for (let minutes = 0.5; minutes <= TIME_MARGIN; minutes += 0.5) {
      const [earlier, later] = [signOf(ascendantAfter(-minutes)), signOf(ascendantAfter(minutes))];
      if (earlier === here && later === here) continue;
      const [other, word] = earlier !== here ? [earlier, 'earlier'] : [later, 'later'];
      notes.push(`The ${label} is ${SIGNS[here]} but becomes ${SIGNS[other]} if the birth was ${minutes} minutes ${word}`);
      break;
    }
  }
  return notes;
}

// With no birth time the chart is for local noon, so anything that changes during the birth day is unsure.
function birthDay(chart) {
  const { birth, planets } = chart;
  const [start, end] = [-12, 12].map((h) => positions(new Date(birth.date.getTime() + h * 3600000)).planets);
  const notes = [];
  for (const name of PLANETS) {
    const [a, b] = [start[name].longitude, end[name].longitude];
    if (Math.floor(a / 30) !== Math.floor(b / 30)) {
      notes.push(`${name} changes sign on the birth day, from ${SIGNS[Math.floor(a / 30)]} to ${SIGNS[Math.floor(b / 30)]}`);
    } else if (navamsa(a) !== navamsa(b)) {
      notes.push(`${name}'s D9 sign changes during the birth day`);
    }
  }
  const [first, last] = [start.Moon.longitude, end.Moon.longitude].map((x) => Math.floor(x / NAKSHATRA_SPAN) % 27);
  if (first !== last) {
    notes.push(`The Moon changes nakshatra on the birth day, from ${NAKSHATRAS[first]} to ${NAKSHATRAS[last]}, so the dasha may be wrong`);
  }
  notes.push(`Dasha dates are estimates, since the Moon moves about ${Math.round(planets.Moon.speed)}° in a day`);
  return notes;
}

// birth: { date: Date (UTC instant), latitude, longitude, timezone, timeUnknown }
// With timeUnknown the date is local noon, and houses are counted from the Moon (Chandra Lagna).
export function buildChart(birth) {
  const raw = positions(birth.date, birth.latitude, birth.longitude);
  const asc = placement(birth.timeUnknown ? raw.planets.Moon.longitude : raw.ascendant);
  const sun = raw.planets.Sun.longitude;

  const planets = {};
  for (const name of PLANETS) {
    const { longitude, speed } = raw.planets[name];
    const p = placement(longitude);
    const retrograde = name === 'Rahu' || name === 'Ketu' ? true : speed < 0;
    const distance = separation(longitude, sun);
    planets[name] = {
      ...p,
      speed,
      retrograde,
      house: houseFrom(p.sign, asc.sign),
      dignity: dignity(name, p.sign, p.degree),
      combust: name !== 'Sun' && isCombust(name, distance, retrograde),
      sunDistance: distance,
      d9: navamsa(longitude),
      d10: dasamsa(longitude),
    };
  }

  const rules = lordsOf(asc.sign);
  const houses = [];
  for (let h = 1; h <= 12; h++) {
    const sign = (asc.sign + h - 1) % 12;
    const lord = SIGN_LORDS[sign];
    houses.push({
      house: h,
      sign,
      lord,
      lordHouse: planets[lord].house,
      planets: PLANETS.filter((p) => planets[p].house === h),
      aspectedBy: PLANETS.filter((p) => aspectedHouses(p, planets[p].house).includes(h)),
    });
  }

  const signs = Object.fromEntries(PLANETS.slice(0, 7).map((p) => [p, planets[p].sign]));
  signs.Ascendant = asc.sign;

  const atmakaraka = PLANETS.slice(0, 7).reduce((best, p) => (planets[p].degree > planets[best].degree ? p : best));

  const chart = {
    birth,
    timeUnknown: Boolean(birth.timeUnknown),
    ayanamsa: raw.ayanamsa,
    ascendant: birth.timeUnknown ? { ...asc, d9: null, d10: null } : { ...asc, d9: navamsa(raw.ascendant), d10: dasamsa(raw.ascendant) },
    planets,
    houses,
    rules,
    atmakaraka,
    ashtakavarga: ashtakavarga(signs),
    dasha: vimshottari(planets.Moon.longitude, birth.date),
    functional: birth.timeUnknown ? null : functionalRoles(asc.sign, rules),
  };
  chart.weekday = weekday(birth.date, birth.latitude, birth.longitude, birth.timezone);
  chart.uncertain = uncertain(chart);
  chart.cancelled = cancellations(chart);
  chart.yogas = yogas(chart);
  chart.manglik = manglik(chart);
  chart.afflictions = Object.fromEntries(PLANETS.map((p) => [p, afflictions(chart, p)]));
  return chart;
}

const JUPITER_GOOD_FROM_MOON = [2, 5, 7, 9, 11];
const SATURN_GOOD_FROM_MOON = [3, 6, 11];

export function transits(chart, date) {
  const raw = positions(date);
  const moonSign = chart.planets.Moon.sign;
  const now = {};
  for (const name of PLANETS) {
    const { longitude, speed } = raw.planets[name];
    const sign = Math.floor(longitude / 30);
    const conjunctions = PLANETS.filter((natal) => separation(longitude, chart.planets[natal].longitude) <= 5);
    if (!chart.timeUnknown && separation(longitude, chart.ascendant.longitude) <= 5) conjunctions.push('Ascendant');
    now[name] = {
      longitude,
      sign,
      nakshatra: Math.floor(longitude / NAKSHATRA_SPAN),
      retrograde: name === 'Rahu' || name === 'Ketu' ? true : speed < 0,
      fromLagna: houseFrom(sign, chart.ascendant.sign),
      fromMoon: houseFrom(sign, moonSign),
      sav: chart.ashtakavarga.sav[sign],
      conjunctions,
    };
  }

  const saturnFromMoon = now.Saturn.fromMoon;
  const sadeSati = { 12: 'rising', 1: 'peak', 2: 'setting' }[saturnFromMoon] || null;

  const touches = (planet, fromSign) => {
    const h = houseFrom(now[planet].sign, fromSign);
    return [h, ...aspectedHouses(planet, h)];
  };
  const doubleTransit = {};
  for (const [label, fromSign] of [['Lagna', chart.ascendant.sign], ['Moon', moonSign]]) {
    const jupiter = touches('Jupiter', fromSign);
    doubleTransit[label] = touches('Saturn', fromSign).filter((h) => jupiter.includes(h)).sort((a, b) => a - b);
  }

  return {
    date,
    planets: now,
    sadeSati,
    jupiterFavorable: JUPITER_GOOD_FROM_MOON.includes(now.Jupiter.fromMoon),
    saturnFavorable: SATURN_GOOD_FROM_MOON.includes(saturnFromMoon),
    doubleTransit,
    dasha: dashaAt(chart.dasha, date),
  };
}
