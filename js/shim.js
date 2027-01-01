// Answers llama.cpp's web UI as if it were llama-server, but runs the model in the browser.
// Each conversation keeps the birth details it was started with; its prompt is rebuilt for today.

(() => {
  const realFetch = window.fetch.bind(window);
  const base = new URL('.', document.baseURI);
  const llm = import(new URL('js/llm.js', base).href);
  const turns = import(new URL('js/turn.js', base).href);
  const NAME = 'Astrology Chat';
  const CHATS = 'astrology-chat:chats';
  const PENDING = 'astrology-chat:pending';

  const read = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  };
  const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const readPending = () => {
    try {
      return JSON.parse(sessionStorage.getItem(PENDING));
    } catch {
      return null;
    }
  };
  // Details from before they were kept per tab.
  localStorage.removeItem(PENDING);
  // Another tab deleted everything: drop this tab's waiting details too.
  window.addEventListener('storage', (e) => {
    if (e.key !== 'astrology-chat:forget' || !e.newValue) return;
    sessionStorage.removeItem(PENDING);
    location.assign(location.pathname);
  });

  // Earlier visitors had the sidebar pinned open; start them with it hidden, once.
  if (localStorage.getItem('astrology-chat:layout') !== '1') {
    const config = read('LlamaUi.config', null);
    if (config) write('LlamaUi.config', { ...config, alwaysShowSidebarOnDesktop: false });
    localStorage.setItem('LlamaUi.sidebarExpanded', 'false');
    localStorage.setItem('astrology-chat:layout', '1');
  }

  // The UI keeps its conversations in IndexedDB. Drop the birth details of any chat it no longer has.
  const UI_DATABASE = 'LlamaUi';
  async function prune() {
    const chats = read(CHATS, {});
    if (!Object.keys(chats).length || !indexedDB.databases) return;
    // Opening a database that does not exist would create an empty one and break the UI's own setup.
    if (!(await indexedDB.databases()).some((d) => d.name === UI_DATABASE)) return;
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(UI_DATABASE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      if (!db.objectStoreNames.contains('conversations')) return;
      const ids = await new Promise((resolve, reject) => {
        const request = db.transaction('conversations').objectStore('conversations').getAllKeys();
        request.onsuccess = () => resolve(new Set(request.result));
        request.onerror = () => reject(request.error);
      });
      const kept = Object.fromEntries(Object.entries(read(CHATS, {})).filter(([id]) => ids.has(id)));
      write(CHATS, kept);
    } finally {
      db.close();
    }
  }
  const tidy = () => prune().catch(() => {});
  tidy();
  document.addEventListener('visibilitychange', tidy);

  const json = (data, status = 200) => new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
  const error = (message, status) => json({ error: { code: status, message, type: 'invalid_request_error' } }, status);

  const settings = {
    alwaysShowSidebarOnDesktop: false,
    enableDiscoverModels: false,
    useHuggingFaceHub: false,
    jsSandboxEnabled: false,
    preEncodeConversation: false,
    titleGenerationUseLLM: false,
    titleGenerationUseFirstLine: true,
    showBuildVersion: false,
    temperature: 0.7,
    top_p: 0.8,
    top_k: 20,
    presence_penalty: 1.5,
    max_tokens: 800,
  };
  const props = {
    default_generation_settings: { params: { temperature: 0.7, top_k: 20, top_p: 0.8, presence_penalty: 1.5, n_predict: 800 }, n_ctx: 8192 },
    total_slots: 1,
    model_alias: NAME,
    model_path: NAME,
    modalities: { vision: false, video: false, audio: false },
    endpoint_slots: true,
    endpoint_props: false,
    endpoint_metrics: false,
    ui: true,
    ui_settings: settings,
    chat_template: '',
    chat_template_caps: {},
    build_info: 'wllama',
    is_sleeping: false,
    cors_proxy_enabled: false,
  };
  const models = {
    object: 'list',
    data: [{ id: NAME, object: 'model', aliases: [NAME], tags: [] }],
    models: [{ name: NAME, model: NAME, capabilities: ['completion'] }],
  };

  // The UI tags each streaming request with "<conversation id>" or "<conversation id>::<model>".
  function detailsFor(headers) {
    const id = new Headers(headers).get('X-Conversation-Id')?.split('::')[0];
    const chats = read(CHATS, {});
    if (id && chats[id]) return chats[id];
    const pending = readPending();
    if (!pending?.date) return null;
    if (id) {
      chats[id] = pending;
      write(CHATS, chats);
      sessionStorage.removeItem(PENDING);
    }
    return pending;
  }

  async function complete(init) {
    const body = JSON.parse(init.body);
    const details = detailsFor(init.headers);
    if (!details) return error('Start a new chat and enter your birth details first.', 400);
    const { system, history, report, answer, limit } = (await turns).turn(details, body.messages);
    const encoder = new TextEncoder();
    const send = (controller, chunk) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`));
    const say = (controller, id, content) => send(controller, {
      id, object: 'chat.completion.chunk', created: Math.floor(Date.now() / 1000), model: NAME,
      choices: [{ index: 0, delta: { role: 'assistant', content }, finish_reason: null }],
    });
    return new Response(new ReadableStream({
      async start(controller) {
        try {
          if (answer) {
            say(controller, 'answer', answer);
          } else {
            // The day report comes first, while the model reads the prompt.
            if (report) say(controller, 'report', report);
            const options = limit ? { ...body, max_tokens: Math.min(body.max_tokens > 0 ? body.max_tokens : limit, limit) } : body;
            const chunks = await (await llm).stream(system, history, options, init.signal);
            for await (const chunk of chunks) send(controller, chunk);
          }
          controller.enqueue(encoder.encode('data: [DONE]\n\n'));
          controller.close();
        } catch (e) {
          if (init.signal?.aborted) {
            controller.error(e);
            return;
          }
          say(controller, 'error', `\n\nThe AI could not finish this reply (${e.message}). Please try again, or reload the page.`);
          controller.enqueue(encoder.encode('data: [DONE]\n\n'));
          controller.close();
        }
      },
    }), { headers: { 'Content-Type': 'text/event-stream' } });
  }

  const routes = {
    'GET /props': () => json(props),
    'GET /v1/models': () => json(models),
    'GET /models': () => json(models),
    'GET /slots': () => json([{ id: 0, n_ctx: 8192, is_processing: false }]),
    'GET /health': () => json({ status: 'ok' }),
    'GET /v1/health': () => json({ status: 'ok' }),
    'GET /tools': () => json([]),
    'POST /tools': () => json([]),
    'POST /v1/streams/lookup': () => json([]),
    'POST /v1/chat/completions/control': () => json({}),
    'POST /v1/chat/completions': (init) => complete(init),
  };

  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url, document.baseURI);
    if (url.origin !== location.origin || !url.pathname.startsWith(base.pathname)) return realFetch(input, init);
    const path = `/${url.pathname.slice(base.pathname.length)}`;
    const route = routes[`${(init.method || 'GET').toUpperCase()} ${path}`];
    if (route) return route(init);
    if (path.startsWith('/v1/') || path.startsWith('/models/')) return error('Not available in the browser.', 404);
    return realFetch(input, init);
  };

  // Used by the birth details card: the next new conversation gets these details.
  window.astrology = {
    llm,
    start(details) {
      sessionStorage.setItem(PENDING, JSON.stringify(details));
      tidy();
    },
  };
})();
