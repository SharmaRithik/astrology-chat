// The facts in the chart that a question's topic depends on, so a small model need not search the whole chart.

import { HOUSE_TOPICS, NAKSHATRAS, SIGN_LORDS, SIGNS } from './rules.js';

// Houses and karakas for each topic, with the words that ask about it in English, Hindi and Hinglish.
const TOPICS = [
  {
    name: 'marriage and partner',
    houses: [7, 2],
    karakas: ['Venus', 'Jupiter'],
    d9: true,
    words: /\b(?:marr(?:y|ied|iage)|wedding|spouse|wife|husband|partner|love|relationship|girlfriend|boyfriend|shaadi|shadi|vivah|biwi|pati|patni|rishta)\b|शादी|विवाह|पति|पत्नी|प्रेम|रिश्ता/i,
  },
  {
    name: 'career and work',
    houses: [10, 6, 11],
    karakas: ['Sun', 'Saturn', 'Mercury'],
    d10: true,
    words: /\b(?:career|job|work|profession|business|promotion|boss|office|naukri|kaam|vyapar|startup)\b|करियर|नौकरी|काम|व्यापार|व्यवसाय/i,
  },
  {
    name: 'money and wealth',
    houses: [2, 11, 5],
    karakas: ['Jupiter', 'Venus'],
    yogas: ['Dhana', 'Lakshmi', 'Daridra'],
    words: /\b(?:money|wealth|rich|income|salary|finance|savings|property|paisa|paise|dhan|amir)\b|पैसा|पैसे|धन|आय|संपत्ति/i,
  },
  {
    name: 'health',
    houses: [1, 6, 8],
    karakas: ['Sun', 'Moon'],
    words: /\b(?:health|ill|illness|sick|disease|body|fitness|sehat|swasthya|bimari)\b|स्वास्थ्य|सेहत|बीमारी|रोग/i,
  },
  {
    name: 'education and learning',
    houses: [4, 5, 9],
    karakas: ['Mercury', 'Jupiter'],
    yogas: ['Saraswati'],
    words: /\b(?:stud(?:y|ies|ent)|education|exam|college|university|degree|phd|school|padhai|shiksha)\b|पढ़ाई|शिक्षा|परीक्षा/i,
  },
  {
    name: 'children',
    houses: [5],
    karakas: ['Jupiter'],
    words: /\b(?:child(?:ren)?|kids?|son|daughter|baby|pregnan\w*|bachche?|beta|beti|santan)\b|संतान|बच्चे|बच्चा|बेटा|बेटी/i,
  },
  {
    name: 'parents and home',
    houses: [4, 9],
    karakas: ['Moon', 'Sun'],
    words: /\b(?:mother|father|parents?|mom|dad|home|(?:my|our|own|new|a)\s+house|family|maa|papa|pita|ghar|parivar)\b|माँ|माता|पिता|घर|परिवार/i,
  },
  {
    name: 'travel and foreign lands',
    houses: [12, 9, 3],
    karakas: ['Rahu'],
    words: /\b(?:travel|abroad|foreign|visa|settle|relocat\w*|videsh|yatra)\b|विदेश|यात्रा/i,
  },
  {
    name: 'the person themselves',
    houses: [1],
    karakas: ['Moon', 'Sun'],
    self: true,
    words: /\b(?:myself|about me|personality|nature|character|who am i|strengths?|weakness(?:es)?|swabhav)\b|स्वभाव|व्यक्तित्व/i,
  },
];

const MAX_TOPICS = 2;

const ordinal = (n) => `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n] || 'th'}`;

function planetLine(chart, name) {
  const p = chart.planets[name];
  const rules = chart.rules[name];
  const parts = [`${SIGNS[p.sign]} in house ${p.house}`, `${NAKSHATRAS[p.nakshatra]}`];
  if (name !== 'Rahu' && name !== 'Ketu') parts.push(p.dignity);
  if (p.combust) parts.push('combust');
  if (rules?.length) parts.push(`rules ${rules.map(ordinal).join(' and ')}`);
  if (chart.afflictions[name].length) parts.push(chart.afflictions[name].join(', '));
  return `${name}: ${parts.join(', ')}`;
}

function houseLine(chart, h) {
  const house = chart.houses[h - 1];
  const planets = house.planets.length ? house.planets.join(', ') : 'none';
  return `${ordinal(h)} house (${HOUSE_TOPICS[h]}): ${SIGNS[house.sign]}, lord ${house.lord} in house ${house.lordHouse}, `
    + `planets ${planets}, ${chart.ashtakavarga.sav[house.sign]} points`;
}

// Returns '' when the question has no topic, else lines for the end of the prompt.
export function focus(chart, now, question) {
  const topics = TOPICS.filter((t) => t.words.test(question)).slice(0, MAX_TOPICS);
  if (!topics.length) return '';

  const lines = [];
  const planets = new Set();
  for (const topic of topics) {
    for (const h of topic.houses) {
      lines.push(houseLine(chart, h));
      planets.add(chart.houses[h - 1].lord);
    }
    topic.karakas.forEach((p) => planets.add(p));
    if (topic.self) {
      lines.push(`Moon sign ${SIGNS[chart.planets.Moon.sign]}, nakshatra ${NAKSHATRAS[chart.planets.Moon.nakshatra]}. Atmakaraka ${chart.atmakaraka}`);
      planets.add(chart.atmakaraka);
    }
    if (topic.d9) {
      const seventh = SIGN_LORDS[(chart.ascendant.sign + 6) % 12];
      const lagna = chart.timeUnknown ? '' : `Lagna ${SIGNS[chart.ascendant.d9]}, `;
      lines.push(`D9: ${lagna}Venus in ${SIGNS[chart.planets.Venus.d9]}, 7th lord ${seventh} in ${SIGNS[chart.planets[seventh].d9]}`);
      const m = chart.manglik;
      lines.push(m.refs.length ? `Manglik from ${m.refs.join(', ')}${m.relief.length ? `, eased by ${m.relief.join(', ')}` : ''}` : 'Not Manglik');
    }
    if (topic.d10 && !chart.timeUnknown) {
      const tenth = SIGN_LORDS[(chart.ascendant.sign + 9) % 12];
      lines.push(`D10: Lagna ${SIGNS[chart.ascendant.d10]}, 10th lord ${tenth} in ${SIGNS[chart.planets[tenth].d10]}`);
    }
  }

  const { mahadasha: md, antardasha: ad } = now.dasha;
  if (md) [md.lord, ad.lord].forEach((p) => planets.add(p));
  for (const p of planets) lines.push(planetLine(chart, p));

  const names = new Set(topics.flatMap((t) => t.yogas ?? []));
  const yogas = chart.yogas.filter((y) => names.has(y.name) || [...planets].some((p) => y.detail.includes(p)));
  if (yogas.length) lines.push(`Yogas: ${yogas.map((y) => `${y.name} (${y.detail})`).join('; ')}`);
  if (md) lines.push(`Dasha now: ${md.lord} mahadasha, ${ad.lord} antardasha`);
  const unsure = chart.uncertain.filter((note) => [...planets].some((p) => note.includes(p)) || note.includes('Lagna'));
  if (unsure.length) lines.push(`Uncertain: ${unsure.join('; ')}`);

  return `FOCUS for this question (${topics.map((t) => t.name).join(' and ')}). Build the answer on these facts and name `
    + `the ones you use. Do not add claims that are not in the chart.\n${lines.join('\n')}`;
}
