// A day's timings against Swiss Ephemeris, and the weekday tables behind Rahu Kaal and choghadiya.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildChart } from '../js/chart.js';
import { today } from '../js/today.js';

const fixtures = JSON.parse(readFileSync(new URL('./fixtures/days.json', import.meta.url)));
const chart = buildChart({ date: new Date('1990-06-15T03:00:00Z'), latitude: 28.6139, longitude: 77.209 });
const days = fixtures.map((f) => [f, today(chart, new Date(f.at), f)]);

const TWO_MINUTES = 120000;
const near = (a, b) => Math.abs(new Date(a) - new Date(b)) <= TWO_MINUTES;

test('sunrise, sunset and weekday', () => {
  for (const [f, day] of days) {
    assert.ok(near(day.sunrise, f.sunrise) && near(day.sunset, f.sunset) && near(day.next, f.next), `${f.city} ${f.at}`);
    assert.equal(day.weekday, f.weekday, `${f.city} ${f.at}`);
  }
});

test('tithi and nakshatra change at the right minute', () => {
  for (const [f, day] of days) {
    const pairs = [[day.tithi.map((p) => [p.index % 30, p.from]), f.tithi], [day.nakshatras.map((p) => [p.nakshatra, p.from]), f.nakshatra]];
    for (const [got, want] of pairs) {
      assert.deepEqual(got.map(([index]) => index), want.map(([index]) => index), `${f.city} ${f.at}`);
      got.forEach(([, from], i) => assert.ok(near(from, want[i][1]), `${f.city} ${f.at}`));
    }
  }
});

test('Rahu Kaal is the right eighth of the day', () => {
  const eighth = { Sunday: 8, Monday: 2, Tuesday: 7, Wednesday: 5, Thursday: 6, Friday: 4, Saturday: 3 };
  for (const [f, day] of days) {
    const part = (day.sunset - day.sunrise) / 8;
    const rahu = day.avoid.find((w) => w.name === 'Rahu Kaal');
    assert.equal(Math.round((rahu.start - day.sunrise) / part) + 1, eighth[day.weekday], `${f.city} ${f.at}`);
  }
});

test('the first choghadiya follows the weekday', () => {
  const first = { Sunday: 'Udveg', Monday: 'Amrit', Tuesday: 'Rog', Wednesday: 'Labh', Thursday: 'Shubh', Friday: 'Char', Saturday: 'Kaal' };
  for (const [, day] of days) {
    assert.equal(day.choghadiya[0].name, first[day.weekday]);
    assert.equal(day.choghadiya.length, 16);
  }
});

test('there is no Abhijit muhurta on a Wednesday', () => {
  for (const [, day] of days) assert.equal(day.abhijit === null, day.weekday === 'Wednesday');
});

test('the weekday follows the time zone, not the longitude', () => {
  const apia = { latitude: -13.83, longitude: -171.76, timezone: 'Pacific/Apia' };
  const kiritimati = { latitude: 1.87, longitude: -157.4, timezone: 'Pacific/Kiritimati' };
  assert.equal(today(chart, new Date('2026-12-31T23:00:00Z'), apia).weekday, 'Friday');
  assert.equal(today(chart, new Date('2026-12-31T22:00:00Z'), kiritimati).weekday, 'Friday');
});
