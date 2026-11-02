// Small additions to llama.cpp's UI: a day and night switch, a sidebar button, and a note under the message box.

const SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
const PANEL = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg>';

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

// The UI toggles its sidebar with Ctrl+B (Cmd+B on a Mac).
const panel = document.createElement('button');
panel.type = 'button';
panel.className = 'astro-control astro-panel';
panel.innerHTML = PANEL;
panel.setAttribute('aria-label', 'Show or hide the side panel');
panel.title = 'Show or hide the side panel';
panel.addEventListener('click', () => {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', code: 'KeyB', ctrlKey: true, metaKey: true, bubbles: true }));
});

// Left of the chat tab names when tabs are showing, otherwise beside the logo.
const TABS = 'nav[aria-label="Open conversations"]';
function placePanel() {
  const tabs = document.querySelector(TABS);
  const box = tabs?.getBoundingClientRect();
  const showing = Boolean(box?.width);
  document.documentElement.classList.toggle('astro-tabs', showing);
  panel.style.left = showing ? `${box.left + 4}px` : '';
}

const note = document.createElement('p');
note.className = 'astro-disclaimer';
note.textContent = 'AI can make mistakes. Treat it as guidance, not fact.';

function mount() {
  const form = document.querySelector('.conversation-chat-form');
  if (form && note.previousElementSibling !== form) form.after(note);
}

document.body.append(theme, panel);
paint();
let queued = false;
const update = () => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    mount();
    placePanel();
  });
};
new MutationObserver(update).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
window.addEventListener('resize', update);
document.addEventListener('transitionend', update, true);
update();
