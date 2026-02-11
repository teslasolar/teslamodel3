// Tesla Model 3 WebLLM — Chat application
// CDN import; no bundler required
import * as webllm from "https://esm.run/@mlc-ai/web-llm";

// --- Model catalog (small models that fit ~4GB VRAM) ---
const MODELS = [
  {
    id: "SmolLM2-360M-Instruct-q4f32_1-MLC",
    label: "SmolLM2 360M (fastest, ~580 MB)",
  },
  {
    id: "SmolLM2-1.7B-Instruct-q4f32_1-MLC",
    label: "SmolLM2 1.7B (balanced)",
  },
  {
    id: "Phi-3.5-mini-instruct-q4f32_1-MLC",
    label: "Phi-3.5 Mini 3.8B (best quality)",
  },
];

const DEFAULT_MODEL = MODELS[0].id;

const SYSTEM_PROMPT =
  "You are a helpful, concise AI assistant running locally in the browser on a Tesla Model 3. Keep answers short and clear.";

// --- DOM refs ---
const $ = (sel) => document.querySelector(sel);
const statusEl = $("#status");
const progressWrap = $("#progress-wrap");
const progressFill = $("#progress-fill");
const progressText = $("#progress-text");
const modelSelect = $("#model-select");
const chatEl = $("#chat");
const userInput = $("#user-input");
const sendBtn = $("#send-btn");
const stopBtn = $("#stop-btn");
const clearBtn = $("#clear-btn");

// --- State ---
let engine = null;
let isGenerating = false;
let abortController = null;
let messages = [{ role: "system", content: SYSTEM_PROMPT }];

// --- Populate model selector ---
function initModelSelector() {
  MODELS.forEach((m) => {
    const opt = document.createElement("option");
    opt.value = m.id;
    opt.textContent = m.label;
    modelSelect.appendChild(opt);
  });
  modelSelect.value = DEFAULT_MODEL;
  modelSelect.addEventListener("change", () => loadModel(modelSelect.value));
}

// --- Progress callback ---
function onProgress(report) {
  const pct = Math.round((report.progress || 0) * 100);
  progressFill.style.width = pct + "%";
  progressText.textContent = report.text || "Loading model\u2026";
  setStatus("Loading\u2026 " + pct + "%");
}

// --- Status helpers ---
function setStatus(text, cls) {
  statusEl.textContent = text;
  statusEl.className = cls || "";
}

function setReady() {
  setStatus("Ready", "ready");
  progressWrap.classList.add("hidden");
  chatEl.classList.add("ready");
  sendBtn.disabled = false;
  userInput.disabled = false;
  modelSelect.disabled = false;
  userInput.focus();
}

function setLoading() {
  sendBtn.disabled = true;
  userInput.disabled = true;
  modelSelect.disabled = true;
  progressWrap.classList.remove("hidden");
  progressFill.style.width = "0%";
  chatEl.classList.remove("ready");
}

// --- Load model ---
async function loadModel(modelId) {
  setLoading();
  setStatus("Initializing\u2026");

  try {
    if (engine) {
      await engine.unload();
    }
    engine = await webllm.CreateMLCEngine(modelId, {
      initProgressCallback: onProgress,
    });
    messages = [{ role: "system", content: SYSTEM_PROMPT }];
    chatEl.innerHTML = "";
    setReady();
  } catch (err) {
    console.error("Model load failed:", err);
    setStatus("Error: " + err.message, "error");
    progressText.textContent = err.message;
    modelSelect.disabled = false;
  }
}

// --- Chat UI helpers ---
function appendMessage(role, text) {
  const div = document.createElement("div");
  div.className = "msg " + role;
  div.textContent = text;
  chatEl.appendChild(div);
  chatEl.scrollTop = chatEl.scrollHeight;
  return div;
}

function scrollToBottom() {
  chatEl.scrollTop = chatEl.scrollHeight;
}

// --- Send message ---
async function sendMessage() {
  const text = userInput.value.trim();
  if (!text || !engine || isGenerating) return;

  userInput.value = "";
  userInput.style.height = "auto";
  appendMessage("user", text);
  messages.push({ role: "user", content: text });

  isGenerating = true;
  sendBtn.style.display = "none";
  stopBtn.style.display = "flex";
  userInput.disabled = true;
  modelSelect.disabled = true;

  const assistantDiv = appendMessage("assistant", "");
  let reply = "";

  try {
    const chunks = await engine.chat.completions.create({
      messages,
      temperature: 0.7,
      max_tokens: 1024,
      stream: true,
      stream_options: { include_usage: true },
    });

    for await (const chunk of chunks) {
      if (!isGenerating) break;
      const delta = chunk.choices[0]?.delta?.content || "";
      reply += delta;
      assistantDiv.textContent = reply;
      scrollToBottom();
    }

    if (reply) {
      messages.push({ role: "assistant", content: reply });
    }
  } catch (err) {
    if (err.name !== "AbortError") {
      console.error("Generation error:", err);
      assistantDiv.textContent = "[Error: " + err.message + "]";
      assistantDiv.classList.add("system-msg");
    }
  }

  isGenerating = false;
  sendBtn.style.display = "flex";
  stopBtn.style.display = "none";
  userInput.disabled = false;
  modelSelect.disabled = false;
  userInput.focus();
}

// --- Stop generation ---
function stopGeneration() {
  isGenerating = false;
  if (engine) {
    engine.interruptGenerate();
  }
}

// --- Clear chat ---
function clearChat() {
  messages = [{ role: "system", content: SYSTEM_PROMPT }];
  chatEl.innerHTML = "";
  if (engine) {
    engine.resetChat();
  }
}

// --- Auto-resize textarea ---
function autoResize() {
  userInput.style.height = "auto";
  userInput.style.height = Math.min(userInput.scrollHeight, 120) + "px";
}

// --- Event bindings ---
function bindEvents() {
  sendBtn.addEventListener("click", sendMessage);
  stopBtn.addEventListener("click", stopGeneration);
  clearBtn.addEventListener("click", clearChat);

  userInput.addEventListener("input", autoResize);
  userInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });
}

// --- WebGPU check ---
async function checkWebGPU() {
  if (!navigator.gpu) {
    setStatus("WebGPU not available", "error");
    progressText.textContent =
      "This browser does not support WebGPU. A WebGPU-capable browser is required.";
    sendBtn.disabled = true;
    userInput.disabled = true;
    return false;
  }
  try {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) {
      setStatus("No GPU adapter found", "error");
      progressText.textContent = "WebGPU adapter unavailable.";
      sendBtn.disabled = true;
      userInput.disabled = true;
      return false;
    }
  } catch (e) {
    setStatus("WebGPU error", "error");
    progressText.textContent = e.message;
    sendBtn.disabled = true;
    userInput.disabled = true;
    return false;
  }
  return true;
}

// --- Boot ---
async function init() {
  initModelSelector();
  bindEvents();
  sendBtn.disabled = true;
  userInput.disabled = true;

  const gpuOk = await checkWebGPU();
  if (!gpuOk) return;

  await loadModel(DEFAULT_MODEL);
}

init();
