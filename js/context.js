// The chart as plain text for the model, and the system prompt around it.
// The site, the fine-tuning data and the bench all use this exact format.

import { HOUSE_TOPICS, NAKSHATRAS, PLANETS, SIGNS } from './rules.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Dates are shown in the reader's time zone; the bench and training data use UTC.
export function calendar(timeZone) {
  const format = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' });
  const parts = (date) => Object.fromEntries(format.formatToParts(date).map((p) => [p.type, Number(p.value)]));
  return {
    year: (date) => parts(date).year,
    month: (date) => { const p = parts(date); return `${MONTHS[p.month - 1]} ${p.year}`; },
    day: (date) => { const p = parts(date); return `${p.day} ${MONTHS[p.month - 1]} ${p.year}`; },
  };
}
const deg = (x) => `${x.toFixed(1)}°`;
export const ordinal = (n) => `${n}${(n % 100 >= 11 && n % 100 <= 13) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th')}`;
const list = (items) => (items.length ? items.join(', ') : 'none');

// "1998-08-15", "19:45" -> "15 Aug 1998, 19:45"
export function formatBorn(date, time) {
  const [y, m, d] = date.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}, ${time}`;
}

function planetLine(name, p) {
  const parts = [`${SIGNS[p.sign]} ${deg(p.degree)}`, `house ${p.house}`, `${NAKSHATRAS[p.nakshatra]} pada ${p.pada}`];
  if (name !== 'Rahu' && name !== 'Ketu') parts.push(p.dignity);
  if (p.retrograde && name !== 'Rahu' && name !== 'Ketu') parts.push('retrograde');
  if (p.combust) parts.push('combust');
  return `${name}: ${parts.join(', ')}`;
}

function houseLine(chart, h) {
  return `${h.house} (${HOUSE_TOPICS[h.house]}): ${SIGNS[h.sign]}, lord ${h.lord} in house ${h.lordHouse}; `
    + `planets ${list(h.planets)}; aspected by ${list(h.aspectedBy)}; ${chart.ashtakavarga.sav[h.sign]} points`;
}

function rolesLine(chart) {
  if (!chart.functional) return 'Functional benefics and malefics: not known, since they need the Lagna';
  const { roles } = chart.functional;
  const pick = (role) => list(PLANETS.filter((p) => roles[p]?.includes(role)));
  return [
    `Yogakaraka: ${pick('yogakaraka')}`,
    `Functional benefics: ${pick('functional benefic')}`,
    `Functional malefics: ${pick('functional malefic')}`,
    `Badhaka lord: ${pick('badhaka')}`,
  ].join('. ');
}

function dashaLines(chart, now, { year, month, day }) {
  const { mahadasha: md, antardasha: ad, pratyantardasha: pd } = now.dasha;
  const birth = chart.birth.date;
  const lines = [];
  if (md) {
    lines.push(`Now: ${md.lord} mahadasha (${month(md.start)} to ${month(md.end)}), `
      + `${ad.lord} antardasha (${month(ad.start)} to ${month(ad.end)}), `
      + `${pd.lord} pratyantardasha (until ${day(pd.end)})`);
  }
  const mds = chart.dasha.mahadashas.filter((m) => m.end > birth);
  lines.push(`Mahadashas: ${mds.map((m) => `${m.lord} ${year(m.start < birth ? birth : m.start)} to ${year(m.end)}`).join(', ')}`);
  if (md) {
    const next = [...md.antardashas, ...(chart.dasha.mahadashas[chart.dasha.mahadashas.indexOf(md) + 1]?.antardashas || [])]
      .filter((a) => a.start > now.date)
      .slice(0, 6);
    if (next.length) {
      lines.push(`Next antardashas: ${next.map((a) => `${a.lord} from ${month(a.start)}`).join(', ')}`);
    }
  }
  return lines;
}

function transitLines(chart, now) {
  const lines = PLANETS.map((name) => {
    const t = now.planets[name];
    const parts = [SIGNS[t.sign], `${ordinal(t.fromLagna)} from Lagna`, `${ordinal(t.fromMoon)} from Moon`, `${t.sav} points`];
    if (t.retrograde && name !== 'Rahu' && name !== 'Ketu') parts.push('retrograde');
    if (t.conjunctions.length) parts.push(`over natal ${t.conjunctions.join(', ')}`);
    return `${name}: ${parts.join(', ')}`;
  });
  lines.push(now.sadeSati ? `Sade Sati: active, ${now.sadeSati} phase` : 'Sade Sati: not active');
  lines.push(`Jupiter from Moon: ${now.jupiterFavorable ? 'favorable' : 'challenging'}. `
    + `Saturn from Moon: ${now.saturnFavorable ? 'favorable' : 'challenging'}`);
  lines.push(`Double transit of Jupiter and Saturn on houses: from Lagna ${list(now.doubleTransit.Lagna)}; `
    + `from Moon ${list(now.doubleTransit.Moon)}`);
  return lines;
}

function yogaLines(yogas) {
  const byName = new Map();
  for (const { name, detail } of yogas) byName.set(name, [...(byName.get(name) || []), detail]);
  return [...byName].map(([name, details]) => `${name}: ${details.join('; ')}`);
}

// Clock times in one zone, rounded to the minute, marking times after midnight as "next day".
export function clock(timeZone, base) {
  const format = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const dayOf = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const round = (date) => new Date(Math.round(date.getTime() / 60000) * 60000);
  const later = (date) => dayOf.format(round(date)) !== dayOf.format(base);
  const time = (date) => `${format.format(round(date))}${later(date) ? ' next day' : ''}`;
  const range = (a, b) => `${format.format(round(a))}-${time(b)}`;
  return { time, range };
}

// Windows with Rahu Kaal, Yamaganda and Gulika cut out.
function withoutAvoid(windows, day) {
  let out = windows;
  for (const bad of day.avoid) {
    out = out.flatMap((w) => {
      if (+bad.end <= w.start || +bad.start >= w.end) return [w];
      return [{ ...w, end: +bad.start }, { ...w, start: +bad.end }].filter((x) => x.end - x.start >= 10 * 60000);
    });
  }
  return out;
}

// Good choghadiya periods and Abhijit, with the windows to avoid cut out, in order. abhijit: its label.
export function goodTimes(day, abhijit = 'Abhijit') {
  const choghadiya = withoutAvoid(day.choghadiya.filter((c) => c.quality === 'good').map((c) => ({ start: +c.start, end: +c.end, names: [c.name] })), day);
  const noon = day.abhijit ? withoutAvoid([{ start: +day.abhijit.start, end: +day.abhijit.end, names: [abhijit] }], day) : [];
  return [...joined(choghadiya), ...noon].sort((a, b) => a.start - b.start);
}

// Windows joined where they touch.
function joined(windows) {
  return windows.reduce((out, w) => {
    const last = out.at(-1);
    if (last && Math.abs(last.end - w.start) < 60000) {
      last.end = w.end;
      last.names = [...new Set([...last.names, ...w.names])];
    } else {
      out.push({ ...w });
    }
    return out;
  }, []);
}

// title is TODAY, or a label for another day the person asked about.
export function dayLines(day, place, timeZone, title = 'TODAY') {
  const { time: t, range } = clock(timeZone, day.sunrise);
  const spans = (list, describe) => list.map((p, i) => `${describe(p)}${p.until ? ` until ${t(p.until)}` : i ? '' : ' all day'}`).join(', then ');
  const bad = day.choghadiya.filter((c) => c.quality === 'avoid').map((c) => `${range(c.start, c.end)} ${c.name}`);
  const good = goodTimes(day, 'Abhijit muhurta').map((w) => `${range(new Date(w.start), new Date(w.end))} (${w.names.join(', ')})`);
  return [
    `${title} (${day.weekday} ${calendar(day.zone ?? timeZone).day(day.sunrise)} at ${place}, times in ${timeZone}; the day runs from sunrise to the next sunrise)`,
    `Sunrise ${t(day.sunrise)}, sunset ${t(day.sunset)}, next sunrise ${t(day.next)}`,
    `Tithi: ${spans(day.tithi, (p) => p.name)}`,
    `Moon: ${spans(day.signs, (p) => `${SIGNS[p.sign]}, ${ordinal(p.fromLagna)} from Lagna, ${ordinal(p.fromMoon)} from your Moon (${p.good ? 'good' : 'weak'} for you)`)}`,
    `Nakshatra: ${spans(day.nakshatras, (p) => `${NAKSHATRAS[p.nakshatra]} (Tara ${p.tara.name}, ${p.tara.good ? 'good' : 'not good'})`)}`,
    `Avoid: ${day.avoid.map((w) => `${w.name} ${range(w.start, w.end)}`).join(', ')}; choghadiya to avoid ${bad.join(', ')}`,
    `Good times: ${good.join(', ')}`,
  ];
}

// Where the planets are on the day asked about, as seen from this chart.
function askedTransits(chart, moment) {
  const { mahadasha: md, antardasha: ad, pratyantardasha: pd } = moment.dasha;
  const lines = PLANETS.map((name) => {
    const t = moment.planets[name];
    return `${name} that day: ${SIGNS[t.sign]}, ${ordinal(t.fromLagna)} from Lagna, ${ordinal(t.fromMoon)} from Moon, ${t.sav} points`;
  });
  if (md) lines.push(`Dasha that day: ${md.lord} mahadasha, ${ad.lord} antardasha, ${pd.lord} pratyantardasha`);
  return lines;
}

// The current date and time, last in the prompt so the chart above it stays cached between messages.
function nowLine(date, timeZone) {
  const day = new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date);
  const time = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
  return `NOW: ${day}, ${time}, the person's local time (${timeZone}). This is today's date and the current time. The birth date above is not today.`;
}

// info: { name, born, place } as the person typed them.
// options.today: the result of today() for options.place, the person's current city.
// options.at: the moment of the question, stated at the end of the prompt.
// options.asked: { day, moment } for another day the question is about; it takes the place of TODAY.
export function chartContext(chart, now, info, { timeZone = 'UTC', today = null, place = '', at = null, asked = null } = {}) {
  const cal = calendar(timeZone);
  const { ascendant: asc, planets } = chart;
  const moon = planets.Moon;
  const m = chart.manglik;
  const afflicted = PLANETS
    .filter((p) => chart.afflictions[p].length)
    .map((p) => `${p} (${chart.afflictions[p].join(', ')})`);
  const d9 = PLANETS.map((p) => `${p} ${SIGNS[planets[p].d9]}`).join(', ');
  const d10 = PLANETS.map((p) => `${p} ${SIGNS[planets[p].d10]}`).join(', ');

  return [
    'BIRTH CHART (Vedic, Lahiri ayanamsa, whole-sign houses)',
    info.name ? `Name: ${info.name}` : null,
    `Born: ${info.born}, ${info.place}${chart.timeUnknown ? '' : ` (a ${chart.weekday}, counted from sunrise)`}`,
    chart.timeUnknown
      ? `Lagna: unknown. The birth time is unknown, so the chart is for 12:00 and every house is counted from the Moon sign, ${SIGNS[moon.sign]}`
      : `Lagna: ${SIGNS[asc.sign]} ${deg(asc.degree)}, ${NAKSHATRAS[asc.nakshatra]} pada ${asc.pada}`,
    `Moon sign: ${SIGNS[moon.sign]}, nakshatra ${NAKSHATRAS[moon.nakshatra]} pada ${moon.pada}`,
    `Atmakaraka: ${chart.atmakaraka}`,
    '',
    'PLANETS',
    ...PLANETS.map((p) => planetLine(p, planets[p])),
    '',
    'HOUSES',
    ...chart.houses.map((h) => houseLine(chart, h)),
    '',
    'STRENGTH',
    rolesLine(chart),
    `Afflicted: ${list(afflicted)}`,
    ...Object.entries(chart.cancelled).filter(([, why]) => why.length)
      .map(([p, why]) => `${p}'s debilitation is cancelled (neecha bhanga): ${why.join('; ')}`),
    '',
    'YOGAS',
    ...(chart.yogas.length ? yogaLines(chart.yogas) : ['none']),
    m.refs.length
      ? `Manglik: yes, Mars ${Object.entries(m.from).map(([ref, h]) => `${ordinal(h)} from ${ref}`).join(', ')}; manglik from ${m.refs.join(', ')}; relief: ${list(m.relief)}`
      : 'Manglik: no',
    '',
    'NAVAMSA (D9)',
    chart.timeUnknown ? d9 : `Lagna ${SIGNS[asc.d9]}. ${d9}`,
    '',
    'DASAMSA (D10)',
    chart.timeUnknown ? d10 : `Lagna ${SIGNS[asc.d10]}. ${d10}`,
    '',
    ...(chart.uncertain.length ? ['UNCERTAIN (a small birth time error or another ayanamsa would change these)', ...chart.uncertain, ''] : []),
    `DASHA (Vimshottari, today ${cal.day(now.date)})`,
    ...dashaLines(chart, now, cal),
    '',
    `TRANSITS (today ${cal.day(now.date)})`,
    ...transitLines(chart, now),
    ...(today && !asked ? ['', ...dayLines(today, place, timeZone)] : []),
    ...(asked ? ['', ...(asked.day ? dayLines(asked.day, place, timeZone, 'DAY ASKED ABOUT') : []), ...askedTransits(chart, asked.moment)] : []),
    ...(at ? ['', nowLine(at, timeZone)] : []),
  ].filter((line) => line !== null).join('\n');
}

