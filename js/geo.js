// Birthplace lookup (Open-Meteo geocoding) and local birth time to UTC.

const GEOCODER = 'https://geocoding-api.open-meteo.com/v1/search';

export async function searchPlaces(query, signal) {
  const url = `${GEOCODER}?name=${encodeURIComponent(query)}&count=6&language=en&format=json`;
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Place search failed (${response.status})`);
  const { results = [] } = await response.json();
  return results
    .filter((r) => r.timezone)
    .map((r) => ({
      label: [r.name, r.admin1, r.country].filter(Boolean).join(', '),
      latitude: r.latitude,
      longitude: r.longitude,
      timezone: r.timezone,
    }));
}

function offsetMinutes(utcMs, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(new Date(utcMs));
  const get = (type) => Number(parts.find((p) => p.type === type).value);
  const local = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((local - utcMs) / 60000);
}

// "1998-08-15", "19:45", "Asia/Kolkata" -> Date of the UTC instant.
export function localToUtc(date, time, timeZone) {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  let utc = wall - offsetMinutes(wall, timeZone) * 60000;
  utc = wall - offsetMinutes(utc, timeZone) * 60000;
  if (utc + offsetMinutes(utc, timeZone) * 60000 !== wall) {
    throw new RangeError('That time did not exist there, because the clocks moved forward. Please check the birth time.');
  }
  return new Date(utc);
}
