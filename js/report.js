// A day's report built in code and shown before the model's reply, so its times and placements are exact: a short
// summary for anyone, and the full panchang for those who ask for the details.

import { calendar, clock, goodTimes, ordinal } from './context.js';
import { localToUtc } from './geo.js';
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

// The Moon's sign and nakshatra at midday, which stand for the day.
export function midday(day) {
  const noon = new Date((+day.sunrise + +day.sunset) / 2);
  const at = (list) => list.findLast((p) => p.from <= noon) ?? list[0];
  return { moon: at(day.signs), star: at(day.nakshatras) };
}

// How the day looks for the person: the Moon and its nakshatra both good for them, one or neither.
export function dayVerdict(day) {
  const { moon, star } = midday(day);
  return ['quiet', 'mixed', 'good'][[moon.good, star.tara.good].filter(Boolean).length];
}

export const VERDICTS = {
  good: 'A good day. A fine time to get things moving.',
  mixed: 'A mixed day. Take things at a steady pace and leave room for changes.',
  quiet: 'A quiet day. Better for routine work than big decisions.',
};

// Good times after this local hour are left out of the summary, since most people are asleep.
const LATEST = '22:00';

// The last line of a summary, which also marks where it ends.
export const DETAILS_HINT = '_Say "show details" for the full panchang._';

// The day's calendar date in the time zone, for reading a clock time on it.
const dateOf = (day, timeZone) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(day.sunrise);

// The good times, ending by 22:00, with overlapping windows, such as Abhijit inside a good choghadiya, read as one.
function bestWindows(day, timeZone) {
  const latest = +localToUtc(dateOf(day, timeZone), LATEST, timeZone);
  return goodTimes(day).filter((w) => w.start < latest).reduce((out, w) => {
    const last = out.at(-1);
    const end = Math.min(w.end, latest);
    if (last && w.start <= last.end + 60000) last.end = Math.max(last.end, end);
    else out.push({ start: w.start, end });
    return out;
  }, []);
}

// Whether a clock time ('HH:MM') on the day is one of its best times, one to avoid or neither, and for a time that
// is not among the best, the two best windows nearest to it. kind is 'missing' for a time the clocks skipped.
export function checkTime(day, time, timeZone) {
  let at;
  try {
    at = +localToUtc(dateOf(day, timeZone), time, timeZone);
  } catch {
    return { at: null, kind: 'missing', window: null, nearest: [] };
  }
  // Windows are shown to the minute, so they are compared at the minute: 10:42 is inside 10:42-11:57.
  const minute = (d) => Math.round(+d / 60000) * 60000;
  const inside = (w) => at >= minute(w.start) && at < minute(w.end);
  const best = bestWindows(day, timeZone);
  const bad = day.avoid.find(inside);
  const good = best.find(inside);
  const distance = (w) => Math.max(+w.start - at, at - +w.end, 0);
  const nearest = good ? [] : [...best].sort((a, b) => distance(a) - distance(b)).slice(0, 2).sort((a, b) => a.start - b.start);
  return { at: new Date(at), kind: bad ? 'avoid' : good ? 'good' : 'neutral', window: bad ?? good ?? null, nearest };
}

// view: { day } for one date, from session(); place: the current city's name; time: a clock time the question asks
// about, or null.
export function daySummary({ day }, place, timeZone, time = null) {
  const { time: t, range } = clock(timeZone, day.sunrise);
  const span = (w) => range(new Date(w.start), new Date(w.end));
  const best = bestWindows(day, timeZone).map(span);
  const avoid = [...day.avoid].sort((a, b) => a.start - b.start).map((w) => range(w.start, w.end));
  const check = time && checkTime(day, time, timeZone);
  const better = check?.nearest.length ? ` Better: ${check.nearest.map(span).join(' or ')}.` : '';
  let answer = '';
  if (check?.kind === 'avoid') answer = `**${t(check.at)} falls in a less favorable time (${span(check.window)}).**${better}`;
  if (check?.kind === 'good') answer = `**${t(check.at)} is one of the day's best times (${span(check.window)}).**`;
  if (check?.kind === 'missing') answer = `**${time} does not happen on this day, because the clocks move forward then.**`;
  if (check?.kind === 'neutral') answer = `**${t(check.at)} is neither one of the best times nor one to avoid.**${better}`;
  return [
    `#### ${day.weekday}, ${calendar(day.zone ?? timeZone).day(day.sunrise)} · ${place}`,
    '',
    ...(answer ? [answer, ''] : []),
    `**${VERDICTS[dayVerdict(day)]}**`,
    '',
    `- **Best times:** ${best.join(' · ') || 'none today'}`,
    `- **Less favorable times:** ${avoid.join(' · ')}`,
    ...(day.zone && day.zone !== timeZone ? ['', `_Times are in your device's time zone, ${timeZone}, not ${day.zone}._`] : []),
    '',
    DETAILS_HINT,
    '',
    '',
  ].join('\n');
}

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
