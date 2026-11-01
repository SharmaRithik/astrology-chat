// The in-browser model: llama.cpp compiled to WebAssembly (wllama), WebGPU when available.

import { Wllama } from '@wllama/wllama';

const MODEL_DIR = new URL('../model/', import.meta.url);
const WASM_URL = new URL('../vendor/wllama/wllama.wasm', import.meta.url).href;
const CONTEXT_SIZE = 4096;
const HISTORY_TURNS = 6;

// model/model.json is written at build time: { name, bytes, files }.
let manifest;
export function modelInfo() {
  manifest ||= fetch(new URL('model.json', MODEL_DIR)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  return manifest;
}

export class Model {
  constructor() {
    this.wllama = new Wllama({ default: WASM_URL });
    this.system = null;
  }

  async load(onProgress) {
    const info = await modelInfo();
    if (!info) throw new Error('model files are missing');
    await this.wllama.loadModelFromUrl(new URL(info.files[0], MODEL_DIR).href, {
      n_ctx: CONTEXT_SIZE,
      reasoning: false,
      progressCallback: ({ loaded, total }) => onProgress(total ? loaded / total : 0),
    });
  }

  // Process the chart prompt ahead of the first question, so the answer starts quickly.
  async prepare(system) {
    this.system = system;
    await this.wllama.createChatCompletion({
      messages: [{ role: 'system', content: system }, { role: 'user', content: 'Hello' }],
      max_tokens: 1,
    });
  }

  async ask(history, onText, signal) {
    // Past HISTORY_TURNS the oldest turns drop off, so only the system prompt stays cached.
    const messages = [{ role: 'system', content: this.system }, ...history.slice(-HISTORY_TURNS * 2)];
    const stream = await this.wllama.createChatCompletion({
      messages,
      max_tokens: 600,
      temperature: 0.4,
      top_p: 0.9,
      stream: true,
      abortSignal: signal,
    });
    let text = '';
    for await (const chunk of stream) {
      text += chunk.choices[0]?.delta?.content ?? '';
      onText(text);
    }
    return text;
  }
}
