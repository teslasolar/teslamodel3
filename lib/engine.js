// lib/engine.js — WebLLM lifecycle adapter
// Wraps @mlc-ai/web-llm behind store-dispatched actions.
// Pinned version for offline cache resilience.

import * as webllm from "https://esm.run/@mlc-ai/web-llm@0.2.78";
import { S, Msg, Prog } from "./types.js";

let engine = null;
let generating = false;

// ── Check WebGPU availability ──
export async function checkGPU(store) {
  if (!navigator.gpu) {
    store.set({
      status: S.ERR,
      stText: "No WebGPU",
      stCls: "error",
      gpuInfo: { vendor: "n/a", arch: "n/a", device: "n/a", desc: "WebGPU not available (requires Chrome 113+)" },
    });
    return false;
  }
  try {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) throw new Error("No GPU adapter found");
    // adapter.info (Chrome 127+) or requestAdapterInfo (Chrome 113-130)
    const info = adapter.info || (await adapter.requestAdapterInfo?.()) || {};
    store.set({
      gpuInfo: {
        vendor: info.vendor || "unknown",
        arch: info.architecture || "unknown",
        device: info.device || "unknown",
        desc: info.description || "WebGPU adapter",
      },
    });
    return true;
  } catch (e) {
    store.set({
      status: S.ERR,
      stText: "GPU error: " + e.message,
      stCls: "error",
      gpuInfo: { vendor: "n/a", arch: "n/a", device: "n/a", desc: "GPU detection failed: " + e.message },
    });
    return false;
  }
}

// ── Load / reload model ──
export async function loadModel(store, modelId) {
  store.set({ status: S.LOAD, stText: "Loading\u2026", stCls: "", modelId, progress: Prog() });
  try {
    if (engine) await engine.unload();
    engine = await webllm.CreateMLCEngine(modelId, {
      initProgressCallback(report) {
        const pct = Math.round((report.progress || 0) * 100);
        store.set({ progress: Prog(pct, report.text || ""), stText: `Loading\u2026 ${pct}%` });
      },
    });
    const sysMsg = store.get("messages").find(m => m.role === "system");
    store.set({
      status: S.READY,
      stText: "Ready",
      stCls: "ready",
      messages: sysMsg ? [sysMsg] : [Msg("system", "You are a helpful assistant.")],
      _partial: null,
    });
  } catch (err) {
    store.set({ status: S.ERR, stText: err.message, stCls: "error" });
  }
}

// ── Stream a chat completion ──
export async function chat(store, userText) {
  if (!engine || generating) return;

  const msgs = [...store.get("messages"), Msg("user", userText)];
  store.set({ status: S.GEN, messages: msgs, _partial: null });
  generating = true;

  let reply = "";
  try {
    const apiMsgs = msgs.map(m => ({ role: m.role, content: m.text }));
    const chunks = await engine.chat.completions.create({
      messages: apiMsgs, temperature: 0.7, max_tokens: 1024,
      stream: true, stream_options: { include_usage: true },
    });
    for await (const chunk of chunks) {
      if (!generating) break;
      reply += chunk.choices[0]?.delta?.content || "";
      store.set({ _partial: reply });
    }
    if (reply) {
      store.set({ messages: [...msgs, Msg("assistant", reply)], _partial: null });
    } else {
      store.set({ _partial: null });
    }
  } catch (err) {
    // Always clear _partial, including on AbortError (stop)
    if (err.name !== "AbortError") {
      store.set({ messages: [...msgs, Msg("assistant", `[Error: ${err.message}]`)], _partial: null });
    } else {
      store.set({ _partial: null });
    }
  }
  generating = false;
  store.set({ status: S.READY, stText: "Ready", stCls: "ready" });
}

// ── Interrupt generation ──
export function stop() {
  generating = false;
  if (engine) engine.interruptGenerate();
}

// ── Reset conversation ──
export function resetChat(store) {
  const sysMsg = store.get("messages").find(m => m.role === "system");
  store.set({ messages: sysMsg ? [sysMsg] : [], _partial: null });
  if (engine) engine.resetChat();
}

export function isGenerating() { return generating; }
