// The birth details card inside llama.cpp's new-chat screen. Sending unlocks once the chart is set
// and the model is ready; saved chats open ready, with the model loading from the browser cache.

import { chartSvg, facts } from './chart-view.js';
import { searchPlaces } from './geo.js';
import { session } from './session.js';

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
      <label>Time of birth<input name="time" type="time" required>
        <span class="astro-check"><input name="unknown" type="checkbox"> I don't know it</span>
      </label>
      <label class="astro-place astro-wide">Where are you today? <span>(for today's timings)</span>
        <input name="here" placeholder="Start typing a city" required>
        <ul role="listbox"></ul>
      </label>
    </div>
    <p class="astro-error" role="alert"></p>
    <p class="astro-size"></p>
    <button type="submit">Get started</button>
    <button type="button" class="astro-forget" hidden>Forget my details and chats</button>
  </form>
  <div class="astro-chart" hidden>
    <div class="astro-kundli"></div>
    <div class="astro-facts"></div>
    <p class="astro-status" role="status"></p>
    <div class="astro-bar"><span></span></div>
    <button type="button" class="astro-edit">Change details</button>
  </div>
`;

const banner = document.createElement('div');
banner.className = 'astro-banner';
banner.hidden = true;
document.body.append(banner);

const $ = (selector) => card.querySelector(selector);
const form = $('form');
const error = $('.astro-error');
const forget = $('.astro-forget');
const size = $('.astro-size');
const chart = $('.astro-chart');
const status = $('.astro-status');
const bar = $('.astro-bar');

let route = null;
let sessionId = 0;

const setReady = (ready) => document.documentElement.classList.toggle('astro-ready', ready);

// A city box with suggestions from the geocoder; the chosen place is kept on the input.
function placeField(input) {
  const list = input.nextElementSibling;
  let searching = null;
  let timer = null;
  const field = {
    value: null,
    set(place) {
      field.value = place;
      input.value = place?.label ?? '';
      list.replaceChildren();
    },
    choose(place) {
      field.set(place);
      field.onchoose?.(place);
    },
  };
  input.addEventListener('input', () => {
    field.value = null;
    clearTimeout(timer);
    searching?.abort();
    const query = input.value.trim();
    if (query.length < 2) {
      list.replaceChildren();
      return;
    }
    timer = setTimeout(async () => {
      const search = new AbortController();
      searching = search;
      try {
        const results = await searchPlaces(query, search.signal);
        if (search.signal.aborted) return;
        list.replaceChildren(...results.map((r) => {
          const li = document.createElement('li');
          li.textContent = r.label;
          li.tabIndex = 0;
          li.setAttribute('role', 'option');
          li.addEventListener('click', () => field.choose(r));
          li.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              field.choose(r);
            }
          });
          return li;
        }));
      } catch (e) {
        if (e.name !== 'AbortError') list.replaceChildren();
      }
    }, 300);
  });
  return field;
}

const { time: timeInput, unknown } = form.elements;
const syncTime = () => {
  timeInput.disabled = unknown.checked;
  timeInput.required = !unknown.checked;
};
unknown.addEventListener('change', syncTime);

const birthplace = placeField(form.elements.place);
const here = placeField(form.elements.here);
const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

// The city named in the device's time zone (America/Los_Angeles -> Los Angeles), found with the geocoder.
let zoneCity = null;
async function cityOfZone() {
  zoneCity ||= searchPlaces(deviceZone.split('/').pop().replaceAll('_', ' '))
    .then((places) => places.find((p) => p.timezone === deviceZone) ?? null)
    .catch(() => null);
  return zoneCity;
}

// Where the person is today: the birthplace if it shares the device's time zone, else the zone's city.
async function guessHere() {
  if (here.value) return;
  const born = birthplace.value;
  const guess = born && born.timezone === deviceZone ? born : (await cityOfZone()) ?? born;
  if (!here.value && guess) here.set(guess);
}
birthplace.onchoose = () => guessHere();

function fill() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(DETAILS));
  } catch {
    saved = null;
  }
  form.reset();
  birthplace.set(saved?.place ?? null);
  here.set(saved?.here ?? null);
  guessHere();
  if (saved) {
    form.elements.name.value = saved.name;
    form.elements.date.value = saved.date;
    form.elements.time.value = saved.time;
    unknown.checked = Boolean(saved.timeUnknown);
  }
  syncTime();
}

const STORED = [DETAILS, 'astrology-chat:pending', 'astrology-chat:chats'];

// Why the AI did not load, in plain words. A full disk or a browser's storage limit gets its own message.
async function loadError(e) {
  const text = `${e?.name ?? ''} ${e?.message ?? ''}`;
  if (!/quota|storage|space|disk/i.test(text)) return `Could not load the AI: ${e?.message ?? e}`;
  let size = '';
  try {
    size = ` (${Math.round((await (await llm).info).bytes / 1e6)} MB)`;
  } catch {
    size = '';
  }
  return `This browser does not have room to keep the AI${size}. Free up some space on this device, or try another `
    + 'browser or window, then reload the page. A private window may allow less storage than a normal one.';
}

async function showSize() {
  try {
    const model = await llm;
    const [{ bytes }, downloaded] = await Promise.all([model.info, model.isDownloaded()]);
    size.textContent = downloaded ? '' : `Get started downloads the AI once, ${Math.round(bytes / 1e6)} MB. Wi-Fi is best.`;
  } catch {
    size.textContent = '';
  }
}

function showForm() {
  sessionId += 1;
  setReady(false);
  fill();
  showSize();
  forget.hidden = !STORED.some((key) => localStorage.getItem(key) || sessionStorage.getItem(key));
  forget.disabled = false;
  forget.textContent = 'Forget my details and chats';
  delete forget.dataset.armed;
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

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  error.textContent = '';
  if (!birthplace.value || !here.value) {
    error.textContent = 'Please pick each city from the list.';
    return;
  }
  const { name, date, time = '' } = Object.fromEntries(new FormData(form));
  const timeUnknown = unknown.checked;
  const details = { name: name.trim(), date, time: timeUnknown ? '' : time, timeUnknown, place: birthplace.value, here: here.value };
  let current;
  try {
    current = session(details);
  } catch (e) {
    error.textContent = e.message;
    return;
  }
  if (date < '1902-01-01' || current.chart.birth.date > new Date()) {
    error.textContent = 'Please enter a birth date between 1902 and today.';
    return;
  }

  const run = sessionId;
  localStorage.setItem(DETAILS, JSON.stringify(details));
  start(details);

  $('.astro-kundli').replaceChildren(chartSvg(current.chart));
  $('.astro-facts').replaceChildren(facts(current.chart, current.now));
  form.hidden = true;
  chart.hidden = false;
  card.classList.add('astro-started');
  progressTo(0, 'Preparing…');
  try {
    const model = await llm;
    const size = Math.round((await model.info).bytes / 1e6);
    const show = (...args) => { if (run === sessionId) progressTo(...args); };
    await model.load((f) => show(f, f < 1 ? `Downloading the AI: ${Math.round(f * 100)}% of ${size} MB. This happens only once.` : 'Loading the AI…'));
    const onGpu = await model.gpu;
    if (run !== sessionId) return;
    progressTo(null, onGpu ? 'Reading your chart…' : 'Reading your chart. Without a GPU this can take a minute…');
    await model.prepare(current.system);
    if (run !== sessionId) return;
    progressTo(1, onGpu ? 'Ready. Ask your first question below.' : 'Ready. Answers are slower on this device because the AI runs without a GPU.');
    setReady(true);
    document.querySelector('.conversation-chat-form textarea')?.focus();
  } catch (e) {
    const message = await loadError(e);
    if (run === sessionId) progressTo(0, message);
  }
});

$('.astro-edit').addEventListener('click', showForm);

// The first click asks for a second, so one slip does not delete every chat.
forget.addEventListener('click', () => {
  if (!forget.dataset.armed) {
    forget.dataset.armed = '1';
    forget.textContent = 'Click again to delete all chats and birth details';
    return;
  }
  STORED.forEach((key) => {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  });
  // Other tabs drop their waiting details and reload when they see this key, which is removed at once.
  localStorage.setItem('astrology-chat:forget', String(Date.now()));
  localStorage.removeItem('astrology-chat:forget');
  forget.disabled = true;
  forget.textContent = 'Deleting…';
  const request = indexedDB.deleteDatabase('LlamaUi');
  request.onsuccess = () => location.assign(location.pathname);
  request.onblocked = () => {
    error.textContent = 'Close this site in your other tabs to finish deleting your chats.';
  };
  request.onerror = () => {
    forget.disabled = false;
    forget.textContent = 'Forget my details and chats';
    delete forget.dataset.armed;
    error.textContent = `Your chats could not be deleted (${request.error?.message ?? 'unknown error'}). Please try again.`;
  };
});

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
    banner.textContent = await loadError(e);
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
