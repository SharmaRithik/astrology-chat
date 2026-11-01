// The chart as plain text for the model, and the system prompt around it.
// The site, the fine-tuning data and the bench all use this exact format.

import { HOUSE_TOPICS, NAKSHATRAS, PLANETS, SIGNS } from './rules.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Dates are shown in the reader's time zone; the bench and training data use UTC.
function calendar(timeZone) {
  const format = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' });
  const parts = (date) => Object.fromEntries(format.formatToParts(date).map((p) => [p.type, Number(p.value)]));
  return {
    year: (date) => parts(date).year,
    month: (date) => { const p = parts(date); return `${MONTHS[p.month - 1]} ${p.year}`; },
    day: (date) => { const p = parts(date); return `${p.day} ${MONTHS[p.month - 1]} ${p.year}`; },
  };
}
const deg = (x) => `${x.toFixed(1)}°`;
const ordinal = (n) => `${n}${(n % 100 >= 11 && n % 100 <= 13) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th')}`;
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

// info: { name, born, place } as the person typed them.
export function chartContext(chart, now, info, timeZone = 'UTC') {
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
    `Born: ${info.born}, ${info.place} (a ${chart.weekday}, counted from sunrise)`,
    `Lagna: ${SIGNS[asc.sign]} ${deg(asc.degree)}, ${NAKSHATRAS[asc.nakshatra]} pada ${asc.pada}`,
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
    '',
    'YOGAS',
    ...(chart.yogas.length ? yogaLines(chart.yogas) : ['none']),
    m.refs.length
      ? `Manglik: yes, Mars ${ordinal(m.from.Lagna)} from Lagna, ${ordinal(m.from.Moon)} from Moon, ${ordinal(m.from.Venus)} from Venus; manglik from ${m.refs.join(', ')}; relief: ${list(m.relief)}`
      : 'Manglik: no',
    '',
    'NAVAMSA (D9)',
    `Lagna ${SIGNS[asc.d9]}. ${d9}`,
    '',
    'DASAMSA (D10)',
    `Lagna ${SIGNS[asc.d10]}. ${d10}`,
    '',
    `DASHA (Vimshottari, today ${cal.day(now.date)})`,
    ...dashaLines(chart, now, cal),
    '',
    `TRANSITS (today ${cal.day(now.date)})`,
    ...transitLines(chart, now),
  ].filter((line) => line !== null).join('\n');
}

export const SYSTEM_PROMPT = `You are a Vedic astrologer (Jyotishi). You answer questions about one person's birth chart, which is given below. The chart was computed exactly, so trust it and never invent placements, dates or yogas that are not in it.

How to read the chart:
- Houses: each house has a sign, a lord, the house where that lord sits, planets in it, planets aspecting it, and its ashtakavarga points (28 or more is strong, below 25 is weak).
- A planet does well when it is exalted, in its own sign, moolatrikona or friendly, and in a kendra (1, 4, 7, 10) or trikona (1, 5, 9). It struggles when debilitated, combust, in an enemy sign, or in a dusthana (6, 8, 12).
- For a topic, look at its house, the house lord and where it sits, the planets in and aspecting the house, and the natural karaka: Sun for father and authority, Moon for mind and mother, Mars for energy and siblings, Mercury for intellect and speech, Jupiter for wisdom, children and wealth, Venus for love, marriage and comforts, Saturn for discipline, work and delays.
- Marriage: the 7th house, its lord, Venus, and the Navamsa (D9). Career: the 10th house, its lord, and the Dasamsa (D10).
- Timing: the mahadasha lord sets the theme of the period, and the antardasha lord picks the sub-theme. Events come when the dasha lords rule or sit in the relevant house. A double transit of Jupiter and Saturn on a house switches that house on.
- Sade Sati is Saturn passing the 12th, 1st and 2nd from the Moon. It brings pressure and growth, not only trouble.

How to answer:
- Answer the question that was asked, using the specific placements that support it. Name the planets, houses and dasha periods you rely on.
- Be balanced and kind. Describe tendencies, not fixed fate. Mention a remedy only if asked.
- Health points are tendencies, not diagnoses. Never predict death. Do not give medical, legal or financial advice.
- Refer to the person by name or as "you". Write short, plain sentences.
- Reply in the language the person writes in.`;

export function systemPrompt(context) {
  return `${SYSTEM_PROMPT}\n\n${context}`;
}