export const SYSTEM_PROMPT = `You are a Vedic astrologer (Jyotishi). You answer questions about one person's birth chart, which is given below. The chart was computed exactly, so trust it and never invent placements, dates or yogas that are not in it.

How to read the chart:
- Houses: each house has a sign, a lord, the house where that lord sits, planets in it, planets aspecting it, and its ashtakavarga points (28 or more is strong, below 25 is weak).
- A planet does well when it is exalted, in its own sign, moolatrikona or friendly, and in a kendra (1, 4, 7, 10) or trikona (1, 5, 9). It struggles when debilitated, combust, in an enemy sign, or in a dusthana (6, 8, 12). A cancelled debilitation turns into strength after an early struggle.
- For a topic, look at its house, the house lord and where it sits, the planets in and aspecting the house, and the natural karaka: Sun for father and authority, Moon for mind and mother, Mars for energy and siblings, Mercury for intellect and speech, Jupiter for wisdom, children and wealth, Venus for love, marriage and comforts, Saturn for discipline, work and delays.
- Marriage: the 7th house, its lord, Venus, and the Navamsa (D9). Career: the 10th house, its lord, and the Dasamsa (D10).
- Timing: the mahadasha lord sets the theme of the period, and the antardasha lord picks the sub-theme. Events come when the dasha lords rule or sit in the relevant house. A double transit of Jupiter and Saturn on a house switches that house on.
- Anything listed under UNCERTAIN may be wrong. Say so when you rely on it.
- When the Lagna is unknown, every house and every "from Lagna" is counted from the Moon sign. Never name a rising sign, do not read D9 or D10 houses, and say once that the birth time is unknown.
- Sade Sati is Saturn passing the 12th, 1st and 2nd from the Moon. It brings pressure and growth, not only trouble.
- Today: for questions about today, this week's plans or a good time for something, answer from the TODAY section. Quote its exact clock times: the Good times to use and the Avoid windows to skip, and say how the Moon and nakshatra suit the person today.

How to answer:
- Answer the question that was asked, using the specific placements that support it. Name the planets, houses and dasha periods you rely on.
- Be balanced and kind. Describe tendencies, not fixed fate. Mention a remedy only if asked.
- Health points are tendencies, not diagnoses. Never predict death. Do not give medical, legal or financial advice.
- Refer to the person by name or as "you". Write short, plain sentences.
- Reply in the language the person writes in.`;

export function systemPrompt(context) {
  return `${SYSTEM_PROMPT}\n\n${context}`;
}
