// The chart against Swiss Ephemeris (Lahiri, mean node) and the Vimshottari and ashtakavarga tables.
// The fixtures are made-up births, not real people.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildChart } from '../js/chart.js';

const fixtures = JSON.parse(readFileSync(new URL('./fixtures/charts.json', import.meta.url)));
const charts = fixtures.map((f) => [f, buildChart({ date: new Date(f.utc), latitude: f.latitude, longitude: f.longitude })]);

const arcminutes = (a, b) => Math.abs(((a - b + 540) % 360) - 180) * 60;
const DAY_MS = 86400000;

test('planets are within half an arcminute', () => {
  for (const [f, chart] of charts) {
    for (const [name, longitude] of Object.entries(f.planets)) {
      assert.ok(arcminutes(chart.planets[name].longitude, longitude) < 0.5, `${name} at ${f.utc}`);
    }
  }
});

test('the ascendant is within half an arcminute', () => {
  for (const [f, chart] of charts) {
    assert.ok(arcminutes(chart.ascendant.longitude, f.ascendant) < 0.5, f.utc);
  }
});

test('ashtakavarga points match and total 337', () => {
  for (const [f, chart] of charts) {
    assert.deepEqual(chart.ashtakavarga.sav, f.sav, f.utc);
    assert.equal(chart.ashtakavarga.sav.reduce((a, b) => a + b), 337);
  }
});

test('mahadashas start within two days', () => {
  for (const [f, chart] of charts) {
    f.mahadashas.forEach(([lord, start], i) => {
      const md = chart.dasha.mahadashas[i + 1];
      assert.equal(md.lord, lord, f.utc);
      assert.ok(Math.abs(md.start - new Date(start)) <= 2 * DAY_MS, `${lord} at ${f.utc}`);
    });
  }
});
