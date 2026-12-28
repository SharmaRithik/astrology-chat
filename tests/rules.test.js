// Yogas and strength rules, checked on the made-up births in the chart fixtures.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildChart, dignity } from '../js/chart.js';
import { DUSTHANAS, FUNCTIONAL, KENDRAS, PLANETS, SIGNS, SIGN_LORDS, TRIKONAS } from '../js/rules.js';

const fixtures = JSON.parse(readFileSync(new URL('./fixtures/charts.json', import.meta.url)));
const charts = fixtures.map((f) => buildChart({ date: new Date(f.utc), latitude: f.latitude, longitude: f.longitude }));

const yogas = (chart, name) => chart.yogas.filter((y) => y.name === name);
const lords = (detail) => [...detail.matchAll(/lord (\w+)/g)].map((m) => m[1]);

test('a Raja yoga joins two strong planets', () => {
  for (const chart of charts) {
    for (const yoga of [...yogas(chart, 'Raja'), ...yogas(chart, 'Dharma-Karma Adhipati')]) {
      const [a, b] = lords(yoga.detail);
      assert.notEqual(a, b);
      for (const name of [a, b]) {
        const p = chart.planets[name];
        const fallen = p.dignity === 'debilitated' && !chart.cancelled[name].length;
        assert.ok(!fallen && !p.combust && !DUSTHANAS.includes(p.house), yoga.detail);
      }
    }
  }
});

test('Raja yoga is not in every chart', () => {
  const having = charts.filter((chart) => yogas(chart, 'Raja').length).length;
  assert.ok(having > 0 && having < charts.length * 0.75, `${having} of ${charts.length}`);
});

test('Lakshmi yoga needs the 9th lord in its own or exalted sign in a kendra or trikona', () => {
  for (const chart of charts) {
    const ninth = chart.planets[SIGN_LORDS[(chart.ascendant.sign + 8) % 12]];
    const formed = ['exalted', 'own sign', 'moolatrikona'].includes(ninth.dignity) && [...KENDRAS, ...TRIKONAS].includes(ninth.house);
    if (yogas(chart, 'Lakshmi').length) assert.ok(formed);
  }
});

test('functional benefics and malefics follow Parashara, with the Lagna lord benefic', () => {
  for (const chart of charts) {
    const lagna = chart.ascendant.sign;
    const [benefics, malefics] = FUNCTIONAL[SIGNS[lagna]];
    for (const planet of PLANETS.slice(0, 7)) {
      const roles = chart.functional.roles[planet];
      const lagnaLord = SIGN_LORDS[lagna] === planet;
      assert.equal(roles.includes('functional benefic'), lagnaLord || benefics.includes(planet));
      assert.equal(roles.includes('functional malefic'), !lagnaLord && malefics.includes(planet));
    }
  }
});

test('every Lagna has its table and no planet is on both sides', () => {
  assert.deepEqual(Object.keys(FUNCTIONAL), SIGNS);
  for (const [benefics, malefics] of Object.values(FUNCTIONAL)) {
    assert.ok(benefics.every((planet) => !malefics.includes(planet)));
  }
});

test('a cancelled debilitation is marked and does not block a yoga', () => {
  let cancelled = 0;
  for (const chart of charts) {
    for (const planet of PLANETS.slice(0, 7)) {
      const debilitated = chart.planets[planet].dignity === 'debilitated';
      assert.equal(planet in chart.cancelled, debilitated);
      if (!debilitated) continue;
      const expected = chart.cancelled[planet].length ? 'debilitated but cancelled' : 'debilitated';
      assert.ok(chart.afflictions[planet].includes(expected));
      cancelled += chart.cancelled[planet].length ? 1 : 0;
    }
  }
  assert.ok(cancelled > 0);
});

test('Vipareeta Raja Yogas form when a dusthana lord sits in a dusthana', () => {
  for (const chart of charts) {
    for (const [house, name] of [[6, 'Harsha'], [8, 'Sarala'], [12, 'Vimala']]) {
      const lord = chart.planets[SIGN_LORDS[(chart.ascendant.sign + house - 1) % 12]];
      assert.equal(yogas(chart, name).length === 1, DUSTHANAS.includes(lord.house));
    }
  }
});

test('a planet within a degree of a sign edge is listed as uncertain', () => {
  for (const chart of charts) {
    for (const planet of PLANETS) {
      const degree = chart.planets[planet].degree;
      const listed = chart.uncertain.some((note) => note.startsWith(`${planet} is `));
      assert.equal(listed, Math.min(degree, 30 - degree) < 1);
    }
  }
});

test('a Lagna that is listed as uncertain does change at that time', () => {
  let checked = 0;
  fixtures.forEach((f, i) => {
    for (const note of charts[i].uncertain) {
      const m = note.match(/^The (Lagna|D9 Lagna|D10 Lagna) is \w+ but becomes (\w+) if the birth was ([\d.]+) minutes (earlier|later)$/);
      if (!m) continue;
      const shift = Number(m[3]) * (m[4] === 'earlier' ? -60000 : 60000);
      const moved = buildChart({ date: new Date(new Date(f.utc).getTime() + shift), latitude: f.latitude, longitude: f.longitude }).ascendant;
      const sign = { Lagna: moved.sign, 'D9 Lagna': moved.d9, 'D10 Lagna': moved.d10 }[m[1]];
      assert.equal(SIGNS[sign], m[2], note);
      checked += 1;
    }
  });
  assert.ok(checked > 0);
});

test('moolatrikona inside an exaltation sign', () => {
  const taurus = 1;
  const virgo = 5;
  assert.equal(dignity('Moon', taurus, 2), 'exalted');
  assert.equal(dignity('Moon', taurus, 10), 'moolatrikona');
  assert.equal(dignity('Mercury', virgo, 10), 'exalted');
  assert.equal(dignity('Mercury', virgo, 17), 'moolatrikona');
  assert.equal(dignity('Mercury', virgo, 25), 'own sign');
});
