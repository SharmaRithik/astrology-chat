// A day's report built in code and shown before the model's explanation, so its times and placements are exact.

import { calendar, clock, goodTimes, ordinal } from './context.js';
import { NAKSHATRAS, PLANETS, SIGNS } from './rules.js';

// Good transit houses counted from the natal Moon (gochara). A planet reads Good in one of these on a sign with
// 25 or more ashtakavarga points, Tough outside them on a sign with fewer than 28, and Mixed otherwise.
const GOCHARA = {
  Sun: [3, 6, 10, 11], Moon: [1, 3, 6, 7, 10, 11], Mars: [3, 6, 11], Mercury: [2, 4, 6, 8, 10, 11],
  Jupiter: [2, 5, 7, 9, 11], Venus: [1, 2, 3, 4, 5, 8, 9, 11, 12], Saturn: [3, 6, 11], Rahu: [3, 6, 11], Ketu: [3, 6, 11],
};

export function tone(name, t) {
  if (GOCHARA[name].includes(t.fromMoon)) return t.sav >= 25 ? 'Good' : 'Mixed';
  return t.sav >= 28 ? 'Mixed' : 'Tough';
}

const NODES = ['Rahu', 'Ketu'];

// view: { day, moment } for one date, from session(); place: the current city's name.
// timeUnknown: the birth time is unknown, so there is no Lagna to count from.
export function dayReport({ day, moment }, place, timeZone, timeUnknown = false) {
  const { time: t, range } = clock(timeZone, day.sunrise);
  const spans = (list, describe) => list.map((p, i) => `${describe(p)}${p.until ? ` until ${t(p.until)}` : i ? '' : ' all day'}`).join(', then ');
  const good = goodTimes(day).map((w) => `${range(new Date(w.start), new Date(w.end))} (${w.names.join(', ')})`);
  const avoid = day.avoid.map((w) => `${w.name} ${range(w.start, w.end)}`);
  const { mahadasha: md, antardasha: ad, pratyantardasha: pd } = moment.dasha;
  const over = PLANETS.filter((p) => p !== 'Moon' && moment.planets[p].conjunctions.length)
    .map((p) => `${p} over your natal ${moment.planets[p].conjunctions.join(', ')}`);

  const rows = PLANETS.filter((p) => p !== 'Moon').map((name) => {
    const x = moment.planets[name];
    const retro = x.retrograde && !NODES.includes(name) ? ' (R)' : '';
    return `| ${name} | ${SIGNS[x.sign]}${retro} |${timeUnknown ? '' : ` ${x.fromLagna} |`} ${x.fromMoon} | ${x.sav} | ${tone(name, x)} |`;
  });

  return [
    `#### ${day.weekday}, ${calendar(day.zone ?? timeZone).day(day.sunrise)} · ${place}`,
    '',
    [`Sunrise ${t(day.sunrise)}`, `Sunset ${t(day.sunset)}`, md && `Dasha ${md.lord} / ${ad.lord} / ${pd.lord}`].filter(Boolean).join(' · '),
    ...(day.zone && day.zone !== timeZone ? ['', `_Times are in your device's time zone, ${timeZone}, not ${day.zone}._`] : []),
    '',
    `- **Good times:** ${good.join(' · ') || 'none'}`,
    `- **Avoid:** ${avoid.join(' · ')}`,
    `- **Tithi:** ${spans(day.tithi, (p) => p.name)}`,
    `- **Moon:** ${spans(day.signs, (p) => `${SIGNS[p.sign]}, ${ordinal(p.fromMoon)} from your Moon (${p.good ? 'good' : 'weak'})`)}`,
    `- **Nakshatra:** ${spans(day.nakshatras, (p) => `${NAKSHATRAS[p.nakshatra]} (Tara ${p.tara.name}, ${p.tara.good ? 'good' : 'not good'})`)}`,
    ...(over.length ? [`- **Transits:** ${over.join(' · ')}`] : []),
    '',
    `| Planet | Sign |${timeUnknown ? '' : ' From Lagna |'} From Moon | Points | For you |`,
    `|---|---|${timeUnknown ? '' : '--:|'}--:|--:|---|`,
    ...rows,
    '',
    '',
  ].join('\n');
}
