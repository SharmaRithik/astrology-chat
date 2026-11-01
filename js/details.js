// The birth details card inside llama.cpp's new-chat screen. Sending unlocks once the chart is set
// and the model is ready; saved chats open ready, with the model loading from the browser cache.

import { buildChart, transits } from './chart.js';
import { chartSvg, facts } from './chart-view.js';
import { chartContext, formatBorn, systemPrompt } from './context.js';
import { localToUtc, searchPlaces } from './geo.js';

const DETAILS = 'astrology-chat:details';
const { llm, start } = window.astrology;

const card = document.createElement('section');
card.className = 'astro-card';
card.innerHTML = `
  <h2>Astrology Chat</h2>
  <p class="astro-lead">Enter your birth details, then ask your Vedic birth chart anything. Everything runs on your device.</p>
  <form autocomplete="off">
    <div class="astro-grid">
      <label>Name <span>(optional)</span><input name="name" maxlength="60"></label>
      <label class="astro-place">Place of birth
        <input name="place" placeholder="Start typing a city" required>
        <ul role="listbox"></ul>
      </label>
      <label>Date of birth<input name="date" type="date" min="1902-01-01" required></label>
      <label>Time of birth<input name="time" type="time" required></label>
    </div>
    <p class="astro-error" role="alert"></p>
    <button type="submit">Get started</button>
  </form>
  <div class="astro-chart" hidden>
    <div class="astro-kundli"></div>
    <div class="astro-facts"></div>
    <p class="astro-status" role="status"></p>
    <div class="astro-bar"><span></span></div>
    <button type="button" class="astro-edit">Change details</button>
  </div>
  <p class="astro-note">Your birth details stay on this device; only the city name is looked up. For reflection, not fate. Not medical, legal or financial advice.</p>`;

const banner = document.createElement('div');
banner.className = 'astro-banner';
banner.hidden = true;
document.body.append(banner);

const $ = (selector) => card.querySelector(selector);
const form = $('form');
const placeInput = form.elements.place;
const placeList = $('.astro-place ul');
const error = $('.astro-error');
const chart = $('.astro-chart');
const status = $('.astro-status');
const bar = $('.astro-bar');

let place = null;
let searching = null;
let timer = null;
let route = null;
let session = 0;

const setReady = (ready) => document.documentElement.classList.toggle('astro-ready', ready);

function fill() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(DETAILS));
  } catch {
    saved = null;
  }
  form.reset();
  place = saved?.place ?? null;
  if (saved) {
    form.elements.name.value = saved.name;
    form.elements.date.value = saved.date;
    form.elements.time.value = saved.time;
    placeInput.value = saved.place.label;
  }
}

function showForm() {
  session += 1;
  setReady(false);
  fill();
  error.textContent = '';
  form.hidden = false;
  chart.hidden = true;
  card.classList.remove('astro-started');
}

function progressTo(fraction, text) {
  status.textContent = text;
  bar.classList.toggle('astro-busy', fraction === null);
  bar.firstElementChild.style.width = `${Math.round((fraction ?? 1) * 100)}%`;
}

