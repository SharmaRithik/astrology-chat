// Small additions to llama.cpp's UI: the site's name in the tab, a day and night switch, and a note under the message box.

const NAME = 'Astrology Chat';

// The UI titles its pages "llama-ui" or "<chat> - llama-ui".
const retitle = () => {
  if (document.title.includes('llama-ui')) document.title = document.title.replaceAll('llama-ui', NAME);
};
new MutationObserver(retitle).observe(document.head, { childList: true, subtree: true, characterData: true });
retitle();

const SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';

const dark = () => document.documentElement.classList.contains('dark');

// The UI keeps its theme in mode-watcher, which follows storage events, and in its saved settings.
function setTheme(mode) {
  localStorage.setItem('mode-watcher-mode', mode);
  window.dispatchEvent(new StorageEvent('storage', { key: 'mode-watcher-mode', newValue: mode, storageArea: localStorage }));
  try {
    const config = JSON.parse(localStorage.getItem('LlamaUi.config')) ?? {};
    localStorage.setItem('LlamaUi.config', JSON.stringify({ ...config, theme: mode }));
  } catch {
    localStorage.setItem('LlamaUi.config', JSON.stringify({ theme: mode }));
  }
}

const theme = document.createElement('button');
theme.type = 'button';
theme.className = 'astro-control astro-theme';
const paint = () => {
  theme.innerHTML = dark() ? SUN : MOON;
  theme.setAttribute('aria-label', dark() ? 'Switch to day mode' : 'Switch to night mode');
  theme.title = theme.getAttribute('aria-label');
};
theme.addEventListener('click', () => setTheme(dark() ? 'light' : 'dark'));
new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

const note = document.createElement('p');
note.className = 'astro-disclaimer';
note.textContent = 'AI can make mistakes. Use this reading for reflection and guidance.';

function mount() {
  const form = document.querySelector('.conversation-chat-form');
  if (form && note.previousElementSibling !== form) form.after(note);
}

document.body.append(theme);
paint();
let queued = false;
const update = () => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    mount();
  });
};
new MutationObserver(update).observe(document.body, { childList: true, subtree: true });
update();
