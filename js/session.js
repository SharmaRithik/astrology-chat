// A conversation's chart and system prompt, rebuilt for the current moment so "today" stays current.

import { buildChart, transits } from './chart.js';
import { chartContext, formatBorn, systemPrompt } from './context.js';
import { sunrises } from './ephemeris.js';
import { localToUtc } from './geo.js';
import { today } from './today.js';

// Before sunrise, "today" means the calendar date, so use the panchang day that begins at this morning's sunrise.
function dayFor(now, here, timeZone) {
  const sun = sunrises(now, here.latitude, here.longitude);
  const date = new Intl.DateTimeFormat('en-CA', { timeZone });
  return sun && date.format(sun.next) === date.format(now) ? new Date(sun.next.getTime() + 60000) : now;
}

// The panchang day of a calendar date, taken at its local noon.
export function dayOn(chart, date, here, timeZone) {
  const noon = localToUtc(date, '12:00', timeZone);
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
  const day = today(chart, dayFor(now, here, timeZone), here);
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
