// lib/ui.js — UI Components (tagged-template concise format)
// Each component: (store, actions) → HTMLElement, self-subscribing.

import { $, el, html, esc } from "./dom.js";
import { S, TAB, MODELS, CMDS, Note } from "./types.js";

// ════════════════════════════════════════
// ── Header: title + clock + status ──
// ════════════════════════════════════════
export const Header = (store) => {
  const r = html(`<header>
    <h1>Tesla WebLLM</h1>
    <time class="clock"></time>
    <span class="st"></span>
  </header>`);
  const tm = $(".clock", r), st = $(".st", r);
  const tick = () => { tm.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); };
  tick(); setInterval(tick, 60000);
  store.sub(s => { st.textContent = s.stText; st.className = "st " + (s.stCls || ""); });
  return r;
};

// ════════════════════════════════════════
// ── Progress bar ──
// ════════════════════════════════════════
export const Progress = (store) => {
  const r = html(`<div class="progress-wrap">
    <div class="bar"><div class="fill"></div></div>
    <p class="prog-text"></p>
  </div>`);
  const fill = $(".fill", r), txt = $(".prog-text", r);
  store.sub(s => {
    const show = s.status === S.LOAD;
    r.classList.toggle("hidden", !show);
    if (show) { fill.style.width = s.progress.pct + "%"; txt.textContent = s.progress.text; }
  });
  return r;
};

// ════════════════════════════════════════
// ── Tab bar ──
// ════════════════════════════════════════
export const TabBar = (store) => {
  const tabs = [
    [TAB.CHAT,  "Chat"],
    [TAB.CMD,   "Quick"],
    [TAB.NOTES, "Notes"],
    [TAB.SYS,   "System"],
  ];
  const r = el("nav", { cls: "tabs" },
    ...tabs.map(([id, label]) =>
      el("button", { cls: "tab", "data-tab": id, onclick: () => store.set({ tab: id }), txt: label })
    )
  );
  store.sub(s => {
    r.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b.dataset.tab === s.tab));
  });
  return r;
};

// ════════════════════════════════════════
// ── Toolbar: model select + clear ──
// ════════════════════════════════════════
export const Toolbar = (store, { onModelChange, onClear }) => {
  const sel = el("select", { cls: "model-sel", id: "model-sel" });
  MODELS.forEach(m => { const o = el("option", { value: m.id, txt: `${m.label} (~${m.vram}MB)` }); sel.append(o); });
  sel.addEventListener("change", () => onModelChange(sel.value));
  const r = el("div", { cls: "toolbar" },
    el("label", { txt: "Model", for: "model-sel" }),
    sel,
    el("button", { cls: "btn-clear", onclick: onClear, txt: "Clear" }),
  );
  store.sub(s => {
    sel.value = s.modelId;
    sel.disabled = s.status === S.LOAD || s.status === S.GEN;
  });
  return r;
};

// ════════════════════════════════════════
// ── Chat panel: messages ──
// ════════════════════════════════════════
export const ChatPanel = (store) => {
  const r = el("main", { cls: "chat" });
  let lastLen = 0, partialEl = null, prevScrollH = 0;

  const renderMsg = (m) => {
    const d = el("div", { cls: `msg ${m.role}` });
    d.textContent = m.text;
    return d;
  };

  store.sub(s => {
    if (s.tab !== TAB.CHAT) { r.style.display = "none"; return; }
    r.style.display = "";

    // Detect message list reset (model reload / clear)
    const visible = s.messages.filter(m => m.role !== "system");
    if (visible.length < lastLen) {
      r.innerHTML = "";
      lastLen = 0;
      partialEl = null;
    }

    // Append only new messages
    while (lastLen < visible.length) {
      if (partialEl) { partialEl.remove(); partialEl = null; }
      r.append(renderMsg(visible[lastLen]));
      lastLen++;
    }

    // Streaming partial
    if (s._partial != null) {
      if (!partialEl) { partialEl = el("div", { cls: "msg assistant streaming" }); r.append(partialEl); }
      partialEl.textContent = s._partial;
    } else if (partialEl) {
      partialEl.remove(); partialEl = null;
    }

    // Only scroll when content height changed (avoids reflow spam)
    if (r.scrollHeight !== prevScrollH) {
      prevScrollH = r.scrollHeight;
      r.scrollTop = r.scrollHeight;
    }
  });

  // Expose reset for clear action
  r._reset = () => { r.innerHTML = ""; lastLen = 0; partialEl = null; prevScrollH = 0; };
  return r;
};

// ════════════════════════════════════════
// ── Input bar: textarea + send/stop ──
// ════════════════════════════════════════
export const InputBar = (store, { onSend, onStop }) => {
  const ta = el("textarea", { rows: "1", placeholder: "Message\u2026", cls: "user-input" });
  const sendBtn = el("button", { cls: "btn-send", txt: "Send" });
  const stopBtn = el("button", { cls: "btn-stop", txt: "Stop" });

  const send = () => { const v = ta.value.trim(); if (v) { onSend(v); ta.value = ""; ta.style.height = "auto"; } };
  sendBtn.addEventListener("click", send);
  stopBtn.addEventListener("click", onStop);
  ta.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
  ta.addEventListener("input", () => { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 120) + "px"; });

  const r = el("div", { cls: "input-bar" }, ta, sendBtn, stopBtn);

  store.sub(s => {
    r.style.display = s.tab === TAB.CHAT ? "" : "none";
    ta.disabled = s.status !== S.READY && s.status !== S.GEN;
    sendBtn.style.display = s.status === S.GEN ? "none" : "flex";
    stopBtn.style.display = s.status === S.GEN ? "flex" : "none";
    sendBtn.disabled = s.status !== S.READY;
  });

  return r;
};

