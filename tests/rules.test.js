// Yogas and strength rules, checked on the made-up births in the chart fixtures.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildChart } from '../js/chart.js';
import { DUSTHANAS } from '../js/rules.js';

const fixtures = JSON.parse(readFileSync(new URL('./fixtures/charts.json', import.meta.url)));
const charts = fixtures.map((f) => buildChart({ date: new Date(f.utc), latitude: f.latitude, longitude: f.longitude }));

const yogas = (chart, name) => chart.yogas.filter((y) => y.name === name);
const lords = (detail) => [...detail.matchAll(/lord (\w+)/g)].map((m) => m[1]);

test('a Raja yoga joins two strong planets', () => {
  for (const chart of charts) {
    for (const yoga of [...yogas(chart, 'Raja'), ...yogas(chart, 'Dharma-Karma Adhipati')]) {
      const [a, b] = lords(yoga.detail);
      assert.notEqual(a, b);
      for (const p of [a, b].map((name) => chart.planets[name])) {
        assert.ok(p.dignity !== 'debilitated' && !p.combust && !DUSTHANAS.includes(p.house), yoga.detail);
      }
    }
  }
});

test('Raja yoga is not in every chart', () => {
  const having = charts.filter((chart) => yogas(chart, 'Raja').length).length;
  assert.ok(having > 0 && having < charts.length * 0.75, `${having} of ${charts.length}`);
});
