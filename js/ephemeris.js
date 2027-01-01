// Sidereal (Lahiri) positions of the nine grahas and the ascendant.
// Matches Swiss Ephemeris: apparent positions, mean lunar node, Lahiri ayanamsa.

import * as Astronomy from 'astronomy-engine';

const BODIES = {
  Sun: Astronomy.Body.Sun,
  Moon: Astronomy.Body.Moon,
  Mars: Astronomy.Body.Mars,
  Mercury: Astronomy.Body.Mercury,
  Jupiter: Astronomy.Body.Jupiter,
  Venus: Astronomy.Body.Venus,
  Saturn: Astronomy.Body.Saturn,
};

const LAHIRI_J2000 = 23.8570923752;
const DEG = Math.PI / 180;

const norm = (deg) => ((deg % 360) + 360) % 360;

function centuries(time) {
  return time.tt / 36525;
}

// IAU 2006 general precession in longitude, in degrees.
function precession(T) {
  const arcsec = 5028.796195 * T + 1.1054348 * T ** 2 + 0.00007964 * T ** 3
    - 0.000023857 * T ** 4 - 0.0000000383 * T ** 5;
  return arcsec / 3600;
}

export function ayanamsa(time) {
  return LAHIRI_J2000 + precession(centuries(time));
}

// Shift from the true equinox of date to the Lahiri zero point.
function siderealShift(time) {
  return ayanamsa(time) + Astronomy.e_tilt(time).dpsi / 3600;
}

function tropical(name, time) {
  if (name === 'Moon') return Astronomy.EclipticGeoMoon(time).lon;
  return Astronomy.Ecliptic(Astronomy.GeoVector(BODIES[name], time, true)).elon;
}

function meanNode(time) {
  const T = centuries(time);
  return norm(125.0445479 - 1934.1362891 * T + 0.0020754 * T ** 2
    + T ** 3 / 467441 - T ** 4 / 60616000);
}

function siderealLongitude(name, time) {
  if (name === 'Rahu') return norm(meanNode(time) - ayanamsa(time));
  if (name === 'Ketu') return norm(meanNode(time) - ayanamsa(time) + 180);
  return norm(tropical(name, time) - siderealShift(time));
}

function speed(name, time) {
  const step = 0.01;
  const before = siderealLongitude(name, time.AddDays(-step));
  const after = siderealLongitude(name, time.AddDays(step));
  const delta = ((after - before + 540) % 360) - 180;
  return delta / (2 * step);
}

function ascendant(time, latitude, longitude) {
  const tilt = Astronomy.e_tilt(time);
  const ramc = norm(Astronomy.SiderealTime(time) * 15 + longitude) * DEG;
  const eps = tilt.tobl * DEG;
  const phi = latitude * DEG;
  const asc = Math.atan2(Math.cos(ramc), -(Math.sin(ramc) * Math.cos(eps) + Math.tan(phi) * Math.sin(eps)));
  return norm(asc / DEG - siderealShift(time));
}

// The ascendant alone at a JS Date, for finding when it changes sign.
export function ascendantAt(date, latitude, longitude) {
  return ascendant(Astronomy.MakeTime(date), latitude, longitude);
}

// One body's sidereal longitude at a JS Date, for searches that step through time.
export function longitude(name, date) {
  return siderealLongitude(name, Astronomy.MakeTime(date));
}

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// The sunrise that opened the Vedic day containing `date`, and the next one; null in polar day or night.
export function sunrises(date, latitude, longitude) {
  const observer = new Astronomy.Observer(latitude, longitude, 0);
  let sunrise = null;
  let rise = Astronomy.SearchRiseSet(Astronomy.Body.Sun, observer, +1, Astronomy.MakeTime(date).AddDays(-1.5), 2);
  while (rise && rise.date <= date) {
    sunrise = rise;
    rise = Astronomy.SearchRiseSet(Astronomy.Body.Sun, observer, +1, rise.AddDays(0.01), 2);
  }
  if (!sunrise || !rise) return null;
  const sunset = Astronomy.SearchRiseSet(Astronomy.Body.Sun, observer, -1, sunrise, 1);
  return { sunrise: sunrise.date, sunset: sunset?.date ?? null, next: rise.date };
}

// The weekday (0 is Sunday) of a moment at a place: by its time zone, else by local mean time.
export function dayIndex(date, longitude, timeZone) {
  if (timeZone) {
    const name = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'long' }).format(date);
    return WEEKDAYS.indexOf(name);
  }
  return new Date(date.getTime() + (longitude / 15) * 3600000).getUTCDay();
}

// The Vedic weekday (vara) runs from one sunrise to the next.
export function weekday(date, latitude, longitude, timeZone) {
  const start = sunrises(date, latitude, longitude)?.sunrise ?? date;
  return WEEKDAYS[dayIndex(start, longitude, timeZone)];
}

// date: a JS Date in UTC. Returns longitudes in degrees and daily speeds.
export function positions(date, latitude, longitude) {
  const time = Astronomy.MakeTime(date);
  const planets = {};
  for (const name of [...Object.keys(BODIES), 'Rahu', 'Ketu']) {
    planets[name] = { longitude: siderealLongitude(name, time), speed: speed(name, time) };
  }
  const result = { planets, ayanamsa: ayanamsa(time) };
  if (latitude !== undefined) result.ascendant = ascendant(time, latitude, longitude);
  return result;
}