placeInput.addEventListener('input', () => {
  place = null;
  clearTimeout(timer);
  const query = placeInput.value.trim();
  if (query.length < 2) {
    placeList.replaceChildren();
    return;
  }
  timer = setTimeout(async () => {
    searching?.abort();
    searching = new AbortController();
    try {
      const results = await searchPlaces(query, searching.signal);
      placeList.replaceChildren(...results.map((r) => {
        const li = document.createElement('li');
        li.textContent = r.label;
        li.tabIndex = 0;
        li.setAttribute('role', 'option');
        const choose = () => {
          place = r;
          placeInput.value = r.label;
          placeList.replaceChildren();
        };
        li.addEventListener('click', choose);
        li.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            choose();
          }
        });
        return li;
      }));
    } catch (e) {
      if (e.name !== 'AbortError') placeList.replaceChildren();
    }
  }, 300);
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  error.textContent = '';
  if (!place) {
    error.textContent = 'Please pick your birthplace from the list.';
    return;
  }
  const { name, date, time } = Object.fromEntries(new FormData(form));
  let born;
  try {
    born = localToUtc(date, time, place.timezone);
  } catch (e) {
    error.textContent = e.message;
    return;
  }
  if (date < '1902-01-01' || born > new Date()) {
    error.textContent = 'Please enter a birth date between 1902 and today.';
    return;
  }

  const mine = session;
  localStorage.setItem(DETAILS, JSON.stringify({ name: name.trim(), date, time, place }));
  const birth = buildChart({ date: born, latitude: place.latitude, longitude: place.longitude });
  const now = transits(birth, new Date());
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const system = systemPrompt(chartContext(birth, now, { name: name.trim(), born: formatBorn(date, time), place: place.label }, timeZone));
  start({ system, name: name.trim() });

  $('.astro-kundli').replaceChildren(chartSvg(birth));
  $('.astro-facts').replaceChildren(facts(birth, now));
  form.hidden = true;
  chart.hidden = false;
  card.classList.add('astro-started');
  progressTo(0, 'Preparing…');
  try {
    const model = await llm;
    const size = Math.round((await model.info).bytes / 1e6);
    await model.load((f) => progressTo(f, f < 1 ? `Downloading the AI: ${Math.round(f * 100)}% of ${size} MB. This happens only once.` : 'Loading the AI…'));
    progressTo(null, 'Reading your chart…');
    await model.prepare(system);
    if (mine !== session) return;
    progressTo(1, 'Ready. Ask your first question below.');
    setReady(true);
    document.querySelector('.conversation-chat-form textarea')?.focus();
  } catch (e) {
    progressTo(0, `Could not load the AI: ${e.message}`);
  }
});

$('.astro-edit').addEventListener('click', showForm);

// Until the chart is set, keep the message box from sending.
const locked = (target) => !document.documentElement.classList.contains('astro-ready')
  && target instanceof Element && target.closest('.conversation-chat-form');
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && locked(e.target)) {
    e.preventDefault();
    e.stopImmediatePropagation();
    card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}, true);
document.addEventListener('submit', (e) => {
  if (locked(e.target)) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
}, true);

// Saved chats keep their chart; load the model in the background when one is reopened.
async function warm() {
  const model = await llm;
  if (model.isLoaded()) return;
  banner.hidden = false;
  banner.textContent = 'Loading the AI…';
  try {
    await model.load((f) => { banner.textContent = `Loading the AI: ${Math.round(f * 100)}%`; });
    banner.hidden = true;
  } catch (e) {
    banner.textContent = `Could not load the AI: ${e.message}`;
  }
}

// The UI navigates with history.pushState, so follow the URL on every DOM change instead of events.
// The card goes above the message box, which stays at the bottom of the page.
function mount() {
  const box = document.querySelector('.chat-screen-form-wrapper')?.parentElement;
  if (!box) return;
  if (card.nextElementSibling !== box) box.before(card);
  for (const h1 of box.querySelectorAll('h1')) {
    if (h1.textContent.trim() === 'Hello there') h1.parentElement.style.setProperty('display', 'none', 'important');
  }
}

function sync() {
  const hash = location.hash.replace(/^#/, '');
  const next = hash === '' || hash === '/' ? 'new' : hash;
  if (next !== route) {
    route = next;
    document.documentElement.classList.toggle('astro-new', next === 'new');
    if (next === 'new') {
      showForm();
    } else {
      card.remove();
      setReady(true);
      if (next.startsWith('/chat/')) warm();
    }
  }
  if (route === 'new') mount();
}

let queued = false;
new MutationObserver(() => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    sync();
  });
}).observe(document.body, { childList: true, subtree: true });
sync();
