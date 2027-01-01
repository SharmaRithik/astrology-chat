// The in-browser model: llama.cpp compiled to WebAssembly (wllama), WebGPU when available.

import { Wllama } from '@wllama/wllama';

const MODEL_DIR = new URL('../model/', import.meta.url);
const WASM_URL = new URL('../vendor/wllama/wllama.wasm', import.meta.url).href;
const COMPAT_DIR = new URL('../vendor/wllama/compat/', import.meta.url);
const CONTEXT_SIZE = 8192;
const MAX_TOKENS = 800;
// Without a GPU the model is slow and memory is tight. The chart prompt alone is about 3100 tokens.
const CPU_CONTEXT_SIZE = 6144;
const CPU_MAX_TOKENS = 400;

// Qwen's recommended sampling without thinking; the presence penalty keeps answers from looping.
export const SAMPLING = { temperature: 0.7, top_p: 0.8, top_k: 20, presence_penalty: 1.5 };

// model/model.json is written at build time: { name, bytes, files }.
export const info = fetch(new URL('model.json', MODEL_DIR)).then((r) => r.json());

const wllama = new Wllama({ default: WASM_URL });
// Safari needs the compat build. Serve it from the site, not from wllama's CDN.
wllama.setCompat({ worker: new URL('wllama.js', COMPAT_DIR).href, wasm: new URL('wllama.wasm', COMPAT_DIR).href });
let loading = null;

// Whether the model runs on the GPU. wllama cannot use WebGPU on Firefox without JSPI.
export const gpu = (async () => {
  const blocked = /Firefox\//.test(navigator.userAgent) && !WebAssembly.Suspending;
  if (!navigator.gpu || blocked) return false;
  return Boolean(await navigator.gpu.requestAdapter().catch(() => null));
})();

// Downloads once, then loads from the browser cache on later visits.
export function load(onProgress = () => {}) {
  loading ||= Promise.all([info, gpu])
    .then(([m, onGpu]) => wllama.loadModelFromUrl(new URL(m.files[0], MODEL_DIR).href, {
      n_ctx: onGpu ? CONTEXT_SIZE : CPU_CONTEXT_SIZE,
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

// Whether the model is already in the browser's cache, checked without the network.
export async function isDownloaded() {
  const m = await info;
  const url = new URL(m.files[0], MODEL_DIR).href;
  return (await wllama.modelManager.getModels()).some((model) => model.url === url);
}

// One completion at a time: a second one waits until the first has finished.
let idle = Promise.resolve();
async function acquire() {
  const before = idle;
  let release;
  idle = new Promise((resolve) => { release = resolve; });
  await before;
  return release;
}

// Process the chart prompt ahead of the first question, so the answer starts quickly.
export async function prepare(system) {
  await load();
  const release = await acquire();
  try {
    await wllama.createChatCompletion({
      messages: [{ role: 'system', content: system }, { role: 'user', content: 'Hello' }],
      max_tokens: 1,
    });
  } finally {
    release();
  }
}

// history: the few messages turn.js keeps. The system prompt stays cached between messages.
export async function stream(system, history, options, signal) {
  await load();
  const limit = (await gpu) ? MAX_TOKENS : CPU_MAX_TOKENS;
  // The UI sends -1 for no limit; the device limit still applies.
  const asked = Number(options.max_tokens);
  const release = await acquire();
  try {
    const chunks = await wllama.createChatCompletion({
      messages: [{ role: 'system', content: system }, ...history],
      stream: true,
      max_tokens: asked > 0 ? Math.min(asked, limit) : limit,
      ...SAMPLING,
      abortSignal: signal,
    });
    return (async function* reply() {
      try {
        yield* chunks;
      } finally {
        release();
      }
    })();
  } catch (e) {
    release();
    throw e;
  }
}
