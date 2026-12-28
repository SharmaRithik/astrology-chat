// The in-browser model: llama.cpp compiled to WebAssembly (wllama), WebGPU when available.

import { Wllama } from '@wllama/wllama';

const MODEL_DIR = new URL('../model/', import.meta.url);
const WASM_URL = new URL('../vendor/wllama/wllama.wasm', import.meta.url).href;
const COMPAT_DIR = new URL('../vendor/wllama/compat/', import.meta.url);
const CONTEXT_SIZE = 8192;
const MAX_TOKENS = 800;

// Qwen's recommended sampling without thinking; the presence penalty keeps answers from looping.
export const SAMPLING = { temperature: 0.7, top_p: 0.8, top_k: 20, presence_penalty: 1.5 };

// model/model.json is written at build time: { name, bytes, files }.
export const info = fetch(new URL('model.json', MODEL_DIR)).then((r) => r.json());

const wllama = new Wllama({ default: WASM_URL });
// Safari needs the compat build. Serve it from the site, not from wllama's CDN.
wllama.setCompat({ worker: new URL('wllama.js', COMPAT_DIR).href, wasm: new URL('wllama.wasm', COMPAT_DIR).href });
let loading = null;

// Downloads once, then loads from the browser cache on later visits.
export function load(onProgress = () => {}) {
  loading ||= info
    .then((m) => wllama.loadModelFromUrl(new URL(m.files[0], MODEL_DIR).href, {
      n_ctx: CONTEXT_SIZE,
      reasoning: false,
      progressCallback: ({ loaded, total }) => onProgress(total ? loaded / total : 0),
    }))
    .catch((error) => {
      loading = null;
      throw error;
    });
  return loading;
}

export const isLoaded = () => wllama.isModelLoaded();

// Process the chart prompt ahead of the first question, so the answer starts quickly.
export async function prepare(system) {
  await load();
  await wllama.createChatCompletion({
    messages: [{ role: 'system', content: system }, { role: 'user', content: 'Hello' }],
    max_tokens: 1,
  });
}

// history: the few messages turn.js keeps. The system prompt stays cached between messages.
export async function stream(system, history, options, signal) {
  await load();
  return wllama.createChatCompletion({
    messages: [{ role: 'system', content: system }, ...history],
    stream: true,
    max_tokens: Math.min(options.max_tokens ?? MAX_TOKENS, MAX_TOKENS),
    ...SAMPLING,
    abortSignal: signal,
  });
}