// ════════════════════════════════════════
// ── Quick Commands panel ──
// ════════════════════════════════════════
export const CmdPanel = (store, { onSend }) => {
  const r = el("div", { cls: "panel cmd-panel" });
  CMDS.forEach(c => {
    const card = el("button", { cls: "card", onclick: () => { store.set({ tab: TAB.CHAT }); onSend(c.prompt); } },
      el("span", { cls: "card-icon", txt: c.icon }),
      el("span", { cls: "card-label", txt: c.label }),
    );
    r.append(card);
  });
  store.sub(s => { r.style.display = s.tab === TAB.CMD ? "" : "none"; });
  return r;
};

// ════════════════════════════════════════
// ── Trip Notes panel (localStorage) ──
// ════════════════════════════════════════
export const NotesPanel = (store) => {
  const LS_KEY = "tesla_webllm_notes";
  const load = () => { try { return JSON.parse(localStorage.getItem(LS_KEY) || "[]"); } catch { return []; } };
  const save = (n) => { localStorage.setItem(LS_KEY, JSON.stringify(n)); store.set({ notes: n }); };

  // Initialize notes from localStorage (before subscribing)
  const initNotes = load();

  const list = el("div", { cls: "notes-list" });
  const input = el("textarea", { rows: "2", placeholder: "Add a trip note\u2026", cls: "note-input" });
  const addBtn = el("button", { cls: "btn-send", txt: "Save", onclick: () => {
    const v = input.value.trim();
    if (!v) return;
    const notes = [Note(v), ...store.get("notes")];
    save(notes);
    input.value = "";
  }});

  const r = el("div", { cls: "panel notes-panel" },
    el("div", { cls: "note-add" }, input, addBtn),
    list,
  );

  const renderNotes = (notes) => {
    list.innerHTML = "";
    if (!notes.length) { list.append(el("p", { cls: "dim", txt: "No notes yet." })); return; }
    notes.forEach((n, i) => {
      const row = el("div", { cls: "note-row" },
        el("span", { cls: "note-text", txt: n.text }),
        el("time", { cls: "dim", txt: new Date(n.ts).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) }),
        el("button", { cls: "note-del", txt: "\u00D7", onclick: () => {
          const notes = store.get("notes").filter((_, j) => j !== i);
          save(notes);
        }}),
      );
      list.append(row);
    });
  };

  // Only re-render notes when the notes array reference changes
  let prevNotes = null;
  store.sub(s => {
    r.style.display = s.tab === TAB.NOTES ? "" : "none";
    if (s.tab === TAB.NOTES && s.notes !== prevNotes) {
      prevNotes = s.notes;
      renderNotes(s.notes);
    }
  });

  // Deferred init: set notes into store after subscription is wired
  store.set({ notes: initNotes });

  return r;
};

// ════════════════════════════════════════
// ── System Info panel ──
// ════════════════════════════════════════
export const SysPanel = (store) => {
  const r = html(`<div class="panel sys-panel">
    <h2>System</h2>
    <dl class="sys-grid">
      <dt>GPU</dt>       <dd class="gpu-val">detecting\u2026</dd>
      <dt>WebGPU</dt>    <dd class="wgpu-val">\u2014</dd>
      <dt>Model</dt>     <dd class="mdl-val">\u2014</dd>
      <dt>VRAM est.</dt> <dd class="vram-val">\u2014</dd>
      <dt>Status</dt>    <dd class="status-val">\u2014</dd>
      <dt>Messages</dt>  <dd class="msg-val">0</dd>
      <dt>Browser</dt>   <dd class="ua-val">\u2014</dd>
      <dt>Cache</dt>     <dd class="cache-val">IndexedDB / Cache API</dd>
    </dl>
  </div>`);

  // Detect browser
  const ua = navigator.userAgent;
  const chromeMatch = ua.match(/Chrom(?:e|ium)\/(\d+)/);
  const isTesla = /Tesla/.test(ua);
  const browserStr = isTesla
    ? `Tesla (Chromium ${chromeMatch ? chromeMatch[1] : "?"})`
    : chromeMatch ? `Chrome ${chromeMatch[1]}` : ua.slice(0, 60);
  $(`.ua-val`, r).textContent = browserStr;

  const v = (cls) => $(`.${cls}`, r);
  store.sub(s => {
    r.style.display = s.tab === TAB.SYS ? "" : "none";
    if (s.tab !== TAB.SYS) return;

    // GPU info — show even on failure
    if (s.gpuInfo) v("gpu-val").textContent = s.gpuInfo.desc || `${s.gpuInfo.vendor} (${s.gpuInfo.arch})`;
    else if (s.status === S.ERR) v("gpu-val").textContent = "unavailable";

    v("wgpu-val").textContent = navigator.gpu ? "supported" : "not available (needs Chrome 113+)";

    const mdl = MODELS.find(m => m.id === s.modelId);
    v("mdl-val").textContent = mdl ? mdl.label : s.modelId;
    v("vram-val").textContent = mdl ? `~${mdl.vram} MB` : "\u2014";
    v("status-val").textContent = s.stText;
    v("msg-val").textContent = s.messages.filter(m => m.role !== "system").length;
  });
  return r;
};
