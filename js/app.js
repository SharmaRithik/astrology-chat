import { buildChart, transits } from './chart.js';
import { chartSvg, facts } from './chart-view.js';
import { chartContext, systemPrompt } from './context.js';
import { localToUtc, searchPlaces } from './geo.js';
import { Model, modelInfo } from './llm.js';

const $ = (id) => document.getElementById(id);
const form = $('birth');
const placeInput = $('place');
const placeList = $('places');
const chat = $('chat');
const log = $('messages');
const ask = $('ask');
const question = $('question');
const status = $('status');

let place = null;
let model = null;
let system = null;
let history = [];
let busy = null;

function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

let searching = null;
const findPlaces = debounce(async (query) => {
  searching?.abort();
  searching = new AbortController();
  try {
    const results = await searchPlaces(query, searching.signal);
    placeList.replaceChildren(...results.map((r) => {
      const li = document.createElement('li');
      li.textContent = r.label;
      li.setAttribute('role', 'option');
      li.tabIndex = 0;
      const choose = () => {
        place = r;
        placeInput.value = r.label;
        placeList.replaceChildren();
      };
      li.addEventListener('click', choose);
      li.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); choose(); } });
      return li;
    }));
  } catch (e) {
    if (e.name !== 'AbortError') placeList.replaceChildren();
  }
}, 300);

placeInput.addEventListener('input', () => {
  place = null;
  const query = placeInput.value.trim();
  if (query.length >= 2) findPlaces(query);
  else placeList.replaceChildren();
});

function formatBorn(date, time) {
  const d = new Date(`${date}T00:00:00Z`);
  return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}, ${time}`;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const error = $('form-error');
  error.textContent = '';
  if (!place) {
    error.textContent = 'Please pick your birthplace from the list. · कृपया सूची से जन्म स्थान चुनें।';
    return;
  }
  const { value: date } = $('date');
  const { value: time } = $('time');
  const name = $('name').value.trim();
  const born = localToUtc(date, time, place.timezone);
  if (date < '1902-01-01' || born > new Date()) {
    error.textContent = 'Please enter a birth date between 1902 and today.';
    return;
  }

  const chart = buildChart({ date: born, latitude: place.latitude, longitude: place.longitude });
  const now = transits(chart, new Date());
  $('kundli').replaceChildren(chartSvg(chart));
  $('facts').replaceChildren(facts(chart, now));
  $('result').hidden = false;

  busy?.abort();
  system = systemPrompt(chartContext(chart, now, { name, born: formatBorn(date, time), place: place.label }));
  history = [];
  log.replaceChildren();
  chat.hidden = false;
  chat.scrollIntoView({ behavior: 'smooth' });
  if (model) await prepare();
});

async function prepare() {
  setBusy('Reading your chart… · आपकी कुंडली पढ़ रहे हैं…');
  try {
    await model.prepare(system);
    setReady();
  } catch (e) {
    setStatus(`Something went wrong: ${e.message}`);
  }
}

$('load').addEventListener('click', async () => {
  $('load').hidden = true;
  try {
    const loading = new Model();
    await loading.load((fraction) => setStatus(`Downloading model… ${Math.round(fraction * 100)}%`));
    model = loading;
    $('load-note').hidden = true;
    await prepare();
  } catch (e) {
    $('load').hidden = false;
    setStatus(`Could not load the model: ${e.message}`);
  }
});

function setStatus(text) {
  status.textContent = text;
}

function setBusy(text) {
  setStatus(text);
  question.disabled = true;
  ask.querySelector('button[type=submit]').disabled = true;
}

function setReady() {
  setStatus('');
  question.disabled = false;
  ask.querySelector('button[type=submit]').disabled = false;
  $('suggestions').hidden = false;
  question.focus();
}

function inline(parent, text) {
  text.split(/(\*\*[^*]+\*\*)/).forEach((part) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      parent.append(Object.assign(document.createElement('strong'), { textContent: part.slice(2, -2) }));
    } else if (part) {
      parent.append(part);
    }
  });
}

function render(node, text) {
  node.replaceChildren();
  for (const block of text.trim().split(/\n\s*\n/)) {
    const lines = block.split('\n').filter((l) => l.trim());
    const bullet = /^\s*(?:[-*•]|\d+[.)])\s+/;
    if (lines.length && lines.every((l) => bullet.test(l))) {
      const list = document.createElement('ul');
      for (const l of lines) inline(list.appendChild(document.createElement('li')), l.replace(bullet, ''));
      node.append(list);
    } else {
      const p = document.createElement('p');
      lines.forEach((l, i) => {
        if (i) p.append(document.createElement('br'));
        inline(p, l.replace(/^#+\s*/, ''));
      });
      node.append(p);
    }
  }
}

function bubble(role, text) {
  const div = document.createElement('div');
  div.className = `message ${role}`;
  render(div, text);
  log.append(div);
  div.scrollIntoView({ block: 'end' });
  return div;
}

async function send(text) {
  if (!text || busy || !model) return;
  const thread = history;
  thread.push({ role: 'user', content: text });
  bubble('user', text);
  const answer = bubble('assistant', '…');
  busy = new AbortController();
  setBusy('Thinking… · सोच रहे हैं…');
  $('stop').hidden = false;
  let reply = '';
  try {
    reply = await model.ask(thread, (partial) => {
      reply = partial;
      render(answer, partial || '…');
      answer.scrollIntoView({ block: 'end' });
    }, busy.signal);
  } catch (e) {
    if (e.name !== 'AbortError' && !busy.signal.aborted) render(answer, `Something went wrong: ${e.message}`);
  }
  thread.push({ role: 'assistant', content: reply });
  busy = null;
  $('stop').hidden = true;
  setReady();
}

ask.addEventListener('submit', (event) => {
  event.preventDefault();
  const text = question.value.trim();
  question.value = '';
  send(text);
});

question.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    ask.requestSubmit();
  }
});

$('stop').addEventListener('click', () => busy?.abort());

for (const button of document.querySelectorAll('#suggestions button')) {
  button.addEventListener('click', () => send(button.textContent));
}

modelInfo().then((info) => {
  if (info) $('model-size').textContent = `${info.name}, ${Math.round(info.bytes / 1e6)} MB`;
});
