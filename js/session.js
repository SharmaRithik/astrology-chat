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

// details: { name, date, time, place, here }, where place is the birthplace and here the current city.
// Dates and times are shown in the device's time zone; the city sets sunrise and the windows built on it.
export function session(details, now = new Date(), timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const { name, date, time, place, here = place } = details;
  const chart = buildChart({
    date: localToUtc(date, time, place.timezone),
    latitude: place.latitude,
    longitude: place.longitude,
  });
  const moment = transits(chart, now);
  const day = today(chart, dayFor(now, here, timeZone), here);
  const context = chartContext(chart, moment, { name, born: formatBorn(date, time), place: place.label }, {
    timeZone,
    today: day,
    place: here.label,
    at: now,
  });
  return { chart, now: moment, day, system: systemPrompt(context) };
}
