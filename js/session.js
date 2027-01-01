// A conversation's chart and system prompt, rebuilt for the current moment so "today" stays current.

import { buildChart, transits } from './chart.js';
import { chartContext, formatBorn, systemPrompt } from './context.js';
import { localToUtc } from './geo.js';
import { today } from './today.js';

// The panchang day of a calendar date: the one that begins at that date's sunrise in the current city.
const noonOf = (date, here, timeZone) => localToUtc(date, '12:00', here.timezone ?? timeZone);

export function dayOn(chart, date, here, timeZone) {
  const noon = noonOf(date, here, timeZone);
  return { date, day: today(chart, noon, here), moment: transits(chart, noon) };
}

// details: { name, date, time, place, here }, where place is the birthplace and here the current city.
// Dates and times are shown in the device's time zone; the city sets sunrise and the windows built on it.
// asked: a 'YYYY-MM-DD' date other than today that the question is about, or null.
export function session(details, now = new Date(), timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone, asked = null) {
  const { name, date, time, timeUnknown = false, place, here = place } = details;
  const chart = buildChart({
    date: localToUtc(date, timeUnknown ? '12:00' : time, place.timezone),
    latitude: place.latitude,
    longitude: place.longitude,
    timezone: place.timezone,
    timeUnknown,
  });
  const moment = transits(chart, now);
  // Today is the device's calendar date, even before sunrise.
  const day = today(chart, noonOf(new Intl.DateTimeFormat('en-CA', { timeZone }).format(now), here, timeZone), here);
  const other = asked ? dayOn(chart, asked, here, timeZone) : null;
  const context = chartContext(chart, moment, { name, born: formatBorn(date, timeUnknown ? 'time unknown' : time), place: place.label }, {
    timeZone,
    today: day,
    place: here.label,
    at: now,
    asked: other,
  });
  return { chart, now: moment, day, asked: other, here, system: systemPrompt(context) };
}
