// A conversation's chart and system prompt, rebuilt for the current moment so "today" stays current.

import { buildChart, transits } from './chart.js';
import { chartContext, formatBorn, systemPrompt } from './context.js';
import { localToUtc } from './geo.js';
import { today } from './today.js';

// details: { name, date, time, place, here }, where place is the birthplace and here the current city.
export function session(details, now = new Date()) {
  const { name, date, time, place, here = place } = details;
  const chart = buildChart({
    date: localToUtc(date, time, place.timezone),
    latitude: place.latitude,
    longitude: place.longitude,
  });
  const moment = transits(chart, now);
  const day = today(chart, now, here);
  const context = chartContext(chart, moment, { name, born: formatBorn(date, time), place: place.label }, {
    timeZone: here.timezone,
    today: day,
    place: here.label,
  });
  return { chart, now: moment, day, system: systemPrompt(context) };
}
