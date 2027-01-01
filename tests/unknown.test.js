// A chart for a birth time that is not known: a Moon chart for local noon.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { transits } from '../js/chart.js';
import { session } from '../js/session.js';

const ZONE = 'Asia/Kolkata';
const NOW = new Date('2026-12-29T06:00:00Z');
const delhi = { label: 'New Delhi, India', latitude: 28.6139, longitude: 77.209, timezone: ZONE };
const s = session({ name: '', date: '1990-06-15', time: '', timeUnknown: true, place: delhi, here: delhi }, NOW, ZONE);
const { chart } = s;

test('houses are counted from the Moon', () => {
  assert.equal(chart.timeUnknown, true);
  assert.equal(chart.ascendant.sign, chart.planets.Moon.sign);
  assert.equal(chart.planets.Moon.house, 1);
  assert.equal(chart.ascendant.d9, null);
});

test('nothing that needs the Lagna is claimed', () => {
  assert.equal(chart.functional, null);
  assert.ok(!('Lagna' in chart.manglik.from));
  const lagnaYogas = ['Raja', 'Dhana', 'Lakshmi', 'Harsha', 'Sarala', 'Vimala', 'Saraswati', 'Ruchaka', 'Bhadra', 'Hamsa', 'Malavya', 'Shasha', 'Daridra'];
  assert.ok(chart.yogas.every((y) => !lagnaYogas.includes(y.name)));
});

test('the prompt says the time is unknown and lists what the day leaves open', () => {
  assert.match(s.system, /^Born: 15 Jun 1990, time unknown/m);
  assert.match(s.system, /^Lagna: unknown\./m);
  assert.doesNotMatch(s.system, /^Lagna (?!unknown)\w+\. /m);
  assert.match(s.system, /Dasha dates are estimates/);
  assert.match(s.system, /The Moon changes nakshatra on the birth day|Moon's D9 sign changes during the birth day/);
});

test('a timed chart is unchanged', () => {
  const timed = session({ name: '', date: '1990-06-15', time: '08:30', place: delhi, here: delhi }, NOW, ZONE);
  assert.equal(timed.chart.timeUnknown, false);
  assert.match(timed.system, /^Lagna: \w+ [\d.]+°/m);
  assert.ok(timed.chart.functional);
});

test('transits are never over an Ascendant', () => {
  let overMoon = 0;
  for (let day = 0; day < 30; day++) {
    const now = transits(chart, new Date(NOW.getTime() + day * 86400000));
    for (const p of Object.values(now.planets)) {
      assert.ok(!p.conjunctions.includes('Ascendant'));
      if (p.conjunctions.includes('Moon')) overMoon += 1;
    }
  }
  assert.ok(overMoon > 0);
});
