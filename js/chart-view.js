// North Indian D1 chart as SVG, and the headline facts beside it.

import { NAKSHATRAS, SIGNS } from './rules.js';

const SIZE = 300;
const SHORT = { Sun: 'Su', Moon: 'Mo', Mars: 'Ma', Mercury: 'Me', Jupiter: 'Ju', Venus: 'Ve', Saturn: 'Sa', Rahu: 'Ra', Ketu: 'Ke' };

// [planet label position, sign number position] for houses 1 to 12.
const SLOTS = [
  [[150, 70], [150, 132]], [[75, 28], [75, 62]], [[28, 75], [62, 75]],
  [[75, 150], [132, 150]], [[28, 225], [62, 225]], [[75, 272], [75, 238]],
  [[150, 230], [150, 168]], [[225, 272], [225, 238]], [[272, 225], [238, 225]],
  [[225, 150], [168, 150]], [[272, 75], [238, 75]], [[225, 28], [225, 62]],
];

const NS = 'http://www.w3.org/2000/svg';

function el(name, attrs, text) {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

export function chartSvg(chart) {
  const svg = el('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, class: 'kundli', role: 'img', 'aria-label': 'Birth chart' });
  const s = SIZE;
  const h = s / 2;
  svg.append(
    el('rect', { x: 1, y: 1, width: s - 2, height: s - 2 }),
    el('path', { d: `M1 1L${s - 1} ${s - 1}M${s - 1} 1L1 ${s - 1}M${h} 1L${s - 1} ${h}L${h} ${s - 1}L1 ${h}Z` }),
  );
  chart.houses.forEach((house, i) => {
    const [[px, py], [sx, sy]] = SLOTS[i];
    svg.append(el('text', { x: sx, y: sy, class: 'sign' }, String(house.sign + 1)));
    const names = [...(i === 0 && !chart.timeUnknown ? ['Asc'] : []), ...house.planets.map((p) => SHORT[p] + (chart.planets[p].retrograde && p !== 'Rahu' && p !== 'Ketu' ? '℞' : ''))];
    const lines = [];
    for (let j = 0; j < names.length; j += 2) lines.push(names.slice(j, j + 2).join(' '));
    const top = py - ((lines.length - 1) * 13) / 2;
    lines.forEach((line, j) => svg.append(el('text', { x: px, y: top + j * 13, class: 'planet' }, line)));
  });
  return svg;
}

export function facts(chart, now) {
  const { ascendant: asc, planets } = chart;
  const { mahadasha: md, antardasha: ad } = now.dasha;
  const rows = [
    ['Lagna', chart.timeUnknown ? 'Unknown, Moon chart' : `${SIGNS[asc.sign]} ${asc.degree.toFixed(1)}°`],
    ['Moon sign', SIGNS[planets.Moon.sign]],
    ['Nakshatra', `${NAKSHATRAS[planets.Moon.nakshatra]}, pada ${planets.Moon.pada}`],
    ['Dasha', md ? `${md.lord} / ${ad.lord}` : '—'],
    ['Sade Sati', now.sadeSati ? `Yes, ${now.sadeSati} phase` : 'No'],
    ['Manglik', chart.manglik.refs.length ? `From ${chart.manglik.refs.join(', ')}` : 'No'],
  ];
  const dl = document.createElement('dl');
  for (const [term, value] of rows) {
    dl.append(Object.assign(document.createElement('dt'), { textContent: term }));
    dl.append(Object.assign(document.createElement('dd'), { textContent: value }));
  }
  return dl;
}
